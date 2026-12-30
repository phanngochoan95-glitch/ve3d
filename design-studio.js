// The drafting controls and the decorative scene live outside the design
// document. They never create objects in a bill, a drawing, or a survey.
const paths={
  select:'M4 3l16 9-7 1 4 7-3 1-4-7-4 5z',
  move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  add:'M4 4h16v16H4zM8 12h8m-4-4v8',
  erase:'m3 14 11-11 7 7-10 11H9zm4-4 7 7M9 21h12',
  measure:'m2 15 13-13 7 7-13 13zM6 11l3 3m0-6 2 2m1-5 3 3',
  cube:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
  report:'M5 2h10l4 4v16H5zM15 2v5h4M9 17v-3m3 3v-7m3 7v-5',
  compass:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0ZM8 16l2-6 6-2-2 6z',
  front:'m2 11 10-8 10 8M5 9v12h14V9m-9 12v-7h4v7',
  top:'M3 5h18v14H3zM3 12h18M12 5v14',
  light:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M19 5l-1.5 1.5M5 19l1.5-1.5M19 19l-1.5-1.5',
  dimensions:'M3 4v16M21 4v16M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4',
  trees:'M2 21h20M8 21v-5M3 16h10L8 3zM17 21v-6m-3-4c0-7 7-7 7 0 0 5-7 5-7 0Z',
  sliders:'M4 7h9m4 0h3M4 17h3m4 0h9M13 5h4v4h-4zm-6 10h4v4H7z',
  bolt:'m13 2-8 12h6l-1 8 9-12h-6z',
};
const icon=key=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;

