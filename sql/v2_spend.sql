SELECT
  FORMAT_DATE('%Y-%m-%d', e.event_date) AS event_date, 'media' AS kind, media_channel(JSON_VALUE(r.body, '$.platform')) AS channel,
  e.attribution, label_campaign(e.campaign) AS campaign, label_ad_group(e.ad_group_name) AS ad_group, CAST(NULL AS STRING) AS keyword,
  SUM(CAST(e.event_value AS FLOAT64)) AS amount, SUM(e.impressions) AS impressions, SUM(e.clicks) AS clicks
FROM `analytics.funnel_events_attributed` AS e
JOIN `raw.events` AS r ON r.event_id = e.event_id AND r.tenant = e.tenant
WHERE e.tenant = @tenant AND e.event_name = 'ad_spend'
GROUP BY ALL
UNION ALL
SELECT
  FORMAT_DATE('%Y-%m-%d', DATE(CONCAT(SUBSTR(JSON_VALUE(body, '$.month'), 1, 7), '-01'))), 'monthly', JSON_VALUE(body, '$.channel'),
  NULL, NULL, NULL, NULL, CAST(event_value AS FLOAT64), 0, 0
FROM `raw.events`
WHERE tenant = @tenant AND event_name = 'fixed_cost' AND JSON_VALUE(body, '$._debug') IS NULL
ORDER BY event_date
