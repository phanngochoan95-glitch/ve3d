import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';

registerHooks({resolve(specifier,context,next){
  if(specifier==='three')return next(new URL('../vendor/three/three.module.js',import.meta.url).href,context);
  if(specifier.startsWith('three/addons/'))return next(new URL('../vendor/three/addons/'+specifier.slice(13),import.meta.url).href,context);
  return next(specifier,context);
}});
// Node-only GLTF geometry test. PNG pixels are not rendered here; image headers
// are checked and bitmap dimensions supplied to GLTFLoader's texture objects.
globalThis.self=globalThis;
globalThis.document={hidden:false};
globalThis.ProgressEvent=class{constructor(type,details){Object.assign(this,{type},details);}};
globalThis.createImageBitmap=async blob=>{
  const b=Buffer.from(await blob.arrayBuffer());
  assert.equal(b.subarray(1,4).toString(),'PNG');
  return {width:b.readUInt32BE(16),height:b.readUInt32BE(20),close(){}};
};
const nativeFetch=globalThis.fetch;
globalThis.fetch=async(input,options)=>{
  const url=typeof input==='string'?input:input.url;
  if(url?.startsWith('file:')){
    const bytes=await readFile(new URL(url));
    return new Response(bytes,{headers:{'content-length':String(bytes.length)}});
  }
  return nativeFetch(input,options);
};
const T=await import('../vendor/three/three.module.js');
const {ENERGY_EQUIPMENT,equipmentPanelSpec,matchingPanelEquipment,loadEquipmentAsset,loadInteriorAsset,ENERGY_INTERIOR_ASSETS,energyEquipmentSelection}=await import('../energy-equipment.js');
const {loadLibraryModel}=await import('../design-model-assets.js');
const {createEnergyScene}=await import('../energy-scene.js');
const {allocateHouseLoads}=await import('../energy-house-loads.js');
const {calculateEnergyFlow}=await import('../energy-model.js');
const {energyWiringState,ENERGY_CONNECTIONS}=await import('../energy-wiring.js');
const manifest=JSON.parse(await readFile(new URL('../assets/equipment/catalog.json',import.meta.url),'utf8'));
const sizes={};