export function mountDesignStudio(api, {ground,sunMesh,resize,compass,dimensionVisible,apex,cancelTween}) {
  const {THREE:T,scene,houseGroup,camera,state}=api;
  const get=id=>document.getElementById(id);
  const root=get('root'),canvas=get('canvasWrap');
  const bar=document.createElement('header');
  bar.className='studio-header';
  bar.innerHTML=`<div class="studio-title"><span class="studio-mark">${icon('bolt')}</span>
    <div><p>VE3D · ĐIỆN MẶT TRỜI</p><h1>Bàn thiết kế</h1></div></div>
    <div class="studio-actions" id="studioActions"></div>`;
  root.classList.add('studio');root.prepend(bar);
  const actions=get('studioActions');
  for(const [id,name,key] of [['equipmentLibraryOpenBtn','Thư viện 3D','cube'],['deliveryOpenBtn','Thiết bị & báo cáo','report']]){
    const button=get(id);
    button.title=button.textContent;
    button.setAttribute('aria-label',button.title);
    button.removeAttribute('style');
    button.innerHTML=icon(key)+'<span>'+name+'</span>';
    actions.append(button);
  }
  const heading=get('designWorkspace').querySelector('.dw-title-row h2');
  heading.textContent='Hệ điện mặt trời';
  const cameraBar=canvas.querySelector('.cam-presets-row');
  cameraBar.removeAttribute('style');
  cameraBar.setAttribute('role','group');cameraBar.setAttribute('aria-label','Góc nhìn thiết kế');
  canvas.append(cameraBar);
  const views=[['camIsoBtn','cube','3D'],['camFrontBtn','front','Mặt trước'],['camTopBtn','top','Mái 2D']];
  for(const [id,key,label] of views){
    const button=get(id);
    button.type='button';button.innerHTML=icon(key)+'<span>'+label+'</span>';
    button.setAttribute('aria-label',label);
    cameraBar.append(button);
  }
  const overlay=get('houseDirOverlay');
  const toggle=get('overlayToggleBtn');
  overlay.classList.add('collapsed');
  toggle.setAttribute('aria-controls','overlayCollapsible');
  toggle.setAttribute('aria-label','Hướng nhà và giờ nắng');
  toggle.setAttribute('aria-expanded','false');
  toggle.textContent='▸';
  const label=overlay.querySelector('.house-dir-label');
  label.firstChild.textContent='Hướng nhà ';
  label.insertAdjacentHTML('afterbegin',icon('compass'));
  overlay.querySelector('.house-dir-header').addEventListener('click',event=>{
    if(!toggle.contains(event.target))toggle.click();
  });
  const fab=get('fab');
  fab.setAttribute('aria-label',fab.title);
  fab.innerHTML=icon('sliders')+'<span>Thiết kế</span>';
  const close=get('panelClose');
  close.setAttribute('aria-label','Đóng bảng thiết kế');
  get('panel').prepend(close);
  for(const key of ['select','move','add','erase','measure']){
    const mark=get('dw-tool-'+key).querySelector('.dw-tool-icon');
    mark.innerHTML=icon(key);
  }
  const layerBar=document.createElement('div');layerBar.className='studio-layers';
  layerBar.setAttribute('role','group');layerBar.setAttribute('aria-label','Lớp hiển thị');
  canvas.append(layerBar);
  function switchLayer(key,title,on,change){
    const button=document.createElement('button');
    button.type='button';button.id='studio-'+key;button.title=title;
    button.innerHTML=icon(key);button.setAttribute('aria-label',title);
    button.setAttribute('aria-pressed',String(on));layerBar.append(button);
    button.onclick=()=>{
      on=!on;button.setAttribute('aria-pressed',String(on));change(on);
    };
    return button;
  }
  let dims=true,showSun=false,showSite=true,selectedView='iso',lastFrame='';
  const overlays=new T.Group();overlays.name='design-landscape';
  overlays.userData.isDesignOverlay=true;scene.add(overlays);
  const plot=new T.Group();plot.name='design-plot';overlays.add(plot);
  const fill=new T.DirectionalLight(0xfff5e4,1.08);fill.position.set(-16,12,10);
  overlays.add(fill);
  let buildSite,sky,signature='',measurements=[];
  const hasCustomGeometry=()=>!!(state.designModel?.footprint||state.designModel?.zones?.length);
  const applyVisibility=()=>{
    if(api.isPresentationActive())return;
    const path=api.sunPathGroup();
    if(path)path.visible=showSun;
    sunMesh.visible=showSun;
    for(const item of measurements)item.visible=dims;
    for(const item of api.roofDimGroups())item.visible=dims&&dimensionVisible();
    overlays.visible=showSite&&!!sky&&!hasCustomGeometry();
    ground.visible=!overlays.visible;
    if(compass())compass().visible=dims;
  };
  switchLayer('dimensions','Kích thước và la bàn',dims,value=>{dims=value;applyVisibility();});
  const sunButton=switchLayer('light','Quỹ đạo nắng',showSun,value=>{showSun=value;applyVisibility();});
  get('hourRange').addEventListener('input',()=>{if(!showSun)sunButton.click();});
  const landscapeButton=switchLayer('trees','Sân vườn và mặt tiền minh họa',showSite,value=>{showSite=value;applyVisibility();});
  landscapeButton.disabled=true;
  const release=()=>{
    const unique=new Set();
    plot.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      if(o.geometry)unique.add(o.geometry);
      if(o.material)for(const mat of [o.material].flat())unique.add(mat);
    });
    for(const resource of unique)resource.dispose();
    plot.clear();
  };
  function rebuild(){
    measurements=houseGroup.children.filter(o=>o.userData.isDimLine);
    const {houseW:w,houseL:l,wallH:h,roofType,roofAngle,ridgePct,midFlatPct}=state;
    const custom=hasCustomGeometry();
    landscapeButton.disabled=!buildSite||custom;
    landscapeButton.title=custom?'Sân vườn chỉ áp dụng cho nhà chữ nhật tiêu chuẩn':landscapeButton.getAttribute('aria-label');
    const key=JSON.stringify([w,l,h,roofType,roofAngle,ridgePct,midFlatPct,api.roofOverhang(),custom]);
    if(buildSite&&key!==signature){
      release();
      if(!custom){
        const scale=Math.min(1.3,Math.max(.8,Math.max(w,l)/11));
        const site=buildSite(T,plot,api,{hx:w/2,hz:l/2,scale,designer:true});
        site.update({weather:'sun',lit:false,open:false,interior:false,raining:false});
        plot.traverse(o=>{o.castShadow=false;o.raycast=()=>{};});
      }
      signature=key;
    }
    plot.quaternion.copy(houseGroup.quaternion);
    applyVisibility();
    refit();
  }
  function tick(){
    if(api.isPresentationActive())return;
    if(!plot.quaternion.equals(houseGroup.quaternion))refit();
    plot.quaternion.copy(houseGroup.quaternion);
    // The horizon is static in the editor. Only the real solar path rotates.
    if(showSite&&sky)sky.tick(0);
    if(!dims)for(const item of api.roofDimGroups())item.visible=false;
  }
  function renderTechnical(viewCamera){
    const active=overlays.visible,oldGround=ground.visible;
    overlays.visible=false;
    if(viewCamera===camera)ground.visible=true;
    try{api.renderer.render(scene,viewCamera);}
    finally{overlays.visible=active;ground.visible=oldGround;}
  }
  function cameraSelected(view){
    selectedView=view;
    views.forEach(([id],i)=>get(id).setAttribute('aria-pressed',String(view===['iso','front','top'][i])));
  }
  // Project the corners of the actual roof and plinth onto the selected view.
  // Reserve space for the tools above and below the model, including when
  // opening the phone inspector changes the aspect ratio without a resize.
  function frame(view){
    const w=state.houseW/2,l=state.houseL/2,h=state.wallH;
    const top=view==='top',front=view==='front',height=apex()||h;
    const margin=hasCustomGeometry()?0:Math.min(1.3,Math.max(.8,Math.max(w,l)*2/11));
    const dir=new T.Vector3(...(top?[0,1,.00004]:front?[0,.082,1]:[-.76,.99,1.39])).normalize();
    if(front)dir.applyQuaternion(houseGroup.quaternion);
    const right=new T.Vector3().crossVectors(camera.up,dir).normalize();
    const up=new T.Vector3().crossVectors(dir,right);
    const tgt=new T.Vector3(0,top?h:front?height*.43:height*.24,0);
    const tan=Math.tan(camera.fov*Math.PI/360);
    const sx=tan*Math.max(.1,camera.aspect)*(canvas.clientWidth<600?.92:.88);
    const compact=canvas.clientHeight<400;
    const upper=tan*(compact?.51:top?.75:.80);
    const lower=tan*(compact?.88:top?.62:.72);
    let rightEdge=-Infinity,leftEdge=-Infinity,topEdge=-Infinity,bottomEdge=-Infinity;
    function include(x,y,z){
      const p=new T.Vector3(x,y,z).applyQuaternion(houseGroup.quaternion).sub(tgt);
      const v=p.dot(up),u=p.dot(right)/sx,d=p.dot(dir);
      rightEdge=Math.max(rightEdge,d+u);
      leftEdge=Math.max(leftEdge,d-u);
      topEdge=Math.max(topEdge,d+v/upper);
      bottomEdge=Math.max(bottomEdge,d-v/lower);
    }
    const eave=api.roofOverhang();
    for(const x of [-1,1])for(const z of [-1,1]){
      include(x*(w+eave),h,z*(l+eave));
      include(x*(w+2.25*margin),-.36*margin,z*(l+2.25*margin));
      include(x*(w+eave)*.65,height+.25,z*(l+eave));
    }
    const distance=Math.max(4,(rightEdge+leftEdge)/2,(topEdge*upper+bottomEdge*lower)/(upper+lower));
    tgt.addScaledVector(right,(rightEdge-leftEdge)*sx/2);
    tgt.addScaledVector(up,((topEdge-distance)*upper+(distance-bottomEdge)*lower)/2);
    return {pos:tgt.clone().addScaledVector(dir,distance),tgt};
  }
  function refit(){
    if(api.isPresentationActive()||!canvas.clientHeight||!canvas.clientWidth)return;
    const size=[canvas.clientWidth,canvas.clientHeight,state.houseW,state.houseL,state.wallH,state.houseAngle,apex(),api.roofOverhang(),hasCustomGeometry()].join('/');
    if(size===lastFrame)return;
    lastFrame=size;
    if(!selectedView)return;
    cancelTween();
    const pose=frame(selectedView);
    api.controls.maxDistance=Math.max(90,pose.pos.distanceTo(pose.tgt)*1.4);
    camera.position.copy(pose.pos);api.controls.target.copy(pose.tgt);
    api.controls.update();
  }
  cameraSelected('iso');
  api.controls.addEventListener('start',()=>{if(!api.isPresentationActive())cameraSelected(null);});
  new ResizeObserver(()=>{if(!api.isPresentationActive()){resize();refit();}}).observe(canvas);
  resize();rebuild();
  Promise.all([import('./energy-site.js'),import('./energy-atmosphere.js')]).then(([siteModule,skyModule])=>{
    buildSite=siteModule.createPresentationSite;
    sky=skyModule.createAtmosphere(T,overlays,camera);
    sky.update('sun',false,true);sky.tick(0);
    const background=overlays.getObjectByName('energy-sky');
    background.name='design-sky';
    rebuild();
  }).catch(error=>console.warn('Không nạp được cảnh quan minh họa.',error));
  return {tick,rebuild,renderTechnical,cameraSelected,frame};
}
