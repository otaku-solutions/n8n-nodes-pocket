@AGENTS.md

# n8n-nodes-pocket — project rules

## What this is

- n8n community node for Pocket (heypocketai), the AI voice recorder that transcribes and summarizes conversations. Package `n8n-nodes-pocket`, repo `otaku-solutions/n8n-nodes-pocket` (default branch `main`), MIT.
- Target: verified community node, installable on n8n Cloud.
- Shape: one action node (`nodes/Pocket`, programmatic), one webhook trigger (`nodes/PocketTrigger`; the user pastes its URL into the Pocket app because Pocket has no webhook API), one credential (`credentials/PocketApi.credentials.ts`: API key + optional webhook signing secret).
- Scope (Chowderr, 2026-12-10): every REST route an API key can call (10). No MCP tools: n8n's linter fails MCP clients, and the node must be verifiable.

## Read first

- `AGENTS.md` and `.agents/*.md`: n8n's own guidance. Not repeated here; do not edit them.
- `.claude/rules/*.md`: Pocket API facts, vendor docs first, node UX, credentials and secrets, the build/lint/test gate, release and publish, branching.
- `docs/research/pocket-api.md`: the build contract. `docs/research/pocket-routes.json`: every REST route, MCP tool and webhook event, with the operation that covers it or the reason it can't. `docs/research/pocket-openapi.json`: Pocket's per-route OpenAPI.
- `docs/n8n-node-checklist.md`: every n8n requirement with its status here. `docs/n8n/`: n8n's node docs and lint rules, copied.

## Commands

`npm run dev` | `build` | `lint` | `lint:fix` | `test` | `release` (rules for each are in `.claude/rules/`).

## Work tracking

Beads (`bd`, prefix `pocket`, DoltHub remote `chowderr/pocket`, epic `pocket-zu1`). Start with `bd list --status in_progress`, then `bd ready`. Push beads with `bd dolt push` after every change. One draft PR per issue, stacked; Chowderr merges.
