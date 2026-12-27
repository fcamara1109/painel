WITH ad_groups AS (
  SELECT ad_group_id, ANY_VALUE(SAFE_CAST(customer_id AS INT64)) AS customer_id, ANY_VALUE(attribution) AS attribution,
    ANY_VALUE(label_campaign(campaign) HAVING MAX event_date) AS campaign, ANY_VALUE(label_ad_group(ad_group_name) HAVING MAX event_date) AS ad_group
  FROM `analytics.funnel_events_attributed`
  WHERE tenant = @tenant AND event_name = 'ad_spend'
  GROUP BY ad_group_id
),
keywords AS (
  SELECT customer_id, ad_group_id, ad_group_criterion_criterion_id AS criterion_id, ANY_VALUE(LOWER(TRIM(ad_group_criterion_keyword_text))) AS keyword
  FROM `g_ads.ads_Keyword_6814442154`
  WHERE customer_id IN (SELECT customer_id FROM ad_groups)
  GROUP BY customer_id, ad_group_id, criterion_id
)
SELECT
  FORMAT_DATE('%Y-%m-%d', s.segments_date) AS event_date, media_channel(NULL) AS channel, g.attribution, g.campaign, g.ad_group,
  COALESCE(k.keyword, 'sem palavra') AS keyword, SUM(s.metrics_cost_micros) / 1e6 AS amount, SUM(s.metrics_impressions) AS impressions, SUM(s.metrics_clicks) AS clicks
FROM `g_ads.ads_KeywordBasicStats_6814442154` AS s
JOIN ad_groups AS g ON CAST(g.ad_group_id AS STRING) = CAST(s.ad_group_id AS STRING)
LEFT JOIN keywords AS k ON k.customer_id = s.customer_id AND k.ad_group_id = s.ad_group_id AND k.criterion_id = s.ad_group_criterion_criterion_id
WHERE s.customer_id IN (SELECT customer_id FROM ad_groups)
GROUP BY ALL
HAVING amount > 0
ORDER BY event_date
