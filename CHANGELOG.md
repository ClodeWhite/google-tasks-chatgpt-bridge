# Changelog

## 1.2.1 · 2026-12-30

- Recheck the control row before writing the snapshot. A request replaced during pagination now stops before modifying the task grid. The sheet layout and protocol remain unchanged.
- Stop on malformed results and repeated page tokens. Add regression tests for these failure paths.
- Add a [runnable offline example](demo/run.mjs), a [reference client](demo/verify.mjs) and illustrated English and Japanese guides. The example demonstrates a changed task set with an unchanged count, then rejects cached rows.

The example uses synthetic data. [Live verification](docs/setup.md#verify-a-deployment) is a separate step for each deployment.

## 1.2.0 · 2026-12-30

The spreadsheet protocol remains **1.1**. [Existing installations](docs/setup.md#upgrade-from-11) need an editor run and a new deployment version to adopt these source changes.

- Bind the spreadsheet ID on the first editor run, initialize an empty control tab and declare read-only Tasks access in the manifest.
- Escape formula-like text, keep provider errors out of the response and refuse to overwrite an unrelated Tasks header.
- Fetch all pages before writing. Grow the grid when needed and blank old rows in the same data write. Recheck the request before changing its final state.
- Add offline tests, a verification checklist and explicit guidance for empty snapshots, uncertain writes and ID comparisons.

Validation covers the repository code with simulated Google services. Live deployment checks are separate.

## 1.1.0 · 2026-12-18

Moved discovery and caller instructions into the private `config` tab. Manual cross-conversation tests verified a new timestamp, additions and removals with an unchanged total, and cleanup to `IDLE`. A refresh also completed with an `IMPORTDATA` error, which motivated checking the snapshot directly.

## 1.0.0 · 2026-12-18

Introduced on-demand refresh through Sheets, a single-use request with a two-minute start window, paginated Google Tasks reads and a replaceable snapshot.
