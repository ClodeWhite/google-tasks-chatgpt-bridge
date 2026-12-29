// Reference client for the offline demo. Pass Sheets timestamps as Date
// instances or ISO strings with an explicit time zone, never formatted labels.
function millis(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value !== 'string' || !/T.*(?:Z|[+-]\d\d:\d\d)$/.test(value)) return NaN;
  return Date.parse(value);
}

function index(snapshot) {
  if (!Array.isArray(snapshot)) return null;
  const [header, ...rows] = snapshot;
  if (header?.[0] !== 'task_id' || header[1] !== 'task_list_id' ||
      header[3] !== 'title' || header[14] !== 'synced_at') return null;

  const tasks = new Map();
  let stamp;
  for (const row of rows) {
    if (!Array.isArray(row)) return null;
    if (row.every(cell => cell === '' || cell == null)) continue;
    if (!row[0] || !row[1]) return null;
    const key = JSON.stringify([row[1], row[0]]);
    const time = millis(row[14]);
    if (tasks.has(key) || !Number.isFinite(time) || (stamp !== undefined && stamp !== time)) {
      return null;
    }
    tasks.set(key, row[3]);
    stamp = time;
  }
  return { tasks, stamp };
}

function difference(a, b) {
  return [...a].filter(([key]) => !b.has(key)).map(([, title]) => title);
}

function reject(reason) {
  return { verified: false, reason };
}

export function verify({ request, control, previous, current, checkedAt, csv }) {
  if (!request?.nonce || control?.nonce !== request.nonce || control.status !== 'DONE') {
    return reject('Request not confirmed');
  }

  const before = previous == null ? null : index(previous);
  const after = index(current);
  if ((previous != null && !before) || !after) return reject('Inconsistent snapshot');

  // With zero rows there is no timestamp in column O. Require the CSV receipt.
  let time = after.stamp;
  if (after.tasks.size === 0) {
    if (csv?.ok !== true || csv.status !== 'synced') return reject('Missing empty snapshot receipt');
    time = millis(csv.syncedAt);
  }
  if (!(millis(request.requestedAt) <= time && time <= millis(checkedAt)) ||
      (before?.stamp !== undefined && time <= before.stamp)) {
    return reject('Stale or invalid timestamp');
  }

  return {
    verified: true,
    timestamp: new Date(time).toISOString(),
    total: after.tasks.size,
    changes: before ? {
      added: difference(after.tasks, before.tasks),
      removed: difference(before.tasks, after.tasks),
    } : null,
  };
}
