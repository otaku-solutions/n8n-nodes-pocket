---
paths: ["nodes/**", "credentials/**", "test/**", "docs/research/**"]
---
# Vendor docs are the source of truth

- Before adding or changing an operation, look up that exact route in `docs/research/pocket-openapi.json` (Pocket's own per-route OpenAPI, taken from https://docs.heypocketai.com/docs/api) and `docs/research/pocket-api.md`. Method, path, required and optional fields, enum values, pagination and documented errors come from there, not from memory.
- n8n parameter `name`s are camelCase, but request body and query keys use Pocket's exact field names (`start_date`, `tag_ids`, `include_transcript`, `content_type`...). Defaults match Pocket's defaults.
- Never infer a route or field from another product, an SDK or Pocket's MCP tools. Where Pocket documents a response only as the generic envelope, check the live API with the test key, then write the verified shape into `docs/research/pocket-api.md` with the date.
- No vendor SDK, no runtime `dependencies` and no MCP calls (lint `no-mcp-protocol-client`). Use `this.helpers.httpRequestWithAuthentication`.
- UI copy uses Pocket's app terms: "Summary" (API: summarization), "Member" or "User", "Folder" and "Space".
