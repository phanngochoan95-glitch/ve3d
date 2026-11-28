// Real frontend/backend E2E. No production test API and no quote save/write calls.
// Start VCC Vite with VITE_VE3D_URL matching --ve3d-url; /api must reach a local backend.
// node tools/test-vcc-roundtrip-v126.mjs --vcc-url=http://127.0.0.1:5173/ --ve3d-url=http://127.0.0.1:8123/
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { createHarness } from './cdp-test-harness.mjs';

const arg = key => process.argv.find(value => value.startsWith('--' + key + '='))?.slice(key.length + 3);
const vccUrl = arg('vcc-url'), ve3dUrl = arg('ve3d-url');
if (!vccUrl || !ve3dUrl) throw new Error('Supply --vcc-url and --ve3d-url; configure VCC VITE_VE3D_URL explicitly.');
for (const url of [vccUrl, ve3dUrl]) if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)) throw new Error('E2E runner is restricted to local test servers.');
const vccOrigin = new URL(vccUrl).origin, ve3dOrigin = new URL(ve3dUrl).origin;
const results = [];
const check = (name, pass, detail) => { results.push({ name, pass: !!pass, detail }); console.log((pass ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(detail)); };
async function until(task, label, timeout = 30000) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try { const value = await task(); if (value) return value; } catch (error) { lastError = error; }
    await sleep(150);
  }
  throw new Error('Timed out: ' + label + (lastError ? ' (' + lastError.message + ')' : ''));
}
const seedScene = { v: 1, roofType: 'bang', houseW: 9, houseL: 11, mount: 'khungsat', houseAngle: 37,
  roofAngle: 26, midFlatPct: 40, wallH: 3, ridgePct: 50, edgeMargin: 0.22, rackH: 0.8, rackTilt: 15,
  rackSpacing: 0.6, showTumThang: false, showBonNuoc: false, showTuongBao: false, showSetback: false,
  roofPoly: [{ x: -3.5, z: -4 }, { x: 3.5, z: -4 }, { x: 3.5, z: 4 }, { x: -3.5, z: 4 }],
  strings: [{ slopeKey: 'bang', count: 4, dir: 'doc', rot: 0, cx: 0, cy: 0, disabled: [] }] };
const launch = new URL(vccUrl);
launch.hash = '/builder';
for (const [key, value] of Object.entries({ from: 've3d', schemaVersion: 1, roof: 'bang', mount: 'khungsat',
  dir: 37, tilt: 15, w: 9, l: 11, roofAreaM2: 56, panels: 4, kwp: 2.48, scene3d: JSON.stringify(seedScene) })) launch.searchParams.set(key, value);
