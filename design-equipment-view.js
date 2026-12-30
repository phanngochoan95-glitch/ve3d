import { OrbitControls } from './vendor/three/addons/controls/OrbitControls.js';
import { normalizeDelivery, equipmentIssues } from './design-delivery.js';
import { equipmentLibraryAsset } from './design-equipment-library.js';
import { loadLibraryModel } from './design-model-assets.js';

// Native-size library assets; manual equipment retains dimension blocks.
export function mountEquipmentView(host, THREE, raw, {onStatus=()=>{}}={}) {
  const d=normalizeDelivery(raw),scene=new THREE.Scene();scene.background=new THREE.Color('#f3f5f5');
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.domElement.setAttribute('aria-label','Phối cảnh thiết bị và kích thước trên tường');renderer.domElement.setAttribute('role','img');host.append(renderer.domElement);
  const camera=new THREE.PerspectiveCamera(42,1,.01,300),max=Math.max(d.wall.width,d.wall.height);
  camera.position.set(max*.9,d.wall.height*.85,max*1.6);
  const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,d.wall.height/2,0);controls.enableDamping=false;controls.maxDistance=max*6;controls.minDistance=.5;
  scene.add(new THREE.HemisphereLight(0xffffff,0x6b7b87,2));const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(-3,6,7);scene.add(light);
  const resources=[],pending=[];let disposed=false,loaded=0,failed=0;
  const box=(w,h,z,color,x,y,depth)=>{const geo=new THREE.BoxGeometry(w,h,z),mat=new THREE.MeshStandardMaterial({color,roughness:.8});const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,depth);scene.add(mesh);resources.push(geo,mat);return mesh;};
  box(d.wall.width,d.wall.height,.06,0xe7e4dc,0,d.wall.height/2,-.035);
  box(d.wall.width+1,.04,max,0xd5d9da,0,-.025,max/3);
  const errors=new Set(equipmentIssues(d).filter(i=>i.severity==='error').flatMap(i=>i.ids));
  for(const item of d.equipment){
    const x=item.x+item.width/2-d.wall.width/2,y=item.y+item.height/2;
    const mesh=box(item.width,item.height,item.depth,errors.has(item.id)?0xf2b5a7:item.kind==='battery'?0x9dc8b8:item.kind==='inverter'?0xb8d5ea:0xcbd2dc,x,y,item.depth/2+.01);
    const edges=new THREE.EdgesGeometry(mesh.geometry),material=new THREE.LineBasicMaterial({color:0x456076});const lines=new THREE.LineSegments(edges,material);lines.position.copy(mesh.position);scene.add(lines);resources.push(edges,material);
    const asset=equipmentLibraryAsset(item);
    if(asset){
      pending.push(loadLibraryModel(asset.id).then(model=>{
        if(disposed)return;
        model.position.set(x,item.y,item.depth/2+.01);model.userData.equipmentId=item.id;scene.add(model);mesh.visible=false;lines.visible=errors.has(item.id);loaded++;render();
      }).catch(()=>{failed++;}));
    }
  }
  const render=()=>{if(!disposed)renderer.render(scene,camera);};
  const resize=()=>{const r=host.getBoundingClientRect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();render();};
  controls.addEventListener('change',render);const observer=new ResizeObserver(resize);observer.observe(host);controls.update();resize();
  if(pending.length)onStatus('Đang tải '+pending.length+' mẫu 3D…');
  const ready=Promise.all(pending).then(()=>{if(!disposed)onStatus(failed?`Đã tải ${loaded} mẫu; ${failed} mẫu đang dùng khối kích thước vì chưa tải được GLB.`:`Đã tải ${loaded} mẫu 3D từ Nắng Kể Chuyện.`);return{loaded,failed};});
  return{ready,snapshot(){render();return renderer.domElement.toDataURL('image/png');},dispose(){disposed=true;observer.disconnect();controls.dispose();resources.forEach(r=>r.dispose());renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}};
}
