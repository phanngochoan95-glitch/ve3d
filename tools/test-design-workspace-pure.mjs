import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The app is browser ESM without a package.json. Import the isolated UI module
// as ESM without changing package scope or requiring a DOM/browser dependency.
const source = await readFile(new URL('../design-workspace.js', import.meta.url), 'utf8');
const { footprintPreset, polygonDetails, validateWorkspacePolygon } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
let passed = 0;
function test(name, run) {
  run(); passed += 1; console.log(`PASS ${name}`);
}
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`);

test('site dimensions produce centered rectangle with exact area and perimeter', () => {
  const shape = footprintPreset('rectangle', 15, 5);
  assert.equal(validateWorkspacePolygon(shape), '');
  assert.deepEqual(shape[0], { x: -7.5, z: -2.5 });
  assert.deepEqual(shape[2], { x: 7.5, z: 2.5 });
  const details = polygonDetails(shape);
  close(details.area, 75); close(details.perimeter, 40);
  details.angles.forEach(angle => close(angle, 90));
});
test('L template preserves the reflex interior angle and its area', () => {
  const shape = footprintPreset('l', 15, 5);
  assert.equal(validateWorkspacePolygon(shape), '');
  close(polygonDetails(shape).area, 56.25);
  close(polygonDetails(shape).angles[3], 270);
});
test('reversing winding does not turn a reflex angle into a small angle', () => {
  const shape = footprintPreset('l', 15, 5).reverse();
  const details = polygonDetails(shape);
  close(details.angles.reduce((a, b) => a + b, 0), 720);
  assert.equal(details.angles.filter(a => a > 180).length, 1);
  close(details.angles.find(a => a > 180), 270);
});
test('all four starter templates are valid at non-integer dimensions', () => {
  for (const kind of ['rectangle', 'l', 't', 'trapezoid']) {
    const shape = footprintPreset(kind, 8.15, 12.3);
    assert.equal(validateWorkspacePolygon(shape), '', kind);
    assert.ok(polygonDetails(shape).area > 0);
    close(polygonDetails(shape).angles.reduce((a, b) => a + b, 0), (shape.length - 2) * 180);
  }
});
test('edited concave vertex keeps the true interior angle', () => {
  const shape = [{x:0,z:0},{x:15,z:0},{x:15,z:2.3},{x:6,z:2.3},{x:7.5,z:5},{x:0,z:5}];
  assert.equal(validateWorkspacePolygon(shape), '');
  const angle = polygonDetails(shape).angles[3];
  assert.ok(angle > 299 && angle < 300);
});
test('self-intersection is rejected even when signed area is nonzero', () => {
  const shape = [{x:0,z:0},{x:4,z:4},{x:0,z:3},{x:3,z:0}];
  assert.notEqual(validateWorkspacePolygon(shape), '');
});
test('touching a non-neighboring edge is rejected', () => {
  const shape = [{x:0,z:0},{x:4,z:0},{x:4,z:4},{x:2,z:0},{x:0,z:4}];
  assert.notEqual(validateWorkspacePolygon(shape), '');
});
test('duplicate edge and non-finite coordinate are rejected', () => {
  assert.notEqual(validateWorkspacePolygon([{x:0,z:0},{x:1,z:0},{x:1,z:0},{x:0,z:1}]), '');
  assert.notEqual(validateWorkspacePolygon([{x:0,z:0},{x:Infinity,z:0},{x:0,z:1}]), '');
  assert.notEqual(validateWorkspacePolygon([{x:0,z:0},{x:'',z:0},{x:0,z:1}]), '');
  assert.notEqual(validateWorkspacePolygon([{x:0,z:0},{x:null,z:0},{x:0,z:1}]), '');
  assert.notEqual(validateWorkspacePolygon([{x:0,z:0},{x:' ',z:0},{x:0,z:1}]), '');
});
test('impossible dimensions and unknown templates do not become geometry', () => {
  assert.throws(() => footprintPreset('rectangle', 0, 5));
  assert.throws(() => footprintPreset('rectangle', 'not a number', 5));
  assert.throws(() => footprintPreset('rectangle', ' ', 5));
  assert.throws(() => footprintPreset('unknown', 15, 5));
});
test('invalid live numeric draft does not show a misleading polygon area', () => {
  const details = polygonDetails([{x:0,z:0},{x:NaN,z:0},{x:0,z:1}]);
  assert.equal(details.area, null); assert.equal(details.perimeter, null);
  assert.equal(polygonDetails([{x:0,z:0},{x:'',z:0},{x:0,z:1}]).area,null);
  assert.equal(polygonDetails([{x:0,z:0},{x:null,z:0},{x:0,z:1}]).area,null);
});
console.log(`${passed}/${passed} design workspace pure checks passed`);
