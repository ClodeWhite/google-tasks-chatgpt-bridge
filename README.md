# Google Tasks → ChatGPT Bridge

**[日本語で読む](README.ja.md)** · [Development notes](docs/development.md) · [Setup](docs/setup.md) · [How it works](docs/protocol.md) · [Changelog](CHANGELOG.md)

**“What changed in Google Tasks since I last checked?”** I built this bridge so I can ask ChatGPT that question even in a new conversation. Apps Script refreshes a private Google Sheet on demand, with no dedicated server or scheduled polling. The chat checks the sync time before reporting changes. Google Tasks stays read-only.

I made **50+ sync attempts** across chats by the time I published the project. For the release check, I varied the conditions in my own setup. **All 10 manual syncs succeeded.** [What I tested](docs/development.md#manual-checks)

![Offline example. Three tasks before and after. Book a room leaves the list and Test the mic joins it.](docs/changes.svg)

## What I learned from using it

A new chat could read my task list even though the last sync was **three days old**. It had missed the refresh step. I moved the [instructions](config.example.tsv) into the private workbook so each chat could find them without relying on earlier conversations.

- **Can I trust this update?** The chat checks the request ID, completion state and sync time. If the rows are old, it withholds the result even when the state says `DONE`.
- **Did anything change?** In one check, a task appeared and another disappeared. The total stayed the same. Comparing list and task IDs caught both changes. A title edit alone keeps the same identity.

## My role

I chose the architecture, when to sync and how to verify the result. I configured the deployment, reviewed privacy risks, simplified parts of the code and tested changes across chats. I used generative AI to compare approaches and draft much of the code, tests and documentation. [Why I chose Sheets and skipped scheduled polling](docs/development.md#decisions-i-made)

## Try it offline

From a local copy, run these commands with Node.js 22 or newer. No accounts, credentials or package installation are needed.

```sh
node demo/run.mjs
node --test
```

The [demo](demo/run.mjs) runs [Code.gs](Code.gs) against simulated Google services. It reproduces the example above and then gives the [reference client](demo/verify.mjs) a cached snapshot to reject. The [tests](test/) also cover replay, concurrent edits, pagination failures and empty lists.

## Use it with ChatGPT

After [setup](docs/setup.md), start a new chat with a connector that can search Drive and write Sheets formulas.

> Find Google Tasks ChatGPT Bridge in Google Drive. Follow its config to refresh Google Tasks. Verify the sync time, then report additions, removals and the total. If you cannot verify the refresh, say so.

The web app accepts anonymous requests and runs as its deployer. Only status and timing leave the endpoint. Keep the sheet and deployment URL private and use one caller at a time. [Access and limitations](docs/setup.md#before-you-start)
