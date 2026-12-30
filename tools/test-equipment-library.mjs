import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {EQUIPMENT_CATALOG,libraryAsset,libraryPath,libraryPanelSpec,panelLibraryAsset,libraryEquipment,equipmentLibraryAsset} from '../design-equipment-library.js';
import {normalizeDelivery,estimateDelivery,buildDeliveryReport,equipmentBOM} from '../design-delivery.js';
import {normalizeDesignModel} from '../design-model.js';

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let passed=0;
const test=(name,fn)=>{fn();passed++;console.log('PASS '+name);};
test('five canonical GLBs and all copied files match the local import manifest',()=>{
  const root=path.join(repo,'assets/nang-ke-chuyen'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
  assert.equal(manifest.assets.length,5);assert.equal(new Set(manifest.assets).size,5);
  for(const f of manifest.files){const data=fs.readFileSync(path.join(root,f.path));assert.equal(data.length,f.bytes);assert.equal(crypto.createHash('sha256').update(data).digest('hex'),f.sha256,f.path);}
  for(const a of EQUIPMENT_CATALOG){const bytes=fs.readFileSync(path.join(repo,libraryPath(a.id)));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),a.sha256_glb);assert.equal(bytes.readUInt32LE(0),0x46546c67);assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);
    const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());assert.ok(gltf.meshes.length>10);assert.ok((gltf.buffers||[]).every(b=>!b.uri));assert.ok((gltf.images||[]).every(i=>i.bufferView!==undefined||i.uri?.startsWith('data:')));}
});
test('LONGi 620 is LR8-66HGD with its own STC values, distinct from the old LR7 default',()=>{
  const p=libraryPanelSpec('longi-620');assert.equal(p.model,'LR8-66HGD-620M');assert.equal(p.voc_v,48.78);assert.equal(p.vmp_v,40.91);assert.equal(p.watt_wp,620);
  assert.equal(panelLibraryAsset(p).id,'longi-620');assert.equal(panelLibraryAsset({...p,model:'LR7-72HGD-620M'}),null);assert.equal(panelLibraryAsset({...p,voc_v:52.66}),null);
});
test('LONGi 650 has separate model, voltage and power; altered specs never borrow its appearance',()=>{
  const p=libraryPanelSpec('longi-650');assert.equal(p.model,'LR8-66HVD-650M');assert.equal(p.voc_v,49.72);assert.equal(p.vmp_v,40.98);assert.equal(p.watt_wp,650);
  assert.equal(panelLibraryAsset(p).id,'longi-650');assert.equal(panelLibraryAsset({...p,watt_wp:640}),null);assert.equal(panelLibraryAsset({...p,width_mm:1135}),null);assert.equal(panelLibraryAsset({}),null);
});
test('series models provide source dimensions without fabricated power, capacity, clearances or approval',()=>{
  for(const id of ['solax-x1-hyb-lv','solax-x3-neo-lv','sigenstor-neo']){
    const item=libraryEquipment(id,{id:'test'}),a=libraryAsset(id);assert.equal(item.powerKw,null);assert.equal(item.capacityKwh,null);assert.equal(item.verified,false);assert.equal(item.checkedAt,'');assert.ok(Object.values(item.clearance).every(v=>v===null));assert.deepEqual([item.width,item.height,item.depth].map(v=>Math.round(v*1000)),a.dimensions_mm);assert.equal(equipmentLibraryAsset(item).id,id);
  }
  assert.equal(libraryEquipment('sigenstor-neo').y,0);assert.equal(libraryEquipment('solax-x3-neo-lv').height,.743);
});
test('changed manual dimensions or model detach appearance; URLs cannot become library paths',()=>{
  const item=libraryEquipment('solax-x1-hyb-lv');assert.equal(equipmentLibraryAsset({...item,width:.6}),null);assert.equal(equipmentLibraryAsset({...item,model:'other'}),null);assert.equal(equipmentLibraryAsset({...item,assetId:'https://example.com/x.glb'}),null);
  for(const id of ['../solax-x1-hyb-lv','https://example.com/x.glb','unknown'])assert.throws(()=>libraryPath(id));assert.throws(()=>libraryPath(item.assetId,'../secret'));assert.throws(()=>libraryPanelSpec(item.assetId));
});
test('Sigen AIO with unknown battery capacity cannot produce fabricated self-use or savings',()=>{
  const item=libraryEquipment('sigenstor-neo',{id:'sigen'}),d=normalizeDelivery({equipment:[item],energy:{monthlyLoadKwh:1000},finance:{tariffVndKwh:3000}});
  let e=estimateDelivery(d,{kwp:10,grossMonthlyKwh:1200});assert.equal(e.selfUsedAnnualKwh,null);assert.equal(e.annualSavingsVnd,null);assert.ok(e.warnings.some(s=>s.includes('dung lượng')));
  d.equipment[0].capacityKwh=8;e=estimateDelivery(d,{kwp:10,grossMonthlyKwh:1200});assert.ok(e.selfUsedAnnualKwh>6000);assert.ok(e.months.every(m=>Math.abs(m.generatedKwh-m.selfUsedKwh-m.surplusKwh-m.batteryLossKwh)<1e-7));
});
test('equipment binding survives project JSON and normalization alongside panel provenance',()=>{
  const delivery=normalizeDelivery({equipment:[libraryEquipment('sigenstor-neo',{id:'sigen'})]}),scene={panelSpec:libraryPanelSpec('longi-650'),designModel:normalizeDesignModel({meta:{delivery}})};
  const again=JSON.parse(JSON.stringify(scene));const saved=normalizeDelivery(again.designModel.meta.delivery);assert.equal(equipmentLibraryAsset(saved.equipment[0]).id,'sigenstor-neo');assert.equal(panelLibraryAsset(again.panelSpec).id,'longi-650');assert.equal(equipmentBOM(saved)[0].assetId,'sigenstor-neo');
});
test('report includes Sigen capacity as unknown and has no invented storage savings',()=>{
  const delivery=normalizeDelivery({equipment:[libraryEquipment('sigenstor-neo',{id:'sigen'})],energy:{monthlyLoadKwh:1000},finance:{tariffVndKwh:3000}});
  const html=buildDeliveryReport({audience:'customer',delivery,panelSpec:libraryPanelSpec('longi-620'),facts:{kwp:10,panels:16,grossMonthlyKwh:1200},identity:{}});assert.ok(html.includes('SigenStor Neo'));assert.ok(html.includes('lưu trữ đã nhập Chưa có'));assert.ok(!html.includes('NaN'));
});
console.log(`${passed}/${passed} equipment library checks passed`);
