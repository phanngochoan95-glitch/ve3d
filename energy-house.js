import {createHouseInterior} from './energy-house-interior.js';
import {createHouseAppliance} from './energy-appliances.js';
import {allocateHouseLoads,HOUSE_LOADS} from './energy-house-loads.js';

// A presentation cutaway, based on the real footprint and orientation. Its
// illustrative rooms never replace the surveyed geometry or design data.
export function createEnergyHouse(api,parent,{originalPanels=[],outlines=[]}={}){
  const T=api.THREE,W=api.state.houseW,L=api.state.houseL,H=api.state.wallH;
  const savedHouseVisible=api.houseGroup.visible;
  const savedClipping=api.renderer.localClippingEnabled;
  api.renderer.localClippingEnabled=true;
  // The remaining roof strip is behind the kitchen, at surveyed elevation.
  // Never stretch walls or lift the roof to expose the interior.
  const roofCut=new T.Plane(new T.Vector3(0,0,-1),0);
  const roofMaterials=new Set();
  function prepareRoofMaterial(mat){
    const clone=mat.clone();delete clone.userData.energyLibraryShared;delete clone.userData.shared;
    clone.clippingPlanes=opened?[roofCut]:[];clone.clipShadows=true;
    roofMaterials.add(clone);return clone;
  }
  let opened=false,interiorView=false,disposed=false,panelAsset=null,allocation=allocateHouseLoads(null);
  const room=new T.Group();room.name='energy-house-interior';room.visible=false;
  room.matrix.copy(api.houseGroup.matrixWorld);room.matrixAutoUpdate=false;parent.add(room);
  roofCut.setFromNormalAndCoplanarPoint(new T.Vector3(0,0,-1).transformDirection(room.matrix),new T.Vector3(0,0,-.305*L).applyMatrix4(room.matrix));
  const roof=new T.Group();roof.name='energy-house-cutaway-roof';roof.visible=false;parent.add(roof);
  const fallbackPanels=new T.Group();fallbackPanels.name='energy-house-fallback-panels';roof.add(fallbackPanels);
  function cloneMesh(source){
    const materials=Array.isArray(source.material)?source.material.map(prepareRoofMaterial):prepareRoofMaterial(source.material);
    const mesh=new T.Mesh(source.geometry.clone(),materials);mesh.matrix.copy(source.matrixWorld);mesh.matrixAutoUpdate=false;
    mesh.castShadow=false;mesh.receiveShadow=false;return mesh;
  }
  for(const slope of api.getSlopes?.()||[])if(slope.mesh?.geometry)roof.add(cloneMesh(slope.mesh));
  // Close the rear attic with the actual measured gable or hip end. The same
  // clipping plane hides the near end and retracts it on a rear camera orbit.
  for(const source of api.houseGroup.children){
    if(!source.userData.isGableCap&&!source.userData.isHipEnd)continue;
    const cap=cloneMesh(source);
    if(source.userData.isGableCap)cap.material.side=T.DoubleSide;
    cap.name='energy-cutaway-roof-end';
    roof.add(cap);
  }
  for(const source of originalPanels){const clone=cloneMesh(source);clone.userData.energyNode='pv';fallbackPanels.add(clone);}
  const {entries,walls,scale,illuminate}=createHouseInterior(T,room,{width:W,length:L,height:H});
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  const devices=new Map(), entry=V(0,.17,L*.382);
  const entryWorld=entry.clone().applyMatrix4(room.matrix);
  const dropX=-W/2+.16;
  const canopyY=H-.067*scale;
  const arrowGeometry=new T.ConeGeometry(.038*scale,.119*scale,7);
  const arrowMaterial=new T.MeshBasicMaterial({color:0xfdfbf3,toneMapped:false});
  const junction=new T.Mesh(new T.CylinderGeometry(.097*scale,.097*scale,.036,12),new T.MeshStandardMaterial({color:0x355954}));
  junction.position.copy(entry);junction.name='energy-house-junction';room.add(junction);
  for(const [index,record] of HOUSE_LOADS.entries()){
    const p=entries[record.id], holder=new T.Group();
    holder.name='house-device-'+record.id;
    holder.userData.energyNode='load';holder.userData.applianceId=record.id;
    holder.position.set(p.x,p.y,p.z);room.add(holder);
    const appliance=createHouseAppliance(T,record.id,{height:p.height});
    holder.add(appliance.root);

    // A separate lane for each circuit avoids coincident tubes and stale
    // green routes when a priority device loses power. The ceiling run follows
    // the edge to the exposed support, then terminates on the fixed hub.
    const y=.177, lane=entry.z-index*.066*scale;
    const path=[entry,V(0,y,lane)];
    if(record.id==='fan'){
      path.push(V(dropX,y,lane),V(dropX,y,p.z),V(dropX,canopyY,p.z),V(p.x,canopyY,p.z),V(p.x,p.y+p.height,p.z));
    }else{
      const side=p.x<0?-1:1;
      const x=record.id==='lamp'?p.x:record.id==='washer'?p.x-.7*scale:side*.072*W;
      path.push(V(x,y,lane),V(x,y,p.z),V(p.x,y,p.z));
      if(record.id==='tv'){
        const rear=p.z-.067*scale;
        path.push(V(p.x,y,rear),V(p.x,p.y+.22*scale,rear),V(p.x,p.y+.22*scale,p.z));
      }
    }
    const curve=new T.CurvePath();
    for(let i=1;i<path.length;i++) if(path[i].distanceToSquared(path[i-1])>1e-9) curve.add(new T.LineCurve3(path[i-1],path[i]));
    const wireMaterial=new T.MeshStandardMaterial({color:0x859197,roughness:.55,emissive:0x0c8567,emissiveIntensity:0});
    const wire=new T.Mesh(new T.TubeGeometry(curve,80,.016*scale,6,false),wireMaterial);
    wire.name='house-circuit-'+record.id;room.add(wire);
    const arrow=new T.Mesh(arrowGeometry,arrowMaterial);
    arrow.name='house-arrow-'+record.id; room.add(arrow);
    devices.set(record.id,{holder,appliance,wire,arrow,curve,phase:index*.171,powered:false});
  }
  const lampLight=new T.PointLight(0xffc484,0,3.85*scale,1.6);
  lampLight.name='energy-house-lamp-light';
  lampLight.position.set(entries.lamp.x,entries.lamp.y+entries.lamp.height*.81,entries.lamp.z);
  room.add(lampLight);
  // A small radial bloom at the shade, occluded by solid objects. This
  // avoids a full-resolution postprocessing pass, including in PNG exports.
  const bloom=new T.Mesh(new T.PlaneGeometry(1.55*scale,1.55*scale),new T.ShaderMaterial({
    uniforms:{strength:{value:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    vertexShader:`varying vec2 v;
      void main(){
        v=uv-.5;
        vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);
        c.xy+=position.xy;c.z+=.263*${scale.toFixed(6)};
        gl_Position=projectionMatrix*c;
      }`,
    fragmentShader:`varying vec2 v;uniform float strength;
      void main(){
        float a=max(0.,1.-2.*length(v));
        gl_FragColor=vec4(1.,.64,.20,a*a*a*strength);
      }`,
  }));
  bloom.name='energy-house-lamp-bloom';bloom.position.copy(lampLight.position);
  bloom.position.y+=.12*scale;bloom.renderOrder=3;bloom.raycast=()=>{};room.add(bloom);
  const roomLight=new T.PointLight(0xffdaac,0,Math.max(W,L),1.6);
  roomLight.name='energy-house-room-light';
  roomLight.position.set(W*.17,Math.min(H-.21,2.02*scale),-L*.068);
  room.add(roomLight);

  function update(flow){
    allocation=allocateHouseLoads(flow);
    const weather=flow?.config?.weather||'sun';
    for(const state of allocation.devices){
      const d=devices.get(state.id);
      d.powered=state.powered;
      d.holder.userData.powered=state.powered;
      d.holder.userData.allocatedKw=state.allocatedKw;
      d.appliance.setPowered(state.powered,weather);
      d.arrow.visible=d.wire.visible&&state.powered;
      d.wire.material.color.setHex(state.powered?0x16876e:0x8e999b);
      d.wire.material.emissiveIntensity=state.powered?(weather==='night'?.67:.23):0;
    }
    const lit=devices.get('lamp').powered;
    illuminate(lit,weather);
    bloom.visible=lit;
    bloom.material.uniforms.strength.value=lit?(weather==='night'?.77:weather==='rain'?.44:.13):0;
    lampLight.intensity=lit?(weather==='night'?.94:weather==='rain'?.83:.63):0;
    roomLight.intensity=lit?(weather==='night'?.47:.31):0;
  }
  update(null);
  // Keep the original cancellation contract when closed on the opening frame.
  const ready=Promise.resolve().then(()=>!disposed);

  function appliancePoint(id){
    const d=devices.get(id);
    return d?d.holder.position.clone().add(V(0,entries[id].height*.55,0)).applyMatrix4(room.matrix):null;
  }

  function setPanelAsset(asset){
    if(panelAsset&&panelAsset!==asset)panelAsset.traverse(mesh=>{
      for(const mat of Array.isArray(mesh.material)?mesh.material:mesh.material?[mesh.material]:[])roofMaterials.delete(mat);
    });
    panelAsset=asset;fallbackPanels.visible=!asset;
    if(panelAsset){
      panelAsset.position.y=0;
      panelAsset.visible=!(opened&&interiorView);
      panelAsset.traverse(mesh=>{
        if(!mesh.isMesh)return;
        if(!mesh.userData.energyRoofCutMaterial){
          mesh.material=Array.isArray(mesh.material)?mesh.material.map(prepareRoofMaterial):prepareRoofMaterial(mesh.material);
          mesh.userData.energyRoofCutMaterial=true;
        }
        mesh.castShadow=!opened;
      });
    }
    for(const mat of roofMaterials){
      const next=opened?[roofCut]:[];
      if(mat.clippingPlanes.length!==next.length){mat.clippingPlanes=next;mat.needsUpdate=true;}
    }
  }
  const laundry=room.getObjectByName('house-laundry'),dining=room.getObjectByName('house-dining');
  function setInteriorView(value,focus=null){
    // As with the walls, cut away the near furniture at appliance scale.
    // No change to the allocation, camera target or position of any appliance.
    laundry.visible=focus!=='fridge';
    devices.get('washer').holder.visible=laundry.visible;
    if(dining)dining.visible=focus!=='washer'&&focus!=='fridge';
    for(const d of devices.values()){
      d.wire.visible=!focus;
      d.arrow.visible=!focus&&d.powered;
    }

    interiorView=Boolean(value);
    roof.visible=opened&&!interiorView;
    if(panelAsset)panelAsset.visible=!(opened&&interiorView);
  }
  function setOpen(value){
    opened=Boolean(value);
    api.houseGroup.visible=opened?false:savedHouseVisible;
    room.visible=opened;
    if(!opened)interiorView=false;
    roof.visible=opened&&!interiorView;
    for(const line of outlines)line.visible=!opened;
    setPanelAsset(panelAsset);
  }
  const localCamera=new T.Vector3(),inverse=new T.Matrix4(),up=V(0,1,0),cutPoint=new T.Vector3();
  function tick(time){
    if(!opened||disposed)return;
    room.updateWorldMatrix(true,false);
    inverse.copy(room.matrixWorld).invert();
    localCamera.copy(api.camera.position).applyMatrix4(inverse);
    for(const {wall,axis,sign} of walls) wall.visible=localCamera[axis]*sign<=0;
    // At a rear view retreat the strip behind the back wall. Keep a single
    // clipping plane and no roof movement or changes to measured PV geometry.
    const azimuth=localCamera.z/Math.max(.001,Math.hypot(localCamera.x,localCamera.z));
    const retreat=T.MathUtils.smoothstep(azimuth,-.25,.4);
    cutPoint.set(0,0,-.305*L-(1-retreat)*(.25*L+2)).applyMatrix4(room.matrixWorld);
    roofCut.constant=-cutPoint.dot(roofCut.normal);
    for(const d of devices.values()){
      d.appliance.tick(time);
      if(!d.powered)continue;
      const phase=(time*.18+d.phase)%1;
      d.arrow.position.copy(d.curve.getPointAt(phase));
      d.arrow.quaternion.setFromUnitVectors(up,d.curve.getTangentAt(phase).normalize());
    }
  }
  function dispose(){
    disposed=true;
    api.houseGroup.visible=savedHouseVisible;
    api.renderer.localClippingEnabled=savedClipping;
    roofMaterials.clear();
  }
  return {
    ready,room,roof,entryWorld,appliancePoint,setOpen,setInteriorView,setPanelAsset,update,tick,dispose,
    get opened(){return opened;}, get roofLift(){return 0;},
    snapshot:()=>({opened,interiorView,poweredCount:allocation.poweredCount,total:allocation.total,
      devices:allocation.devices.map(({id,powered,allocatedKw})=>({id,powered,allocatedKw}))}),
  };
}
