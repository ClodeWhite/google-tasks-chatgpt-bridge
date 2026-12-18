# Google Tasks → ChatGPT Bridge

A lightweight, on-demand bridge that lets ChatGPT read Google Tasks through Google Sheets and Google Apps Script. It mirrors the current task list when requested, without a scheduled trigger or self-hosted backend.

**Status:** v1.0 MVP. The original workflow has been tested end to end, but refreshes from other ChatGPT conversations are not consistently reliable yet.

## How it works

```mermaid
sequenceDiagram
    participant C as ChatGPT
    participant S as Google Sheets
    participant A as Apps Script
    participant T as Google Tasks
    C->>S: Write one-time nonce and IMPORTDATA
    S->>A: HTTPS request with nonce
    A->>A: Validate nonce, age and status
    A->>T: Read task lists and tasks
    T-->>A: Task data
    A->>S: Replace Tasks snapshot, mark DONE
    A-->>S: CSV status
    C->>S: Verify freshness, read and clean up
```

- Fetches task lists and tasks with pagination, including completed, hidden and assigned tasks. Deleted tasks are excluded.
- Replaces the previous snapshot rather than appending history.
- Accepts a single-use random nonce within two minutes, with a script lock to prevent duplicate execution.

## Setup

1. Create a **private** Google spreadsheet with two tabs, `Tasks` and `Control`. Leave `Tasks` empty. In `Control`, set A1:D2 as follows:

| nonce | status | requested_at | trigger |
| --- | --- | --- | --- |
| | IDLE | | |

2. Open **Extensions → Apps Script**. Copy [`Code.gs`](Code.gs) into the editor and replace `YOUR_SPREADSHEET_ID` with your own spreadsheet ID (from the Sheet URL). Use the same time zone for the script and spreadsheet.
3. Under **Services**, add the [Google Tasks advanced service](https://developers.google.com/apps-script/advanced/tasks) (`Tasks`, v1). If using a custom Google Cloud project, enable the Google Tasks API there as well.
4. Run `syncGoogleTasks` once from the editor and grant the required permissions. Confirm that the `Tasks` tab is populated automatically.
5. Select **Deploy → New deployment → Web app**. Execute as **Me** and allow access to **Anyone** (including anonymous requests, if available for your account). Copy the `/exec` URL and keep it private. Do not add any scheduled triggers.
6. Connect ChatGPT to Google Drive/Sheets with read and write access to your spreadsheet. Your ChatGPT environment must be able to enter actual formulas in Sheets. If Sheets asks to allow external imports, approve only your trusted deployment URL.

## On-demand usage

Give ChatGPT the spreadsheet location, your Web App URL and this workflow. A user can also perform these steps manually.

1. Confirm no sync is running. Write a fresh random nonce (at least 128 bits of randomness) to `Control!A2`, `PENDING` to `B2`, and the current time as a fixed date/time or ISO 8601 timestamp with time zone to `C2`. Do not use volatile formulas such as `NOW()` or `RAND()`.
2. Immediately enter the formula below in `D2` (replace the URL placeholder). Leave room for the CSV response in D2:F3.

```excel
=IMPORTDATA("YOUR_WEB_APP_EXEC_URL?nonce=" & ENCODEURL(A2))
```

3. Wait for `B2` to become `DONE` and check the returned status. Read the `Tasks` tab only after verifying `synced_at` is from this request. For an empty snapshot, require a successful current response and `DONE`. If freshness cannot be confirmed, report the sync as unverified.
4. After reading, clear `A2`, `C2` and the formula in `D2`, then reset `B2` to `IDLE`. If a request fails or expires, wait until it is no longer running, clean up and retry with a new nonce.

Example request: *Sync my Google Tasks, verify the timestamp, then summarize my unfinished tasks.*

## Security and limitations

- Keep the spreadsheet, deployment URL and live nonce private. Anyone who can edit `Control` can initiate a sync. The public-facing endpoint runs as the deploying account and returns only status, never task contents. The nonce is a limited replay protection mechanism, not full user authentication.
- No scheduled Apps Script polling or dedicated server is needed. Remove `IMPORTDATA` after use because Sheets can refresh persistent import formulas automatically. Normal Google service quotas apply.
- `IMPORTDATA` can be delayed, cached or throttled. Some ChatGPT conversations may lack the required spreadsheet-write capabilities. Reading the sheet alone does not refresh it.
- Use trusted task data. The current script writes task strings directly to Sheets, so text beginning with `=` can be interpreted as a formula. Hardening this behavior is planned.

## Next version

Improve refresh reliability across conversations, make freshness checks more robust, and harden spreadsheet data handling.

References: [Apps Script web apps](https://developers.google.com/apps-script/guides/web) · [Google Tasks service](https://developers.google.com/apps-script/advanced/tasks) · [Sheets import functions](https://support.google.com/docs/answer/12188454) · [Range.setValues](https://developers.google.com/apps-script/reference/spreadsheet/range#setvaluesvalues)
