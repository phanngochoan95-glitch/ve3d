export const ENERGY_WEATHER_LABELS=Object.freeze({sun:'Trời nắng',cloud:'Nhiều mây',rain:'Trời mưa',night:'Ban đêm'});

// Native meshes stay in a corner of the camera view and appear in PNG exports.
// Weather never changes product dimensions or supplies measured irradiance.
export function createEnergyWeather(T,parent,camera){
  const root=new T.Group();root.name='energy-weather';parent.add(root);
  const symbols={};
  const basic=color=>new T.MeshBasicMaterial({color,toneMapped:false,depthTest:false,depthWrite:false});
  function sphere(target,r,color,x=0,y=0,z=0){
    const mesh=new T.Mesh(new T.SphereGeometry(r,16,10),basic(color));mesh.position.set(x,y,z);mesh.renderOrder=50;target.add(mesh);return mesh;
  }
  function lines(target,positions,color){
    const vertices=positions instanceof Float32Array?positions:new Float32Array(positions);
    const mesh=new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(vertices,3)),new T.LineBasicMaterial({color,toneMapped:false,depthTest:false,depthWrite:false}));mesh.renderOrder=51;target.add(mesh);return mesh;
  }
  for(const key of Object.keys(ENERGY_WEATHER_LABELS)){const g=new T.Group();g.name='weather-'+key;root.add(g);symbols[key]=g;}
  sphere(symbols.sun,.33,0xf4b642,0,.15);
  const rays=[];
  for(let i=0;i<12;i++){const a=i*Math.PI/6;for(const r of [.45,.64])rays.push(Math.cos(a)*r,Math.sin(a)*r+.15,0);}
  lines(symbols.sun,rays,0xd29327);
  function cloud(target,rain=false){
    const base=rain?0x9bafbf:0xb9cbd5;
    for(const [x,y,r,z]of [[-.44,.13,.30,0],[-.15,.34,.38,-.02],[.23,.27,.34,-.01],[.48,.10,.25,0],[0,.05,.39,.03]])sphere(target,r,base,x,y,z);
    sphere(target,.24,rain?0xb6c6d2:0xe3ecf1,-.30,.23,.22);
  }
  cloud(symbols.cloud);cloud(symbols.rain,true);
  const rainPositions=new Float32Array(18*6);
  const rain=lines(symbols.rain,rainPositions,0x4289b6);rain.name='weather-rain-drops';
  const shower=new T.Group();shower.name='weather-rain-shower';parent.add(shower);
  const showerPositions=new Float32Array(54*6),showerLines=lines(shower,showerPositions,0x71a4bc);
  showerLines.material.transparent=true;showerLines.material.opacity=.45;showerLines.renderOrder=40;
  const moon=new T.Shape();moon.moveTo(.25,.48);moon.absarc(0,0,.54,Math.PI/3,Math.PI*5/3,false);moon.quadraticCurveTo(-.12,-.02,.25,.48);moon.closePath();
  const crescent=new T.Mesh(new T.ShapeGeometry(moon),basic(0x6b7ea1));crescent.renderOrder=50;symbols.night.add(crescent);
  const stars=[];
  for(const [x,y]of [[-.70,.55],[.52,.62],[.64,-.25]])for(const [dx,dy]of [[-.055,0],[.055,0],[0,-.055],[0,.055]])stars.push(x+dx,y+dy,0);
  lines(symbols.night,stars,0xb2945e);
  let weather='sun';
  function update(value){weather=Object.hasOwn(symbols,value)?value:'sun';for(const [key,g]of Object.entries(symbols))g.visible=key===weather;shower.visible=weather==='rain';root.userData.weather=weather;}
  const right=new T.Vector3(),up=new T.Vector3(),forward=new T.Vector3();
  function tick(time){
    const distance=10,halfH=Math.tan(camera.fov*Math.PI/360)*distance;
    right.set(1,0,0).applyQuaternion(camera.quaternion);up.set(0,1,0).applyQuaternion(camera.quaternion);forward.set(0,0,-1).applyQuaternion(camera.quaternion);
    root.position.copy(camera.position).addScaledVector(forward,distance).addScaledVector(right,.76*halfH*camera.aspect).addScaledVector(up,.55*halfH);
    root.quaternion.copy(camera.quaternion);root.scale.setScalar(halfH*.23);
    shower.position.copy(camera.position).addScaledVector(forward,distance);shower.quaternion.copy(camera.quaternion);shower.scale.setScalar(halfH);
    if(weather==='rain'){
      for(let i=0;i<18;i++){
        const x=(i%6-2.5)*.23,y=-.20-((time*.85+Math.floor(i/6)*.31+i*.13)%1)*.90;
        rainPositions.set([x,y,.35,x-.055,y-.18,.35],i*6);
      }
      rain.geometry.attributes.position.needsUpdate=true;rain.geometry.computeBoundingSphere();
      for(let i=0;i<54;i++){
        const x=(((i*29)%101)/100*1.4-.70)*camera.aspect,y=.70-((time*.65+i*.071)%1)*1.35;
        showerPositions.set([x,y,0,x-.016,y-.060,0],i*6);
      }
      showerLines.geometry.attributes.position.needsUpdate=true;showerLines.geometry.computeBoundingSphere();
    }
  }
  update('sun');tick(0);
  return {root,update,tick};
}
