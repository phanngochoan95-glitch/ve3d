// Isolated browser integration checks, used when the in-app CUA kernel is unavailable.
// Never attaches to the user's browser, profile, project storage or open tabs.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {startStaticServer} from './serve-static.mjs';
import {PUBLIC_EQUIPMENT_CATALOG as EQUIPMENT_CATALOG} from '../design-equipment-library.js';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SOLAR3D_PLAYWRIGHT_PATH||'playwright');
// URL paths can contain encoded Vietnamese characters.
const {fileURLToPath}=await import('node:url');
const root=fileURLToPath(new URL('..',import.meta.url));
const arg=process.argv.find(a=>a.startsWith('--output='));
const output=arg?path.resolve(arg.slice(9)):await fs.mkdtemp(path.join(os.tmpdir(),'solar3d-library-evidence-'));
await fs.mkdir(output,{recursive:true});
const results=[],errors=[];
const server=await startStaticServer(root,0);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1,acceptDownloads:true});
const page=await context.newPage();
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const url='http://127.0.0.1:'+server.address().port+'/';
await page.addInitScript(()=>{localStorage.setItem('solar3d.tour_done_v1','1');});
const check=async(name,fn)=>{try{const detail=await fn();results.push({name,pass:true,detail});console.log('PASS '+name);}catch(error){results.push({name,pass:false,error:error.message});console.error('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(output,'failure-'+results.length+'.jpg'),type:'jpeg',quality:85}).catch(()=>{});throw error;}};
const shot=name=>page.screenshot({path:path.join(output,name+'.jpg'),type:'jpeg',quality:90});
const select=async id=>{
  const a=EQUIPMENT_CATALOG.find(a=>a.id===id);await page.getByRole('button',{name:'Xem '+a.title,exact:true}).click();
  await page.getByRole('status').filter({hasText:'Đã tải 3D · kéo để xoay'}).waitFor({timeout:30000});
};
try{
  await page.goto(url,{waitUntil:'networkidle',timeout:60000});
  await page.waitForFunction(()=>!!window.__solar?.design);
  await page.evaluate(()=>{const S=window.__solar,base=S.collectState();if(!S.applyState({...base,roofType:'bang',houseW:9,houseL:11,wallH:3,strings:[{id:101,slopeKey:'bang',count:9,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]}))throw Error('Could not create isolated nine-panel fixture');S.design.render(false);S.resetDesignHistory();});
  await check('library opens from the editor with eight loaded preview cards',async()=>{
    await page.locator('#equipmentLibraryOpenBtn').click();await page.getByRole('tab',{name:'Thư viện thiết bị'}).waitFor();
    assert.equal(await page.locator('.delivery-library-card').count(),8);
    await page.waitForFunction(()=>[...document.querySelectorAll('.delivery-library-card img')].every(i=>i.complete&&i.naturalWidth>0));
  });
  for(const a of EQUIPMENT_CATALOG)await check(a.id+' GLB loads in Three r160 with native dimensions',async()=>{
    await select(a.id);
    const info=await page.evaluate(async id=>{
      const {loadLibraryModel}=await import('/design-model-assets.js'),T=window.__solar.THREE,model=await loadLibraryModel(id),box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3());
      let meshes=0,maps=0;const names=[];model.traverse(o=>{names.push(o.name);if(o.isMesh){meshes++;if(o.material?.map)maps++;}});return{dimensions:[size.x,size.y,size.z].map(v=>v*1000),minY:box.min.y,meshes,maps,names};
    },a.id);
    info.dimensions.forEach((v,i)=>assert.ok(Math.abs(v-a.dimensions_mm[i])<1));assert.ok(Math.abs(info.minY)<.001);assert.ok(info.meshes>0);if(a.kind==='panel'||a.kind==='inverter')assert.ok(info.maps>0);
    if(a.source_group)assert.ok(info.names.includes(a.source_group));
    await shot('library-'+a.id);return{dimensions:info.dimensions,meshes:info.meshes,maps:info.maps};
  });
  await check('download returns the exact supplied SolaX GLB',async()=>{
    await select('solax-x1-hyb-lv');const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Tải GLB',exact:true}).click()]);
    const file=path.join(output,download.suggestedFilename());await download.saveAs(file);
    assert.equal(crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex'),EQUIPMENT_CATALOG[0].sha256_glb);
  });
  await check('620 and 650 apply their own electrical specs, roof texture and kWp',async()=>{
    for(const [id,model,voc,wp]of[['longi-620','LR8-66HGD-620M',48.78,620],['longi-650','LR8-66HVD-650M',49.72,650]]){
      await select(id);await page.locator('[data-library-use="'+id+'"]').click();
      await page.waitForFunction(model=>window.__solar.getPanelSpec().model===model,model);
      const got=await page.evaluate(()=>{const S=window.__solar,meshes=[];S.state.strings.forEach(s=>s.group?.traverse(o=>{if(o.isMesh&&Number.isInteger(o.userData.slotIndex)&&!o.userData.isDisabled)meshes.push({asset:o.userData.libraryAssetId,depth:o.geometry.parameters.depth});}));return{spec:S.getPanelSpec(),facts:S.buildReportFacts(),meshes};});
      assert.equal(got.spec.voc_v,voc);assert.ok(Math.abs(got.facts.kwp-got.facts.panels*wp/1000)<.006);assert.ok(got.meshes.length>0);assert.ok(got.meshes.every(m=>m.asset===id&&m.depth===.03));
    }
  });
  await check('manual model edits lose the library appearance and Undo restores the selected panel',async()=>{
    const info=await page.evaluate(()=>{const S=window.__solar;S.applyPanelSpec({...S.getPanelSpec(),model:'MANUAL TEST 640',watt_wp:640});const tags=[];S.state.strings.forEach(s=>s.group?.traverse(o=>{if(o.userData.libraryAssetId)tags.push(o.userData.libraryAssetId);}));const manual=S.getPanelSpec();S.undo();return{tags,manual,restored:S.getPanelSpec()};});assert.equal(info.tags.length,0);assert.equal(info.manual.watt_wp,640);assert.equal(info.restored.model,'LR8-66HVD-650M');
  });
  await check('three library equipment presets fill the form without inventing ratings or clearances',async()=>{
    for(const [id,x,y]of[['solax-x1-hyb-lv','300','900'],['solax-x3-neo-lv','1000','900'],['sigen-neo-bat','1900','0']]){
      await page.getByRole('tab',{name:'Thư viện thiết bị',exact:true}).click();await select(id);await page.locator('[data-library-use="'+id+'"]').click();
      assert.equal(await page.locator('#delivery-power').inputValue(),'');assert.equal(await page.locator('#delivery-capacity').inputValue(),'');assert.equal(await page.locator('#delivery-gap-left').inputValue(),'');assert.equal(await page.locator('#delivery-verified').isChecked(),false);
      await page.locator('#delivery-x').fill(x);await page.locator('#delivery-y').fill(y);await page.getByRole('button',{name:'Thêm vào phương án',exact:true}).click();
      await page.waitForFunction(id=>window.__solar.state.designModel.meta.delivery.equipment.some(i=>i.assetId===id),id);
    }
    const items=await page.evaluate(()=>window.__solar.state.designModel.meta.delivery.equipment);assert.equal(items.length,3);assert.equal(items[2].kind,'battery');assert.equal(items[2].capacityKwh,null);
    await page.evaluate(()=>{const S=window.__solar;S.undo();if(S.state.designModel.meta.delivery.equipment.length!==2)throw Error('Undo failed');S.redo();if(S.state.designModel.meta.delivery.equipment.length!==3)throw Error('Redo failed');});
  });
  await check('wall preview loads all three real GLBs and saves a nonempty PNG',async()=>{
    await page.getByRole('button',{name:'Xem thiết bị 3D',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã tải 3 mẫu 3D'}).waitFor({timeout:30000});
    await shot('wall-three-devices');const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Lưu ảnh thiết bị 3D',exact:true}).click()]);const file=path.join(output,'wall-equipment.png');await download.saveAs(file);
    const png=await fs.readFile(file);assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.ok(png.readUInt32BE(16)>=300&&png.readUInt32BE(20)>=200);
  });
  await check('selected assets and panel specs survive JSON, Undo and reload in isolated storage',async()=>{
    const before=await page.evaluate(()=>{const S=window.__solar,scene=S.collectState();scene.designModel.meta.delivery.customer.name='DEMO · kiểm tra thư viện NKC';if(!S.applyState(JSON.parse(JSON.stringify(scene))))throw Error('roundtrip rejected');S.saveAuto();return S.collectState();});
    await fs.writeFile(path.join(output,'demo-library-scene.json'),JSON.stringify(before,null,2));await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.__solar?.design);
    const after=await page.evaluate(()=>window.__solar.collectState());assert.deepEqual(after.designModel.meta.delivery,before.designModel.meta.delivery);assert.deepEqual(after.panelSpec,before.panelSpec);
    await page.locator('#equipmentLibraryOpenBtn').click();await select('sigen-neo-ec');await shot('library-desktop');
  });
  await check('quote payload retains the selected panel, three bound assets and unknown Sigen capacity',async()=>{
    const result=await page.evaluate(()=>{const p=window.__solar.prepareBaoGiaPayload();return{panel:p.panelSpec,panels:p.panels,kwp:p.kwp,equipment:p.equipmentLayout.equipment,bom:p.equipmentBOM,pricing:p.equipmentPricingStatus,savings:p.deliveryEstimate.annualSavingsVnd};});
    assert.equal(result.panel.model,'LR8-66HVD-650M');assert.equal(result.panel.voc_v,49.72);assert.ok(Math.abs(result.kwp-result.panels*.65)<.006);assert.equal(result.equipment.length,3);assert.equal(result.bom.length,3);assert.equal(result.equipment[2].assetId,'sigen-neo-bat');assert.equal(result.equipment[2].capacityKwh,null);assert.equal(result.pricing,'unmapped');assert.equal(result.savings,null);
    await fs.writeFile(path.join(output,'quote-payload-summary.json'),JSON.stringify(result,null,2));return{panels:result.panels,kwp:result.kwp,assets:result.equipment.map(i=>i.assetId)};
  });
  await check('390px mobile layout contains the viewer and keeps model actions reachable',async()=>{
    await page.setViewportSize({width:390,height:844});await page.locator('.delivery-library-view canvas').waitFor();
    const bounds=await page.evaluate(()=>{const d=document.querySelector('#deliveryDialog'),r=d.getBoundingClientRect(),view=document.querySelector('.delivery-library-view').getBoundingClientRect();return{width:innerWidth,dialog:{left:r.left,right:r.right,width:r.width},scrollWidth:d.scrollWidth,clientWidth:d.clientWidth,view:{left:view.left,right:view.right}};});
    assert.ok(bounds.dialog.left>=-1&&bounds.dialog.right<=bounds.width+1);assert.ok(bounds.scrollWidth<=bounds.clientWidth+1);assert.ok(bounds.view.left>=0&&bounds.view.right<=390);
    await shot('library-mobile');await page.locator('[data-library-use="sigen-neo-ec"]').scrollIntoViewIfNeeded();assert.equal(await page.locator('[data-library-use="sigen-neo-ec"]').isVisible(),true);await shot('library-mobile-action');return bounds;
  });
  await check('no uncaught JavaScript or browser console errors',async()=>assert.deepEqual(errors,[]));
}finally{
  await fs.writeFile(path.join(output,'browser-checks.json'),JSON.stringify({url,results,errors},null,2));await context.close();await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}
console.log(`${results.filter(r=>r.pass).length}/${results.length} browser checks passed; evidence: ${output}`);