const initScript = `(() => {
  const log=window.__roundtripLog={requests:[],responses:[],messages:[],pending:0,changedAt:0};
  const original=window.fetch.bind(window);
  window.fetch=async (...args)=>{
    const requestUrl=String(args[0]?.url||args[0]); const calculate=requestUrl.includes('/api/builder/calculate');
    if(calculate) {let body;try{body=JSON.parse(args[1]?.body||'{}')}catch{}log.requests.push({at:Date.now(),body});log.pending++;log.changedAt=Date.now();}
    const response=await original(...args);
    if(calculate) response.clone().json().then(data=>log.responses.push({at:Date.now(),data})).catch(()=>{}).finally(()=>{log.pending--;log.changedAt=Date.now();});
    return response;
  };
  window.addEventListener('message',event=>log.messages.push({at:Date.now(),origin:event.origin,data:event.data}));
})();`;
let harness, attacker;
try {
  harness = await createHarness({ url: launch.toString(), initScript,
    readyExpression: `document.body && document.body.textContent.includes('2. Cấu Hình Thiết Bị')` });
  const { evalJs } = harness;
  const clickText = pattern => evalJs(`(function(){const re=new RegExp(${JSON.stringify(pattern)});const button=[...document.querySelectorAll('button')].find(el=>re.test(el.textContent));if(!button)throw new Error('Button not found: '+re);button.click();return true;})()`);
  await until(() => evalJs('window.__roundtripLog.responses.some(r=>r.data.success&&Array.isArray(r.data.items))'), 'VCC initial calculation');
  const openStudio = async () => {
    await clickText('1\\. Nhu Cầu');
    await until(() => evalJs(`[...document.querySelectorAll('button')].some(el=>/Chỉnh Sửa 3D Studio|Vẽ Phối Cảnh Trong 3D Studio/.test(el.textContent))`), 'Studio button');
    await clickText('Chỉnh Sửa 3D Studio|Vẽ Phối Cảnh Trong 3D Studio');
    return until(() => evalJs(`document.querySelector('iframe[title="Solar 3D Simulator Studio"]')?.src`), 'Studio iframe');
  };
  const iframeClient = async match => until(async () => {
    const response = await harness.send('Page.getFrameTree');
    const visit = node => [node.frame, ...(node.childFrames || []).flatMap(visit)];
    const frame = visit(response.result.frameTree).find(f => match(f.url));
    if (frame) {
      const client = harness.frameClient(frame.id);
      if (client && await client.evalJs('!!window.__solar')) return client;
    }
    const targets = (await harness.send('Target.getTargets')).result.targetInfos;
    const target = targets.find(t => t.type === 'iframe' && match(t.url));
    if (!target) return null;
    const client = await harness.attachTarget(target.targetId);
    return await client.evalJs('!!window.__solar') ? client : null;
  }, '3D iframe execution context');

  let iframeSrc = await openStudio();
  const firstUrl = new URL(iframeSrc);
  const firstHash = JSON.parse(decodeURIComponent(firstUrl.hash.slice(3)));
  check('R1 VCC uses explicit local peer, exact origin and stored #scene', firstUrl.origin === ve3dOrigin
    && firstUrl.searchParams.get('vccOrigin') === vccOrigin && firstHash.houseAngle === 37 && firstHash.roofPoly.length === 4,
  { iframeOrigin: firstUrl.origin, vccOrigin: firstUrl.searchParams.get('vccOrigin'), sceneAngle: firstHash.houseAngle });
  let frame = await iframeClient(url => url.startsWith(ve3dOrigin) && !url.includes('unrelatedPeer'));
  const restored = await frame.evalJs('window.__solar.collectState()');
  check('R2 #scene wins over coarse quote inputs and restores polygon/layout', restored.houseW === 9 && restored.houseL === 11
    && restored.houseAngle === 37 && JSON.stringify(restored.roofPoly) === JSON.stringify(seedScene.roofPoly) && restored.strings.length > 0,
  { w: restored.houseW, l: restored.houseL, angle: restored.houseAngle, strings: restored.strings.length, polygon: restored.roofPoly });

  await frame.evalJs(`(function(){const width=document.getElementById('houseW');width.value='9.5';width.dispatchEvent(new Event('change',{bubbles:true}));
    const angle=document.getElementById('angleRange');angle.value='113';angle.dispatchEvent(new Event('input',{bubbles:true}));angle.dispatchEvent(new Event('change',{bubbles:true}));
    const target=document.getElementById('targetKwpInput');target.value='5.58';target.dispatchEvent(new Event('change',{bubbles:true}));
    document.getElementById('autoBtn').click();return true;})()`);
  await frame.evalJs('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  const summarize = `(() => {const p=window.__roundtripExpectedPayload=window.__solar.prepareBaoGiaPayload();return {kwp:p.kwp,panels:p.panels,w:p.w,l:p.l,dir:p.dir,
    roofAreaM2:p.roofAreaM2,bom:p.bom,bifacialGainPct:p.bifacialGainPct,geometryValid:p.geometryValid,scene3d:p.scene3d,snapshotCount:p.snapshots?.length,imagesValid:p.snapshots?.every(s=>/^data:image\\//.test(s.dataUrl)),schemaVersion:p.schemaVersion};})()`;
  const expected = await frame.evalJs(summarize);
  check('R3 edited payload keeps physical panel count, geometry area, scene and five real images', expected.panels > 0 && Math.abs(expected.kwp-expected.panels*0.62)<0.011 && expected.w === 9.5 && expected.dir === 113
    && expected.roofAreaM2 === 56 && expected.roofAreaM2 !== expected.w * expected.l && expected.snapshotCount >= 5 && expected.imagesValid && !!expected.scene3d && expected.schemaVersion===1 && expected.geometryValid,
  { ...expected, scene3d: 'length=' + expected.scene3d?.length });

  const apply = async client => {
    const cutoff = await evalJs('Date.now()');
    await client.evalJs(`document.getElementById('linkBaoGiaBtn').click();true`);
    await until(() => evalJs(`!document.querySelector('iframe[title="Solar 3D Simulator Studio"]')`), 'trusted apply closes Studio');
    return until(() => evalJs(`(()=>{const log=window.__roundtripLog;return log.pending===0&&Date.now()-log.changedAt>700
      ?log.responses.filter(r=>r.at>=${cutoff}&&r.data.success&&r.data.items?.some(i=>i.is_from_3d_bom)).at(-1)?.data:null;})()`), 'settled BOM backend calculation', 45000);
  };
  const bomSummary = data => {
    const rows = data.items.filter(item => item.is_from_3d_bom);
    const quantities = Object.fromEntries(rows.map(item => [item.solar3d_bom_key, item.quantity]));
    const bomQuantities = { ...expected.bom, ...(expected.bom.feetByType ? { feet: 0, ...expected.bom.feetByType } : {}) };
    const positive = Object.keys(bomQuantities).filter(key => ['railM','cotM','damM','giangM','feet','lfeet','baseplate','midClamps','endClamps'].includes(key) && bomQuantities[key] > 0);
    return { pass: positive.length === rows.length && new Set(rows.map(i=>i.solar3d_bom_key)).size === rows.length
      && positive.every(key => Math.abs(Number(quantities[key]) - bomQuantities[key]) < 0.0001), quantities, rows: rows.length,
      panelQuantity: data.items.filter(i=>i.category==='solar_panel').reduce((n,i)=>n+Number(i.quantity),0) };
  };
  const firstData = await apply(frame);
  let actual = bomSummary(firstData);
  const lastRequest = await evalJs('window.__roundtripLog.requests.at(-1).body');
  check('R4 actual VCC/BE BoQ receives exact BOM, panel quantity and roof polygon area', actual.pass && actual.panelQuantity === expected.panels
    && lastRequest.roof_area_sqm === expected.roofAreaM2, { ...actual, roofArea: lastRequest.roof_area_sqm });
  await clickText('3\\. Bảng Khối Lượng');
  const visibleBom = await evalJs(`[...document.querySelectorAll('tr')].filter(row=>/Rail đỡ pin|Cột trụ đỡ khung|Dầm xà gồ chính|Hệ giằng chéo|Chân đế móng|Mid Clamp|End Clamp/.test(row.textContent)).map(row=>row.textContent.slice(0,140))`);
  check('R5 imported BOM is visible in the real quote table', visibleBom.length >= actual.rows, {domRows:visibleBom.length,sample:visibleBom.slice(0,3)});

  iframeSrc = await openStudio();
  const reopenedScene = JSON.parse(decodeURIComponent(new URL(iframeSrc).hash.slice(3)));
  frame = await iframeClient(url => url.startsWith(ve3dOrigin) && !url.includes('unrelatedPeer'));
  const reopened = await frame.evalJs('window.__solar.collectState()');
  check('R6 reopening preserves exact edited geometry and scene', reopened.houseW === 9.5 && reopened.houseAngle === 113
    && reopenedScene.houseAngle === 113 && JSON.stringify(reopened.roofPoly) === JSON.stringify(seedScene.roofPoly)
    && JSON.stringify(reopened.strings) === JSON.stringify(JSON.parse(expected.scene3d).strings),
  { w: reopened.houseW, angle: reopened.houseAngle, strings: reopened.strings.length });
  const secondData = await apply(frame);
  const secondBom = bomSummary(secondData);
  check('R7 identical re-import replaces BOM without duplicates or quantity inflation', secondBom.pass
    && secondBom.rows === actual.rows && JSON.stringify(secondBom.quantities) === JSON.stringify(actual.quantities), secondBom);

  await openStudio();
  const foreignPayload = { type:'VCC_SOLAR_3D_DATA',schemaVersion:1,kwp:99,panels:99,roof:'bang',mount:'khungsat',w:9,l:11,roofAreaM2:99 };
  const countBefore = await evalJs('window.__roundtripLog.requests.length');
  const unrelatedUrl = new URL(ve3dUrl); unrelatedUrl.searchParams.set('unrelatedPeer','1');
  unrelatedUrl.searchParams.set('embedded','1'); unrelatedUrl.searchParams.set('vccOrigin',vccOrigin);
  await evalJs(`(()=>{const el=document.createElement('iframe');el.id='unrelatedPeer';el.src=${JSON.stringify(unrelatedUrl.toString())};el.style='position:fixed;width:320px;height:300px;left:-2000px';document.body.append(el);return true;})()`);
  const stranger = await iframeClient(url => url.includes('unrelatedPeer=1'));
  await stranger.evalJs(`window.parent.postMessage(${JSON.stringify(foreignPayload)},${JSON.stringify(vccOrigin)});true`);
  await until(()=>evalJs(`window.__roundtripLog.messages.some(m=>m.origin===${JSON.stringify(ve3dOrigin)}&&m.data?.kwp===99)`),'real same-origin message from unrelated source');
  await sleep(900);
  check('R8 genuine correct-origin message from unrelated window is rejected', await evalJs(`!!document.querySelector('iframe[title="Solar 3D Simulator Studio"]')&&window.__roundtripLog.requests.length===${countBefore}`),
    { requestsBefore:countBefore,requestsAfter:await evalJs('window.__roundtripLog.requests.length') });
  await evalJs('document.getElementById("unrelatedPeer").remove();true');

  attacker = http.createServer((_request,response) => {
    response.writeHead(200,{'Content-Type':'text/html'});
    response.end('<!doctype html><script>parent.postMessage(' + JSON.stringify(foreignPayload) + ',' + JSON.stringify(vccOrigin) + ')</script>');
  });
  await new Promise(resolve=>attacker.listen(0,'127.0.0.1',resolve));
  const attackOrigin='http://127.0.0.1:'+attacker.address().port;
  await evalJs(`document.querySelector('iframe[title="Solar 3D Simulator Studio"]').src=${JSON.stringify(attackOrigin)};true`);
  await until(()=>evalJs(`window.__roundtripLog.messages.some(m=>m.origin===${JSON.stringify(attackOrigin)})`),'real foreign-origin message');
  await sleep(900);
  check('R9 genuine wrong-origin message from the referenced iframe is rejected', await evalJs(`!!document.querySelector('iframe[title="Solar 3D Simulator Studio"]')&&window.__roundtripLog.requests.length===${countBefore}`),
    { rejectedOrigin:attackOrigin,requestsAfter:await evalJs('window.__roundtripLog.requests.length') });
  await clickText('Đóng Studio');
  await openStudio();
  await iframeClient(url=>url.startsWith(ve3dOrigin)&&!url.includes('unrelatedPeer'));
  // srcdoc inherits the real VCC origin but has a different WindowProxy from
  // the provider's parent: this isolates the provider's source validation.
  const siblingScript=`<script>window.addEventListener('message',event=>{if(event.data?.type==='VCC_SOLAR_3D_DATA')parent.postMessage({type:'VCC_TEST_UNTRUSTED_REPLY'},${JSON.stringify(vccOrigin)})});parent.document.querySelector('iframe[title="Solar 3D Simulator Studio"]').contentWindow.postMessage({type:'VCC_REQUEST_3D_DATA',schemaVersion:1},${JSON.stringify(ve3dOrigin)});parent.postMessage({type:'VCC_TEST_REQUEST_SENT'},${JSON.stringify(vccOrigin)});</script>`;
  await evalJs(`(()=>{const el=document.createElement('iframe');el.id='untrustedVccSibling';el.srcdoc=${JSON.stringify(siblingScript)};document.body.append(el);return true;})()`);
  await until(()=>evalJs(`window.__roundtripLog.messages.some(m=>m.data?.type==='VCC_TEST_REQUEST_SENT')`),'untrusted sibling request executed');
  await sleep(900);
  check('R10 provider rejects request from a sibling with trusted VCC origin but wrong source',await evalJs(`!window.__roundtripLog.messages.some(m=>m.data?.type==='VCC_TEST_UNTRUSTED_REPLY')`),
    {replies:await evalJs(`window.__roundtripLog.messages.filter(m=>m.data?.type==='VCC_TEST_UNTRUSTED_REPLY').length`)});
  await evalJs('document.getElementById("untrustedVccSibling").remove();true');
  const fallback=await frame.evalJs(`(()=>{const u=new URL(window.__solar.getBaoGiaUrl());const scene=JSON.parse(u.searchParams.get('scene3d'));const bom=JSON.parse(u.searchParams.get('bom'));
    let snapshots=[];try{snapshots=JSON.parse(u.searchParams.get('snapshots')||'[]')}catch{}return {origin:u.origin,schemaVersion:u.searchParams.get('schemaVersion'),geometryValid:u.searchParams.get('geometryValid'),
      sceneAngle:scene.houseAngle,sceneWidth:scene.houseW,polygon:scene.roofPoly?.length,roofAreaM2:Number(u.searchParams.get('roofAreaM2')),
      feetByType:bom.feetByType,bifacialGainPct:Number(u.searchParams.get('bifacialGainPct')),snapshotCount:snapshots.length,hasPrimarySnapshot:!!u.searchParams.get('snapshot')};})()`);
  check('R11 URL fallback preserves exact scene, BOM, geometry and advisory fields',fallback.origin===vccOrigin&&fallback.schemaVersion==='1'&&fallback.geometryValid==='true'
    &&fallback.sceneAngle===113&&fallback.sceneWidth===9.5&&fallback.polygon===4&&fallback.roofAreaM2===expected.roofAreaM2
    &&fallback.feetByType?.baseplate===expected.bom.feetByType.baseplate&&Math.abs(fallback.bifacialGainPct-expected.bifacialGainPct)<0.001,
    fallback);
  const positiveCutoff=await evalJs('Date.now()');
  await evalJs(`document.querySelector('iframe[title="Solar 3D Simulator Studio"]').contentWindow.postMessage({type:'VCC_REQUEST_3D_DATA',schemaVersion:1},${JSON.stringify(ve3dOrigin)});true`);
  const trustedReply=await until(()=>evalJs(`window.__roundtripLog.messages.find(m=>m.at>=${positiveCutoff}&&m.origin===${JSON.stringify(ve3dOrigin)}&&m.data?.type==='VCC_SOLAR_3D_DATA')?.data.panels`),'trusted parent request returns data');
  check('R12 provider accepts the real VCC parent request',trustedReply===expected.panels,{panels:trustedReply});
  check('R13 no uncaught JavaScript errors during real round-trip',harness.runtimeErrors.length===0,harness.runtimeErrors);
  await harness.shot('vcc-roundtrip-v126.png');
  await harness.artifact('vcc-roundtrip-v126-results.json',JSON.stringify(results,null,2));
  console.log(`VCC round-trip: ${results.filter(r=>r.pass).length}/${results.length} PASS`);
  if(results.some(r=>!r.pass)) process.exitCode=1;
} catch(error) {
  console.error('TEST ERROR:',error.stack||error);
  if(harness) {
    await harness.artifact('vcc-roundtrip-v126-error.txt',String(error.stack||error));
    await harness.artifact('vcc-roundtrip-v126-results.json',JSON.stringify(results,null,2));
    await harness.shot('vcc-roundtrip-v126-error.png').catch(()=>{});
  }
  process.exitCode=1;
} finally {
  await harness?.cleanup();
  if(attacker){attacker.closeAllConnections();await new Promise(resolve=>attacker.close(resolve));}
}
