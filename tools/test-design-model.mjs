// Pure geometry/state tests. No browser, external service or application state.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const loadModule = async file => import(`data:text/javascript;base64,${Buffer.from(await readFile(new URL(file, import.meta.url))).toString('base64')}`);
const M = await loadModule('../design-model.js');
const THREE = await loadModule('../vendor/three/three.module.js');
const modelURL = `data:text/javascript;base64,${Buffer.from(await readFile(new URL('../design-model.js', import.meta.url))).toString('base64')}`;
const placementSource = (await readFile(new URL('../design-placement.js', import.meta.url), 'utf8')).replace("'./design-model.js'", JSON.stringify(modelURL));
const P = await import(`data:text/javascript;base64,${Buffer.from(placementSource).toString('base64')}`);
let checks = 0;
const check = (name, fn) => { fn(); checks++; console.log(`PASS ${name}`); };
const near = (actual, expected, epsilon = 1e-7) => assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected}`);
const L = [{ x: 0, z: 0 }, { x: 15, z: 0 }, { x: 15, z: 2.3 }, { x: 7.5, z: 2.3 }, { x: 7.5, z: 5 }, { x: 0, z: 5 }];
const rect = (x1, z1, x2, z2) => [{ x: x1, z: z1 }, { x: x2, z: z1 }, { x: x2, z: z2 }, { x: x1, z: z2 }];
const zone = { id: 'roof-2', name: 'Mái phụ', points: rect(-2, -3, 2, 3), elevation: 5, pitchDeg: 30, azimuthDeg: 180 };
const member = { id: 'beam-1', name: 'Thanh mẫu', a: { x: 0, y: 3, z: 0 }, b: { x: 3, y: 7, z: 0 }, section: { width_mm: 40, height_mm: 80, thickness_mm: 2 }, material: 'steel' };
const obstacle = { id: 'tank-1', name: 'Bồn', type: 'cylinder', x: 2, z: 2, y: 3.45, radius: 0.6, height: 2, clearance: 0.2, blocksLight: true };
const dispose = result => result.group.traverse(o => { o.geometry?.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); });

check('L polygon retains concave interior angle and exact area/perimeter', () => {
  const m = M.polygonMetrics(L); near(m.area, 54.75); near(m.perimeter, 40); near(m.interiorAngles[3], 270);
  near(m.interiorAngles.reduce((a, b) => a + b, 0), 720);
  const reversed = M.polygonMetrics([...L].reverse()); near(reversed.area, 54.75); near(reversed.interiorAngles[2], 270);
});
check('coordinate edit recalculates reflex interior angle rather than smaller angle', () => {
  const edited = L.map(p => ({ ...p })); edited[3].x = 6;
  near(M.polygonMetrics(edited).interiorAngles[3], 360 - Math.atan2(2.7, 1.5) * 180 / Math.PI);
});
check('simple polygon rejects crossings, touching, repeats and non-finite coordinates', () => {
  for (const p of [rect(0, 0, 0, 1), [{ x: 0, z: 0 }, { x: 2, z: 2 }, { x: 0, z: 2 }, { x: 2, z: 0 }], [...L, { ...L[2] }], [{ x: NaN, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }]]) assert.equal(M.validatePolygon(p).ok, false);
  assert.equal(M.validatePolygon([...L, { ...L[0] }]).ok, true);
});
check('polygon containment detects an edge bridging a concave notch despite inside vertices', () => {
  const U = [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 6, z: 6 }, { x: 4, z: 6 }, { x: 4, z: 2 }, { x: 2, z: 2 }, { x: 2, z: 6 }, { x: 0, z: 6 }];
  const bridge = rect(1, 1, 5, 5);
  assert.ok(bridge.every(p => M.pointInPolygon(p, U)));
  assert.equal(M.containsPolygon(bridge, U), false);
  assert.equal(M.containsPolygon(rect(0, 0, 2, 6), U), true);
  assert.equal(M.containsPolygon(L, L), true);
});
check('undefined model migrates to a complete default; invalid models fail explicitly', () => {
  assert.deepEqual(M.normalizeDesignModel(), { version: 2, footprint: null, zones: [], obstacles: [], members: [], panelPlacements: [], circuits: [], rack: {}, meta: {} });
  for (const value of [null, [], { version: 3 }, { zones: {} }, { footprint: [] }, { zones: [{ ...zone, pitchDeg: 90 }] }, { obstacles: [{ ...obstacle, height: -1 }] }, { meta: { value: Infinity } }]) assert.throws(() => M.normalizeDesignModel(value));
});
check('IDs and passive shading semantics are validated without clamping', () => {
  assert.throws(() => M.normalizeDesignModel({ zones: [zone, zone] }), /ID bị trùng/);
  assert.throws(() => M.normalizeDesignModel({ obstacles: [{ ...obstacle, type: 'hole', blocksLight: true }] }), /che sáng/);
  assert.throws(() => M.normalizeDesignModel({ obstacles: [{ ...obstacle, x: 1001 }] }), /1000/);
  const original = { footprint: L, zones: [zone], obstacles: [obstacle], members: [member], rack: { columnSpacingM: 0.7 }, meta: { status: 'draft' } };
  const clean = M.normalizeDesignModel(original); clean.footprint[0].x = 100; clean.members[0].a.x = 100;
  assert.equal(original.footprint[0].x, 0); assert.equal(original.members[0].a.x, 0);
});
check('measured members calculate a 3D length and hollow-section mass with assumptions', () => {
  const row = M.measureMember(member); near(row.lengthM, 5); near(row.areaMm2, 464); near(row.massKg, 18.212);
  assert.match(row.assumptions, /chưa kiểm tra khả năng chịu lực/);
  assert.equal(M.validateMember({ ...member, b: { ...member.a } }).ok, false);
  assert.equal(M.validateMember({ ...member, section: { ...member.section, thickness_mm: 20 } }).ok, false);
  assert.equal(M.validateMember({ ...member, material: 'unknown' }).ok, false);
  const alu = { ...member, id: 'beam-2', material: 'aluminium' };
  const bom = M.calculateMemberBOM([member, alu]); near(bom.totalLengthM, 10); near(bom.totalMassKg, 18.212 + 6.264);
});
check('placement coordinates and electrical assignment survive a JSON roundtrip', () => {
  const raw = { footprint: L, zones: [zone], obstacles: [obstacle], members: [member],
    panelPlacements: [{ id: 'p1', stringId: 7, slotIndex: 0, u: 0.123, v: 1.456, rotation: 90 }],
    circuits: [{ id: 'c1', name: 'Chuỗi 1', mpptId: 'mppt-1', panelIds: ['p1'] }], rack: { columnSpacingM: 1.2 }, meta: { revision: 2 } };
  const clean = M.normalizeDesignModel(raw);
  assert.deepEqual(M.normalizeDesignModel(JSON.parse(JSON.stringify(clean))), clean);
  const moved = structuredClone(clean); moved.panelPlacements[0].u += 1;
  assert.deepEqual(M.normalizeDesignModel(moved).circuits, clean.circuits);
  assert.throws(() => M.normalizeDesignModel({ ...raw, circuits: [{ id: 'bad', panelIds: ['missing'] }] }), /không tồn tại/);
  assert.throws(() => M.normalizeDesignModel({ ...raw, circuits: [...raw.circuits, { id: 'other', panelIds: ['p1'] }] }), /hai chuỗi điện/);
  assert.throws(() => M.normalizeDesignModel({ ...raw, panelPlacements: [...raw.panelPlacements, { ...raw.panelPlacements[0], id: 'p2' }] }), /chỉnh riêng/);
});
check('primary footprint changes the actual triangulated roof and wall footprint', () => {
  const result = M.createDesignGeometry(THREE, { footprint: L }, { wallH: 3, houseW: 15, houseL: 5 });
  assert.equal(result.slopes.length, 1); const slope = result.slopes[0]; near(slope.origin.y, 3.45); near(slope.planAreaM2, 54.75);
  let area = 0; const p = slope.mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(p, i), b = new THREE.Vector3().fromBufferAttribute(p, i + 1), c = new THREE.Vector3().fromBufferAttribute(p, i + 2);
    area += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
    assert.ok(M.pointInPolygon({ x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3 }, L));
  }
  near(area, 54.75, 1e-5); near(result.bounds.min.x, 0); near(result.bounds.max.x, 15); near(result.bounds.max.z, 5);
  dispose(result);
});
check('zone bases are orthonormal with correct cardinal normal and real pitch', () => {
  for (const azimuthDeg of [0, 90, 180, 270]) {
    const result = M.createDesignGeometry(THREE, { zones: [{ ...zone, azimuthDeg }] }); const s = result.slopes[0];
    assert.equal(s.key, 'zone:roof-2'); near(s.u.length(), 1); near(s.v.length(), 1); near(s.n.length(), 1);
    near(s.u.dot(s.v), 0); near(s.u.dot(s.n), 0); near(s.v.dot(s.n), 0);
    near(s.n.y, Math.cos(Math.PI / 6)); near(s.n.x, Math.sin(azimuthDeg * Math.PI / 180) * 0.5); near(s.n.z, -Math.cos(azimuthDeg * Math.PI / 180) * 0.5);
    near(s.areaM2, 24 / Math.cos(Math.PI / 6));
    for (const p of zone.points) near(s.pointAt(p.x, p.z).clone().sub(s.origin).dot(s.n), 0);
    dispose(result);
  }
});
check('zones cannot generate below-ground roofs and obstacles have independent IDs', () => {
  assert.throws(() => M.createDesignGeometry(THREE, { zones: [{ ...zone, elevation: 0, pitchDeg: 30 }] }), /dưới mặt đất/);
  const result = M.createDesignGeometry(THREE, { obstacles: [obstacle, { ...obstacle, id: 'tank-2', x: 5 }] });
  assert.equal(result.slopes.length, 0); assert.equal(result.obstacles.length, 2);
  near(result.obstacles[0].bounds.min.y, 3.45, 1e-6); near(result.obstacles[0].bounds.max.y, 5.45, 1e-6);
  near(result.obstacles[0].footprint[0].x, 2.8);
  assert.equal(result.obstacles[0].mesh.userData.blocksLight, true); dispose(result);
});
check('holes cut the triangulated roof and do not block sunlight', () => {
  const result = M.createDesignGeometry(THREE, { footprint: rect(-4, -4, 4, 4), obstacles: [{ id: 'h1', type: 'hole', x: 0, z: 0, width: 2, length: 3, y: 3.45 }] });
  const s = result.slopes[0]; near(s.planAreaM2, 58); assert.equal(s.holes.length, 1); assert.equal(result.obstacles[0].blocksLight, false);
  let area = 0; const p = s.mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(p, i), b = new THREE.Vector3().fromBufferAttribute(p, i + 1), c = new THREE.Vector3().fromBufferAttribute(p, i + 2);
    area += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
  }
  near(area, 58, 1e-6); dispose(result);
});
check('hole topology and below-ground slopes fail before state is applied', () => {
  const roof = rect(-4, -4, 4, 4), cut = { id: 'h1', type: 'hole', x: 0, z: 0, width: 2, length: 3, y: 3.45 };
  assert.throws(() => M.normalizeDesignModel({ footprint: roof, obstacles: [cut, { ...cut, id: 'h2', x: 0.5 }] }), /lỗ mái không được/);
  assert.throws(() => M.normalizeDesignModel({ footprint: roof, obstacles: [{ ...cut, x: 4 }] }), /mép mái/);
  assert.throws(() => M.normalizeDesignModel({ footprint: roof, obstacles: [{ ...cut, x: 3 }] }), /mép mái/);
  assert.throws(() => M.normalizeDesignModel({ zones: [{ ...zone, elevation: 0 }] }), /dưới mặt đất/);
  assert.throws(() => M.normalizeDesignModel({ obstacles: [{ ...cut, slopeKey: 'zone:missing' }] }), /không tồn tại/);
});
check('rendered member length and returned BOM/bounds use the same geometry', () => {
  const result = M.createDesignGeometry(THREE, { members: [member] });
  near(result.memberRows[0].lengthM, 5); near(result.memberBOM.totalMassKg, 18.212);
  const mesh = result.group.children.find(o => o.userData.isDesignMember);
  assert.ok(mesh); near(mesh.geometry.parameters.height, result.memberRows[0].lengthM); near(mesh.userData.massKg, result.memberRows[0].massKg);
  assert.ok(result.bounds.max.y >= 7); assert.equal(result.roofBounds.empty, true); dispose(result);
});
check('layout overrides move one physical panel without changing circuits or the source layout', () => {
  const base = { slots: [{ x: -1, y: 0, fU: 1, fV: 2 }, { x: 1, y: 0, fU: 1, fV: 2 }], totalU: 3, totalV: 2, rows: 1, cols: 2, capacity: 2, fits: true };
  const model = M.normalizeDesignModel({ panelPlacements: [{ id: 'p1', stringId: 7, slotIndex: 0, u: 3, v: 2, rotation: 90 }], circuits: [{ id: 'c1', panelIds: ['p1'] }] });
  const before = JSON.stringify(model.circuits), resolved = P.resolveDesignLayout(model, { id: 7, disabled: [1] }, base);
  near(resolved.totalU, 8); near(resolved.totalV, 5); assert.equal(resolved.activeCount, 1); assert.equal(resolved.slots[1].disabled, true);
  assert.equal(resolved.slots[0].panelId, 'p1'); assert.equal(resolved.slots[1].panelId, 'panel-7-1');
  assert.equal(base.slots[0].x, -1); assert.equal(base.slots[1].disabled, undefined); assert.equal(JSON.stringify(model.circuits), before);
  const legacy = P.resolveDesignLayout({}, { id: 7, disabled: [0] }, base);
  near(legacy.totalU, 3); near(legacy.totalV, 2); assert.equal(legacy.slots[0].disabled, true);
});
check('physical containment validates each active panel rather than a whole-group hull', () => {
  const U = [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 6, z: 6 }, { x: 4, z: 6 }, { x: 4, z: 2 }, { x: 2, z: 2 }, { x: 2, z: 6 }, { x: 0, z: 6 }];
  const result = M.createDesignGeometry(THREE, { footprint: U }), slope = result.slopes[0];
  const arms = { slots: [{ x: -2, y: 1, fU: 1, fV: 1 }, { x: 2, y: 1, fU: 1, fV: 1 }] };
  assert.equal(P.designSlopeContains(THREE, slope, 0, 0, arms), true);
  const notch = { slots: [...arms.slots, { x: 0, y: 1, fU: 1, fV: 1 }] };
  assert.equal(P.designSlopeContains(THREE, slope, 0, 0, notch), false);
  notch.slots[2].disabled = true; assert.equal(P.designSlopeContains(THREE, slope, 0, 0, notch), true);
  assert.equal(P.designSlopeContains(THREE, slope, 0, 0, { slots: [{ x: 0, y: 1, fU: 5, fV: 1 }] }), false);
  assert.equal(P.designSlopeContains(THREE, slope, 0, 0, { slots: [{ x: -2.4, y: 1, fU: 1, fV: 1 }] }, 0, undefined, 0.2), false);
  assert.equal(P.designSlopeContains(THREE, slope, 0, 0, { slots: [{ x: -2.4, y: 1, fU: 1, fV: 1 }] }, 0, undefined, 0.05), true);
  assert.equal(P.designSlopeContains(THREE, { key: 'legacy' }, 0, 0, arms), true); dispose(result);
});
check('placement respects roof holes, touching boundaries and measured surface clearance', () => {
  const result = M.createDesignGeometry(THREE, { footprint: rect(-4, -4, 4, 4), obstacles: [{ id: 'h1', type: 'hole', x: 0, z: 0, width: 2, length: 2 }] });
  const s = result.slopes[0], lay = x => ({ slots: [{ x, y: 0, fU: 1, fV: 1 }] });
  assert.equal(P.designSlopeContains(THREE, s, 0, 0, lay(0)), false);
  assert.equal(P.designSlopeContains(THREE, s, 0, 0, lay(1.5)), false);
  assert.equal(P.designSlopeContains(THREE, s, 0, 0, lay(2.1), 0, undefined, 0.5), true);
  assert.equal(P.designSlopeContains(THREE, s, 0, 0, lay(2.1), 0, undefined, 0.7), false); dispose(result);
});
check('runtime projection grouping skips ghosts and applies individual panel rotation', () => {
  const result = M.createDesignGeometry(THREE, { footprint: rect(-1, -2, 1, 2) }), slope = result.slopes[0];
  const lay = { slots: [{ x: 0, y: 0, fU: 1, fV: 3 }, { x: 20, y: 20, fU: 1, fV: 3, disabled: true }] };
  const project = one => ({ points: one.slots.flatMap(slot => {
    const ps = []; for (const dx of [-slot.fU / 2, slot.fU / 2]) for (const dy of [-slot.fV / 2, slot.fV / 2]) for (const t of [-0.0225, 0.0225]) ps.push({ u: slot.x + dx, v: slot.y + dy, x: slot.x + dx, z: slot.y + dy }); return ps;
  }) });
  assert.equal(P.designSlopeContains(THREE, slope, 0, 0, lay, 0, project(lay)), true);
  assert.equal(P.designSlopeContains(THREE, slope, 0, 0, lay, 0, project), true);
  lay.slots[0].rotation = 90;
  assert.equal(P.designSlopeContains(THREE, slope, 0, 0, lay, 0, project(lay)), false);
  assert.equal(P.designSlopeContains(THREE, slope, 0, 0, lay, 0, project), false);
  const rotated = P.rotateProjectedSlot(project({ slots: [lay.slots[0]] }).points, lay.slots[0]);
  near(Math.max(...rotated.map(p => p.u)), 1.5); near(Math.max(...rotated.map(p => p.v)), 0.5); dispose(result);
});
check('obstacle UV footprints include clearance and filter other elevations/explicit roofs', () => {
  const model = M.normalizeDesignModel({ footprint: rect(-4, -4, 4, 4), obstacles: [obstacle,
    { ...obstacle, id: 'low', y: 0, height: 1 }, { ...obstacle, id: 'high', y: 6 },
    { ...obstacle, id: 'other-roof', slopeKey: 'trai' }, { ...obstacle, id: 'tree', type: 'tree', y: 0, height: 10 }] });
  const result = M.createDesignGeometry(THREE, model, { wallH: 3 }), rows = P.designObstacleFootprints(model, result.slopes[0]);
  assert.deepEqual(rows.map(r => r.id), ['tank-1', 'tree']); near(rows[0].hu, 0.8); near(rows[0].hv, 0.8); near(rows[0].cx, 2); near(rows[0].cy, 2);
  assert.equal(rows[0].isObstacle, true); dispose(result);
});
check('legacy flat holes replace only the slab while retaining installation coordinates', () => {
  const originalMesh = new THREE.Mesh(new THREE.BoxGeometry(9.3, 0.25, 11.3), new THREE.MeshLambertMaterial());
  const legacy = { key: 'bang', label: 'Mái bằng', origin: new THREE.Vector3(0, 3.45, 0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1), n: new THREE.Vector3(0, 1, 0), uLen: 9, vLen: 11, mesh: originalMesh };
  const model = { obstacles: [{ id: 'opening', type: 'hole', x: 0, z: 0, width: 2, length: 3 }] };
  const result = M.createDesignGeometry(THREE, model, { wallH: 3, legacyMainSlope: legacy, legacyRoofPoints: rect(-4.65, -5.65, 4.65, 5.65) });
  assert.equal(result.slopes.length, 0); assert.equal(result.primaryReplacement.previousMesh, originalMesh); assert.equal(result.primaryReplacement.mesh, legacy.mesh);
  near(legacy.origin.y, 3.45); near(legacy.uLen, 9); near(legacy.vLen, 11); near(legacy.planAreaM2, 93); near(legacy.physicalPlanAreaM2, 9.3 * 11.3 - 6);
  const top = legacy.mesh.children[0]; let area = 0; const ps = top.geometry.attributes.position;
  for (let i = 0; i < ps.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(ps, i), b = new THREE.Vector3().fromBufferAttribute(ps, i + 1), c = new THREE.Vector3().fromBufferAttribute(ps, i + 2);
    area += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
  }
  near(area, legacy.physicalPlanAreaM2, 1e-5);
  assert.equal(P.designSlopeContains(THREE, legacy, 0, 0, { slots: [{ x: 0, y: 0, fU: 1, fV: 1 }] }), false);
  dispose(result); originalMesh.geometry.dispose(); originalMesh.material.dispose();
});
check('rack configuration rejects unknown fields and invalid structural dimensions before import', () => {
  const rack = { columnSpacingM: 2.4, material: 'aluminium', columnSection: { width_mm: 40, height_mm: 80, thickness_mm: 2 }, beamSection: { width_mm: 50, height_mm: 100, thickness_mm: 3 }, railSection: { width_mm: 30, height_mm: 60, thickness_mm: 1.8 }, braceSection: { width_mm: 25, height_mm: 50, thickness_mm: 1.2 } };
  assert.deepEqual(M.normalizeDesignModel({ rack }).rack, rack);
  for (const bad of [{ arbitrary: true }, { columnSpacingM: 0.4 }, { columnSpacingM: 6.1 }, { columnSpacingM: '2' }, { material: 'wood' }, { columnSection: { ...rack.columnSection, thickness_mm: 20 } }, { beamSection: { ...rack.beamSection, extra: 1 } }, { railSection: { width_mm: 4, height_mm: 60, thickness_mm: 1 } }]) assert.throws(() => M.normalizeDesignModel({ rack: bad }));
});

console.log(`\n${checks}/${checks} design-model checks passed`);