test('six canonical GLBs including LD160 match source checksums and dimensions in Three r160',async()=>{
  assert.equal(manifest.length,6);
  for(const record of manifest){
    const bytes=await readFile(new URL(`../assets/equipment/${record.id}/${record.id}.glb`,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),record.sha256_glb);
    const asset=await loadEquipmentAsset(record.id),size=new T.Box3().setFromObject(asset).getSize(new T.Vector3()).multiplyScalar(1000);
    record.dimensions_mm.forEach((expected,index)=>assert.ok(Math.abs(size.getComponent(index)-expected)<.1,record.id));
    sizes[record.id]=size.toArray();
    assert.equal(ENERGY_EQUIPMENT[record.id].id,record.id);
  }
  console.log('GLB bounds (mm):',JSON.stringify(sizes));
});
test('panel catalog keeps 620/650 model, power and voltage together',()=>{
  for(const id of ['longi-620','longi-650']){
    const spec=equipmentPanelSpec(id);assert.equal(matchingPanelEquipment(spec),id);
    assert.equal(matchingPanelEquipment({...spec,model:'LR7-72HGD-620M'}),null);
    assert.equal(matchingPanelEquipment({...spec,watt_wp:640}),null);
    assert.equal(matchingPanelEquipment({...spec,length_mm:2400}),null);
  }
  assert.equal(equipmentPanelSpec('longi-620').voc_v,48.78);
  assert.equal(equipmentPanelSpec('longi-650').watt_wp,650);
  assert.throws(()=>equipmentPanelSpec('solax-x1-hyb-lv'));
});
function fixture(landscape=false){
  const house=new T.Group(),scene=new T.Scene();scene.background=new T.Color(0xffffff);scene.add(house);
  const originals=[];
  for(let i=0;i<9;i++){
    const mesh=new T.Mesh(new T.BoxGeometry(landscape?2.382:1.134,landscape?1.134:2.382,.045),new T.MeshStandardMaterial());
    mesh.rotation.x=-Math.PI/2;mesh.position.set(i%3*2,3,Math.floor(i/3)*2.5);
    mesh.userData.slotIndex=i;mesh.userData.stringId=1;house.add(mesh);originals.push(mesh);
  }
  const camera=new T.PerspectiveCamera(45,920/503,.1,1000);camera.position.set(12,10,14);
  const controls={target:new T.Vector3(),dispatchEvent(){},update(){camera.lookAt(this.target);camera.updateMatrixWorld(true);}};
  const sun={intensity:2},sunMesh={visible:true};
  const api={THREE:T,state:{houseW:9,houseL:11,houseAngle:0,wallH:3,roofAngle:26,roofType:'ton'},scene,houseGroup:house,camera,controls,sunPathGroup:()=>null,roofDimGroups:()=>[],renderer:{toneMapping:T.ReinhardToneMapping,toneMappingExposure:1.23,localClippingEnabled:false,domElement:{getBoundingClientRect:()=>({left:0,top:0,width:920,height:503})}}};
  return {api,services:{sun,sunMesh,resize(){}},originals};
}
for(const landscape of [false,true])test(`roof instancing retains ${landscape?'landscape':'portrait'} placement and normals`,async()=>{
  const {api,services,originals}=fixture(landscape),scene=createEnergyScene(api,services);
  await scene.setEquipment('solax-x1-hyb-lv','longi-620');
  const roof=scene.group.getObjectByName('energy-roof-longi-620');
  assert.ok(roof);assert.ok(roof.children.length<22);
  for(const mesh of roof.children){
    assert.equal(mesh.count,9);
    const matrix=new T.Matrix4();mesh.getMatrixAt(4,matrix);
    const normal=new T.Vector3(0,0,1).transformDirection(matrix);
    assert.ok(normal.y>.999);
    const center=new T.Vector3(0,2.382/2,0).applyMatrix4(matrix);
    assert.ok(center.distanceTo(originals[4].position)<1e-5);
  }
  assert.ok(originals.every(mesh=>!mesh.visible));scene.dispose();
  assert.ok(originals.every(mesh=>mesh.visible));
});
test('switching devices keeps one Sigen assembly, restores generic storage for SolaX',async()=>{
  const {api,services}=fixture(),scene=createEnergyScene(api,services);
  for(const id of ['solax-x1-hyb-lv','solax-x3-neo-lv','sigenstor-neo','solax-x1-hyb-lv']){
    assert.equal(await scene.setEquipment(id,'longi-650','generic'),true);
    assert.equal(scene.group.children.filter(g=>g.name==='energy-library-equipment').length,1);
    const sigen=scene.group.getObjectByName('energy-sigen-assembly');
    assert.equal(Boolean(sigen),id==='sigenstor-neo');
    if(sigen){for(const name of ['sigen-neo-ec','sigen-neo-bat','sigen-neo-base'])assert.ok(sigen.getObjectByName(name));}
  }
  scene.dispose();assert.equal(api.camera.fov,45);assert.equal(services.sunMesh.visible,true);
});
test('closing during asset loading prevents late attachment or hidden design panels',async()=>{
  const {api,services,originals}=fixture(),scene=createEnergyScene(api,services);
  const loading=scene.setEquipment('sigenstor-neo','longi-620');scene.dispose();
  assert.equal(await loading,false);assert.equal(api.scene.getObjectByName('energy-presentation'),undefined);
  assert.ok(originals.every(mesh=>mesh.visible));
});
test('rapid device changes accept only the latest selection and preserve cached geometry',async()=>{
  const {api,services}=fixture(),scene=createEnergyScene(api,services);
  const a=scene.setEquipment('solax-x1-hyb-lv','longi-620'),b=scene.setEquipment('solax-x3-neo-lv','longi-650'),c=scene.setEquipment('sigenstor-neo','longi-650');
  assert.deepEqual(await Promise.all([a,b,c]),[false,false,true]);
  const asset=await loadEquipmentAsset('sigenstor-neo');let sharedDisposed=false;
  asset.traverse(mesh=>mesh.geometry?.addEventListener('dispose',()=>{sharedDisposed=true;}));
  scene.dispose();assert.equal(sharedDisposed,false);
});
test('a custom panel code never receives an unrelated library visual',async()=>{
  const {api,services,originals}=fixture(),scene=createEnergyScene(api,services);
  await scene.setEquipment('solax-x3-neo-lv',null);
  assert.ok(originals.every(mesh=>mesh.visible));
  assert.equal(scene.group.getObjectByName('energy-roof-longi-620'),undefined);
  scene.dispose();
});
test('illustrative household allocation never exceeds available power',()=>{
  for(const loadKw of [0,.1,1.2,5,12])for(let percent=0;percent<=100;percent++){
    const servedLoadKw=loadKw*percent/100;
    const result=allocateHouseLoads({config:{loadKw},servedLoadKw});
    const allocated=result.devices.reduce((sum,d)=>sum+d.allocatedKw,0);
    assert.ok(allocated<=servedLoadKw+1e-8);
    assert.ok(result.devices.every(d=>d.allocatedKw===0||Math.abs(d.allocatedKw-d.demandKw)<1e-9));
    if(loadKw>0&&percent===100)assert.equal(result.poweredCount,5);
    if(percent===0||loadKw===0)assert.equal(result.poweredCount,0);
  }
});
test('all interior GLBs load and each powered appliance receives an indicator',async()=>{
  for(const id of ENERGY_INTERIOR_ASSETS){
    const asset=await loadInteriorAsset(id);assert.ok(new T.Box3().setFromObject(asset).getSize(new T.Vector3()).length()>0);
  }
  const {api,services}=fixture(),scene=createEnergyScene(api,services);
  assert.equal(await scene.houseReady,true);scene.setHouseOpen(true);
  scene.update(calculateEnergyFlow({installedKwp:5.58,loadKw:1.2}));
  assert.equal(scene.houseSnapshot().poweredCount,5);
  for(const d of scene.houseSnapshot().devices){
    const object=scene.group.getObjectByName('house-device-'+d.id);assert.ok(object);assert.equal(object.userData.powered,true);
  }
  scene.dispose();
});
test('grid-only outage turns every interior appliance off, hybrid storage restores them',async()=>{
  const {api,services}=fixture(),scene=createEnergyScene(api,services);await scene.houseReady;
  scene.setHouseOpen(true);
  scene.update(calculateEnergyFlow({installedKwp:5.58,loadKw:1.2,gridAvailable:false,topology:'grid'}));
  assert.equal(scene.houseSnapshot().poweredCount,0);
  scene.update(calculateEnergyFlow({installedKwp:5.58,loadKw:1.2,gridAvailable:false,topology:'hybrid',weather:'night',batterySoc:65}));
  assert.equal(scene.houseSnapshot().poweredCount,5);
  scene.update(calculateEnergyFlow({installedKwp:5.58,loadKw:1.2,gridAvailable:false,topology:'hybrid',weather:'night',batterySoc:20}));
  assert.equal(scene.houseSnapshot().poweredCount,0);scene.dispose();
});
test('partial supply powers priority loads without showing a motor partly running',()=>{
  const result=allocateHouseLoads({config:{loadKw:1.2},servedLoadKw:.5});
  assert.deepEqual(result.devices.filter(d=>d.powered).map(d=>d.id),['lamp','fridge','fan']);
  assert.equal(result.devices.find(d=>d.id==='washer').allocatedKw,0);
});
test('cutting the roof preserves PV elevation, wall height and cached source materials',async()=>{
  const {api,services}=fixture(),sourceState=JSON.stringify(api.state),scene=createEnergyScene(api,services);
  await scene.setEquipment('solax-x1-hyb-lv','longi-620');
  scene.setHouseOpen(true);
  const roof=scene.group.getObjectByName('energy-roof-longi-620');assert.equal(roof.position.y,0);
  assert.equal(scene.group.getObjectByName('energy-house-cutaway-roof').position.y,0);
  assert.equal(api.renderer.localClippingEnabled,true);
  for(const mesh of roof.children)assert.equal(mesh.material.clippingPlanes.length,1);
  for(const sign of [-1,1]){
    const wall=scene.group.getObjectByName('cutaway-wall-x-'+sign);
    assert.ok(Math.abs(wall.position.y+wall.geometry.parameters.height/2-api.state.wallH)<1e-9);
  }
  const cached=await loadEquipmentAsset('longi-620');cached.traverse(mesh=>{if(mesh.isMesh)assert.ok(!mesh.material.clippingPlanes?.length);});
  assert.equal(api.houseGroup.visible,false);assert.equal(scene.group.getObjectByName('energy-house-interior').visible,true);
  scene.setHouseOpen(false);assert.equal(roof.position.y,0);assert.equal(api.houseGroup.visible,true);
  for(const mesh of roof.children)assert.equal(mesh.material.clippingPlanes.length,0);
  assert.equal(JSON.stringify(api.state),sourceState);scene.dispose();assert.equal(api.houseGroup.visible,true);assert.equal(api.renderer.localClippingEnabled,false);
});
test('PV runs outside all panel footprints, through DC cabinet then inverter, at every house angle',()=>{
  for(const angle of [0,45,90,180,270]){
    const {api,services,originals}=fixture();api.state.houseAngle=angle;api.houseGroup.rotation.y=angle*Math.PI/180;api.houseGroup.updateMatrixWorld(true);
    const inverse=api.houseGroup.matrixWorld.clone().invert();let panelBack=Infinity;
    for(const mesh of originals){
      mesh.geometry.computeBoundingBox();const b=mesh.geometry.boundingBox;
      for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z])panelBack=Math.min(panelBack,new T.Vector3(x,y,z).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse).z);
    }
    const scene=createEnergyScene(api,services);
    for(const opened of [false,true]){
      scene.setHouseOpen(opened);const paths=scene.wirePaths(),pv=paths.find(w=>w.id==='pv'),dc=paths.find(w=>w.id==='dc'),ac=paths.find(w=>w.id==='ac');
      for(const point of pv.points.slice(0,4)){const p=new T.Vector3(...point).applyMatrix4(inverse);assert.ok(p.z<panelBack-.1,`angle ${angle}`);}
      assert.equal(pv.to,'dc');assert.equal(dc.from,'dc');assert.equal(dc.to,'inverter');assert.equal(ac.from,'inverter');
      assert.notDeepEqual(pv.points.at(-1),dc.points[0]);assert.notDeepEqual(dc.points.at(-1),ac.points[0]);
      assert.notDeepEqual(dc.points[0],ac.points.at(-1));
    }
    scene.dispose();
  }
});
test('closing during interior loading leaves no late attached scene',async()=>{
  const {api,services}=fixture(),scene=createEnergyScene(api,services),pending=scene.houseReady;
  scene.setHouseOpen(true);scene.dispose();assert.equal(await pending,false);
  assert.equal(api.houseGroup.visible,true);assert.equal(api.scene.getObjectByName('energy-presentation'),undefined);
});
test('night dims the sky and the fallback background and restores renderer exposure on exit',()=>{
  const {api,services}=fixture(),previous=services.sun.intensity,scene=createEnergyScene(api,services);
  scene.update(calculateEnergyFlow({installedKwp:5.58,weather:'sun'}));const daySun=services.sun.intensity;
  scene.update(calculateEnergyFlow({installedKwp:5.58,weather:'night'}));
  const sky=scene.group.getObjectByName('energy-sky');
  assert.equal(sky.material.uniforms.night.value,1);
  assert.ok(api.scene.background.b<.12&&api.scene.background.r<api.scene.background.b);
  assert.equal(api.scene.background.getHex(),sky.material.uniforms.ground.value.getHex());
  assert.ok(services.sun.intensity>0&&services.sun.intensity<daySun);
  assert.equal(api.renderer.toneMapping,T.ACESFilmicToneMapping);assert.equal(api.renderer.toneMappingExposure,.95);
  scene.dispose();assert.equal(services.sun.intensity,previous);assert.equal(api.renderer.toneMapping,T.ReinhardToneMapping);assert.equal(api.renderer.toneMappingExposure,1.23);
});

