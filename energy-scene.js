import { loadEquipmentAsset, createRoofEquipment, disposeEnergyObjects,energyEquipmentSelection } from './energy-equipment.js';
import { sigenAssembly } from './design-equipment-library.js';
import { createEnergyHouse } from './energy-house.js';
import { ENERGY_CONNECTIONS,energyWiringState } from './energy-wiring.js';
import { createPresentationSite } from './energy-site.js';
import { createHouseCamera } from './energy-camera.js';
import { createEnergyWeather } from './energy-weather.js';

// Equipment and flow graphics. Reuses the designer's roof
// and renderer, with all temporary scene/camera changes restored on exit.
export function createEnergyScene(api, services) {
  const T = api.THREE;
  const group = new T.Group();
  group.name = 'energy-presentation';
  let disposed=false,equipmentRevision=0,equipmentGroup=null,currentEquipment=null,currentBattery=null,lastFlow=null;
  let interior=false,focusDevice=null;
  const originalPanels=[];
  const houseOutlines=[];
  const originalDevicePoints={};
  const scale = Math.max(0.8, Math.max(api.state.houseW, api.state.houseL) / 11);
  const cabinetScale=.55;
  api.houseGroup.updateMatrixWorld(true);
  const angle = api.state.houseAngle * Math.PI / 180;
  const hx = Math.abs(Math.cos(angle)) * api.state.houseW / 2 + Math.abs(Math.sin(angle)) * api.state.houseL / 2;
  const hz = Math.abs(Math.sin(angle)) * api.state.houseW / 2 + Math.abs(Math.cos(angle)) * api.state.houseL / 2;
  const roofY = api.state.wallH + (api.state.roofType === 'bang' ? 0.35 : Math.tan(api.state.roofAngle * Math.PI / 180) * Math.min(api.state.houseW, api.state.houseL) / 2);
  const points = {
    pv: new T.Vector3(0, roofY + 0.4, 0),
    inverter: new T.Vector3(-hx - .8 * scale, 1.10, hz + 0.5 * scale),
    battery: new T.Vector3(-hx - .8 * scale-.65, .65, hz + 1.6 * scale),
    bus: new T.Vector3(-.5 * scale, .86*cabinetScale, hz + 1.9 * scale),
    main: new T.Vector3(-Math.max(.218*api.state.houseW,.96),1.15,api.state.houseL/2+.28).applyMatrix4(api.houseGroup.matrixWorld),
    load: new T.Vector3(0, 1.5, hz - 0.1),
    grid: new T.Vector3(hx + 1.7 * scale, 1.8 * scale, hz + 1.5 * scale),
  };
  points.dc=points.bus.clone().add(new T.Vector3(-.44*cabinetScale,.05*cabinetScale,.32*cabinetScale));
  points.eps=points.bus.clone().add(new T.Vector3(1.5*scale,.08,-.10*scale));
  const ports={
    dcIn:points.dc,
    dcOut:points.bus.clone().add(new T.Vector3(-.20*cabinetScale,.05*cabinetScale,.32*cabinetScale)),
    ac:points.bus.clone().add(new T.Vector3(.24*cabinetScale,-.05*cabinetScale,.32*cabinetScale)),
    grid:points.bus.clone().add(new T.Vector3(.53*cabinetScale,-.25*cabinetScale,.32*cabinetScale)),
    load:points.bus.clone().add(new T.Vector3(.61*cabinetScale,-.50*cabinetScale,.32*cabinetScale)),
    epsIn:points.eps.clone().add(new T.Vector3(-.17*cabinetScale,0,.22*cabinetScale)),
    epsOut:points.eps.clone().add(new T.Vector3(.17*cabinetScale,0,.22*cabinetScale)),
  };
  function setInverterPorts(y,z,width=.397){
    for(const [key,x]of [['invBat',-.30],['invPv',-.10],['invAc',.13],['invEps',.32]])ports[key]=new T.Vector3(originalDevicePoints.inverter.x+x*width,y,z);
  }
  for(const key of ['inverter','battery'])originalDevicePoints[key]=points[key].clone();
  setInverterPorts(.27*scale,points.inverter.z+.40*scale);
  const saved = {
    background: api.scene.background,
    camera: { position: api.camera.position.clone(), target: api.controls.target.clone(), fov: api.camera.fov },
    sunIntensity: services.sun.intensity,
    sunColor: services.sun.color?.clone(),
    sunVisible: services.sunMesh.visible,
    pixelRatio: api.renderer.getPixelRatio?.(),
    toneMapping: api.renderer.toneMapping,
    toneMappingExposure: api.renderer.toneMappingExposure,
    visible: new Map(),
  };
  const hide = object => {
    if (!object || saved.visible.has(object)) return;
    saved.visible.set(object, object.visible);
    object.visible = false;
  };
  for (const object of api.scene.children) {
    if (object.isHemisphereLight || object.isGridHelper || object.type === 'GridHelper' ||
      object.userData.isDesignOverlay ||
      (object.geometry?.type === 'PlaneGeometry' && Math.abs(object.rotation.x) > 1.5)) hide(object);
  }
  hide(api.sunPathGroup());
  hide(services.sunMesh);
  for (const object of api.roofDimGroups()) hide(object);

  const outline = new T.LineBasicMaterial({ color: 0x536d77, transparent: true, opacity: 0.52 });
  const mat = (color, options = {}) => new T.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.08, ...options });
  const cream = mat(0xf5efe2), dark = mat(0x334353), wood = mat(0xc69b66), metal = mat(0x8a9ba1);
  const green = mat(0x1eaa7a, { emissive: 0x075439, emissiveIntensity: 0.2 });
  const red = mat(0xc4574c);
  // Separate outline geometry leaves the roof's shared materials untouched.
  let edgeCount=0;
  api.houseGroup.updateMatrixWorld(true);
  api.houseGroup.traverse(object=>{
    if(object.userData.isDimLine||object.userData.handleType)hide(object);
    if(object.isMesh&&Number.isInteger(object.userData.slotIndex)&&!object.userData.isDisabled)originalPanels.push(object);
    if(!object.isMesh||!object.geometry||edgeCount>=140)return;
    if(Number.isInteger(object.userData.slotIndex))return;
    for(let parent=object;parent;parent=parent.parent)if(!parent.visible)return;
    const line=new T.LineSegments(new T.EdgesGeometry(object.geometry,36),outline);
    line.matrix.copy(object.matrixWorld);line.matrixAutoUpdate=false;
    group.add(line);houseOutlines.push(line);edgeCount++;
  });
  const addMesh = (parent, geometry, material, position, edged = true) => {
    const mesh = new T.Mesh(geometry, material);
    if (position) mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (edged) mesh.add(new T.LineSegments(new T.EdgesGeometry(geometry, 30), outline));
    parent.add(mesh);
    return mesh;
  };
  const box = (parent, dimensions, material, position, edged = true) => addMesh(parent, new T.BoxGeometry(...dimensions), material, position, edged);
  const cyl = (parent, radius, height, material, position) => addMesh(parent, new T.CylinderGeometry(radius, radius, height, 12), material, position);
  const device = key => {
    const node = new T.Group();
    node.userData.energyNode = key;
    node.position.set(points[key].x, 0, points[key].z);
    node.scale.setScalar(scale);
    group.add(node);
    box(node, [1.65, 0.14, 1.15], wood, [0, 0.08, 0]);
    return node;
  };

  const site=createPresentationSite(T,group,api,{hx,hz,scale});

  const inverter = device('inverter');
  inverter.scale.setScalar(.60);
  box(inverter, [1.1, 1.65, 0.58], cream, [0, 0.98, 0]);
  box(inverter, [0.78, 0.48, 0.035], dark, [0, 1.35, 0.311]);
  const wavePoints = [];
  for (let i = 0; i <= 36; i++) wavePoints.push(new T.Vector3(-0.32 + i / 36 * 0.64, 1.35 + Math.sin(i / 36 * Math.PI * 3) * 0.12, 0.34));
  inverter.add(new T.Line(new T.BufferGeometry().setFromPoints(wavePoints), new T.LineBasicMaterial({ color: 0x7ee6aa })));
  for (let i = 0; i < 5; i++) box(inverter, [0.7, 0.035, 0.03], dark, [0, 0.48 + i * 0.09, 0.31], false);
  cyl(inverter, 0.055, 0.15, red, [0.4, 1.9, 0]);

  const battery = device('battery');
  battery.scale.setScalar(.50);
  box(battery, [1.2, 1.0, 0.78], cream, [0, 0.69, 0]);
  box(battery, [1.25, 0.16, 0.82], dark, [0, 1.25, 0]);
  cyl(battery, 0.085, 0.14, red, [-0.38, 1.39, 0]);
  cyl(battery, 0.085, 0.14, dark, [0.38, 1.39, 0]);
  box(battery, [1.0, 0.5, 0.03], dark, [0, 0.78, 0.41]);
  const batteryBars = [];
  for (let i = 0; i < 5; i++) batteryBars.push(box(battery, [0.13, 0.34, 0.04], green.clone(), [-0.36 + i * 0.18, 0.78, 0.44], false));

  const bus = device('bus');
  bus.scale.setScalar(cabinetScale);
  box(bus, [1.5, 1.38, 0.52], cream, [0, 0.86, 0]);
  box(bus, [.64, .6, .035], dark, [.34, 1.02, .28]);
  box(bus, [.57,.6,.035],mat(0xfbe5ae),[-.38,1.02,.28]);
  box(bus, [.035,1.1,.035],metal,[0,.91,.29]);
  for(const x of [-.5,-.27])box(bus,[.14,.3,.09],red,[x,1.02,.35]);
  for (let i = 0; i < 3; i++) {
    box(bus, [0.14, 0.39, 0.08], cream, [.16 + i * .18, 1.02, 0.34]);
    box(bus, [0.08, 0.12, 0.07], green, [.16 + i * .18, 0.97, 0.41]);
  }
  const glyphs={D:[[[0,0],[0,1],[.55,1],[.8,.8],[.8,.2],[.55,0],[0,0]]],C:[[[.8,1],[0,1],[0,0],[.8,0]]],A:[[[0,0],[.4,1],[.8,0]],[[.16,.4],[.64,.4]]],E:[[[.8,1],[0,1],[0,0],[.8,0]],[[0,.5],[.65,.5]]],P:[[[0,0],[0,1],[.8,1],[.8,.5],[0,.5]]],S:[[[.8,1],[0,1],[0,.5],[.8,.5],[.8,0],[0,0]]]};
  function label(parent,text,x,y,z,height,color){
    const vertices=[];[...text].forEach((letter,index)=>{for(const path of glyphs[letter])for(let j=1;j<path.length;j++)for(const p of [path[j-1],path[j]])vertices.push(x+index*height*1.15+p[0]*height,y+p[1]*height,z);});
    parent.add(new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vertices,3)),new T.LineBasicMaterial({color})));
  }
  for(const [text,x,color]of [['DC',-.59,0x966522],['AC',.13,0x24705b]]){
    const vertices=[];[...text].forEach((letter,index)=>{for(const path of glyphs[letter])for(let j=1;j<path.length;j++)for(const p of [path[j-1],path[j]])vertices.push(x+index*.21+p[0]*.17,1.49+p[1]*.2,.285);});
    bus.add(new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vertices,3)),new T.LineBasicMaterial({color})));
  }

  // EPS has a separate protected load board. It never joins the GRID bus.
  const epsBoard=new T.Group();epsBoard.name='energy-eps-board';epsBoard.userData.energyNode='load';
  epsBoard.position.set(points.eps.x,.20,points.eps.z);epsBoard.scale.setScalar(cabinetScale);group.add(epsBoard);
  box(epsBoard,[.83,1.05,.38],cream,[0,.65,0]);
  for(const x of [-.18,.18])box(epsBoard,[.18,.34,.08],green,[x,.85,.23]);
  label(epsBoard,'EPS',-.29,1.23,.20,.18,0x247f78);
  const mainBoard=new T.Group();mainBoard.name='energy-house-main-board';mainBoard.userData.energyNode='main';
  mainBoard.position.copy(points.main);mainBoard.quaternion.setFromRotationMatrix(api.houseGroup.matrixWorld);group.add(mainBoard);
  box(mainBoard,[.48,.64,.20],cream,[0,0,-.12]);box(mainBoard,[.35,.34,.025],dark,[0,0,-.005]);
  for(const x of [-.11,0,.11])box(mainBoard,[.07,.20,.03],green,[x,0,.017]);
  label(mainBoard,'AC',-.17,.39,-.015,.15,0x24705b);
  const batteryBreaker=new T.Group();batteryBreaker.name='energy-battery-dc-isolator';batteryBreaker.userData.energyNode='battery';group.add(batteryBreaker);
  box(batteryBreaker,[.20,.26,.15],cream,[0,.44,0]);
  box(batteryBreaker,[.08,.12,.035],red,[0,.48,.09]);
  label(batteryBreaker,'DC',-.08,.61,.08,.07,0x75538b);
  const bmsLine=new T.Line(new T.BufferGeometry(),new T.LineDashedMaterial({color:0x526d77,dashSize:.16*scale,gapSize:.11*scale}));
  bmsLine.name='energy-battery-bms';bmsLine.userData.energyNode='battery';bmsLine.visible=false;group.add(bmsLine);

  const pole = device('grid');
  cyl(pole, 0.12, 3.1, metal, [0, 1.7, 0]);
  box(pole, [1.7, 0.14, 0.14], dark, [0, 2.85, 0]);
  for (const x of [-0.65, 0.65]) {
    cyl(pole, 0.1, 0.25, cream, [x, 3.03, 0]);
    const cable = new T.CatmullRomCurve3([new T.Vector3(x, 3.14, 0), new T.Vector3(x + 0.8, 2.9, -0.4), new T.Vector3(x + 1.7, 3.12, -0.8)]);
    addMesh(pole, new T.TubeGeometry(cable, 20, 0.025, 5, false), dark, null, false);
  }
  box(pole, [0.54, 0.65, 0.35], cream, [0, 1.9, 0.07]);
  const gridLamp = addMesh(pole, new T.SphereGeometry(0.11, 12, 10), green.clone(), [0, 1.98, 0.29], false);

  const house=createEnergyHouse(api,group,{originalPanels,outlines:houseOutlines});
  const pvLabelPoint=points.pv.clone(),loadLabelPoint=points.load.clone();
  let rearPanel=null;
  // Replace the editor's daylight fill only for the duration of the presentation.
  const fillLight=new T.HemisphereLight(0xffffff,0xe6f0e3,.28);fillLight.name='energy-fill-light';group.add(fillLight);
  const frontLight=new T.DirectionalLight(0xfffcf4,.42);frontLight.name='energy-front-light';frontLight.position.set(-12,14,18);group.add(frontLight);
  const ambientLight=new T.AmbientLight(0xffffff,.10);ambientLight.name='energy-ambient-light';group.add(ambientLight);
  const roomScale=Math.min(1.14,(api.state.houseW-.4)/6.85,(api.state.houseL-.44)/7.5);
  const warmLights=['tv','fridge','washer'].map(id=>{
    const lamp=new T.PointLight(0xffac52,0,5.65*roomScale,1.75);
    lamp.name='energy-house-warm-'+id;
    lamp.position.copy(house.appliancePoint(id)).applyMatrix4(api.houseGroup.matrixWorld.clone().invert());
    lamp.position.y=Math.min(api.state.wallH-.22,2.25*roomScale);
    lamp.position.z+=roomScale*.88;
    lamp.position.x-=id==='tv'?roomScale*.14:roomScale*1.02;
    house.room.add(lamp);
    return lamp;
  });
  const weatherArt=createEnergyWeather(T,group,api.camera);
  // At browser zoom below 100% the CSS canvas can be larger than the
  // drawing buffer. Maintain crisp line work, within a practical pixel budget.
  function adjustResolution(){
    if(!saved.pixelRatio||!api.renderer.setPixelRatio)return;
    const {clientWidth:w,clientHeight:h}=api.renderer.domElement;
    const ratio=Math.max(saved.pixelRatio,Math.min(1,Math.sqrt(2400000/(w*h||1))));
    if(Math.abs(ratio-api.renderer.getPixelRatio())>.01)api.renderer.setPixelRatio(ratio);
  }
  api.renderer.toneMapping=T.ACESFilmicToneMapping;
  api.renderer.toneMappingExposure=.95;

  // The PV home run stays outside the panel footprint, along the rear fascia,
  // then descends on the house corner before entering the DC compartment.
  const houseMatrix=api.houseGroup.matrixWorld.clone(),inverseHouse=houseMatrix.clone().invert();
  const over=api.roofOverhang?.()??.4;
  let rearZ=Infinity;
  let backZ=-api.state.houseL/2-over-.10,leftX=-api.state.houseW/2-over-.10,rightX=api.state.houseW/2+over+.10;
  for(const panel of originalPanels){
    const center=panel.getWorldPosition(new T.Vector3()).applyMatrix4(inverseHouse);
    if(center.z<rearZ){rearZ=center.z;rearPanel=center.applyMatrix4(houseMatrix);}
    panel.geometry.computeBoundingBox();
    const b=panel.geometry.boundingBox;
    for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
      const p=new T.Vector3(x,y,z).applyMatrix4(panel.matrixWorld).applyMatrix4(inverseHouse);
      backZ=Math.min(backZ,p.z-.16);leftX=Math.min(leftX,p.x-.16);rightX=Math.max(rightX,p.x+.16);
    }
  }
  const roofMeshes=(api.getSlopes?.()||[]).map(s=>s.mesh).filter(Boolean);
  const downRay=new T.Raycaster(),downDirection=new T.Vector3(0,-1,0);
  function edgePoint(x){
    const sampleX=Math.max(-api.state.houseW/2-over+.025,Math.min(api.state.houseW/2+over-.025,x));
    const sample=new T.Vector3(sampleX,roofY+15,-api.state.houseL/2-over+.04).applyMatrix4(houseMatrix);
    downRay.set(sample,downDirection);const hit=downRay.intersectObjects(roofMeshes,false)[0];
    const y=hit?hit.point.y+.13:api.state.wallH+.13;
    const result=new T.Vector3(x,0,backZ).applyMatrix4(houseMatrix);result.y=y;return result;
  }
  // Use the rear corner furthest from the inverter/battery bay; rotating the
  // surveyed house must not put the downpipe through a freestanding device.
  const side=edgePoint(leftX).distanceToSquared(points.inverter)>edgePoint(rightX).distanceToSquared(points.inverter)?-1:1;
  const fascia=[edgePoint(side*api.state.houseW*.18),edgePoint(side*api.state.houseW*.34),edgePoint(side*api.state.houseW/2),edgePoint(side<0?leftX:rightX)];
  const pvEdgeJunction=box(group,[.3,.12,.22],cream,fascia[0].toArray());
  pvEdgeJunction.name='PV_edge_junction';pvEdgeJunction.userData.energyNode='pv';pvEdgeJunction.castShadow=false;
  const corner=fascia.at(-1).clone();
  function makeCurve(points){
    const path=new T.CurvePath();
    for(let i=1;i<points.length;i++)if(points[i].distanceToSquared(points[i-1])>1e-10)path.add(new T.LineCurve3(points[i-1],points[i]));
    return path;
  }
  const flowDefinitions = ENERGY_CONNECTIONS;
  const wireRadius=.019;
  const wires = [];
  function routeFor(def){
    const a=points[def.from],b=points[def.to],v=(x,y,z)=>new T.Vector3(x,y,z);
    if(def.id==='pv'){
      const end=ports.dcIn,y=.24*scale,escapeX=corner.x<0?-hx-.25*scale:hx+.6*scale,laneZ=hz+.75*scale;
      return[...fascia.map(p=>p.clone()),v(corner.x,y,corner.z),v(escapeX,y,corner.z),v(escapeX,y,laneZ),v(end.x,y,laneZ),v(end.x,y,end.z),end];
    }
    if(def.id==='dc'){
      const start=ports.dcOut,end=ports.invPv,y=.30*scale,laneZ=hz+1.25*scale;
      const approachX=currentEquipment==='sigen-neo-ec'?points.inverter.x+.55:end.x;
      return[start,v(start.x,y,start.z),v(start.x,y,laneZ),v(approachX,y,laneZ),v(approachX,y,end.z),v(approachX,end.y,end.z),end];
    }
    if(def.id==='ac'||def.id==='eps'){
      const start=ports[def.id==='ac'?'invAc':'invEps'],end=ports[def.id==='ac'?'ac':'epsIn'];
      const y=(def.id==='ac'?.36:.42)*scale,laneZ=hz+(def.id==='ac'?1.75:2.25)*scale;
      return[start,v(start.x,y,start.z),v(start.x,y,laneZ),v(end.x,y,laneZ),v(end.x,y,end.z),end];
    }
    if(def.id==='load'||def.id==='eps-load'){
      const start=ports[def.id==='load'?'load':'epsOut'],y=.12*scale,laneZ=hz+.35*scale;
      const normal=new T.Vector3(0,0,1).transformDirection(houseMatrix),path=[start,v(start.x,y,start.z),v(start.x,y,laneZ)];
      if(Math.abs(normal.x)>Math.abs(normal.z)){
        const sideX=Math.sign(normal.x)*(hx+.25*scale);path.push(v(sideX,y,laneZ),v(sideX,y,b.z),v(b.x,y,b.z));
      }else if(normal.z<0){
        const sideX=(b.x<0?-1:1)*(hx+.25*scale),rear=-hz-.25*scale;path.push(v(sideX,y,laneZ),v(sideX,y,rear),v(b.x,y,rear),v(b.x,y,b.z));
      }else path.push(v(b.x,y,laneZ),v(b.x,y,b.z));
      return[...path,b];
    }
    if(def.id==='house-load'){
      const start=a.clone().applyMatrix4(inverseHouse),end=b.clone().applyMatrix4(inverseHouse);
      return[a,v(start.x,.17,start.z).applyMatrix4(houseMatrix),v(end.x,.17,start.z).applyMatrix4(houseMatrix),v(end.x,.17,end.z).applyMatrix4(houseMatrix),b];
    }
    if(def.id==='grid'){
      const start=ports.grid,y=.18*scale,laneZ=hz+3.75*scale;
      return[start,v(start.x,y,start.z),v(start.x,y,laneZ),v(b.x,y,laneZ),v(b.x,y,b.z),b];
    }
    if(def.id==='battery'){
      const start=ports.invBat;
      if(currentEquipment==='sigen-neo-ec'){
        const frontZ=originalDevicePoints.inverter.z+.22;
        return[start,v(start.x,start.y,frontZ),v(b.x,start.y,frontZ),v(b.x,b.y,frontZ),b];
      }
      // DC BAT through its own isolator; no connection to PV DC or AC boards.
      const y=.48,sideX=currentBattery==='solax-ld160'?b.x-.28:b.x-.42;
      const laneZ=start.z+.32,topY=currentBattery==='solax-ld160'?b.y+.12:b.y;
      return[start,v(start.x,y,start.z),v(start.x,y,laneZ),v(sideX,y,laneZ),v(sideX,y,b.z),v(sideX,topY,b.z),v(b.x,topY,b.z),b];
    }
    return[a,b];
  }
  function refreshAuxiliaryWiring(){
    const path=routeFor({id:'battery',from:'inverter',to:'battery'}),side=path[4];
    batteryBreaker.position.set(side.x,0,(path[3].z+path[4].z)/2);
    const bms=path.map(p=>p.clone().add(new T.Vector3(.13*scale,.08*scale,0)));
    bmsLine.geometry.dispose();bmsLine.geometry=new T.BufferGeometry().setFromPoints(bms);bmsLine.computeLineDistances();
  }
  for (const def of flowDefinitions) {
    const curve = makeCurve(routeFor(def));
    const material = mat(def.color);
    const tube=addMesh(group, new T.TubeGeometry(curve, 64, wireRadius, 7, false), material, null, false);
    const arrows = [];
    for (let i = 0; i < 4; i++) arrows.push(addMesh(group, new T.ConeGeometry(.052,.157,7), new T.MeshBasicMaterial({ color: 0xffffff }), null, false));
    wires.push({ ...def, curve, tube, material, arrows, power: 0 });
  }
  refreshAuxiliaryWiring();

  async function setEquipment(inverterId,panelId,batteryId){
    const selection=energyEquipmentSelection(inverterId,batteryId);
    ({inverterId,batteryId}=selection);
    const revision=++equipmentRevision;
    const integrated=selection.sigen;
    const [assets,panelAsset]=await Promise.all([Promise.all(selection.componentIds.map(loadEquipmentAsset)),panelId?loadEquipmentAsset(panelId):null]);
    if(disposed||revision!==equipmentRevision)return false;
    const replacement=new T.Group();replacement.name='energy-library-equipment';
    let deviceRoot;
    if(integrated){
      deviceRoot=new T.Group();deviceRoot.name='energy-sigen-assembly';
      const parts=sigenAssembly({includeBattery:selection.hasBattery,x:0,y:0,idFactory:()=>''});
      for(const part of parts){
        const model=assets[selection.componentIds.indexOf(part.assetId)].clone(true);
        model.position.set(part.x+part.width/2-.4,part.y,part.depth/2-.1175);
        model.userData.energyNode=part.kind==='battery'?'battery':'inverter';deviceRoot.add(model);
      }
    }else deviceRoot=assets[0].clone(true);
    const magnification=1;
    deviceRoot.position.set(originalDevicePoints.inverter.x,integrated?.05:.85,originalDevicePoints.inverter.z);
    deviceRoot.userData.energyNode='inverter';
    deviceRoot.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
    replacement.add(deviceRoot);
    if(integrated){
      const bat=deviceRoot.getObjectByName('sigen-neo-bat');
      if(bat)bat.userData.energyNode='battery';
      box(replacement,[.9,.05,.42],wood.clone(),[originalDevicePoints.inverter.x,.025,originalDevicePoints.inverter.z]);
    }else{
      box(replacement,[.65,.05,.45],wood.clone(),[originalDevicePoints.inverter.x,.025,originalDevicePoints.inverter.z]);
      for(const x of [-.24,.24])box(replacement,[.025,1.55,.025],metal,[deviceRoot.position.x+x,.80,deviceRoot.position.z-.18]);
      box(replacement,[.53,.025,.025],metal,[deviceRoot.position.x,1.20,deviceRoot.position.z-.18]);
    }
    let batteryRoot=null;
    if(!integrated&&batteryId==='solax-ld160'){
      batteryRoot=assets[selection.componentIds.indexOf(batteryId)].clone(true);batteryRoot.name='energy-battery-solax-ld160';
      batteryRoot.scale.setScalar(magnification);
      batteryRoot.position.set(originalDevicePoints.battery.x,.05,originalDevicePoints.battery.z);
      batteryRoot.userData.energyNode='battery';
      batteryRoot.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=true;mesh.receiveShadow=true;}});
      replacement.add(batteryRoot);
      box(replacement,[.48,.05,.41],wood.clone(),[batteryRoot.position.x,.025,batteryRoot.position.z]);
    }
    const roofAsset=panelAsset?createRoofEquipment(T,panelAsset,originalPanels,panelId):null;
    if(roofAsset)replacement.add(roofAsset);
    if(equipmentGroup){group.remove(equipmentGroup);disposeEnergyObjects(equipmentGroup);}
    equipmentGroup=replacement;group.add(replacement);currentEquipment=inverterId;currentBattery=batteryId;
    house.setPanelAsset(roofAsset);
    inverter.visible=false;battery.visible=!integrated&&batteryId==='generic';
    for(const original of originalPanels){
      if(!saved.visible.has(original))saved.visible.set(original,original.visible);
      original.visible=panelId?false:saved.visible.get(original);
    }
    points.inverter.copy(originalDevicePoints.inverter);points.battery.copy(originalDevicePoints.battery);
    if(integrated){
      points.inverter.set(deviceRoot.position.x,deviceRoot.position.y+.05+(selection.hasBattery?.295:0)+.20,deviceRoot.position.z+.15);
      points.battery.set(deviceRoot.position.x,deviceRoot.position.y+.21,deviceRoot.position.z+.15);
    }else points.inverter.y=deviceRoot.position.y+(inverterId==='solax-x3-neo-lv'?.42:.29);
    const width=integrated?.8:inverterId==='solax-x3-neo-lv'?.52:.397,depth=integrated?.235:inverterId==='solax-x3-neo-lv'?.276:.201;
    setInverterPorts(deviceRoot.position.y+(integrated?.05+(selection.hasBattery?.295:0)+.08:.015),deviceRoot.position.z+depth/2+.03,width);
    if(batteryRoot){
      batteryRoot.updateMatrixWorld(true);
      const terminal=batteryRoot.getObjectByName('BAT_positive_metal_lip');
      if(terminal)terminal.getWorldPosition(points.battery);
      else points.battery.set(batteryRoot.position.x-.112,batteryRoot.position.y+.952,batteryRoot.position.z+.025);
    }
    for(const wire of wires){
      wire.curve=makeCurve(routeFor(wire));
      wire.tube.geometry.dispose();wire.tube.geometry=new T.TubeGeometry(wire.curve,64,wireRadius,7,false);
    }
    refreshAuxiliaryWiring();
    batteryBreaker.visible=!integrated&&selection.hasBattery;bmsLine.visible=!integrated&&batteryId==='solax-ld160';
    if(lastFlow)update(lastFlow);
    else syncView();
    return true;
  }

  const storedDimensions = () => {
    for (const object of api.roofDimGroups()) {
      if (!saved.visible.has(object)) saved.visible.set(object, object.visible);
      object.visible = false;
    }
  };
  api.scene.add(group);
  api.scene.background = new T.Color(0xf7faf3);
  services.resize();

  const framing=createHouseCamera(api,house,{hx,hz,scale,roofY,points});
  function fit(keepBearing=false){
    adjustResolution();
    framing.fit(interior,focusDevice,keepBearing);
  }
  const external=[inverter,battery,bus,epsBoard,mainBoard,batteryBreaker,bmsLine,pole,pvEdgeJunction,...wires.flatMap(w=>[w.tube,...w.arrows])];
  const serviceGroup=new T.Group();serviceGroup.name='energy-service-area';group.add(serviceGroup);
  for (const item of external)serviceGroup.add(item);
  function syncView(){
    house.setInteriorView(interior,focusDevice);
    weatherArt.root.visible=!focusDevice;
    serviceGroup.visible=!interior;
    if(equipmentGroup)equipmentGroup.visible=!interior;
    if(!lastFlow)return;
    const {weather,nightRain,gridAvailable}=lastFlow.config;
    const lit=house.snapshot().devices.some(d=>d.id==='lamp'&&d.powered);
    const raining=weather==='rain'||nightRain;
    site.update({weather,lit,raining,open:house.opened,interior});
    // These pools of warm light are all on the illustrated lighting circuit.
    const warmth=lit?({night:7.6,rain:3.5,cloud:1.8,sun:.68}[weather])*roomScale**2:0;
    warmLights.forEach((light,i)=>{light.intensity=warmth*[1,.94,.61][i];});
    gridLamp.material.emissive.setHex(gridAvailable?0x20f59e:0xff4333);
    gridLamp.material.emissiveIntensity=gridAvailable?1.2:1.6;
  }
  fit();

  function update(flow) {
    lastFlow=flow;
    const wiring=energyWiringState(flow),values=wiring.powers;
    if(currentBattery==='none')wiring.visible.delete('battery');
    house.update(flow);
    epsBoard.visible=wiring.hybrid;
    batteryBreaker.visible=wiring.visible.has('battery')&&currentEquipment!=='sigen-neo-ec';
    bmsLine.visible=batteryBreaker.visible&&currentBattery==='solax-ld160';
    for (const wire of wires) {
      wire.power = values[wire.id];
      wire.tube.visible=wiring.visible.has(wire.id);
      wire.material.color.setHex(Math.abs(wire.power) > 1e-8 ? wire.color : 0xa5a8a3);
      wire.material.emissive.setHex(wire.color);
      wire.material.emissiveIntensity=Math.abs(wire.power)>1e-8?(flow.config.weather==='night'?.97:.28):0;
      for (const arrow of wire.arrows) arrow.visible = wire.tube.visible&&Math.abs(wire.power) > 1e-8;
    }
    for (let i = 0; i < batteryBars.length; i++) {
      const active = flow.config.batteryEnabled && flow.config.topology === 'hybrid' && flow.config.batterySoc > i * 20;
      batteryBars[i].material.color.setHex(active ? 0x36bd88 : 0x69747c);
      batteryBars[i].material.emissiveIntensity = active ? 0.25 : 0;
    }
    gridLamp.material.color.setHex(flow.config.gridAvailable ? 0x36bd88 : 0xd56655);
    const night = flow.config.weather === 'night';
    const rain=flow.config.weather==='rain',cloudy=flow.config.weather==='cloud';
    weatherArt.update(flow.config.weather,flow.config);
    api.scene.background.setHex(night?0x101e36:rain?0x9bb3be:cloudy?0xd9e4e8:0xf4efde);
    services.sun.color?.setHex(night?0x9bbfff:rain?0xb0d3f7:cloudy?0xe3f0ff:0xffeed2);
    services.sun.intensity=night?.51:rain?.84:cloudy?1.28:1.76;
    fillLight.color.setHex(night?0x799eee:rain?0xbdd9ff:0xf4faff);
    fillLight.groundColor.setHex(night?0x586590:rain?0x8e9ba6:0xe8cfb0);
    fillLight.intensity=night?.55:rain?1.10:1.13;
    frontLight.color.setHex(night?0x7eafff:rain?0xcce1ff:0xfff7e5);
    frontLight.intensity=night?.29:rain?.49:.58;
    ambientLight.intensity=night?.026:.085;
    syncView();
  }

  function setView(view,device=null){
    const open=view!=='closed';
    interior=view==='interior';
    focusDevice=interior&&house.appliancePoint(device)?device:null;
    const changed=open!==house.opened;
    if(changed)house.setOpen(open);
    syncView();
    if(!changed){fit();return;}
    pvEdgeJunction.position.copy(fascia[0]).y+=house.roofLift;
    points.pv.copy(open&&rearPanel?rearPanel:pvLabelPoint).y+=house.roofLift;
    points.load.copy(open?house.entryWorld:loadLabelPoint);
    for(const wire of wires){wire.curve=makeCurve(routeFor(wire));wire.tube.geometry.dispose();wire.tube.geometry=new T.TubeGeometry(wire.curve,64,wireRadius,7,false);}
    fit();
  }

  function setHouseOpen(open){setView(open?'open':'closed');}

  let motionTime = 0, lastTime = null;
  const up = new T.Vector3(0, 1, 0);
  const direction = new T.Vector3();
  function tick(time, moving) {
    storedDimensions();
    if (lastTime !== null && moving && !document.hidden) motionTime += Math.min(80, time - lastTime) / 1000;
    lastTime = time;
    house.tick(motionTime);
    weatherArt.tick(motionTime);
    site.tick(motionTime);
    for (const wire of wires) {
      if (Math.abs(wire.power) < 1e-8) continue;
      for (let i = 0; i < wire.arrows.length; i++) {
        const phase = (i / wire.arrows.length + motionTime * 0.12) % 1;
        const t = wire.power > 0 ? phase : 1 - phase;
        wire.arrows[i].position.copy(wire.curve.getPointAt(t));
        direction.copy(wire.curve.getTangentAt(t)).multiplyScalar(wire.power > 0 ? 1 : -1).normalize();
        wire.arrows[i].quaternion.setFromUnitVectors(up, direction);
      }
    }
  }

  const raycaster = new T.Raycaster();
  function pick(clientX, clientY) {
    const rect = api.renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new T.Vector2((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1), api.camera);
    for (const hit of raycaster.intersectObjects(group.children, true)) {
      let hidden=false;for(let ancestor=hit.object;ancestor;ancestor=ancestor.parent)if(!ancestor.visible){hidden=true;break;}
      if(hidden)continue;
      const materials=Array.isArray(hit.object.material)?hit.object.material:[hit.object.material];
      if(materials.some(mat=>mat?.clippingPlanes?.some(plane=>plane.distanceToPoint(hit.point)<0)))continue;
      let object = hit.object;
      while (object && object !== group) {
        if (object.userData.applianceId) return object.userData.applianceId;
        if (object.userData.energyNode) return object.userData.energyNode;
        object = object.parent;
      }
    }
    return null;
  }
  const projected = new T.Vector3();
  function project(key) {
    projected.copy(points[key]);
    projected.y += key === 'grid' ? 1.65 * scale : key === 'pv' ? 0.5 : key==='main'?.45:currentEquipment==='sigen-neo-ec'&&['inverter','battery'].includes(key) ? .15 : .35;
    projected.project(api.camera);
    return { x: projected.x, y: projected.y, visible: projected.z > -1 && projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05 };
  }
  function dispose() {
    disposed=true;equipmentRevision++;
    house.dispose();
    api.scene.remove(group);
    disposeEnergyObjects(group);
    for (const [object, visible] of saved.visible) object.visible = visible;
    api.scene.background = saved.background;
    framing.restore();
    services.sun.intensity = saved.sunIntensity;
    if(saved.sunColor)services.sun.color.copy(saved.sunColor);
    if(saved.pixelRatio&&api.renderer.getPixelRatio()!==saved.pixelRatio)api.renderer.setPixelRatio(saved.pixelRatio);
    services.sunMesh.visible = saved.sunVisible;
    api.renderer.toneMapping=saved.toneMapping;
    api.renderer.toneMappingExposure=saved.toneMappingExposure;
    api.camera.fov = saved.camera.fov;
    api.controls.dispatchEvent({ type: 'start' });
    api.camera.position.copy(saved.camera.position);
    api.controls.target.copy(saved.camera.target);
    api.controls.update();
    api.camera.updateProjectionMatrix();
  }
  return { update, tick, fit, pick, project, setEquipment, setHouseOpen, setView, houseReady:house.ready, houseSnapshot:house.snapshot, wirePaths:()=>wires.map(wire=>({id:wire.id,from:wire.from,to:wire.to,visible:wire.tube.visible,power:wire.power,points:routeFor(wire).map(p=>p.toArray())})), dispose, group };
}
