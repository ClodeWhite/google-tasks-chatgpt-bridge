import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, iso } from '../demo/fixture.mjs';
import { verify } from '../demo/verify.mjs';

function sample() {
  const f = fixture();
  f.get();
  const previous = structuredClone(f.snapshot);
  previous[1][14] = iso(-1000);
  return {
    request: { nonce: f.nonce, requestedAt: iso(-500) },
    control: { nonce: f.row[0], status: f.row[1] },
    checkedAt: iso(1000), previous, current: f.snapshot,
  };
}

test('equal counts and identical titles can hide a different list and task pair', () => {
  const data = sample();
  data.current[1][1] = 'another-list';
  const result = verify(data);
  assert.equal(result.total, 1);
  assert.deepEqual(result.changes, { added: ['Example'], removed: ['Example'] });
});

test('a rename keeps identity, an unavailable baseline does not imply additions', () => {
  const data = sample();
  data.current[1][3] = 'Changed';
  assert.deepEqual(verify(data).changes, { added: [], removed: [] });
  assert.equal(verify({ ...data, previous: null }).changes, null);
});

test('DONE cannot validate a previous snapshot, a different request or future rows', () => {
  const data = sample();
  for (const override of [
    { current: data.previous },
    { control: { ...data.control, nonce: 'different' } },
    { control: { ...data.control, status: 'RUNNING' } },
    { checkedAt: iso(-1) },
    { checkedAt: 'no timestamp' },
    { request: { ...data.request, requestedAt: iso().slice(0, -1) } },
  ]) {
    const result = verify({ ...data, ...override });
    assert.equal(result.verified, false);
    assert.deepEqual(Object.keys(result), ['verified', 'reason']);
  }
});

test('duplicate IDs, bad headers, partial rows and mixed timestamps fail closed', () => {
  for (const change of [
    rows => { rows.push(rows[1]); },
    rows => { rows[0][14] = 'other'; },
    rows => { rows[1][0] = ''; },
    rows => { rows.push([...rows[1]]); rows[2][0] = 'extra'; rows[2][14] = iso(1); },
  ]) {
    const data = sample();
    change(data.current);
    assert.equal(verify(data).verified, false);
  }
});

test('empty data requires a current success receipt, blank trailing rows are ignored', () => {
  const data = sample();
  data.current[1].fill('');
  const csv = { ok: true, status: 'synced', syncedAt: iso(500) };
  for (const receipt of [undefined, { ...csv, ok: false }, { ...csv, syncedAt: iso(-2000) }]) {
    assert.equal(verify({ ...data, csv: receipt }).verified, false);
  }
  const result = verify({ ...data, csv });
  assert.equal(result.total, 0);
  assert.deepEqual(result.changes, { added: [], removed: ['Example'] });
});
