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

The PATCH allow-list (documented example and behaviour notes): `settings.selected_theme`, `settings.selected_model`, `settings.conversation_language`, `settings.auto_transcription`, `notifications.highlight_time`, `notifications.reminder_notifications_enabled`, `profile.profile` (up to 100,000 characters), and preference entries: create `{command, command_type, preference_content, metadata?}`, update `{id, ...fields}` (any of `command`, `command_type`, `preference_content`, `metadata`), delete `{id, delete: true}`. `metadata` is an optional object; Pocket merges its audit fields (`source: "org_admin_api"`, actor, correlation id) onto it. Source: docs.heypocketai.com/llms-full.txt, Organization Users › Update Member Settings (checked again 2026-12-19). GET settings also documents `include_profile`, `include_preferences`, `include_tags` as alternatives to `include`, and `include=none` to drop notifications; the node uses `include` and `include_notifications`, which do the same. Unknown fields: 400 `INVALID_SETTING`.

Not covered, with reasons, in `pocket-routes.json`:

- 25 `/api/v1/organization/:orgId/...` routes (API keys, templates, analytics, org recordings, members, invites, org webhooks): they need a signed-in user's Firebase ID token.
- 20 MCP tools (`https://public.heypocketai.com/mcp`): n8n lint rule `no-mcp-protocol-client`. Chowderr chose REST only on 2026-12-10. Action items and org templates are reachable only there; the README shows n8n's MCP Client node for them.

## 4. Webhooks (trigger)

- Personal webhooks are added in the Pocket app (integrations); no API. Org webhook routes need a user token. So the trigger registers nothing: the user pastes the production URL into Pocket and the signing secret into the credential.
- Events: `transcription.completed`, `summary.completed`, `summary.regenerated`, `summary.updated`, `mind_map.completed`, `action_items.regenerated`, `speakers.labeled`, `transcript.edited`, `action_items.updated`, `recording.created`, `recording.deleted`, `recording.merged`, `translation.completed`, plus `recording.shared` and `test` on org webhooks. Pocket sends every event; the trigger filters on `body.event` and answers 200 to the rest.
- Delivery: POST JSON, `User-Agent: HeyPocket-Webhook/1.0`, 30 s timeout, no retries, at most once.
- Signature: `X-HeyPocket-Signature` = hex HMAC-SHA256 of `{X-HeyPocket-Timestamp}.{raw body}`, timestamp in ms. The trigger also refuses timestamps more than 5 minutes from now (our replay guard; Pocket sets none).
- Payload: `event`, `timestamp`, `user`, `organization` (org only), `recording` {id, title, description, duration, language, recordingAt, createdAt}, `summarizations` keyed by ID with `v2.summary.markdown` and `v2.actionItems.actionItems[]`, `transcript[]`, `speakers`.

## 5. Shapes checked live (2026-12-12)

Read-only personal key on a client account; only GET routes and Search were called.

1. Recording › Get `summarizations`: `{ <id>: { id, summarizationId, processingStatus, v2: { summary: { markdown, version }, actionItems: { actions: [...], message, version } }, settings, ...Status, createdAt } }`. Action items are in `actions[]` (fields `id`, `label`, `assignee`, `dueDate`, `priority`, `status`, `type`, `context`, `isCompleted`), not the webhook docs' `actionItems[]` with `title`. The node reads both.
2. Recording › Get `transcript`: `{ metadata, segments: [{ start, end, speaker, text, originalText }], text }`.
3. Search `data`: `{ relevantMemories: [{ content, metadata, recordingDate, recordingId, recordingTitle, relevanceScore, speakers, transcriptionId }], total, timing }`. `filters.dateFrom`, `dateTo` and `recordingIds` work.
4. Audio URL `data`: `{ signed_url, expires_in, expires_at }`; `expires_in` is honoured.
5. Recordings list: `start_date`/`end_date` (YYYY-MM-DD) and `tag_ids` filter as documented. Folders: `{ id, name, kind, parent_folder_id, space_id, color, recording_count, total_recording_count, created_at, updated_at, children }`.
6. A personal key gets 403 `{ success: false, error: "insufficient scope for this operation" }` (no `error_code`) on `/users`, `/users/{id}/settings`, and, when read-only, on the upload URL route.

## 6. Live test

2026-12-12, read-only personal key in Infisical prod `/n8n-nodes-pocket` (`POCKET_API_KEY`):

- The built node, against the live API (container harness): Recording Get Many (Limit and Return All), Get (simplified and raw), Get Audio URL and Search, plus Folder and Tag Get Many, all pass. User Get Many shows the 403 message.
- Laptop n8n (build b683ec1): the credential test passes, and the six read operations pass in the editor. The Pocket Trigger received Pocket's `test` event, sent with the app's Test button, once with Verify Signature off and once on (secret in `POCKET_WEBHOOK_SECRET`). The payload keys were `event`, `timestamp`, `user`, `recording`, `summarizations` and `transcript`. An AI Agent (Anthropic) called Recording › Search as a tool and answered from its result.
- Not run: the User routes (need an organization key) and Create Upload URL (needs a read-write key). The account is a client's, so nothing was written.
