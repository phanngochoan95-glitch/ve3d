// Domain checks for measured equipment, monthly energy and immutable reports.
// No browser, account or external service is used.
import assert from 'node:assert/strict';
import {normalizeDelivery,equipmentIssues,estimateDelivery,validateTransferPanel,equipmentBOM,equipmentElevation,buildDeliveryReport} from '../design-delivery.js';
import {createProjectStore} from '../design-projects.js';
import {normalizeDesignModel} from '../design-model.js';

let passed=0;
const test=(name,fn)=>{fn();passed++;console.log('PASS '+name);};
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<=eps,`${a} != ${b}`);
const device=(patch={})=>({id:'inv-1',kind:'inverter',brand:'Fixture',model:'TEST ONLY',x:.3,y:.8,width:.5,height:.7,depth:.2,powerKw:10,clearance:{left:.1,right:.1,top:.1,bottom:.1},source:'Fixture, not a product datasheet',checkedAt:'2026-12-30',verified:true,...patch});
const delivery=(patch={})=>normalizeDelivery({wall:{width:3,height:2.8,measured:true},equipment:[device()],...patch});
const energy={specificYield:1400,source:'Test fixture, not site climate',asOf:'2026-12-30',monthlyLoadKwh:1000,dayLoadPct:50};
const facts={kwp:10,panels:16,solarFactor:.9,bifacialPct:5,shadingAnnualLoss_pct:10,grossMonthlyKwh:1200};

