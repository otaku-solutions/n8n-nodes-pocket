---
paths: ["nodes/**", "credentials/**", "test/**", "docs/research/**"]
---
# Pocket API facts

From Pocket's docs (docs.heypocketai.com, read 2026-12-10). Details in `docs/research/pocket-api.md`.

- Base `https://public.heypocketai.com/api/v1`, routes under `/public/...`. `Authorization: Bearer pk_...`. Personal keys (`pk_user_...`) come from the Pocket app (Settings, Developer, API Keys); organization keys from an org admin, with scopes `recordings:read|write`, `templates:read|write`, `users:read|write`.
- Envelope: `{ success, data, pagination? }`; errors `{ success: false, data: null, error, error_code }`.
- Lists: recordings and users page with `page` + `limit` (max 100) and `pagination.has_more`. Folders and tags come back whole. Search returns at most 20 (`limit` 1-20, default 8).
- Users routes take only an organization key (`USER_KEY_NOT_ALLOWED` for a personal key). Create Upload URL takes only a personal key with `recordings:write`.
- Only 10 REST routes take an API key. The 25 `/api/v1/organization/:orgId/...` routes need a signed-in user's Firebase token: out of scope. MCP tools are out of scope too (n8n lint bans MCP clients; Chowderr chose REST only, 2026-12-10).
- Webhooks: added by hand in the Pocket app, no API. Signed with `X-HeyPocket-Signature` = hex HMAC-SHA256 of `{X-HeyPocket-Timestamp}.{raw body}`; timestamp in ms. No retries.
