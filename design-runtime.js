import {normalizeDesignModel,polygonMetrics,containsPolygon,calculateMemberBOM} from './design-model.js';
import {getPanelId} from './design-placement.js';
import {mountDesignWorkspace} from './design-workspace.js';
import {createProjectStore} from './design-projects.js';
import {createTransferSession} from './design-transfer.js';
import {createVccProjectCloud} from './design-cloud.js';
import {buildDrawingSheets,downloadSVG,printDrawingSet} from './design-drawings.js';
import {normalizeDelivery,equipmentBOM,estimateDelivery,validateTransferPanel,buildDeliveryReport} from './design-delivery.js';
import {mountDeliveryUI} from './design-delivery-ui.js';
import {stampDesign} from './sales-kit-bridge.js';
import {libraryPanelSpec} from './design-equipment-library.js';
import {prepareRoofLibraryMaterials} from './design-model-assets.js';

const copy=value=>JSON.parse(JSON.stringify(value));
const download=(name,value)=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
};
const finite=(value,name,min=-1000,max=1000)=>{
  if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)throw Error(`${name}: nhập số từ ${min} đến ${max}.`);return value;
};
const ACTIVE_PROJECT='solar3d.activeProject.v1';
const CLOUD_ACCESS='solar3d.privateCloudAccess.v1';

