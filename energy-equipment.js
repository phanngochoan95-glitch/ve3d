import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Canonical assets copied byte-for-byte from the user's Nắng Kể Chuyện library.
// Family visuals do not select an electrical inverter rating or compatible battery.
export const ENERGY_EQUIPMENT = Object.freeze({
  'solax-x1-hyb-lv': Object.freeze({id:'solax-x1-hyb-lv',name:'SolaX X1-HYB-LV',short:'SolaX X1',kind:'inverter',size:'397 × 490 × 201 mm',note:'Một ngoại hình đại diện dòng 1 pha. Công suất vận hành trong ví dụ được đặt riêng; chọn pin lưu trữ tại Model 3D, chưa xác nhận tương thích BMS/firmware.'}),
  'solax-x3-neo-lv': Object.freeze({id:'solax-x3-neo-lv',name:'SolaX X3-NEO-LV',short:'SolaX X3 NEO',kind:'inverter',size:'520 × 743 × 276 mm',note:'Ngoại hình dòng 3 pha, bao ngoài theo manual. Datasheet ghi 520 × 705 × 258 mm. Ví dụ công suất chưa mô phỏng riêng từng pha.'}),
  'sigenstor-neo': Object.freeze({id:'sigenstor-neo',name:'SigenStor NEO',short:'Sigen NEO · EC',kind:'inverter',size:'800 × 705 × 235 mm',note:'Một cụm EC + một BAT + đế, giữ nguyên ba phần của GLB. Chưa gán dung lượng kWh hay công suất định mức cho bộ ngoại hình.'}),
  'solax-ld160': Object.freeze({id:'solax-ld160',name:'SolaX LD160',short:'LD160 · 16 kWh',kind:'battery',size:'356 × 953 × 289 mm',nominalKwh:16,note:'TSYS-LD160 / TB-LD160 · LFP áp thấp, 16 kWh danh định; 15,2 kWh DC sử dụng theo điều kiện datasheet. IP40, dùng trong nhà. Model có bánh xe và LCD tĩnh; lựa chọn ngoại hình chưa xác nhận tương thích inverter/BMS hay thay đổi giới hạn kW trong ví dụ.'}),
  'longi-620': Object.freeze({id:'longi-620',name:'LONGi Hi-MO 7 · 620 W',short:'LONGi 620 W',kind:'panel',size:'2382 × 1134 × 30 mm',model:'LR8-66HGD-620M',watt:620,voc:48.78,vmp:40.91,note:'LR8-66HGD-620M · mặt cell HPDC, 132 half-cell. Thông số điện lấy cột 620M của datasheet.'}),
  'longi-650': Object.freeze({id:'longi-650',name:'LONGi Hi-MO X10 · 650 W',short:'LONGi 650 W',kind:'panel',size:'2382 × 1134 × 30 mm',model:'LR8-66HVD-650M',watt:650,voc:49.72,vmp:40.98,note:'LR8-66HVD-650M · mặt cell HPBC 2.0, không có busbar bạc mặt trước. Thông số điện lấy cột 650M của datasheet.'}),
});
export const inverterEquipment = Object.values(ENERGY_EQUIPMENT).filter(item=>item.kind==='inverter');
export const batteryEquipment = Object.values(ENERGY_EQUIPMENT).filter(item=>item.kind==='battery');
export const panelEquipment = Object.values(ENERGY_EQUIPMENT).filter(item=>item.kind==='panel');
export function equipmentPanelSpec(id) {
  const item=ENERGY_EQUIPMENT[id];
  if(item?.kind!=='panel')throw new Error('Model tấm pin không hợp lệ.');
  return {brand:'LONGi',model:item.model,watt_wp:item.watt,length_mm:2382,width_mm:1134,voc_v:item.voc,vmp_v:item.vmp,bifacial:true,confirmed:true};
}
export function matchingPanelEquipment(spec) {
  return panelEquipment.find(item=>spec?.brand?.toLowerCase()==='longi'&&item.model===spec.model&&item.watt===spec.watt_wp&&spec.length_mm===2382&&spec.width_mm===1134)?.id||null;
}

