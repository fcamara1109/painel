-- Árvore do cliente na tela Ads do /wpp (plano state/plans/2026-11-29_ads-arvore-mobile.md): o funil por campanha e por grupo de anúncio numa consulta só.
-- Mesmas definições de funnel.sql (lead, marcado, agendado, realizado, upsell, faturado, honorário; retorno fora; mesmo evento e mesma data de evento,
-- base 'event'), sem filtro, sem canal, sem custo fixo e sem comparação com o período anterior. Muda só a agregação: ROLLUP por campanha e grupo.
-- Parâmetros: @tenant, @start_date, @end_date.
-- Fim de semana: a linha-marcador `-- @dias_uteis` (abaixo, no filtro de data) vira `AND EXTRACT(DAYOFWEEK ...) NOT IN (1, 7)` só quando a tela pede "sem sábado e domingo" (o gerador do workflow troca o texto); sem a troca ela é só comentário.
-- Campanha e grupo: o gasto usa a campanha e o grupo do próprio gasto (ad_spend); o paciente usa a campanha e o grupo do lead que o trouxe. Vazio vira
-- 'sem campanha' e 'sem grupo' (_prelude.sql). Paciente é contado DISTINTO em cada nível; o total é distinto no intervalo inteiro, nunca a soma das linhas.
-- Palavra-chave (level 'keyword'): só leads e marcações. O BigQuery não guarda a palavra do lead; ela vem do clique: o gclid do lead (e dos eventos que ele gerou, pelo lead_key)
-- casa com g_ads.ads_ClickStats (click_view_gclid -> click_view_keyword_info_text). Lead sem gclid não tem palavra-chave e fica só no grupo. Gasto e cliques da palavra vêm do Google Ads (JS).
-- Saída: level 'total' (campaign, ad_group e keyword nulos), 'campaign', 'ad_group' ou 'keyword'. Gasto zero fica 0 (o JS decide o que mostrar).
WITH
-- @event_channel
visit_types AS (
  SELECT event_id, JSON_VALUE(body, '$.visit_type') AS visit_type
  FROM `raw.events`
  WHERE tenant = @tenant AND JSON_VALUE(body, '$._debug') IS NULL AND JSON_VALUE(body, '$.visit_type') IS NOT NULL
),
lead_gclid AS (
  SELECT lead_key, ANY_VALUE(NULLIF(TRIM(gclid), '')) AS gclid
  FROM `analytics.funnel_events_attributed`
  WHERE tenant = @tenant AND lead_event_flag = 1 AND NULLIF(TRIM(gclid), '') IS NOT NULL
  GROUP BY lead_key
),
click_keyword AS (
  SELECT click_view_gclid AS gclid, ANY_VALUE(LOWER(TRIM(click_view_keyword_info_text))) AS keyword
  FROM `g_ads.ads_ClickStats_6814442154` -- literal-ok: tabela do MCC no Data Transfer (como em atribuicao_check.py)
  WHERE _DATA_DATE BETWEEN DATE_SUB(@start_date, INTERVAL 120 DAY) AND DATE_ADD(@end_date, INTERVAL 1 DAY) AND segments_date BETWEEN DATE_SUB(@start_date, INTERVAL 120 DAY) AND @end_date
    AND click_view_gclid IS NOT NULL AND NULLIF(TRIM(click_view_keyword_info_text), '') IS NOT NULL
  GROUP BY gclid
),
tree_events AS (
  SELECT
    e.event_name, e.event_value, e.impressions, e.clicks, e.lead_key, e.patient_key,
    e.lead_event_flag, e.marked_event_flag, e.scheduled_event_flag, e.completed_event_flag, e.upsell_event_flag,
    IF(e.event_name = 'ad_spend', label_campaign(e.campaign), label_campaign(e.lead_campaign)) AS campaign,
    IF(e.event_name = 'ad_spend', label_ad_group(e.ad_group_name), label_ad_group(e.lead_ad_group_name)) AS ad_group,
    IF(e.event_name = 'ad_spend', NULL, ck.keyword) AS keyword,
    completed.physician_fee
  FROM `analytics.funnel_events_attributed` AS e
  LEFT JOIN visit_types AS v ON v.event_id = e.event_id
  LEFT JOIN lead_gclid AS lg ON lg.lead_key = e.lead_key
  LEFT JOIN click_keyword AS ck ON ck.gclid = COALESCE(NULLIF(TRIM(e.gclid), ''), lg.gclid)
  LEFT JOIN `analytics.completed_procedures` AS completed
    ON completed.tenant = @tenant
   AND completed.event_id = e.event_id
  WHERE e.tenant = @tenant
    AND e.event_name != 'fixed_cost'
    AND counts_in_funnel(v.visit_type)
    AND e.event_date BETWEEN @start_date AND @end_date
    -- @dias_uteis
),
agrupado AS (
SELECT
  IF(GROUPING(campaign) = 1, 'total', IF(GROUPING(ad_group) = 1, 'campaign', IF(GROUPING(keyword) = 1, 'ad_group', 'keyword'))) AS level,
  campaign,
  ad_group,
  keyword,
  SUM(IF(event_name = 'ad_spend', SAFE_CAST(event_value AS FLOAT64), 0)) AS media_spend,
  SUM(IF(event_name = 'ad_spend', impressions, 0)) AS impressions,
  SUM(IF(event_name = 'ad_spend', clicks, 0)) AS clicks,
  COUNT(DISTINCT IF(lead_event_flag = 1, lead_key, NULL)) AS leads,
  COUNT(DISTINCT IF(marked_event_flag = 1, patient_key, NULL)) AS marked_patients,
  COUNT(DISTINCT IF(scheduled_event_flag = 1, patient_key, NULL)) AS scheduled_patients,
  COUNT(DISTINCT IF(completed_event_flag = 1, patient_key, NULL)) AS completed_patients,
  COUNT(DISTINCT IF(completed_event_flag = 1 AND event_value IS NOT NULL AND physician_fee IS NOT NULL, patient_key, NULL)) AS completed_with_value,
  COUNT(DISTINCT IF(upsell_event_flag = 1, patient_key, NULL)) AS upsell_patients,
  SUM(IF(event_name = 'attended', SAFE_CAST(event_value AS FLOAT64), 0)) AS billed_amount,
  SUM(IF(event_name = 'attended', physician_fee, NULL)) AS physician_fee
FROM tree_events
GROUP BY ROLLUP(campaign, ad_group, keyword)
)
SELECT * FROM agrupado
WHERE level != 'keyword' OR keyword IS NOT NULL
ORDER BY level = 'total' DESC, campaign, ad_group, keyword;
