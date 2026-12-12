<div align="center">

# 🎙️ n8n-nodes-pocket

### Put your Pocket recordings, transcripts and summaries to work in n8n.

**An n8n community node for [Pocket](https://heypocket.com/), the AI voice recorder.** List and search your recordings, pull transcripts, summaries and action items, get audio download links, create upload links, and read or change your Pocket settings. Start workflows the moment Pocket finishes a transcript or a summary. Everything runs against Pocket's public REST API with your own API key.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](#-license)
[![Status: pre-release](https://img.shields.io/badge/status-pre--release-orange)](#-roadmap)
[![n8n community node](https://img.shields.io/badge/n8n-community%20node-EA4B71?logo=n8n&logoColor=white)](https://docs.n8n.io/integrations/community-nodes/)
[![Pocket API v1](https://img.shields.io/badge/Pocket%20API-v1-1C1C18)](https://docs.heypocketai.com/)
[![n8n 2.46.1+](https://img.shields.io/badge/n8n-2.46.1%2B-EA4B71)](#-compatibility)
[![Works as an AI agent tool](https://img.shields.io/badge/AI%20agent-tool%20ready-111)](#-operations)

</div>

---

[Installation](#-installation) ·
[Operations](#-operations) ·
[Credentials](#-credentials) ·
[Compatibility](#-compatibility) ·
[Usage](#-usage) ·
[Resources](#-resources) ·
[Version history](#-version-history)

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

---

## ⚡ What it does

Two nodes and one credential:

- **Pocket** works with recordings, folders, tags and your user settings. It covers every route of Pocket's public REST API that an API key can call.
- **Pocket Trigger** receives Pocket's webhooks (transcript ready, summary ready, speakers labeled, recording created and more) and checks each one's signature.

Typical workflows:

> _"When a meeting summary is ready, post it in Slack and add the action items to my task list."_ · _"Every Friday, search this week's recordings for 'pricing' and email me what was said."_ · _"Give an AI agent the tools to search my recordings and read a transcript."_

The Pocket node can also be used as a tool by n8n AI agents.

---

## 💬 What a workflow looks like

<details>
<summary><b>"Post every new summary in Slack"</b>, click to expand</summary>

```
┌───────────────────────────┐    ┌───────────────────────────┐
│ Pocket Trigger            │    │ Slack                     │
│ Trigger On:               │───▶│ Send Message              │
│   Summary Completed       │    │ #meetings                 │
└───────────────────────────┘    └───────────────────────────┘
```

Set the trigger's **Output** to **One Item per Action Item** to get one item per action item instead of one per event.

</details>

> Illustrative. The fields depend on your recordings. Set **Output** to **Raw** on the action node to get Pocket's full record.

---

## 🎯 Why this node?

- **🧩 The whole public API.** All ten REST routes a Pocket API key can call are operations.
- **🔎 Pick, don't paste IDs.** Recordings, folders, tags and users come from searchable lists.
- **📝 Transcripts you can read.** The simplified output turns transcript segments into `[mm:ss] Speaker: text` lines and pulls out the summary and action items.
- **🔐 Signed webhooks.** The trigger checks Pocket's `X-HeyPocket-Signature` (HMAC-SHA256) and rejects stale or forged requests.
- **📐 Follows the API as documented.** Each operation sends what Pocket's API takes. Nothing is worked around.
- **🤖 Agent ready.** The action node can be handed to an n8n AI agent as a tool, with an **Output** option that keeps its context small.

---

## 🧠 How it works

```
          n8n workflow
               │
   ┌───────────┴────────────┐
   ▼                        ▼
┌──────────────────┐   ┌──────────────────────────┐
│ Pocket           │   │ Pocket Trigger           │  webhook URL you paste
│ (action node)    │   │ (webhook)                │  into the Pocket app
└────────┬─────────┘   └────────────▲─────────────┘
         │ Bearer pk_... API key    │ signed POST
         ▼                          │
┌───────────────────────────────────┴───────────────┐
│ https://public.heypocketai.com/api/v1/public/...  │
│ Pocket public API                                 │
└───────────────────────────────────────────────────┘
```

The action node is programmatic: each operation calls one Pocket route, pages through list results for you (Return All or Limit) and trims the output. Pocket has no API for creating personal webhooks, so the trigger gives you a URL to paste into the Pocket app.

---

## 📦 Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation. The package name is `n8n-nodes-pocket`.

---

## 🧰 Operations

### Pocket node

| Resource | Operations |
|---|---|
| Recording | Create Upload URL, Get (with transcript and summaries), Get Audio URL, Get Many, Search (semantic search across your recordings) |
| Folder | Get Many (flat list with depth, or the full tree) |
| Tag | Get Many (with how many recordings use each) |
| User | Get Many, Get Settings, Update Settings (including preferences). These need an organization API key with the `users:read` or `users:write` scope. |

Get and Get Many return a simplified record by default. Set **Output** to **Raw** for Pocket's full response.

The node can be used as a tool by n8n AI agents. Every field has a description the agent can read.

### Pocket Trigger (webhook)

Action Items Regenerated, Action Items Updated, Mind Map Completed, Recording Created, Recording Deleted, Recording Merged, Recording Shared, Speakers Labeled, Summary Completed, Summary Regenerated, Summary Updated, Transcript Edited, Transcription Completed, Translation Completed, and Pocket's Test event. Recording Shared and Test come from organization webhooks.

---

## 🔐 Credentials

1. In the Pocket web app ([app.heypocket.com](https://app.heypocket.com/)), open **Settings › Developer › API Keys** and create a key. It starts with `pk_`. A read-only key covers everything except Create Upload URL, which needs `recordings:write`.
2. In n8n, create a **Pocket API** credential and paste the key into **API Key**.
3. For the trigger: when you add the webhook in Pocket, copy its signing secret into **Webhook Signing Secret**.
4. Click **Test**. n8n lists your tags, so a test that passes means the key works.

---

## ✅ Compatibility

- n8n 2.46.1 or later.
- Built against Pocket's public API v1 (`https://public.heypocketai.com/api/v1`).

---

## 📖 Usage

- **Setting up the trigger.** Activate the workflow, copy the Pocket Trigger's production URL, and add it as a webhook in the Pocket app's integrations, choosing the same events. The trigger answers 200 to events you didn't pick and starts nothing. Pocket doesn't retry failed deliveries, so keep the workflow active.
- **Signatures.** With **Verify Signature** on (the default), requests without a valid signature, or older than 5 minutes, get a 401 and don't start the workflow.
- **Search.** **Recording › Search** returns up to 20 matching passages. Narrow it with folders, recording IDs or a date range under **Filters**.
- **Audio links.** **Get Audio URL** returns a signed link that expires (1 hour by default, up to 24 hours).
- **Organization routes.** Pocket's `/organization` routes need a signed-in user token rather than an API key, so this node doesn't offer them.

---

## ❓ FAQ

- **Where are action items, templates and conversations?** Pocket offers those through its MCP server, not its REST API. Use n8n's built-in **MCP Client** node (or the MCP Client Tool in an AI agent) with `https://public.heypocketai.com/mcp` and your API key.
- **Why does the trigger not register itself?** Pocket has no API for creating personal webhooks. Paste the URL into the Pocket app once.
- **Do I need the webhook secret?** Only for the trigger, and only while **Verify Signature** is on.

---

## 🧭 Roadmap

- New operations as Pocket adds API-key routes.

---

## 🤝 Contributing

Development docs live in [`CLAUDE.md`](CLAUDE.md), [`AGENTS.md`](AGENTS.md) and `.claude/rules/`. The API contract is [`docs/research/pocket-api.md`](docs/research/pocket-api.md), every route and the operation that calls it is in [`docs/research/pocket-routes.json`](docs/research/pocket-routes.json), and [`docs/n8n-node-checklist.md`](docs/n8n-node-checklist.md) tracks every n8n requirement.

```bash
npm install
npm run dev     # n8n with this node loaded, at http://localhost:5678
npm run lint
npm run build
npm test
```

Work is tracked with **bd (beads)**: `bd ready` to find work. One branch and one pull request per issue.

---

## 📚 Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Pocket API documentation](https://docs.heypocketai.com/)

---

## 🕓 Version history

See [CHANGELOG.md](CHANGELOG.md).

---

## 🙏 Acknowledgments

- **[Pocket](https://heypocket.com/)**, for the recorder and its public API.
- **[n8n](https://n8n.io/)**, for the workflow platform and the `@n8n/node-cli` toolchain.

---

## 📜 License

**MIT.** Copyright © 2026 Otaku Solutions.
