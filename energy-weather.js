import {createAtmosphere} from './energy-atmosphere.js';

export const ENERGY_WEATHER_LABELS=Object.freeze({sun:'Trời nắng',cloud:'Nhiều mây',rain:'Trời mưa',night:'Ban đêm'});

// Native meshes stay in a corner of the camera view and appear in PNG exports.
// Weather never changes product dimensions or supplies measured irradiance.
export function createEnergyWeather(T,parent,camera){
  const root=new T.Group();root.name='energy-weather';parent.add(root);
  const symbols={},sky=createAtmosphere(T,parent,camera);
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
  // The rain curtain is behind the house. It never falls through a cut roof.
  const drops=Array.from({length:440},(_,i)=>{
    // Stable, irregular layers, with independent phase and speed. Direct
    // evaluation against the presentation clock also keeps pause deterministic.
    const noise=k=>{const a=Math.sin(i*91.227+k*14.732)*37746.128;return a-Math.floor(a);};
    const depth=noise(1);
    return {x:(noise(2)*2-1)*1.16,phase:noise(3),speed:.53+depth*.91,
      size:(.014+.049*depth)*(.7+.5*noise(4)),drift:.155+noise(5)*.094};
  });
  const showerPositions=new Float32Array(drops.length*6),showerLines=lines(shower,showerPositions,0xc9efff);
  const tints=[];
  for(const {size} of drops) {
    const a=.30+size*7;
    tints.push(a*.54,a*.54,a*.54,a,a,a);
  }
  showerLines.geometry.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  showerLines.material.vertexColors=true;
  showerLines.material.depthTest=true;showerLines.frustumCulled=false;
  showerLines.material.transparent=true;showerLines.material.opacity=.45;showerLines.renderOrder=40;
  const moon=new T.Shape();moon.moveTo(.25,.48);moon.absarc(0,0,.54,Math.PI/3,Math.PI*5/3,false);moon.quadraticCurveTo(-.12,-.02,.25,.48);moon.closePath();
  const crescent=new T.Mesh(new T.ShapeGeometry(moon),basic(0xffedb5));crescent.renderOrder=50;symbols.night.add(crescent);
  const stars=[];
  for(const [x,y]of [[-.70,.55],[.52,.62],[.64,-.25]])for(const [dx,dy]of [[-.055,0],[.055,0],[0,-.055],[0,.055]])stars.push(x+dx,y+dy,0);
  const starsMesh=lines(symbols.night,stars,0xffeabc);
  let weather='sun',raining=false;
  function update(value,options={}){
    weather=Object.hasOwn(symbols,value)?value:'sun';
    raining=weather==='rain'||(weather==='night'&&Boolean(options.nightRain));
    for(const [key,g]of Object.entries(symbols))g.visible=key===weather;
    shower.visible=raining;root.userData.weather=weather;
    showerLines.material.opacity=weather==='night'?.35:.54;
    starsMesh.visible=!raining;
    crescent.material.color.setHex(raining?0xf4dbac:0xffedb5);
    sky.update(weather,raining,options.gridAvailable!==false);
  }
  const right=new T.Vector3(),up=new T.Vector3(),forward=new T.Vector3();
  function tick(time){
    sky.tick(time);
    const distance=10,halfH=Math.tan(camera.fov*Math.PI/360)*distance;
    right.set(1,0,0).applyQuaternion(camera.quaternion);up.set(0,1,0).applyQuaternion(camera.quaternion);forward.set(0,0,-1).applyQuaternion(camera.quaternion);
    root.position.copy(camera.position).addScaledVector(forward,distance).addScaledVector(right,.646*halfH*camera.aspect).addScaledVector(up,.57*halfH);
    root.quaternion.copy(camera.quaternion);root.scale.setScalar(halfH*Math.min(.145,camera.aspect*.18));
    if(raining){
      const back=Math.min(camera.far*.90,Math.max(24,camera.position.length()*2+25));
      shower.position.copy(camera.position).addScaledVector(forward,back);
      shower.quaternion.copy(camera.quaternion);shower.scale.setScalar(halfH*back/distance);
      for(let i=0;i<18;i++){
        const x=(i%6-2.5)*.23,y=-.20-((time*.85+Math.floor(i/6)*.31+i*.13)%1)*.90;
        rainPositions.set([x,y,.35,x-.055,y-.18,.35],i*6);
      }
      rain.geometry.attributes.position.needsUpdate=true;rain.geometry.computeBoundingSphere();
      for(let i=0;i<drops.length;i++){
        const drop=drops[i],y=1.1-((time*drop.speed+drop.phase)%1)*2.2;
        const x=drop.x*camera.aspect+y*drop.drift;
        const k=i*6;
        showerPositions[k]=x;showerPositions[k+1]=y;
        showerPositions[k+3]=x-drop.drift*drop.size;showerPositions[k+4]=y-drop.size;
      }
      showerLines.geometry.attributes.position.needsUpdate=true;
    }
  }
  update('sun');tick(0);
  return {root,update,tick};
}
