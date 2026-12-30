// Integration: actual editor state, rendered Three.js meshes and CDP input.
// Uses an isolated temporary Chrome profile/port via the shared harness.
import assert from 'node:assert/strict';
import { createHarness, testOptions } from './cdp-test-harness.mjs';

const results = [];
let h;
const near = (actual, expected, epsilon = 1e-6) => assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected}`);
const rect = (x1, z1, x2, z2) => [{ x: x1, z: z1 }, { x: x2, z: z1 }, { x: x2, z: z2 }, { x: x1, z: z2 }];
const footprint = [{ x: -7.5, z: -2.5 }, { x: 7.5, z: -2.5 }, { x: 7.5, z: -0.2 }, { x: 0, z: -0.2 }, { x: 0, z: 2.5 }, { x: -7.5, z: 2.5 }];
const js = source => h.evalJs(source);
const action = a => js(`S.design.action(${JSON.stringify(a)})`);
const facts = () => js('S.buildReportFacts()');
const scene = () => js('S.collectState()');
const reset = (patch = {}) => js(`(()=>{const next={...structuredClone(window.runtimeBase),roofType:'bang',houseW:9,houseL:11,wallH:3,strings:[],${Object.entries(patch).map(([k,v])=>`${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',')}};if(!S.applyState(next))throw Error('Fixture could not be applied');S.design.render(false);return S.collectState();})()`);
const single = { id: 101, slopeKey: 'bang', count: 9, dir: 'doc', rot: 0, cx: 0, cy: 0, disabled: [] };
async function test(name, fn) {
  const start = Date.now();
  try { const detail = await fn(); results.push({ name, pass: true, ms: Date.now()-start, detail }); console.log('PASS ' + name + (detail ? ' ' + JSON.stringify(detail) : '')); }
  catch (error) { const message = error.message.slice(0, 3500); results.push({ name, pass: false, ms: Date.now()-start, error: message }); console.error('FAIL ' + name + ': ' + message); }
  await h.artifact('runtime-results.json', JSON.stringify({ results, runtimeErrors: h.runtimeErrors }, null, 2));
}
async function panelPoint(stringId, slotIndex) {
  return js(`(()=>{S.scene.updateMatrixWorld(true);S.camera.updateMatrixWorld(true);const c=S.renderer.domElement,r=c.getBoundingClientRect(),items=[],diagnostics=[];for(const str of S.state.strings)str.group?.traverse(m=>{if(m.isMesh&&Number.isInteger(m.userData.slotIndex))items.push(m);});const wanted=items.filter(m=>${stringId===undefined?'true':`m.userData.stringId===${JSON.stringify(stringId)}`}${slotIndex===undefined?'':`&&m.userData.slotIndex===${slotIndex}`});for(const m of wanted){const p=m.getWorldPosition(new S.THREE.Vector3()).project(S.camera),x=r.left+(p.x+1)*r.width/2,y=r.top+(1-p.y)*r.height/2,element=document.elementFromPoint(x,y);diagnostics.push({x,y,tag:element?.tagName,id:element?.id,cls:element?.className});if(element===c)return{x,y,stringId:m.userData.stringId,slotIndex:m.userData.slotIndex,disabled:!!m.userData.isDisabled};}return{error:'No visible panel',rect:{x:r.x,y:r.y,w:r.width,h:r.height},items:items.length,camera:S.camera.position.toArray(),diagnostics};})()`);
}
async function click(point, clickCount = 1) {
  assert.ok(!point.error, JSON.stringify(point));
  await h.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y });
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', buttons: 0, clickCount });
}
async function topView() {
  await js(`(()=>{const p=S.cameraPoseFor('top');S.controls.enableDamping=false;S.camera.position.copy(p.pos);S.controls.target.copy(p.tgt);S.controls.update();S.scene.updateMatrixWorld(true);S.camera.updateMatrixWorld(true);S.renderer.render(S.scene,S.camera);return true;})()`);
  await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
}
async function waitReady() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try { if (await js('!!window.__solar?.design')) { await js('window.S=window.__solar;true'); return; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw Error('Editor did not become ready after reload');
}

try {
  h = await createHarness({ output: testOptions().output, initScript: "localStorage.setItem('solar3d.tour_done_v1','1');window.confirm=()=>true;window.print=()=>{};" });
  await js('window.S=window.__solar;window.runtimeBase=S.collectState();true');
  await test('startup mounts workspace with no JavaScript exceptions', async () => {
    const value = await js("({ready:!!S.design,workspace:!!document.querySelector('#designWorkspaceHost .dw-root'),host:!!document.querySelector('#designWorkspaceHost'),tool:S.design.tool})");
    assert.ok(value.ready && value.host); assert.equal(value.tool, 'select'); assert.deepEqual(h.runtimeErrors, []); return value;
  });
  await test('legacy scene fixture has nine real panels and matching toolbar totals', async () => {
    await reset({ strings: [single] });
    const f = await facts(); assert.equal(f.panels, 9); near(f.kwp, 5.58);
    const value = await js("({summary:document.querySelector('.dw-summary')?.textContent,all:document.querySelector('#designWorkspaceHost').textContent.slice(0,120),snapshot:S.design.getSnapshot().metrics,meshPanels:S.design.drawingDocument().panels.length})");
    assert.equal(value.meshPanels, 9); assert.ok(value.all.includes('9 tấm') && value.all.includes('5,58'), JSON.stringify(value)); return value;
  });
  let target;
  await test('real CDP double click in Select changes selection without erasing panels', async () => {
    await action({ type: 'tool', tool: 'select' }); await topView(); await h.shot('runtime-top-before-click.png'); target = await panelPoint();
    await click(target, 1); await click(target, 2);
    const f = await facts(), selected = await js('S.design.getSnapshot().selectedPanel');
    assert.equal(f.panels, 9); assert.ok(selected); assert.equal(selected.stringId, 101); return { target, selected, panels: f.panels };
  });
  await test('real Erase and Add input updates nine to eight to nine panels', async () => {
    await action({ type: 'tool', tool: 'erase' }); target = await panelPoint(101, target?.slotIndex); await click(target);
    const erased = await facts(); assert.equal(erased.panels, 8); near(erased.kwp, 4.96);
    await action({ type: 'tool', tool: 'add' }); const ghost = await panelPoint(101, target.slotIndex); assert.equal(ghost.disabled, true); await click(ghost);
    const restored = await facts(); assert.equal(restored.panels, 9); near(restored.kwp, 5.58); return { erased: erased.panels, restored: restored.panels };
  });
  await test('precise group edit preserves requested coordinates rather than silently relocating', async () => {
    await action({ type: 'set-string', id: 101, patch: { cx: 0.123, cy: 0.456, rot: 0 } });
    const str = (await scene()).strings[0]; near(str.cx, 0.123); near(str.cy, 0.456); assert.equal((await facts()).panels, 9); return str;
  });
  await test('moving one panel preserves another panel, cluster identity and circuit assignment', async () => {
    const ids = Array.from({ length: 9 }, (_, i) => `panel-101-${i}`);
    await action({ type: 'set-circuit', id: 'circuit-A', patch: { name: 'Chuỗi A', mpptId: 'mppt-1', panelIds: ids } });
    const before = await js('({circuits:structuredClone(S.state.designModel.circuits),slots:S.designStringLayout(S.state.strings[0]).slots.map(p=>({x:p.x,y:p.y}))})');
    await action({ type: 'set-panel', stringId: 101, slotIndex: 0, patch: { u: before.slots[0].x, v: before.slots[0].y - 0.15 } });
    const after = await js('({circuits:S.state.designModel.circuits,slots:S.designStringLayout(S.state.strings[0]).slots.map(p=>({x:p.x,y:p.y})),count:S.state.strings.length,mesh:S.design.drawingDocument().panels.find(p=>p.id==="panel-101-0")})');
    assert.deepEqual(after.circuits, before.circuits); near(after.slots[0].y, before.slots[0].y - 0.15); assert.deepEqual(after.slots[1], before.slots[1]); assert.equal(after.count, 1);
    assert.ok(after.mesh); assert.equal((await facts()).panels, 9); return after;
  });
  await test('invalid panel edit is atomic across geometry, placements and revision', async () => {
    const before = await scene(); let rejected = false;
    try { await action({ type: 'set-panel', stringId: 101, slotIndex: 0, patch: { u: 100, v: 100 } }); } catch { rejected = true; }
    assert.ok(rejected); assert.deepEqual(await scene(), before); return { rejected };
  });
  await test('two electrical circuits inside one geometric group use independent panel counts', async () => {
    await action({ type: 'set-circuit', id: 'circuit-A', patch: { name: 'Chuỗi A', mpptId: 'mppt-1', panelIds: Array.from({ length: 6 }, (_, i) => `panel-101-${i}`) } });
    await action({ type: 'set-circuit', id: 'circuit-B', patch: { name: 'Chuỗi B', mpptId: 'mppt-2', panelIds: [6, 7, 8].map(i => `panel-101-${i}`) } });
    const value = await js('({elec:S.stringElectricalCheck(),groups:S.state.strings.length,panels:S.buildReportFacts().panels,circuits:S.state.designModel.circuits})');
    assert.equal(value.groups, 1); assert.equal(value.panels, 9); assert.equal(value.circuits.length, 2); assert.equal(value.elec.worstV, Math.round(6 * 52.66 * 1.05));
    assert.ok(value.elec.underV.some(c => c.n === 3)); return value;
  });
  await test('A3 vector sheets use the nine actual rendered panel polygons and same revision', async () => {
    const value = await js(`(()=>{const doc=S.design.drawingDocument(),sheets=S.design.buildDrawingSheets();const parsed=new DOMParser().parseFromString(sheets[0],'image/svg+xml');return{doc,sheets,svgPanels:parsed.querySelectorAll('.panel').length,parserError:!!parsed.querySelector('parsererror')};})()`);
    assert.equal(value.doc.panels.length, 9); near(value.doc.kwp, 5.58); assert.equal(value.sheets.length, 3); assert.equal(value.svgPanels, 9); assert.equal(value.parserError, false);
    for (let i = 0; i < 3; i++) { assert.ok(value.sheets[i].includes('width="420mm"') && value.sheets[i].includes('height="297mm"')); assert.ok(value.sheets[i].includes('9 tấm')); await h.artifact(`runtime-SOL-0${i+1}.svg`, value.sheets[i]); }
    await h.artifact('runtime-drawing-document.json', JSON.stringify(value.doc, null, 2)); return { panels: 9, svgPanels: value.svgPanels, revision: value.doc.revision };
  });
  await test('measured L footprint changes the actual roof mesh and area to 54.75 square metres', async () => {
    await reset(); await action({ type: 'footprint', points: footprint });
    const value = await js(`(()=>{const sl=S.getSlopes().find(s=>s.key==='bang'),p=sl.mesh.geometry.attributes.position;let area=0;for(let i=0;i<p.count;i+=3){const a=new S.THREE.Vector3().fromBufferAttribute(p,i),b=new S.THREE.Vector3().fromBufferAttribute(p,i+1),c=new S.THREE.Vector3().fromBufferAttribute(p,i+2);area+=b.sub(a).cross(c.sub(a)).length()/2;}return{area,reported:S.roofPlanAreaM2(),points:sl.poly,ui:S.design.getSnapshot().metrics,roofType:S.state.roofType};})()`);
    near(value.area, 54.75, 1e-5); near(value.reported, 54.75); assert.equal(value.points.length, 6); near(value.ui.interiorAngles[3], 270); assert.equal(value.roofType, 'bang'); return value;
  });
  await test('invalid self crossing footprint is rejected without changing scene or mesh', async () => {
    const before = await scene(); let rejected = false;
    try { await action({ type: 'footprint', points: [{ x: -2, z: -2 }, { x: 2, z: 2 }, { x: -2, z: 2 }, { x: 2, z: -2 }] }); } catch { rejected = true; }
    assert.ok(rejected); assert.deepEqual(await scene(), before); near(await js('S.roofPlanAreaM2()'), 54.75); return { rejected };
  });
  await test('independent roof zones preserve primary footprint and other zone geometry', async () => {
    const zones = [{ id: 'zone-A', name: 'Mái phụ A', points: rect(10, -2, 16, 2), elevation: 5, pitchDeg: 15, azimuthDeg: 180 }, { id: 'zone-B', name: 'Mái phụ B', points: rect(-15, -1.5, -11, 1.5), elevation: 4, pitchDeg: 0, azimuthDeg: 90 }];
    await action({ type: 'set-zones', zones });
    const before = await js('S.getSlopes().map(s=>({key:s.key,y:s.origin.y,normal:s.n.toArray(),area:s.planAreaM2}))');
    zones[0].elevation = 6; await action({ type: 'set-zones', zones });
    const after = await js('S.getSlopes().map(s=>({key:s.key,y:s.origin.y,normal:s.n.toArray(),area:s.planAreaM2}))');
    assert.equal(after.length, 3); assert.deepEqual(after.find(s => s.key === 'bang'), before.find(s => s.key === 'bang')); assert.deepEqual(after.find(s => s.key === 'zone:zone-B'), before.find(s => s.key === 'zone:zone-B'));
    near(after.find(s => s.key === 'zone:zone-A').y, before.find(s => s.key === 'zone:zone-A').y + 1); near(await js('S.roofPlanAreaM2()'), 90.75); return { before, after };
  });
  await test('multiple obstacles have distinct IDs and a legacy roof hole is physically open', async () => {
    await reset();
    await action({ type: 'set-obstacles', obstacles: [{ id: 'box-1', type: 'box', x: -3, z: 3, y: 3.45, width: 1, length: 1, height: 1, clearance: 0.2 }, { id: 'tank-2', type: 'cylinder', x: 3, z: 3, y: 3.45, radius: 0.5, height: 2, clearance: 0.2 }, { id: 'hole-1', type: 'hole', x: 0, z: 0, y: 3.45, width: 2, length: 2 }] });
    const value = await js(`(()=>{const sl=S.slopeByKey('bang'),ray=new S.THREE.Raycaster(new S.THREE.Vector3(0,10,0),new S.THREE.Vector3(0,-1,0));S.houseGroup.updateMatrixWorld(true);const centre=ray.intersectObject(sl.mesh,true).length;ray.set(new S.THREE.Vector3(2,10,0),new S.THREE.Vector3(0,-1,0));return{ids:S.getDesignGeometry().obstacles.map(o=>o.id),centre,solid:ray.intersectObject(sl.mesh,true).length,holes:sl.holes?.length,netArea:sl.planAreaM2,reported:S.roofPlanAreaM2()};})()`);
    assert.deepEqual(value.ids, ['box-1', 'tank-2', 'hole-1']); assert.equal(value.centre, 0); assert.ok(value.solid > 0); assert.equal(value.holes, 1); near(value.netArea, 95); near(value.reported, 95); return value;
  });
  await test('a manual 3D member renders five metres and reports 18.212 kg without structural approval', async () => {
    await action({ type: 'set-members', members: [{ id: 'beam-1', name: 'Thanh 3-4-5', a: { x: 0, y: 3, z: 0 }, b: { x: 3, y: 7, z: 0 }, section: { width_mm: 40, height_mm: 80, thickness_mm: 2 }, material: 'steel' }] });
    const value = await js('({row:S.getDesignGeometry().memberRows[0],mesh:(()=>{let m;S.houseGroup.traverse(o=>{if(o.userData.designMemberId==="beam-1")m=o;});return m?{length:m.geometry.parameters.height,mass:m.userData.massKg}:null;})(),status:S.design.drawingDocument().status})');
    near(value.row.lengthM, 5); near(value.row.massKg, 18.212); near(value.mesh.length, 5); near(value.mesh.mass, 18.212); assert.equal(value.status, 'draft'); assert.match(value.row.assumptions, /chưa kiểm tra khả năng chịu lực/); return value;
  });
  await test('Undo and Redo preserve obstacles while removing and restoring the manual member', async () => {
    await js('S.undo();true'); let s = await scene(); assert.equal(s.designModel.members.length, 0); assert.equal(s.designModel.obstacles.length, 3);
    await js('S.redo();true'); s = await scene(); assert.equal(s.designModel.members.length, 1); assert.equal(s.designModel.obstacles.length, 3); return { members: 1, obstacles: 3 };
  });
  await test('complete model survives JSON apply and a real browser reload', async () => {
    const before = await scene(); assert.equal(await js(`S.applyState(${JSON.stringify(before)})`), true); assert.deepEqual((await scene()).designModel, before.designModel);
    await js('S.saveAuto();true'); await h.send('Page.reload'); await waitReady();
    const after = await scene(); assert.deepEqual(after.designModel, before.designModel); assert.equal(after.designModel.members.length, 1); assert.equal(after.designModel.obstacles.length, 3); return { members: 1, obstacles: 3, version: after.designModel.version };
  });
  await test('project variants A and B retain independent full editor scenes', async () => {
    // Reload deliberately loses test globals; obtain the current default-sized
    // schema then clear extension arrays through applyState for this fixture.
    await js('window.runtimeBase=S.collectState();window.runtimeBase.designModel={version:2,footprint:null,zones:[],obstacles:[],members:[],panelPlacements:[],circuits:[],rack:{},meta:{}};true');
    await reset({ strings: [single] }); await action({ type: 'project-new', name: 'Runtime A/B' });
    const initial = await js('S.design.getSnapshot().projects'), aId = initial.activeVariantId;
    await action({ type: 'project-duplicate', name: 'Phương án B' }); const bId = await js('S.design.getSnapshot().projects.activeVariantId'); assert.notEqual(aId, bId);
    await action({ type: 'set-geometry', patch: { wallH: 3.4 } }); await action({ type: 'project-select', id: aId }); near((await scene()).wallH, 3);
    await action({ type: 'project-select', id: bId }); near((await scene()).wallH, 3.4);
    const project = await js('S.design.getSnapshot().projects'); assert.equal(project.variants.length, 2); near(project.variants.find(v=>v.id===aId).scene.wallH, 3); near(project.variants.find(v=>v.id===bId).scene.wallH, 3.4);
    assert.equal(project.variants.find(v=>v.id===aId).scene.strings[0].id, 101); assert.equal(project.variants.find(v=>v.id===bId).scene.strings[0].id, 101); return { projectId: project.id, variants: project.variants.map(v=>({ id:v.id,name:v.name,wallH:v.scene.wallH,panels:v.facts.panels })) };
  });
  await test('rack spacing and selected section change real structural meshes and column quantities', async () => {
    await reset({ mount: 'khungsat', strings: [single] });
    const before = await js('S.calcRackBOM()');
    const rack = { columnSpacingM: 1, material: 'aluminium', beamSection: { width_mm: 50, height_mm: 100, thickness_mm: 2 } };
    await action({ type: 'set-rack', rack });
    const after = await js('({bom:S.calcRackBOM(),rack:S.collectState().designModel.rack,beams:(()=>{const rows=[];S.houseGroup.traverse(o=>{if(o.userData.bomKind==="dam4x8")rows.push({section:o.userData.designSection,material:o.userData.designMaterial,dimensions:o.geometry.parameters});});return rows;})()})');
    assert.ok(after.bom.cotD.count > before.cotD.count); assert.deepEqual(after.rack, rack); assert.ok(after.beams.length > 0);
    after.beams.forEach(b => { assert.deepEqual(b.section, rack.beamSection); assert.equal(b.material, 'aluminium'); near(b.dimensions.height, 0.1); near(b.dimensions.depth, 0.05); });
    assert.equal((await facts()).panels, 9); return { beforeColumns: before.cotD.count, afterColumns: after.bom.cotD.count, beam: after.beams[0] };
  });
  await test('invalid imported rack values are rejected atomically before changing editor geometry', async () => {
    const before = await scene();
    for (const rack of [{ columnSpacingM: 0.1 }, { material: 'wood' }, { beamSection: { width_mm: 40, height_mm: 80, thickness_mm: 20 } }, { unexpectedPrivateField: true }]) {
      const candidate = structuredClone(before); candidate.designModel.rack = rack;
      assert.equal(await js(`S.applyState(${JSON.stringify(candidate)})`), false); assert.deepEqual(await scene(), before);
    }
    return { rejectedCases: 4, retainedRack: before.designModel.rack };
  });
  await test('integration completed without uncaught JavaScript exceptions', async () => { assert.deepEqual(h.runtimeErrors, []); return { errors: h.runtimeErrors }; });
  await h.shot('runtime-final.png');
  await h.artifact('runtime-final-scene.json', JSON.stringify(await scene(), null, 2));
} catch (error) {
  results.push({ name: 'harness or startup', pass: false, error: error.message.slice(0, 3500) }); console.error(error.stack); process.exitCode = 1;
} finally {
  if (h) { await h.artifact('runtime-results.json', JSON.stringify({ results, runtimeErrors: h.runtimeErrors }, null, 2)); await h.cleanup(); }
}
const passed = results.filter(r=>r.pass).length;
console.log(`\n${passed}/${results.length} runtime integration checks passed`);
if (passed !== results.length) process.exitCode = 1;
