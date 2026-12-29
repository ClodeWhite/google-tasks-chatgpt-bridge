import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, iso, now, read } from '../demo/fixture.mjs';

test('first editor run initializes an empty Control tab and binds the spreadsheet', () => {
  const f = fixture();
  f.bound = false;
  f.row.length = 0;
  assert.equal(f.manual(), 1);
  assert.equal(f.bound, true);
  assert.deepEqual(f.header, ['nonce', 'status', 'requested_at', 'trigger',
    'result_status', 'result_synced_at']);
  assert.equal(f.row[1], 'IDLE');
  assert.equal(f.releases, 1);
});

test('manual sync respects active requests and residual import formulas', () => {
  const f = fixture();
  assert.throws(f.manual, /idle/);
  f.row.splice(0, 4, '', 'IDLE', '', '');
  f.trigger = '=IMPORTDATA()';
  assert.throws(f.manual, /idle/);
  assert.equal(f.calls, 0);
  assert.equal(f.releases, 2);
});

test('bad or repeated parameters are denied without opening the sheet', () => {
  const f = fixture();
  for (const event of [undefined, {}, { parameter: { nonce: 'short' } },
    { parameter: { nonce: f.nonce }, parameters: { nonce: [f.nonce, f.nonce] } }]) {
    assert.match(f.doGet(event), /unauthorized_or_expired/);
  }
  assert.equal(f.opens, 0);
});

test('invalid state, mismatched nonce, stale, future and volatile requests do no work', () => {
  for (const change of [
    f => { f.row[0] = 'other'; }, f => { f.row[1] = 'IDLE'; },
    f => { f.row[1] = 'RUNNING'; }, f => { f.row[2] = iso(-120001); },
    f => { f.row[2] = iso(1); }, f => { f.row[2] = 'invalid'; },
    f => { f.row[2] = iso().slice(0, -1); }, f => { f.formulas[2] = '=NOW()'; },
  ]) {
    const f = fixture();
    change(f);
    assert.match(f.get(), /unauthorized_or_expired/);
    assert.equal(f.calls, 0);
    assert.deepEqual(f.transitions, []);
    assert.equal(f.releases, 1);
  }
});

test('busy, uninitialized and missing Control return status only', () => {
  const f = fixture();
  f.busy = true;
  assert.match(f.get(), /false,busy,/);
  assert.equal(f.releases, 0);
  f.busy = false;
  f.bound = false;
  assert.match(f.get(), /false,error,/);
  f.bound = true;
  delete f.tabs.Control;
  assert.match(f.get(), /false,no_control,/);
  assert.equal(f.calls, 0);
  assert.equal(f.releases, 2);
});

test('120-second boundary succeeds once and CSV contains only status and time', () => {
  const f = fixture();
  f.row[2] = new f.Clock(now - 120000);
  assert.equal(f.get(), 'ok,status,syncedAt\ntrue,synced,' + iso());
  assert.match(f.get(), /unauthorized_or_expired/);
  assert.deepEqual(f.transitions, ['RUNNING', 'DONE']);
  assert.equal(f.calls, 1);
  assert.equal(f.releases, 2);
});

test('paginates both resources, grows the grid and preserves the 15-column contract', () => {
  const f = fixture();
  f.lists = o => o.pageToken ? { items: [{ id: 'b' }] }
    : { items: [{ id: 'a' }], nextPageToken: 'lists' };
  f.tasks = (id, o) => {
    assert.equal(f.row[1], 'RUNNING');
    assert.ok(o.showCompleted && o.showHidden && o.showAssigned && !o.showDeleted);
    return id === 'a' && !o.pageToken
      ? { items: [{ id: 'first', status: 'completed', hidden: true }], nextPageToken: 'more' }
      : { items: [{ id: 'second', status: 'needsAction' }] };
  };
  assert.match(f.get(), /true,synced/);
  assert.equal(f.capacity, 4);
  const [header, ...data] = f.snapshot;
  assert.equal(header.join(','), 'task_id,task_list_id,task_list,title,notes,due_date,status,' +
    'completed_at,updated_at,parent_id,position,deleted,hidden,web_view_link,synced_at');
  assert.deepEqual(data.map(r => r.slice(0, 2)), [['first', 'a'], ['second', 'a'], ['second', 'b']]);
  assert.equal(data[0][6], 'completed');
  assert.equal(data[0][12], true);
  assert.ok(data.every(r => r[14].toISOString() === iso()));
});

