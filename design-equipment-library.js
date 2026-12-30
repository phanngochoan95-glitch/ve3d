import { EQUIPMENT_CATALOG } from './design-equipment-catalog.js';
import { SIGEN_COMPONENTS } from './design-sigen-catalog.js';
import { LD160_CATALOG } from './design-ld160-catalog.js';

export { EQUIPMENT_CATALOG };
export { SIGEN_COMPONENTS };
// Keep the original combined ID readable for saved projects; new designs use parts.
export const PUBLIC_EQUIPMENT_CATALOG=[...EQUIPMENT_CATALOG.filter(a=>a.kind==='inverter'),...LD160_CATALOG,...SIGEN_COMPONENTS,...EQUIPMENT_CATALOG.filter(a=>a.kind==='panel')];
export function libraryAsset(id) { return [...EQUIPMENT_CATALOG,...LD160_CATALOG,...SIGEN_COMPONENTS].find(a => a.id === id) || null; }
export function libraryPath(id, file = 'glb') {
  if (!libraryAsset(id)) throw Error('Không có mẫu này trong thư viện.');
  const name = file === 'glb' ? id + '.glb' : ({preview:'preview.png',front:'front.png',back:'back.png',bottom:'bottom.png',top:'top.png',note:'NOTE.md',metadata:'metadata.json'})[file];
  if (!name) throw Error('Không có tệp này trong thư viện.');
  return './assets/nang-ke-chuyen/models/' + id + '/' + name;
}
export function librarySource(asset) {
  return asset.sources.filter(s=>s.pages.length).map(s=>s.name+' · PDF p'+s.pages.join(', ')).join('; ');
}
export function libraryPanelSpec(id) {
  const asset=libraryAsset(id);
  if (!asset?.panelSpec) throw Error('Mẫu đã chọn không phải tấm pin.');
  return {...asset.panelSpec,confirmed:true,libraryAssetId:asset.id,source:librarySource(asset)};
}
export function panelLibraryAsset(spec) {
  return EQUIPMENT_CATALOG.find(a=>a.panelSpec && Object.entries(a.panelSpec).every(([k,v])=>typeof v==='number'?Math.abs(spec?.[k]-v)<1e-6:spec?.[k]===v)) || null;
}
export function libraryEquipment(id, placement={}) {
  const a=libraryAsset(id);
  if (!a || a.kind==='panel') throw Error('Chọn SolaX hoặc Sigen để bố trí thiết bị.');
  const [width,height,depth]=a.dimensions_mm.map(v=>v/1000);
  return {id:placement.id||'',assetId:a.id,kind:a.kind,brand:a.brand,model:a.model,width,height,depth,
    x:placement.x??.3,y:placement.y??(a.floorStanding||['all-in-one','base'].includes(a.kind)?0:.8),powerKw:null,capacityKwh:a.nominalCapacityKwh??null,
    source:librarySource(a),checkedAt:'',verified:false,clearance:{left:null,right:null,top:null,bottom:null}};
}
export function equipmentLibraryAsset(item) {
  const a=libraryAsset(item?.assetId);
  return a&&a.kind===item.kind&&a.brand===item.brand&&a.model===item.model&&['width','height','depth'].every((k,i)=>Math.abs(item[k]*1000-a.dimensions_mm[i])<.01)?a:null;
}
export function sigenAssembly({includeBattery=false,x=.3,y=0,powerKw=null,capacityKwh=null,idFactory=()=>crypto.randomUUID()}={}){
  if(typeof includeBattery!=='boolean'||![x,y].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0))throw Error('Cấu hình hoặc vị trí bộ Sigen không hợp lệ.');
  const base=libraryEquipment('sigen-neo-base',{id:idFactory(),x:x+.002,y});
  const ec=libraryEquipment('sigen-neo-ec',{id:idFactory(),x,y:y+base.height+(includeBattery ? .295 : 0)});ec.powerKw=powerKw;
  if(!includeBattery)return[ec,base];
  const battery=libraryEquipment('sigen-neo-bat',{id:idFactory(),x,y:y+base.height});battery.capacityKwh=capacityKwh;
  return[ec,battery,base];
}
export function splitLegacySigen(item,{includeBattery=true,idFactory=()=>crypto.randomUUID()}={}){
  if(item?.assetId!=='sigenstor-neo'||!equipmentLibraryAsset(item))throw Error('Chọn bộ Sigen nguyên cụm trước khi tách.');
  const parts=sigenAssembly({includeBattery,x:item.x,y:item.y,powerKw:item.powerKw,capacityKwh:item.capacityKwh,idFactory});
  parts[0].id=item.id;parts[0].surveyItemId=item.surveyItemId||'';
  return parts;
}
