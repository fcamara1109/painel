WITH
-- @event_channel
click_keyword AS (
  SELECT click_view_gclid AS gclid, ANY_VALUE(LOWER(TRIM(click_view_keyword_info_text))) AS keyword
  FROM `g_ads.ads_ClickStats_6814442154`
  WHERE click_view_gclid IS NOT NULL AND NULLIF(TRIM(click_view_keyword_info_text), '') IS NOT NULL
  GROUP BY gclid
),
lead_gclid AS (
  SELECT lead_key, ANY_VALUE(NULLIF(TRIM(gclid), '')) AS gclid
  FROM `analytics.funnel_events_attributed`
  WHERE tenant = @tenant AND lead_event_flag = 1 AND NULLIF(TRIM(gclid), '') IS NOT NULL
  GROUP BY lead_key
)
SELECT
  FORMAT_DATE('%Y-%m-%d', e.event_date) AS event_date,
  FORMAT_DATE('%Y-%m-%d', e.cohort_date) AS cohort_date,
  e.event_name,
  COALESCE(ch.channel, media_channel(NULL)) AS channel,
  IF(e.lead_key IS NULL, COALESCE(ch.channel, media_channel(NULL)),
    FIRST_VALUE(COALESCE(ch.channel, media_channel(NULL))) OVER (PARTITION BY e.lead_key ORDER BY e.event_timestamp, e.event_id)) AS lead_channel,
  DENSE_RANK() OVER (ORDER BY COALESCE(e.patient_key, e.lead_key)) AS person,
  DENSE_RANK() OVER (ORDER BY e.lead_key) AS lead,
  IF(e.patient_key IS NULL, 0, 1) AS has_patient,
  IF(e.lead_key IS NULL, 0, 1) AS has_lead,
  e.lead_event_flag AS is_lead, e.marked_event_flag AS is_marked, e.scheduled_event_flag AS is_scheduled,
  e.completed_event_flag AS is_completed, e.upsell_event_flag AS is_upsell,
  e.attribution, label_campaign(e.lead_campaign) AS campaign, label_ad_group(e.lead_ad_group_name) AS ad_group, ck.keyword,
  norm_procedure(e.procedure_name) AS procedure_name, norm_location(e.location) AS location, norm_modality(e.modality) AS modality,
  COALESCE(p.procedure_category, JSON_VALUE(r.body, '$.category')) AS category,
  CAST(e.event_value AS FLOAT64) AS billed_amount, CAST(p.physician_fee AS FLOAT64) AS physician_fee
FROM `analytics.funnel_events_attributed` AS e
JOIN `raw.events` AS r ON r.event_id = e.event_id AND r.tenant = e.tenant
LEFT JOIN event_channel AS ch ON ch.event_id = e.event_id
LEFT JOIN lead_gclid AS lg ON lg.lead_key = e.lead_key
LEFT JOIN click_keyword AS ck ON ck.gclid = COALESCE(NULLIF(TRIM(e.gclid), ''), lg.gclid)
LEFT JOIN `analytics.completed_procedures` AS p ON p.tenant = @tenant AND p.event_id = e.event_id
WHERE e.tenant = @tenant AND e.event_name NOT IN ('ad_spend', 'fixed_cost')
  AND counts_in_funnel(JSON_VALUE(r.body, '$.visit_type'))
ORDER BY event_date, person