test('LD160 is the real library model, connects at its top and switches without duplicating storage',async()=>{
  const {api,services}=fixture(),state=JSON.stringify(api.state),scene=createEnergyScene(api,services);
  for(const inverterId of ['solax-x1-hyb-lv','solax-x3-neo-lv','sigenstor-neo','solax-x1-hyb-lv']){
    await scene.setEquipment(inverterId,'longi-620','solax-ld160');
    const model=scene.group.getObjectByName('energy-battery-solax-ld160');
    assert.equal(Boolean(model),inverterId!=='sigenstor-neo');
    if(model){
      assert.equal(model.userData.energyNode,'battery');model.updateMatrixWorld(true);
      const size=new T.Box3().setFromObject(model).getSize(new T.Vector3());assert.ok(Math.abs(size.y-.953)<1e-5);
      const terminal=model.getObjectByName('BAT_positive_metal_lip').getWorldPosition(new T.Vector3());
      const wire=scene.wirePaths().find(w=>w.id==='battery');assert.ok(terminal.distanceTo(new T.Vector3(...wire.points.at(-1)))<1e-8);
      assert.equal(wire.from,'inverter');assert.equal(wire.to,'battery');
      assert.ok(scene.group.getObjectByName('energy-battery-dc-isolator'));
    }
  }
  await scene.setEquipment('solax-x1-hyb-lv',null,'generic');assert.equal(scene.group.getObjectByName('energy-battery-solax-ld160'),undefined);
  assert.equal(JSON.stringify(api.state),state);scene.dispose();
});