test('empty legacy scenes remain usable with unknown load, price and equipment',()=>{
  const d=normalizeDelivery(),e=estimateDelivery(d,facts);
  assert.equal(d.equipment.length,0);assert.equal(d.wall.measured,false);
  assert.equal(e.annualSavingsVnd,null);assert.equal(e.selfUsedAnnualKwh,null);
  near(e.generatedAnnualKwh,12960);assert.equal(e.mode,'editor-screening');
});
test('normalization is independent and survives design model/JSON roundtrip',()=>{
  const input=delivery(),model=normalizeDesignModel({meta:{delivery:input}});
  input.equipment[0].width=12;
  const actual=normalizeDelivery(JSON.parse(JSON.stringify(model)).meta.delivery);
  assert.equal(actual.equipment[0].width,.5);assert.equal(actual.wall.measured,true);
});
test('reject missing dimensions, duplicates, nonfinite and string numbers',()=>{
  for(const patch of[{width:null},{x:-1},{depth:NaN},{height:'700'},{model:''}])assert.throws(()=>delivery({equipment:[device(patch)]}));
  assert.throws(()=>delivery({equipment:[device(),device()]}));
  assert.throws(()=>normalizeDelivery({wall:{width:Infinity}}));
});
test('verified models require a dated reference and real dates',()=>{
  assert.throws(()=>delivery({equipment:[device({source:''})]}));
  assert.throws(()=>delivery({equipment:[device({checkedAt:'2026-02-30'})]}));
  assert.equal(delivery({equipment:[device({verified:false,source:'',checkedAt:''})]}).equipment[0].verified,false);
});
test('invalid optional objects are rejected rather than silently discarded',()=>{
  for(const raw of[{wall:false},{energy:0},{finance:'bad'},{customer:[]},{equipment:false}])assert.throws(()=>normalizeDelivery(raw));
});
test('physical overlap is detected and boundary contact is permitted',()=>{
  const overlap=delivery({equipment:[device(),device({id:'2',x:.7})]});
  assert.ok(equipmentIssues(overlap).some(i=>i.code==='OVERLAP'));
  const contact=delivery({equipment:[device({clearance:{left:0,right:0,top:0,bottom:0}}),device({id:'2',x:.8,clearance:{left:0,right:0,top:0,bottom:0}})]});
  assert.ok(!equipmentIssues(contact).some(i=>i.severity==='error'));
});
test('outside wall and manufacturer gaps are checked separately',()=>{
  assert.ok(equipmentIssues(delivery({equipment:[device({x:2.7})]})).some(i=>i.code==='OUTSIDE_WALL'));
  assert.ok(equipmentIssues(delivery({equipment:[device({x:.01})]})).some(i=>i.code==='WALL_CLEARANCE'));
  assert.ok(equipmentIssues(delivery({equipment:[device(),device({id:'2',x:.85})]})).some(i=>i.code==='DEVICE_CLEARANCE'));
});
test('one model with conflicting specs cannot silently share one BoM row',()=>{
  const d=delivery({equipment:[device(),device({id:'2',x:1.3,width:.6})]});
  assert.ok(equipmentIssues(d).some(i=>i.code==='MODEL_SPEC_CONFLICT'));
  assert.equal(equipmentBOM(d).length,2);
});
test('BoM aggregates quantities while retaining source object IDs',()=>{
  const rows=equipmentBOM(delivery({equipment:[device(),device({id:'2',x:1.3})]}));
  assert.equal(rows.length,1);assert.equal(rows[0].quantity,2);assert.deepEqual(rows[0].ids,['inv-1','2']);
});
test('grouped BoM retains every reference and never promotes an unverified item',()=>{
  const row=equipmentBOM(delivery({equipment:[device(),device({id:'2',x:1.3,verified:false,source:'Another reference'})]}))[0];
  assert.equal(row.verified,false);assert.equal(row.references.length,2);assert.ok(row.source.includes('Another reference'));
});
test('specific yield applies annual shading exactly once, without multiplying PR/orientation',()=>{
  const e=estimateDelivery(delivery({energy}),facts);
  near(e.grossAnnualKwh,14000);near(e.generatedAnnualKwh,12600);
  const changed=estimateDelivery(delivery({energy:{...energy,pr:.3}}),{...facts,solarFactor:.3,bifacialPct:50});
  near(changed.generatedAnnualKwh,e.generatedAnnualKwh);
});
test('irradiation takes precedence and PR has the expected linear effect',()=>{
  const d=delivery({energy:{...energy,monthlyIrradiation:Array(12).fill(4),pr:.8}});
  const a=estimateDelivery(d,facts),b=estimateDelivery({...d,energy:{...d.energy,pr:.4}},facts);
  assert.equal(a.mode,'irradiation');near(a.grossAnnualKwh,10*4*.8*.9*1.05*365);near(b.generatedAnnualKwh,a.generatedAnnualKwh/2);
});
test('external energy inputs require a reference and complete twelve months',()=>{
  assert.throws(()=>estimateDelivery(delivery({energy:{specificYield:1400}}),facts));
  assert.throws(()=>delivery({energy:{...energy,monthlyIrradiation:[4,4]}}));
  assert.throws(()=>delivery({energy:{...energy,monthlyIrradiation:Array(12).fill(null)}}));
  assert.throws(()=>estimateDelivery(delivery(),{...facts,grossMonthlyKwh:Infinity}));
});
test('monthly generation, load and battery losses conserve energy',()=>{
  const d=delivery({energy,finance:{tariffVndKwh:2500,investmentVnd:100000000,maintenanceVndYear:1000000},equipment:[device(),device({id:'b',kind:'battery',x:1.3,powerKw:null,capacityKwh:10})]});
  const e=estimateDelivery(d,facts);
  for(const m of e.months){near(m.generatedKwh,m.selfUsedKwh+m.surplusKwh+m.batteryLossKwh);near(m.loadKwh,m.selfUsedKwh+m.gridKwh);assert.ok(m.selfUsedKwh<=m.loadKwh);assert.ok(m.batteryKwh<=10*.9*31*.9);}
  near(e.annualSavingsVnd,e.selfUsedAnnualKwh*2500);
  near(e.simplePaybackYears,100000000/(e.annualSavingsVnd-1000000));
});
test('missing battery capacity prevents fabricated self-use and savings',()=>{
  const e=estimateDelivery(delivery({energy,finance:{tariffVndKwh:2500},equipment:[device({kind:'battery',capacityKwh:null})]}),facts);
  assert.equal(e.selfUsedAnnualKwh,null);assert.equal(e.annualSavingsVnd,null);assert.ok(e.generatedAnnualKwh>0);assert.ok(e.warnings.some(w=>w.includes('dung lượng')));
});
test('zero load and zero sun yield zero savings without infinite payback',()=>{
  const e=estimateDelivery(delivery({energy:{...energy,monthlyLoadKwh:0},finance:{investmentVnd:100,tariffVndKwh:2500}}),{...facts,kwp:0});
  assert.equal(e.annualSavingsVnd,0);assert.equal(e.simplePaybackYears,null);assert.equal(e.selfUsePct,null);
});
test('cashflow applies degradation and recurring maintenance transparently',()=>{
  const e=estimateDelivery(delivery({energy,finance:{tariffVndKwh:2500,maintenanceVndYear:1000000,degradationPct:1}}),facts);
  assert.equal(e.cashflow.length,25);near(e.cashflow[1].netVnd,e.annualSavingsVnd*.99-1000000);
});
const spec={brand:'Fixture',model:'640 W fixture',watt_wp:640,length_mm:2382,width_mm:1134,voc_v:52.66,vmp_v:44.33,bifacial:true,confirmed:true};
test('transfer accepts confirmed 640 W and other models with matching capacity',()=>{
  for(const wp of[450,620,640,650,710])assert.equal(validateTransferPanel({...spec,watt_wp:wp},{panels:9,kwp:Math.round(9*wp/10)/100}).watt_wp,wp);
});
test('transfer rejects stale or unconfirmed specs and malformed power',()=>{
  for(const p of[{panels:9,kwp:5.58},{panels:9,kwp:5.77},{panels:9,kwp:NaN},{panels:9,kwp:'5.76'},{panels:9.5,kwp:6.08}])assert.throws(()=>validateTransferPanel(spec,p));
  assert.throws(()=>validateTransferPanel({...spec,confirmed:false},{panels:9,kwp:5.76}));
  assert.throws(()=>validateTransferPanel({...spec,vmp_v:99},{panels:9,kwp:5.76}));
});
test('A/B keeps equipment and financial assumptions in independent snapshots',()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  let id=0;const store=createProjectStore({storage,idFactory:()=>`test-${++id}`});
  let p=store.create({scene:{designModel:normalizeDesignModel({meta:{delivery:delivery({energy})}})}}),a=p.activeVariantId;
  p=store.duplicateVariant(p.id,{expectedRevision:p.revision,name:'B'});
  p=store.updateVariant(p.id,{expectedRevision:p.revision,scene:{designModel:normalizeDesignModel({meta:{delivery:delivery({equipment:[],finance:{investmentVnd:12}})}})}});
  assert.equal(p.variants.find(v=>v.id===a).scene.designModel.meta.delivery.equipment.length,1);
  assert.equal(p.variants.find(v=>v.id!==a).scene.designModel.meta.delivery.finance.investmentVnd,12);
  assert.equal(store.import(JSON.stringify(store.export(p.id))).variants.length,2);
});
const reportInput={delivery:delivery({energy,customer:{name:'<img src=x onerror=alert(1)>',address:'A&B',designer:'Test only'}}),facts:{...facts,elec:{overV:[{id:'PRIVATE-STRING'}]}},panelSpec:spec,identity:{projectName:'Fixture <P>',variantName:'B',revision:7,snapshotSceneHash:'a'.repeat(64)},internalWarnings:['PRIVATE-WARNING']};
test('reports escape user text and isolate internal warnings from customer output',()=>{
  const customer=buildDeliveryReport(reportInput),internal=buildDeliveryReport({...reportInput,audience:'internal'});
  assert.ok(customer.includes('&lt;img'));assert.ok(!customer.includes('<img src=x'));assert.ok(customer.includes('A&amp;B'));
  assert.ok(!customer.includes('PRIVATE-WARNING'));assert.ok(!customer.includes('PRIVATE-STRING'));
  assert.ok(internal.includes('PRIVATE-WARNING'));assert.ok(internal.includes('PRIVATE-STRING'));
});
test('three report types share model, identity and snapshot; input remains unchanged',()=>{
  const before=JSON.stringify(reportInput);
  for(const audience of['customer','internal','equipment']){const h=buildDeliveryReport({...reportInput,audience});assert.ok(h.includes('TEST ONLY'));assert.ok(h.includes('a'.repeat(64)));assert.ok(h.includes('r7'));}
  assert.equal(JSON.stringify(reportInput),before);
  assert.throws(()=>buildDeliveryReport({...reportInput,audience:'invalid'}));
});
test('elevation shows wall dimensions and derives numbered device blocks',()=>{
  const svg=equipmentElevation(delivery());assert.ok(svg.includes('<svg'));assert.ok(svg.includes('3.000 mm'));assert.ok(svg.includes('>1</text>'));
});
console.log(`${passed}/${passed} delivery checks passed`);
