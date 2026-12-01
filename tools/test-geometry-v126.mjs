// Geometry regressions: node tools/test-geometry-v126.mjs [--root=SNAPSHOT] [--output=DIR]
// Tests real mesh corners and normals after UI events, not only serialized state.
import { createHarness } from './cdp-test-harness.mjs';
import { probeExpression, scenarioExpression, bomMatchesGeometry, validShadingFixture } from './geometry-test-probe.mjs';

let harness;
const results = [];
const check = (name, pass, detail) => { results.push({ name, pass: !!pass, detail }); console.log((pass ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(detail)); };
const run = async (name, task) => { try { await task(); } catch (error) { check(name, false, { error: error.message }); } };
try {
  harness = await createHarness();
  const { evalJs } = harness;
  const probe = () => evalJs(probeExpression);
  for (const [midFlatPct, ridgePct] of [[40, 20], [40, 80], [70, 30]]) {
    await run(`G1 mid=${midFlatPct} ridge=${ridgePct}`, async () => {
      await evalJs(scenarioExpression({ roofType: 'hai_doc_bang', midFlatPct, ridgePct }));
      const m = await probe();
      check(`G1 finite truncated roof mid=${midFlatPct} ridge=${ridgePct}`, m.nonFinite === 0 && m.panels > 0 && m.badCorners === 0,
        { nonFinite: m.nonFinite, panels: m.panels, badCorners: m.badCorners, sample: m.cornerSamples });
    });
  }
  let m;
  await run('G2 narrow roof', async () => {
    await evalJs(scenarioExpression({ roofType: 'bang', mount: 'khungsat', houseW: 4, houseL: 30, houseAngle: 90 }));
    m = await probe();
    check('G2 narrow 4x30 roof angle90: all rendered corners inside roof', m.panels > 0 && m.nonFinite === 0 && m.badCorners === 0 && m.panels === m.placed,
      { panels: m.panels, placed: m.placed, badCorners: m.badCorners, sample: m.cornerSamples });
  });

  await run('G3 sloped20', async () => {
    await evalJs(scenarioExpression({ roofType: 'ton', mount: 'khungsat', roofAngle: 20, rackH: 1 }));
    m = await probe();
    check('G3 20deg pitched roof uses flush rack, follows roof, bifacial0', m.sloped.length > 0 && m.flat.length === 0 && m.sloped.every(n => n.alignment > 0.9999) && m.bifacial === 0 && m.structures.columns === 0,
      { panels: m.panels, flat: m.flat.length, minAlignment: Math.min(...m.sloped.map(n => n.alignment)), bifacial: m.bifacial, columns: m.structures.columns });
  });

  await run('G4 UI angle', async () => {
    await evalJs(scenarioExpression({ roofType: 'bang', mount: 'khungsat', houseAngle: 0 }));
    const before = await probe();
    await evalJs(`(function(){const el=document.getElementById('angleRange');el.value='90';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    await evalJs('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    m = await probe();
    const south = n => Math.abs(n.x) < 0.01 && n.y > 0.9 && n.z > 0.15;
    check('G4 UI angle0->90 keeps flat panels facing south and inside roof', before.flat.length > 0 && m.flat.length > 0 && before.flat.every(south) && m.flat.every(south) && m.badCorners === 0,
      { before: before.flat[0], after: m.flat[0], badCorners: m.badCorners });
  });

  await run('G12 rotate flat 4x30 keeps 36 panels', async () => {
    await evalJs(scenarioExpression({ roofType: 'bang', mount: 'khungsat', houseW: 4, houseL: 30, houseAngle: 0 }));
    const before = await probe();
    await evalJs(`(function(){const el=document.getElementById('angleRange');el.value='90';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    await evalJs('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    m = await probe();
    const flipped = await evalJs(`(()=>{const S=window.__solar;return {dir:S.state.strings[0]?.dir,dirChoice:S.state.dirChoice,count:S.state.strings[0]?.count};})()`);
    const south = n => Math.abs(n.x) < 0.01 && n.y > 0.9 && n.z > 0.15;
    check('G12 F02-live rotate 0->90 keeps 36 panels on 4x30 flat roof (flips to ngang, still south, inside roof)', before.panels === 36 && m.panels === 36 && m.panels === m.placed && m.badCorners === 0 && flipped.dir === 'ngang' && flipped.count === 36 && m.flat.every(south),
      { before: before.panels, after: m.panels, placed: m.placed, badCorners: m.badCorners, ...flipped });
  });

  for (const config of [
    { roofType: 'ton', mount: 'khungsat' },
    { roofType: 'bang', mount: 'khungsat', houseAngle: 90, rackH: 1 },
    { roofType: 'bang', mount: 'khungsat', dirChoice: 'ngang', rackH: 1 },
  ]) {
    await run('G5 BOM ' + JSON.stringify(config), async () => {
      await evalJs(scenarioExpression(config));
      m = await probe();
      check('G5 BOM matches rendered structure ' + JSON.stringify(config), m.panels > 0 && bomMatchesGeometry(m), { bom: m.bom, geometry: m.structures });
    });
  }
  await run('G7 rotate candidate layout', async () => {
    await evalJs(scenarioExpression({ roofType:'bang',mount:'khungsat',houseW:4,houseL:30,
      strings:[{slopeKey:'bang',count:20,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}] },false));
    const rotated = await evalJs(`(()=>{const S=window.__solar;S.state.selectedId=S.state.strings[0].id;S.refreshAll();
      const slope=S.getSlopes()[0];const candidateFits=S.insideRoof(slope,0,0,S.layoutSlots(20,'doc',slope,90),90);
      const input=document.getElementById('rotRange');input.value='90';input.dispatchEvent(new Event('input',{bubbles:true}));
      return {candidateFits,rot:S.state.strings[0].rot};})()`);
    m=await probe();
    check('G7 valid 90deg candidate uses rotated layout instead of rejecting old extents',rotated.candidateFits&&rotated.rot===90&&m.panels>0&&m.badCorners===0,
      {...rotated,panels:m.panels,badCorners:m.badCorners});
  });
  await run('G8 orientation retains rotation', async () => {
    await evalJs(scenarioExpression({roofType:'bang',mount:'khungsat',
      strings:[{slopeKey:'bang',count:2,dir:'doc',rot:90,cx:0,cy:4,disabled:[]}]},false));
    await evalJs(`(()=>{const S=window.__solar;S.state.selectedId=S.state.strings[0].id;S.refreshAll();document.querySelector('#dirOptions [data-v="ngang"]').click();return true;})()`);
    m=await probe();
    check('G8 portrait/landscape UI with existing rot90 cannot put corners outside roof',m.panels===2&&m.badCorners===0,
      {panels:m.panels,badCorners:m.badCorners,sample:m.cornerSamples});
  });
  await run('G9 disabled IDs survive shrink', async () => {
    await evalJs(scenarioExpression({roofType:'bang',mount:'khungsat',
      strings:[{slopeKey:'bang',count:28,dir:'doc',rot:0,cx:0,cy:0,disabled:[27]}]},false));
    const shrink=await evalJs(`(()=>{const S=window.__solar;const before=S.placedPanels(S.state.strings[0]);S.state.houseL=4;S.buildHouse();
      const during=S.placedPanels(S.state.strings[0]);S.state.houseL=11;S.buildHouse();
      return{before,during,after:S.placedPanels(S.state.strings[0]),disabled:S.state.strings[0].disabled};})()`);
    check('G9 temporary roof shrink preserves disabled panel metadata on expansion',shrink.before===27&&shrink.after===27&&shrink.disabled.includes(27),shrink);
  });
  await run('G10 disabled ghosts orientation',async()=>{
    await evalJs(scenarioExpression({roofType:'bang',mount:'khungsat',houseW:4,houseL:30,houseAngle:90,
      strings:[{slopeKey:'bang',count:25,dir:'doc',rot:0,cx:0,cy:0,disabled:Array.from({length:25},(_,i)=>i)}]},false));
    const ghosts=await evalJs(`(()=>{const S=window.__solar,T=S.THREE;S.scene.updateMatrixWorld(true);let total=0,bad=0;
      S.houseGroup.traverse(o=>{if(!o.isMesh||!o.userData.isDisabled)return;total++;const p=o.geometry.parameters,n=o.getWorldDirection(new T.Vector3());
        if(!(Math.abs(n.x)<.01&&n.y>.9&&n.z>.15))bad++;
        for(const x of[-p.width/2,p.width/2])for(const y of[-p.height/2,p.height/2]){const q=S.houseGroup.worldToLocal(o.localToWorld(new T.Vector3(x,y,p.depth/2)));
          if(Math.abs(q.x)>2.025||Math.abs(q.z)>15.025)bad++;}});
      return{total,bad,active:S.state.strings.reduce((n,s)=>n+S.placedPanels(s),0)};})()`);
    check('G10 all-disabled flat array keeps 25 ghosts oriented and inside narrow roof',ghosts.total===25&&ghosts.bad===0&&ghosts.active===0,ghosts);
  });
  await run('G11 physical shading fixture',async()=>{
    const shade=await evalJs(validShadingFixture);
    const without=await evalJs(`(()=>{const S=window.__solar;S.applyState({...S.collectState(),showTumThang:false});S.buildHouse();S.refreshAll();return S.calcShadingLossPct();})()`);
    check('G11 valid panel north of tum is shaded; cache stable; obstacle removal invalidates cache',shade.active===1&&shade.warnings.length===0&&shade.v1>0&&shade.v1<=60&&shade.cached&&without===0,
      {...shade,without});
  });
  check('G6 no uncaught browser errors during UI scenarios', harness.runtimeErrors.length === 0, harness.runtimeErrors);
  await harness.shot('geometry-v126.png');
  await harness.artifact('geometry-v126-results.json', JSON.stringify(results, null, 2));
  console.log(`Geometry v126: ${results.filter(r => r.pass).length}/${results.length} PASS`);
  if (results.some(r => !r.pass)) process.exitCode = 1;
} catch (error) {
  console.error('TEST ERROR:', error.stack || error);
  process.exitCode = 1;
} finally {
  await harness?.cleanup();
}
