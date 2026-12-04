// Additional wire-contract and failure-path coverage; runs separately from geometry/UI regressions.
import {createHarness} from './cdp-test-harness.mjs';
let h;const checks=[];const check=(name,pass,detail={})=>{checks.push({name,pass:!!pass,detail});console.log((pass?'PASS ':'FAIL ')+name+' '+JSON.stringify(detail));};
try{
 h=await createHarness({initScript:`localStorage.setItem('solar3d.tour_done_v1','1')`});const js=h.evalJs;
 const d=await js(`(()=>{const S=window.__solar;S.applyState({roofType:'bang',houseW:9,houseL:11,strings:[{slopeKey:'bang',count:9,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]});document.getElementById('surveyStart').click();document.getElementById('surveyNext').click();return {step:document.querySelector('[aria-current=step]').dataset.surveyStep,focus:document.activeElement.id};})()`);
 check('incomplete required step cannot complete via Next',d.step==='0'&&d.focus==='surveyErrors',d);
 await js(`(()=>{const S=window.__solar,v=S.state.survey;Object.assign(v,{surveyorName:'Contract test',surveyDate:'2026-12-04',roofMaterial:'be_tong',houseMeasurements:{houseW:9,houseL:11}});v.surveyLocation.province='Hà Nội';v.inverterLocation={place:'trong_nha',room_note:'Ground floor',distance_to_meter_m:0};v.cabinetLocation={place:'trong_nha',room_note:'Utility room',distance_to_meter_m:2,cabinet_type:'CAB'};v.meterInfo={phases:3,meter_type:'dien_tu',location_note:'Entrance'};const f=S.getSlopes()[0];v.faces={bang:{selected:true,slopeW_m:f.uLen,slopeL_m:f.vLen}};S.refreshAll();window.contractFixture=S.collectState();return true;})()`);
 check('wire fixture valid',await js('window.__solar.validateSurvey().ok'));
 const long=await js(`(()=>{const S=window.__solar,before=JSON.stringify(S.collectState()),decode=window.decodeURIComponent;let called=false;history.replaceState(null,'','#d='+'x'.repeat(65537));window.decodeURIComponent=(v)=>{called=true;return decode(v)};try{S.readSharedSceneHash();return {called,same:before===JSON.stringify(S.collectState()),hash:location.hash,notice:document.getElementById('notice').textContent};}finally{window.decodeURIComponent=decode;}})()`);
 check('incoming overlong hash refused before decode; scene retained',!long.called&&long.same&&long.hash===''&&long.notice.includes('LINK_LONG'),long);
 const ids=await js(`(()=>{const S=window.__solar,base={device_name:'Accessory',catalogue_code:'ACC',unit:'bộ',reference_unit_price:100,installation_note:'Utility room',outside_reason:'thiết bị đặt trong nhà',item_kind:'accessory',in_model_3d:false,survey_photos:[]};S.state.externalDevices=[{...base,item_id:'a',quantity:2},{...base,item_id:'b',quantity:3}];const b=S.getSurveyBoq();return {quantity:b.grouped.find(v=>v.catalogue_code==='ACC').quantity,total:b.outsideTotal,rows:b.items.length,valid:S.validateSurvey().ok};})()`);
 check('same catalogue/unit aggregated once from canonical rows',ids.quantity===5&&ids.total===500&&ids.rows===3&&ids.valid,ids);
 const finite=await js(`(()=>{const S=window.__solar,before=JSON.stringify(S.collectState()),d=S.collectState();d.externalDevices[0].quantity=Infinity;return {ok:S.applyState(d),same:before===JSON.stringify(S.collectState())};})()`);
 check('nonfinite device numbers never enter state',!finite.ok&&finite.same,finite);
 const flags=await js(`(()=>{const S=window.__solar;S.state.externalDevices[0].device_name='=HYPERLINK("https://example.invalid")';S.state.externalDevices[1].reference_unit_price=-1;const bad=S.validateSurvey().errors.some(e=>e.code==='NUM_RANGE');S.state.externalDevices[1].reference_unit_price=100;return bad;})()`);
 check('negative device price blocks release',flags);
 const csv=await js(`(async()=>{const S=window.__solar,old=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;let blob;URL.createObjectURL=b=>(blob=b,'blob:test');HTMLAnchorElement.prototype.click=()=>{};try{S.exportCSV();return await blob.text();}finally{URL.createObjectURL=old;HTMLAnchorElement.prototype.click=click;}})()`);
 check('CSV text fields cannot become spreadsheet formulas',csv.includes("'=HYPERLINK"));
 const offline=await js(`(()=>{dispatchEvent(new Event('offline'));const text=document.getElementById('surveyStorage').textContent,saved=window.__solar.saveAuto();dispatchEvent(new Event('online'));return {saved,offline:text,online:document.getElementById('surveyStorage').textContent};})()`);
 check('local draft survives offline notification without false cloud-sync claim',offline.saved&&offline.offline.includes('offline')&&offline.online.includes('chưa có xác nhận'),offline);
 const missing=await js(`(()=>{const S=window.__solar,d=S.collectState();d.survey.houseMeasurements={houseW:null,houseL:null};S.applyState(d);return S.validateSurvey().errors.filter(v=>v.code==='MISS_ROOF').length;})()`);
 check('old drawing dimensions never substitute for field measurements',missing>=2,{errors:missing});
 const customer=await js(`(()=>{const S=window.__solar;S.state.customerInfo={name:'Previous client'};S.applyState({roofType:'bang',strings:[]});return {survey:S.state.survey,devices:S.state.externalDevices,customer:S.state.customerInfo};})()`);
 check('loading legacy design clears previous survey, devices, customer',customer.survey===null&&customer.devices===null&&customer.customer===null,customer);
 check('no browser exceptions',h.runtimeErrors.length===0,h.runtimeErrors);
 await h.artifact('survey-contract-results.json',JSON.stringify(checks,null,2));
}catch(e){check('fatal',false,{error:e.stack});}finally{if(h)await h.cleanup();}
console.log(`Survey contract: ${checks.filter(v=>v.pass).length}/${checks.length} PASS`);if(!checks.length||checks.some(v=>!v.pass))process.exitCode=1;
