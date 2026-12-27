SELECT TO_JSON_STRING(t) AS row_json FROM `analytics.path_changes` AS t ORDER BY t.applied_at DESC, t.change_id
