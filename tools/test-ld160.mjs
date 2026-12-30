import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {libraryAsset,libraryEquipment,libraryPath,equipmentLibraryAsset,PUBLIC_EQUIPMENT_CATALOG} from '../design-equipment-library.js';
import {normalizeDelivery,equipmentBOM,estimateDelivery,buildDeliveryReport} from '../design-delivery.js';
import {normalizeDesignModel} from '../design-model.js';

let count=0;
const test=(name,fn)=>{fn();count++;console.log('PASS '+name);};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const asset=libraryAsset('solax-ld160');
test('all LD160 imported files match their manifest and exact supplied GLB',()=>{
  const manifest=JSON.parse(fs.readFileSync(new URL('../assets/nang-ke-chuyen/ld160-manifest.json',import.meta.url)));
  assert.equal(manifest.files.length,8);for(const f of manifest.files){const data=fs.readFileSync(new URL('../assets/nang-ke-chuyen/'+f.path,import.meta.url));assert.equal(data.length,f.bytes);assert.equal(sha(data),f.sha256);}
  assert.equal(sha(fs.readFileSync(new URL('../'+libraryPath(asset.id),import.meta.url))),asset.sha256_glb);assert.ok(PUBLIC_EQUIPMENT_CATALOG.some(a=>a.id===asset.id));
});
test('LD160 is a standalone floor battery with nominal 16 kWh, no inverter power',()=>{
  const item=libraryEquipment(asset.id,{id:'ld160'});assert.equal(item.kind,'battery');assert.equal(item.model,'TSYS-LD160 / TB-LD160');assert.equal(item.y,0);assert.equal(item.capacityKwh,16);assert.equal(item.powerKw,null);assert.deepEqual([item.width,item.height,item.depth],[.356,.953,.289]);assert.equal(item.verified,false);assert.equal(item.checkedAt,'');assert.ok(Object.values(item.clearance).every(v=>v===null));
});
test('source conditions preserve Preliminary, IP40 and usable DC distinctions',()=>{
  const text=JSON.stringify(asset);assert.ok(text.includes('Preliminary'));assert.ok(text.includes('IP40'));assert.equal(asset.usableDcKwh,15.2);assert.equal(asset.nominalCapacityKwh,16);assert.ok(asset.capacityNote.includes('áp dụng riêng'));assert.ok(asset.sources.every(s=>!s.path));
});
test('LD160 nominal energy receives the entered usable percentage exactly once',()=>{
  const d=normalizeDelivery({equipment:[libraryEquipment(asset.id,{id:'ld160'})],energy:{monthlyLoadKwh:100000,dayLoadPct:0,usableBatteryPct:95,roundTripPct:100}}),e=estimateDelivery(d,{kwp:1000,grossMonthlyKwh:100000});
  assert.ok(Math.abs(e.selfUsedAnnualKwh-16*.95*365)<1e-6);assert.ok(e.months.every(m=>Math.abs(m.generatedKwh-m.selfUsedKwh-m.surplusKwh-m.batteryLossKwh)<1e-6));
});
test('two LD160 units aggregate as batteries and persist model binding through JSON',()=>{
  const delivery=normalizeDelivery({equipment:[libraryEquipment(asset.id,{id:'a'}),libraryEquipment(asset.id,{id:'b',x:1})]}),model=normalizeDesignModel({meta:{delivery}}),back=normalizeDelivery(JSON.parse(JSON.stringify(model)).meta.delivery),bom=equipmentBOM(back);assert.equal(bom.length,1);assert.equal(bom[0].quantity,2);assert.equal(bom[0].capacityKwh,16);assert.ok(back.equipment.every(i=>equipmentLibraryAsset(i).id===asset.id));
});
test('manual geometry edits detach LD160 appearance without inventing approval',()=>{
  const item=libraryEquipment(asset.id,{id:'ld160'});assert.equal(equipmentLibraryAsset({...item,height:1}),null);assert.equal(equipmentLibraryAsset({...item,model:'LD16'}),null);assert.equal(item.verified,false);
});
test('reports retain the correct LD160 model and nominal storage energy',()=>{
  const html=buildDeliveryReport({delivery:{equipment:[libraryEquipment(asset.id,{id:'ld160'})]},facts:{kwp:10,panels:16,grossMonthlyKwh:1200},panelSpec:{brand:'fixture',model:'test'},identity:{},audience:'customer'});assert.ok(html.includes('TSYS-LD160 / TB-LD160'));assert.ok(html.includes('16 kWh'));assert.ok(!html.includes('NaN'));
});
console.log(`${count}/${count} LD160 checks passed`);