const cache=new Map();
const loader=new GLTFLoader();
export function loadEquipmentAsset(id) {
  if(!ENERGY_EQUIPMENT[id])return Promise.reject(new Error('Model không có trong thư viện.'));
  return loadSharedAsset(id,`./assets/equipment/${id}/${id}.glb`);
}
export const ENERGY_INTERIOR_ASSETS=Object.freeze(['televisionModern','kitchenFridgeLarge','washer','ceilingFan','lampRoundFloor','loungeSofa','tableCoffee','kitchenCabinet']);
export function loadInteriorAsset(id){
  if(!ENERGY_INTERIOR_ASSETS.includes(id))return Promise.reject(new Error('Thiết bị nội thất không hợp lệ.'));
  return loadSharedAsset(`interior:${id}`,`./assets/interior/${id}.glb`);
}
function loadSharedAsset(key,path){
  if(!cache.has(key)){
    const pending=loader.loadAsync(new URL(path,import.meta.url).href).then(gltf=>{
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(object=>{
        if(object.geometry)object.geometry.userData.energyLibraryShared=true;
        for(const material of Array.isArray(object.material)?object.material:object.material?[object.material]:[])material.userData.energyLibraryShared=true;
      });
      return gltf.scene;
    }).catch(error=>{cache.delete(key);throw error;});
    cache.set(key,pending);
  }
  return cache.get(key);
}

export function disposeEnergyObjects(group) {
  const geometries=new Set(),materials=new Set();
  group.traverse(object=>{
    if(object.isInstancedMesh)object.dispose();
    if(object.geometry&&!object.geometry.userData.energyLibraryShared)geometries.add(object.geometry);
    for(const material of Array.isArray(object.material)?object.material:object.material?[object.material]:[])if(!material.userData.energyLibraryShared)materials.add(material);
  });
  for(const geometry of geometries)geometry.dispose();
  for(const material of materials)material.dispose();
}

// One instanced draw per compatible material/attribute layout, rather than 22
// meshes for every roof panel. Matrices retain the designer's actual placement.
export function createRoofEquipment(T,asset,originals,id) {
  const root=new T.Group();root.name=`energy-roof-${id}`;
  if(!originals.length)return root;
  const batches=new Map();
  asset.updateMatrixWorld(true);
  asset.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const material=mesh.material;
    const signature=material.uuid+':'+Object.keys(mesh.geometry.attributes).sort().join(',');
    if(!batches.has(signature))batches.set(signature,{material,geometries:[]});
    const geometry=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    delete geometry.userData.energyLibraryShared;
    batches.get(signature).geometries.push(geometry.index?geometry.toNonIndexed():geometry);
    if(geometry.index)geometry.dispose();
  });
  const portraitWidth=1.134,height=2.382;
  for(const {material,geometries}of batches.values()){
    const geometry=mergeGeometries(geometries,false);
    for(const item of geometries)item.dispose();
    if(!geometry)throw new Error('Không ghép được hình học tấm pin.');
    const instances=new T.InstancedMesh(geometry,material,originals.length);
    instances.name=`${id}-${material.name||material.type}`;
    instances.userData.energyNode='pv';
    originals.forEach((original,index)=>{
      const dimensions=original.geometry.parameters;
      const landscape=dimensions.width>dimensions.height;
      const transform=new T.Matrix4().copy(original.matrixWorld);
      if(landscape)transform.multiply(new T.Matrix4().makeRotationZ(Math.PI/2));
      const width=landscape?dimensions.height:dimensions.width,length=landscape?dimensions.width:dimensions.height;
      transform.multiply(new T.Matrix4().makeScale(width/portraitWidth,length/height,1));
      transform.multiply(new T.Matrix4().makeTranslation(0,-height/2,0));
      instances.setMatrixAt(index,transform);
    });
    instances.instanceMatrix.needsUpdate=true;
    instances.castShadow=true;instances.receiveShadow=true;
    root.add(instances);
  }
  return root;
}