test('all ground runs and device entries use right-angle segments and DC PV clears the battery bay',async()=>{
  for(const angle of [0,45,90,180,270])for(const model of ['solax-x1-hyb-lv','solax-x3-neo-lv','sigenstor-neo']){
    const {api,services}=fixture();api.state.houseAngle=angle;api.houseGroup.rotation.y=angle*Math.PI/180;api.houseGroup.updateMatrixWorld(true);
    const scene=createEnergyScene(api,services);await scene.setEquipment(model,null,'solax-ld160');scene.setHouseOpen(true);
    const storage=scene.group.getObjectByName(model==='sigenstor-neo'?'SigenStor_Neo_BAT_295mm':'energy-battery-solax-ld160');
    const forbidden=new T.Box3().setFromObject(storage).expandByScalar(.06);
    const storageFootprint=forbidden.clone();storageFootprint.min.y=-1000;storageFootprint.max.y=1000;
    for(const wire of scene.wirePaths()){
      for(let i=wire.id==='pv'?4:1;i<wire.points.length;i++){
        const a=new T.Vector3(...wire.points[i-1]),b=new T.Vector3(...wire.points[i]);
        if(wire.id==='house-load'){const inverse=api.houseGroup.matrixWorld.clone().invert();a.applyMatrix4(inverse);b.applyMatrix4(inverse);}
        const changes=[Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.z-b.z)].filter(n=>n>1e-7);
        assert.ok(changes.length<=1,`${angle} ${model} ${wire.id} segment ${i}`);
        if(['pv','dc'].includes(wire.id)){
          const length=a.distanceTo(b);if(length<1e-8)continue;
          const blocked=wire.id==='pv'?storageFootprint:forbidden;
          const ray=new T.Ray(a.clone(),b.clone().sub(a).normalize()),hit=ray.intersectBox(blocked,new T.Vector3());
          assert.ok(!blocked.containsPoint(a)&&(!hit||hit.distanceTo(a)>length),`${angle} ${model} ${wire.id} segment ${i}: PV DC must not touch BAT; ${a.toArray()} to ${b.toArray()}`);
        }
      }
    }
    scene.dispose();
  }
});