export function createDesignRuntime(S) {
  const {state,THREE}=S;
  let tool='select',selectedPanel=null,measureStart=null,measurement=null,measureLine=null,preview=null;
  let workspace=null,deliveryUI=null,store=null,activeProjectId=null,project=null,projectTimer=null,loadingProject=false;
  let lastProjectScene='',projectStatus='Lưu trên máy',storageError='',transfer=null,transferOrigin=null,transferPeer=null;
  let ownDrag=null,cloudAdapter=null,cloudProjects=[],selectedEntity=null;
  const host=document.createElement('section');host.id='designWorkspaceHost';
  document.getElementById('panel').prepend(host);
  document.getElementById('app').classList.add('design-workspace-active');
  const model=()=>state.designModel;
  const settings=()=>state.workspaceSettings;
  const slopeOf=str=>S.slopeByKey(str.slopeKey);
  const strOf=id=>state.strings.find(s=>s.id===id);
  const panelMeshes=()=>state.strings.flatMap(str=>{
    const result=[];str.group?.traverse(o=>{if(o.isMesh&&Number.isInteger(o.userData.slotIndex))result.push(o);});return result;
  });
  function disposeOverlay(object){if(!object)return;S.scene.remove(object);object.geometry?.dispose();object.material?.dispose();}
  function currentFacts(){
    const facts=S.buildReportFacts(),bom=S.calcRackBOM(),delivery=normalizeDelivery(model().meta.delivery),energy=estimateDelivery(delivery,facts);
    return {panels:facts.panels,kwp:facts.kwp,roofAreaM2:S.roofPlanAreaM2(),shadePct:facts.shadePct,
      shadingAnnualLoss_pct:facts.shadingAnnualLoss_pct,bom:{...bom},customMembers:calculateMemberBOM(model().members).rows,
      equipmentSummary:equipmentBOM(delivery).map(i=>`${i.quantity} × ${[i.brand,i.model].filter(Boolean).join(' ')}`).join('; '),
      generatedAnnualKwh:energy.generatedAnnualKwh,selfUsedAnnualKwh:energy.selfUsedAnnualKwh,
      annualSavingsVnd:energy.annualSavingsVnd,investmentVnd:delivery.finance.investmentVnd,simplePaybackYears:energy.simplePaybackYears,
      energyMode:energy.mode,energySource:energy.source,energyAsOf:energy.asOf};
  }
  function deliverySnapshot(){return {delivery:normalizeDelivery(model().meta.delivery),facts:S.buildReportFacts(),
    identity:[project?.name,project?.variants.find(v=>v.id===project.activeVariantId)?.name].filter(Boolean).join(' / '),revision:model().meta.revision||1};}
  function readProject(){project=activeProjectId&&store?store.get(activeProjectId):null;return project;}
  function syncActiveProject(){
    if(loadingProject||!store||!activeProjectId)return;
    const scene=S.collectState(),encoded=JSON.stringify(scene);if(encoded===lastProjectScene)return;
    project=store.updateVariant(activeProjectId,{scene,facts:currentFacts(),expectedRevision:project.revision});
    lastProjectScene=encoded;projectStatus='Đã lưu phương án trên máy';
  }
  function scheduleProject(){
    if(!store||!activeProjectId||loadingProject)return;
    clearTimeout(projectTimer);projectTimer=setTimeout(()=>{
      try{syncActiveProject();render(false);}catch(error){projectStatus=error.message;S.notify(error.message,'warn');render(false);}
    },600);
  }
  try{
    store=createProjectStore({storage:localStorage,cloud:{
      read:options=>{if(!cloudAdapter)throw Error('Chưa kết nối kho hồ sơ VCC. Mở VCC và cấp quyền đồng bộ hồ sơ.');return cloudAdapter.read(options);},
      write:options=>{if(!cloudAdapter)throw Error('Chưa kết nối kho hồ sơ VCC. Mở VCC và cấp quyền đồng bộ hồ sơ.');return cloudAdapter.write(options);},
      list:()=>{if(!cloudAdapter)throw Error('Chưa kết nối kho hồ sơ VCC.');return cloudAdapter.list();}
    }});
    activeProjectId=localStorage.getItem(ACTIVE_PROJECT);project=activeProjectId?store.get(activeProjectId):null;
    if(!project)activeProjectId=null;
    const savedAccess=localStorage.getItem(CLOUD_ACCESS);
    if(savedAccess){cloudAdapter=createVccProjectCloud(JSON.parse(savedAccess));refreshCloudList();}
  }catch(error){storageError=error.message;}

  function getSnapshot(){
    const str=strOf(state.selectedId),entry=selectedPanel&&strOf(selectedPanel.stringId),sl=entry&&slopeOf(entry);
    const slot=entry&&sl&&S.designStringLayout(entry,sl).slots[selectedPanel.slotIndex];
    const selected=entry&&slot?{...selectedPanel,id:getPanelId(entry.id,selectedPanel.slotIndex),u:slot.x,v:slot.y,
      rot:slot.rotation||0,circuitId:model().circuits.find(c=>c.panelIds.includes(getPanelId(entry.id,selectedPanel.slotIndex)))?.id||''}:null;
    let projects=project?{...project,syncStatus:projectStatus}:null;
    let projectList=[];try{projectList=store?.list()||[];}catch(error){storageError=error.message;}
    return {tool,selectedString:str?{id:str.id,cx:str.cx,cy:str.cy,rot:str.rot,slopeKey:str.slopeKey}:null,
      selectedPanel:selected,selection:selectedEntity||selected,designModel:model(),workspaceSettings:settings(),circuits:model().circuits,
      geometry:{houseW:state.houseW,houseL:state.houseL,roofType:state.roofType,wallH:state.wallH},
      metrics:{...(model().footprint?polygonMetrics(model().footprint):{}),...currentFacts()},measurement,
      transferStatus:transfer?.getState()||{message:'Chưa gửi sang báo giá'},projects,projectList,cloudProjects,
      revision:model().meta.revision||1,status:storageError||projectStatus};
  }
  function render(saveProject=true){
    workspace?.render(getSnapshot());
    deliveryUI?.refresh();
    if(saveProject)scheduleProject();
    const hints={select:'Chọn tấm để xem thuộc tính · G để dời · D thêm · E tẩy · M đo',move:'Kéo cụm đã chọn · Giữ Alt để tạm bỏ bắt điểm',add:'Bấm ô trống để khôi phục; bấm mặt mái để thêm một tấm',erase:'Bấm tấm cần bỏ; Undo để phục hồi',measure:'Bấm hai điểm trên cùng mặt mái để đo; Escape để kết thúc'};
    document.getElementById('hint').textContent=hints[tool];
  }
  function commit(change,{geometry=false,check=false,impact=false,message='Đã áp dụng thay đổi.'}={}){
    const before=S.collectState(),beforeCount=S.buildReportFacts().panels;
    S.recordHistory();
    try{
      change();state.designModel=normalizeDesignModel(state.designModel);
      state.designModel.meta.revision=(before.designModel?.meta?.revision||0)+1;
      state.designModel.meta.updatedAt=new Date().toISOString();
      if(geometry)S.buildHouse();else S.rebuildStringGroups();
      if(check&&S.getLayoutWarnings().length)throw Error(S.getLayoutWarnings().map(w=>w.reason).join(' · '));
      if(impact){
        const afterCount=S.buildReportFacts().panels;
        const moved=state.strings.some(s=>{const prev=before.strings.find(p=>p.id===s.id);return prev&&(Math.abs(prev.cx-s.cx)>.001||Math.abs(prev.cy-s.cy)>.001);});
        if((afterCount!==beforeCount||moved)&&!window.confirm(`Thay đổi hình học: ${beforeCount} → ${afterCount} tấm hợp lệ${moved?'; một số cụm cần đổi vị trí':''}. Các tấm chưa vừa được giữ trong nháp. Áp dụng?`)){
          S.applyState(before);return {message:'Đã giữ nguyên thiết kế trước thay đổi.'};
        }
      }
      S.refreshAll();S.recordHistory();S.saveAuto();render();
      return {message};
    }catch(error){S.applyState(before);render();throw error;}
  }
  function selectPanel(stringId,slotIndex){
    selectedEntity=null;selectedPanel={stringId,slotIndex};S.selectString(stringId);render(false);
  }
  function setTool(value){
    if(!['select','move','add','erase','measure'].includes(value))throw Error('Công cụ không hợp lệ.');
    tool=value;measureStart=null;disposeOverlay(preview);preview=null;
    if(tool!=='measure'){disposeOverlay(measureLine);measureLine=null;}
    S.renderer.domElement.style.cursor=tool==='measure'?'crosshair':tool==='erase'?'not-allowed':tool==='add'?'copy':'';
    render(false);return {message:tool==='measure'?'Bấm hai điểm trên cùng mặt mái.':''};
  }
  function placementFor(str,index){
    const sl=slopeOf(str),slot=S.designStringLayout(str,sl).slots[index];if(!slot)throw Error('Tấm không còn tồn tại.');
    let result=model().panelPlacements.find(p=>p.stringId===str.id&&p.slotIndex===index);
    if(!result){result={id:getPanelId(str.id,index),stringId:str.id,slotIndex:index,u:slot.x,v:slot.y};model().panelPlacements.push(result);}return result;
  }
  function fillPlacements(){
    for(const str of state.strings)S.designStringLayout(str).slots.forEach((_,i)=>placementFor(str,i));
  }
  function patchString(id,patch){
    const str=strOf(id);if(!str)throw Error('Chọn một cụm pin trước.');
    if(Object.keys(patch).some(k=>!['cx','cy','rot','slopeKey'].includes(k)))throw Error('Thuộc tính cụm không hợp lệ.');
    for(const key of ['cx','cy'])if(patch[key]!=null)finite(patch[key],key,-1000,1000);
    if(patch.rot!=null)finite(patch.rot,'Góc xoay',0,350);
    if(patch.slopeKey!=null&&!S.slopeByKey(patch.slopeKey))throw Error('Mặt mái không tồn tại.');
    return commit(()=>{Object.assign(str,patch);const sl=slopeOf(str),lay=S.designStringLayout(str,sl);
      if(!S.insideRoof(sl,str.cx,str.cy,lay,str.rot)||S.collides(str.cx,str.cy,lay,S.otherFootprints(sl,str.id),str.rot,sl))throw Error('Vị trí yêu cầu vượt mái, khoảng mép hoặc chồng vật cản/cụm khác.');
    },{check:true,message:'Đã đặt cụm đúng tọa độ yêu cầu.'});
  }
  async function projectAction(action){
    if(!store)throw Error(storageError||'Bộ nhớ không khả dụng; tải JSON dự án để giữ thiết kế.');
    clearTimeout(projectTimer);
    if(action.type==='project-new'){
      syncActiveProject();project=store.create({name:action.name,scene:S.collectState(),facts:currentFacts(),sharedSurvey:state.survey?copy(state.survey):null});
      activeProjectId=project.id;localStorage.setItem(ACTIVE_PROJECT,project.id);lastProjectScene=JSON.stringify(S.collectState());
    }else if(action.type==='project-cloud-list'){
      await refreshCloudList();render(false);return {message:'Đã tải danh sách hồ sơ từ VCC.'};
    }else if(action.type==='project-pull'){
      if(!cloudAdapter)throw Error('Chưa kết nối kho hồ sơ VCC.');
      syncActiveProject();
      const localSummary=store.list().find(p=>p.id===action.id),local=localSummary?store.get(action.id):null;
      if(local){
        const fork=store.import(store.export(local.id));
        store.updateVariant(fork.id,{projectName:local.name+' — bản trên máy trước đồng bộ',expectedRevision:fork.revision});
      }
      const result=await store.sync(action.id,{direction:'pull',expectedRevision:local?.revision});
      project=result.project;activeProjectId=project.id;localStorage.setItem(ACTIVE_PROJECT,project.id);loadVariant(project);
      projectStatus=result.storage==='local'?'Đã tải từ máy chủ VCC (kho local)':'Đã tải hồ sơ từ kho VCC';
    }else if(action.type==='project-import'){
      if(!action.file||action.file.size>24*1024*1024)throw Error('File dự án tối đa 24 MB.');
      const bundle=JSON.parse(await action.file.text());
      // Validate scenes with the real editor before changing the project store.
      const before=S.collectState();loadingProject=true;
      try{for(const variant of bundle.project?.variants||[]){if(!S.applyState(variant.scene))throw Error('Một phương án trong file có hình học/dữ liệu không hợp lệ.');}}
      finally{S.applyState(before);loadingProject=false;}
      project=store.import(bundle);activeProjectId=project.id;localStorage.setItem(ACTIVE_PROJECT,project.id);loadVariant(project);
    }else if(action.type==='project-open'){
      syncActiveProject();const next=store.get(action.id);if(!next)throw Error('Hồ sơ không tồn tại.');project=next;activeProjectId=next.id;localStorage.setItem(ACTIVE_PROJECT,next.id);loadVariant(next);
    }else{
      if(!project){project=store.create({scene:S.collectState(),facts:currentFacts()});activeProjectId=project.id;localStorage.setItem(ACTIVE_PROJECT,project.id);}
      syncActiveProject();
      if(action.type==='project-duplicate'){
        project=store.duplicateVariant(project.id,{name:action.name,expectedRevision:project.revision});loadVariant(project);
      }else if(action.type==='project-select'){
        const candidate=project.variants.find(v=>v.id===action.id);if(!candidate)throw Error('Phương án không tồn tại.');
        const before=S.collectState();loadingProject=true;
        try{if(!S.applyState(candidate.scene))throw Error('Không mở được phương án; thiết kế hiện tại được giữ.');}
        catch(error){S.applyState(before);throw error;}finally{loadingProject=false;}
        project=store.selectVariant(project.id,{variantId:action.id,expectedRevision:project.revision});lastProjectScene=JSON.stringify(S.collectState());S.recordHistory();S.saveAuto();
      }else if(action.type==='project-export')download((project.name||'ho-so')+'.solar3d-project.json',store.export(project.id));
      else if(action.type==='project-sync'){
        if(!cloudAdapter)throw Error('Kết nối VCC để cấp quyền đồng bộ hồ sơ trước. Bản trên máy vẫn được giữ.');
        projectStatus='Đang đồng bộ…';render(false);
        try{const result=await store.sync(project.id,{expectedRevision:project.revision});project=result.project;
          projectStatus=result.storage==='local'?'Đã lưu trên máy chủ VCC (kho local)':result.status==='synced'?'Đã đồng bộ hồ sơ VCC':'Còn thay đổi mới trên máy cần đồng bộ';}
        catch(error){projectStatus=error.message;throw error;}
      }
    }
    render(false);return {message:projectStatus==='Đã đồng bộ hồ sơ VCC'?projectStatus:'Đã lưu hồ sơ và phương án trên máy.'};
  }
  function loadVariant(p){
    const variant=p.variants.find(v=>v.id===p.activeVariantId);if(!variant)throw Error('Không có phương án đang chọn.');
    const before=S.collectState();loadingProject=true;
    try{if(!S.applyState(variant.scene))throw Error('Phương án không hợp lệ.');lastProjectScene=JSON.stringify(S.collectState());S.resetDesignHistory();S.saveAuto();}
    catch(error){S.applyState(before);throw error;}finally{loadingProject=false;}
  }
  async function action(a){
    if(a.type==='tool')return setTool(a.tool);
    if(a.type==='library-panel'){
      const spec=libraryPanelSpec(a.id);await prepareRoofLibraryMaterials(spec);
      if(!S.applyPanelSpec(spec))throw Error('Chưa áp dụng thông số tấm.');
      render(false);return {message:'Đã áp dụng tấm từ thư viện.'};
    }
    if(a.type==='set-delivery'){
      const delivery=normalizeDelivery(a.delivery);estimateDelivery(delivery,S.buildReportFacts());
      return commit(()=>{model().meta.delivery=delivery;},{message:'Đã lưu hồ sơ thiết bị và số liệu vào phương án.'});
    }
    if(a.type==='delivery-report')return openDeliveryReport(a.audience);
    if(a.type==='project-cloud-connect'){S.openProjectCloud();return {message:'Trong VCC, chọn Kết nối kho hồ sơ 3D để cấp quyền đồng bộ.'};}
    if(a.type.startsWith('project-'))return projectAction(a);
    if(a.type==='export-svg')return showDrawingPreview();
    if(a.type==='print-a3'){const sheets=buildDrawingSheets(drawingDocument());await printDrawingSet(sheets);return {message:`Đã mở ${sheets.length} trang bản vẽ A3. Chọn in 100% để giữ tỷ lệ.`};}
    if(a.type==='set-string')return patchString(a.id,a.patch);
    if(a.type==='workspace-settings'){
      const next={...settings(),...a.patch};finite(next.snapStep,'Bước bắt điểm',.001,10);finite(next.nudgeStep,'Bước dịch',.001,10);
      state.workspaceSettings=next;S.saveAuto();render(false);return {message:'Đã cập nhật bước bắt điểm và dịch chuyển.'};
    }
    if(a.type==='align-string'){
      const str=strOf(a.id);if(!str)throw Error('Chưa chọn cụm.');const sl=slopeOf(str),e=S.layoutProjection(sl,S.designStringLayout(str,sl),str.rot),m=finite(a.margin,'Khoảng mép',0,10);
      const patch={};if(a.edge==='left')patch.cx=-sl.uLen/2+m+e.hu;else if(a.edge==='right')patch.cx=sl.uLen/2-m-e.hu;
      else if(a.edge==='top')patch.cy=-sl.vLen/2+m+e.hv;else if(a.edge==='bottom')patch.cy=sl.vLen/2-m-e.hv;else throw Error('Cạnh căn không hợp lệ.');
      return patchString(str.id,patch);
    }
    if(a.type==='set-rack'){
      const rack=copy(a.rack||{}),keys=['columnSection','beamSection','railSection','braceSection'];
      if(rack.columnSpacingM!=null)finite(rack.columnSpacingM,'Nhịp cột',.5,6);
      if(rack.material&&!['steel','aluminium'].includes(rack.material))throw Error('Vật liệu khung chưa hỗ trợ.');
      for(const key of keys)if(rack[key]){
        const p=rack[key];finite(p.width_mm,'Rộng tiết diện',5,1000);finite(p.height_mm,'Cao tiết diện',5,1000);finite(p.thickness_mm,'Dày tiết diện',.1,100);
        if(2*p.thickness_mm>=Math.min(p.width_mm,p.height_mm))throw Error('Bề dày phải nhỏ hơn nửa cạnh tiết diện.');
      }
      if(Object.keys(rack).some(k=>![...keys,'material','columnSpacingM'].includes(k)))throw Error('Thông số khung không hợp lệ.');
      return commit(()=>{model().rack=rack;},{geometry:true,message:'Đã dựng lại khung theo nhịp cột và tiết diện áp dụng.'});
    }
    if(a.type==='set-geometry'){
      const ranges={houseW:[4,30],houseL:[4,30],wallH:[2.6,4.5]};
      for(const [k,v]of Object.entries(a.patch)){if(k==='roofType'){if(!['bang','ton','ngoi','nhat','hai_doc_bang'].includes(v))throw Error('Loại mái không hợp lệ.');}
        else if(ranges[k])finite(v,k,...ranges[k]);else throw Error('Thuộc tính hình học không hợp lệ.');}
      if(model().footprint&&(a.patch.roofType||state.roofType)!=='bang')throw Error('Mái đa giác đo độc lập đang bật. Dùng các vùng mái để thêm mặt dốc hoặc bỏ đường bao trước.');
      return commit(()=>Object.assign(state,a.patch),{geometry:true,impact:true,message:'Đã dựng lại công trình theo số đo.'});
    }
    if(a.type==='footprint'){
      if(a.points)polygonMetrics(a.points);
      return commit(()=>{model().footprint=a.points?copy(a.points):null;if(a.points){state.roofType='bang';state.roofPoly=null;}},
        {geometry:true,impact:true,message:'Đã áp dụng hình mái thật; diện tích và vùng đặt pin đã cập nhật.'});
    }
    if(['set-zones','set-obstacles','set-members'].includes(a.type)){
      const field=a.type.slice(4);return commit(()=>{
        const next={...model(),[field]:a[field]};state.designModel=normalizeDesignModel(next);
      },{geometry:true,impact:field!=='members',message:`Đã cập nhật ${field==='zones'?'các mặt mái':field==='obstacles'?'vật cản và vùng cấm':'cấu kiện và khối lượng'}.`});
    }
    if(a.type==='set-panel'){
      const str=strOf(a.stringId??selectedPanel?.stringId),index=a.slotIndex??selectedPanel?.slotIndex;
      if(!str||!Number.isInteger(index))throw Error('Chọn một tấm trên mô hình trước.');
      finite(a.patch.u,'Độ lệch U');finite(a.patch.v,'Độ lệch V');if(a.patch.rot!=null)finite(a.patch.rot,'Góc riêng tấm',-360,360);
      return commit(()=>{Object.assign(placementFor(str,index),{u:a.patch.u,v:a.patch.v,...(a.patch.rot!=null?{rotation:a.patch.rot}:{})});
        const sl=slopeOf(str),lay=S.designStringLayout(str,sl);
        if(!S.insideRoof(sl,str.cx,str.cy,lay,str.rot)||S.collides(str.cx,str.cy,lay,S.otherFootprints(sl,str.id),str.rot,sl))throw Error('Tấm ra ngoài mái/khoảng tránh hoặc chồng cụm khác.');
        if(hasPanelOverlap(str,lay,index))throw Error('Vị trí tấm chồng một tấm khác trong cụm.');
      },{check:true,message:'Đã dời riêng tấm; giữ nguyên liên kết chuỗi điện.'});
    }
    if(a.type==='delete-panel')return togglePanel(selectedPanel?.stringId,selectedPanel?.slotIndex,true);
    if(a.type==='duplicate-panel'){
      const str=strOf(selectedPanel?.stringId),sl=str&&slopeOf(str);if(!str||!sl)throw Error('Chọn tấm để nhân bản.');
      const slot=S.designStringLayout(str,sl).slots[selectedPanel.slotIndex],origin=S.stringOrigin(sl,str.cx+slot.x+slot.fU+.02,str.cy+slot.y);
      return addAt(sl,origin);
    }
    if(a.type==='set-circuit')return commit(()=>{
      fillPlacements();const existing=model().circuits.find(c=>c.id===a.id);
      const next={id:a.id||crypto.randomUUID(),name:a.patch.name||'Chuỗi điện',mpptId:a.patch.mpptId||'',panelIds:a.patch.panelIds||[]};
      if(existing)Object.assign(existing,next);else model().circuits.push(next);
    },{message:'Đã cập nhật chuỗi điện; vị trí các tấm được giữ nguyên.'});
    throw Error('Thao tác chưa được hỗ trợ.');
  }
  function hasPanelOverlap(str,lay,index){
    const a=lay.slots[index];if(!a)return false;
    const corners=s=>{const th=(s.rotation||0)*Math.PI/180,c=Math.cos(th),q=Math.sin(th);return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>({x:s.x+c*x*s.fU/2-q*y*s.fV/2,y:s.y+q*x*s.fU/2+c*y*s.fV/2}));};
    const overlap=(p,q)=>[p,q].every(poly=>poly.every((v,i)=>{
      const next=poly[(i+1)%poly.length],axis={x:next.y-v.y,y:v.x-next.x},pp=p.map(x=>x.x*axis.x+x.y*axis.y),qq=q.map(x=>x.x*axis.x+x.y*axis.y);
      return Math.min(Math.max(...pp),Math.max(...qq))-Math.max(Math.min(...pp),Math.min(...qq))>1e-7;
    }));
    return lay.slots.some((b,i)=>i!==index&&!str.disabled?.includes(i)&&overlap(corners(a),corners(b)));
  }
  function togglePanel(stringId,index,disabled){
    const str=strOf(stringId);if(!str||!Number.isInteger(index))throw Error('Chưa chọn tấm.');
    return commit(()=>{
      const values=new Set(str.disabled||[]);if(disabled)values.add(index);else values.delete(index);str.disabled=[...values];
    },{message:disabled?'Đã tẩy tấm; có thể Undo hoặc dùng Thêm để khôi phục.':'Đã khôi phục tấm.'});
  }
  function addAt(sl,p){
    const rel=p.clone().sub(sl.origin),cx=rel.dot(sl.u),cy=rel.dot(sl.v);
    return commit(()=>{
      const str={id:state.nextId++,slopeKey:sl.key,count:1,dir:state.dirChoice||'doc',rot:0,cx,cy,disabled:[],group:null};
      const lay=S.designStringLayout(str,sl);
      if(!S.insideRoof(sl,cx,cy,lay)||S.collides(cx,cy,lay,S.otherFootprints(sl,null),0,sl))throw Error('Vị trí chưa đủ chỗ cho một tấm và khoảng tránh.');
      state.strings.push(str);state.selectedId=str.id;selectedPanel={stringId:str.id,slotIndex:0};
      fillPlacements();
      if(!model().circuits.length){
        model().circuits=state.strings.map(s=>({id:`circuit-${s.id}`,name:`Chuỗi ${s.id}`,mpptId:'',panelIds:S.designStringLayout(s).slots.map((_,i)=>getPanelId(s.id,i))}));
      }
    },{message:'Đã thêm một tấm vào bố trí; gán chuỗi điện trong mục Bố trí.'});
  }
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  function cast(event){
    const box=S.renderer.domElement.getBoundingClientRect();ndc.set((event.clientX-box.left)/box.width*2-1,-(event.clientY-box.top)/box.height*2+1);
    ray.setFromCamera(ndc,S.camera);S.houseGroup.updateMatrixWorld(true);
    const hit=ray.intersectObjects(panelMeshes(),false)[0];
    const roofHits=ray.intersectObjects(S.getSlopes().map(sl=>sl.mesh),true);
    const roofHit=roofHits[0];let sl=null;
    if(roofHit)sl=S.getSlopes().find(s=>{let o=roofHit.object;while(o){if(o===s.mesh)return true;o=o.parent;}return false;});
    const objects=S.getDesignGeometry()?.group;
    const objectHit=objects&&ray.intersectObject(objects,true).map(h=>{
      let o=h.object;while(o){if(o.userData.isDesignObstacle)return {...h,entity:{type:'obstacle',id:o.userData.designObstacleId}};
        if(o.userData.isDesignMember)return {...h,entity:{type:'member',id:o.userData.designMemberId}};o=o.parent;}return null;
    }).filter(Boolean).find(h=>(!hit||h.distance<hit.distance)&&(!roofHit||h.distance<=roofHit.distance+.15));
    return {hit,roofHit,slope:sl,objectHit};
  }
  function snappedPoint(p,sl,event){
    const rel=p.clone().sub(sl.origin),step=settings().snapStep;
    if(settings().snapEnabled&&!event?.altKey){const u=Math.round(rel.dot(sl.u)/step)*step,v=Math.round(rel.dot(sl.v)/step)*step;return sl.origin.clone().addScaledVector(sl.u,u).addScaledVector(sl.v,v);}
    return p;
  }
  function pointerDown(event){
    if(event.button!==0||document.getElementById('tourOverlay')?.getAttribute('aria-hidden')==='false')return false;
    const {hit,roofHit,slope,objectHit}=cast(event);
    if(objectHit&&['select','move'].includes(tool)){
      selectedEntity=objectHit.entity;selectedPanel=null;render(false);
      if(tool==='move'){
        S.recordHistory();ownDrag={entity:selectedEntity,before:S.collectState(),start:S.houseGroup.worldToLocal(objectHit.point.clone()),worldY:objectHit.point.y,pointerId:event.pointerId};
        S.controls.enabled=false;S.renderer.domElement.setPointerCapture(event.pointerId);
      }return true;
    }
    if(hit){
      const {stringId,slotIndex,isDisabled}=hit.object.userData;selectPanel(stringId,slotIndex);
      if(tool==='erase'){if(!isDisabled)togglePanel(stringId,slotIndex,true);return true;}
      if(tool==='add'){if(isDisabled)togglePanel(stringId,slotIndex,false);return true;}
      if(tool==='select')return true;
      if(tool==='move')return false;
    }
    if(tool==='measure'&&roofHit&&slope){
      const p=snappedPoint(S.houseGroup.worldToLocal(roofHit.point.clone()),slope,event);
      if(!measureStart||measureStart.slopeKey!==slope.key){measureStart={point:p,slopeKey:slope.key};measurement=null;}
      else{
        const a=measureStart.point,b=p,dx=b.x-a.x,dz=b.z-a.z;
        measurement={planM:Math.hypot(dx,dz),surfaceM:a.distanceTo(b),dx,dz,dy:b.y-a.y,slopeKey:slope.key};
        disposeOverlay(measureLine);measureLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints([S.houseGroup.localToWorld(a.clone()),S.houseGroup.localToWorld(b.clone())]),new THREE.LineBasicMaterial({color:0xf4a825,depthTest:false}));
        measureLine.userData.isDesignOverlay=true;S.scene.add(measureLine);measureStart=null;
      }render(false);return true;
    }
    if(tool==='add'&&roofHit&&slope){addAt(slope,snappedPoint(S.houseGroup.worldToLocal(roofHit.point.clone()),slope,event));return true;}
    if(tool==='select'&&slope?.key.startsWith('zone:')){selectedEntity={type:'zone',id:slope.key.slice(5)};selectedPanel=null;render(false);return true;}
    return tool==='erase'||tool==='measure'||tool==='add';
  }
  function pointerMove(event){
    if(ownDrag){
      cast(event);const p=new THREE.Vector3(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),-ownDrag.worldY);
      if(ray.ray.intersectPlane(plane,p)){
        S.houseGroup.worldToLocal(p);let dx=p.x-ownDrag.start.x,dz=p.z-ownDrag.start.z;
        if(settings().snapEnabled&&!event.altKey){dx=Math.round(dx/settings().snapStep)*settings().snapStep;dz=Math.round(dz/settings().snapStep)*settings().snapStep;}
        const next=copy(ownDrag.before.designModel),entity=ownDrag.entity;
        if(entity.type==='obstacle'){const o=next.obstacles.find(o=>o.id===entity.id);o.x+=dx;o.z+=dz;}
        else if(entity.type==='member'){const m=next.members.find(m=>m.id===entity.id);for(const key of ['a','b']){m[key].x+=dx;m[key].z+=dz;}}
        try{state.designModel=normalizeDesignModel(next);S.buildHouse();ownDrag.error=null;}
        catch(error){ownDrag.error=error.message;}
      }return true;
    }
    if(tool==='add'||tool==='erase'){
      const hit=cast(event);disposeOverlay(preview);preview=null;
      if(hit.roofHit&&hit.slope&&tool==='add'){
        const p=snappedPoint(S.houseGroup.worldToLocal(hit.roofHit.point.clone()),hit.slope,event),spec=S.getPanelSpec();
        preview=new THREE.Mesh(new THREE.PlaneGeometry(spec.width_mm/1000,spec.length_mm/1000),new THREE.MeshBasicMaterial({color:0x16a085,transparent:true,opacity:.3,side:THREE.DoubleSide,depthWrite:false}));
        preview.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),hit.slope.n.clone().transformDirection(S.houseGroup.matrixWorld));
        preview.position.copy(S.houseGroup.localToWorld(p)).addScaledVector(hit.slope.n,.05);preview.userData.isDesignOverlay=true;S.scene.add(preview);
      }
    }
    return false;
  }
  function pointerUp(){
    if(!ownDrag)return false;
    const drag=ownDrag,next=copy(model());ownDrag=null;S.controls.enabled=true;
    try{S.renderer.domElement.releasePointerCapture(drag.pointerId);}catch{}
    S.applyState(drag.before);
    if(drag.error){S.notify(drag.error,'warn');render(false);return true;}
    commit(()=>{state.designModel=next;},{geometry:true,impact:true,message:'Đã di chuyển đối tượng.'});return true;
  }
  function snapString(str,sl,event){
    if(!settings().snapEnabled||event.altKey)return;
    const step=settings().snapStep,threshold=step*.55;str.cx=Math.round(str.cx/step)*step;str.cy=Math.round(str.cy/step)*step;
    const e=S.layoutProjection(sl,S.designStringLayout(str,sl),str.rot);
    const xs=[0,-sl.uLen/2+S.slopeMargin(sl)+e.hu,sl.uLen/2-S.slopeMargin(sl)-e.hu],ys=[0,-sl.vLen/2+S.slopeMargin(sl)+e.hv,sl.vLen/2-S.slopeMargin(sl)-e.hv];
    for(const other of state.strings)if(other.id!==str.id&&other.slopeKey===str.slopeKey){xs.push(other.cx);ys.push(other.cy);}
    const near=(value,candidates)=>candidates.reduce((best,v)=>Math.abs(value-v)<Math.abs(value-best)?v:best,candidates[0]);
    const x=near(str.cx,xs),y=near(str.cy,ys);if(Math.abs(x-str.cx)<threshold)str.cx=x;if(Math.abs(y-str.cy)<threshold)str.cy=y;
  }
  function drawingDocument(){
    S.houseGroup.updateMatrixWorld(true);
    const roofs=S.getSlopes().map(sl=>{
      const uv=[[-sl.uHalfAt(-sl.vLen/2),-sl.vLen/2],[sl.uHalfAt(-sl.vLen/2),-sl.vLen/2],[sl.uHalfAt(sl.vLen/2),sl.vLen/2],[-sl.uHalfAt(sl.vLen/2),sl.vLen/2]];
      const ps=sl.poly?sl.poly.map(p=>({x:p.x,y:sl.heightAt?.(p.x,p.z)??sl.origin.y,z:p.z})):uv.map(([u,v])=>sl.origin.clone().addScaledVector(sl.u,u).addScaledVector(sl.v,v));
      return {id:sl.key,name:sl.label,points:ps.map(p=>({x:p.x,y:p.y,z:p.z})),holes:sl.holes||[]};
    });
    const panels=panelMeshes().filter(m=>!m.userData.isDisabled).map((mesh,i)=>{
      const {width:w,height:h,depth:d}=mesh.geometry.parameters;
      const points=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([x,y])=>S.houseGroup.worldToLocal(mesh.localToWorld(new THREE.Vector3(x,y,d/2))));
      return {id:getPanelId(mesh.userData.stringId,mesh.userData.slotIndex),label:i+1,stringId:mesh.userData.stringId,points:points.map(p=>({x:p.x,y:p.y,z:p.z}))};
    });
    const members=copy(model().members),memberRows=calculateMemberBOM(model().members).rows;
    for(const str of state.strings)str.group?.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.userData.bomLength)return;
      const geo=mesh.geometry.parameters;let axis='y',len=geo.height||mesh.userData.bomLength;
      if(geo.width>len){axis='x';len=geo.width;}if(geo.depth>len){axis='z';len=geo.depth;}
      const a=new THREE.Vector3(),b=new THREE.Vector3();a[axis]=-len/2;b[axis]=len/2;
      S.houseGroup.worldToLocal(mesh.localToWorld(a));S.houseGroup.worldToLocal(mesh.localToWorld(b));
      const id=`K${members.length+1}`;members.push({id,name:mesh.userData.bomKind,a:{x:a.x,y:a.y,z:a.z},b:{x:b.x,y:b.y,z:b.z}});
      memberRows.push({id,lengthM:a.distanceTo(b),sectionLabel:mesh.userData.bomKind,massKg:null});
    });
    const facts=S.buildReportFacts();
    return {id:project?.id||'LOCAL',revision:model().meta.revision||1,title:project?.name||'Thiết kế điện mặt trời',
      date:new Date().toLocaleDateString('vi-VN'),status:'draft',houseAngle:state.houseAngle,roofs,panels,members,memberRows,
      obstacles:(S.getDesignGeometry()?.obstacles||[]).map(o=>({id:o.id,type:o.type,points:o.footprint})),kwp:facts.kwp,roofAreaM2:S.roofPlanAreaM2()};
  }
  function showDrawingPreview(){
    const sheets=buildDrawingSheets(drawingDocument()),dialog=document.createElement('dialog');dialog.className='design-drawing-preview';
    dialog.style.cssText='width:min(1100px,94vw);max-height:92dvh;border:1px solid #ccd6df;border-radius:12px;padding:12px';
    const bar=document.createElement('div');bar.style.cssText='display:flex;gap:8px;flex-wrap:wrap;position:sticky;top:0;background:white;padding:6px;z-index:1';
    const select=document.createElement('select');select.setAttribute('aria-label','Chọn bản vẽ');['SOL-01 Mặt bằng','SOL-02 Mặt đứng / mặt cắt','SOL-03 Khung và khối lượng'].forEach((label,i)=>{const opt=document.createElement('option');opt.value=i;opt.textContent=label;select.append(opt);});
    const view=document.createElement('div');view.innerHTML=sheets[0];view.querySelector('svg').style.cssText='width:100%;height:auto';
    select.onchange=()=>{view.innerHTML=sheets[Number(select.value)];view.querySelector('svg').style.cssText='width:100%;height:auto';};
    const save=document.createElement('button');save.textContent='Tải SVG trang này';save.onclick=()=>downloadSVG(sheets,Number(select.value));
    const print=document.createElement('button');print.textContent='In / lưu PDF A3';print.onclick=()=>printDrawingSet(sheets);
    const close=document.createElement('button');close.textContent='Đóng';close.onclick=()=>dialog.close();
    bar.append(select,save,print,close);dialog.append(bar,view);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
    return {message:'Bộ bản vẽ vector lấy trực tiếp từ hình học hiện tại.'};
  }
  async function openDeliveryReport(audience){
    const dialog=document.createElement('dialog');dialog.className='delivery-dialog';dialog.setAttribute('aria-label','Xem báo cáo cố định');
    dialog.style.cssText='width:min(1050px,96vw);height:94dvh;max-height:94dvh;padding:12px';
    const bar=document.createElement('div');bar.style.cssText='display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding-bottom:10px';
    const message=document.createElement('span');message.textContent='Đang chụp và khóa snapshot báo cáo…';message.setAttribute('role','status');
    const print=document.createElement('button');print.type='button';print.textContent='In / lưu PDF';print.disabled=true;
    const save=document.createElement('a');save.textContent='Tải bản HTML';save.hidden=true;save.download=`ho-so-${audience}.html`;
    const close=document.createElement('button');close.type='button';close.textContent='Đóng báo cáo';close.onclick=()=>dialog.close();
    const frame=document.createElement('iframe');frame.title='Báo cáo từ snapshot cố định';frame.dataset.deliveryReport=audience;frame.style.cssText='display:block;width:100%;height:calc(100% - 70px);border:1px solid #d5dfe7;background:#edf3f7';
    bar.append(print,save,close,message);dialog.append(bar,frame);document.body.append(dialog);dialog.showModal();
    let reportURL='';dialog.addEventListener('close',()=>{if(reportURL)URL.revokeObjectURL(reportURL);dialog.remove();},{once:true});
    try{
      syncActiveProject();
      const scene=S.collectState(),facts=copy(S.buildReportFacts()),variant=project?.variants.find(v=>v.id===project.activeVariantId);
      const input={audience,delivery:normalizeDelivery(scene.designModel.meta.delivery),panelSpec:copy(S.getPanelSpec()),facts,
        snapshot:S.captureStandardSnapshots({watermark:false,cleanMeasurements:true,onlyPrimary:true})[0]?.dataUrl||null,memberRows:drawingDocument().memberRows,
        internalWarnings:S.getLayoutWarnings().map(w=>w.reason),
        identity:{projectId:project?.id||'LOCAL',projectName:project?.name||'',variantId:variant?.id||'',variantName:variant?.name||'',
          revision:scene.designModel.meta.revision||1,createdAt:new Date().toISOString()}};
      const stamped=await stampDesign({scene3d:JSON.stringify(scene)});input.identity.snapshotSceneHash=stamped.snapshotSceneHash;
      if(!dialog.open)return {message:'Đã đóng bản xem báo cáo.'};
      const html=buildDeliveryReport(input);reportURL=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));save.href=reportURL;save.hidden=false;
      frame.onload=()=>{print.disabled=false;message.textContent=`Snapshot r${input.identity.revision} · ${stamped.snapshotSceneHash.slice(0,12)} · bản cố định`;};frame.srcdoc=html;
      print.onclick=()=>{frame.contentWindow.focus();frame.contentWindow.print();};
      return {message:'Đã mở hồ sơ từ cùng một snapshot. Chọn In / lưu PDF trong báo cáo.'};
    }catch(error){if(dialog.open)dialog.close();throw error;}
  }
  function sendTransfer(peer,origin,payload){
    validateTransferPanel(payload.panelSpec||S.getPanelSpec(),payload);
    if(!transfer||origin!==transferOrigin){
      transfer?.dispose();transferOrigin=origin;
      transfer=createTransferSession({origin,source:()=>transferPeer,send:message=>transferPeer.postMessage(message,origin),onChange:status=>{render(false);if(status.status!=='pending')S.notify(status.message,status.status==='error'?'warn':'ok');}});
    }
    transferPeer=peer;return transfer.start(payload);
  }
  async function refreshCloudList(){
    if(!cloudAdapter)return;try{cloudProjects=await cloudAdapter.list();render(false);}catch(error){projectStatus=error.message;render(false);}
  }
  function handleMessage(event){
    if(transfer?.handleMessage(event))return true;
    if(event.data?.type==='VCC_PROJECT_CLOUD_ACCESS'&&event.data.schemaVersion===1&&S.isVccPeer(event)){
      try{
        const access={apiOrigin:event.data.apiOrigin,workspaceId:event.data.workspaceId,ownerToken:event.data.ownerToken};
        const adapter=createVccProjectCloud(access);localStorage.setItem(CLOUD_ACCESS,JSON.stringify(access));cloudAdapter=adapter;
        projectStatus=event.data.storage==='local'?'Đã kết nối VCC; máy chủ đang dùng kho local':'Đã kết nối kho hồ sơ VCC';refreshCloudList();render(false);
      }catch(error){S.notify(error.message,'warn');}return true;
    }
    return false;
  }
  function storageChanged(event){if(event.key===ACTIVE_PROJECT||event.key==='solar3d.projects.v1'){projectStatus='Hồ sơ đã thay đổi ở tab khác. Mở lại để đối chiếu trước khi lưu.';render(false);}}
  window.addEventListener('storage',storageChanged);
  workspace=mountDesignWorkspace({host,canvasWrap:document.getElementById('canvasWrap'),getSnapshot,onAction:action,isInteractionBlocked:()=>Boolean(S.isPresentationActive?.())});
  deliveryUI=mountDeliveryUI({host,THREE,getSnapshot:deliverySnapshot,onAction:action});
  render(false);
  const safePointer=callback=>event=>{if(S.isPresentationActive?.())return true;try{return callback(event);}catch(error){S.notify(error.message,'warn');render(false);return true;}};
  return {get tool(){return tool;},getSnapshot,render,action,pointerDown:safePointer(pointerDown),pointerMove:safePointer(pointerMove),pointerUp,snapString,drawingDocument,
    buildDrawingSheets:()=>buildDrawingSheets(drawingDocument()),sendTransfer,handleMessage,openEquipmentLibrary:()=>deliveryUI.openLibrary(),
    setCloudAdapter(adapter){cloudAdapter=adapter;projectStatus='Đã kết nối kho hồ sơ VCC';refreshCloudList();render(false);},
    dispose(){clearTimeout(projectTimer);workspace.dispose();deliveryUI.dispose();transfer?.dispose();window.removeEventListener('storage',storageChanged);disposeOverlay(preview);disposeOverlay(measureLine);}};
}
