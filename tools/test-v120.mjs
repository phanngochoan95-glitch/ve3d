// Legacy v1.20 coverage on the shared isolated Chrome runner.
// node tools/test-v120.mjs [--root=SNAPSHOT] [--output=DIR]
import { createHarness } from './cdp-test-harness.mjs';
import { probeExpression, scenarioExpression } from './geometry-test-probe.mjs';

let harness;
const results = [];
const check = (name, pass, detail) => {
  results.push({ name, pass: !!pass, detail });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(detail));
};
const run = async (name, task) => {
  try { await task(); } catch (error) { check(name, false, { error: error.message }); }
};

try {
  harness = await createHarness({ initScript: `try { localStorage.setItem('solar3d.tour_done_v1', '1'); } catch {}` });
  const { evalJs } = harness;
  await run('S1 default setback control', async () => {
    const m = await evalJs(`({state:window.__solar.state.showSetback,
      checked:document.getElementById('setbackCheck')?.checked})`);
    check('S1 setback defaults off in state and checkbox', m.state === false && m.checked === false, m);
  });

  await run('O1 optimal rack tilt', async () => {
    await evalJs(scenarioExpression({ roofType: 'bang', mount: 'khungsat', rackTilt: 18,
      strings: [{ slopeKey: 'bang', count: 6, dir: 'doc', rot: 0, cx: 0, cy: 0, disabled: [] }] }, false));
    const m = await evalJs(`(()=>{const S=window.__solar,b=document.getElementById('optTiltBtn'),
      badge=document.getElementById('optTiltBadge');const before=badge?.textContent;b?.click();
      return {hasButton:!!b,before,tilt:S.state.rackTilt,input:document.getElementById('rackTiltRange')?.value,
        badge:badge?.textContent,factor:Math.round(S.calcSolarFactor()*100),
        summary:document.getElementById('summary')?.textContent};})()`);
    check('O1 optimal button sets 13deg and synchronizes input/badge', m.hasButton && m.tilt === 13 && m.input === '13'
      && m.badge.includes('Tối ưu') && m.badge.includes(m.factor + '%') && !m.before.includes('Tối ưu'), m);
    check('O2 summary displays solar factor for a nonempty array', m.summary.includes('Đón nắng') && m.summary.includes(m.factor + '%'),
      { factor: m.factor, summary: m.summary });
    const geometry = await evalJs(probeExpression);
    check('O3 optimal tilt keeps six rendered panels within roof', geometry.panels === 6 && geometry.placed === 6
      && geometry.badCorners === 0 && geometry.nonFinite === 0,
    { panels: geometry.panels, placed: geometry.placed, badCorners: geometry.badCorners, nonFinite: geometry.nonFinite });
  });

  await run('S2 setback warning and recovery', async () => {
    const m = await evalJs(`(()=>{const S=window.__solar,checkbox=document.getElementById('setbackCheck');
      checkbox.checked=true;checkbox.dispatchEvent(new Event('change',{bubbles:true}));
      const s=S.state.strings[0],slope=S.getSlopes().find(p=>p.key==='bang');
      const move=x=>{s.cx=x;s.group?.position.copy(S.stringOrigin(slope,s.cx,s.cy));S.refreshAll();};
      move(S.state.houseW/2-.2);
      const bad={warning:document.getElementById('summary').textContent.includes('Hành lang gió bão'),
        ids:S.checkSetbackViolations(),enabled:S.state.showSetback};
      move(0);
      return {bad,good:{warning:document.getElementById('summary').textContent.includes('Hành lang gió bão'),
        ids:S.checkSetbackViolations()},id:s.id,count:S.placedPanels(s)};})()`);
    check('S2 enabled setback warns about the array at roof edge', m.bad.enabled && m.bad.warning
      && m.bad.ids.includes(m.id) && m.count === 6, m);
    check('S3 warning clears after moving the same array to center', !m.good.warning && m.good.ids.length === 0 && m.count === 6, m);
  });

  await run('W1 tank control and placement', async () => {
    const m = await evalJs(`(()=>{const S=window.__solar,checkbox=document.getElementById('bonNuocCheck');
      checkbox.checked=true;checkbox.dispatchEvent(new Event('change',{bubbles:true}));
      const slope=S.getSlopes().find(s=>s.key==='bang'),plan=S.planPlacement(slope,4,'doc');
      const tanks=S.houseGroup.children.filter(o=>o.userData.isBonNuoc===true);
      const before=S.state.strings.length;S.state.newCount=4;S.state.dirChoice='doc';S.state.slopeKey='bang';S.addString();
      return {hasCheckbox:!!checkbox,enabled:S.state.showBonNuoc,checked:checkbox.checked,
        details:document.getElementById('bonNuocDetails')?.style.display,tanks:tanks.length,plan,
        before,after:S.state.strings.length,newId:S.state.strings.at(-1)?.id,
        added:S.state.strings.at(-1)?S.placedPanels(S.state.strings.at(-1)):0};})()`);
    check('W1 enabling tank updates state, details and rendered obstacle', m.hasCheckbox && m.enabled && m.checked
      && m.details !== 'none' && m.tanks === 1, m);
    check('W2 four more panels can be planned and actually added around tank', !!m.plan && m.plan.count === 4
      && Number.isFinite(m.plan.cx) && Number.isFinite(m.plan.cy) && m.after === m.before + 1 && m.added === 4, m);
    const geometry = await evalJs(probeExpression);
    const obstruction = await evalJs(`(()=>{const S=window.__solar,T=S.THREE;S.scene.updateMatrixWorld(true);
      const tank=S.houseGroup.children.find(o=>o.userData.isBonNuoc===true),
        array=S.state.strings.find(s=>s.id===${JSON.stringify(m.newId)});
      if(!tank||!array?.group)return {tested:0,overlaps:0};
      const obstacle=new T.Box3().setFromObject(tank);let tested=0,overlaps=0;
      array.group.traverse(mesh=>{if(!mesh.isMesh||mesh.userData.stringId!==array.id||!Array.isArray(mesh.material))return;
        tested++;const panel=new T.Box3().setFromObject(mesh);
        if(panel.max.x>obstacle.min.x+1e-6&&panel.min.x<obstacle.max.x-1e-6
          &&panel.max.z>obstacle.min.z+1e-6&&panel.min.z<obstacle.max.z-1e-6)overlaps++;});
      return {tested,overlaps};})()`);
    check('W3 placed panel meshes stay in roof and outside rendered tank footprint', geometry.panels === 10
      && geometry.placed === 10 && geometry.badCorners === 0 && geometry.nonFinite === 0
      && obstruction.tested === 4 && obstruction.overlaps === 0,
    { panels: geometry.panels, placed: geometry.placed, badCorners: geometry.badCorners, ...obstruction });
  });

  await run('W4 upright tank', async () => {
    const m = await evalJs(`(()=>{const S=window.__solar,button=document.getElementById('bonTypeDung');button?.click();
      const tank=S.houseGroup.children.find(o=>o.userData.isBonNuoc===true);let uprightBodies=0;
      tank?.traverse(mesh=>{const p=mesh.geometry?.parameters;
        if(mesh.isMesh&&mesh.geometry.type==='CylinderGeometry'&&Math.abs(p.height-1.5)<1e-6
          &&Math.abs(mesh.rotation.x)<1e-6)uprightBodies++;});
      return {hasButton:!!button,type:S.state.bonNuocType,uprightBodies,
        activeColor:button?.style.backgroundColor};})()`);
    check('W4 upright control changes both state and tank geometry', m.hasButton && m.type === 'dung' && m.uprightBodies === 1, m);
    const geometry = await evalJs(probeExpression);
    check('W5 changing tank type preserves ten valid rendered panels', geometry.panels === 10 && geometry.placed === 10
      && geometry.badCorners === 0 && geometry.nonFinite === 0,
    { panels: geometry.panels, placed: geometry.placed, badCorners: geometry.badCorners, nonFinite: geometry.nonFinite });
  });

  check('E1 no uncaught browser errors', harness.runtimeErrors.length === 0, harness.runtimeErrors);
  await harness.shot('v120.png');
  await harness.artifact('v120-results.json', JSON.stringify(results, null, 2));
  console.log(`Legacy v120: ${results.filter(r => r.pass).length}/${results.length} PASS`);
  if (results.some(r => !r.pass)) process.exitCode = 1;
} catch (error) {
  console.error('TEST ERROR:', error.stack || error);
  process.exitCode = 1;
} finally {
  await harness?.cleanup();
}
