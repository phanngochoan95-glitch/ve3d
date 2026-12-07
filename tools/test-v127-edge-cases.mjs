// V1.27 edge regressions. Real isolated Chrome, actual keyboard events and rendered tum corners.
// node tools/test-v127-edge-cases.mjs [--root=BASELINE] [--output=DIR]
import { createHarness } from './cdp-test-harness.mjs';
import { scenarioExpression } from './geometry-test-probe.mjs';

let harness;
const results = [];
const check = (name, pass, detail) => {
  results.push({ name, pass: !!pass, detail });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(detail));
};
const run = async (name, task) => { try { await task(); } catch (error) { check(name, false, { error: error.message }); } };
const tumProbe = `(()=>{const S=window.__solar,T=S.THREE,flat=S.getSlopes().find(s=>s.key==='bang-giua'||s.key==='bang');
  S.scene.updateMatrixWorld(true);let group=null;S.houseGroup.traverse(o=>{if(o.type==='Group'&&o.userData.isTumThang)group=o;});
  let badCorners=0; if(group&&flat)group.traverse(mesh=>{if(!mesh.isMesh)return;mesh.geometry.computeBoundingBox();const box=mesh.geometry.boundingBox;
    for(const x of[box.min.x,box.max.x])for(const y of[box.min.y,box.max.y])for(const z of[box.min.z,box.max.z]){
      const p=S.houseGroup.worldToLocal(mesh.localToWorld(new T.Vector3(x,y,z))).sub(flat.origin);
      if(Math.abs(p.dot(flat.u))>flat.uLen/2-.2+1e-6||Math.abs(p.dot(flat.v))>flat.vLen/2-.2+1e-6)badCorners++;
    }});
  const pos=S.getTumPos(S.state.houseW,S.state.houseL,S.state.tumW,S.state.tumL);
  return{mesh:!!group,badCorners,pos,requested:[S.state.tumW,S.state.tumL],show:S.state.showTumThang,
    warning:S.getObstacleGeometryWarnings?.()||[],summary:document.getElementById('summary').textContent,
    control:document.getElementById('tumGeometryWarning')?.textContent||'',flat:flat?{x:flat.origin.x,z:flat.origin.z,w:flat.uLen,l:flat.vLen}:null};})()`;

