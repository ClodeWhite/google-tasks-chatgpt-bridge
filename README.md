# Google Tasks → ChatGPT Bridge

**[日本語で読む](README.ja.md)** · [Setup](docs/setup.md) · [How it works](docs/protocol.md) · [Changes in 1.2.1](CHANGELOG.md)

Ask ChatGPT **“What changed in my Google Tasks?”** The bridge refreshes a private Google Sheet on demand. The caller checks that the result is fresh before reporting changes. Google Tasks stays read-only. No dedicated server or scheduled polling is required.

![Offline example. Three tasks before and after. Book a room leaves the list and Test the mic joins it.](docs/changes.svg)

## Why I built it

A new chat once gave me an answer from a three-day-old spreadsheet. It could read the tasks, but it had missed the refresh step. I moved the [instructions](config.example.tsv) into the private workbook so a new chat could find them without relying on chat history.

Two checks make the answer useful.

- **Is it current?** The caller matches the request ID, completion state and snapshot time. If the sheet still holds old rows, it withholds the result even when the state says `DONE`.
- **What changed?** Comparing list and task IDs catches changes that a count misses. A title edit keeps the same identity. A missing ID can mean the task moved or became inaccessible.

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
