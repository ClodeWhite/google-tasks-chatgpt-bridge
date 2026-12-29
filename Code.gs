// Google Tasks → ChatGPT Bridge. Use a script bound to a private spreadsheet.
const HEADERS = [
  'task_id', 'task_list_id', 'task_list', 'title', 'notes', 'due_date',
  'status', 'completed_at', 'updated_at', 'parent_id', 'position', 'deleted',
  'hidden', 'web_view_link', 'synced_at',
];
const CONTROL_HEADERS = [
  'nonce', 'status', 'requested_at', 'trigger', 'result_status', 'result_synced_at',
];
const NONCE_TTL_MS = 120000;

// Run once from the bound editor. Web apps have no active spreadsheet context.
function syncGoogleTasks() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Bridge busy.');

  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    if (!book) throw new Error('Run this from the bound Apps Script editor.');
    const control = book.getSheetByName('Control');
    if (!control || !book.getSheetByName('config') || !book.getSheetByName('Tasks')) {
      throw new Error('Create Tasks, config and Control first.');
    }
    if (control.getLastRow() === 0) {
      control.getRange('A1:F2').setValues([CONTROL_HEADERS, ['', 'IDLE', '', '', '', '']]);
    }
    if (!isIdle_(control)) {
      throw new Error('Control must be idle and clear before manual sync.');
    }
    const count = writeSnapshot_(book, () => isIdle_(control));
    SpreadsheetApp.flush();
    PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', book.getId());
    return count;
  } finally {
    lock.releaseLock();
  }
}

// Only the caller writes PENDING and clears a finished request.
function doGet(e) {
  const nonce = e && e.parameter && e.parameter.nonce;
  const denied = () => csv_(false, 'unauthorized_or_expired');
  if (typeof nonce !== 'string' || !/^[A-Za-z0-9_+\/-]{22,128}={0,2}$/.test(nonce)) return denied();
  if (e.parameters && e.parameters.nonce && e.parameters.nonce.length !== 1) return denied();

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return csv_(false, 'busy');

  let control;
  let claimed = false;
  try {
    const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    if (!id) return csv_(false, 'error');
    const book = SpreadsheetApp.openById(id);
    control = book.getSheetByName('Control');
    if (!control) return csv_(false, 'no_control');

    const request = control.getRange('A2:C2');
    const [expected, state, requestedAt] = request.getValues()[0];
    if (state !== 'PENDING' || nonce !== expected || request.getFormulas()[0].some(Boolean)) {
      return denied();
    }
    if (!isFresh_(requestedAt)) return denied();

    control.getRange('B2').setValue('RUNNING');
    claimed = true;
    SpreadsheetApp.flush();
    writeSnapshot_(book, () => ownsRequest_(control, nonce));
    SpreadsheetApp.flush();
    if (!finish_(control, nonce, 'DONE')) return csv_(false, 'error');
    return csv_(true, 'synced', new Date().toISOString());
  } catch (error) {
    // Never return or log provider exceptions, which may contain private data.
    if (claimed) {
      try {
        finish_(control, nonce, 'ERROR');
      } catch (writeError) {
        // The caller must check Control before retrying an ambiguous write.
      }
    }
    return csv_(false, 'error');
  } finally {
    lock.releaseLock();
  }
}

function isFresh_(value) {
  const zoned = typeof value === 'string' && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(value);
  if (!(value instanceof Date) && !zoned) return false;
  const age = Date.now() - (zoned ? Date.parse(value) : value.getTime());
  return Number.isFinite(age) && age >= 0 && age <= NONCE_TTL_MS;
}

function isIdle_(control) {
  const [nonce, status, time, trigger] = control.getRange('A2:D2').getValues()[0];
  return status === 'IDLE' && nonce === '' && time === '' && trigger === '' &&
    !control.getRange('D2').getFormula();
}

function ownsRequest_(control, nonce) {
  const [current, status] = control.getRange('A2:B2').getValues()[0];
  return current === nonce && status === 'RUNNING';
}

function finish_(control, nonce, state) {
  if (!ownsRequest_(control, nonce)) return false;
  control.getRange('B2').setValue(state);
  SpreadsheetApp.flush();
  return true;
}

function csv_(ok, status, syncedAt = '') {
  return ContentService.createTextOutput(
    `ok,status,syncedAt\n${ok},${status},${syncedAt}`
  ).setMimeType(ContentService.MimeType.CSV);
}

function writeSnapshot_(book, mayWrite) {
  const sheet = book.getSheetByName('Tasks');
  if (!sheet) throw new Error('Missing Tasks tab.');
  const last = sheet.getLastRow();
  if (last > 0) {
    const header = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    if (HEADERS.some((key, i) => key !== header[i])) {
      throw new Error('Unexpected Tasks header. Use a dedicated, empty tab.');
    }
  }

  // Finish every API page before touching the previous snapshot.
  const rows = [HEADERS];
  const syncedAt = new Date();
  forEachPage_(options => Tasks.Tasklists.list({ maxResults: 1000, ...options }), list => {
    if (!list.id) throw new Error('Missing list ID.');
    forEachPage_(options => Tasks.Tasks.list(list.id, {
      maxResults: 100, showCompleted: true, showHidden: true,
      showAssigned: true, showDeleted: false, ...options,
    }), task => {
      if (!task.id) throw new Error('Missing task ID.');
      rows.push([
        text_(task.id), text_(list.id), text_(list.title), text_(task.title),
        text_(task.notes), dueDate_(task.due), text_(task.status),
        task.completed ? new Date(task.completed) : '',
        task.updated ? new Date(task.updated) : '',
        text_(task.parent), text_(task.position), task.deleted === true,
        task.hidden === true, text_(task.webViewLink), syncedAt,
      ]);
    });
  });

  // The lock excludes other script executions, but independent editors can
  // change the request during pagination. Recheck before mutating the grid.
  if (!mayWrite()) throw new Error('Request changed during refresh.');
  const count = rows.length - 1;
  const capacity = sheet.getMaxRows();
  if (rows.length > capacity) sheet.insertRowsAfter(capacity, rows.length - capacity);
  // Blank obsolete rows in the same write, including a transition to zero tasks.
  while (rows.length < last) rows.push(Array(HEADERS.length).fill(''));
  sheet.getRange(1, 1, rows.length, HEADERS.length).setValues(rows);
  if (count) {
    sheet.getRange(2, 6, count, 1).setNumberFormat('yyyy-mm-dd');
    sheet.getRange(2, 8, count, 2).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sheet.getRange(2, 15, count, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  }
  return count;
}

function forEachPage_(fetchPage, visit) {
  const seen = new Set();
  let pageToken;
  do {
    const page = fetchPage(pageToken ? { pageToken } : {});
    if (!page || typeof page !== 'object' || Array.isArray(page) ||
        (page.items !== undefined && !Array.isArray(page.items))) {
      throw new Error('Invalid page from Tasks.');
    }
    for (const item of page.items || []) visit(item);
    pageToken = page.nextPageToken;
    if (pageToken) {
      if (typeof pageToken !== 'string' || seen.has(pageToken)) {
        throw new Error('Invalid pagination token.');
      }
      seen.add(pageToken);
    }
  } while (pageToken);
}

// Sheets treats strings beginning with "=" as formulas. Preserve literal text.
function text_(value) {
  const s = value == null ? '' : String(value);
  return /^\s*[=+'@-]/.test(s) || /^\d+$/.test(s) ? "'" + s : s;
}

// Tasks due dates represent a calendar day. Keep the script and sheet zones equal.
function dueDate_(value) {
  if (!value) return '';
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}
