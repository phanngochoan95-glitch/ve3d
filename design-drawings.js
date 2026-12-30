import {pointInPolygon} from './design-model.js';
// Vector drawings use metres in the design and millimetres on the sheet.
// The caller supplies the same geometry used by the scene; no layout is regenerated here.
const escapeXML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const n = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const f = value => n(value).toFixed(2);
const text = (x,y,value,extra='') => `<text x="${f(x)}" y="${f(y)}" ${extra}>${escapeXML(value)}</text>`;
const line = (x1,y1,x2,y2,extra='') => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" ${extra}/>`;
const path = (points,project,extra='') => `<polygon points="${points.map(p=>project(p).map(f).join(',')).join(' ')}" ${extra}/>`;
const pointsOf = item => item.points || item.footprint || [];

function boundsOf(points,axes=['x','z']) {
  if(!points.length)return {minA:0,maxA:1,minB:0,maxB:1};
  return {minA:Math.min(...points.map(p=>n(p[axes[0]]))),maxA:Math.max(...points.map(p=>n(p[axes[0]]))),
    minB:Math.min(...points.map(p=>n(p[axes[1]]))),maxB:Math.max(...points.map(p=>n(p[axes[1]])))};
}
function drawingTransform(points,{x=35,y=40,width=350,height=175,axes=['x','z'],flipY=false,scale}={}) {
  const b=boundsOf(points,axes),w=Math.max(.1,b.maxA-b.minA),h=Math.max(.1,b.maxB-b.minB);
  const required=Math.max(w*1000/width,h*1000/height);
  const available=[10,20,25,50,75,100,150,200,250,500,1000];
  const denominator=scale && scale>=required ? scale : available.find(s=>s>=required)||Math.ceil(required/100)*100;
  const k=1000/denominator,ox=x+(width-w*k)/2,oy=y+(height-h*k)/2;
  return {scale:denominator,k,b,project:p=>[ox+(n(p[axes[0]])-b.minA)*k,
    oy+(flipY?b.maxB-n(p[axes[1]]):n(p[axes[1]])-b.minB)*k]};
}
function frame(doc,code,title,body,scale='—',page=1,pages=3) {
  const issue=doc.status==='approved'&&doc.approval?.name ? 'ĐÃ DUYỆT THEO HỒ SƠ ĐÍNH KÈM' : 'PHƯƠNG ÁN SƠ BỘ — CHƯA PHÁT HÀNH THI CÔNG';
  const fields=[['Công trình',doc.title||'Thiết kế điện mặt trời'],['Hồ sơ / phiên bản',`${doc.id||'LOCAL'} / ${doc.revision||1}`],
    ['Thiết kế',`${doc.panels?.length||0} tấm · ${f(doc.kwp)} kWp`],['Ngày xuất',doc.date||new Date().toLocaleDateString('vi-VN')]];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297" role="img" aria-label="${escapeXML(title)}">
<title>${escapeXML(code+' — '+title)}</title><desc>${escapeXML(issue)}</desc>
<style>text{font-family:Arial,'DejaVu Sans',sans-serif;font-size:2.8px;fill:#172b43}line,polyline,polygon,rect,path,circle{vector-effect:non-scaling-stroke;stroke-width:.24;stroke:#29415b}text.small{font-size:2.25px}text.dim{font-size:2.5px;paint-order:stroke;stroke:white;stroke-width:1.1px;stroke-linejoin:round}.roof{fill:#edf1f4;stroke:#52667a}.panel{fill:#d5e7f5;stroke:#22577d}.obstacle{fill:#f8e3cb;stroke:#95662d}.exclusion{fill:#fff1f0;stroke:#b94944;stroke-dasharray:1.3 1}.member{stroke:#375d75;stroke-width:.7}.thin{stroke:#9aa8b6}.dimline{stroke:#56758e;stroke-width:.18}</style>
<rect x="8" y="8" width="404" height="281" fill="white"/>
${text(15,17,code+'  '+title,'font-weight="700" font-size="4.2"')}
${text(405,17,`A3 · ${page}/${pages}`,'text-anchor="end"')}
${body}
${line(8,246,412,246)}${line(280,246,280,289)}
${fields.map(([label,value],i)=>text(13,253+i*7,label+': '+value)).join('')}
${text(285,254,`Tỷ lệ: ${scale==='—'?scale:'1:'+scale} · Đơn vị hình học: m; kích thước: mm`,'class="small"')}
${text(285,261,issue,'class="small" font-weight="700"')}
${text(285,268,'In 100% / Actual size; không chọn Fit to page.','class="small"')}
${text(285,275,'Kiểm tra hiện trường, liên kết và tải trọng trước thi công.','class="small"')}
${text(285,282,'Bản vẽ và khối lượng dùng cùng phiên bản thiết kế.','class="small"')}
</svg>`;
}
function dimension(a,b,offset,label,project) {
  const p=project(a),q=project(b),dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy);
  if(len<5)return '';
  const nx=-dy/len*offset,ny=dx/len*offset,aa=[p[0]+nx,p[1]+ny],bb=[q[0]+nx,q[1]+ny];
  return line(...p,...aa,'class="dimline"')+line(...q,...bb,'class="dimline"')+
    line(...aa,...bb,'class="dimline"')+line(aa[0]-1,aa[1]-1,aa[0]+1,aa[1]+1,'class="dimline"')+
    line(bb[0]-1,bb[1]-1,bb[0]+1,bb[1]+1,'class="dimline"')+
    text((aa[0]+bb[0])/2,(aa[1]+bb[1])/2-1.2,label,'class="dim" text-anchor="middle"');
}
function scaleBar(t,x=25,y=232) {
  const metres=t.scale<=50?1:t.scale<=100?2:5,len=metres*t.k;
  return line(x,y,x+len,y,'stroke-width=".8"')+line(x,y-1,x,y+1)+line(x+len,y-1,x+len,y+1)+
    text(x,y+4,'0','class="small"')+text(x+len,y+4,metres+' m','class="small" text-anchor="end"');
}
function planSheet(doc) {
  const roofs=doc.roofs||[],panels=doc.panels||[],obstacles=doc.obstacles||[];
  const all=roofs.flatMap(pointsOf).concat(panels.flatMap(pointsOf));
  const t=drawingTransform(all,{width:330,height:168,x:35,y:41});
  let body=text(16,26,'MẶT BẰNG BỐ TRÍ · Kích thước chiếu bằng','font-weight="700"');
  body+=roofs.map(r=>path(pointsOf(r),t.project,'class="roof"')).join('');
  body+=obstacles.map(o=>path(pointsOf(o),t.project,`class="${['hole','exclusion'].includes(o.type)?'exclusion':'obstacle'}"`)).join('');
  body+=panels.map((p,i)=>{
    const ps=pointsOf(p),mid=ps.reduce((a,b)=>({x:a.x+n(b.x)/ps.length,z:a.z+n(b.z)/ps.length}),{x:0,z:0});
    const center=t.project(mid);
    return path(ps,t.project,'class="panel"')+text(center[0],center[1]+.8,p.label||i+1,'class="small" text-anchor="middle"');
  }).join('');
  const b=t.b,tl={x:b.minA,z:b.minB},tr={x:b.maxA,z:b.minB},br={x:b.maxA,z:b.maxB};
  body+=dimension(tl,tr,-9,Math.round((b.maxA-b.minA)*1000),t.project)+dimension(tr,br,-10,Math.round((b.maxB-b.minB)*1000),t.project);
  for(const roof of roofs){
    const ps=pointsOf(roof); if(ps.length>12)continue;
    for(let i=0;i<ps.length;i++){
      const a=ps[i],b=ps[(i+1)%ps.length],p=t.project(a),q=t.project(b);
      if(Math.hypot(q[0]-p[0],q[1]-p[1])>25)body+=dimension(a,b,3.5,Math.round(Math.hypot(b.x-a.x,b.z-a.z)*1000),t.project);
    }
  }
  // Coordinates are the building frame; the north arrow accounts for building rotation.
  const angle=-(n(doc.houseAngle))*Math.PI/180,ax=385,ay=43,dx=Math.sin(angle)*11,dy=-Math.cos(angle)*11;
  body+=line(ax,ay,ax+dx,ay+dy,'stroke-width=".6"')+text(ax+dx,ay+dy-2,'BẮC','text-anchor="middle" class="small"');
  body+=scaleBar(t)+text(200,233,`Diện tích chiếu bằng: ${f(doc.roofAreaM2)} m² · ${panels.length} tấm · ${f(doc.kwp)} kWp`,'text-anchor="middle"');
  return frame(doc,'SOL-01','MẶT BẰNG BỐ TRÍ PIN',body,t.scale);
}

// Intersect a polygon with a vertical x=constant section plane.
export function sectionSegments(points,x) {
  const hits=[];
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],da=n(a.x)-x,db=n(b.x)-x;
    if(Math.abs(da)<1e-7)hits.push({x,y:n(a.y),z:n(a.z)});
    if(da*db<0){const k=da/(da-db);hits.push({x,y:n(a.y)+(n(b.y)-n(a.y))*k,z:n(a.z)+(n(b.z)-n(a.z))*k});}
  }
  const unique=hits.filter((p,i)=>!hits.slice(0,i).some(q=>Math.hypot(p.y-q.y,p.z-q.z)<1e-7)).sort((a,b)=>a.z-b.z);
  const segments=[];
  for(let i=0;i+1<unique.length;i++){
    const a=unique[i],b=unique[i+1];
    if(!pointInPolygon({x,z:(a.z+b.z)/2},points))continue;
    const previous=segments.at(-1);
    if(previous&&Math.hypot(previous[1].y-a.y,previous[1].z-a.z)<1e-7
      &&Math.abs((a.y-previous[0].y)*(b.z-a.z)-(b.y-a.y)*(a.z-previous[0].z))<1e-7)previous[1]=b;
    else segments.push([a,b]);
  }
  return segments;
}
function elevationSheet(doc) {
  const roofs=doc.roofs||[],panels=doc.panels||[],all=roofs.concat(panels).flatMap(pointsOf);
  const ground=all.map(p=>({...p,y:0})),t=drawingTransform(all.concat(ground),{axes:['x','y'],flipY:true,x:35,y:38,width:330,height:70});
  let body=text(16,27,'MẶT ĐỨNG · CHIẾU X–Y TRONG HỆ CÔNG TRÌNH','font-weight="700"');
  body+=roofs.map(r=>path(pointsOf(r),t.project,'class="roof"')).join('');
  body+=panels.map(p=>path(pointsOf(p),t.project,'class="panel"')).join('');
  body+=(doc.members||[]).map(m=>line(...t.project(m.a),...t.project(m.b),'class="member"')).join('');
  const top=Math.max(0,...all.map(p=>n(p.y))),x=Math.min(0,...all.map(p=>n(p.x)));
  body+=dimension({x,y:0},{x,y:top},8,Math.round(top*1000),t.project);
  body+=line(16,125,404,125,'class="thin"');
  const b=boundsOf(all),cut=(b.minA+b.maxA)/2;
  const segments=roofs.concat(panels).flatMap(o=>sectionSegments(pointsOf(o),cut));
  const ps=segments.flat().concat(segments.flat().map(p=>({...p,y:0})));
  const sec=drawingTransform(ps,{axes:['z','y'],flipY:true,x:35,y:148,width:330,height:65,scale:t.scale});
  body+=text(16,136,`MẶT CẮT A–A · X = ${f(cut)} m · HÌNH HỌC GIAO MẶT PHẲNG`,'font-weight="700"');
  body+=segments.map(([a,b])=>line(...sec.project(a),...sec.project(b),'stroke-width=".55"')).join('');
  body+=text(16,224,`Mặt đứng 1:${t.scale}; mặt cắt 1:${sec.scale}. Cao độ tính từ cốt mô hình 0,000.`,'class="small"');
  body+=scaleBar(sec);
  return frame(doc,'SOL-02','MẶT ĐỨNG VÀ MẶT CẮT',body,sec.scale,2);
}
function memberSheet(doc) {
  const members=doc.members||[],roofs=doc.roofs||[],points=members.flatMap(m=>[m.a,m.b]).concat(roofs.flatMap(pointsOf));
  const t=drawingTransform(points,{x:30,y:40,width:195,height:170});
  let body=text(16,27,'BỐ TRÍ KHUNG · SƠ ĐỒ HÌNH HỌC VÀ KHỐI LƯỢNG','font-weight="700"');
  body+=roofs.map(r=>path(pointsOf(r),t.project,'fill="#fafbfc" stroke="#aab7c2"')).join('');
  body+=members.map((m,i)=>{
    const a=t.project(m.a),b=t.project(m.b);
    return line(...a,...b,'class="member"')+(i<35?text((a[0]+b[0])/2,(a[1]+b[1])/2-1,m.id||i+1,'class="small" text-anchor="middle"'):'');
  }).join('');
  body+=text(238,37,'Mã / Tiết diện (mm) / Dài (m) / KL (kg)','class="small" font-weight="700"');
  const rows=doc.memberRows||[];
  body+=rows.slice(0,25).map((r,i)=>{
    const section=r.section?`${r.section.width_mm}×${r.section.height_mm}×${r.section.thickness_mm}`:r.sectionLabel||'—';
    return text(238,45+i*6.4,`${String(r.id||i+1).slice(0,20)} · ${section} · ${f(r.lengthM)} · ${r.massKg==null?'—':f(r.massKg)}`,'class="small"');
  }).join('');
  if(rows.length>25)body+=text(238,211,`Còn ${rows.length-25} dòng: xem bảng khối lượng JSON/CSV.`,'class="small"');
  const length=rows.reduce((s,r)=>s+n(r.lengthM),0),mass=rows.reduce((s,r)=>s+n(r.massKg),0);
  body+=text(238,222,`Tổng ${rows.length} cấu kiện: ${f(length)} m; ${f(mass)} kg.`,'class="small" font-weight="700"');
  body+=text(238,229,'Khối lượng lý thuyết, chưa cộng hao hụt/liên kết.','class="small"');
  body+=scaleBar(t)+text(16,240,'CHƯA THẨM ĐỊNH CHỊU LỰC. Kiểm tiêu chuẩn tải, liên kết và mái hiện hữu trước khi duyệt.','class="small"');
  return frame(doc,'SOL-03','BỐ TRÍ KHUNG VÀ BẢNG KHỐI LƯỢNG',body,t.scale,3);
}
export function buildDrawingSheets(doc) {
  if(!doc||!Array.isArray(doc.roofs)||!doc.roofs.length)throw Error('Chưa có hình học mái để xuất bản vẽ.');
  const validPoint=p=>p&&['x','y','z'].every(k=>typeof p[k]==='number'&&Number.isFinite(p[k]));
  for(const item of [...doc.roofs,...(doc.panels||[])]){
    if(!Array.isArray(pointsOf(item))||pointsOf(item).length<3||!pointsOf(item).every(validPoint))throw Error('Hình học mái/tấm thiếu đỉnh hoặc không hữu hạn; chưa xuất.');
  }
  for(const m of doc.members||[])if(!validPoint(m.a)||!validPoint(m.b))throw Error('Cấu kiện chưa có hai đầu mút hợp lệ.');
  return [planSheet(doc),elevationSheet(doc),memberSheet(doc)];
}
export function drawingPrintHTML(sheets) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Bộ bản vẽ A3</title><style>@page{size:A3 landscape;margin:0}*{box-sizing:border-box}html,body{padding:0;margin:0;background:white}.drawing-sheet{width:420mm;height:297mm;break-after:page;page-break-after:always;overflow:hidden}.drawing-sheet:last-child{break-after:auto;page-break-after:auto}.drawing-sheet svg{display:block;width:420mm;height:297mm}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${sheets.map(s=>`<section class="drawing-sheet">${s}</section>`).join('')}</body></html>`;
}
export function downloadSVG(sheets,index=0) {
  const blob=new Blob([sheets[index]],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=`SOL-${String(index+1).padStart(2,'0')}.svg`;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
export async function printDrawingSet(sheets) {
  const iframe=document.createElement('iframe');iframe.title='Bộ bản vẽ A3';iframe.style.cssText='position:fixed;left:-10000px;top:0;width:420mm;height:297mm;border:0';
  const ready=new Promise(resolve=>{iframe.onload=resolve;});iframe.srcdoc=drawingPrintHTML(sheets);document.body.append(iframe);
  await ready;await iframe.contentDocument.fonts.ready;
  iframe.contentWindow.addEventListener('afterprint',()=>iframe.remove(),{once:true});
  iframe.contentWindow.focus();iframe.contentWindow.print();return iframe;
}
