import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {SIGEN_COMPONENTS,PUBLIC_EQUIPMENT_CATALOG,libraryEquipment,libraryPath,sigenAssembly,splitLegacySigen,equipmentLibraryAsset} from '../design-equipment-library.js';
import {normalizeDelivery,equipmentIssues,equipmentBOM,estimateDelivery,buildDeliveryReport} from '../design-delivery.js';
import {normalizeDesignModel} from '../design-model.js';

let count=0,seq=0;
const idFactory=()=>`part-${++seq}`;
const test=(name,fn)=>{fn();count++;console.log('PASS '+name);};
const delivery=items=>normalizeDelivery({wall:{width:3,height:2.8,measured:true},equipment:items,energy:{monthlyLoadKwh:1000},finance:{tariffVndKwh:3000}});
const facts={kwp:10,grossMonthlyKwh:1200,panels:16};
test('three standalone GLBs have their own geometry and preserve the source component only',()=>{
  assert.equal(SIGEN_COMPONENTS.length,3);assert.equal(PUBLIC_EQUIPMENT_CATALOG.length,8);assert.ok(!PUBLIC_EQUIPMENT_CATALOG.some(a=>a.id==='sigenstor-neo'));
  for(const a of SIGEN_COMPONENTS){const bytes=fs.readFileSync(new URL('../'+libraryPath(a.id),import.meta.url));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),a.sha256_glb);assert.equal(bytes.readUInt32LE(8),bytes.length);const j=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());const groups=j.nodes.map(n=>n.name);assert.ok(groups.includes(a.source_group));assert.ok(SIGEN_COMPONENTS.filter(other=>other.id!==a.id).every(other=>!groups.includes(other.source_group)));assert.ok(j.meshes.length>0);assert.ok(j.bufferViews.every(v=>v.byteOffset+v.byteLength<=j.buffers[0].byteLength));}
});
test('EC, battery and base presets have separate roles and never infer a rating',()=>{
  for(const [id,kind]of[['sigen-neo-ec','inverter'],['sigen-neo-bat','battery'],['sigen-neo-base','base']]){const p=libraryEquipment(id,{id:idFactory()});assert.equal(p.kind,kind);assert.equal(p.powerKw,null);assert.equal(p.capacityKwh,null);assert.equal(equipmentLibraryAsset(p).id,id);}
});
test('the default assembly contains only inverter and base, 410mm high',()=>{
  const items=sigenAssembly({idFactory});assert.deepEqual(items.map(i=>i.assetId),['sigen-neo-ec','sigen-neo-base']);assert.equal(items.length,2);assert.ok(Math.abs(Math.max(...items.map(i=>i.y+i.height))-.410)<1e-9);assert.deepEqual(equipmentIssues(delivery(items)).filter(i=>i.severity==='error'),[]);
});
test('adding a battery stacks three parts without overlap, total 705mm',()=>{
  const items=sigenAssembly({includeBattery:true,idFactory});assert.deepEqual(items.map(i=>i.kind),['inverter','battery','base']);assert.equal(new Set(items.map(i=>i.id)).size,3);assert.ok(Math.abs(Math.max(...items.map(i=>i.y+i.height))-.705)<1e-9);assert.deepEqual(equipmentIssues(delivery(items)).filter(i=>i.severity==='error'),[]);
});
test('no-battery configuration ignores a stale capacity value and calculates direct self-use only',()=>{
  const d=delivery(sigenAssembly({includeBattery:false,capacityKwh:8,idFactory}));assert.ok(d.equipment.every(i=>i.capacityKwh===null));const e=estimateDelivery(d,facts);assert.equal(e.selfUsedAnnualKwh,6000);assert.equal(e.annualSavingsVnd,18000000);assert.equal(e.batteryLossAnnualKwh,0);assert.ok(e.months.every(m=>m.batteryKwh===0));
});
test('unknown battery capacity blocks storage savings; a stated capacity restores the energy balance',()=>{
  const unknown=estimateDelivery(delivery(sigenAssembly({includeBattery:true,idFactory})),facts);assert.equal(unknown.selfUsedAnnualKwh,null);assert.equal(unknown.annualSavingsVnd,null);
  const known=estimateDelivery(delivery(sigenAssembly({includeBattery:true,capacityKwh:8,powerKw:6,idFactory})),facts);assert.ok(known.selfUsedAnnualKwh>6000);assert.ok(known.months.every(m=>Math.abs(m.generatedKwh-m.selfUsedKwh-m.surplusKwh-m.batteryLossKwh)<1e-7));
});
test('base rejects electrical ratings and never becomes a battery in the BOM',()=>{
  const base=libraryEquipment('sigen-neo-base',{id:idFactory()});assert.throws(()=>delivery([{...base,capacityKwh:8}]));assert.throws(()=>delivery([{...base,powerKw:6}]));assert.equal(equipmentBOM(delivery([base]))[0].kind,'base');
});
test('legacy combined records split explicitly while preserving position and selected ratings',()=>{
  const legacy=libraryEquipment('sigenstor-neo',{id:'original',x:1.2,y:.2});legacy.powerKw=6;legacy.capacityKwh=8;
  const full=splitLegacySigen(legacy,{idFactory});assert.equal(full.length,3);assert.equal(full[0].id,'original');assert.equal(full[0].powerKw,6);assert.equal(full[1].capacityKwh,8);assert.equal(full[0].x,1.2);assert.equal(full[2].y,.2);
  const without=splitLegacySigen(legacy,{includeBattery:false,idFactory});assert.equal(without.length,2);assert.ok(without.every(i=>i.capacityKwh===null));assert.equal(legacy.kind,'all-in-one');assert.equal(legacy.capacityKwh,8);
});
test('split records and separate BOM quantities survive scene JSON without adding a battery',()=>{
  const source=normalizeDesignModel({meta:{delivery:delivery(sigenAssembly({idFactory}))}}),back=normalizeDesignModel(JSON.parse(JSON.stringify(source))),d=normalizeDelivery(back.meta.delivery);assert.deepEqual(d,source.meta.delivery);const rows=equipmentBOM(d);assert.equal(rows.length,2);assert.ok(!rows.some(i=>i.kind==='battery'||i.kind==='all-in-one'));
});
test('reports for the no-battery assembly contain EC and base, with zero storage capacity',()=>{
  const html=buildDeliveryReport({delivery:delivery(sigenAssembly({idFactory})),panelSpec:{brand:'LONGi',model:'fixture'},facts,identity:{},audience:'customer'});assert.ok(html.includes('SigenStor Neo EC'));assert.ok(html.includes('SigenStor Neo Base'));assert.ok(!html.includes('SigenStor Neo BAT'));assert.ok(html.includes('lưu trữ đã nhập 0'));
});
console.log(`${count}/${count} Sigen component checks passed`);