test('GRID and EPS directions conserve power independently and no DC cabinet connects to BAT',()=>{
  assert.ok(!ENERGY_CONNECTIONS.some(w=>['bus','dc'].includes(w.from)&&w.to==='battery'||w.from==='battery'&&['bus','dc'].includes(w.to)));
  for(const topology of ['hybrid','grid'])for(const gridAvailable of [true,false])for(const weather of ['sun','cloud','rain','night'])for(const loadKw of [0,1.2,5,12]){
    const flow=calculateEnergyFlow({installedKwp:5.58,topology,gridAvailable,weather,loadKw,batterySoc:65}),wiring=energyWiringState(flow),p=wiring.powers;
    if(topology==='hybrid'){
      assert.equal(wiring.visible.has('load'),false);assert.equal(wiring.visible.has('eps'),true);
      assert.ok(Math.abs(p.pv-p.battery-p.ac-p.eps)<1e-8);assert.equal(p.ac,p.grid);assert.equal(p.eps,p['eps-load']);
      assert.equal(p['eps-load'],p['house-load']);
      if(!gridAvailable){assert.equal(p.ac,0);assert.equal(p.grid,0);assert.equal(wiring.busKw,0);}
    }else{
      assert.equal(wiring.visible.has('eps'),false);assert.equal(wiring.visible.has('battery'),false);
      assert.ok(Math.abs(p.ac-p.grid-p.load)<1e-8);
    }
  }
});

