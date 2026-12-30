// Real application boot/events in a synthetic DOM, with no GPU or CSS layout.
// This supplements pure tests; it is not browser/visual acceptance evidence.
import assert from 'node:assert/strict';
import {bootEnergyDOM} from './energy-dom-harness.mjs';

const h=await bootEnergyDOM();
const {api,document,window,waitFor}=h;
const get=id=>{const el=document.getElementById(id);assert.ok(el,id);return el;};
const change=(id,value)=>{const el=get(id);el.value=value;el.dispatchEvent(new window.Event('change',{bubbles:true}));};
const loaded=async()=>{await waitFor(()=>document.querySelector('.energy-experience').getAttribute('aria-busy')==='false','equipment settled');assert.doesNotMatch(get('energyModelStatus').textContent,/Chưa tải/);};
let count=0;
async function check(name,run){await run();count++;console.log('PASS '+name);}
try {
  const {sigenAssembly}=await import('../design-equipment-library.js');
  await check('designer and presentation boot together from the actual inline module',()=>{
    assert.equal(api.energy.active,false);assert.equal(typeof api.applyPanelSpec,'function');
    assert.equal(api.buildReportFacts().panels,9);
    assert.ok(document.querySelector('#designWorkspaceHost'));
    for(const name of ['design-workspace.css','energy-experience.css'])assert.ok(h.html.includes(name));
  });
  let i=0;
  await api.design.action({type:'set-delivery',delivery:{equipment:sigenAssembly({includeBattery:true,idFactory:()=>`sigen-${++i}`})}});
  await check('opening, controls and closing preserve design, delivery and revision',async()=>{
    const before=JSON.stringify(api.collectState()),drawing=JSON.stringify(api.design.drawingDocument());
    const parent=get('canvasWrap').parentElement;
    api.energy.open();await loaded();
    assert.equal(get('root').inert,true);assert.equal(get('canvasWrap').parentElement.id,'energyStage');
    get('energyHouseToggle').click();get('energyHouseToggle').click();
    get('energyRotate').click();get('energyZoomIn').click();get('energyPause').click();get('energyPause').click();
    get('energyClose').click();
    assert.equal(get('canvasWrap').parentElement,parent);assert.equal(get('root').inert,false);
    assert.equal(JSON.stringify(api.collectState()),before);
    assert.equal(JSON.stringify(api.design.drawingDocument()),drawing);
  });
  await check('drawing keyboard and pointer tools are blocked only during presentation',async()=>{
    await api.design.action({type:'tool',tool:'add'});
    api.energy.open();await loaded();
    const before=JSON.stringify(api.collectState());
    for(const key of ['e','g','Delete'])document.body.dispatchEvent(new window.KeyboardEvent('keydown',{key,bubbles:true}));
    document.body.dispatchEvent(new window.KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true}));
    for(const type of ['pointermove','pointerdown','pointerup'])api.renderer.domElement.dispatchEvent(new window.PointerEvent(type,{clientX:500,clientY:300,pointerId:1,button:0,bubbles:true}));
    api.renderer.loop();
    assert.equal(api.design.tool,'add');assert.equal(JSON.stringify(api.collectState()),before);
    api.energy.close();
    document.body.dispatchEvent(new window.KeyboardEvent('keydown',{key:'e',bubbles:true}));
    assert.equal(api.design.tool,'erase');
    await api.design.action({type:'tool',tool:'select'});
  });
  await check('Sigen defaults to EC plus base with no hidden battery power',async()=>{
    const before=JSON.stringify(api.state.designModel.meta.delivery);
    api.energy.open();await loaded();
    change('energyEquipmentInput','sigen-neo-ec');await loaded();
    assert.equal(get('energyBatteryModelInput').value,'none');
    const root=api.scene.getObjectByName('energy-sigen-assembly');assert.ok(root);
    assert.deepEqual(root.children.map(o=>o.name),['sigen-neo-ec','sigen-neo-base']);
    document.querySelector('[data-energy-preset="night"]').click();
    assert.equal(api.energy.snapshot().flow.batteryFlowKw,0);
    assert.equal(api.energy.snapshot().flow.config.batteryEnabled,false);
    assert.equal(get('energyBatteryEnabled').disabled,true);
    assert.equal(JSON.stringify(api.state.designModel.meta.delivery),before);
  });
  await check('optional Sigen BAT adds one component and removing it disables charge and discharge',async()=>{
    change('energyBatteryModelInput','sigen-neo-bat');await loaded();
    assert.deepEqual(api.scene.getObjectByName('energy-sigen-assembly').children.map(o=>o.name),['sigen-neo-ec','sigen-neo-bat','sigen-neo-base']);
    assert.equal(get('energyBatteryEnabled').disabled,false);
    document.querySelector('[data-energy-preset="sunny"]').click();
    assert.ok(api.energy.snapshot().flow.batteryFlowKw>0);
    change('energyBatteryModelInput','none');await loaded();
    assert.equal(api.energy.snapshot().flow.batteryFlowKw,0);
    assert.equal(api.scene.getObjectByName('energy-sigen-assembly').children.length,2);
    assert.match(get('energyBatteryModelHint').textContent,/không có pin/);
    api.energy.close();
  });
  await check('panel changes from either UI use one specification, history and source',async()=>{
    await api.design.action({type:'library-panel',id:'longi-620'});
    const delivery=JSON.stringify(api.state.designModel.meta.delivery),old=api.getPanelSpec();
    api.energy.open();await loaded();
    change('energyPanelModelInput','longi-650');get('energyApplyPanel').click();
    await waitFor(()=>api.energy.active&&api.getPanelSpec().watt_wp===650,'panel applied and presentation reopened');await loaded();
    assert.equal(api.getPanelSpec().voc_v,49.72);
    assert.equal(api.energy.snapshot().source.spec.model,api.getPanelSpec().model);
    assert.equal(JSON.stringify(api.state.designModel.meta.delivery),delivery);
    api.energy.close();api.undo();assert.deepEqual(api.getPanelSpec(),old);
    api.redo();assert.equal(api.getPanelSpec().watt_wp,650);
    const saved=JSON.parse(window.localStorage.getItem('solar3d.autosave.v1'));
    assert.equal(saved.panelSpec.watt_wp,650);
  });
  await check('custom geometry and A3 drawing contents survive a presentation round trip',async()=>{
    await api.design.action({type:'footprint',points:[{x:-4,z:-4},{x:4,z:-4},{x:4,z:0},{x:0,z:0},{x:0,z:4},{x:-4,z:4}]});
    const before=JSON.stringify(api.collectState()),drawing=api.design.buildDrawingSheets();
    api.energy.open();await loaded();api.energy.close();
    assert.equal(JSON.stringify(api.collectState()),before);assert.deepEqual(api.design.buildDrawingSheets(),drawing);
    assert.equal(api.state.designModel.meta.delivery.equipment.length,3);
  });
  await check('the synthetic DOM reports no uncaught application event errors',()=>assert.deepEqual(h.errors,[]));
  console.log(`${count}/${count} merged synthetic-DOM checks passed (no GPU/pixel/CSS-layout test)`);
} finally {await h.close();}
