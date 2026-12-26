-- Canal de cada evento do cliente (@tenant), uma definição só: é a CTE `event_channel`. Só leitura (o login do navegador é
-- bigquery.readonly: CREATE TEMP TABLE é recusado). funnel.sql, completed.sql, marked.sql e options.sql têm uma linha só com o marcador
-- (comentário "@event_channel") logo depois do WITH; a página (painel.js, bqQuery) troca a linha pelo texto deste arquivo mais uma vírgula.
-- Quem usa junta por event_id e nunca recalcula o canal.
--
-- Gasto de mídia (ad_spend): o canal é media_channel(body.platform), ver _prelude.sql.
-- Evento de paciente (Felipe, 01/11/2026): quem chegou pela Doctoralia é Doctoralia mesmo remarcando. Cada evento herda o canal
-- do agendamento (scheduled) MARCADO mais recente do mesmo paciente no momento do evento ou antes dele:
-- remarcação e atendimento herdam o do agendamento que os gerou, e um scheduled sem marca (a remarcação feita pela IA ou
-- pelo Asa) herda o do scheduled marcado anterior. A marca é body.booking_channel (_shared/canal_agendamento.js).
-- Marca no próprio evento vale para ele. Sem agendamento marcado até aquele momento (o lead antes de marcar, o paciente
-- sem marca): canal de mídia padrão, media_channel(NULL), só quando algum evento da pessoa, ou do contato que falou por ela, prova o anúncio (campanha, grupo, o id deles,
-- gclid ou gbraid, ou a bolinha do botão do site na 1ª mensagem); sem prova, 'direct' (Felipe, 26/12/2026).
-- A frase do site do Dr. Frederico sem bolinha também prova antes de 20/07/2026, quando a bolinha ainda não existia (Felipe, 26/12/2026).
--
-- Base 'lead' (@basis = 'lead', Felipe, 02/11/2026): a atribuição é do LEAD. Todos os eventos de paciente do mesmo lead_key levam o canal do
-- primeiro evento dele (o que abriu a cohort, por event_timestamp e event_id), calculado pela regra acima. Caso real: o lead que chega pelo
-- Google às 20:23 e marca pela Doctoralia às 20:43 fica no Google nos dois (na base 'event', lead no Google e marcação na Doctoralia). Paciente cujo
-- primeiro evento já é a marcação da Doctoralia fica Doctoralia nas duas bases. Gasto de mídia (ad_spend) e evento sem lead_key seguem a regra
-- por evento. A coluna `channel` já sai escolhida pelo @basis: quem usa continua juntando por event_id e nunca recalcula.
event_channel AS (
  WITH base AS (
    SELECT
      e.event_id, e.event_name, e.patient_key, e.event_timestamp,
      IF(e.event_name = 'ad_spend', NULL, e.lead_key) AS lead_key,
      JSON_VALUE(r.body, '$.booking_channel') AS booking_channel,
      JSON_VALUE(r.body, '$.platform') AS platform,
      (CONCAT(COALESCE(e.lead_campaign, ''), COALESCE(e.campaign, ''), COALESCE(e.lead_ad_group_name, ''), COALESCE(e.ad_group_name, ''), COALESCE(e.gclid, ''), COALESCE(e.gbraid, ''), COALESCE(e.campaign_id, ''), COALESCE(e.ad_group_id, '')) != ''
        OR REGEXP_CONTAINS(COALESCE(JSON_VALUE(r.body, '$.first_message'), ''), r'^(🔴|🟠|🟡|🟢|🔵|🟣|🟤|⚫)')
        OR (e.event_date < '2026-07-20'
          AND REGEXP_CONTAINS(COALESCE(JSON_VALUE(r.body, '$.first_message'), ''), r'^Olá! Quero saber mais (sobre a|da) consulta com Dr\. Frederico'))) AS ad_proof
    FROM `analytics.funnel_events_attributed` AS e
    JOIN `raw.events` AS r ON r.event_id = e.event_id AND r.tenant = e.tenant
    WHERE e.tenant = @tenant AND JSON_VALUE(r.body, '$._debug') IS NULL
  ),
  contact_proof AS (
    SELECT *, LOGICAL_OR(ad_proof) OVER (PARTITION BY COALESCE(lead_key, CAST(event_id AS STRING))) AS lead_proof
    FROM base
  ),
  proved AS (
    SELECT *, IF(LOGICAL_OR(lead_proof) OVER (PARTITION BY COALESCE(patient_key, lead_key, CAST(event_id AS STRING))), media_channel(NULL), 'direct') AS unmarked_channel
    FROM contact_proof
  ),
  marks AS (
    SELECT patient_key, event_timestamp AS marked_at, booking_channel AS channel
    FROM proved
    WHERE event_name = 'scheduled' AND booking_channel IS NOT NULL AND patient_key IS NOT NULL
  ),
  own AS (
    SELECT
      b.event_id, b.event_timestamp, b.lead_key,
      IF(b.event_name = 'ad_spend', media_channel(b.platform), COALESCE(b.booking_channel, m.channel, b.unmarked_channel)) AS channel
    FROM proved AS b
    LEFT JOIN marks AS m ON b.event_name != 'ad_spend' AND m.patient_key = b.patient_key AND m.marked_at <= b.event_timestamp
    WHERE TRUE
    QUALIFY ROW_NUMBER() OVER (PARTITION BY b.event_id ORDER BY m.marked_at DESC, m.channel) = 1
  )
  SELECT
    event_id,
    IF(@basis = 'lead' AND lead_key IS NOT NULL, FIRST_VALUE(channel) OVER (PARTITION BY lead_key ORDER BY event_timestamp, event_id), channel) AS channel
  FROM own
)
