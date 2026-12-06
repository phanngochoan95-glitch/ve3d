// Regressions for the two live survey bugs. Uses real UI events and rendered panel meshes.
import { createHarness } from './cdp-test-harness.mjs';
import { probeExpression, scenarioExpression } from './geometry-test-probe.mjs';

let h;
const results = [];
const check = (name, pass, detail = {}) => {
  results.push({ name, pass: !!pass, detail });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(detail));
};
const run = async (name, task) => { try { await task(); } catch (error) { check(name, false, { error: error.stack }); } };
try {
  h = await createHarness({ initScript: `localStorage.setItem('solar3d.tour_done_v1','1');
    window.confirmCalls=0;window.confirm=()=>{window.confirmCalls++;return false;};` });
  const js = h.evalJs;
  const click = async selector => {
    const point = await js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});
      const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
    await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
  };
  await run('delete equipment', async () => {
    await js(`(()=>{document.getElementById('surveyStart').click();document.querySelector('[data-survey-step="3"]').click();
      const S=window.__solar;for(const [name,price] of [['Tủ điện tổng',3000000],['Inverter',10000000],['Battery',20000000]]){
        document.getElementById('surveyAddDevice').click();const d=S.state.externalDevices.at(-1);
        Object.assign(d,{device_name:name,catalogue_code:name,quantity:1,unit:'bộ',reference_unit_price:price,
          installation_note:'Phòng thiết bị',outside_reason:'thiết bị đặt trong nhà'});
      }S.refreshAll();S.saveAuto();window.deleteFixture=S.collectState();document.getElementById('surveyField').open=true;return true;})()`);
    await click('[data-device-remove="1"]');
    const d = await js(`(()=>{const S=window.__solar;return {names:S.state.externalDevices.map(d=>d.device_name),
      ids:S.state.externalDevices.map(d=>d.item_id),original:window.deleteFixture.externalDevices.map(d=>d.item_id),
      total:S.getSurveyBoq().outsideTotal,cards:document.querySelectorAll('[data-device-remove]').length,
      wire:S.surveyPayload().externalDevices.length,confirmCalls:window.confirmCalls,
      saved:JSON.parse(localStorage.getItem('solar3d.autosave.v1')).externalDevices.length};})()`);
    check('one real click deletes the middle item when native confirm is unavailable',
      d.names.join('|') === 'Tủ điện tổng|Battery' && d.cards === 2 && d.confirmCalls === 0, d);
    check('deletion preserves remaining IDs and updates BoQ, payload and autosave',
      d.ids[0] === d.original[0] && d.ids[1] === d.original[2] && d.total === 23000000 && d.wire === 2 && d.saved === 2, d);
    await js('document.getElementById("undoBtn").click();true');
    const undo = await js('window.__solar.collectState().externalDevices');
    check('Undo immediately restores the deleted device with its original ID and price',
      undo.length === 3 && undo[1].item_id === d.original[1] && undo[1].reference_unit_price === 10000000, undo);
    await js('document.getElementById("redoBtn").click();true');
    check('Redo reapplies only that deletion', await js('window.__solar.state.externalDevices.map(d=>d.device_name).join("|")==="Tủ điện tổng|Battery"'));
    await click('[data-device-remove="1"]');
    await click('[data-device-remove="0"]');
    check('reindexed last and first items can both be removed', await js('window.__solar.state.externalDevices.length===0&&document.querySelectorAll("[data-device-remove]").length===0&&window.__solar.getSurveyBoq().outsideTotal===0'));
    await js('window.surveyReloadOldDocument=true');await h.send('Page.reload');
    let reloaded = false;
    for (let i = 0; i < 60; i++) {
      try { if (await js('!window.surveyReloadOldDocument&&!!window.__solar')) { reloaded = true; break; } } catch {}
      await new Promise(r => setTimeout(r, 100));
    }
    check('reload retains removal of all equipment', reloaded && await js('window.__solar.state.externalDevices?.length===0'));
  });

  const auto = async (name, config, expected, starting = []) => run(name, async () => {
    await js(scenarioExpression({ mpptMin:150,mpptMax:850,panelVoc:52.66,panelVmp:44.33,
      ...config, survey: null, externalDevices: null, boqPanel: null, strings: starting }, false));
    await js('document.getElementById("surveyStart").click();true');
    const before = await js(`(()=>{const S=window.__solar;return {panels:S.state.strings.reduce((n,s)=>n+S.placedPanels(s),0),
      strings:S.state.strings.map(s=>({id:s.id,count:s.count,disabled:s.disabled,placed:S.placedPanels(s)}))};})()`);
    await js('document.getElementById("autoBtn").click();true');
    const d = await js(`(()=>{const S=window.__solar;return {notice:document.getElementById('notice').textContent,
      strings:S.state.strings.map(s=>({id:s.id,key:s.slopeKey,count:s.count,disabled:s.disabled,placed:S.placedPanels(s),invalid:s.constraintInvalid})),
      boq:S.getSurveyBoq().panels,elec:S.stringElectricalCheck(),warnings:S.getLayoutWarnings()};})()`);
    const m = await js(probeExpression);
    const added = m.panels - before.panels;
    const toast = /Đã xếp thêm ([0-9]+) chuỗi · ([0-9]+) tấm/.exec(d.notice);
    const created = d.strings.filter(s => !before.strings.some(old => old.id === s.id));
    const preserved = before.strings.every(old => d.strings.some(s => s.id === old.id && s.count === old.count && s.placed === old.placed && JSON.stringify(s.disabled) === JSON.stringify(old.disabled)));
    check(name + ': mesh, BoQ, toast and original strings agree',
      m.panels === d.boq && m.badCorners === 0 && preserved && (expected == null ? m.panels > 0 : m.panels === expected) &&
      (added > 0 ? !!toast && Number(toast[2]) === added && Number(toast[1]) === created.length : !toast),
      { before: before.panels, panels: m.panels, badCorners: m.badCorners, ...d });
    check(name + ': every new string has panels and passes voltage constraints',
      created.every(s => s.placed === s.count && s.placed > 0 && !s.invalid) && d.elec.overV.length === 0 && d.elec.underV.length === 0,
      { created, elec: d.elec });
    const state = await js('JSON.stringify(window.__solar.collectState().strings)');
    await js('document.getElementById("autoBtn").click();true');
    check(name + ': second click adds no empty strings or success toast',
      await js('JSON.stringify(window.__solar.collectState().strings)') === state &&
      !/Đã xếp thêm/.test(await js('document.getElementById("notice").textContent')));
  });
  await auto('reported 9 to 36 panels on two pitched faces', {}, 36,
    [{ slopeKey: 'trai', count: 9, dir: 'doc', rot: 0, cx: 0, cy: 0, disabled: [] }]);
  await auto('empty pitched roof split into valid strings', {}, 36);
  await auto('tile roof split into valid strings', { roofType: 'ngoi' }, 36);
  await auto('hip roof split into valid strings', { roofType: 'nhat' }, null);
  await auto('mixed pitched and flat faces', { roofType: 'hai_doc_bang' }, null);
  await auto('flat roof split into valid strings', { roofType: 'bang' }, 28);
  await auto('landscape pitched roof', { dirChoice: 'ngang' }, 32);
  await auto('narrow flat rack at angle90', { roofType: 'bang', mount: 'khungsat', houseW: 4, houseL: 30, houseAngle: 90 }, null);
  await auto('roof with an obstacle', { roofType: 'bang', showTumThang: true }, null);
  await auto('not enough space for minimum MPPT string', { roofType: 'bang', houseW: 4, houseL: 4, mpptMin: 200 }, 0);
  await auto('impossible voltage window', { mpptMin: 800, mpptMax: 850 }, 0);
  await auto('minimum string too large to split the remaining face', { mpptMin: 380 }, 30);
  await auto('existing disabled panel stays disabled', {}, null,
    [{ slopeKey: 'trai', count: 9, dir: 'doc', rot: 0, cx: 0, cy: 0, disabled: [0] }]);
  check('no uncaught browser exceptions', h.runtimeErrors.length === 0, h.runtimeErrors);
  await h.artifact('survey-live-fixes.json', JSON.stringify(results, null, 2));
} catch (error) { check('fatal', false, { error: error.stack }); }
finally { if (h) await h.cleanup(); }
console.log(`Survey live fixes: ${results.filter(r => r.pass).length}/${results.length} PASS`);
if (!results.length || results.some(r => !r.pass)) process.exitCode = 1;
