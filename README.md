# Google Tasks → ChatGPT Bridge

[日本語](README.ja.md) · [Setup](docs/setup.md) · [Sync protocol](docs/protocol.md) · [Changelog](CHANGELOG.md)

Ask ChatGPT what changed in Google Tasks. The bridge refreshes a private Google Sheet on demand and gives the caller a way to prove the snapshot is fresh. It reads Google Tasks without changing them. No dedicated server or scheduled job is required.

> Find **Google Tasks ChatGPT Bridge** in Google Drive. Follow its `config` to refresh Google Tasks. Verify the sync time, then show what changed and the total count. If you cannot verify the refresh, say so.

## Why verify a refresh?

A successful spreadsheet read can return yesterday's tasks. Even a correct count can hide changes. If one task leaves a list and another joins it, the count stays the same. The caller compares **list ID + task ID** before and after the refresh, so it can report both changes.

```mermaid
sequenceDiagram
    participant C as ChatGPT
    participant S as Private Sheet
    participant A as Apps Script
    participant T as Google Tasks
    C->>S: Read config, previous IDs and sync time
    C->>S: Write one-time request and IMPORTDATA
    S->>A: Request refresh
    A->>A: Check nonce, state and age under lock
    A->>T: List tasks across all pages
    T-->>A: Task records
    A->>S: Replace snapshot, then mark DONE
    A-->>S: Status and completion time only
    C->>S: Verify request and snapshot, read changes, restore IDLE
```

## What runs where

| Component | Responsibility |
| --- | --- |
| [Apps Script](Code.gs) | Fetches active, completed, hidden and assigned tasks. Excludes deleted tasks. Replaces the previous snapshot. |
| [Private configuration](config.example.tsv) | Keeps the endpoint and calling instructions available to a new conversation. The published template leaves the endpoint blank. |
| ChatGPT or another Sheets client | Writes the request, checks the nonce and timestamps, compares IDs and removes the trigger formula. |

**Requirements** · A private spreadsheet, an account that permits an anonymous Apps Script web app, and a client that can find, read and write Sheets **including formulas**. The endpoint runs as the deployer. Keep the workbook private and use one caller at a time. [Setup and security notes](docs/setup.md)

## Validation

Run `node --test` with Node.js 22 or newer. The [tests](test/bridge.test.mjs) use simulated Google services and synthetic tasks. No credentials or package installation are needed.

The [live checklist](docs/setup.md#verify-a-deployment) covers connector access, a fresh timestamp, an unchanged count with changed IDs, and cleanup. The [changelog](CHANGELOG.md) separates live observations from offline coverage.
