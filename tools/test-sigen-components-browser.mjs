// Isolated Chrome UI checks and real component previews. Never opens user storage.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {startStaticServer} from './serve-static.mjs';
import {SIGEN_COMPONENTS} from '../design-equipment-library.js';

const {chromium}=createRequire(import.meta.url)(process.env.SOLAR3D_PLAYWRIGHT_PATH||'playwright');
const root=fileURLToPath(new URL('..',import.meta.url)),arg=process.argv.find(a=>a.startsWith('--output='));
const output=arg?path.resolve(arg.slice(9)):await fs.mkdtemp(path.join(os.tmpdir(),'solar3d-sigen-'));
await fs.mkdir(output,{recursive:true});
const server=await startStaticServer(root,0),url='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1,acceptDownloads:true});
const page=await context.newPage(),errors=[],results=[];
page.on('pageerror',error=>errors.push(error.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.addInitScript(()=>localStorage.setItem('solar3d.tour_done_v1','1'));
const scene=()=>page.evaluate(()=>window.__solar.collectState());
const parts=()=>page.evaluate(()=>window.__solar.state.designModel.meta.delivery.equipment);
const shot=name=>page.screenshot({path:path.join(output,name+'.jpg'),type:'jpeg',quality:90});
const check=async(name,fn)=>{try{const detail=await fn();results.push({name,pass:true,detail});console.log('PASS '+name);}catch(error){results.push({name,pass:false,error:error.message});console.error('FAIL '+name+': '+error.message);await shot('failure-'+results.length).catch(()=>{});throw error;}};
const library=async()=>{if(!await page.locator('#deliveryDialog').evaluate(d=>d.open))await page.locator('#equipmentLibraryOpenBtn').click();else await page.getByRole('tab',{name:'Thư viện thiết bị',exact:true}).click();};
const ready=async n=>page.getByRole('status').filter({hasText:'Đã tải '+n+' mẫu 3D'}).waitFor({timeout:30000});
try{
  await page.goto(url,{waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.__solar?.design);
  await page.evaluate(()=>{const S=window.__solar,base=S.collectState();if(!S.applyState({...base,roofType:'bang',houseW:9,houseL:11,wallH:3,strings:[{id:101,slopeKey:'bang',count:9,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]}))throw Error('Fixture rejected');S.resetDesignHistory();});
  for(const asset of SIGEN_COMPONENTS)await check(asset.id+' independently renders the correct group, dimensions and origin',async()=>{
    const data=await page.evaluate(async id=>{
      const {mountLibraryModelView,loadLibraryModel}=await import('/design-model-assets.js'),T=window.__solar.THREE;
      const host=document.createElement('div');host.style.cssText='position:fixed;inset:0;width:560px;height:360px;z-index:9999';document.body.append(host);
      const view=mountLibraryModelView(host,id);await view.ready;const png=view.snapshot(),model=await loadLibraryModel(id),box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3()),names=[];let meshes=0;model.traverse(o=>{names.push(o.name);if(o.isMesh)meshes++;});view.dispose();host.remove();return{png,dimensions:[size.x,size.y,size.z].map(v=>v*1000),minY:box.min.y,names,meshes};
    },asset.id);
    data.dimensions.forEach((v,i)=>assert.ok(Math.abs(v-asset.dimensions_mm[i])<.1));assert.ok(Math.abs(data.minY)<.0001);assert.ok(data.names.includes(asset.source_group));assert.ok(SIGEN_COMPONENTS.filter(a=>a.id!==asset.id).every(a=>!data.names.includes(a.source_group)));assert.ok(data.meshes>0);
    const png=Buffer.from(data.png.split(',')[1],'base64');assert.ok(png.length>1000);await fs.writeFile(path.join(output,asset.id+'.png'),png);
    const preview=path.join(root,'assets/nang-ke-chuyen/models',asset.id,'preview.png');try{await fs.access(preview);}catch{await fs.writeFile(preview,png,{flag:'wx'});}return{dimensions:data.dimensions,meshes:data.meshes};
  });
  await check('library exposes eight models with separate Sigen EC, battery and base',async()=>{
    await library();assert.equal(await page.locator('.delivery-library-card').count(),8);
    for(const a of SIGEN_COMPONENTS){await page.getByRole('button',{name:'Xem '+a.title,exact:true}).click();await page.getByRole('status').filter({hasText:'Đã tải 3D · kéo để xoay'}).waitFor();}
    await page.waitForFunction(()=>[...document.querySelectorAll('.delivery-library-card img')].every(i=>i.complete&&i.naturalWidth>0));await shot('separate-library');
  });
  await check('default no-battery preset adds EC and base only, with usable 3D preview and zero storage',async()=>{
    await page.getByRole('button',{name:'Bộ Sigen không pin',exact:true}).click();assert.equal(await page.locator('#delivery-sigen-battery').isChecked(),false);assert.equal(await page.locator('#delivery-sigen-capacity').isDisabled(),true);
    await page.locator('#delivery-sigen-power').fill('6');await page.getByRole('button',{name:'Thêm bộ Sigen vào phương án',exact:true}).click();await ready(2);
    const items=await parts();assert.deepEqual(items.map(i=>i.kind),['inverter','base']);assert.ok(items.every(i=>i.capacityKwh===null));assert.ok(Math.abs(Math.max(...items.map(i=>i.y+i.height))-.410)<1e-9);
    const stats=await page.evaluate(async()=>{const {estimateDelivery}=await import('/design-delivery.js'),d=structuredClone(window.__solar.state.designModel.meta.delivery);d.energy.monthlyLoadKwh=1000;d.finance.tariffVndKwh=3000;const e=estimateDelivery(d,window.__solar.buildReportFacts());return{battery:e.months.map(m=>m.batteryKwh),savings:e.annualSavingsVnd};});assert.ok(stats.battery.every(v=>v===0));assert.equal(typeof stats.savings,'number');await shot('no-battery-assembly');
  });
  await check('toggling the battery off drops a typed capacity, and Undo/Redo changes the whole assembly',async()=>{
    await library();await page.getByRole('button',{name:'Bộ Sigen có pin',exact:true}).click();await page.locator('#delivery-sigen-x').fill('1700');await page.locator('#delivery-sigen-power').fill('6');await page.locator('#delivery-sigen-capacity').fill('8');await page.locator('#delivery-sigen-battery').uncheck();assert.equal(await page.locator('#delivery-sigen-capacity').isDisabled(),true);await page.getByRole('button',{name:'Thêm bộ Sigen vào phương án',exact:true}).click();await ready(4);assert.ok((await parts()).every(i=>i.kind!=='battery'&&i.capacityKwh===null));
    await page.evaluate(()=>{const S=window.__solar;S.undo();if(S.state.designModel.meta.delivery.equipment.length!==2)throw Error('Undo must remove two parts');S.redo();if(S.state.designModel.meta.delivery.equipment.length!==4)throw Error('Redo must restore two parts');S.undo();});
  });
  await check('battery-enabled configuration adds one separate BAT and leaves kWh unknown until entered',async()=>{
    await library();await page.getByRole('button',{name:'Bộ Sigen có pin',exact:true}).click();await page.locator('#delivery-sigen-x').fill('1700');await page.locator('#delivery-sigen-power').fill('6');assert.equal(await page.locator('#delivery-sigen-capacity').inputValue(),'');await page.getByRole('button',{name:'Thêm bộ Sigen vào phương án',exact:true}).click();await ready(5);
    const items=await parts();assert.equal(items.filter(i=>i.kind==='battery').length,1);assert.equal(items.find(i=>i.kind==='battery').capacityKwh,null);
    const info=await page.evaluate(async()=>{const {equipmentBOM,estimateDelivery}=await import('/design-delivery.js'),d=structuredClone(window.__solar.state.designModel.meta.delivery);d.energy.monthlyLoadKwh=1000;return{rows:equipmentBOM(d).map(i=>({kind:i.kind,n:i.quantity})),selfUse:estimateDelivery(d,window.__solar.buildReportFacts()).selfUsedAnnualKwh};});assert.deepEqual(info.rows,[{kind:'inverter',n:2},{kind:'base',n:2},{kind:'battery',n:1}]);assert.equal(info.selfUse,null);await shot('with-and-without-battery');
  });
  await check('existing combined Sigen records can explicitly convert to two or three parts with Undo',async()=>{
    await page.evaluate(async()=>{const S=window.__solar,{libraryEquipment}=await import('/design-equipment-library.js'),d=structuredClone(S.state.designModel.meta.delivery),item=libraryEquipment('sigenstor-neo',{id:'legacy-sigen',x:.3,y:0});item.powerKw=6;item.capacityKwh=8;d.equipment=[item];await S.design.action({type:'set-delivery',delivery:d});});
    await page.getByRole('tab',{name:'Thiết bị / tường',exact:true}).click();await page.getByRole('button',{name:'Đổi thành biến tần + đế',exact:true}).click();assert.deepEqual((await parts()).map(i=>i.kind),['inverter','base']);assert.ok((await parts()).every(i=>i.capacityKwh===null));
    await page.evaluate(()=>window.__solar.undo());await page.getByRole('tab',{name:'Thiết bị / tường',exact:true}).click();await page.getByRole('button',{name:'Tách thành 3 phần',exact:true}).click();const items=await parts();assert.deepEqual(items.map(i=>i.kind),['inverter','battery','base']);assert.equal(items[0].powerKw,6);assert.equal(items[1].capacityKwh,8);
  });
  await check('each standalone GLB downloads with matching component hash',async()=>{
    for(const a of SIGEN_COMPONENTS){await library();await page.getByRole('button',{name:'Xem '+a.title,exact:true}).click();const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Tải GLB',exact:true}).click()]);const file=path.join(output,download.suggestedFilename());await download.saveAs(file);assert.equal(crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex'),a.sha256_glb);}
  });
  await check('no-battery scene persists across JSON/reload and quote/report contain no BAT',async()=>{
    await page.evaluate(async()=>{const S=window.__solar,{sigenAssembly}=await import('/design-equipment-library.js'),d=structuredClone(S.state.designModel.meta.delivery);d.equipment=sigenAssembly({includeBattery:false,powerKw:6});d.customer.name='DEMO · Sigen không pin';d.energy.monthlyLoadKwh=1000;d.finance.tariffVndKwh=3000;await S.design.action({type:'set-delivery',delivery:d});const scene=S.collectState();if(!S.applyState(JSON.parse(JSON.stringify(scene))))throw Error('JSON rejected');S.saveAuto();});
    const saved=await scene();await fs.writeFile(path.join(output,'sigen-no-battery-demo.json'),JSON.stringify(saved,null,2));await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.__solar?.design);assert.deepEqual((await scene()).designModel.meta.delivery,saved.designModel.meta.delivery);
    const result=await page.evaluate(async()=>{const S=window.__solar,p=S.prepareBaoGiaPayload(),{buildDeliveryReport}=await import('/design-delivery.js'),html=buildDeliveryReport({delivery:S.state.designModel.meta.delivery,panelSpec:S.getPanelSpec(),facts:S.buildReportFacts(),identity:{},audience:'customer'});return{items:p.equipmentLayout.equipment,bom:p.equipmentBOM,estimate:p.deliveryEstimate,html};});assert.deepEqual(result.items.map(i=>i.kind),['inverter','base']);assert.ok(!result.bom.some(i=>i.kind==='battery'||i.kind==='all-in-one'));assert.equal(result.estimate.batteryLossAnnualKwh,0);assert.ok(result.estimate.months.every(m=>m.batteryKwh===0));assert.ok(result.html.includes('SigenStor Neo EC')&&result.html.includes('SigenStor Neo Base')&&!result.html.includes('SigenStor Neo BAT'));await fs.writeFile(path.join(output,'no-battery-report.html'),result.html);delete result.html;await fs.writeFile(path.join(output,'no-battery-payload-summary.json'),JSON.stringify(result,null,2));
    await page.locator('#deliveryOpenBtn').click();await page.getByRole('button',{name:'Xem thiết bị 3D',exact:true}).click();await ready(2);await shot('no-battery-final');
    const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Lưu ảnh thiết bị 3D',exact:true}).click()]);await download.saveAs(path.join(output,'sigen-no-battery.png'));
  });
  await check('mobile layout keeps the no-battery preview and separate BOM accessible at 390px',async()=>{
    await page.setViewportSize({width:390,height:844});await page.locator('.delivery-preview').scrollIntoViewIfNeeded();await ready(2);const size=await page.locator('#deliveryDialog').evaluate(d=>({scroll:d.scrollWidth,client:d.clientWidth}));assert.ok(size.scroll<=size.client+1);await shot('no-battery-mobile');return size;
  });
  await check('no JavaScript or console errors during component loading, conversion and export',async()=>assert.deepEqual(errors,[]));
}finally{
  await fs.writeFile(path.join(output,'browser-checks.json'),JSON.stringify({url,results,errors},null,2));await context.close();await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}
console.log(`${results.filter(r=>r.pass).length}/${results.length} Sigen browser checks passed; evidence: ${output}`);
