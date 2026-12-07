// Datasheet changes, physical dimensions, annual shading and stable spec codes.
import {createHarness} from './cdp-test-harness.mjs';
import {probeExpression} from './geometry-test-probe.mjs';
let h;const results=[];
const check=(name,pass,detail={})=>{results.push({name,pass:!!pass,detail});console.log((pass?'PASS ':'FAIL ')+name+' '+JSON.stringify(detail));};
try {
  h=await createHarness({initScript:"localStorage.setItem('solar3d.tour_done_v1','1');window.confirm=()=>true;window.print=()=>{};"});
  const js=h.evalJs;
  const ui=async(id,value)=>js(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(e.type==='checkbox')e.checked=${JSON.stringify(value)};else e.value=${JSON.stringify(String(value))};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  await js(`window.S=window.__solar;window.base={roofType:'bang',houseW:9,houseL:11,strings:[{slopeKey:'bang',count:9,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]};S.applyState(base);true`);
  let d=await js(`({p:S.getPanelSpec(),facts:S.buildReportFacts(),over:S.roofOverhang()})`);
  check('legacy retains 620 W and original flat overhang',d.p.watt_wp===620&&d.facts.kwp===5.58&&d.over===.15,d);
  await ui('panelSpec-watt_wp',640);
  d=await js(`({active:S.getPanelSpec().watt_wp,draft:S.collectState().panelSpecDraft,errors:S.validateSurvey().errors,exportOK:S.ensureSurveyValid()})`);
  check('editing power keeps a draft and blocks export until datasheet confirmation',d.active===620&&d.draft.watt_wp===640&&d.errors.some(e=>e.code==='PANEL_SPEC')&&!d.exportOK,d);
  await js('S.applyState(S.collectState());true');
  check('incomplete datasheet survives project roundtrip',await js(`S.state.panelSpecDraft?.watt_wp===640&&!S.ensureSurveyValid()`));
  await ui('panelSpec-brand','Survey panel');await ui('panelSpec-model','TEST-640');
  await ui('panelSpec-voc_v',50);await ui('panelSpec-vmp_v',42);
  await ui('panelConfirmedInput',true);
  await js('document.getElementById("panelSpecApply").click();true');
  d=await js(`({p:S.getPanelSpec(),facts:S.buildReportFacts(),boq:S.getSurveyBoq(),draft:S.state.panelSpecDraft,input:document.getElementById('targetKwpInput').value,summary:document.getElementById('panelSpecSummary').textContent})`);
  check('640 W updates actual kWp, BoQ, target input and displayed identity',d.p.watt_wp===640&&d.facts.kwp===5.76&&d.boq.kwp===5.76&&d.boq.items[0].catalogue_code==='TEST-640'&&d.draft===null&&Number(d.input)===5.76&&d.summary.includes('640'),d);
  d=await js(`(()=>{const p=S.prepareBaoGiaPayload();S.exportPDF();return {kwp:p.kwp,spec:p.panelSpec,scene:JSON.parse(p.scene3d).panelSpec,model:document.getElementById('pPanelModel').textContent};})()`);
  check('payload, embedded scene and PDF carry the selected panel',d.kwp===5.76&&d.spec.watt_wp===640&&d.scene.model==='TEST-640'&&d.model.includes('TEST-640')&&d.model.includes('640'),d);
  await ui('targetKwpInput',10);
  check('target kWp conversion uses 640 W',await js(`S.state.newCount===16`));
  const before=await js('JSON.stringify(S.collectState())');
  for(const spec of [{watt_wp:640},{brand:'X',model:'BAD',watt_wp:640,length_mm:2382,width_mm:1134,voc_v:40,vmp_v:45,bifacial:false,confirmed:true}]){
    d=await js(`(()=>{const d=S.collectState();d.panelSpec=${JSON.stringify(spec)};return {ok:S.applyState(d),unchanged:JSON.stringify(S.collectState())===${JSON.stringify(before)}};})()`);
    check('incomplete or inconsistent imported panel spec is rejected atomically',!d.ok&&d.unchanged,d);
  }
  await js(`window.custom=S.collectState();S.applyState({ ...base,panelSpec:{...S.getPanelSpec(),length_mm:2000,width_mm:1000,bifacial:false}});true`);
  d=await js(probeExpression);
  check('custom dimensions rebuild real mesh inside the roof',d.panels===9&&d.badCorners===0&&d.nonFinite===0,d);
  check('custom panel dimensions persist and monofacial gain stays zero',await js(`(()=>{const d=S.collectState();S.applyState(d);return S.state.panelLmm===2000&&S.state.panelWmm===1000&&S.getPanelSpec().watt_wp===640&&S.calcBifacialGainPct()===0;})()`));
  await js(`S.applyState({...base,roofType:'ton',strings:[]});true`);
  const area0=await js('S.roofPlanAreaM2()');await ui('roofOverhangInput',.8);
  d=await js(`({area:S.roofPlanAreaM2(),over:S.roofOverhang(),saved:S.collectState().roofOverhang_m})`);
  check('pitched roof overhang changes real roof footprint and persists',d.area>area0&&Math.abs(d.area-10.6*12.6)<.001&&d.over===.8&&d.saved===.8,d);
  await ui('roofOverhangInput',0);
  check('zero overhang is retained rather than replaced by default',await js(`S.roofOverhang()===0&&Math.abs(S.roofPlanAreaM2()-99)<.001`));
  check('numeric text overhang imports as a number without corrupting roof geometry',await js(`(()=>{const d=S.collectState();d.roofOverhang_m='0.2';return S.applyState(d)&&S.roofOverhang()===.2&&Number.isFinite(S.roofPlanAreaM2());})()`));
  await ui('roofOverhangInput',0);
  await ui('roofOverhangInput',.9);
  check('invalid overhang does not change geometry and blocks export',await js(`S.roofOverhang()===0&&!S.ensureSurveyValid()&&S.collectState().roofOverhangDraft==='0.9'`));
  await ui('roofOverhangInput',.2);
  check('corrected overhang clears validation',await js(`S.roofOverhang()===.2&&S.state.roofOverhangDraft===null&&S.ensureSurveyValid()`));
  for(const roofType of ['ngoi','nhat','hai_doc_bang']){
    d=await js(`(()=>{S.applyState({ ...base,roofType:${JSON.stringify(roofType)},roofOverhang_m:.6,strings:[]});return S.getSlopes().map(s=>s.uLen);})()`);
    check(roofType+' uses configurable overhang',d.some(v=>Math.abs(v-12.2)<1e-6),d);
  }
  d=await js(`(()=>{S.applyState({...base,roofOverhang_m:.5});return {slab:S.getSlopes()[0].mesh.geometry.parameters,usable:S.getSlopes()[0].uLen};})()`);
  check('flat slab uses chosen overhang while load-bearing placement stays inside walls',d.slab.width===10&&d.slab.depth===12&&d.usable===9,d);
  await js('S.applyState(base);true');
  d=await js('S.calcAnnualShading()');
  check('unobstructed panels have zero annual loss',d.lossPct===0&&d.representativeDays===12&&d.latitudeSource==='default',d);
  await js('S.applyState({...base,strings:[]});true');
  check('no panels means unknown annual loss rather than a measured zero',await js('S.calcAnnualShading().lossPct===null'));
  // Independent sun-position identities: northern winter noon points south; sunrise points east.
  d=await js(`({winter:S.annualSunDirection(355,12,21).toArray(),summer:S.annualSunDirection(172,12,21).toArray(),morning:S.annualSunDirection(80,8,0).toArray()})`);
  check('annual solar geometry varies by season and follows east/up/north axes',d.winter[2]>0&&d.summer[2]<0&&d.summer[1]>d.winter[1]&&d.morning[0]>0&&d.morning[1]>0,d);
  // A real obstruction above the sampled panel centers must create positive annual shading.
  d=await js(`(()=>{S.applyState({...base,showTuongBao:true});S.houseGroup.updateMatrixWorld(true);const sl=S.getSlopes()[0];const box=new S.THREE.Mesh(new S.THREE.BoxGeometry(20,.2,20),new S.THREE.MeshBasicMaterial());box.position.y=sl.origin.y+1;box.userData.isTuongBao=true;S.houseGroup.add(box);S.state.houseAngle=.01;return S.buildReportFacts();})()`);
  check('annual raycasts detect overhead obstruction; net yield uses annual loss',d.shadingAnnualLoss_pct>0&&d.shadingAnnualLoss_pct<=60&&d.netMonthlyKwh===Math.round(d.grossMonthlyKwh*(1-d.shadingAnnualLoss_pct/100))&&d.annualShading.capped,d);
  d=await js(`(()=>{S.applyState({...base,showTuongBao:true});const p=S.prepareBaoGiaPayload();return {annual:p.shadingAnnualLoss_pct,winter:p.shadingLossPct,method:p.annualShading.method,net:p.estimatedNetMonthlyKwh};})()`);
  check('annual result has a separate payload field and model provenance',Number.isFinite(d.annual)&&Number.isFinite(d.winter)&&d.method==='monthly-clear-sky-direct-v1'&&Number.isFinite(d.net),d);
  await js(`S.applyState({...base,survey:S.newSurvey()});S.state.survey.surveyLocation.lat=0;true`);
  d=await js('S.calcAnnualShading()');
  check('equatorial survey latitude is accepted as zero',d.latitude===0&&d.latitudeSource==='survey',d);
  d=await js('Object.keys(S.VALIDATION_RULES).sort()');
  const expected=['NUM_FINITE','NUM_RANGE','ROOF_MIN','ROOF_FIT','STR_GEOMETRY','VOC_HIGH','VMP_LOW','NORTH_TARGET','SHADE_HIGH','MISS_ROOF','MISS_PHOTO','MISS_LOCATION','MISS_ROOF_CONDITION','PANEL_SPEC','LINK_BAD','LINK_LONG'].sort();
  check('all 16 spec validation codes are registered under their original names',JSON.stringify(d)===JSON.stringify(expected),d);
  // Trigger each original rule through its actual entry point, beyond catalogue coverage.
  await js(`window.measured=()=>{const v=S.newSurvey();Object.assign(v,{surveyorName:'Test',surveyDate:'2026-12-07',roofMaterial:'be_tong',houseMeasurements:{houseW:9,houseL:11}});v.surveyLocation.province='Hà Nội';v.inverterLocation={place:'trong_nha',room_note:'Ground',distance_to_meter_m:0};v.cabinetLocation={place:'trong_nha',room_note:'Ground',distance_to_meter_m:0};v.meterInfo={phases:3,meter_type:'dien_tu',location_note:'Gate'};S.applyState({...base,survey:v});for(const sl of S.getSlopes())S.state.survey.faces[sl.key]={selected:true,slopeW_m:sl.uLen,slopeL_m:sl.vLen};return true;};measured();true`);
  const triggers={
    NUM_FINITE:`S.applyState({...base,houseW:NaN});return document.getElementById('notice').textContent.includes('NUM_FINITE');`,
    NUM_RANGE:`S.applyState({...base,houseW:31});return S.state.houseW===30&&document.getElementById('notice').textContent.includes('NUM_RANGE');`,
    ROOF_MIN:`const ok=S.applyState({...base,houseW:3});return !ok&&document.getElementById('notice').textContent.includes('ROOF_MIN');`,
    ROOF_FIT:`measured();S.state.strings=[];S.refreshAll();return S.validateSurvey().errors.some(e=>e.code==='ROOF_FIT');`,
    STR_GEOMETRY:`measured();const d=S.collectState();d.strings[0].count=1000;S.applyState(d);return S.validateSurvey().errors.some(e=>e.code==='STR_GEOMETRY');`,
    VOC_HIGH:`measured();const d=S.collectState();d.mpptMin=0;d.mpptMax=100;S.applyState(d);return S.validateSurvey().errors.some(e=>e.code==='VOC_HIGH');`,
    VMP_LOW:`measured();const d=S.collectState();d.mpptMin=800;S.applyState(d);return S.validateSurvey().errors.some(e=>e.code==='VMP_LOW');`,
    NORTH_TARGET:`measured();const d=S.collectState();Object.assign(d,{roofType:'ton',houseAngle:90,targetKwp:100,strings:[{slopeKey:'phai',count:9,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}]});S.applyState(d);return S.validateSurvey().warnings.some(e=>e.code==='NORTH_TARGET');`,
    SHADE_HIGH:`measured();const sl=S.getSlopes()[0],box=new S.THREE.Mesh(new S.THREE.BoxGeometry(20,.2,20),new S.THREE.MeshBasicMaterial());box.position.y=sl.origin.y+1;box.userData.isTuongBao=true;S.houseGroup.add(box);S.state.hour=11.9;return S.validateSurvey().warnings.some(e=>e.code==='SHADE_HIGH');`,
    MISS_ROOF:`measured();S.state.survey.faces.bang.slopeW_m=null;return S.validateSurvey().errors.some(e=>e.code==='MISS_ROOF');`,
    MISS_PHOTO:`measured();S.state.survey.faces.bang.hasObstacle=true;return S.validateSurvey().errors.some(e=>e.code==='MISS_PHOTO');`,
    MISS_LOCATION:`measured();S.state.survey.inverterLocation.room_note='';return S.validateSurvey().errors.some(e=>e.code==='MISS_LOCATION');`,
    MISS_ROOF_CONDITION:`measured();S.state.survey.roofCondition='tham_dot';return S.validateSurvey().errors.some(e=>e.code==='MISS_ROOF_CONDITION');`,
    PANEL_SPEC:`measured();S.state.panelSpecDraft={watt_wp:640};return S.validateSurvey().errors.some(e=>e.code==='PANEL_SPEC')&&!S.ensureSurveyValid();`,
    LINK_BAD:`S.applyState(base);history.replaceState(null,'','#d=%xx');S.readSharedSceneHash();return location.hash===''&&document.getElementById('notice').textContent.includes('LINK_BAD');`,
    LINK_LONG:`history.replaceState(null,'','#d='+'x'.repeat(65537));S.readSharedSceneHash();return location.hash===''&&document.getElementById('notice').textContent.includes('LINK_LONG');`,
  };
  for(const [code,body] of Object.entries(triggers))check(code+' activates its real validation path',await js(`(()=>{${body}})()`));
  await js('S.applyState(custom);true');
  d=await js(`(()=>{S.state.roofOverhang_m=.3;S.saveAuto();return JSON.parse(localStorage.getItem('solar3d.autosave.v1'));})()`);
  check('autosave writes the 640 W spec and chosen overhang',d.panelSpec.watt_wp===640&&d.roofOverhang_m===.3,d.panelSpec);
  await h.send('Page.reload',{ignoreCache:true});
  for(let i=0;i<60;i++){
    try{if(await js(`!!window.__solar&&window.__solar.state.panelSpec?.watt_wp===640`))break;}catch{}
    await new Promise(r=>setTimeout(r,100));
  }
  d=await js(`window.S=window.__solar;({p:S.getPanelSpec(),over:S.roofOverhang(),n:S.buildReportFacts().kwp})`);
  check('browser reload restores custom watts, model and overhang',d.p.watt_wp===640&&d.p.model==='TEST-640'&&d.over===.3&&d.n===5.76,d);
  await h.shot('panel-spec-desktop.png');
  await h.send('Emulation.setDeviceMetricsOverride',{width:375,height:812,deviceScaleFactor:1,mobile:true});
  await js(`document.getElementById('app').classList.add('panel-open');document.getElementById('panelSpecEditor').open=true;document.getElementById('panelSpecEditor').scrollIntoView();true`);
  await h.shot('panel-spec-mobile.png');
  check('expanded panel inputs fit mobile viewport',await js('document.documentElement.scrollWidth<=innerWidth+1'));
  check('no uncaught browser exceptions',h.runtimeErrors.length===0,h.runtimeErrors);
  await h.artifact('survey-spec-gaps-results.json',JSON.stringify(results,null,2));
}catch(e){check('fatal',false,{error:e.stack});}finally{if(h)await h.cleanup();}
console.log(`Survey spec gaps: ${results.filter(v=>v.pass).length}/${results.length} PASS`);
if(results.some(v=>!v.pass))process.exitCode=1;