test('untrusted task strings are passed to setValues as escaped literals', () => {
  const f = fixture();
  f.lists = () => ({ items: [{ id: 'list', title: '=1+1' }] });
  f.tasks = () => ({ items: [{ id: 'task', title: '  =2+2', notes: '=3+3',
    position: '00001', due: '2025-01-02T00:00:00Z', updated: iso(-3000) }] });
  assert.match(f.get(), /true,synced/);
  const r = f.snapshot[1];
  assert.deepEqual(r.slice(2, 5), ["'=1+1", "'  =2+2", "'=3+3"]);
  assert.equal(r[10], "'00001");
  assert.deepEqual([r[5].getFullYear(), r[5].getMonth(), r[5].getDate()], [2025, 0, 2]);
  assert.equal(r[8].toISOString(), iso(-3000));
});

test('empty snapshot clears old rows, including every trailing cell', () => {
  const f = fixture();
  f.row.splice(0, 4, '', 'IDLE', '', '');
  f.manual();
  f.lists = () => ({});
  assert.equal(f.manual(), 0);
  assert.ok(f.snapshot[1].every(x => x === ''));
});

test('a later page failure leaves the old data intact and hides error details', () => {
  const f = fixture();
  f.row.splice(0, 4, '', 'IDLE', '', '');
  f.manual();
  const before = structuredClone(f.snapshot);
  f.row.splice(0, 4, f.nonce, 'PENDING', iso(), 'ok');
  f.tasks = (_, o) => {
    if (o.pageToken) throw new Error('private service message');
    return { items: [{ id: 'new' }], nextPageToken: 'more' };
  };
  assert.equal(f.get(), 'ok,status,syncedAt\nfalse,error,');
  assert.deepEqual(f.snapshot, before);
  assert.deepEqual(f.transitions, ['RUNNING', 'ERROR']);
  assert.equal(f.releases, 2);
});

test('an unrelated Tasks sheet is never overwritten', () => {
  const f = fixture();
  f.snapshot = [['Keep this']];
  assert.match(f.get(), /false,error,/);
  assert.deepEqual(f.snapshot, [['Keep this']]);
  assert.equal(f.calls, 0);
});

test('a replaced request cannot publish over the old snapshot or finalize a new request', () => {
  for (const change of [f => { f.row[0] = 'replacement'; }, f => { f.row[1] = 'PENDING'; }]) {
    const f = fixture();
    f.tasks = () => {
      change(f);
      return { items: [{ id: 'one' }, { id: 'two' }] };
    };
    assert.match(f.get(), /false,error,/);
    assert.equal(f.writes, 0);
    assert.equal(f.capacity, 2);
    assert.deepEqual(f.transitions, ['RUNNING']);
    assert.equal(f.releases, 1);
  }
});

test('a manual refresh yields to a new request received during pagination', () => {
  const f = fixture();
  f.row.splice(0, 4, '', 'IDLE', '', '');
  f.tasks = () => { f.row.splice(0, 4, f.nonce, 'PENDING', iso(), 'ok'); return {}; };
  assert.throws(f.manual, /changed/);
  assert.equal(f.writes, 0);
  assert.equal(f.row[1], 'PENDING');
  assert.equal(f.releases, 1);
});

test('an invalid page or a repeated page token fails without replacing data', () => {
  for (const response of [{ items: null }, { items: {} }, { nextPageToken: 'repeat' }]) {
    const f = fixture();
    f.lists = () => {
      if (f.calls > 2) throw new Error('Repeated token was not detected');
      return response;
    };
    assert.match(f.get(), /false,error,/);
    assert.equal(f.writes, 0);
    assert.ok(f.calls <= 2);
    assert.deepEqual(f.transitions, ['RUNNING', 'ERROR']);
  }
});

test('public template has a blank destination and a literal formula at B6', () => {
  const rows = read('config.example.tsv').trimEnd().split(/\r?\n/).map(r => r.split('\t'));
  assert.equal(rows.length, 14);
  assert.ok(rows.every(r => r.length === 2));
  assert.deepEqual(rows[1], ['protocol_version', '1.1']);
  assert.deepEqual(rows[3], ['web_app_url', '']);
  assert.deepEqual(rows[4], ['trigger_template', '=IMPORTDATA("YOUR_WEB_APP_EXEC_URL?nonce=" & ENCODEURL(A2))']);
  assert.deepEqual(rows[5], ['control_range', 'Control!A2:F3']);
});

test('manifest enables Tasks v1 with read-only Tasks scope', () => {
  const manifest = JSON.parse(read('appsscript.json'));
  assert.deepEqual(manifest.dependencies.enabledAdvancedServices,
    [{ userSymbol: 'Tasks', serviceId: 'tasks', version: 'v1' }]);
  assert.deepEqual(manifest.oauthScopes.sort(), [
    'https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/tasks.readonly',
  ]);
});
