// Browser DOM/action-contract tests for the standalone workspace, independent
// from the scene adapter. Uses a disposable localhost fixture and Chrome profile.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHarness, testOptions } from './cdp-test-harness.mjs';

const results=[];
async function check(name,task){try{const detail=await task();results.push({name,pass:true,detail});console.log('PASS '+name);}catch(error){results.push({name,pass:false,error:error.message});console.log('FAIL '+name+': '+error.message);}}
const fixtureDir=await fs.mkdtemp(path.join(os.tmpdir(),'solar3d-workspace-fixture-'));
const fixture={tool:'select',revision:7,selectedString:{id:'s1',cx:0,cy:0,rot:0,slopeKey:'bang'},
  selectedPanel:{placementId:'p1',stringId:'s1',slotIndex:0,u:0,v:0,rot:0},
  geometry:{houseW:15,houseL:5,wallH:3,roofType:'bang'},metrics:{panels:2,kwp:1.24},
  workspaceSettings:{snapEnabled:true,snapStep:.05,nudgeStep:.1},
  designModel:{version:2,footprint:null,zones:[],obstacles:[{id:'o1',name:'<img src=x onerror="window.__uiXSS=1">',type:'box',x:0,z:0,y:3,width:1,length:1,height:1,radius:.5,clearance:.3,blocksLight:true}],members:[],
    panelPlacements:[{id:'p1',stringId:'s1'},{id:'p2',stringId:'s1'}],circuits:[]},
  circuits:[],
  projects:{id:'proj1',name:'Nhà <script>window.__uiXSS=1</script>',revision:7,activeVariantId:'a',syncStatus:'Lưu trên máy',variants:[
    {id:'a',name:'A <img src=x>',facts:{panels:2,kwp:1.24,roofAreaM2:75}},
    {id:'b',name:'B & dự phòng',facts:{panels:1,kwp:.62}}]},
  projectList:[{id:'proj1',name:'Nhà <script>window.__uiXSS=1</script>'}],transferStatus:'Chưa kết nối VCC'};
