// Real application boot/events in a synthetic DOM, with no GPU or CSS layout.
// This supplements pure tests; it is not browser/visual acceptance evidence.
import assert from 'node:assert/strict';
import {bootEnergyDOM} from './energy-dom-harness.mjs';

const h=await bootEnergyDOM();
const {api,document,window,waitFor}=h;
const get=id=>{const el=document.getElementById(id);assert.ok(el,id);return el;};
const change=(id,value)=>{const el=get(id);el.value=value;el.dispatchEvent(new window.Event('change',{bubbles:true}));};
const slide=(id,value)=>{const el=get(id);el.value=String(value);el.dispatchEvent(new window.Event('input',{bubbles:true}));};
const weatherButton=id=>document.querySelector(`[data-energy-weather="${id}"]`);
const applianceButton=id=>document.querySelector(`button[data-focus="${id}"]`);
const snapshot=()=>api.energy.snapshot();
const pose=()=>({position:api.camera.position.clone(),target:api.controls.target.clone(),fov:api.camera.fov});
function expectPose(previous){
  assert.ok(api.camera.position.distanceTo(previous.position)<1e-7,'camera moved');
  assert.ok(api.controls.target.distanceTo(previous.target)<1e-7,'camera target changed');
  assert.equal(api.camera.fov,previous.fov);
}
const loaded=async()=>{await waitFor(()=>document.querySelector('.energy-experience').getAttribute('aria-busy')==='false','equipment settled');assert.doesNotMatch(get('energyModelStatus').textContent,/Chưa tải/);};
let count=0;
async function check(name,run){await run();count++;console.log('PASS '+name);}
try {
  const {sigenAssembly}=await import('../design-equipment-library.js');
  await check('designer and presentation boot together from the actual inline module',()=>{
    assert.equal(api.energy.active,false);assert.equal(typeof api.applyPanelSpec,'function');
    assert.equal(api.buildReportFacts().panels,9);
    assert.ok(document.querySelector('#designWorkspaceHost'));
    for(const name of ['design-workspace.css','design-studio.css','energy-experience.css'])assert.ok(h.html.includes(name));
  });
  const object=name=>api.scene.getObjectByName(name);
  await check('studio controls and scenery are unique, optional and separate from the measured model',async()=>{
    await waitFor(()=>object('design-site'),'illustrative exterior');
    const before=JSON.stringify(api.collectState()),drawing=api.design.buildDrawingSheets();
    const overlay=object('design-landscape'),site=object('design-site');
    assert.ok(overlay.visible&&overlay.userData.isDesignOverlay);
    assert.equal(api.houseGroup.getObjectByName('design-site'),undefined);
    assert.equal(object('design-plot').children.length,1);
    site.traverse(o=>assert.equal(o.castShadow,false));
    for(const id of ['deliveryOpenBtn','equipmentLibraryOpenBtn','energyLaunch']){
      assert.equal(get(id).parentElement.id,'studioActions');
      assert.equal(document.querySelectorAll('#'+id).length,1);
    }
    get('studio-trees').click();assert.equal(overlay.visible,false);
    get('studio-dimensions').click();api.renderer.loop();
    assert.ok(api.houseGroup.children.filter(o=>o.userData.isDimLine).every(o=>!o.visible));
    get('studio-light').click();assert.equal(api.sunPathGroup().visible,true);
    api.buildHouse();api.buildHouse();api.renderer.loop();
    assert.equal(object('design-site'),site,'unchanged dimensions reuse the same scene');
    assert.equal(overlay.visible,false);
    assert.ok(api.roofDimGroups().every(o=>!o.visible));
    get('studio-trees').click();get('studio-light').click();get('studio-dimensions').click();
    assert.ok(overlay.visible&&!api.sunPathGroup().visible);
    assert.equal(JSON.stringify(api.collectState()),before);
    assert.deepEqual(api.design.buildDrawingSheets(),drawing);
  });
  await check('the site follows the house angle slider and compass presets without a second rotation',()=>{
    const start=api.state.houseAngle;
    for(const a of [56,90,135,238,start]){
      if(a===90||a===135)document.querySelector('#dirPresetsRow [data-angle="'+a+'"]').click();
      else slide('angleRange',a);
      api.renderer.loop();
      assert.equal(api.state.houseAngle,a);
      assert.ok(object('design-elevation').matrixWorld.equals(api.houseGroup.matrixWorld),'angle '+a);
      assert.equal(api.buildReportFacts().panels,9);
    }
  });
  await check('plan and perspective captures exclude scenery and restore its visibility and camera',()=>{
    const overlay=object('design-landscape'),before=pose();
    const nativeRender=api.renderer.render,canvas=window.HTMLCanvasElement.prototype,previousUrl=canvas.toDataURL;
    const calls=[];
    api.renderer.render=(scene,camera)=>{
      calls.push([camera.isOrthographicCamera?'plan':'perspective',overlay.visible]);
      nativeRender.call(api.renderer,scene,camera);
    };
    canvas.toDataURL=()=>'data:image/jpeg;base64,AA==';
    try{
      api.renderPlanCanvas();
      assert.deepEqual(calls[0],['plan',false]);assert.equal(overlay.visible,true);
      calls.length=0;api.captureSnapshotForView('current');
      assert.deepEqual(calls[0],['perspective',false]);assert.equal(overlay.visible,true);
      assert.equal(calls.at(-1)[1],true);
      expectPose(before);
    }finally{api.renderer.render=nativeRender;canvas.toDataURL=previousUrl;}
  });
  let i=0;
  await api.design.action({type:'set-delivery',delivery:{equipment:sigenAssembly({includeBattery:true,idFactory:()=>`sigen-${++i}`})}});
  await check('opening, controls and closing preserve design, delivery and revision',async()=>{
    const before=JSON.stringify(api.collectState()),drawing=JSON.stringify(api.design.drawingDocument());
    const parent=get('canvasWrap').parentElement;
    api.energy.open();await loaded();
    assert.equal(object('design-landscape').visible,false);
    assert.ok(object('energy-cutaway-roof-end'));
    assert.equal(get('root').inert,true);assert.equal(get('canvasWrap').parentElement.id,'energyStage');
    get('energyHouseToggle').click();get('energyHouseToggle').click();
    get('energyRotate').click();get('energyZoomIn').click();get('energyPause').click();get('energyPause').click();
    get('energyClose').click();
    assert.equal(object('design-landscape').visible,true);
    assert.equal(object('energy-site'),undefined);
    assert.equal(get('canvasWrap').parentElement,parent);assert.equal(get('root').inert,false);
    assert.equal(JSON.stringify(api.collectState()),before);
    assert.equal(JSON.stringify(api.design.drawingDocument()),drawing);
  });
  await check('five weather buttons update one sky, with no solar generation in either night mode',async()=>{
    api.energy.open();await loaded();
    const shower=api.scene.getObjectByName('weather-rain-shower');
    const sky=api.scene.getObjectByName('energy-sky').material.uniforms;
    assert.equal(document.querySelectorAll('[data-energy-weather]').length,5);
    for(const id of ['sun','cloud','rain','nightRain','night','sun']){
      weatherButton(id).click();
      const {flow}=snapshot(),night=id==='nightRain'||id==='night',rain=id==='nightRain'||id==='rain';
      assert.equal(document.querySelectorAll('[data-energy-weather][aria-pressed="true"]').length,1);
      assert.equal(weatherButton(id).getAttribute('aria-pressed'),'true');
      assert.equal(flow.config.weather,night?'night':id);
      assert.equal(flow.config.nightRain,id==='nightRain');
      assert.equal(flow.availablePvKw===0,night);
      assert.equal(sky.night.value,Number(night));assert.equal(sky.rain.value,Number(rain));
      assert.equal(shower.visible,rain);
    }
    api.energy.close();
  });
  await check('grid switching preserves the rainy night close-up, load and SOC through EPS, reserve and restoration',async()=>{
    api.energy.open();await loaded();
    weatherButton('nightRain').click();
    slide('energyLoadInput',2.3);slide('energySocInput',65);
    applianceButton('tv').click();get('energyRotate').click();
    const closeUp=pose();
    const assertSupply=(mode,soc,on)=>{
      api.renderer.loop();
      const {flow,house,focusDevice}=snapshot();
      assert.equal(document.querySelector('.energy-experience').dataset.supply,mode);
      assert.equal(flow.config.gridAvailable,mode==='online');
      assert.equal(flow.config.weather,'night');assert.equal(flow.config.nightRain,true);
      assert.equal(flow.config.loadKw,2.3);assert.equal(flow.config.batterySoc,soc);
      assert.equal(flow.config.topology,'hybrid');assert.equal(flow.pvKw,0);
      assert.equal(flow.servedLoadKw,on?2.3:0);
      assert.equal(house.poweredCount,on?5:0);
      assert.equal(document.querySelectorAll('[data-house-device][data-powered="true"]').length,house.poweredCount);
      assert.equal(api.scene.getObjectByName('energy-sky').material.uniforms.grid.value,Number(mode==='online'));
      assert.equal(api.scene.getObjectByName('weather-rain-shower').visible,true);
      assert.equal(api.scene.getObjectByName('tv-active-display').visible,on);
      assert.equal(focusDevice,'tv');expectPose(closeUp);
    };
    get('energyGridToggle').click();assertSupply('backup',65,true);
    assert.equal(snapshot().flow.batteryDischargeKw,2.3);
    get('energyBatteryEnabled').click();assertSupply('blackout',65,false);
    get('energyBatteryEnabled').click();assertSupply('backup',65,true);
    slide('energySocInput',20);assertSupply('blackout',20,false);
    get('energyGridToggle').click();assertSupply('online',20,true);
    assert.equal(snapshot().flow.gridImportKw,2.3);
    document.querySelector('[data-energy-preset="sunny"]').click();
    assert.equal(snapshot().flow.config.nightRain,false);
    get('energyOverview').click();api.energy.close();
  });
  await check('labels follow overview and closed roof, hide for the interior, and return with the overview',async()=>{
    api.energy.open();await loaded();
    const labels=get('energyLabels'),hotspots=get('energyHotspots');
    assert.ok(hotspots.hidden);
    labels.click();api.renderer.loop();
    assert.equal(labels.getAttribute('aria-pressed'),'true');assert.ok(!hotspots.hidden);
    get('energyHouseToggle').click();
    assert.equal(snapshot().house.opened,false);assert.ok(api.houseGroup.visible);
    assert.ok(!hotspots.hidden);
    get('energyInside').click();
    assert.ok(snapshot().house.interiorView&&snapshot().house.opened);
    assert.ok(!api.houseGroup.visible&&labels.disabled&&hotspots.hidden);
    get('energyOverview').click();
    assert.ok(snapshot().house.opened&&!snapshot().house.interiorView);
    assert.ok(!labels.disabled&&!hotspots.hidden);
    labels.click();assert.ok(hotspots.hidden);
    api.energy.close();
  });
  await check('five appliance buttons frame their own model and return the unchanged camera and drawing to the designer',async()=>{
    const original=pose(),before=JSON.stringify(api.collectState());
    const limits=[api.controls.minDistance,api.controls.maxDistance,api.camera.near,api.camera.far];
    api.energy.open();await loaded();
    get('energyInside').click();
    const room=pose();
    for(const id of ['lamp','fridge','fan','tv','washer']){
      const button=applianceButton(id);button.click();api.renderer.loop();
      assert.equal(snapshot().focusDevice,id);
      assert.equal(document.querySelectorAll('button[data-focus][aria-pressed="true"]').length,1);
      assert.equal(button.getAttribute('aria-pressed'),'true');
      assert.ok(snapshot().house.interiorView&&!get('energyUnfocus').hidden);
      const device=api.scene.getObjectByName('house-device-'+id);
      assert.ok(device.visible,id);
      const box=new api.THREE.Box3().setFromObject(device);
      assert.ok(box.containsPoint(api.controls.target),'missed '+id);
      assert.ok(api.camera.position.distanceTo(api.controls.target)<room.position.distanceTo(room.target));
    }
    get('energyUnfocus').click();assert.equal(snapshot().focusDevice,null);expectPose(room);
    applianceButton('fridge').click();get('energyClose').click();
    expectPose(original);
    assert.deepEqual([api.controls.minDistance,api.controls.maxDistance,api.camera.near,api.camera.far],limits);
    assert.equal(api.scene.getObjectByName('energy-presentation'),undefined);
    assert.equal(JSON.stringify(api.collectState()),before);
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
    assert.equal(get('studio-trees').disabled,true);
    assert.equal(object('design-site'),undefined);
    assert.equal(object('design-landscape').visible,false);
    api.energy.open();await loaded();
    assert.equal(object('house-exterior'),undefined);
    api.energy.close();
    assert.equal(JSON.stringify(api.collectState()),before);assert.deepEqual(api.design.buildDrawingSheets(),drawing);
    assert.equal(api.state.designModel.meta.delivery.equipment.length,3);
    api.undo();api.renderer.loop();
    assert.ok(object('design-site')&&object('design-landscape').visible);
    api.redo();api.renderer.loop();assert.equal(object('design-site'),undefined);
  });
  await check('the synthetic DOM reports no uncaught application event errors',()=>assert.deepEqual(h.errors,[]));
  console.log(`${count}/${count} merged synthetic-DOM checks passed (no GPU/pixel/CSS-layout test)`);
} finally {await h.close();}
