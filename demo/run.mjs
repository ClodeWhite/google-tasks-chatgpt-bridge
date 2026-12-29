import assert from 'node:assert/strict';
import { fixture, iso } from './fixture.mjs';
import { verify } from './verify.mjs';

// Both snapshots come from the repository's Code.gs, running against fakes.
const bridge = fixture();
const agenda = { id: 'A', title: 'Send agenda' };
const slides = { id: 'B', title: 'Review slides' };
const room = { id: 'C', title: 'Book a room' };
const mic = { id: 'D', title: 'Test the mic' };
bridge.tasks = () => ({ items: [agenda, slides, room] });
bridge.row.length = 0;
bridge.manual();
const previous = bridge.snapshot;

bridge.now += 60000;
const request = { nonce: bridge.nonce, requestedAt: iso(60000) };
bridge.row.splice(0, 4, request.nonce, 'PENDING', request.requestedAt, 'ok');
bridge.tasks = () => ({ items: [agenda, slides, mic] });
const response = bridge.get();
assert.match(response, /true,synced/);
const control = { nonce: bridge.row[0], status: bridge.row[1] };
const evidence = { request, control, previous, checkedAt: iso(62000) };

const fresh = verify({ ...evidence, current: bridge.snapshot });
assert.equal(fresh.verified, true);
assert.equal(fresh.total, 3);
assert.deepEqual(fresh.changes, { added: [mic.title], removed: [room.title] });

// Simulate a caller reading cached task rows even though the control row says DONE.
const cached = verify({ ...evidence, current: previous });
assert.deepEqual(cached, { verified: false, reason: 'Stale or invalid timestamp' });

console.log('Google Tasks Bridge  /  offline demo  /  synthetic data');
console.log('Verified  |  %d tasks before, %d after', previous.length - 1, fresh.total);
console.log('Added     |  %s', fresh.changes.added.join(', '));
console.log('Removed   |  %s', fresh.changes.removed.join(', '));
console.log('Rejected  |  Cached snapshot with DONE  |  %s', cached.reason);