const fixtureJS=`import {mountDesignWorkspace} from './design-workspace.js';
window.fixture=${JSON.stringify(fixture)};
window.actions=[];window.rejectNext=false;
window.handleAction=async action=>{
  window.actions.push(action);
  if(window.rejectNext){window.rejectNext=false;return {ok:false,message:'Bản vẽ còn lỗi: giữ nguyên bản nhập.'};}
  const s=window.fixture;
  if(action.type==='tool')s.tool=action.tool;
  if(action.type==='set-string')Object.assign(s.selectedString,action.patch);
  if(action.type==='set-panel')Object.assign(s.selectedPanel,action.patch);
  if(action.type==='set-geometry')Object.assign(s.geometry,action.patch);
  if(action.type==='footprint')s.designModel.footprint=action.points;
  if(action.type==='workspace-settings')Object.assign(s.workspaceSettings,action.patch);
  if(action.type==='set-obstacles')s.designModel.obstacles=action.obstacles;
  if(action.type==='set-members')s.designModel.members=action.members;
  if(action.type==='set-zones')s.designModel.zones=action.zones;
  if(action.type==='set-rack')s.designModel.rack=action.rack;
  if(action.type==='set-circuit'){s.circuits=[{id:action.id,...action.patch}];s.designModel.circuits=s.circuits;}
  if(action.type==='project-sync')return {ok:false,message:'Chưa kết nối VCC; bản lưu trên máy vẫn được giữ.'};
  return {ok:true};
};
window.mountFixture=readOnly=>{window.workspace=mountDesignWorkspace({host:document.getElementById('host'),canvasWrap:document.getElementById('canvas'),getSnapshot:()=>window.fixture,onAction:window.handleAction,readOnly});};
window.mountFixture(false);window.__workspaceReady=true;`;
const fixtureHTML=`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="design-workspace.css"><style>
html,body{height:100%;margin:0;overflow:hidden;font-family:Arial,sans-serif}*{box-sizing:border-box}.app{display:flex;height:100%;width:100%}.canvas-wrap{flex:1;min-width:0;position:relative;background:#eef4f9}.panel{width:326px;flex-shrink:0;padding:22px 20px;overflow-y:auto}.panel-backdrop{display:none}
@media(max-width:760px){.canvas-wrap{position:absolute;inset:0;height:100%;width:100%}.panel{position:fixed;inset:auto 0 0;width:100%;max-height:85%;z-index:30;background:white}.panel-backdrop{display:block;position:fixed;inset:0;z-index:25;background:#0005}}
</style></head><body><div class="app design-workspace-active panel-open"><div class="canvas-wrap" id="canvas"></div><div class="panel-backdrop"></div><aside class="panel" id="host"></aside></div><script type="module" src="fixture.js"></script></body></html>`;
await fs.writeFile(path.join(fixtureDir,'index.html'),fixtureHTML);
await fs.writeFile(path.join(fixtureDir,'fixture.js'),fixtureJS);
await fs.copyFile(new URL('../design-workspace.js',import.meta.url),path.join(fixtureDir,'design-workspace.js'));
await fs.copyFile(new URL('../design-workspace.css',import.meta.url),path.join(fixtureDir,'design-workspace.css'));
let harness;
try{
  harness=await createHarness({root:fixtureDir,output:testOptions().output,readyExpression:'window.__workspaceReady === true'});
  const evaluate=async(fn,...args)=>harness.evalJs('('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')');
  const click=id=>evaluate(id=>{document.getElementById(id).click();return new Promise(resolve=>setTimeout(resolve,0));},id);
  const fill=(id,value)=>evaluate((id,value)=>{const input=document.getElementById(id);input.focus();input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));},id,value);
  const lastAction=()=>evaluate(()=>JSON.parse(JSON.stringify(window.actions.at(-1))));
  await check('mount exposes five tabs and five explicit modes with selected state',async()=>{
    const state=await evaluate(()=>({tabs:document.querySelectorAll('[role=tab]').length,tools:document.querySelectorAll('.dw-tool').length,selected:document.getElementById('dw-tool-select').getAttribute('aria-pressed')}));
    assert.deepEqual(state,{tabs:5,tools:5,selected:'true'});
  });
  await check('mode shortcut is ignored inside a numeric editor',async()=>{
    await fill('dw-geometry-houseW',15.25);
    const count=await evaluate(()=>window.actions.length);
    await harness.send('Input.dispatchKeyEvent',{type:'keyDown',key:'d',code:'KeyD'});
    assert.equal(await evaluate(()=>window.actions.length),count);
    await evaluate(()=>document.activeElement.blur());
    await click('dw-tool-move');assert.equal((await lastAction()).tool,'move');
    await harness.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});
    assert.equal((await lastAction()).tool,'select');
  });
  await check('footprint preset is a draft until Apply, then emits real numeric vertices',async()=>{
    const count=await evaluate(()=>window.actions.filter(a=>a.type==='footprint').length);
    await click('dw-footprint-preset-l');
    assert.equal(await evaluate(()=>window.actions.filter(a=>a.type==='footprint').length),count);
    assert.ok(await evaluate(()=>document.querySelector('.dw-points-table').textContent.includes('270')));
    await click('dw-footprint-apply');
    const action=await lastAction();assert.equal(action.type,'footprint');assert.equal(action.points.length,6);
    assert.ok(action.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)));
  });
  await check('precision draft survives live refresh and emits the set-string contract',async()=>{
    await click('dw-tab-layout');await fill('dw-string-s1-cx',1.375);
    await evaluate(()=>{window.fixture.metrics.kwp=2;window.fixture.revision=8;window.workspace.render(window.fixture);});
    assert.equal(await evaluate(()=>document.getElementById('dw-string-s1-cx').value),'1.375');
    await fill('dw-string-s1-cy',-.225);await fill('dw-string-s1-rot',12.5);await click('dw-string-apply');
    assert.deepEqual(await lastAction(),{type:'set-string',id:'s1',patch:{cx:1.375,cy:-.225,rot:12.5}});
  });
  await check('an action rejection preserves editable values and shows its reason',async()=>{
    await fill('dw-string-s1-cx',2.125);await evaluate(()=>{window.rejectNext=true;});await click('dw-string-apply');
    const state=await evaluate(()=>({value:document.getElementById('dw-string-s1-cx').value,status:document.getElementById('dw-status').textContent,error:document.getElementById('dw-status').classList.contains('dw-error')}));
    assert.equal(state.value,'2.125');assert.ok(state.status.includes('giữ nguyên'));assert.equal(state.error,true);
  });
  await check('individual panel offsets and rotation use independent panel action',async()=>{
    await fill('dw-panel-p1-u',.125);await fill('dw-panel-p1-v',.25);await fill('dw-panel-p1-rot',5);await click('dw-panel-apply');
    const action=await lastAction();assert.equal(action.type,'set-panel');assert.equal(action.placementId,'p1');assert.equal(action.stringId,'s1');assert.deepEqual(action.patch,{u:.125,v:.25,rot:5});
  });
  await check('circuits emit mpptId and selected placement IDs',async()=>{
    await fill('dw-circuit-new-name','Mạch 1');await fill('dw-circuit-new-mpptId','MPPT-2');
    await evaluate(()=>{const s=document.getElementById('dw-circuit-new-panelIds');[...s.options].forEach(o=>{o.selected=true;});s.dispatchEvent(new Event('change',{bubbles:true}));});
    await click('dw-circuit-apply');const action=await lastAction();assert.equal(action.type,'set-circuit');assert.equal(action.patch.mpptId,'MPPT-2');assert.deepEqual(action.patch.panelIds,['p1','p2']);assert.equal('mppt' in action.patch,false);
  });
  await check('obstacle form preserves user text without HTML execution',async()=>{
    await click('dw-tab-obstacles');
    await evaluate(()=>{const s=document.getElementById('dw-obstacle-select');s.value='o1';s.dispatchEvent(new Event('change',{bubbles:true}));});
    assert.equal(await evaluate(()=>document.querySelectorAll('#designWorkspace img,#designWorkspace script').length),0);
    await fill('dw-obstacle-o1-height',2.2);await click('dw-obstacle-apply');
    const action=await lastAction();assert.equal(action.type,'set-obstacles');assert.equal(action.obstacles[0].height,2.2);assert.ok(action.obstacles[0].name.includes('<img'));assert.equal(await evaluate(()=>window.__uiXSS||0),0);
  });
  await check('invalid member section is blocked before scene mutation',async()=>{
    await click('dw-tab-members');await fill('dw-member-new-thickness_mm',25);
    const count=await evaluate(()=>window.actions.length);await click('dw-member-apply');
    assert.equal(await evaluate(()=>window.actions.length),count);
    assert.ok(await evaluate(()=>document.getElementById('dw-status').textContent.includes('Bề dày')));
    await fill('dw-member-new-thickness_mm',1.8);await click('dw-member-apply');
    const action=await lastAction();assert.equal(action.type,'set-members');assert.equal(action.members[0].material,'steel');assert.deepEqual(action.members[0].section,{width_mm:40,height_mm:80,thickness_mm:1.8});assert.equal('material' in action.members[0].section,false);
  });
  await check('rack defaults stay untouched until a custom section is explicitly enabled',async()=>{
    await click('dw-rack-apply');assert.deepEqual(await lastAction(),{type:'set-rack',rack:{}});
    await evaluate(()=>{const check=document.getElementById('dw-rack-columnSection_enabled');check.checked=true;check.dispatchEvent(new Event('change',{bubbles:true}));});
    await fill('dw-rack-columnSection_width_mm',80);await fill('dw-rack-columnSection_height_mm',80);await fill('dw-rack-columnSection_thickness_mm',2);await click('dw-rack-apply');
    assert.deepEqual((await lastAction()).rack,{columnSection:{width_mm:80,height_mm:80,thickness_mm:2}});
    await click('dw-rack-defaults');assert.deepEqual(await lastAction(),{type:'set-rack',rack:{}});
  });
  await check('canvas object selection opens its inspector without repeatedly hijacking tabs',async()=>{
    await evaluate(()=>{window.fixture.selection={type:'obstacle',id:'o1'};window.workspace.render(window.fixture);});
    assert.equal(await evaluate(()=>document.getElementById('dw-tab-obstacles').getAttribute('aria-selected')),'true');
    assert.equal(await evaluate(()=>document.getElementById('dw-obstacle-select').value),'o1');
    await click('dw-tab-projects');await evaluate(()=>window.workspace.render(window.fixture));
    assert.equal(await evaluate(()=>document.getElementById('dw-tab-projects').getAttribute('aria-selected')),'true');
  });
  await check('variant comparison and cloud connection do not fabricate sync or execute HTML',async()=>{
    await click('dw-tab-projects');
    assert.equal(await evaluate(()=>document.querySelectorAll('#designWorkspace img,#designWorkspace script').length),0);
    assert.ok(await evaluate(()=>document.getElementById('dw-project-comparison').textContent.includes('—')));
    await click('dw-project-cloud-connect');assert.equal((await lastAction()).type,'project-cloud-connect');
    await click('dw-project-sync');assert.ok(await evaluate(()=>document.getElementById('dw-status').textContent.includes('Chưa kết nối VCC')));
  });
  for(const width of [830,390])await check(`toolbar and editable split fit ${width}px without covering sheet`,async()=>{
    await harness.send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width===390});
    await evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const bounds=await evaluate(()=>{const t=document.querySelector('.dw-toolbar').getBoundingClientRect(),c=document.getElementById('canvas').getBoundingClientRect(),p=document.getElementById('host').getBoundingClientRect();return{width:innerWidth,toolbar:{x:t.x,right:t.right,bottom:t.bottom},canvasBottom:c.bottom,panelTop:p.top,tools:[...document.querySelectorAll('.dw-tool')].map(b=>({w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height})),backdrop:getComputedStyle(document.querySelector('.panel-backdrop')).pointerEvents};});
    assert.ok(bounds.toolbar.x>=0&&bounds.toolbar.right<=width+.5);assert.ok(bounds.tools.every(b=>b.w>=44&&b.h>=44));
    if(width===390){assert.ok(bounds.toolbar.bottom<=bounds.panelTop+.5);assert.ok(bounds.canvasBottom<=bounds.panelTop+.5);assert.equal(bounds.backdrop,'none');}
    await harness.shot(`workspace-${width}.png`);return bounds;
  });
  await check('dispose removes listeners; read-only workspace prevents mutation shortcuts',async()=>{
    await evaluate(()=>{window.workspace.dispose();document.activeElement?.blur();});
    const count=await evaluate(()=>window.actions.length);
    await harness.send('Input.dispatchKeyEvent',{type:'keyDown',key:'d',code:'KeyD'});
    assert.equal(await evaluate(()=>window.actions.length),count);
    await evaluate(()=>window.mountFixture(true));
    assert.equal(await evaluate(()=>document.querySelector('.dw-tool[aria-label="Thêm (D)"]').disabled),true);
    await harness.send('Input.dispatchKeyEvent',{type:'keyDown',key:'g',code:'KeyG'});
    assert.equal(await evaluate(()=>window.actions.length),count);
  });
  await check('workspace fixture has no uncaught runtime errors',()=>assert.equal(harness.runtimeErrors.length,0));
  await harness.artifact('design-workspace-ui-results.json',JSON.stringify(results,null,2));
}finally{
  await harness?.cleanup();
  if(path.dirname(path.resolve(fixtureDir))===path.resolve(os.tmpdir())&&path.basename(fixtureDir).startsWith('solar3d-workspace-fixture-'))await fs.rm(fixtureDir,{recursive:true,force:true,maxRetries:3,retryDelay:100});
}
const failed=results.filter(r=>!r.pass);console.log(`${results.length-failed.length}/${results.length} workspace DOM checks passed`);if(failed.length)process.exitCode=1;
