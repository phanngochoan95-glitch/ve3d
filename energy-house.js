import {loadInteriorAsset,disposeEnergyObjects} from './energy-equipment.js';
import {allocateHouseLoads,HOUSE_LOADS} from './energy-house-loads.js';

// A presentation cutaway, based on the real footprint and orientation. Its
// illustrative rooms never replace the surveyed geometry or design data.
export function createEnergyHouse(api,parent,{originalPanels=[],outlines=[]}={}){
  const T=api.THREE,W=api.state.houseW,L=api.state.houseL,H=api.state.wallH;
  const unit=1;
  const savedHouseVisible=api.houseGroup.visible;
  const savedClipping=api.renderer.localClippingEnabled;
  api.renderer.localClippingEnabled=true;
  // Remove the front half of the roof at its surveyed elevation.
  // Never stretch walls or lift the roof to expose the interior.
  const roofCut=new T.Plane(new T.Vector3(0,0,-1),0);
  const roofMaterials=new Set();
  function prepareRoofMaterial(mat){
    const clone=mat.clone();delete clone.userData.energyLibraryShared;delete clone.userData.shared;
    clone.clippingPlanes=opened?[roofCut]:[];clone.clipShadows=true;
    roofMaterials.add(clone);return clone;
  }
  let opened=false,disposed=false,panelAsset=null,allocation=allocateHouseLoads(null);
  const room=new T.Group();room.name='energy-house-interior';room.visible=false;
  room.matrix.copy(api.houseGroup.matrixWorld);room.matrixAutoUpdate=false;parent.add(room);
  roofCut.setFromNormalAndCoplanarPoint(new T.Vector3(0,0,-1).transformDirection(room.matrix),new T.Vector3().setFromMatrixPosition(room.matrix));
  const roof=new T.Group();roof.name='energy-house-cutaway-roof';roof.visible=false;parent.add(roof);
  const fallbackPanels=new T.Group();fallbackPanels.name='energy-house-fallback-panels';roof.add(fallbackPanels);
  function cloneMesh(source){
    const materials=Array.isArray(source.material)?source.material.map(prepareRoofMaterial):prepareRoofMaterial(source.material);
    const mesh=new T.Mesh(source.geometry.clone(),materials);mesh.matrix.copy(source.matrixWorld);mesh.matrixAutoUpdate=false;
    mesh.castShadow=false;mesh.receiveShadow=false;return mesh;
  }
  for(const slope of api.getSlopes?.()||[])if(slope.mesh?.geometry)roof.add(cloneMesh(slope.mesh));
  for(const source of originalPanels){const clone=cloneMesh(source);clone.userData.energyNode='pv';fallbackPanels.add(clone);}
  const material=color=>new T.MeshStandardMaterial({color,roughness:.88,metalness:.03});
  const wallMaterial=material(0xeae7de),floorMaterial=material(0xe6d7ba),trimMaterial=material(0xc9bd9f);
  const lineMaterial=new T.LineBasicMaterial({color:0x668d93,transparent:true,opacity:.45});
  function box(target,size,mat,position,edge=false){
    const mesh=new T.Mesh(new T.BoxGeometry(...size),mat);mesh.position.set(...position);mesh.receiveShadow=true;target.add(mesh);
    if(edge)mesh.add(new T.LineSegments(new T.EdgesGeometry(mesh.geometry),lineMaterial));
    return mesh;
  }
  box(room,[W,.18,L],floorMaterial,[0,.01,0],true);
  const tile=new T.GridHelper(Math.max(W,L),Math.max(4,Math.round(Math.max(W,L))),0xd8c7a6,0xe8dcc4);
  tile.position.y=.105;tile.scale.set(W/Math.max(W,L),1,L/Math.max(W,L));room.add(tile);
  box(room,[W*.45,.018,L*.44],material(0xcbeee1),[-W*.245,.115,L*.10]);
  box(room,[W*.42,.018,L*.28],material(0xdceef4),[W*.26,.115,-L*.26]);
  const walls=[];
  for(const [axis,sign]of [['x',-1],['x',1],['z',-1],['z',1]]){
    const x=axis==='x'?sign*(W/2-.08):0,z=axis==='z'?sign*(L/2-.08):0;
    const wall=box(room,axis==='x'?[.16,H-.12,L]:[W,H-.12,.16],wallMaterial,[x,(H+.12)/2,z],true);
    wall.name=`cutaway-wall-${axis}-${sign}`;walls.push({wall,axis,sign});
    box(room,axis==='x'?[.2,.16,L]:[W,.16,.2],trimMaterial,[x,.18,z]);
  }
  // Short dividers keep the layout legible from any camera angle.
  box(room,[.12,.68,L*.40],wallMaterial,[W*.04,.45,-L*.24],true);
  const entries={
    lamp:{x:-W*.39,z:L*.28,height:1.72*unit},
    tv:{x:-W*.27,z:-L*.26,height:1.06*unit},
    fridge:{x:W*.34,z:-L*.33,height:1.90*unit},
    fan:{x:-W*.12,z:L*.13,height:.38*unit,y:Math.max(1.8,H-.48)},
    washer:{x:W*.34,z:L*.09,height:1.03*unit},
  };
  const devices=new Map(),entry=new T.Vector3(0,.17,L*.30);
  const entryWorld=entry.clone().applyMatrix4(api.houseGroup.matrixWorld);
  for(const record of HOUSE_LOADS){
    const p=entries[record.id],holder=new T.Group();holder.name=`house-device-${record.id}`;
    holder.userData.energyNode='load';holder.userData.applianceId=record.id;
    holder.position.set(p.x,p.y??.12,p.z);room.add(holder);
    const placeholder=box(holder,[.65*unit,p.height,.48*unit],material(0xe6eeed),[0,p.height/2,0],true);
    const indicatorMat=new T.MeshBasicMaterial({color:0x919eaa});
    const indicator=new T.Mesh(new T.SphereGeometry(.065*unit,12,8),indicatorMat);
    indicator.position.set(.22*unit,p.height*.80,.34*unit);holder.add(indicator);
    const haloMat=new T.MeshBasicMaterial({color:0x32d9a2,transparent:true,opacity:.10,depthWrite:false,side:T.DoubleSide});
    const halo=new T.Mesh(new T.CircleGeometry(.58*unit,32),haloMat);halo.rotation.x=-Math.PI/2;
    halo.position.set(p.x,.13,p.z);room.add(halo);halo.visible=false;
    const elbow=new T.Vector3(p.x,.17,entry.z),end=new T.Vector3(p.x,.17,p.z),curve=new T.CurvePath();
    curve.add(new T.LineCurve3(entry,elbow));curve.add(new T.LineCurve3(elbow,end));
    const wireMaterial=material(0xb9c7c9);
    const wire=new T.Mesh(new T.TubeGeometry(curve,32,.024*unit,5,false),wireMaterial);wire.name='house-circuit-'+record.id;room.add(wire);
    const arrow=new T.Mesh(new T.ConeGeometry(.075*unit,.17*unit,5),new T.MeshBasicMaterial({color:0xffffff}));room.add(arrow);
    devices.set(record.id,{...record,holder,placeholder,indicator,halo,wire,arrow,curve,model:null,powered:false,emissive:[]});
  }
  const lampLight=new T.PointLight(0xffdc8e,0,Math.max(W,L),1.6);
  lampLight.name='energy-house-lamp-light';
  lampLight.position.set(entries.lamp.x,1.5*unit,entries.lamp.z);room.add(lampLight);
  const roomLight=new T.PointLight(0xe9f6ff,0,Math.max(W,L)*1.3,1.6);
  roomLight.name='energy-house-room-light';
  roomLight.position.set(0,H-.4,0);room.add(roomLight);

  function normalizedClone(asset,height){
    const model=asset.clone(true),bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
    const normal=new T.Group();model.position.sub(new T.Vector3(center.x,bounds.min.y,center.z));normal.add(model);
    normal.scale.setScalar(height/Math.max(.001,size.y));
    model.traverse(mesh=>{
      if(!mesh.isMesh)return;
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(m=>m.clone()):mesh.material.clone();
      for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
        delete mat.userData.energyLibraryShared;
        delete mat.userData.shared;
        if(mat.metalness!==undefined)mat.metalness=Math.min(mat.metalness,.2);
      }
      mesh.castShadow=false;mesh.receiveShadow=true;
    });
    return normal;
  }
  const ready=Promise.all([
    ...HOUSE_LOADS.map(async record=>{
      const asset=await loadInteriorAsset(record.asset);if(disposed)return;
      const d=devices.get(record.id),model=normalizedClone(asset,entries[record.id].height);
      d.holder.remove(d.placeholder);disposeEnergyObjects(d.placeholder);d.model=model;d.holder.add(model);
      model.traverse(mesh=>{
        if(!mesh.isMesh)return;
        for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
          if(!mat.emissive)continue;
          if((record.id==='lamp'&&mat.name==='lamp')||(record.id==='tv'&&mat.name==='metalDark')||(record.id==='washer'&&mat.name==='glass'))d.emissive.push(mat);
        }
      });
    }),
    ...[
      {id:'loungeSofa',height:.88*unit,x:-W*.27,z:L*.08,rotation:Math.PI},
      {id:'tableCoffee',height:.48*unit,x:-W*.27,z:-L*.07,rotation:0},
      {id:'kitchenCabinet',height:.97*unit,x:W*.15,z:-L*.34,rotation:0},
    ].map(async p=>{
      const asset=await loadInteriorAsset(p.id);if(disposed)return;
      const model=normalizedClone(asset,p.height);model.position.set(p.x,.12,p.z);model.rotation.y=p.rotation;room.add(model);
    }),
  ]).then(()=>{if(disposed)return false;applyPower();return true;}).catch(()=>false);

  function applyPower(){
    for(const state of allocation.devices){
      const d=devices.get(state.id);d.powered=state.powered;
      d.holder.userData.powered=state.powered;d.holder.userData.allocatedKw=state.allocatedKw;
      d.indicator.material.color.setHex(state.powered?0x10d697:0x8c99a5);
      d.halo.visible=state.powered;d.arrow.visible=state.powered;
      d.wire.material.color.setHex(state.powered?0x18b98d:0xc1cbce);
      for(const mat of d.emissive){mat.emissive.setHex(d.id==='lamp'?0xffd36e:d.id==='tv'?0x45bdf5:0x41d6c8);mat.emissiveIntensity=state.powered?(d.id==='lamp'?.32:.16):0;}
    }
    lampLight.intensity=devices.get('lamp').powered?.65:0;
    roomLight.intensity=allocation.poweredCount>0?.35:0;
  }
  function update(flow){allocation=allocateHouseLoads(flow);applyPower();}
  function setPanelAsset(asset){
    if(panelAsset&&panelAsset!==asset)panelAsset.traverse(mesh=>{
      for(const mat of Array.isArray(mesh.material)?mesh.material:mesh.material?[mesh.material]:[])roofMaterials.delete(mat);
    });
    panelAsset=asset;fallbackPanels.visible=!asset;
    if(panelAsset){
      panelAsset.position.y=0;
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
  function setOpen(value){
    opened=Boolean(value);api.houseGroup.visible=opened?false:savedHouseVisible;
    room.visible=opened;roof.visible=opened;
    for(const line of outlines)line.visible=!opened;
    setPanelAsset(panelAsset);
  }
  const localCamera=new T.Vector3(),inverse=new T.Matrix4(),up=new T.Vector3(0,1,0);
  function tick(time){
    if(!opened||disposed)return;
    room.updateMatrixWorld(true);inverse.copy(room.matrixWorld).invert();localCamera.copy(api.camera.position).applyMatrix4(inverse);
    for(const {wall,axis,sign}of walls)wall.visible=localCamera[axis]*sign<=0;
    for(const d of devices.values()){
      if(d.id==='fan'&&d.model&&d.powered)d.model.rotation.y=time*3.8;
      if(!d.powered)continue;
      const phase=(time*.18+HOUSE_LOADS.findIndex(item=>item.id===d.id)*.17)%1;
      d.arrow.position.copy(d.curve.getPointAt(phase));
      d.arrow.quaternion.setFromUnitVectors(up,d.curve.getTangentAt(phase).normalize());
    }
  }
  function dispose(){disposed=true;api.houseGroup.visible=savedHouseVisible;api.renderer.localClippingEnabled=savedClipping;roofMaterials.clear();}
  return {ready,room,roof,entryWorld,setOpen,setPanelAsset,update,tick,dispose,get opened(){return opened;},get roofLift(){return 0;},snapshot:()=>({opened,poweredCount:allocation.poweredCount,total:allocation.total,devices:allocation.devices.map(({id,powered,allocatedKw})=>({id,powered,allocatedKw}))})};
}
