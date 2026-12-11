# Pocket API: build contract

Sources, read 2026-12-10: https://docs.heypocketai.com/llms-full.txt, the API reference pages under https://docs.heypocketai.com/docs/api (each embeds its route's OpenAPI; assembled in `pocket-openapi.json`), and a live `tools/list` on the MCP server. The build spec ("Pocket n8n Node Build Spec", Otaku Solutions, 2026-12-10) summarized the same docs.

## 1. Connection

| | |
|---|---|
| Base URL | `https://public.heypocketai.com/api/v1` |
| Auth | `Authorization: Bearer pk_...` (credential `authenticate`) |
| Personal key | `pk_user_...`, Pocket app: Settings, Developer, API Keys. Read-only or read-write (`recordings:write`). |
| Organization key | Made by an org admin. Scopes `recordings:read`, `recordings:write`, `templates:read`, `templates:write`, `users:read`, `users:write`. |
| Credential test | `GET /public/tags` |

A key reads what the member who made it can read, checked on every request. A key whose maker left the workspace gets 403.

## 2. Envelope, paging, errors

- Success `{ "success": true, "data": ..., "pagination"?: { page, limit, total, total_pages, has_more } }`.
- Failure `{ "success": false, "data": null, "error": "...", "error_code": "..." }`. `shared/errors.ts` maps it to NodeApiError: 401 bad key, 403 (`USER_KEY_NOT_ALLOWED`, `INSUFFICIENT_SCOPES`, `ORG_KEY_ORG_MISMATCH`), 404 (`MEMBER_NOT_FOUND`, recording not found), 400 (`EMPTY_PATCH`, `INVALID_SETTING`, `INVALID_PROFILE`, `INVALID_PREFERENCES`), 429 rate limit (per key, no published numbers), 5xx.
- `GET /public/recordings`: `page` (default 1), `limit` (default 20, max 100). `GET /public/users`: `page`, `limit` (default 25, max 100). Settings preferences: `preferences_page`, `preferences_limit` (max 200). Folders and tags: no paging.

## 3. Routes and operations

| Route | Key | Operation |
|---|---|---|
| `GET /public/recordings` (`start_date`, `end_date` YYYY-MM-DD UTC, `tag_ids` comma list, `page`, `limit`) | personal or org | Recording › Get Many |
| `GET /public/recordings/{id}` (`include_transcript`, `include_summarizations` default true, `summarization_id`) | personal or org | Recording › Get |
| `GET /public/recordings/{id}/audio-url` (`expires_in` 60–86400, default 3600) | personal or org | Recording › Get Audio URL |
| `POST /public/recordings/upload-url` (`content_type`, `duration`, `file_name`, `recording_at`, `title`) | personal with `recordings:write`; org refused | Recording › Create Upload URL |
| `POST /public/search` (`query` required, `limit` 1–20 default 8, `filters` { `dateFrom`, `dateTo`, `folderIds[]`, `recordingIds[]` }) | personal or org | Recording › Search |
| `GET /public/folders` | API key | Folder › Get Many |
| `GET /public/tags` | API key | Tag › Get Many |
| `GET /public/users` (`q`, `page`, `limit`) | org `users:read` | User › Get Many |
| `GET /public/users/{user_id}/settings` (`include` profile,preferences,tags; `include_notifications`; `preferences_page`, `preferences_limit`) | org `users:read` | User › Get Settings |
| `PATCH /public/users/{user_id}/settings` (`settings`, `notifications`, `profile`, `preferences[]`) | org `users:write` | User › Update Settings |

The PATCH allow-list (documented example and behaviour notes): `settings.selected_theme`, `settings.selected_model`, `settings.conversation_language`, `settings.auto_transcription`, `notifications.highlight_time`, `notifications.reminder_notifications_enabled`, `profile.profile` (up to 100,000 characters), and preference entries: create `{command, command_type, preference_content}`, update `{id, preference_content}`, delete `{id, delete: true}`. Unknown fields: 400 `INVALID_SETTING`.

Not covered, with reasons, in `pocket-routes.json`:

- 25 `/api/v1/organization/:orgId/...` routes (API keys, templates, analytics, org recordings, members, invites, org webhooks): they need a signed-in user's Firebase ID token.
- 20 MCP tools (`https://public.heypocketai.com/mcp`): n8n lint rule `no-mcp-protocol-client`. Chowderr chose REST only on 2026-12-10. Action items and org templates are reachable only there; the README shows n8n's MCP Client node for them.

## 4. Webhooks (trigger)

- Personal webhooks are added in the Pocket app (integrations); no API. Org webhook routes need a user token. So the trigger registers nothing: the user pastes the production URL into Pocket and the signing secret into the credential.
- Events: `transcription.completed`, `summary.completed`, `summary.regenerated`, `summary.updated`, `mind_map.completed`, `action_items.regenerated`, `speakers.labeled`, `transcript.edited`, `action_items.updated`, `recording.created`, `recording.deleted`, `recording.merged`, `translation.completed`, plus `recording.shared` and `test` on org webhooks. Pocket sends every event; the trigger filters on `body.event` and answers 200 to the rest.
- Delivery: POST JSON, `User-Agent: HeyPocket-Webhook/1.0`, 30 s timeout, no retries, at most once.
- Signature: `X-HeyPocket-Signature` = hex HMAC-SHA256 of `{X-HeyPocket-Timestamp}.{raw body}`, timestamp in ms. The trigger also refuses timestamps more than 5 minutes from now (our replay guard; Pocket sets none).
- Payload: `event`, `timestamp`, `user`, `organization` (org only), `recording` {id, title, description, duration, language, recordingAt, createdAt}, `summarizations` keyed by ID with `v2.summary.markdown` and `v2.actionItems.actionItems[]`, `transcript[]`, `speakers`.

## 5. Shapes to confirm live

Pocket documents these responses only as the generic envelope. Confirm with the test key and record here:

1. `summarizations` in Recording › Get (the simplifier reads the webhook shape: `{ <id>: { v2: { summary, actionItems } } }`).
2. Search `data` (the node returns one item per array entry).
3. Tags `data` fields (usage count name).
4. Audio URL and Upload URL `data` field names, and how the upload PUT works.

## 6. Live test

Not run yet: needs a Pocket API key (Infisical prod `/n8n-nodes-pocket`, `POCKET_API_KEY`).
