-- Fases e etapas do onboarding, do mapa mais recente em analytics.onboarding_map. Uma linha por etapa, na ordem do mapa. Sem parâmetros.
-- Os nomes saem daqui, com login: o repo publicado é público e não leva nome de etapa.
WITH latest AS (
  SELECT PARSE_JSON(REGEXP_EXTRACT(html, r'(?s)<script type="application/json"[^>]*>(.*?)</script>'), wide_number_mode => 'round') AS map
  FROM `analytics.onboarding_map`
  WHERE TRUE
  QUALIFY ROW_NUMBER() OVER (ORDER BY generated_at DESC) = 1
),
phases AS (
  SELECT JSON_VALUE(phase, '$.id') AS phase, JSON_VALUE(phase, '$.nome') AS phase_name, phase_position
  FROM latest, UNNEST(JSON_QUERY_ARRAY(map, '$.fases')) AS phase WITH OFFSET AS phase_position
)
SELECT JSON_VALUE(step, '$.id') AS step, JSON_VALUE(step, '$.nome') AS name, JSON_VALUE(step, '$.modulo') AS module, phase, phase_name
FROM latest, UNNEST(JSON_QUERY_ARRAY(map, '$.etapas')) AS step WITH OFFSET AS step_position
JOIN phases ON phase = JSON_VALUE(step, '$.fase')
ORDER BY phase_position, step_position;
