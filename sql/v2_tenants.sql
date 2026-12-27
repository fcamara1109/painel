WITH names AS (
  SELECT tenant, JSON_VALUE(body, '$.value') AS name
  FROM `raw.events`
  WHERE event_name = 'setup_name' AND JSON_VALUE(body, '$._debug') IS NULL AND NULLIF(TRIM(JSON_VALUE(body, '$.value')), '') IS NOT NULL
  QUALIFY ROW_NUMBER() OVER (PARTITION BY tenant ORDER BY timestamp DESC, event_id DESC) = 1
),
funnel AS (
  SELECT tenant, COUNT(*) AS events, COUNTIF(event_name = 'ad_spend') AS spend_rows,
    MIN(IF(event_name IN ('lead_collect', 'first_message', 'scheduled', 'ad_spend'), event_date, NULL)) AS first_date
  FROM `analytics.funnel_events_attributed`
  WHERE event_name != 'case_target' AND NOT STARTS_WITH(event_name, 'path_')
  GROUP BY tenant
),
targets AS (
  SELECT tenant, TRUE AS has_target FROM `analytics.path_client`
)
SELECT tenant, n.name, COALESCE(f.events, 0) AS events, COALESCE(f.spend_rows, 0) AS spend_rows, f.first_date, p.initial_analysis
FROM funnel AS f
FULL JOIN targets AS t USING (tenant)
LEFT JOIN names AS n USING (tenant)
LEFT JOIN `analytics.v2_client_preference` AS p USING (tenant)
WHERE tenant != 'felipe' AND (f.first_date IS NOT NULL OR t.has_target)
ORDER BY events DESC, tenant
