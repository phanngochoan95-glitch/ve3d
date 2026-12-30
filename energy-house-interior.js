// A furnished example within the surveyed envelope. Everything is built in
// house-local metres. This geometry is for presentation only.
const FLOOR = .12;
const clay = 0xc97350, oak = 0xc28c5b, ash = 0xf3dfbd, walnut = 0x865139;
const porcelain = 0xf5efde, sage = 0x528880, ink = 0x273c45, brass = 0xe0ac62;

export function createHouseInterior(T, room, {width: W, length: L, height: H}) {
  const walls = [];
  // The minimum envelope is 4 × 4 m. Scale the illustrative furniture as one
  // set, keeping walkways and headroom, never the surveyed walls or PV.
  const s = Math.min(1.14, (W - .40) / 6.85, (L - .44) / 7.5, (H - FLOOR) / 2.22);
  const livingX = -.235 * W, serviceX = .245 * W;
  const tvZ = -.191 * L, sofaZ = Math.min(.19 * L, tvZ + 3.78 * s);
  const kitchenZ = -.215 * L, washZ = .105 * L;
  const entries = {
    lamp: {x: livingX - 1.335 * s, y: FLOOR, z: sofaZ - .03 * s, height: 1.55 * s},
    tv: {x: livingX, y: FLOOR + .51 * s, z: tvZ + .025 * s, height: .75 * s},
    fridge: {x: serviceX + 1.045 * s, y: FLOOR, z: kitchenZ + .055 * s, height: 1.80 * s},
    washer: {x: serviceX + .925 * s, y: FLOOR, z: washZ, height: .87 * s},
    fan: {x: livingX + .68 * s, y: H - .50 * s, z: tvZ + 1.015 * s, height: .42 * s},
  };

  const materials = {
    matte: new T.MeshStandardMaterial({roughness:.85, metalness:.012}),
    glass: new T.MeshStandardMaterial({roughness:.22, metalness:.13, transparent:true, opacity:.56, depthWrite:false}),
    ink: new T.LineBasicMaterial({color:0x273a42, transparent:true, opacity:.52, depthWrite:false}),
    shadow: new T.MeshBasicMaterial({color:0x352817, transparent:true, opacity:.13, depthWrite:false}),
    light: new T.MeshStandardMaterial({color:0xffefce, emissive:0xffbf64, emissiveIntensity:0, roughness:.62}),
  };
  const shapes = {
    box: new T.BoxGeometry(1,1,1),
    cylinder: new T.CylinderGeometry(.5,.5,1,18),
    sphere: new T.SphereGeometry(.5,12,8),
    pot: new T.CylinderGeometry(.5,.36,1,16),
  };
  const edgeVertices = new T.EdgesGeometry(shapes.box);
  const edges = edgeVertices.getAttribute('position');
  const matrix = new T.Matrix4(), rotation = new T.Quaternion(), angles = new T.Euler();
  const point = new T.Vector3(), extent = new T.Vector3(), tint = new T.Color();
  // Batch static pieces by geometry and material. Hundreds of planks, books,
  // slats, handles and leaves are a handful of draws per independently cut wall.
  function batch(parent, name, offset=[0,0,0], scale=1) {
    const root = new T.Group(), buckets = new Map(), contours = [];
    root.name = name; root.position.set(...offset); root.scale.setScalar(scale); parent.add(root);
    function part(shape, color, x,y,z, w,h,d, rot=null, style='matte', edged=false) {
      if (Math.min(w,h,d) <= 0) return;
      const key = shape + '-' + style;
      if (!buckets.has(key)) buckets.set(key, {shape,style,list:[]});
      if (rot) rotation.setFromEuler(angles.set(...rot)); else rotation.identity();
      matrix.compose(point.set(x,y,z), rotation, extent.set(w,h,d));
      buckets.get(key).list.push({matrix:matrix.clone(),color});
      if (edged) for (let i=0;i<edges.count;i++) {
        point.fromBufferAttribute(edges,i).applyMatrix4(matrix);
        contours.push(point.x,point.y,point.z);
      }
    }
    const box = (color,x,y,z,w,h,d,edged=false) => part('box',color,x,y,z,w,h,d,null,'matte',edged);
    const cyl = (color,x,y,z,w,h,d=w,rot=null) => part('cylinder',color,x,y,z,w,h,d,rot);
    const shade = (x,z,w,d,y=.002) => part('cylinder',0xffffff,x,y,z,w,.001,d,null,'shadow');
    function finish() {
      for (const {shape,style,list} of buckets.values()) {
        const mesh = new T.InstancedMesh(shapes[shape],materials[style],list.length);
        mesh.name = name + '-' + shape + '-' + style;
        list.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix); mesh.setColorAt(i,tint.setHex(color));});
        mesh.receiveShadow = style==='matte';
        mesh.castShadow = style==='matte' && !name.startsWith('cutaway-wall') && name!=='house-floors';
        root.add(mesh);
      }
      if (contours.length) {
        const geometry = new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(contours,3));
        const strokes = new T.LineSegments(geometry,materials.ink);
        strokes.name = name+'-contours'; root.add(strokes);
      }
    }
    return {root,part,box,cyl,shade,finish};
  }

  function planter(set, x,y,z, size) {
    const {part,cyl} = set;
    part('pot',clay,x,y+.155*size,z,.39*size,.31*size,.39*size);
    cyl(walnut,x,y+.31*size,z,.365*size,.013*size);
    for(let i=0;i<9;i++){
      const a=i*2.4, t=i%3, r=(.08+.039*t)*size;
      part('sphere',[0x3a7560,0x609463,0x89b362][t],x+Math.sin(a)*r,y+(.52-.025*t)*size,z+Math.cos(a)*r,
        .12*size,(.52-.054*t)*size,.092*size,[.33+t*.29,a,0]);
    }
  }

  // The two floor finishes meet at the central circulation lane.
  const ground = batch(room,'house-floors');
  const {box:floor} = ground;
  floor(0x8a6850,0,.015,0,W,.142,L,true);
  floor(0x9d805f,0,.095,0,W,.034,L);
  const planks = Math.min(36,Math.max(9,Math.ceil(L/.35)));
  for(let i=0;i<planks;i++) {
    const dz=L/planks, z=(i+.5)*dz-L/2;
    const seam=-W*(.19+((i*7)%13)/100);
    for(const [a,b] of [[-W/2,seam],[seam,.023*W]]) {
      floor([0xcf9d71,0xe2b68b,0xd4a379,0xe0b083][(i+(a===seam?1:0))%4],(a+b)/2,.115,z,b-a-.008,.01,dz-.009);
    }
  }
  const cols=Math.ceil(.477*W/.66), rows=Math.ceil(L/.66);
  for(let x=0;x<cols;x++)for(let z=0;z<rows;z++){
    const dx=.477*W/cols,dz=L/rows;
    floor((x+z)%2?0xdedfd1:0xe7e4d7,.023*W+dx*(x+.5),.115,-L/2+dz*(z+.5),dx-.012,.01,dz-.012);
  }
  floor(0xa5754b, .023*W,.12,0,.052,.012,L);
  // Low exposed sills also give the viewer a clean cut line at the front.
  for(const side of [-1,1]) {
    floor(ash,side*(W/2-.073),.165,0,.14,.09,L,true);
    floor(ash,0,.165,side*(L/2-.073),W-.29,.09,.14,true);
  }
  ground.finish();

  function wall(axis,sign) {
    const span = axis==='x'?L-.31:W;
    const h=H-FLOOR, lintel = Math.min(h*.82,2.28), sill = lintel*.38;
    const x=axis==='x'?sign*(W/2-.075):0, z=axis==='z'?sign*(L/2-.075):0;
    const turn = axis==='x'?-sign*Math.PI/2:sign===1?Math.PI:0;
    const plaster = axis==='x'?0xf1e6cf:0xece6d8;
    // The real lintel mesh is the visibility parent so the glass, frame,
    // handle, curtains and sill disappear together as the viewer orbits.
    const cap = new T.Mesh(new T.BoxGeometry(span,h-lintel,.15),new T.MeshStandardMaterial({color:plaster,roughness:.92}));
    cap.name = 'cutaway-wall-'+axis+'-'+sign;
    cap.position.set(x,H-(h-lintel)/2,z); cap.rotation.y=turn; cap.receiveShadow=true;
    room.add(cap); walls.push({wall:cap,axis,sign});
    const set = batch(cap,cap.name+'-trim',[0,FLOOR-cap.position.y,0]);
    const {box,part,cyl} = set;
    const opening = Math.min(1.12,span*.21);
    const door = sign===1 || axis==='z';
    const w = Math.min(3.25,span*(door?.41:.57)), cx=door?-span*.165:0;
    const left=cx-w/2,right=cx+w/2, dx=span*.282, a=dx-opening/2,b=dx+opening/2;
    const solid = (u,v) => {
      box(plaster,(u+v)/2,lintel/2,0,v-u,lintel,.15);
      box(walnut,(u+v)/2,.061,.09,v-u,.122,.034);
    };
    solid(-span/2,left); solid(right,door?a:span/2); if(door)solid(b,span/2);
    box(plaster,cx,sill/2,0,w,sill,.15);
    box(walnut,cx,.061,.09,w,.122,.034);
    box(0xacbed0,0,h-.019,0,span,.038,.155,true);
    box(ash,0,lintel+.03,.085,span,.06,.059);
    // Window opening, translucent glass, timber reveal and divided lights.
    const ph=lintel-sill;
    part('box',0x87b2bc,cx,sill+ph/2,0,w-.032,ph-.05,.018,null,'glass');
    for(const v of [sill,lintel]) box(ink,cx,v,.016,w,.067,.143,true);
    for(const u of [left,cx,right]) box(ink,u,sill+ph/2,.015,.062,ph,.144);
    box(ink,cx,sill+ph*.73,.02,w,.034,.08);
    box(oak,cx,sill-.027,.084,w+.15,.078,.27,true);
    for(const k of [-1,1]) {
      const u = cx+k*(w/2-.085);
      box(0xb3c9bf,u,sill+ph/2,.135,.18,ph+.12,.063);
      box(0x71958c,u+k*.052,sill+ph/2,.174,.025,ph+.12,.035);
    }
    if(w>1.6) planter(set,cx-w*.31,sill+.012,.125,.48);
    if(door) {
      box(walnut,dx,lintel/2,0,opening,lintel,.098,true);
      box(oak,dx,lintel/2,.051,opening-.09,lintel-.09,.042,true);
      for(const u of [a,b])box(ink,u,lintel/2,.082,.059,lintel,.074);
      box(ink,dx,lintel,.082,opening+.06,.072,.074);
      for(let i=-2;i<=2;i++) box(ash,dx+i*opening*.132,lintel*.69,.079,.03,lintel*.39,.018);
      box(brass,dx+opening*.32,lintel*.428,.096,.043,.213,.053);
      cyl(ink,dx+opening*.25,lintel*.442,.126,.033,opening*.21,.033,[0,0,Math.PI/2]);
    }
    set.finish();
  }
  for(const axis of ['x','z'])for(const sign of [-1,1]) wall(axis,sign);

  // Living room. The console and TV sit on the same datum and face the sofa.
  const living = batch(room,'house-living',[livingX,FLOOR,tvZ],s);
  const d=(sofaZ-tvZ)/s;
  function legs(set,x,z,w,h,depth,color=walnut) {
    for(const i of [-1,1])for(const j of [-1,1]) {
      set.cyl(color,x+i*w/2,h/2,z+j*depth/2,.057,h);
    }
  }
  {
    const {box,part,shade,cyl}=living;
    shade(0,.005,2.46,.79);
    box(walnut,0,.264,0,2.18,.425,.45,true);
    box(oak,0,.485,0,2.24,.05,.48,true);
    for(const x of [-.726,.726]) {
      box(ash,x,.28,.239,.69,.341,.035,true);
      box(brass,x,.32,.267,.19,.022,.031);
    }
    box(ink,0,.307,.236,.665,.201,.04);
    box(0x485762,0,.264,.262,.527,.058,.025);
    legs(living,0,0,2,.07,.32);
    planter(living,-.891,.51,.034,.54);
    // Slatted oak media spine. This short partition stays when the outer
    // wall is cut, so the console and cables never float against empty space.
    box(sage,0,.885,-.317,2.57,1.77,.111,true);
    for(const sign of [-1,1])for(let i=0;i<6;i++) {
      box(oak,sign*(.82+i*.079),.933,-.247,.047,1.62,.06);
    }
    box(ash,0,1.784,-.318,2.62,.054,.155,true);
    part('box',0xffffff,0,1.713,-.245,1.55,.035,.058,null,'light');
    box(0xa76546,-.038,.009,d-1.091,2.82,.018,2.29,true);
    box(0xecd7b1,-.038,.021,d-1.091,2.685,.009,2.13);
    box(0xddb895,-.038,.029,d-1.091,2.536,.008,1.986);
    for(let i=0;i<8;i++){
      const x=-1.105+i*.303;
      for(const j of [-1,1])part('box',0xb66947,x,.036,d-1.091+.787*j,.097,.005,.097,[0,.785,0]);
    }
    shade(0,d,2.43,1.105,.037);
    legs(living,0,d,1.85,.20,.64);
    box(0x305d5f,0,.273,d,2.05,.226,.871,true);
    box(0x477f7a,0,.64,d+.346,2.118,.592,.218,true);
    box(0x295355,0,.358,d+.452,2.04,.045,.04);
    for(const x of [-.67,0,.67])box(0x548c82,x,.651,d+.456,.646,.464,.025,true);
    for(const sign of [-1,1]){
      box(0x528d87,sign*.98,.49,d,.211,.501,.943,true);
      box(0x85afa3,sign*.428,.473,d-.077,.827,.204,.703,true);
      part('box',0x6ea49c,sign*.428,.749,d+.187,.833,.447,.196,[-.15,0,0],'matte',true);
      part('box',sign===1?clay:porcelain,sign*.673,.746,d-.036,.336,.351,.147,[-.21,sign*.16,sign*.27],'matte',true);
    }
    const tableZ=d-1.254;
    shade(0,tableZ,1.37,.756,.037);
    legs(living,0,tableZ,.845,.344,.401);
    box(oak,0,.369,tableZ,1.133,.075,.62,true);
    box(0x477a78,-.24,.432,tableZ,.29,.045,.326);
    part('box',porcelain,-.19,.469,tableZ,.259,.033,.297,[0,.19,0]);
    cyl(clay,.27,.486,tableZ,.166,.162);
    cyl(0x694a33,.27,.569,tableZ,.133,.006);
    planter(living,1.173,0,.686,.77);
    // Visible ceiling support and short feed to the fan.
    const fan=entries.fan, edge=(-W/2-livingX+.152)/s, hub=(fan.x-livingX)/s;
    box(0x835f47,edge+.038,(H-FLOOR)/s/2,(fan.z-tvZ)/s,.076,(H-FLOOR)/s,.141,true);
    box(0x835f47,(edge+hub+.121)/2,(H-FLOOR)/s-.04,(fan.z-tvZ)/s,hub+.121-edge,.08,.141,true);
    living.finish();
  }

  // Galley kitchen with a tiled splashback, hob, inset sink and open shelf.
  const kitchen = batch(room,'house-kitchen',[serviceX,FLOOR,kitchenZ],s);
  {
    const {box,cyl,shade,part}=kitchen;
    shade(-.422,0,2.39,.881);
    box(walnut,-.451,.07,0,1.913,.139,.534);
    box(0x32675f,-.451,.475,0,1.969,.716,.659,true);
    for(let i=0;i<3;i++) {
      const x=-1.1+i*.649;
      box(sage,x,.481,.331,.615,.686,.053,true);
      box(brass,x,.674,.381,.198,.025,.048);
    }
    box(porcelain,-.451,.878,.008,2.019,.093,.715,true);
    box(0xe6decb,-.451,1.092,-.407,2.09,2.184,.111,true);
    for(let i=0;i<10;i++)for(let j=0;j<3;j++){
      box((i+j)%2?0x88aea4:0xa5c4b9,-1.371+i*.204,1.036+j*.212,-.34,.196,.199,.029);
    }
    box(oak,-.451,1.625,-.215,2.14,.069,.42,true);
    box(0x9f704a,-.451,2.157,-.215,2.14,.067,.42,true);
    for(const i of [-1,1]){
      box(oak,-.451+.863*i,1.889,-.215,.356,.523,.392);
      box(ash,-.451+.863*i,1.894,-.003,.33,.474,.036,true);
    }
    for(let i=0;i<4;i++) {
      const h=[.217,.292,.238,.336][i], x=-.923+i*.265;
      cyl([clay,sage,porcelain,brass][i],x,1.661+h/2,-.169,.143,h);
      cyl(walnut,x,1.675+h,-.169,.151,.031);
    }
    part('box',0xffffff,-.451,1.576,-.045,1.917,.024,.033,null,'light');
    box(ink,-1.059,.932,.024,.591,.017,.44,true);
    for(const x of [-1.21,-.924])cyl(0x73807d,x,.945,.024,.204,.012);
    box(0x90a6a6,-.023,.93,.027,.742,.044,.465,true);
    box(0x506967,-.023,.955,.026,.634,.009,.368);
    cyl(ink,-.023,1.066,-.247,.037,.287);
    cyl(ink,-.023,1.202,-.136,.039,.246,.039,[Math.PI/2,0,0]);
    cyl(ink,-.023,1.171,-.026,.039,.09);
    planter(kitchen,.113,1.661,-.194,.52);
    kitchen.finish();
  }

  // Laundry station. Cut the counter around the front-loading machine.
  const laundry = batch(room,'house-laundry',[serviceX,FLOOR,washZ],s);
  {
    const {box,part,shade}=laundry;
    shade(.614,0,1.55,.808);
    box(0xb5cbc1,.521,.729,-.411,1.723,1.458,.093,true);
    box(oak,.126,.452,-.009,.811,.904,.654,true);
    for(let i=0;i<3;i++) {
      box(0xe3d4b9,.126,.191+i*.273,.321,.769,.247,.03,true);
      box(ink,.126,.215+i*.273,.343,.22,.016,.024);
    }
    box(oak,1.336,.456,0,.069,.912,.705);
    box(porcelain,.541,.945,0,1.731,.066,.762,true);
    planter(laundry,.01,.981,.027,.643);
    for(let i=0;i<3;i++)box([sage,porcelain,clay][i],.818,.999+i*.059,.061,.472,.058,.364,true);
    part('box',0xffffff,.578,1.362,-.338,1.193,.032,.035,null,'light');
    laundry.finish();
  }

  // Dining table and curved bistro chairs leave a circulation lane in front.
  const diningZ=Math.min(L/2-1.06*s,washZ+1.98*s);
  if (diningZ-washZ > 1.36*s) {
    const dining=batch(room,'house-dining',[serviceX-.56*s,FLOOR,diningZ],s);
    const {part,cyl,shade}=dining;
    shade(0,0,1.746,1.623);
    cyl(walnut,0,.349,0,.123,.702);
    cyl(walnut,0,.035,0,.511,.07);
    cyl(oak,0,.751,0,1.142,.078);
    for(const side of [-1,1]){
      const x=.762*side;
      legs(dining,x,0,.301,.376,.363);
      cyl(sage,x,.414,0,.51,.086);
      part('box',sage,x+side*.191,.622,0,.097,.41,.457,[0,0,-side*.093],'matte',true);
      cyl(porcelain,side*.338,.802,0,.271,.018);
      cyl(0xc5d3ca,side*.338,.814,0,.179,.011);
    }
    planter(dining,0,.794,0,.48);
    dining.finish();
  }

  const trim=batch(room,'house-divider');
  const px=.023*W, start=-L*.435, end=-.052*L;
  trim.box(0xddd7c4,px,FLOOR+.27*s,(start+end)/2,.105,.54*s,end-start,true);
  trim.box(oak,px,FLOOR+.567*s,(start+end)/2,.153,.055*s,end-start+.03,true);
  for(let i=0;i<6;i++){
    trim.box(oak,px,FLOOR+1.162*s,end-(i+.53)*.129*s,.079,1.132*s,.061);
  }
  for (const sign of [-1,1]) planter(trim,sign*(W/2-.54*s),FLOOR,-L/2+.61*s,.95*s);
  if (W>5.6 && L>6) planter(trim,-W/2+.61*s,FLOOR,L/2-.61*s,1.22*s);
  trim.finish();
  edgeVertices.dispose();

  // One pooled, feathered draw for the light cast onto floor and rug. Alpha
  // falls off in rings rather than introducing several extra shadow maps.
  const glowVertices=[], glowColors=[], glowIndices=[];
  function pool(x,z,rx,rz,strength) {
    const first=glowVertices.length/3,n=32;
    for(const [i,radius] of [0,.27,.57,.82,1].entries()) {
      const alpha=[.89,.70,.32,.071,0][i]*strength;
      for(let j=0;j<n;j++){
        const a=j*2*Math.PI/n;
        glowVertices.push(x+Math.cos(a)*rx*radius,FLOOR+.044*s,z+Math.sin(a)*rz*radius);
        glowColors.push(1,.61,.21,alpha);
        if(i>0){
          const b=first+n*i+j,c=first+n*i+(j+1)%n;
          glowIndices.push(b-n,b,c,c,c-n,b-n);
        }
      }
    }
  }
  pool(entries.lamp.x+.376*s,sofaZ-.224*s,1.028*s,1.06*s,.97);
  pool(livingX,tvZ+.39*s,1.39*s,.84*s,.57);
  pool(serviceX-.23*s,kitchenZ+.585*s,1.306*s,1.128*s,.68);
  pool(serviceX+.49*s,washZ+.527*s,1.082*s,.818*s,.54);
  const falloff=new T.BufferGeometry();
  falloff.setAttribute('position',new T.Float32BufferAttribute(glowVertices,3));
  falloff.setAttribute('color',new T.Float32BufferAttribute(glowColors,4));
  falloff.setIndex(glowIndices);
  const pools=new T.Mesh(falloff,new T.MeshBasicMaterial({
    vertexColors:true, side:T.DoubleSide, transparent:true, depthWrite:false, toneMapped:false,
    forceSinglePass:true, opacity:0,
  }));
  pools.name='energy-house-light-pools'; pools.visible=false; pools.renderOrder=2; room.add(pools);
  function illuminate(powered,weather) {
    const factor = {sun:.16,cloud:.48,rain:.77,night:1}[weather]??.16;
    pools.visible=powered; pools.material.opacity=powered?.78*factor:0;
    materials.light.emissiveIntensity=powered?1.85*factor:0;
    materials.light.color.setHex(powered?0xffedc4:0x879394);
  }
  return {entries,walls,scale:s,illuminate};
}
