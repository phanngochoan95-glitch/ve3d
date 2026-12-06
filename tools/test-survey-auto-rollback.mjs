// Control-flow regression: execute the real auto handler and force a later
// repack attempt to invalidate an earlier addition. Geometry is intentionally
// stubbed; the handler's mutation, rollback, delta and toast logic are unchanged.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const startMarker = '$("autoBtn").onclick = () => {';
const endMarker = '$("clearBtn").onclick';
const start = html.indexOf(startMarker);
const end = html.indexOf(endMarker, start);
assert.ok(start >= 0 && end > start, 'Find the actual auto handler in index.html');
assert.equal(html.indexOf(startMarker, start + startMarker.length), -1,
  'Auto handler source is unique');
const source = html.slice(start, end);

const state = {
  survey: {}, dirChoice: 'doc', nextId: 11, selectedId: null,
  mpptMin: 150, mpptMax: 850, panelVoc: 52.66, panelVmp: 44.33,
  strings: [{ id: 10, slopeKey: 'bang', count: 4, dir: 'doc', rot: 0,
    cx: -3, cy: 1, disabled: [1], constraintInvalid: null }],
};
// Model active panels and the production rule that invalid strings place none.
const placedPanels = str => str.constraintInvalid ? 0
  : str.count - new Set(str.disabled || []).size;
const originalPanels = placedPanels(state.strings[0]);
const button = {};
let placementCalls = 0, validationCalls = 0, buildCalls = 0, refreshCalls = 0;
let acceptedSnapshot;
const notices = [];
const context = {
  state,
  $: id => { assert.equal(id, 'autoBtn'); return button; },
  slopes: [{ key: 'bang', label: 'Mái bằng' }],
  roofCapacity: () => 15,
  placedPanels,
  roofUsed: () => state.strings.reduce((n, str) => n + placedPanels(str), 0),
  placeStringOnSlope: (slope, wanted, dir, minCount) => {
    placementCalls++;
    assert.equal(slope.key, 'bang');
    assert.equal(dir, 'doc');
    assert.equal(minCount, 4);
    assert.equal(wanted, placementCalls === 1 ? 12 : 6);
    if (placementCalls === 2) {
      // A repack mutates prior objects before revalidation rejects the attempt.
      acceptedSnapshot = JSON.stringify(state.strings);
      for (const str of state.strings) { str.cx += 50; str.cy -= 50; }
      state.dirChoice = 'ngang';
    }
    assert.ok(placementCalls <= 2, 'Stop after the rejected second attempt');
    const str = { id: state.nextId++, slopeKey: slope.key, count: 6,
      dir, rot: 0, cx: 1.25, cy: 2.5, disabled: [], constraintInvalid: null };
    state.strings.push(str);
    return { str, repacked: placementCalls === 2 };
  },
  revalidateStrings: () => {
    validationCalls++;
    if (placementCalls === 2) {
      // The preceding successful addition becomes invalid due to this repack.
      state.strings.find(str => str.id === 11).constraintInvalid = 'fixture collision';
    }
  },
  buildHouse: () => { buildCalls++; },
  selectString: id => { state.selectedId = id; },
  refreshAll: () => { refreshCalls++; },
  notify: (message, type) => { notices.push({ message, type }); },
};
vm.runInNewContext(source, context, { filename: 'index.html:autoBtn', timeout: 1000 });
assert.equal(typeof button.onclick, 'function');
button.onclick();

const results = [];
function check(name, task) {
  try { task(); results.push({ name, pass: true }); console.log('PASS ' + name); }
  catch (error) {
    results.push({ name, pass: false });
    console.error('FAIL ' + name + ': ' + error.message);
  }
}
check('fixture accepts one addition, then rejects a later repack', () => {
  assert.equal(placementCalls, 2);
  assert.equal(validationCalls, 2);
  assert.equal(buildCalls, 1);
  assert.equal(refreshCalls, 1);
  assert.equal(state.strings.length, 2);
  assert.equal(state.selectedId, 11);
});
check('rollback restores the exact accepted strings and their placement', () => {
  assert.equal(JSON.stringify(state.strings), acceptedSnapshot);
  assert.equal(state.strings[0].cx, -3);
  assert.equal(state.strings[0].cy, 1);
  assert.deepEqual(state.strings[0].disabled, [1]);
  assert.equal(state.strings[1].cx, 1.25);
  assert.equal(state.strings[1].cy, 2.5);
  assert.equal(state.strings[1].constraintInvalid, null);
});
check('rollback restores nextId and dirChoice without retaining the rejected string', () => {
  assert.equal(state.nextId, 12);
  assert.equal(state.dirChoice, 'doc');
  assert.deepEqual(Array.from(state.strings, str => str.id), [10, 11]);
});
check('toast reports the current accepted string and actual panel delta', () => {
  assert.equal(notices.length, 1);
  assert.equal(notices[0].type, 'ok');
  const match = /Đã xếp thêm ([0-9]+) chuỗi · ([0-9]+) tấm/.exec(notices[0].message);
  assert.ok(match, notices[0].message);
  assert.equal(Number(match[1]), 1, notices[0].message);
  const panels = state.strings.reduce((n, str) => n + placedPanels(str), 0);
  assert.equal(panels, originalPanels + 6);
  assert.equal(Number(match[2]), panels - originalPanels, notices[0].message);
  assert.match(notices[0].message, /đã giữ bố trí hiện có/);
});
console.log(`Survey auto rollback: ${results.filter(result => result.pass).length}/${results.length} PASS`);
if (results.some(result => !result.pass)) process.exitCode = 1;
