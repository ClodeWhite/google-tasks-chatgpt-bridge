import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { randomBytes } from 'node:crypto';

export const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const source = read('Code.gs');
export const now = Date.UTC(2025, 0, 2, 4);
export const iso = (offset = 0) => new Date(now + offset).toISOString();

// Model the Apps Script boundaries only. No network, credentials or live tasks.
export function fixture() {
  const nonce = randomBytes(16).toString('hex');
  const row = [nonce, 'PENDING', iso(), 'ok'];
  const state = {
    now, row, nonce, bound: true, busy: false, releases: 0, opens: 0, calls: 0,
    writes: 0, transitions: [], formulas: ['', '', ''], snapshot: [], capacity: 2,
    lists: () => ({ items: [{ id: 'list' }] }),
    tasks: () => ({ items: [{ id: 'a', title: 'Example' }] }),
  };
  state.Clock = class extends Date {
    constructor(...args) { super(...(args.length ? args : [state.now])); }
    static now() { return state.now; }
  };
  const control = {
    getLastRow: () => row.length ? 2 : 0,
    getRange(range) {
      if (range === 'A1:F2') return { setValues([header, init]) {
        state.header = Array.from(header);
        row.push(...init);
      } };
      if (range === 'B2') return { setValue(value) {
        row[1] = value;
        state.transitions.push(value);
      } };
      if (range === 'D2') return { getFormula: () => state.trigger || '' };
      assert.match(range, /^A2:[BCD]2$/);
      return {
        getValues: () => [row.slice(0, range.charCodeAt(3) - 64)],
        getFormulas: () => [state.formulas],
      };
    },
  };
  const tasks = {
    getLastRow: () => state.snapshot.length,
    getMaxRows: () => state.capacity,
    insertRowsAfter(start, count) {
      assert.equal(start, state.capacity);
      state.capacity += count;
    },
    getRange(r, c, height, width) {
      return {
        getValues: () => [state.snapshot[0]],
        setValues(rows) {
          assert.deepEqual([r, c, height, width], [1, 1, rows.length, 15]);
          assert.ok(rows.length <= state.capacity && rows.every(v => v.length === width));
          state.writes++;
          state.snapshot = structuredClone(rows);
        },
        setNumberFormat() {},
      };
    },
  };
  const tabs = { Control: control, Tasks: tasks, config: {} };
  state.tabs = tabs;
  const book = { getId: () => 'bound', getSheetByName: name => tabs[name] };
  const globals = {
    Date: state.Clock,
    LockService: { getScriptLock: () => ({
      tryLock: () => !state.busy, releaseLock: () => state.releases++,
    }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => key === 'SPREADSHEET_ID' && state.bound ? 'bound' : null,
      setProperty(key, value) {
        assert.deepEqual([key, value], ['SPREADSHEET_ID', 'bound']);
        state.bound = true;
      },
    }) },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => book,
      openById(id) { state.opens++; assert.equal(id, 'bound'); return book; },
      flush() {},
    },
    Tasks: {
      Tasklists: { list(opts) { state.calls++; return state.lists(opts); } },
      Tasks: { list: (id, opts) => state.tasks(id, opts) },
    },
    ContentService: {
      MimeType: { CSV: 'csv' },
      createTextOutput: text => ({ setMimeType(type) { assert.equal(type, 'csv'); return text; } }),
    },
  };
  runInNewContext(source, globals, { filename: 'Code.gs' });
  state.get = (key = nonce) => globals.doGet({ parameter: { nonce: key } });
  state.doGet = globals.doGet;
  state.manual = globals.syncGoogleTasks;
  return state;
}
