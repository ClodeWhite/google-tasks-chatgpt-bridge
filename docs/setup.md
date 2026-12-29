# Setup

[Overview](../README.md) · [Sync protocol](protocol.md) · [Upgrade from 1.1](#upgrade-from-11)

## Before you start

Use a dedicated, private spreadsheet. The snapshot includes notes, links, completed tasks, hidden tasks and tasks assigned to you. Anyone who can read the workbook can read the snapshot. Editors can also request a sync and may be able to modify its bound script.

This design uses a web app that accepts anonymous requests and runs as its deployer. The nonce limits replay. It does not identify the caller. Even rejected traffic can consume Google quotas. If your organization disallows this deployment mode, use the offline demo only.

Keep the workbook, project and endpoint within your own account. A nonce can appear in request logs. Clearing the import formula does not erase revision history. Never use real requests or task exports as examples. The public source and the offline demo need no access to your deployment.

## Install

1. Create a spreadsheet named **Google Tasks ChatGPT Bridge**. Create three tabs named exactly `Tasks`, `config` and `Control`. Leave `Tasks` and `Control` empty. The script owns the first 15 columns of `Tasks`.
2. In **Extensions → Apps Script**, replace the editor's sample code with [Code.gs](../Code.gs). Under **Project Settings**, show the [manifest](https://developers.google.com/apps-script/concepts/manifests). Copy [appsscript.json](../appsscript.json) into that file. Change its time zone from UTC to match the spreadsheet. This enables the [Tasks v1 advanced service](https://developers.google.com/apps-script/advanced/tasks). For a standard Google Cloud project, also enable the Google Tasks API in that project.
3. Save and run `syncGoogleTasks` once **from the bound editor**. Review the permissions. The manifest requests read-only Tasks and spreadsheet read/write access. The script initializes `Control`, writes the first snapshot and saves the spreadsheet ID in [Script Properties](https://developers.google.com/apps-script/guides/properties). Confirm `Control!B2` is `IDLE` and `Tasks!A1:O1` contains headers.
4. Choose **Deploy → New deployment → Web app**. Execute as yourself and allow **Anyone**, including signed-out users, so Sheets can fetch the status CSV. Keep the resulting [web app](https://developers.google.com/apps-script/guides/web) URL ending in `/exec` private. Do not install a time trigger.
5. Format `config!A2:B15` as **Plain text**. Copy the raw, tab-separated contents of [config.example.tsv](../config.example.tsv) starting at **A2**. Row 1 stays blank. Enter the deployment URL in **B5 only**. Keep `YOUR_WEB_APP_EXEC_URL` in **B6**. Its value must remain literal text, including the leading equals sign. Only `Control!D2` executes the formula.
6. Use a client with Google Drive search and Sheets read, write and formula support. If Sheets prompts for [external import access](https://support.google.com/docs/answer/12188454), inspect all import formulas in the workbook before approving. Clear a stopped, expired request before trying again with a new nonce.

## Verify a deployment

Use synthetic tasks in a test account if possible. A refresh copies **all** accessible task lists into the workbook.

- [ ] From a fresh chat, use the [example prompt](../README.md). Verify the intended workbook, `protocol_version` 1.1, a configured B5 and a clean `IDLE` row.
- [ ] Record the old IDs and timestamp. Replace one disposable test task with another in the same list. Refresh once. With no other changes, the count stays constant and exactly one ID enters and one leaves.
- [ ] Confirm the same request reaches `DONE` and passes the [freshness checks](protocol.md#verify-before-reporting). The endpoint response must contain only status and time.
- [ ] Check that the import formula and its output disappear and that only `IDLE` remains in `Control!A2:F3`. Reopening the spreadsheet should not trigger another request.

## Upgrade within 1.2

Keep the private configuration and script properties. Copy the updated `Code.gs` into the bound editor, save and deploy a new version of the existing web app. Complete the checklist above. Source changes on GitHub have no effect on an existing deployment until you update it.

## Upgrade from 1.1

Keep your working deployment until you have tested the new code. Back up the current script and note the deployment version privately. With `Control` idle, update the source and merge the example manifest into your existing project, preserving the local time zone and unrelated settings. Run step 3 to bind the ID. A previous inline ID is no longer used.

The 1.1 sheet layout still works. If updating the caller instructions, preserve B5 and the literal B6 template. Use **Deploy → Manage deployments → Edit → New version** to [update the existing deployment](https://developers.google.com/apps-script/concepts/deployments), then repeat the checks. If needed, select the previous version again. A Git commit alone does not update a deployed web app.

## Before sharing a copy

Keep deployment links, spreadsheet or script IDs, request values, task exports, screenshots and logs out of the repository. The ignore rules cover common local files only. Review file contents **and Git history**, including author and committer emails. Choose a contact address you are comfortable publishing or use a [GitHub noreply address](https://docs.github.com/en/account-and-profile/reference/email-addresses-reference).
