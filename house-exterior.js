// A detachable exterior in house coordinates, shared by the design view and
// the presentation. Every dimension here is illustrative. The survey owns the
// envelope, roof and PV geometry, including asymmetric and truncated gables.
export function createHouseExterior(T,parent,state){
  const {houseW:W,houseL:L,wallH:H,roofType:type}=state;
  const root=new T.Group();root.name='house-exterior';parent.add(root);
  const s=Math.min(1.12,H/3,W/5.4,L/4.4);
  const dark=0x243f44,ink=0x385455,cedar=0x995b39,oak=0xc28c5b,ash=0xe7be8a;
  const cream=0xfff0d4,stone=0xcbbda4,clay=0xc97350;
  const surface=new T.MeshStandardMaterial({roughness:.82,metalness:.015});
  const glazing=new T.MeshStandardMaterial({roughness:.22,metalness:.14,emissive:0xffb756});
  const lights=new T.MeshStandardMaterial({color:0xffebbf,emissive:0xffb351,roughness:.45});
  const shade=new T.MeshBasicMaterial({color:0x3d2b22,transparent:true,opacity:.14,depthWrite:false});
  const box=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,24);
  const pot=new T.CylinderGeometry(.5,.36,1,14),leaf=new T.SphereGeometry(.5,9,7);
  const batches=new Map(),part=new T.Object3D();
  // Work on one elevation at a time, then batch across all four walls.
  let face=0,radius=L/2;
  function place(color,u,y,out,w,h,d,mat=surface,geometry=box,tilt=0,pitch=0){
    if(Math.min(w,h,d)<=0)return;
    const key=geometry.id+'/'+mat.id;
    if(!batches.has(key))batches.set(key,{geometry,mat,items:[]});
    const c=Math.cos(face),q=Math.sin(face);
    part.position.set(c*u+q*(radius+out),y,c*(radius+out)-q*u);
    part.rotation.set(pitch,face,tilt,'YXZ');part.scale.set(w,h,d);
    part.updateMatrix();
    batches.get(key).items.push({matrix:part.matrix.clone(),color});
  }
  function plant(x,z,k,planterColor=clay){
    place(planterColor,x,.225*k,z,.45*k,.45*k,.45*k,surface,pot);
    place(planterColor,x,.432*k,z,.493*k,.083*k,.493*k,surface,round);
    place(0x574034,x,.476*k,z,.412*k,.016*k,.412*k,surface,round);
    for(let j=-3;j<=3;j++){
      const a=j*.285,len=(.65-.103*Math.abs(j))*k;
      place([0x3a7864,0x87a84e,0x578c55][(j+3)%3],x+Math.sin(a)*len*.43,.46*k+len*.4,
        z+.07*k*Math.cos(j*3),.16*k,len,.135*k,surface,leaf,-a,.32*Math.sin(j*2));
    }
  }
  function windowBay(x,width,flowers,slatted){
    const h=Math.min(H*.49,1.54),y=H*.505,bot=y-h/2,top=y+h/2;
    place(0xffffff,x,y-.055,.012,width+.26,h+.31,.012,shade);
    place(cream,x,y,.041,width+.165,h+.158,.086);
    place(dark,x,y,.092,width+.04,h+.046,.087);
    place(0xffffff,x,y,.14,width-.097,h-.087,.018,glazing);
    // Transom, side drapes, recessed mullions and slim reflected highlights.
    place(ink,x,y+h*.242,.166,width-.02,.045,.048);
    const bars=width>1.88?3:2;
    for(let j=1;j<bars;j++)place(dark,x+width*(j/bars-.5),y,.169,.051,h,.046);
    for(const dir of [-1,1]){
      for(let j=0;j<3;j++)place([0xc79b70,0xf2c994,0xb88760][j],
        x+dir*(width*(.415-.034*j)),y-h*.117,.154,width*.034,h*.663,.008);
      place(oak,x+dir*(width/2+.052),y,.118,.062,h+.145,.12);
    }
    place(0xadc6c1,x-width*.138,y-h*.075,.157,.037,h*.41,.009,surface,box,-.41);
    place(0x99b8b6,x-width*.1,y-h*.115,.157,.019,h*.30,.009,surface,box,-.41);
    place(cedar,x,top+.087,.148,width+.3,.076,.314);
    place(oak,x,top+.13,.17,width+.32,.035,.326);
    place(cream,x,bot-.059,.158,width+.29,.11,.33);
    if(slatted){
      for(let i=0;i<3;i++)place(i===1?oak:cedar,x,top-.11-i*.074,.19,width,.042,.065);
    }
    if(!flowers)return;
    const bed=width*.83;
    place(cedar,x,bot-.142,.272,bed,.25,.259);
    place(oak,x,bot-.052,.283,bed+.055,.055,.282);
    const count=Math.max(4,Math.floor(bed/.135));
    for(let j=0;j<count;j++){
      const xx=x+bed*((j+.5)/count-.5),yy=bot+.024+.045*Math.sin(j*2.61);
      place([0x53804b,0x648d4a,0x396b50][j%3],xx,yy,.283,.205,.195,.211,surface,leaf,j*.45);
      if(j%3!==1)place(j%2?0xffbe54:0xf08358,xx,yy+.069,.357,.094,.092,.107,surface,leaf);
    }
  }
  function entrance(){
    const w=1.36*s,h=2.18*s;
    // Slim shadow gap and two stone steps under the hardwood threshold.
    place(stone,0,.041,.45,2.32*s,.114,.99);
    place(cream,0,.12,.323,2.12*s,.113,.713);
    place(0x7f573f,0,.187,.207,w*.76,.028,.29);
    place(dark,0,h/2+.156,.082,w+.105,h+.115,.161);
    place(cedar,0,h/2+.145,.18,w-.052,h-.053,.055);
    for(let i=-4;i<=4;i++)place(i%3===0?0xac683d:oak,i*w*.105,h/2+.145,.212,w*.099,h-.117,.018);
    place(dark,0,h*.802+.14,.226,w*.867,h*.238,.023);
    for(let i=-1;i<=1;i++)place(0xffffff,i*w*.272,h*.802+.14,.242,w*.24,h*.193,.013,glazing);
    place(0x543d33,w*.32,h*.438+.15,.243,.098,.45,.036);
    place(0xf4bd64,w*.32,h*.438+.15,.284,.043,.329,.048);
    const eave=h+.39*s;
    place(dark,0,eave,.49,2.39*s,.137,.975);
    place(cedar,0,eave-.086,.493,2.30*s,.071,.946);
    for(let i=-5;i<=5;i++)place(oak,i*.19*s,eave-.124,.531,.071,.048,.88);
    place(0xffffff,0,eave-.15,.629,.588*s,.04,.098,lights);
    for(const dir of [-1,1]){
      const x=dir*.928*s;
      place(cedar,x,eave/2+.04,.123,.138*s,eave-.08,.226);
      place(oak,x,eave/2+.04,.239,.087*s,eave-.09,.034);
      place(dark,x,.34*s,.137,.182*s,.413*s,.284);
      place(cedar,x,eave-.34,.507,.123*s,.794,.124,surface,box,0,-.98);
      place(dark,x,1.745*s,.284,.191*s,.478*s,.139);
      place(0xffffff,x,1.754*s,.354,.143*s,.313*s,.081,lights);
      place(dark,x,1.951*s,.321,.239*s,.075*s,.223);
    }
    plant(1.36*s,.53,.92*s);
    plant(1.68*s,.34,.65*s,0xe6d8b7);
    if(W>=6)plant(-1.37*s,.44,.68*s);
  }
  const over=state.roofOverhang_m??(type==='bang'?.15:.4);
  const run=W*.5,flat=type==='bang',hip=type==='nhat',cut=type==='hai_doc_bang';
  const band=cut?Math.max(.4,W*(state.midFlatPct??40)/100):0;
  const rise=flat?0:(run-band*.5)*Math.tan((state.roofAngle??26)*Math.PI/180);
  const ridge=hip?0:Math.max(-run+band*.5,Math.min(run-band*.5,W*((state.ridgePct??50)/100-.5)));
  const eave=dir=>{
    const span=run-dir*ridge-band*.5;
    return flat?H+.2:span<=1e-7?H+rise:H-over*rise/span;
  };
  function gable(){
    const edge=over+.018;
    for(const dir of [-1,1]){
      const a=ridge+dir*band*.5,b=dir*(run+over),bottom=eave(dir);
      const slant=Math.atan2(dir*(bottom-H-rise),Math.abs(b-a));
      const width=Math.hypot(a-b,bottom-H-rise);
      if(bottom<=0||Math.abs(bottom-H-rise)<.001)continue;
      for(const [color,dy,h,d] of [[dark,-.072,.162,.125],[oak,-.031,.051,.144]]){
        place(color,(a+b)/2,(bottom+H+rise)/2+dy,edge,width+.07,h,d,surface,box,slant);
      }
    }
    if(band>0)place(dark,ridge,H+rise-.065,edge,band+.067,.147,.127);
    if(rise<.89)return;
    // Cedar slats and brass-rimmed circular attic vent, kept inside the gable.
    const x=ridge*.70,y=H+rise*.433,r=Math.min(.41,rise*.207,W*.062);
    for(let i=-5;i<=5;i++){
      const h=rise*(.735-.069*Math.abs(i))-.10;
      place(i%2?0xae7146:oak,ridge*.85+i*W*.022,H+h*.5,.046,.079,h,.066);
    }
    for(const [color,z,f] of [[cedar,.12,2.21],[cream,.156,1.936],[dark,.182,1.67]]){
      place(color,x,y,z,r*f,.069,r*f,surface,round,0,Math.PI/2);
    }
    for(let i=-2;i<=2;i++)place(0x7d9991,x,y+i*r*.249,.222,1.57*r*Math.sqrt(1-(i*.336)**2),r*.079,.04);
  }
  for(let n=0;n<4;n++){
    face=n*Math.PI/2;
    const end=n%2===0,span=end?W:L;
    radius=(end?L:W)*.5;
    const top=Math.min(H,end&&!hip?H:eave(n===3?-1:1));
    const lintel=flat?H+.10:top-.163;
    place(dark,0,.118,.024,span+.064,.245,.066);
    place(stone,0,.258,.041,span+.107,.063,.092);
    place(cedar,0,lintel,.039,span+.093,flat?.213:.164,.087);
    place(oak,0,lintel-.088,.079,span+.098,.052,.034);
    for(const dir of [-1,1]){
      place(oak,dir*(span*.5-.116),top*.455,.052,.16,top*.91,.113);
      place(cedar,dir*(span*.5-.02),top*.455,.052,.052,top*.91,.112);
    }
    if(!flat&&end&&!hip)gable();
    if(!end||hip||flat){
      const y=flat?H+.402:eave(n===3?-1:1)-.069;
      if(y>0){
        place(dark,0,y,over,span+over*2+.074,.147,.098);
        place(ink,0,y+.044,over+.054,span+over*2+.08,.054,.032);
        place(oak,0,y-.089,over-.008,span+over*2+.066,.041,.079);
      }
    }
    if(n===0){
      entrance();
      if(span>=5.7){
        for(const dir of [-1,1])windowBay(dir*span*.349,Math.min(2.01,span*.199),true,false);
      }else{
        windowBay(span*.347,span*.174,false,false);
      }
    }else{
      const count=Math.max(1,Math.min(8,Math.floor(span/2.55)));
      const width=Math.min(2.19,span/count*.64);
      for(let j=0;j<count;j++){
        const x=span*((j+.5)/count-.5);
        windowBay(x,width,(j+n)%2===1,j%2===0);
        if(j>0){
          const middle=x-span/(count*2);
          place(cedar,middle,top*.51,.029,.094,top-.39,.066);
          if(j%2===1){
            place(ink,middle,H*.577,.113,.207,.338,.196);
            place(0xffffff,middle,H*.577,.216,.158,.215,.04,lights);
          }
        }
      }
      if(!end){
        const x=span/2-.15;
        place(ink,x,top/2,.149,.086,top-.04,.086,surface,round);
        for(const y of [.38,top*.55,top-.25])place(dark,x,y,.148,.119,.051,.114,surface,round);
      }
    }
  }
  for(const {geometry,mat,items} of batches.values()){
    const mesh=new T.InstancedMesh(geometry,mat,items.length);
    mesh.name=mat===glazing?'house-window-glass':mat===lights?'house-wall-lamps':'house-facade-detail';
    items.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color));});
    mesh.castShadow=mat===surface;mesh.receiveShadow=mat===surface;
    root.add(mesh);
  }
  const porch=new T.PointLight(0xffb761,0,4.5*s,1.7);
  porch.name='energy-porch';porch.position.set(0,2.22*s,L/2+.73);root.add(porch);
  function update({weather,lit,open,interior,raining}){
    root.visible=!open&&!interior;
    const night=weather==='night';
    const power=lit&&root.visible?(night?1:raining?.51:weather==='cloud'?.22:.05):0;
    glazing.color.setHex(night?(lit?0xaf693a:0x293c57):raining?0x577b8e:0x6198a5);
    glazing.emissiveIntensity=power*1.33;
    lights.emissiveIntensity=power*3.2;
    porch.intensity=power*6.98*s*s;
  }
  update({weather:'sun'});
  return {root,update};
}
