import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateEnergyFlow, describeEnergyFlow } from '../energy-model.js';
import { placeEnergyTags } from '../energy-layout.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test('sun: load, charge and export conserve power', () => {
  const flow = calculateEnergyFlow({installedKwp: 10, inverterKw: 10, loadKw: 2, batteryKw: 3});
  close(flow.pvKw, 9); close(flow.batteryChargeKw, 3); close(flow.gridExportKw, 4); close(flow.servedLoadKw, 2); close(flow.balanceErrorKw, 0);
});
test('grid-only inverter stops during an outage, including full sunshine', () => {
  const flow = calculateEnergyFlow({installedKwp:10, topology:'grid', gridAvailable:false});
  close(flow.pvKw, 0); close(flow.servedLoadKw,0); close(flow.batteryDischargeKw,0);
  assert.equal(flow.status,'anti-islanding'); assert.match(describeEnergyFlow(flow).body,/EPS/);
});
test('hybrid EPS supplies only available power, reports unmet load', () => {
  const flow = calculateEnergyFlow({installedKwp:0, weather:'night', loadKw:7, batteryKw:3, gridAvailable:false});
  close(flow.servedLoadKw,3); close(flow.unservedLoadKw,4); close(flow.gridImportKw,0);
});
test('reserve, empty and full storage enforce direction limits', () => {
  for(const batterySoc of [0, 20]) close(calculateEnergyFlow({weather:'night',batterySoc}).batteryDischargeKw,0);
  close(calculateEnergyFlow({installedKwp:10,batterySoc:100}).batteryChargeKw,0);
});
test('without grid or battery there is no assumed backup', () => {
  const flow = calculateEnergyFlow({installedKwp:10,batteryEnabled:false,gridAvailable:false});
  close(flow.servedLoadKw,0); close(flow.pvKw,0);
});
test('zero-export curtails surplus without exporting or charging a full battery', () => {
  const flow = calculateEnergyFlow({installedKwp:10,inverterKw:10,loadKw:1,batterySoc:100,allowExport:false});
  close(flow.pvKw,1); close(flow.curtailedPvKw,8); close(flow.gridExportKw,0);
});
test('inverter AC rating caps combined PV and battery output', () => {
  const flow = calculateEnergyFlow({installedKwp:2, inverterKw:3,loadKw:8,batteryKw:8});
  close(flow.inverterToBusKw,3); close(flow.gridImportKw,5);
});
test('all scenario combinations conserve power and forbid opposite simultaneous flows', () => {
  let count=0;
  for(const installedKwp of [0,2,8,30]) for(const weather of ['sun','cloud','rain','night'])
    for(const loadKw of [0,1,6,15]) for(const batterySoc of [0,20,70,100])
      for(const topology of ['grid','hybrid']) for(const gridAvailable of [false,true]) for(const allowExport of [false,true]) {
        const flow=calculateEnergyFlow({installedKwp,weather,loadKw,batterySoc,topology,gridAvailable,allowExport});
        close(flow.balanceErrorKw,0);
        assert.ok(flow.batteryChargeKw*flow.batteryDischargeKw<1e-8);
        assert.ok(flow.gridImportKw*flow.gridExportKw<1e-8);
        assert.ok(flow.pvKw<=flow.availablePvKw+1e-8);
        assert.ok(flow.servedLoadKw<=loadKw+1e-8);
        assert.ok(flow.inverterToBusKw<=flow.config.inverterKw+1e-8);
        close(flow.servedLoadKw+flow.unservedLoadKw,loadKw);
        if(!gridAvailable) close(flow.gridExportKw+flow.gridImportKw,0);
        count++;
      }
  assert.equal(count,2048);
});
test('invalid inputs cannot produce NaN, negative power or change input objects', () => {
  const input=Object.freeze({installedKwp:Infinity,loadKw:-4,inverterKw:NaN,batterySoc:110,weather:'unknown'});
  const flow=calculateEnergyFlow(input);
  for(const [key,value]of Object.entries(flow)) if(typeof value==='number') assert.ok(Number.isFinite(value)&&value>=0,key);
  assert.equal(flow.config.installedKwp,0); assert.equal(flow.config.batterySoc,100);
});
test('seven coincident labels including a main-board label fit a phone stage',()=>{
  const items=Array.from({length:7},(_,i)=>({key:String(i),x:195,y:150,width:i===6?132:80,height:36,visible:true}));
  const result=placeEnergyTags(items,390,300,{top:36,bottom:65});
  for(let i=0;i<result.length;i++){
    const a=result[i];assert.ok(a.x-a.width/2>=0&&a.x+a.width/2<=390&&a.y-a.height>=36&&a.y<=235);
    for(const b of result.slice(i+1))assert.ok(Math.abs(a.x-b.x)>=(a.width+b.width)/2||a.y<=b.y-b.height||b.y<=a.y-a.height);
  }
});

test('rain is a distinct illustration using the same accepted scenario irradiance as clouds',()=>{
  const rain=calculateEnergyFlow({installedKwp:5.58,weather:'rain'}),cloud=calculateEnergyFlow({installedKwp:5.58,weather:'cloud'});
  assert.equal(rain.config.weather,'rain');close(rain.availablePvKw,cloud.availablePvKw);assert.match(describeEnergyFlow(rain).body,/mưa/);
});
