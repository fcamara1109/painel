-- Tela Contato: as três partes de cada cliente, com a última frase lida e a última conversa.
SELECT s.tenant, s.part, s.last_at, s.due_at, s.days_since, s.state, s.unknown_why, s.quote, s.channel, s.proof, s.confirmed, s.read_until,
  DATE(l.last_ours_at, 'America/Sao_Paulo') AS last_ours_on, l.waiting_on, DATE(l.waiting_since, 'America/Sao_Paulo') AS waiting_since, s.holiday_until
FROM `analytics.v2_contact_status` AS s
LEFT JOIN `analytics.v2_last_contact` AS l USING (tenant)
ORDER BY s.tenant, s.part
