// Survey phase 1 integration and data integrity. Isolated browser/profile, no external services.
// node tools/test-survey-phase1.mjs [--output=DIR] [--self-test-failure]
import {createHarness} from './cdp-test-harness.mjs';
import {probeExpression} from './geometry-test-probe.mjs';
let h;const results=[];
const check=(name,pass,detail={})=>{results.push({name,pass:!!pass,detail});console.log((pass?'PASS ':'FAIL ')+name+' '+JSON.stringify(detail));};
const run=async(name,fn)=>{try{await fn();}catch(e){check(name,false,{error:e.message});}};
try{
 if(process.argv.includes('--self-test-failure')){check('intentional assertion failure',false,{expected:true});}else{
 h=await createHarness({initScript:`localStorage.setItem('solar3d.tour_done_v1','1');`});
 const js=h.evalJs;
 const ready=async()=>{for(let i=0;i<60;i++){try{if(await js('!!window.__solar'))return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('Reload timeout');};
 const ui=async(id,value)=>js(`(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(String(value))};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return e.value;})()`);
 await run('S1 legacy scene + start survey',async()=>{
  const d=await js(`(()=>{const S=window.__solar;S.applyState({roofType:'bang',houseW:9,houseL:11,strings:[{slopeKey:'bang',count:9,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]});const legacy=!S.state.survey&&!('survey'in S.collectState());document.getElementById('surveyStart').click();return {legacy,errors:S.validateSurvey().errors.map(e=>e.code),visible:!document.getElementById('surveyBody').hidden};})()`);
  check('legacy remains opt-in; survey starts as incomplete draft',d.legacy&&d.visible&&d.errors.includes('MISS_LOCATION')&&d.errors.includes('MISS_ROOF'),d);
 });
 await run('S2 valid measured survey via form',async()=>{
  for(const [id,value]of Object.entries({'survey-houseMeasurements-houseW':9,'survey-houseMeasurements-houseL':11,'survey-surveyorName':'Test surveyor','survey-surveyDate':'2026-12-04','survey-surveyLocation-province':'Hà Nội','survey-roofMaterial':'be_tong','survey-inverterLocation-place':'trong_nha','survey-inverterLocation-room_note':'Tầng trệt','survey-inverterLocation-distance_to_meter_m':0,'survey-cabinetLocation-place':'trong_nha','survey-cabinetLocation-room_note':'Phòng kỹ thuật','survey-cabinetLocation-distance_to_meter_m':3.25,'survey-meterInfo-phases':'3','survey-meterInfo-meter_type':'dien_tu','survey-meterInfo-location_note':'Cổng nhà'}))await ui(id,value);
  await js(`(()=>{const el=document.querySelector('[data-face-select="bang"]');el.checked=true;el.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  const dims=await js('window.__solar.getSlopes().map(s=>({key:s.key,w:s.uLen,l:s.vLen}))');
  for(const sl of dims){await ui(`survey-faces-${sl.key}-slopeW_m`,sl.w);await ui(`survey-faces-${sl.key}-slopeL_m`,sl.l);}
  const d=await js('window.__solar.validateSurvey()');
  check('measured survey validates; zero distance is allowed',d.ok,d);
  await js('window.validSurveyFixture=window.__solar.collectState();true');
 });
 const fixture=()=>js('window.__solar.applyState(structuredClone(window.validSurveyFixture))');
 await run('S3 equipment BoQ + reconciliation',async()=>{
  await fixture();await js(`document.getElementById('surveyPanelPrice').value='2000000';document.getElementById('surveyPanelPrice').dispatchEvent(new Event('input',{bubbles:true}));true`);
  for(const [index,name,kind,price]of [[0,'Tủ điện tổng','cabinet',3000000],[1,'Inverter trong nhà','inverter',10000000],[2,'Battery 10 kWh','battery',20000000]]){
   await js('document.getElementById("surveyAddDevice").click();true');
   for(const [key,value]of Object.entries({device_name:name,catalogue_code:'CAT-'+index,item_kind:kind,quantity:1,unit:'bộ',reference_unit_price:price,installation_note:'Phòng thiết bị tầng trệt',outside_reason:'thiết bị đặt trong nhà'}))await ui(`surveyDevice-${index}-${key}`,value);
  }
  await js(`(()=>{const e=document.getElementById('surveyHasBattery');e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  for(const[k,v]of Object.entries({place:'trong_nha',room_note:'Phòng thiết bị',capacity_kwh:10}))await ui('survey-batteryLocation-'+k,v);
  const d=await js('({check:window.__solar.validateSurvey(),boq:window.__solar.getSurveyBoq()})');const geom=await js(probeExpression);
  check('outside equipment contributes money; scene/kWp only roof panels',d.check.ok&&d.boq.items.length===4&&d.boq.total===51000000&&d.boq.outsideTotal===33000000&&d.boq.kwp===5.58&&geom.panels===9&&geom.badCorners===0,{errors:d.check.errors,boq:d.boq,panels:geom.panels});
  await js('window.equipmentFixture=window.__solar.collectState();true');
  const round=await js(`(()=>{const S=window.__solar,ids=S.state.externalDevices.map(v=>v.item_id);S.applyState(S.collectState());return {same:JSON.stringify(ids)===JSON.stringify(S.state.externalDevices.map(v=>v.item_id)),count:S.state.externalDevices.length,ok:S.validateSurvey().ok};})()`);
  check('roundtrip preserves IDs without duplicates',round.same&&round.count===3&&round.ok,round);
 });
 await run('S4 raw numbers validated before clamp',async()=>{
  await fixture();
  for(const [name,expr]of [['NaN','NaN'],['Infinity','Infinity'],['empty','""'],['null','null'],['small roof','3.99']]){
   const d=await js(`(()=>{const S=window.__solar,b=JSON.stringify(S.collectState()),d=S.collectState();d.houseW=${expr};const ok=S.applyState(d);return {ok,unchanged:b===JSON.stringify(S.collectState())};})()`);
   check('import rejects '+name+' atomically',!d.ok&&d.unchanged,d);
  }
  const d=await js(`(()=>{const S=window.__solar,d=S.collectState();d.wallH=9;const ok=S.applyState(d);return {ok,h:S.state.wallH,notice:document.getElementById('notice').textContent};})()`);
  check('import clamp reports original and result',d.ok&&d.h===4.5&&d.notice.includes('9 → 4.5'),d);
  await fixture();await ui('houseW',3.25);
  const pending=await js(`(()=>{const S=window.__solar;S.saveAuto();const d=S.collectState();S.applyState(d);return {w:S.state.houseW,pending:S.state.survey.geometryInputs.houseW,ok:S.validateSurvey().ok,input:document.getElementById('houseW').value};})()`);
  check('invalid measured roof stays in draft; valid model not inflated',pending.w===9&&pending.pending==='3.25'&&!pending.ok&&pending.input==='3.25',pending);
 });
 await run('S5 electrical and roof constraints retained',async()=>{
  for(const [count,code]of [[16,'VOC_HIGH'],[3,'VMP_LOW'],[100,'STR_GEOMETRY']]){
   await fixture();const d=await js(`(()=>{const S=window.__solar,d=S.collectState();d.strings[0].count=${count};S.applyState(d);return {errors:S.validateSurvey().errors,placed:S.getSurveyBoq().panels,count:S.state.strings[0].count,invalid:S.state.strings[0].constraintInvalid};})()`);
   const g=await js(probeExpression);
   check('invalid '+code+' excluded without deleting requested count',d.errors.some(e=>e.code===code)&&d.placed===0&&d.count===count&&g.panels===0,d);
  }
  await fixture();await ui('mpptMinInput',900);
  check('MPPT reverse not silently swapped',await js('window.__solar.state.mpptMin===150&&window.__solar.state.survey.geometryInputs.mpptMin==="900"&&!window.__solar.validateSurvey().ok'));
 });
 await run('S6 missing measurements / technical confirmation',async()=>{
  await fixture();await ui('survey-faces-bang-slopeW_m','');
  check('missing face dimension blocks',await js('window.__solar.validateSurvey().errors.some(e=>e.code==="MISS_ROOF")'));
  await fixture();await ui('survey-faces-bang-slopeW_m',8.123456789);
  check('independent face measurement remains exact and cannot certify mismatched 3D',await js('window.__solar.state.survey.faces.bang.slopeW_m===8.123456789&&window.__solar.validateSurvey().errors.some(e=>e.code==="SURVEY_GEOMETRY")'));
  await fixture();await ui('survey-roofCondition','tham_dot');
  check('leaking roof blocks without technical confirmation',await js('window.__solar.validateSurvey().errors.some(e=>e.code==="MISS_ROOF_CONDITION")'));
  await ui('survey-technicalApproval-name','Kỹ thuật test');await ui('survey-technicalApproval-date','2026-12-04');
  check('named dated technical confirmation permits release',await js('window.__solar.validateSurvey().ok'));
 });
 await run('S7 output gates and reports',async()=>{
  await fixture();await ui('survey-inverterLocation-room_note','');
  const blocked=await js(`(()=>{const S=window.__solar;let printed=0;window.print=()=>printed++;const csv=S.exportCSV(),pdf=S.exportPDF();return {csv,pdf,printed,focus:document.activeElement.id};})()`);
  check('invalid survey blocks CSV and PDF and focuses linked error summary',blocked.csv===false&&blocked.pdf===false&&blocked.printed===0&&blocked.focus==='surveyErrors',blocked);
  await js('window.__solar.applyState(structuredClone(window.equipmentFixture));window.print=()=>{window.printCalls=(window.printCalls||0)+1};window.__solar.exportPDF();true');
  const d=await js(`(()=>{const el=document.getElementById('pSurveyReport'),S=window.__solar,p=S.prepareBaoGiaPayload();return {printed:window.printCalls,html:el.textContent,version:p.schemaVersion,devices:p.externalDevices.length,kwp:p.kwp,panels:p.panels,valid:p.surveyValid,scene:JSON.parse(p.scene3d).externalDevices.length};})()`);
  check('PDF and schema1 payload contain outside equipment and correct sums',d.printed===1&&d.html.includes('Ngoài mô hình 3D — chỉ tính trong báo giá')&&d.html.includes('Tủ điện tổng')&&d.devices===3&&d.scene===3&&d.panels===9&&d.kwp===5.58&&d.version===1&&d.valid,{...d,html:d.html.slice(0,100)});
  const csv=await js(`(async()=>{const S=window.__solar,old=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;let blob;URL.createObjectURL=b=>(blob=b,'blob:test');HTMLAnchorElement.prototype.click=()=>{};try{S.exportCSV();return await blob.text();}finally{URL.createObjectURL=old;HTMLAnchorElement.prototype.click=click;}})()`);
  check('CSV exports every item and in_model_3d no/yes',csv.includes('in_model_3d')&&csv.includes('Inverter trong nhà')&&csv.includes('"no"')&&csv.includes('"yes"')&&csv.includes('"51000000"'));
 });
 await run('S8 photo evidence and long link guard',async()=>{
  await fixture();
  await js(`(()=>{const e=document.querySelector('[data-face-obstacle="bang"]');e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  check('obstructed face requires field photo, not a snapshot',await js('window.__solar.validateSurvey().errors.some(e=>e.code==="MISS_PHOTO")'));
  await js(`(async()=>{const c=document.createElement('canvas');c.width=900;c.height=600;const x=c.getContext('2d'),d=x.createImageData(900,600);let seed=19;for(let i=0;i<d.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;d.data[i]=seed&255;d.data[i+1]=(seed>>>8)&255;d.data[i+2]=(seed>>>16)&255;d.data[i+3]=255;}x.putImageData(d,0,0);const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.9)),dt=new DataTransfer();dt.items.add(new File([blob],'field.jpg',{type:'image/jpeg'}));const e=document.getElementById('surveyPhotoFile');e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  for(let i=0;i<60;i++){if(await js('window.__solar.state.survey.surveyPhotos.length===1'))break;await new Promise(r=>setTimeout(r,100));}
  const d=await js(`(()=>{const S=window.__solar,p=S.state.survey.surveyPhotos[0];return {ok:S.validateSurvey().ok,count:S.state.survey.surveyPhotos.length,face:p?.face,bytes:p?.dataUrl.length,url:S.shareURL(),saved:S.saveAuto()};})()`);
  check('photo capture compresses and attaches to correct face',d.ok&&d.count===1&&d.face==='bang'&&d.bytes>0&&d.bytes<=230000&&d.saved,{...d,url:d.url?'link':'blocked'});
  check('long scene link refuses without dropping photo',d.url===null&&await js('window.__solar.state.survey.surveyPhotos.length===1'));
  const round=await js('(()=>{const S=window.__solar;return S.applyState(S.collectState())&&S.state.survey.surveyPhotos.length===1&&S.validateSurvey().ok})()');check('photo roundtrip retains evidence',round);
 });
 await run('S9 share edit reload and privacy',async()=>{
  await fixture();
  await js(`(()=>{const S=window.__solar;S.state.customerInfo={name:'PRIVATE-CUSTOMER',address:'PRIVATE-ADDRESS'};window.sharedUrl=S.shareURL();S.saveAuto();history.replaceState(null,'',window.sharedUrl);return true;})()`);
  check('public share excludes VCC customer info',await js('!window.sharedUrl.includes("PRIVATE-CUSTOMER")&&!window.sharedUrl.includes("PRIVATE-ADDRESS")'));
  // Let the source fixture's pending 400ms autosave finish before editing another
  // tab on the same origin; otherwise that unrelated write can replace the edit.
  await js('new Promise(r=>setTimeout(r,450))');
  const target=await h.send('Target.createTarget',{url:await js('window.sharedUrl')});const peer=await h.attachTarget(target.result.targetId);
  for(let i=0;i<50;i++){try{if(await peer.evalJs('!!window.__solar'))break;}catch{}await new Promise(r=>setTimeout(r,100));}
  const d=await peer.evalJs(`(()=>{const S=window.__solar,first=S.state.survey?.surveyorName;const e=document.getElementById('survey-surveyNotes');e.value='Edited in shared tab';e.dispatchEvent(new Event('input',{bubbles:true}));S.saveAuto();return {first,hash:location.hash,note:S.state.survey.surveyNotes};})()`);
  check('new tab restores shared survey and edits discard stale hash',d.first==='Test surveyor'&&d.hash===''&&d.note==='Edited in shared tab',d);
  await peer.evalJs('window.surveyReloadOldDocument=true');await peer.send('Page.reload');
  let reloaded=false;for(let i=0;i<50;i++){try{if(await peer.evalJs('!window.surveyReloadOldDocument&&!!window.__solar')){reloaded=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  const reload=await peer.evalJs('({note:window.__solar?.state.survey?.surveyNotes,saved:JSON.parse(localStorage.getItem("solar3d.autosave.v1"))?.survey?.surveyNotes})');
  check('reload retains most recent edit',reloaded&&reload.note==='Edited in shared tab'&&reload.saved==='Edited in shared tab',reload);
  await h.send('Target.closeTarget',{targetId:target.result.targetId});
 });
 await run('S10 duplicate IDs, off-model panels, reset and storage',async()=>{
  await js('window.__solar.applyState(structuredClone(window.equipmentFixture));true');
  const d=await js(`(()=>{const S=window.__solar,b=JSON.stringify(S.collectState()),d=S.collectState();d.externalDevices.push({...d.externalDevices[0]});return {ok:S.applyState(d),unchanged:b===JSON.stringify(S.collectState())};})()`);
  check('duplicate item ID rejected atomically',!d.ok&&d.unchanged,d);
  await ui('surveyDevice-0-item_kind','panel');check('off-model panel demand blocks quote reconciliation',await js('window.__solar.validateSurvey().errors.some(e=>e.code==="PANEL_RECONCILE")'));
  await fixture();
  const storage=await js(`(()=>{const old=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('test quota')};try{return {saved:window.__solar.saveAuto(),text:document.getElementById('surveyStorage').textContent};}finally{Storage.prototype.setItem=old;}})()`);
  check('failed local storage never claims saved/synced',!storage.saved&&storage.text.includes('Chưa lưu được'),storage);
  await js('document.getElementById("resetBtn").click();true');
  check('reset clears all survey, devices and customer state',await js('window.__solar.state.survey===null&&window.__solar.state.externalDevices===null&&window.__solar.state.customerInfo===null&&document.getElementById("surveyBody").hidden'));
 });
 await fixture();await h.send('Emulation.setDeviceMetricsOverride',{width:375,height:812,deviceScaleFactor:1,mobile:true});
 await js(`document.getElementById('app').classList.add('panel-open');document.querySelector('[data-survey-step="0"]').click();true`);
 await h.shot('survey-mobile.png');
 const mobile=await js(`(()=>{const p=document.querySelector('.panel').getBoundingClientRect();return {height:p.height,view:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth};})()`);
 check('mobile sheet leaves canvas visible without horizontal page overflow',mobile.height<=mobile.view*.65&&!mobile.overflow,mobile);
 await h.send('Emulation.clearDeviceMetricsOverride');await js('new Promise(r=>setTimeout(r,400))');await js('document.querySelector(".panel").scrollTop=0;true');await h.shot('survey-desktop.png');
 check('no uncaught browser exceptions',h.runtimeErrors.length===0,h.runtimeErrors);
 await h.artifact('survey-results.json',JSON.stringify({results,runtimeErrors:h.runtimeErrors},null,2));
 }
}catch(e){check('fatal',false,{error:e.stack});}finally{if(h)await h.cleanup();}
console.log(`Survey phase1: ${results.filter(r=>r.pass).length}/${results.length} PASS`);if(results.some(r=>!r.pass)||!results.length)process.exitCode=1;
