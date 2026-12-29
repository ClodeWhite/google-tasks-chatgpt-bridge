# Design decisions and field tests

[日本語で読む](development.ja.md) · [Project overview](../README.md) · [Version history](../CHANGELOG.md)

Two runs changed how I judge a sync. In one chat I could read the whole list, but it was **three days old**. In another, the import formula showed `#N/A` even though the sync time had advanced and my new task was there. Now I check that the request ID, completion state and timestamp all point to the same update.

## Manual checks

| When | What I observed in my own Google account |
| --- | --- |
| During development, up to publication | **50+ sync attempts** across multiple ChatGPT conversations and conditions, including troubleshooting and retries. |
| When I made the repository public | **10 of 10 manual syncs succeeded (100%)** under varying conditions. |

The percentage covers only those ten checks on my private deployment. I haven't measured long-term reliability. Task data and logs stay private.

Two cases from development shaped the [sync protocol](protocol.md).

- **The count stayed the same.** Checking list and task IDs revealed one new entry and one missing entry. I report the latter as missing because it could have moved or become inaccessible. The [demo](../demo/run.mjs) recreates this case with fictional tasks.
- **A connection dropped during a write.** I couldn't tell whether the request had gone through. The first step on retry is to read the control row and check for an active request before sending another one.

## Decisions I made

**When should it run?** A one-minute timer would schedule 1,440 runs even on a day I never checked my tasks. I chose to accept a short wait when I ask for an update. The chat removes the trigger formula once the request finishes.

**Why Google Sheets?** My chat could already find a spreadsheet in Drive and write a formula. I put the [instructions](../config.example.tsv) next to the data so a new chat could discover the same steps. Apps Script reads Google Tasks. I can inspect the request state and sync time in the sheet without running a separate server. This setup assumes one caller at a time.

**Could the chat read the key?** An early proposal put a reusable key in the same sheet the chat could read. I raised that concern and chose a single-use request ID with a two-minute window to start the sync. This limits replay. The [web app](setup.md#before-you-start) still accepts anonymous requests, so I keep the sheet and deployment URL private. Its response contains only status and timing.

## How I worked with AI

I used generative AI to research options, identify failure cases and draft much of the script, tests and documentation. I chose the architecture, configured the deployment and reviewed permissions and public files for privacy risks. I edited parts of the code for clarity and removed redundant work. I also opened fresh chats and checked their answers against my task list.

## How the code evolved

| Version | Change and rationale |
| --- | --- |
| [1.0.0](https://github.com/ClodeWhite/google-tasks-chatgpt-bridge/blob/727e53606c9f579fdd465b0f686afc6a09ab9945/Code.gs#L60-L75) | A request triggered a sync. The script cleared old rows, wrote the header and then wrote the tasks. |
| [1.1.0](https://github.com/ClodeWhite/google-tasks-chatgpt-bridge/blob/6ec445b09f9ba65cd074a9c3f536e5989c4cd2dd/config.example.tsv) | Instructions in the private sheet gave a new chat a way to start and verify a sync without earlier messages. |
| [1.2.0](https://github.com/ClodeWhite/google-tasks-chatgpt-bridge/blob/307d73c6d8ad06dfc69cfebd4ce7e292987c0297/Code.gs#L142-L152) | One `setValues()` call writes the header, tasks and blanks for obsolete rows together. |
| [1.2.1](https://github.com/ClodeWhite/google-tasks-chatgpt-bridge/blob/1c48daae7b04137ddaf13743b4065b3cd7138986/Code.gs#L118-L164) | After fetching every page, the script checks that the request still belongs to the caller before it changes the sheet. |

For a nonempty list replacing another nonempty list, updating cell contents went from **three calls to one**. This count excludes formatting and status updates. I haven't benchmarked elapsed time.

## What you can reproduce

The [offline run](https://github.com/ClodeWhite/google-tasks-chatgpt-bridge/actions/runs/52570624295) passed the demo and **21 tests in each of three time zones** using simulated Google services. The [reference client](../demo/verify.mjs) rejects stale rows even if the request says `DONE`. In a live chat the caller follows the [protocol](protocol.md#verify-before-reporting). Each deployment needs its own [live check](setup.md#verify-a-deployment).