try {
  harness = await createHarness({ initScript: `try { if(new URLSearchParams(location.search).has('case'))localStorage.setItem('solar3d.tour_done_v1','1');else localStorage.removeItem('solar3d.tour_done_v1'); } catch {}
    document.addEventListener('DOMContentLoaded',()=>document.getElementById('autoBtn')?.focus(),{once:true});` });
  const { evalJs, send } = harness;
  const settle = () => evalJs('new Promise(resolve=>setTimeout(resolve,500))');
  const frames = () => evalJs('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  const until = async (test, label, timeout=12000) => {const end=Date.now()+timeout;while(Date.now()<end){try{if(await test())return;}catch{}await new Promise(resolve=>setTimeout(resolve,80));}throw new Error('Timed out: '+label);};
  const key = async (name, code, virtual, modifiers=0) => {
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:name,code,windowsVirtualKeyCode:virtual,nativeVirtualKeyCode:virtual,modifiers,...(name==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:name,code,windowsVirtualKeyCode:virtual,nativeVirtualKeyCode:virtual,modifiers});
    await frames();
  };
  const readState = () => evalJs(`JSON.stringify({scene:window.__solar.collectState(),history:window.__solar.getHistory()})`);

  await run('T1 tour native keyboard is isolated from scene shortcuts', async () => {
    await until(()=>evalJs(`getComputedStyle(document.getElementById('tourOverlay')).display!=='none'`),'automatic tour');
    for(const [name,code,vk,mods,redo] of [['Delete','Delete',46,0,false],['Backspace','Backspace',8,0,false],['z','KeyZ',90,2,false],['y','KeyY',89,2,true],['Z','KeyZ',90,10,true]]){
      await evalJs(scenarioExpression({roofType:'bang',houseW:10,houseL:11,mount:'apmai',strings:[{slopeKey:'bang',count:1,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]},false));
      await settle();
      await evalJs(`(()=>{const e=document.getElementById('houseW');e.value='11';e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
      await settle();
      if(redo)await evalJs('window.__solar.undo();true');
      await evalJs(`document.getElementById('tourNext').focus();true`);
      const before=await readState();await key(name,code,vk,mods);const after=await readState();
      check('T1 native '+(mods===10?'Ctrl+Shift+':mods===2?'Ctrl+':'')+name+' leaves scene/history unchanged',before===after,{unchanged:before===after});
    }
    await evalJs(`document.getElementById('autoBtn').focus();true`);const before=await readState();
    await key('Delete','Delete',46);
    check('T2 visible tour blocks background-focus Delete',before===await readState(),{focus:await evalJs('document.activeElement.id')});
    await evalJs(`document.getElementById('tourNext').focus();true`);await key('Tab','Tab',9);
    check('T3 Tab wraps last to first tour control',await evalJs(`document.activeElement.id==='tourSkip'`),{focus:await evalJs('document.activeElement.id')});
    await key('Tab','Tab',9,8);
    check('T4 Shift+Tab wraps first to last tour control',await evalJs(`document.activeElement.id==='tourNext'`),{focus:await evalJs('document.activeElement.id')});
    await key('Enter','Enter',13);await evalJs('new Promise(resolve=>setTimeout(resolve,400))');
    check('T5 native Enter advances tour button',await evalJs(`document.getElementById('tourStep').textContent==='BƯỚC 2/3'`),{step:await evalJs(`document.getElementById('tourStep').textContent`)});
    await harness.shot('v127-tour-keyboard.png');
    await key('Escape','Escape',27);
    check('T6 Escape closes tour and returns original focus',await evalJs(`getComputedStyle(document.getElementById('tourOverlay')).display==='none'&&document.activeElement.id==='autoBtn'`),{focus:await evalJs('document.activeElement.id')});
    await evalJs(scenarioExpression({roofType:'bang',strings:[{slopeKey:'bang',count:1,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]},false));
    await evalJs(`document.getElementById('autoBtn').focus();true`);await key('Delete','Delete',46);
    check('T7 closed tour restores Delete shortcut',await evalJs('window.__solar.state.strings.length===0'),{strings:await evalJs('window.__solar.state.strings.length')});
  });

  await run('G1 oversized tum is invalid without silently changing requested dimensions', async()=>{
    await evalJs(scenarioExpression({roofType:'hai_doc_bang',houseW:9,houseL:11,midFlatPct:10,ridgePct:50,
      showTumThang:true,tumW:2.8,tumL:3.5,tumX:null,tumZ:null,strings:[]},false));
    const m=await evalJs(tumProbe);
    check('G1 impossible tum keeps dimensions/flag and has no impossible mesh',!m.mesh&&m.pos.fits===false&&m.show&&m.requested[0]===2.8&&m.requested[1]===3.5,m);
    check('G2 impossible tum has persistent summary and control warnings',m.warning.length>0&&/tum/i.test(m.summary)&&/tum/i.test(m.control),{warning:m.warning,summary:m.summary,control:m.control});
    const p=await evalJs(`(()=>{const S=window.__solar,p=S.prepareBaoGiaPayload();return {valid:p.geometryValid,snapshots:p.snapshots?.length,snapshotNull:p.snapshot===null,strings:S.state.strings.length,warnings:p.geometryWarnings};})()`);
    check('G3 zero-string invalid tum cannot be a valid quote or false-clean snapshots',p.strings===0&&p.valid===false&&p.snapshots===0&&p.snapshotNull,p);
    const exports=await evalJs(`(async()=>{const S=window.__solar,calls={blob:0,download:0,print:0,open:0};
      const old={url:URL.createObjectURL,click:HTMLAnchorElement.prototype.click,print:window.print,open:window.open};
      URL.createObjectURL=()=>{calls.blob++;return 'blob:blocked-export';};HTMLAnchorElement.prototype.click=function(){calls.download++;};window.print=()=>{calls.print++;};window.open=()=>{calls.open++;return null;};
      try{S.exportCSV();S.exportPDF();document.getElementById('saveBtn').click();document.getElementById('planBtn').click();document.getElementById('linkBaoGiaBtn').click();await new Promise(resolve=>setTimeout(resolve,1000));return calls;}
      finally{URL.createObjectURL=old.url;HTMLAnchorElement.prototype.click=old.click;window.print=old.print;window.open=old.open;}})()`);
    check('G4 invalid tum blocks CSV/PDF/PNG/plan/VCC UI side effects',Object.values(exports).every(n=>n===0),exports);
    await harness.shot('v127-invalid-tum.png');
  });
  for(const config of [
    {label:'default centered strip',houseW:9,ridgePct:50,tumX:null,tumZ:null},
    {label:'saved coordinate outside off-center strip',houseW:9,ridgePct:70,tumX:100,tumZ:-100},
    {label:'exact roof-overhang plus clearance limit',houseW:8.75,ridgePct:50,tumX:null,tumZ:null},
  ]) await run('G5 '+config.label,async()=>{
    const {label,...fields}=config;
    await evalJs(scenarioExpression({roofType:'hai_doc_bang',houseL:11,midFlatPct:40,showTumThang:true,tumW:2.8,tumL:3.5,strings:[],...fields},false));
    const m=await evalJs(tumProbe);
    check('G5 '+label+' clamps all actual tum corners inside flat strip',m.mesh&&m.pos.fits===true&&m.badCorners===0&&m.warning.length===0,m);
  });
  await run('G6 invalid tum recovers when geometry is repaired or tum disabled',async()=>{
    await evalJs(scenarioExpression({roofType:'hai_doc_bang',midFlatPct:10,showTumThang:true,tumW:2.8,tumL:3.5,strings:[]},false));
    await evalJs(`(()=>{const e=document.getElementById('midFlatRange');e.value='40';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);await frames();
    const repaired=await evalJs(tumProbe);
    check('G6 widening strip restores requested tum and validity',repaired.mesh&&repaired.pos.fits===true&&repaired.badCorners===0&&repaired.warning.length===0&&repaired.requested[0]===2.8,repaired);
    await evalJs(scenarioExpression({roofType:'hai_doc_bang',midFlatPct:10,showTumThang:true,tumW:2.8,tumL:3.5,strings:[]},false));
    await evalJs(`(()=>{const e=document.getElementById('tumThangCheck');e.checked=false;e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);await frames();
    const disabled=await evalJs(`(()=>{const S=window.__solar,p=S.prepareBaoGiaPayload();return{show:S.state.showTumThang,valid:p.geometryValid,snapshotIds:p.snapshots.map(s=>s.id),mount:S.state.mount,dims:[S.state.tumW,S.state.tumL],warnings:S.getObstacleGeometryWarnings?.()||[]};})()`);
    const expectedIds=['snap_iso','snap_top','snap_front','snap_plan',...(disabled.mount==='khungsat'?['snap_detail']:[])];
    check('G7 disabling tum restores normal payload without losing dimensions',!disabled.show&&disabled.valid&&expectedIds.every(id=>disabled.snapshotIds.includes(id))&&disabled.dims[0]===2.8&&disabled.warnings.length===0,disabled);
  });

  for(const [a,b,expectedA,expectedB] of [[900,100,100,900],[150,850,150,850],[300,300,300,300],[1700,-20,0,1500]])await run('M1 MPPT '+a+'/'+b,async()=>{
    const m=await evalJs(`(()=>{const S=window.__solar;S.applyState({...S.collectState(),showTumThang:false,mpptMin:${a},mpptMax:${b},strings:[]});const data=S.collectState();S.applyState(JSON.parse(JSON.stringify(data)));return{min:S.state.mpptMin,max:S.state.mpptMax,uiMin:+document.getElementById('mpptMinInput').value,uiMax:+document.getElementById('mpptMaxInput').value};})()`);
    check('M1 import '+a+'/'+b+' normalizes state/UI and serialized roundtrip',m.min===expectedA&&m.max===expectedB&&m.uiMin===expectedA&&m.uiMax===expectedB,m);
  });
  await run('M2 MPPT defaults and edited-field policy survive undo/redo',async()=>{
    await evalJs(`window.__solar.applyState({roofType:'bang',strings:[]});true`);
    const defaults=await evalJs(`({min:window.__solar.state.mpptMin,max:window.__solar.state.mpptMax})`);
    check('M2 absent MPPT fields use normal defaults',defaults.min===150&&defaults.max===850,defaults);
    await settle();
    await evalJs(`(()=>{const e=document.getElementById('mpptMinInput');e.value='900';e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);await settle();
    const raised=await evalJs('({min:window.__solar.state.mpptMin,max:window.__solar.state.mpptMax})');
    await evalJs(`(()=>{const e=document.getElementById('mpptMaxInput');e.value='100';e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);await settle();
    const lowered=await evalJs('({min:window.__solar.state.mpptMin,max:window.__solar.state.mpptMax})');
    await evalJs('window.__solar.undo();true');const undo=await evalJs('({min:window.__solar.state.mpptMin,max:window.__solar.state.mpptMax})');
    await evalJs('window.__solar.redo();true');const redo=await evalJs('({min:window.__solar.state.mpptMin,max:window.__solar.state.mpptMax})');
    check('M3 edited endpoint wins and undo/redo retain a valid ordered range',raised.min===900&&raised.max===900&&lowered.min===100&&lowered.max===100&&undo.min===900&&undo.max===900&&redo.min===100&&redo.max===100,{raised,lowered,undo,redo});
  });

  const navigate=async url=>{const prior=await evalJs('performance.timeOrigin');await send('Page.navigate',{url});await until(()=>evalJs(`performance.timeOrigin!==${prior}&&document.readyState==='complete'&&!!window.__solar`),'VCC boot');};
  for(const [label,query,expected] of [['override','&kwp=10',10],['invalid target','&kwp=invalid',5],['missing target','',5]])await run('V1 VCC '+label,async()=>{
    const scene={v:1,roofType:'bang',houseW:9,houseL:11,mount:'apmai',houseAngle:37,targetKwp:5,showTumThang:false,
      strings:[{slopeKey:'bang',count:1,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]};
    const url=new URL(harness.url);url.search='?case=vcc-'+encodeURIComponent(label)+'&from=vcc'+query;url.hash='d='+encodeURIComponent(JSON.stringify(scene));await navigate(url.toString());
    const m=await evalJs(`(()=>{const S=window.__solar;return{target:S.state.targetKwp,input:+document.getElementById('targetKwpInput').value,angle:S.state.houseAngle,w:S.state.houseW,l:S.state.houseL,strings:S.state.strings.length,panels:S.placedPanels(S.state.strings[0])};})()`);
    check('V1 '+label+' synchronizes target input and preserves exact scene',m.target===expected&&m.input===expected&&m.angle===37&&m.w===9&&m.l===11&&m.strings===1&&m.panels===1,m);
  });
  check('E1 no uncaught browser errors',harness.runtimeErrors.length===0,harness.runtimeErrors);
} catch(error) {console.error('TEST ERROR:',error.stack||error);check('Runner completed',false,{error:error.message});}
finally {
  if(harness){await harness.artifact('v127-edge-results.json',JSON.stringify(results,null,2));await harness.cleanup();}
  console.log(`V127 edges: ${results.filter(r=>r.pass).length}/${results.length} PASS`);
  if(results.some(r=>!r.pass))process.exitCode=1;
}
