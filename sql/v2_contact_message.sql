-- Tela Contato: a mensagem pronta mais nova de cada cliente. O texto só existe no banco, nunca em arquivo deste repositório.
SELECT tenant, DATE(created_at, 'America/Sao_Paulo') AS created_on, review, TO_JSON_STRING(parts) AS parts, TO_JSON_STRING(bubbles) AS bubbles,
  TO_JSON_STRING(claims) AS claims, TO_JSON_STRING(promises) AS promises
FROM `analytics.v2_contact_draft`
