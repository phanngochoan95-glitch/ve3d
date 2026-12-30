import assert from 'node:assert/strict';
import { createTransferSession } from '../design-transfer.js';
const origin = 'https://baogiacvcc.onrender.com';
const hashA = 'a'.repeat(64), hashB = 'b'.repeat(64), source = {}, otherSource = {};
let passed = 0;
function test(name, run) { run(); passed++; console.log('PASS ' + name); }
function harness() {
  const sends = [], changes = [], callbacks = new Map(); let nextTimer = 0;
  const session = createTransferSession({ send: (data, target) => sends.push({ data, target }), origin, source,
    onChange: s => changes.push(s), setTimer: cb => { callbacks.set(++nextTimer, cb); return nextTimer; }, clearTimer: id => callbacks.delete(id) });
  return { session, sends, changes, callbacks, ack: (id, hash, status, extra = {}) => session.handleMessage({ origin, source, data: { type: 'VCC_3D_ACK', schemaVersion: 1, transferId: id, snapshotSceneHash: hash, status, ...extra } }) };
}
test('posting is pending until an authenticated correlated acknowledgement arrives', () => {
  const h = harness(), input = { snapshotSceneHash: hashA, scene3d: '{"houseW":9}' };
  h.session.start(input, { id: 'A' }); input.scene3d = '{}';
  assert.equal(h.session.getState().status, 'pending'); assert.equal(h.sends[0].data.scene3d, '{"houseW":9}');
  assert.equal(h.ack('A', hashA, 'received'), true); assert.equal(h.session.getState().status, 'received');
  h.ack('A', hashA, 'calculated'); assert.equal(h.session.getState().status, 'calculated'); assert.equal(h.callbacks.size, 0);
  h.ack('A', hashA, 'frozen', { quoteId: 'quote-1' }); assert.equal(h.session.getState().quoteId, 'quote-1');
});
test('wrong origin, window, schema, transfer id and hash cannot acknowledge a transfer', () => {
  const h = harness(); h.session.start({ snapshotSceneHash: hashA }, { id: 'A' });
  const event = { origin, source, data: { type: 'VCC_3D_ACK', schemaVersion: 1, transferId: 'A', snapshotSceneHash: hashA, status: 'received' } };
  for (const changed of [{ origin: 'https://foreign.example' }, { source: otherSource }, { data: { ...event.data, schemaVersion: 2 } }, { data: { ...event.data, transferId: 'wrong' } }, { data: { ...event.data, snapshotSceneHash: hashB } }]) assert.equal(h.session.handleMessage({ ...event, ...changed }), false);
  assert.equal(h.session.getState().status, 'pending');
});
test('A to B keeps B and ignores delayed acknowledgements and regressions', () => {
  const h = harness(); h.session.start({ snapshotSceneHash: hashA }, { id: 'A' }); h.session.start({ snapshotSceneHash: hashB }, { id: 'B' });
  assert.equal(h.ack('A', hashA, 'frozen'), false); h.ack('B', hashB, 'calculated');
  assert.equal(h.ack('B', hashB, 'received'), false); assert.equal(h.session.getState().transferId, 'B'); assert.equal(h.session.getState().status, 'calculated');
  assert.throws(() => { h.session.getState().status = 'frozen'; }, TypeError);
});
test('pending timeout reports failure without pretending receiver acceptance', () => {
  const h = harness(); h.session.start({ snapshotSceneHash: hashA }, { id: 'A' }); [...h.callbacks.values()][0]();
  assert.equal(h.session.getState().status, 'error'); assert.equal(h.session.getState().code, 'TRANSFER_TIMEOUT'); assert.equal(h.ack('A', hashA, 'calculated'), false);
});
test('an already queued timeout for A cannot fail the newer B transfer', () => {
  const h = harness(); h.session.start({ snapshotSceneHash: hashA }, { id: 'A' }); const staleTimer = [...h.callbacks.values()][0];
  h.session.start({ snapshotSceneHash: hashB }, { id: 'B' }); staleTimer(); assert.equal(h.session.getState().status, 'pending'); assert.equal(h.session.getState().transferId, 'B');
});
test('receiver rejection preserves the transfer identity and actionable reason', () => {
  const h = harness(); h.session.start({ snapshotSceneHash: hashA }, { id: 'A' });
  h.ack('A', hashA, 'error', { code: 'PANEL_UNSUPPORTED', message: 'VCC chỉ hỗ trợ 620/650 W' });
  assert.equal(h.session.getState().code, 'PANEL_UNSUPPORTED'); assert.match(h.session.getState().message, /620\/650/); assert.equal(h.callbacks.size, 0);
});
test('closed or failing transport fails clearly and cannot be changed by late ACK', () => {
  const session = createTransferSession({ send: () => { throw Error('Window closed'); }, origin, source });
  session.start({ snapshotSceneHash: hashA }, { id: 'A' }); assert.equal(session.getState().code, 'TRANSFER_SEND_FAILED'); session.dispose();
  assert.throws(() => session.start({ snapshotSceneHash: hashB }, { id: 'B' }), /disposed/);
});
console.log(`Design transfer: ${passed}/${passed} checks passed`);
