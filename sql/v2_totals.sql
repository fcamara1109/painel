-- Cada cliente desde o primeiro registro, para a tela Colheita. Sem atendimento nenhum, o honorário é zero.
SELECT TO_JSON_STRING(t) AS row_json FROM (
  SELECT tenant, since, fee, SAFE_DIVIDE(fee, spend) AS roas FROM (
    SELECT tenant, FORMAT_DATE('%Y-%m', MIN(month)) AS since, SUM(spend) AS spend,
      IF(SUM(physician_fee) IS NULL AND SUM(completed) = 0, 0, SUM(physician_fee)) AS fee
    FROM `analytics.v2_funnel_month` GROUP BY tenant
  )
) AS t
