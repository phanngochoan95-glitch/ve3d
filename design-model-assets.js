import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/addons/loaders/GLTFLoader.js';
import { libraryAsset, libraryPath, panelLibraryAsset } from './design-equipment-library.js';

// One decoded source per asset. Instances share immutable geometry/materials.
const cache=new Map(),roofMaterials=new Map();
export async function loadLibraryModel(id) {
  const asset=libraryAsset(id);if(!asset)throw Error('Không có mô hình trong thư viện.');
  if(!cache.has(id)){
    const task=new GLTFLoader().loadAsync(new URL(libraryPath(id),import.meta.url).href).then(gltf=>{
      const source=gltf.scene;source.updateMatrixWorld(true);
      const bounds=new THREE.Box3().setFromObject(source),size=bounds.getSize(new THREE.Vector3());
      if([size.x,size.y,size.z].some((v,i)=>!Number.isFinite(v)||Math.abs(v*1000-asset.dimensions_mm[i])>1))throw Error('Kích thước mô hình không khớp thư viện.');
      // Preserve the source orientation and dimensions; no deformation to fit a box.
      const center=bounds.getCenter(new THREE.Vector3());
      const holder=new THREE.Group();holder.add(source);source.position.sub(new THREE.Vector3(center.x,bounds.min.y,center.z));
      holder.userData.assetId=id;
      source.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.geometry.userData.shared=true;for(const m of Array.isArray(o.material)?o.material:[o.material])m.userData.shared=true;}});
      return holder;
    }).catch(error=>{cache.delete(id);throw error;});
    cache.set(id,task);
  }
  return (await cache.get(id)).clone(true);
}
export function roofLibraryMaterials(spec,onReady) {
  const asset=panelLibraryAsset(spec);if(!asset)return null;
  let entry=roofMaterials.get(asset.id);
  if(!entry){
    entry={state:'loading',callbacks:new Set()};roofMaterials.set(asset.id,entry);
    loadLibraryModel(asset.id).then(root=>{
      let front,back,frame;
      root.traverse(o=>{if(o.name.startsWith('HPDC_front_')||o.name.startsWith('HPBC2_front_'))front=o.material;if(o.name==='Bifacial_rear_132_half_cells')back=o.material;if(o.name==='Aluminium_frame_left')frame=o.material;});
      if(!front?.map||!back?.map||!frame)throw Error('Thiếu vật liệu tấm pin.');
      const make=(source,rotated)=>{const map=source.map.clone();if(rotated){map.center.set(.5,.5);map.rotation=Math.PI/2;}map.needsUpdate=true;const m=new THREE.MeshLambertMaterial({map});m.userData.shared=true;return m;};
      entry.doc=make(front,false);entry.ngang=make(front,true);entry.rearDoc=make(back,false);entry.rearNgang=make(back,true);
      entry.frame=new THREE.MeshLambertMaterial({color:frame.color});entry.frame.userData.shared=true;entry.state='ready';
      for(const callback of entry.callbacks)callback();entry.callbacks.clear();
    }).catch(error=>{entry.state='error';entry.error=error.message;for(const callback of entry.callbacks)callback();entry.callbacks.clear();});
  }
  if(entry.state==='loading'&&onReady)entry.callbacks.add(onReady);
  return entry.state==='ready'?{...entry,assetId:asset.id}:null;
}
export async function prepareRoofLibraryMaterials(spec){
  const asset=panelLibraryAsset(spec);if(!asset)return null;
  await loadLibraryModel(asset.id);
  return new Promise((resolve,reject)=>{
    const finish=()=>{const value=roofLibraryMaterials(spec);if(value)resolve(value);else reject(Error('Không tải được vật liệu tấm pin.'));};
    const ready=roofLibraryMaterials(spec,finish);
    if(ready)resolve(ready);else if(roofMaterials.get(asset.id)?.state==='error')reject(Error(roofMaterials.get(asset.id).error));
  });
}

export function mountLibraryModelView(host,id,{onStatus=()=>{}}={}) {
  const asset=libraryAsset(id);if(!asset)throw Error('Không có mẫu này.');
  const scene=new THREE.Scene();scene.background=new THREE.Color('#eef3f3');
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.domElement.setAttribute('role','img');renderer.domElement.setAttribute('aria-label','Mô hình 3D '+asset.title);host.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xffffff,0x9eaeb8,2));
  for(const [position,intensity]of[[[-3,5,6],3],[[4,2,-3],2]]){const light=new THREE.DirectionalLight(0xffffff,intensity);light.position.set(...position);scene.add(light);}
  const camera=new THREE.PerspectiveCamera(35,1,.005,100),height=asset.dimensions_mm[1]/1000,span=Math.max(...asset.dimensions_mm)/1000;
  let controls,disposed=false;
  const render=()=>{if(!disposed)renderer.render(scene,camera);};
  const resize=()=>{const r=host.getBoundingClientRect();if(r.width&&r.height){renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();render();}};
  const observer=new ResizeObserver(resize);observer.observe(host);
  const ready=import('./vendor/three/addons/controls/OrbitControls.js').then(async({OrbitControls})=>{
    if(disposed)return;
    controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,height*.5,0);controls.enableDamping=false;controls.minDistance=span*.5;controls.maxDistance=span*8;controls.addEventListener('change',render);
    setView('hero');onStatus('Đang tải mô hình 3D…');
    try{const model=await loadLibraryModel(id);if(disposed)return;scene.add(model);onStatus('Đã tải 3D · kéo để xoay, cuộn để phóng to');resize();}
    catch(error){if(!disposed)onStatus('Không tải được 3D: '+error.message);throw error;}
  });
  ready.catch(()=>{});
  function setView(view){const directions={hero:[-.8,.28,1.7],front:[0,0,1.9],back:[0,0,-1.9],top:[0,1.9,.03],bottom:[-.3,-1.3,1.2]};const p=directions[view]||directions.hero;camera.position.set(p[0]*span,height*.5+p[1]*span,p[2]*span);controls?.update();resize();}
  return{ready,setView,snapshot(){render();return renderer.domElement.toDataURL('image/png');},dispose(){disposed=true;observer.disconnect();controls?.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}};
}