test('powered devices stay identifiable without the former high interior light intensity',async()=>{
  const {api,services}=fixture(),scene=createEnergyScene(api,services);await scene.houseReady;scene.setHouseOpen(true);
  scene.update(calculateEnergyFlow({installedKwp:5.58,loadKw:1.2}));
  const lamp=scene.group.getObjectByName('energy-house-lamp-light'),room=scene.group.getObjectByName('energy-house-room-light');
  assert.ok(lamp.intensity>0&&lamp.intensity<1);assert.ok(room.intensity>0&&room.intensity<.5);
  for(const id of ['lamp','tv','washer'])scene.group.getObjectByName('house-device-'+id).traverse(mesh=>{
    for(const mat of Array.isArray(mesh.material)?mesh.material:mesh.material?[mesh.material]:[])if(mat.emissive?.getHex())assert.ok(mat.emissiveIntensity<=.32);
  });
  scene.update(calculateEnergyFlow({installedKwp:0,loadKw:1.2,topology:'grid',gridAvailable:false}));
  assert.equal(lamp.intensity,0);assert.equal(room.intensity,0);scene.dispose();
});

test('fit keeps every device and roof inside desktop and phone frames',async()=>{
  for(const aspect of [920/503,730/304,390/360]){
    const {api,services,originals}=fixture();api.camera.aspect=aspect;const scene=createEnergyScene(api,services);
    await scene.setEquipment('solax-x1-hyb-lv','longi-620');scene.setHouseOpen(true);
    const targets=[...originals,scene.group.getObjectByName('energy-battery-solax-ld160'),scene.group.getObjectByName('energy-eps-board'),scene.group.getObjectByName('energy-house-main-board')];
    for(const object of targets){
      const box=new T.Box3().setFromObject(object);
      for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
        const p=new T.Vector3(x,y,z).project(api.camera);assert.ok(Math.abs(p.x)<=.91&&Math.abs(p.y)<=.83,`aspect ${aspect}: ${p.toArray()}`);
      }
    }
    scene.dispose();
  }
});

test('inverters and storage retain library dimensions on both small and large houses',async()=>{
  for(const [houseW,houseL]of [[4,5],[9,11],[20,30]]){
    const {api,services}=fixture();Object.assign(api.state,{houseW,houseL});const scene=createEnergyScene(api,services);
    for(const id of ['solax-x1-hyb-lv','solax-x3-neo-lv','sigenstor-neo']){
      await scene.setEquipment(id,null);
      const device=scene.group.getObjectByName(id==='sigenstor-neo'?'energy-sigen-assembly':id),size=new T.Box3().setFromObject(device).getSize(new T.Vector3()).multiplyScalar(1000);
      const expected=manifest.find(record=>record.id===id).dimensions_mm;
      expected.forEach((value,index)=>assert.ok(Math.abs(size.getComponent(index)-value)<.1));
      if(id!=='sigenstor-neo')assert.ok(Math.abs(new T.Box3().setFromObject(scene.group.getObjectByName('energy-battery-solax-ld160')).getSize(new T.Vector3()).y-.953)<1e-6);
    }
    scene.dispose();
  }
});

