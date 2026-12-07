// Real two-origin browser regression for the quote button and full-data bridge.
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { createHarness } from './cdp-test-harness.mjs';

const checks = [];
const check = (name, pass, detail = {}) => {
  checks.push({ name, pass: !!pass, detail });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(detail));
};
const until = async (task, label) => {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) { const value = await task(); if (value) return value; await sleep(100); }
  throw Error('Timed out: ' + label);
};
let h, receiver;
try {
  receiver = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(`<!doctype html><meta charset="utf-8"><title>Quote transfer receiver</title><script>
      window.received=[];window.failures=[];
      window.addEventListener('message',e=>{
        if(e.source!==window.opener)return;
        if(e.data?.type==='VCC_SOLAR_3D_DATA')window.received.push(e.data);
        if(e.data?.type==='VCC_SOLAR_3D_ERROR')window.failures.push(e.data);
      });
      window.opener?.postMessage({type:'VCC_REQUEST_3D_DATA',schemaVersion:1},'*');
    </script>`);
  });
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + receiver.address().port;
  h = await createHarness({ initScript: `localStorage.setItem('solar3d.tour_done_v1','1')` });
  await h.send('Page.navigate', { url: h.url + '?vccOrigin=' + encodeURIComponent(origin) });
  await until(() => h.evalJs('!!window.__solar'), 'provider ready');
  const fixture = await h.evalJs(`(()=>{
    const S=window.__solar;
    S.applyState({roofType:'bang',houseW:9,houseL:11,mount:'khungsat',strings:[{slopeKey:'bang',count:9,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]});
    document.getElementById('surveyStart').click();const v=S.state.survey;
    Object.assign(v,{surveyorName:'Bridge test',surveyDate:'2026-12-07',roofMaterial:'be_tong',houseMeasurements:{houseW:9,houseL:11}});
    v.surveyLocation.province='Hà Nội';v.inverterLocation={place:'trong_nha',room_note:'Ground floor',distance_to_meter_m:0};
    v.cabinetLocation={place:'trong_nha',room_note:'Utility room',distance_to_meter_m:2,cabinet_type:'CAB'};
    v.meterInfo={phases:3,meter_type:'dien_tu',location_note:'Entrance'};
    const f=S.getSlopes()[0];v.faces={bang:{selected:true,slopeW_m:f.uLen,slopeL_m:f.vLen}};
    const c=document.createElement('canvas');c.width=420;c.height=420;const ctx=c.getContext('2d'),pixels=ctx.createImageData(420,420);
    let seed=7;for(let i=0;i<pixels.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;pixels.data[i]=seed&255;pixels.data[i+1]=(seed>>>8)&255;pixels.data[i+2]=(seed>>>16)&255;pixels.data[i+3]=255;}
    ctx.putImageData(pixels,0,0);const photo=c.toDataURL('image/jpeg',.65);
    v.surveyPhotos=[{photo_id:'real-photo',face:'bang',note:'Mái khảo sát',taken_at:'2026-12-07',dataUrl:photo}];
    S.state.externalDevices=[{item_id:'acc',device_name:'Accessory',catalogue_code:'ACC',quantity:2,unit:'bộ',reference_unit_price:100,installation_note:'Utility room',outside_reason:'thiết bị đặt trong nhà',item_kind:'accessory',in_model_3d:false,survey_photos:['real-photo']}];
    S.refreshAll();window.expectedScene=JSON.stringify(S.collectState());
    return {valid:S.validateSurvey().ok,sceneLength:window.expectedScene.length,photoLength:photo.length,errors:S.validateSurvey().errors};
  })()`);
  check('valid real-photo survey exceeds the old 65 KB URL limit', fixture.valid && fixture.sceneLength > 65536 && fixture.photoLength <= 230000, fixture);
  const click = async id => {
    const result = await h.send('Runtime.evaluate', { expression: `document.getElementById(${JSON.stringify(id)}).click();true`, userGesture: true, returnByValue: true });
    if (result.result.exceptionDetails) throw Error(JSON.stringify(result.result.exceptionDetails));
  };
  await h.evalJs(`(()=>{const open=window.open.bind(window);window.open=(...args)=>(window.__quotePeer=open(...args));return true})()`);
  await click('linkBaoGiaBtn');
  const target = await until(async () => (await h.send('Target.getTargets')).result.targetInfos.find(t => t.type === 'page' && t.url.startsWith(origin)), 'quote tab opens');
  const child = await h.attachTarget(target.targetId);
  await until(() => child.evalJs('window.received?.length>0'), 'quote receives complete design');
  const payload = await child.evalJs('window.received.at(-1)');
  check('button opens short quote URL without putting scene or photos in it', target.url.length < 150 && target.url.includes('transfer=1#/builder') && !target.url.includes('scene3d'), { url: target.url });
  const expected = await h.evalJs('window.expectedScene');
  check('cross-origin handoff preserves scene, field photo, off-model items and BOM', payload.scene3d === expected && payload.surveyPhotos?.[0]?.dataUrl === JSON.parse(expected).survey.surveyPhotos[0].dataUrl && payload.externalDevices?.[0]?.quantity === 2 && payload.bom?.railM > 0 && payload.panels === 9 && payload.kwp === 5.58, { panels: payload.panels, kwp: payload.kwp, photos: payload.surveyPhotos?.length, sceneLength: payload.scene3d?.length });
  const hash = await child.evalJs(`(async()=>{const p=window.received.at(-1);const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(p.scene3d));return [...new Uint8Array(b)].map(n=>n.toString(16).padStart(2,'0')).join('')===p.snapshotSceneHash})()`);
  check('snapshot hash matches full scene and all five images satisfy the contract', hash && payload.snapshots.length === 5 && payload.snapshots.every(p => p.dataUrl.length <= 350000), { hash, roles: payload.snapshots.map(p => p.id), lengths: payload.snapshots.map(p => p.dataUrl.length) });
  // Check the real VCC import rules when its source is available beside ve3d.
  const { existsSync } = await import('node:fs');
  const contractUrl = new URL('../../../Kiểm tra và xây dựng báo giá/frontend/src/utils/solar3dContract.js', import.meta.url);
  if (existsSync(contractUrl)) {
    const contract = await import(contractUrl.href);
    check('actual VCC receiver accepts the complete hashed payload', contract.solar3dImportError(payload) === null && await contract.hashSolar3dScene(payload.scene3d) === payload.snapshotSceneHash, { error: contract.solar3dImportError(payload) });
  }
  await h.evalJs(`window.__solar.state.houseAngle=117;window.__solar.refreshAll();true`);
  await click('linkBaoGiaTop');
  await until(() => child.evalJs('window.received.length===2'), 'second click resends');
  const tabs = (await h.send('Target.getTargets')).result.targetInfos.filter(t => t.type === 'page' && t.url.startsWith(origin));
  check('top button reuses the quote tab and sends the latest design on a second click', tabs.length === 1 && await child.evalJs('JSON.parse(window.received.at(-1).scene3d).houseAngle===117'), { tabs: tabs.length });
  // Correct origin but a sibling window must not obtain private survey/photos.
  await child.evalJs(`window.__strangerReplies=0;const f=document.createElement('iframe');f.srcdoc='<script>window.addEventListener("message",e=>{if(e.data?.type==="VCC_SOLAR_3D_DATA")parent.__strangerReplies++});parent.opener.postMessage({type:"VCC_REQUEST_3D_DATA",schemaVersion:1},"*")<\/script>';document.body.append(f);true`);
  await sleep(700);
  check('unrelated window with the VCC origin cannot request private design data', await child.evalJs('window.__strangerReplies===0'));
  await h.evalJs(`window.__solar.state.survey.surveyorName='';window.__solar.refreshAll();true`);
  await child.evalJs(`window.opener.postMessage({type:'VCC_REQUEST_3D_DATA',schemaVersion:1},'*');true`);
  await until(() => child.evalJs('window.failures.length>0'), 'invalid survey rejected');
  check('incomplete survey reports failure and never transfers a draft as valid', await child.evalJs('window.received.length===2') && await h.evalJs(`document.getElementById('notice').textContent.includes('Khảo sát còn lỗi')`));
  await h.evalJs(`window.__solar.state.survey.surveyorName='Bridge test';window.__solar.refreshAll();true`);
  await child.send('Page.close');
  await until(() => h.evalJs('window.__quotePeer.closed'), 'closed quote tab is observed by the provider');
  const blocked = await h.evalJs(`(()=>{const open=window.open;window.open=()=>null;document.getElementById('linkBaoGiaBtn').click();window.open=open;return document.getElementById('notice').textContent})()`);
  check('popup blocking gives a visible actionable message and keeps the design', blocked.includes('Cho phép cửa sổ bật lên') && await h.evalJs('JSON.parse(JSON.stringify(window.__solar.collectState())).survey.surveyPhotos.length===1'), { notice: blocked });
  // A non-VCC opener used to swallow the click: postMessage silently missed its target.
  const source = await h.evalJs(`(()=>{const w=window.open(location.href,'unrelated-provider');return !!w})()`);
  const providerTarget = await until(async () => (await h.send('Target.getTargets')).result.targetInfos.find(t => t.type === 'page' && t.url.includes('vccOrigin=') && t.openerId), 'provider with unrelated opener');
  const second = await h.attachTarget(providerTarget.targetId);
  await until(() => second.evalJs('!!window.__solar'), 'second provider ready');
  await second.evalJs(`window.__solar.applyState({roofType:'bang',houseW:9,houseL:11,strings:[{slopeKey:'bang',count:9,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]});window.__solar.refreshAll();true`);
  await second.send('Runtime.evaluate', { expression: `document.getElementById('linkBaoGiaBtn').click();true`, userGesture: true });
  const opened = await until(async () => (await h.send('Target.getTargets')).result.targetInfos.find(t => t.type === 'page' && t.url.startsWith(origin)), 'unrelated opener does not swallow click');
  check('opening 3D from another app still opens the quote app', source && !!opened);
  check('no uncaught JavaScript errors', h.runtimeErrors.length === 0, h.runtimeErrors);
  await h.artifact('quote-transfer-results.json', JSON.stringify(checks, null, 2));
} catch (error) {
  check('fatal', false, { error: error.stack });
  if (h) await h.artifact('quote-transfer-results.json', JSON.stringify(checks, null, 2));
} finally {
  await h?.cleanup();
  if (receiver) { receiver.closeAllConnections(); await new Promise(resolve => receiver.close(resolve)); }
}
console.log(`Quote transfer: ${checks.filter(c => c.pass).length}/${checks.length} PASS`);
if (!checks.length || checks.some(c => !c.pass)) process.exitCode = 1;
