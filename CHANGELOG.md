# Changelog

All notable changes to this package are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## 0.1.0 - 2026-12-12

### Added

- **Pocket** node: Recording (Get, Get Many, Get Audio URL, Create Upload URL, Search), Folder (Get Many), Tag (Get Many) and User (Get Many, Get Settings, Update Settings). Every Pocket REST route an API key can call.
- **Pocket Trigger**: starts a workflow on any of Pocket's 15 webhook events, checks each delivery's signature, and can output one item per action item.
- **Pocket API** credential: API key, plus the webhook signing secret for the trigger.
