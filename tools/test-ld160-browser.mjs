import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {startStaticServer} from './serve-static.mjs';
import {libraryAsset} from '../design-equipment-library.js';

const {chromium}=createRequire(import.meta.url)(process.env.SOLAR3D_PLAYWRIGHT_PATH||'playwright');
const root=fileURLToPath(new URL('..',import.meta.url)),arg=process.argv.find(a=>a.startsWith('--output='));
const output=arg?path.resolve(arg.slice(9)):await fs.mkdtemp(path.join(os.tmpdir(),'ve3d-ld160-'));
await fs.mkdir(output,{recursive:true});
const server=await startStaticServer(root,0),url='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1,acceptDownloads:true}),page=await context.newPage();
const results=[],errors=[],asset=libraryAsset('solax-ld160');
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.addInitScript(()=>localStorage.setItem('solar3d.tour_done_v1','1'));
const shot=name=>page.screenshot({path:path.join(output,name+'.jpg'),type:'jpeg',quality:90});
const check=async(name,fn)=>{try{const detail=await fn();results.push({name,pass:true,detail});console.log('PASS '+name);}catch(error){results.push({name,pass:false,error:error.message});await shot('failure-'+results.length).catch(()=>{});throw error;}};
try{
  await page.goto(url,{waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.__solar?.design);
  await page.evaluate(()=>{const S=window.__solar,base=S.collectState();if(!S.applyState({...base,roofType:'bang',houseW:9,houseL:11,wallH:3,strings:[{id:101,slopeKey:'bang',count:9,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]}))throw Error('Fixture rejected');});
  await check('LD160 library model renders at native dimensions with its caster and top connection groups',async()=>{
    await page.locator('#equipmentLibraryOpenBtn').click();await page.getByRole('button',{name:'Xem SolaX LD160',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã tải 3D · kéo để xoay'}).waitFor({timeout:30000});
    const info=await page.evaluate(async()=>{const {loadLibraryModel}=await import('/design-model-assets.js'),T=window.__solar.THREE,model=await loadLibraryModel('solax-ld160'),box=new T.Box3().setFromObject(model),s=box.getSize(new T.Vector3()),names=[];let meshes=0;model.traverse(o=>{names.push(o.name);if(o.isMesh)meshes++;});return{dimensions:[s.x,s.y,s.z].map(v=>v*1000),names,meshes};});
    info.dimensions.forEach((v,i)=>assert.ok(Math.abs(v-asset.dimensions_mm[i])<.1));assert.ok(info.names.includes('LD160_four_castors'));assert.ok(info.names.includes('LD160_top_connections'));assert.equal(info.meshes,85);await shot('ld160-library');return{dimensions:info.dimensions,meshes:info.meshes};
  });
  await check('top view and source conditions are visible for the LD160',async()=>{
    assert.equal(await page.getByRole('button',{name:'Phía trên',exact:true}).count(),1);await page.getByRole('button',{name:'Phía trên',exact:true}).click();await shot('ld160-top');
    const text=await page.locator('.delivery-library-detail').innerText();assert.ok(text.includes('Preliminary'));assert.ok(text.includes('IP40'));assert.ok(text.includes('16 kWh danh định'));assert.ok(text.includes('15,2 kWh'));await page.getByRole('button',{name:'Phối cảnh',exact:true}).click();
  });
  await check('GLB download is byte-identical to the source model',async()=>{
    const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Tải GLB',exact:true}).click()]);const file=path.join(output,download.suggestedFilename());await download.saveAs(file);assert.equal(crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex'),asset.sha256_glb);
  });
  await check('selecting LD160 fills a floor battery with 16 nominal kWh and retains unverified clearances',async()=>{
    await page.locator('[data-library-use="solax-ld160"]').click();assert.equal(await page.locator('#delivery-kind').inputValue(),'battery');assert.equal(await page.locator('#delivery-capacity').inputValue(),'16');assert.equal(await page.locator('#delivery-power').isDisabled(),true);assert.equal(await page.locator('#delivery-y').inputValue(),'0');assert.equal(await page.locator('#delivery-verified').isChecked(),false);assert.equal(await page.locator('#delivery-gap-left').inputValue(),'');await page.getByRole('button',{name:'Thêm vào phương án',exact:true}).click();
    await page.waitForFunction(()=>window.__solar.state.designModel.meta.delivery.equipment.length===1);const item=await page.evaluate(()=>window.__solar.state.designModel.meta.delivery.equipment[0]);assert.equal(item.assetId,'solax-ld160');assert.equal(item.capacityKwh,16);assert.equal(item.powerKw,null);
  });
  await check('placed LD160 loads the actual model and exports a valid PNG',async()=>{
    await page.getByRole('button',{name:'Xem thiết bị 3D',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã tải 1 mẫu 3D'}).waitFor();await shot('ld160-placed');const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Lưu ảnh thiết bị 3D',exact:true}).click()]);const file=path.join(output,'ld160-placed.png');await download.saveAs(file);const png=await fs.readFile(file);assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.ok(png.readUInt32BE(16)>=300);
  });
  await check('Undo/Redo, JSON and autosave reload preserve LD160 without changing the panel spec',async()=>{
    const saved=await page.evaluate(()=>{const S=window.__solar;S.undo();if(S.state.designModel.meta.delivery?.equipment?.length)throw Error('Undo failed');S.redo();const before=S.collectState();before.designModel.meta.delivery.customer.name='DEMO · LD160';if(!S.applyState(JSON.parse(JSON.stringify(before))))throw Error('JSON rejected');S.saveAuto();return S.collectState();});await fs.writeFile(path.join(output,'ld160-demo.json'),JSON.stringify(saved,null,2));await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.__solar?.design);const after=await page.evaluate(()=>window.__solar.collectState());assert.deepEqual(after.designModel.meta.delivery,saved.designModel.meta.delivery);assert.deepEqual(after.panelSpec,saved.panelSpec);
  });
  await check('quote payload and report retain LD160, nominal capacity and source while pricing stays unmapped',async()=>{
    const result=await page.evaluate(async()=>{const S=window.__solar,p=S.prepareBaoGiaPayload(),{buildDeliveryReport}=await import('/design-delivery.js'),html=buildDeliveryReport({delivery:S.state.designModel.meta.delivery,facts:S.buildReportFacts(),panelSpec:S.getPanelSpec(),audience:'equipment',identity:{}});return{equipment:p.equipmentLayout.equipment,bom:p.equipmentBOM,pricing:p.equipmentPricingStatus,html};});assert.equal(result.equipment[0].assetId,'solax-ld160');assert.equal(result.equipment[0].capacityKwh,16);assert.equal(result.bom[0].kind,'battery');assert.equal(result.pricing,'unmapped');assert.ok(result.equipment[0].source.includes('DS_LD143-LD160.pdf'));assert.ok(result.html.includes('TSYS-LD160 / TB-LD160'));await fs.writeFile(path.join(output,'ld160-equipment-report.html'),result.html);delete result.html;await fs.writeFile(path.join(output,'ld160-payload-summary.json'),JSON.stringify(result,null,2));
  });
  await check('390px mobile layout contains the LD160 viewer and apply action',async()=>{
    await page.locator('#equipmentLibraryOpenBtn').click();await page.getByRole('button',{name:'Xem SolaX LD160',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã tải 3D · kéo để xoay'}).waitFor();await page.setViewportSize({width:390,height:844});const d=await page.locator('#deliveryDialog').evaluate(n=>({scroll:n.scrollWidth,client:n.clientWidth}));assert.ok(d.scroll<=d.client+1);await shot('ld160-mobile');await page.locator('[data-library-use="solax-ld160"]').scrollIntoViewIfNeeded();assert.equal(await page.locator('[data-library-use="solax-ld160"]').isVisible(),true);return d;
  });
  await check('no browser JavaScript or console errors',async()=>assert.deepEqual(errors,[]));
}finally{await fs.writeFile(path.join(output,'browser-checks.json'),JSON.stringify({url,results,errors},null,2));await context.close();await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
console.log(`${results.filter(r=>r.pass).length}/${results.length} LD160 browser checks passed; evidence: ${output}`);