test('Sigen presentation uses separate EC/base and adds BAT only when selected',async()=>{
  const {api,services}=fixture(),state=JSON.stringify(api.state),scene=createEnergyScene(api,services);
  for(const [batteryId,height,count]of [['none',.410,2],['sigen-neo-bat',.705,3],['none',.410,2]]){
    await scene.setEquipment('sigen-neo-ec',null,batteryId);
    const assembly=scene.group.getObjectByName('energy-sigen-assembly');assert.equal(assembly.children.length,count);
    assert.ok(Math.abs(new T.Box3().setFromObject(assembly).getSize(new T.Vector3()).y-height)<1e-6);
    assert.equal(Boolean(assembly.getObjectByName('sigen-neo-bat')),batteryId!=='none');
    assert.equal(scene.group.getObjectByName('energy-battery-solax-ld160'),undefined);
    const selected=energyEquipmentSelection('sigen-neo-ec',batteryId),flow=calculateEnergyFlow({installedKwp:5.58,batteryEnabled:selected.hasBattery});
    scene.update(flow);assert.equal(scene.wirePaths().find(w=>w.id==='battery').visible,batteryId!=='none');
    if(!selected.hasBattery)assert.equal(flow.batteryChargeKw+flow.batteryDischargeKw,0);
  }
  assert.equal(energyEquipmentSelection('sigen-neo-ec','solax-ld160').batteryId,'none');
  assert.equal(energyEquipmentSelection('solax-x1-hyb-lv','sigen-neo-bat').batteryId,'solax-ld160');
  assert.equal(energyEquipmentSelection('sigenstor-neo').batteryId,'sigen-neo-bat');
  assert.equal(JSON.stringify(api.state),state);scene.dispose();
});

test('design and presentation share decoded GLBs and closing either clone preserves shared resources',async()=>{
  const design=await loadLibraryModel('solax-ld160'),presentation=await loadEquipmentAsset('solax-ld160');
  const first=root=>{let found;root.traverse(mesh=>{if(mesh.isMesh&&!found)found=mesh;});return found;};
  const a=first(design),b=first(presentation);assert.equal(a.geometry,b.geometry);assert.equal(a.material,b.material);
  let disposed=0;a.geometry.addEventListener('dispose',()=>disposed++);a.material.addEventListener('dispose',()=>disposed++);
  const {api,services}=fixture(),scene=createEnergyScene(api,services);await scene.setEquipment('solax-x1-hyb-lv','longi-620');scene.dispose();
  assert.equal(disposed,0);
});

test('main house board has its own selection and all load current passes through it',async()=>{
  const {api,services}=fixture(),scene=createEnergyScene(api,services);await scene.setEquipment('solax-x1-hyb-lv',null);scene.setHouseOpen(true);
  const board=scene.group.getObjectByName('energy-house-main-board');assert.equal(board.userData.energyNode,'main');assert.ok(Number.isFinite(scene.project('main').x));
  for(const topology of ['grid','hybrid']){
    scene.update(calculateEnergyFlow({installedKwp:5.58,topology}));
    const wires=scene.wirePaths(),input=wires.find(w=>w.id===(topology==='hybrid'?'eps-load':'load')),output=wires.find(w=>w.id==='house-load');
    assert.equal(input.to,'main');assert.equal(output.from,'main');assert.deepEqual(input.points.at(-1),output.points[0]);assert.equal(input.power,output.power);
  }
  scene.dispose();
});

test('weather art changes with each scenario and rainfall freezes with the pause clock',()=>{
  const {api,services}=fixture(),scene=createEnergyScene(api,services),sky=scene.group.getObjectByName('energy-weather');
  const backgrounds=new Set();
  for(const weather of ['sun','cloud','rain','night']){
    scene.update(calculateEnergyFlow({installedKwp:5.58,weather}));scene.tick(1000,true);
    assert.equal(sky.userData.weather,weather);assert.equal(sky.children.filter(g=>g.visible).length,1);assert.equal(sky.getObjectByName('weather-'+weather).visible,true);
    backgrounds.add(api.scene.background.getHex());
    const p=sky.getWorldPosition(new T.Vector3()).project(api.camera);assert.ok(Math.abs(p.x)<.90&&Math.abs(p.y)<.90);
  }
  assert.equal(backgrounds.size,4);
  scene.update(calculateEnergyFlow({installedKwp:5.58,weather:'rain'}));scene.tick(2000,true);
  const drops=sky.getObjectByName('weather-rain-drops').geometry.attributes.position;
  const before=Array.from(drops.array);scene.tick(2100,false);assert.deepEqual(Array.from(drops.array),before);
  scene.tick(2200,true);assert.notDeepEqual(Array.from(drops.array),before);
  assert.equal(scene.group.getObjectByName('weather-rain-shower').visible,true);scene.dispose();
});
