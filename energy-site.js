import {createHouseExterior} from './house-exterior.js';

// Shared scenery only. The slab and landscaping never enter the designer's
// object tree, shading calculation, panel set or equipment bill.
export function createPresentationSite(T, parent, api, {hx,hz,scale:s,designer=false}) {
  const {houseW:W,houseL:L,designModel}=api.state;
  const site=new T.Group();site.name=designer?'design-site':'energy-site';parent.add(site);
  const facade=new T.Group();facade.name=designer?'design-elevation':'energy-street-elevation';site.add(facade);
  // In the editor the whole plot turns. During a presentation the equipment
  // strip stays in world space and only the elevation follows the house.
  if(!designer){facade.matrix.copy(api.houseGroup.matrixWorld);facade.matrixAutoUpdate=false;}
  const rectangular=!designModel?.footprint&&!designModel?.zones?.length;
  const exterior=rectangular?createHouseExterior(T,facade,api.state):null;
  const deck=new T.MeshStandardMaterial({color:0xe6dac3,roughness:.94});
  const matte=new T.MeshStandardMaterial({roughness:.85});
  const lamp=new T.MeshStandardMaterial({color:0xffedc1,emissive:0xff9a36,emissiveIntensity:0});
  const side=(designer?2.25:2.9)*s;
  const dims=[2*(hx+side),2*hz+(designer?4.5:5.9)*s],mid=designer?0:1.32*s;
  const base=new T.Mesh(new T.BoxGeometry(dims[0],.265*s,dims[1]),deck);
  base.position.set(0,-.032-.1325*s,mid);base.receiveShadow=true;site.add(base);
  const boxes=new T.BoxGeometry(),stems=new T.CylinderGeometry(.35,.55,1,9);
  const leaves=new T.IcosahedronGeometry(.5,1),stone=new T.DodecahedronGeometry(.5);
  const batches=new Map(),temp=new T.Object3D();
  function part(geo,color,x,y,z,w,h,d,turn=0,tilt=0,mat=matte) {
    const key=geo.id+'-'+mat.id;
    let batch=batches.get(key);
    if(!batch){batch={geo,mat,items:[]};batches.set(key,batch);}
    temp.position.set(x,y,z);temp.rotation.set(0,turn,tilt);temp.scale.set(w,h,d);temp.updateMatrix();
    batch.items.push({matrix:temp.matrix.clone(),color});
  }
  const block=(...args)=>part(boxes,...args);
  const front=mid+dims[1]/2,back=mid-dims[1]/2;
  block(0x4a6467,0,-.321*s-.032,mid,dims[0]-.1*s,.115*s,dims[1]-.1*s);
  block(0xb28862,0,-.291*s-.032,mid,dims[0]+.02*s,.052*s,dims[1]+.02*s);
  // Exterior contact shadow. Fade from the foot of the raised plinth outward,
  // so the whole model sits on the drafting plane at every camera bearing.
  const shadow=new T.Mesh(new T.PlaneGeometry(dims[0]+3*s,dims[1]+3*s),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{extent:{value:new T.Vector2(dims[0]/s,dims[1]/s)}},
    vertexShader:`varying vec2 uv2d;void main(){uv2d=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 uv2d;uniform vec2 extent;void main(){
      vec2 q=abs(uv2d-.5)*(extent+3.)-extent*.5;
      float d=length(max(q,0.));
      gl_FragColor=vec4(.09,.20,.21,.225*exp(-2.9*d)*(1.-smoothstep(1.,1.5,d)));
    }`,
  }));
  shadow.rotation.x=-Math.PI/2;shadow.position.set(.11*s,-.44*s-.032,mid-.05*s);site.add(shadow);
  const bed=(x,z,w,d)=>{
    block(0x9e9a78,x,-.006,z,w,.058,d);
    block(0x95b276,x,.016,z,w-.11*s,.025,d-.11*s);
  };
  const shrub=(x,z,r,i)=>{
    part(leaves,[0x467458,0x67965b,0x3a805d,0x84a94d,0x376455][i%5],x,.02+r*.29,z,r,r*.74,r*.92,i*.6);
    // Small groups of flowers, set into the foliage rather than hovering above it.
    if(i%3===0)for(let n=0;n<4;n++){
      const a=n*2.39;
      part(stone,[0xf0bc62,0xfff2c0,0xe78963][i%5%3],x+Math.cos(a)*.25*r,.02+r*(.56+.04*Math.sin(a)),z+Math.sin(a)*.24*r,.155*r,.145*r,.155*r,a);
    }
  };
  const tree=(x,z,r,turn)=>{
    part(stems,0x774936,x,.92*r,z,.23*r,1.84*r,.23*r);
    for(let i=0;i<6;i++){
      const a=turn+i*2.39,radius=(i===5?.08:.46+.12*Math.cos(a))*r;
      const y=(1.78+.18*i+.08*Math.sin(i*3))*r;
      const dx=Math.cos(a)*radius,dz=-Math.sin(a)*radius;
      const bottom=(.97+i*.13)*r;
      part(stems,0x896043,x+dx/2,(y+bottom)/2,z+dz/2,.123*r,Math.hypot(radius,y-bottom),.123*r,a,-Math.atan2(radius,y-bottom));
      const size=r*(1.17+.19*Math.cos(i*2.4));
      part(leaves,[0x30684e,0x4c8a56,0x427b54,0x699849,0x78a34d,0x90ac4c][i],
        x+dx,y,z+dz,size,size*(.97+.07*i),size*.94,a,a*.2);
    }
  };
  function bollard(x,z){
    block(0x344e50,x,.274*s,z,.13*s,.55*s,.13*s);
    block(0xfffbdb,x,.56*s,z,.115*s,.148*s,.115*s,0,0,lamp);
    block(0x394749,x,.645*s,z,.172*s,.044*s,.172*s);
  }
  for(const sign of [-1,1]){
    const bw=side-.94*s,x=sign*(hx+side*.5+.29*s);
    const end=hz+(designer?1.98:-.22)*s;
    const start=back+.23*s;
    bed(x,(start+end)/2,bw,end-start);
    // Leave the front equipment, AC wiring and service boxes unobstructed.
    tree(x,-hz*(sign<0?.63:.34),s*(sign<0?.93:1.16),sign*.71);
    const n=Math.max(5,Math.min(16,Math.floor((end-start)/s)));
    for(let i=0;i<n;i++){
      const z=start+(i+.5)*(end-start)/n;
      const size=(.57+.17*Math.sin(i*2.11))*s;
      shrub(x+.17*s*Math.sin(1.7*i),z,size,i+(sign+1));
      if(i%2===0)part(stone,0xc7b18d,x-.39*s,.11*s,z+.19*s,.35*s,.23*s,.31*s,i);
    }
    bollard(x,end-.32*s);
    if(designer&&hx>1.8*s){
      const span=hx-1.22*s,center=sign*(1.11*s+span/2);
      bed(center,hz+1.67*s,span,.91*s);
      for(let i=0;i<Math.ceil(span/(.61*s));i++){
        const u=(i+.5)/Math.ceil(span/(.61*s));
        shrub(center+(u-.5)*span,hz+1.68*s,(.42+.19*Math.sin(u*Math.PI))*s,i+2);
      }
    }
  }
  // Pavers are laid along the door axis. On rotated sites only the paving
  // at the doorstep turns, keeping the rest of the service area level.
  if(rectangular){
    const a=designer?0:api.houseGroup.rotation.y;
    const n=designer?4:2;
    for(let i=0;i<n;i++){
      const r=L/2+(.67+.432*i)*s;
      block(i%2?0xd2c1a6:0xcab69b,Math.sin(a)*r,-.011,Math.cos(a)*r,Math.min(W*.46,1.69*s),.038,.398*s,a);
    }
  }
  if(!designer){
    for(let i=-4;i<=4;i++)block(0xb6a98f,i*dims[0]/9,-.032,hz+2.24*s,.012,.008,3.73*s);
    for(const dz of [.7,2.05,3.4])block(0xc4b59a,0,-.032,hz+dz*s,dims[0]-.07,.006,.014);
    for(const sign of [-1,1]){
      const x=sign*(hx+1.35*s),z=front-.55*s;
      bed(x,z,2.4*s,.76*s);
      for(let i=0;i<5;i++)shrub(x+(i-2)*.43*s,z,(.45+.08*Math.sin(i))*s,i);
    }
  }
  for(const {geo,mat,items} of batches.values()){
    const mesh=new T.InstancedMesh(geo,mat,items.length);
    items.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color));});
    mesh.receiveShadow=mat===matte;mesh.castShadow=mat===matte;site.add(mesh);
  }
  if(designer)return {site,update:settings=>exterior?.update(settings)};
  const scale=s;
  const splashes=new T.Group();splashes.name='energy-puddles';site.add(splashes);
  const rippleMaterial=new T.MeshBasicMaterial({color:0xc5edff,transparent:true,opacity:.5,depthWrite:false});
  const rings=new T.InstancedMesh(new T.RingGeometry(.89,1,22).rotateX(-Math.PI/2),rippleMaterial,54);
  rings.frustumCulled=false;rings.raycast=()=>{};splashes.add(rings);
  const ripples=Array.from({length:rings.count},(_,i)=>{
    const front=i%3!==0;
    const fraction=k=>((Math.sin(i*81.716+k*43.462)*5686.17)%1+1)%1;
    return {
      x:front?(fraction(1)-.5)*(dims[0]-.8*scale):(i%2?1:-1)*(hx+(.48+fraction(2)*2)*scale),
      z:front?hz+(.39+fraction(3)*3.57)*scale:(fraction(4)-.5)*hz*1.9,
      phase:fraction(5),speed:1.06+fraction(6),size:(.091+fraction(7)*.16)*scale,
    };
  });
  const tint=new T.Color();
  function tick(time) {
    if(!site.visible||!splashes.visible)return;
    temp.rotation.set(0,0,0);
    ripples.forEach(({x,z,phase,speed,size},i)=>{
      const f=(time*speed+phase)%1,r=size*(.2+f);
      temp.position.set(x,-.014,z);
      temp.scale.setScalar(r);temp.updateMatrix();
      rings.setMatrixAt(i,temp.matrix);rings.setColorAt(i,tint.setScalar(.2+.8*(1-f)));
    });
    rings.instanceMatrix.needsUpdate=true;rings.instanceColor.needsUpdate=true;
  }
  function update({weather,lit,raining,open,interior}) {
    const night=weather==='night';
    exterior?.update({weather,lit,raining,open,interior});
    lamp.emissiveIntensity=lit?(night?2.16:raining?.84:0):0;
    site.visible=!interior;
    splashes.visible=Boolean(raining);
    rippleMaterial.opacity=night?.34:.46;
    deck.color.setHex(night?0x70879f:raining?0xabbfc2:weather==='cloud'?0xd3d7c7:0xe4d6b9);
    deck.roughness=raining?.26:.88;
    deck.metalness=raining?.18:0;
  }
  return {site,update,tick};
}
