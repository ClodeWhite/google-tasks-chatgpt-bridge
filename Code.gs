const CONFIG = {
  SPREADSHEET_ID: 'YOUR_SPREADSHEET_ID',
  SHEET_NAME: 'Tasks',
};

const HEADERS = [
  'task_id',
  'task_list_id',
  'task_list',
  'title',
  'notes',
  'due_date',
  'status',
  'completed_at',
  'updated_at',
  'parent_id',
  'position',
  'deleted',
  'hidden',
  'web_view_link',
  'synced_at',
];

function syncGoogleTasks() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const sheet = ss.getSheetByName(CONFIG.SHEET_NAME);

  if (!sheet) {
    throw new Error(`Sheet not found: ${CONFIG.SHEET_NAME}`);
  }

  const taskLists = getAllTaskLists();
  const rows = [];
  const syncedAt = new Date();

  for (const taskList of taskLists) {
    const tasks = getAllTasks(taskList.id);

    for (const task of tasks) {
      rows.push([
        task.id || '',
        taskList.id || '',
        taskList.title || '',
        task.title || '',
        task.notes || '',
        parseDueDate(task.due),
        task.status || '',
        parseDateTime(task.completed),
        parseDateTime(task.updated),
        task.parent || '',
        task.position || '',
        task.deleted === true,
        task.hidden === true,
        task.webViewLink || '',
        syncedAt,
      ]);
    }
  }

  const lastRow = sheet.getLastRow();

  if (lastRow > 1) {
    sheet
      .getRange(2, 1, lastRow - 1, HEADERS.length)
      .clearContent();
  }

  sheet
    .getRange(1, 1, 1, HEADERS.length)
    .setValues([HEADERS]);

  if (rows.length > 0) {
    sheet
      .getRange(2, 1, rows.length, HEADERS.length)
      .setValues(rows);

    sheet
      .getRange(2, 6, rows.length, 1)
      .setNumberFormat('yyyy-mm-dd');

    sheet
      .getRange(2, 8, rows.length, 2)
      .setNumberFormat('yyyy-mm-dd hh:mm:ss');

    sheet
      .getRange(2, 15, rows.length, 1)
      .setNumberFormat('yyyy-mm-dd hh:mm:ss');
  }

  console.log(
    `Synced ${rows.length} tasks from ${taskLists.length} task lists.`
  );
}

function getAllTaskLists() {
  const result = [];
  let pageToken = null;

  do {
    const options = {
      maxResults: 1000,
    };

    if (pageToken) {
      options.pageToken = pageToken;
    }

    const response = Tasks.Tasklists.list(options);

    if (response.items) {
      result.push(...response.items);
    }

    pageToken = response.nextPageToken || null;
  } while (pageToken);

  return result;
}

function getAllTasks(taskListId) {
  const result = [];
  let pageToken = null;

  do {
    const options = {
      maxResults: 100,
      showCompleted: true,
      showHidden: true,
      showDeleted: false,
      showAssigned: true,
    };

    if (pageToken) {
      options.pageToken = pageToken;
    }

    const response = Tasks.Tasks.list(taskListId, options);

    if (response.items) {
      result.push(...response.items);
    }

    pageToken = response.nextPageToken || null;
  } while (pageToken);

  return result;
}

function parseDueDate(value) {
  if (!value) return '';

  const datePart = value.substring(0, 10);
  const [year, month, day] = datePart.split('-').map(Number);

  return new Date(year, month - 1, day);
}

function parseDateTime(value) {
  if (!value) return '';
  return new Date(value);
}

// One-time nonce protected on-demand sync endpoint
function doGet(e) {
  const receivedNonce =
    e && e.parameter ? String(e.parameter.nonce || '') : '';

  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const control = ss.getSheetByName('Control');

  if (!control) {
    return csvResponse(false, 'no_control', '');
  }

  const lock = LockService.getScriptLock();

  if (!lock.tryLock(5000)) {
    return csvResponse(false, 'busy', '');
  }

  try {
    const [expectedNonce, status, requestedAt] =
      control.getRange('A2:C2').getValues()[0];

    const requestedMs =
      requestedAt instanceof Date
        ? requestedAt.getTime()
        : Date.parse(String(requestedAt || ''));

    const ageMs = Date.now() - requestedMs;

    const valid =
      receivedNonce &&
      receivedNonce === String(expectedNonce || '') &&
      status === 'PENDING' &&
      Number.isFinite(ageMs) &&
      ageMs >= 0 &&
      ageMs <= 2 * 60 * 1000;

    if (!valid) {
      return csvResponse(false, 'unauthorized_or_expired', '');
    }

    control.getRange('B2').setValue('RUNNING');
    SpreadsheetApp.flush();

    syncGoogleTasks();

    const finishedAt = new Date();

    control.getRange('B2').setValue('DONE');
    SpreadsheetApp.flush();

    return csvResponse(
      true,
      'synced',
      finishedAt.toISOString()
    );

  } catch (err) {
    control.getRange('B2').setValue('ERROR');
    SpreadsheetApp.flush();

    console.error(err);

    return csvResponse(false, 'error', '');

  } finally {
    lock.releaseLock();
  }
}

function csvResponse(ok, status, syncedAt) {
  return ContentService
    .createTextOutput(
      `ok,status,syncedAt\n${ok},${status},${syncedAt}`
    )
    .setMimeType(ContentService.MimeType.CSV);
}
