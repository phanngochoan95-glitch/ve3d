// Shared, serialisable data for equipment, energy estimates and customer reports.
// Saved inside designModel.meta.delivery, so variants/JSON/Undo use one snapshot.
const kinds = new Set(['inverter', 'battery', 'base', 'all-in-one', 'cabinet', 'meter', 'other']);
const clone = value => JSON.parse(JSON.stringify(value));
function obj(value, name) { if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error(name + ': dữ liệu không hợp lệ.'); return value; }
function num(value, name, min, max, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw Error(`${name}: nhập số từ ${min} đến ${max}.`);
  return value;
}
function text(value, name, max = 240) { if (value == null) return ''; if (typeof value !== 'string' || value.length > max) throw Error(name + ': nội dung quá dài hoặc không hợp lệ.'); return value.trim(); }
function flag(value, name) { if (value == null) return false; if (typeof value !== 'boolean') throw Error(name + ': cần true/false.'); return value; }
function date(value, name) { const s = text(value, name, 10); if (s && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !Number.isFinite(Date.parse(s)) || new Date(s).toISOString().slice(0,10)!==s)) throw Error(name + ': ngày không hợp lệ.'); return s; }
export function normalizeDelivery(raw = {}) {
  obj(raw, 'Hồ sơ');
  if (raw.version !== undefined && raw.version !== 1) throw Error('Phiên bản hồ sơ chưa được hỗ trợ.');
  const w = obj(raw.wall ?? {}, 'Tường'), e = obj(raw.energy ?? {}, 'Năng lượng'), f = obj(raw.finance ?? {}, 'Kinh tế'), customer=obj(raw.customer??{},'Khách hàng');
  const items = raw.equipment ?? [];
  if (!Array.isArray(items) || items.length > 100) throw Error('Tối đa 100 thiết bị.');
  const ids = new Set();
  const equipment = items.map(item => {
    obj(item, 'Thiết bị'); const id = text(item.id, 'ID', 100);
    if (!id || ids.has(id)) throw Error('ID thiết bị rỗng hoặc trùng.'); ids.add(id);
    if (!kinds.has(item.kind)) throw Error('Loại thiết bị không hợp lệ.');
    const clearance = obj(item.clearance || {}, 'Khoảng hở');
    const result = { id, kind:item.kind, brand:text(item.brand,'Hãng',100), model:text(item.model,'Model',160), source:text(item.source,'Nguồn',1000), checkedAt:date(item.checkedAt,'Ngày đối chiếu'), verified:flag(item.verified,'Đối chiếu'),
      surveyItemId:text(item.surveyItemId,'ID khảo sát',100), assetId:text(item.assetId,'Mẫu 3D',80), x:num(item.x,'Cách trái',0,100), y:num(item.y,'Cách sàn',0,100),
      width:num(item.width,'Rộng',.01,20), height:num(item.height,'Cao',.01,20), depth:num(item.depth,'Sâu',.01,20),
      powerKw:num(item.powerKw,'Công suất AC',.01,10000), capacityKwh:num(item.capacityKwh,'Dung lượng',.01,100000),
      clearance:Object.fromEntries(['left','right','top','bottom'].map(k=>[k,num(clearance[k],'Khoảng hở',0,10)])) };
    if (!result.model || ['x','y','width','height','depth'].some(k=>result[k]===null)) throw Error('Nhập model, vị trí và đủ ba kích thước thiết bị.');
    if(result.kind==='base'&&(result.powerKw!==null||result.capacityKwh!==null))throw Error('Chân đế không có công suất hoặc dung lượng lưu trữ.');
    if (result.verified && (!result.source || !result.checkedAt)) throw Error('Thiết bị đã đối chiếu cần nguồn và ngày đối chiếu.');
    return result;
  });
  let irradiation = e.monthlyIrradiation ?? null;
  if (irradiation !== null) {
    if (!Array.isArray(irradiation) || irradiation.length !== 12) throw Error('Bức xạ cần đủ 12 tháng.');
    irradiation = irradiation.map(v => { const n=num(v,'Bức xạ tháng',.01,15); if(n===null)throw Error('Nhập đủ bức xạ 12 tháng.');return n; });
  }
  const result = { version:1,
    wall:{width:num(w.width,'Dài tường',.5,100,3),height:num(w.height,'Cao tường',.5,30,2.8),measured:flag(w.measured,'Đã đo tường')}, equipment,
    energy:{monthlyIrradiation:irradiation,pr:num(e.pr,'PR',.1,1,.8),specificYield:num(e.specificYield,'Suất phát điện',1,4000),source:text(e.source,'Nguồn năng lượng',1000),asOf:date(e.asOf,'Ngày dữ liệu'),
      monthlyLoadKwh:num(e.monthlyLoadKwh,'Điện tiêu thụ',0,10000000),dayLoadPct:num(e.dayLoadPct,'Tỷ lệ ban ngày',0,100,50),usableBatteryPct:num(e.usableBatteryPct,'Dung lượng dùng được',1,100,90),roundTripPct:num(e.roundTripPct,'Hiệu suất lưu trữ',1,100,90)},
    finance:{investmentVnd:num(f.investmentVnd,'Vốn',0,1e14),tariffVndKwh:num(f.tariffVndKwh,'Giá điện',0,100000),maintenanceVndYear:num(f.maintenanceVndYear,'Bảo trì',0,1e12,0),degradationPct:num(f.degradationPct,'Suy giảm',0,10,0)},
    customer:{name:text(customer.name,'Khách hàng',160),address:text(customer.address,'Địa chỉ',400),designer:text(customer.designer,'Người lập',160)} };
  return result;
}
export function equipmentIssues(raw) {
  const d=normalizeDelivery(raw), issues=[], wall=d.wall;
  const issue=(code,message,ids=[],severity='error')=>issues.push({code,message,ids,severity});
  if(!wall.measured)issue('WALL_UNMEASURED','Kích thước tường là bản nháp, chưa xác nhận đo hiện trường.',[],'warning');
  const rect=i=>({left:i.x,right:i.x+i.width,bottom:i.y,top:i.y+i.height});
  const intersects=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1e-7&&Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)>1e-7;
  for(const item of d.equipment){
    const r=rect(item),c=item.clearance;
    if(r.right>wall.width+1e-7||r.top>wall.height+1e-7)issue('OUTSIDE_WALL',item.model+': vượt mảng tường.',[item.id]);
    if(!item.verified||Object.values(c).some(v=>v===null))issue('SPEC_UNVERIFIED',item.model+': chưa đối chiếu đầy đủ thông số/khoảng hở.',[item.id],'warning');
    if(r.left<(c.left??0)-1e-7||r.bottom<(c.bottom??0)-1e-7||wall.width-r.right<(c.right??0)-1e-7||wall.height-r.top<(c.top??0)-1e-7)issue('WALL_CLEARANCE',item.model+': thiếu khoảng hở với mép tường/sàn.',[item.id]);
  }
  for(let i=0;i<d.equipment.length;i++)for(let j=i+1;j<d.equipment.length;j++){
    const a=d.equipment[i],b=d.equipment[j],ra=rect(a),rb=rect(b);
    if(intersects(ra,rb)){issue('OVERLAP',a.model+' chồng '+b.model+'.',[a.id,b.id]);continue;}
    const expand=item=>{const r=rect(item),c=item.clearance;return{left:r.left-(c.left??0),right:r.right+(c.right??0),bottom:r.bottom-(c.bottom??0),top:r.top+(c.top??0)};};
    if(intersects(expand(a),rb)||intersects(expand(b),ra))issue('DEVICE_CLEARANCE',a.model+' và '+b.model+': thiếu khoảng hở đã nhập.',[a.id,b.id]);
    if(a.model===b.model&&a.brand===b.brand&&['width','height','depth','powerKw','capacityKwh'].some(k=>a[k]!==b[k]))issue('MODEL_SPEC_CONFLICT',a.model+': cùng model có hai bộ thông số.',[a.id,b.id]);
  }
  return issues;
}
export function estimateDelivery(raw, facts = {}) {
  const d=normalizeDelivery(raw),e=d.energy,f=d.finance,kwp=num(facts.kwp,'kWp',0,1000000,0);
  const days=[31,28,31,30,31,30,31,31,30,31,30,31],shade=num(facts.shadingAnnualLoss_pct,'Bóng năm',0,100,0)/100;
  const sourceReady=!!(e.source&&e.asOf), mode=e.monthlyIrradiation?'irradiation':e.specificYield!==null?'specific-yield':'editor-screening';
  if(mode!=='editor-screening'&&!sourceReady)throw Error('Nhập nguồn và ngày của dữ liệu năng lượng trước khi áp dụng.');
  const solar=num(facts.solarFactor,'Hệ số hướng',0,2,1),bifacial=num(facts.bifacialPct,'Mặt sau',0,100,0)/100;
  const screening=num(facts.grossMonthlyKwh,'Điện sơ bộ tháng',0,1e10,0);
  const gross=days.map((n,i)=>mode==='irradiation'?kwp*e.monthlyIrradiation[i]*e.pr*solar*(1+bifacial)*n:mode==='specific-yield'?kwp*e.specificYield*n/365:screening*12*n/365);
  const batteries=d.equipment.filter(i=>i.kind==='battery'||i.kind==='all-in-one'),batteryUnknown=batteries.some(i=>i.capacityKwh===null),capacity=batteries.reduce((n,i)=>n+(i.capacityKwh??0),0)*e.usableBatteryPct/100,eta=e.roundTripPct/100;
  const months=gross.map((g,i)=>{
    const generatedKwh=g*(1-shade),load=e.monthlyLoadKwh;
    if(load===null||batteryUnknown)return{month:i+1,grossKwh:g,generatedKwh,loadKwh:load,directKwh:null,batteryKwh:null,batteryLossKwh:null,selfUsedKwh:null,gridKwh:null,surplusKwh:null,savingsVnd:null};
    const direct=Math.min(generatedKwh,load*e.dayLoadPct/100),charged=Math.min(Math.max(0,generatedKwh-direct),capacity*days[i],Math.max(0,load*(1-e.dayLoadPct/100))/eta),delivered=charged*eta,selfUsed=direct+delivered;
    return{month:i+1,grossKwh:g,generatedKwh,loadKwh:load,directKwh:direct,batteryKwh:delivered,batteryLossKwh:charged-delivered,selfUsedKwh:selfUsed,gridKwh:Math.max(0,load-selfUsed),surplusKwh:Math.max(0,generatedKwh-direct-charged),savingsVnd:f.tariffVndKwh===null?null:selfUsed*f.tariffVndKwh};
  });
  const total=key=>months.some(m=>m[key]===null)?null:months.reduce((n,m)=>n+m[key],0);
  const annualSavingsVnd=total('savingsVnd'),netAnnualVnd=annualSavingsVnd===null?null:annualSavingsVnd-f.maintenanceVndYear;
  return{mode,source:mode==='editor-screening'?'Ước tính sơ bộ của bộ vẽ; chưa có dữ liệu bức xạ tại công trình':e.source,asOf:e.asOf,
    assumptions:['Mô hình cân bằng điện theo tháng; tỷ lệ tải ngày/đêm cố định, tối đa một chu kỳ lưu trữ/ngày.','Không mô phỏng clipping, thời tiết từng giờ hay lịch vận hành thực.','Giá điện cố định theo giá người dùng nhập; điện dư không có doanh thu.','Chưa gồm lãi vay, thay inverter/pin, thuế hoặc tăng giá điện.'],
    months,grossAnnualKwh:total('grossKwh'),generatedAnnualKwh:total('generatedKwh'),selfUsedAnnualKwh:total('selfUsedKwh'),gridAnnualKwh:total('gridKwh'),surplusAnnualKwh:total('surplusKwh'),batteryLossAnnualKwh:total('batteryLossKwh'),annualSavingsVnd,netAnnualVnd,
    simplePaybackYears:netAnnualVnd>0&&f.investmentVnd!==null?f.investmentVnd/netAnnualVnd:null,
    selfUsePct:total('selfUsedKwh')!==null&&total('generatedKwh')>0?total('selfUsedKwh')/total('generatedKwh')*100:null,
    warnings:[...(batteryUnknown?['Chưa có dung lượng cho một số pin lưu trữ.']:[]),...(e.monthlyLoadKwh===null?['Chưa nhập điện tiêu thụ; chưa tính tự dùng/tiết kiệm.']:[]),...(f.tariffVndKwh===null?['Chưa nhập giá điện; chưa tính tiết kiệm.']:[]),...(facts.shadingAnnualLoss_pct==null?['Chưa có kết quả che bóng năm; bảng này tạm chưa trừ che bóng.']:[])],
    cashflow:Array.from({length:25},(_,i)=>({year:i+1,netVnd:annualSavingsVnd===null?null:annualSavingsVnd*Math.pow(1-f.degradationPct/100,i)-f.maintenanceVndYear}))};
}
export function validateTransferPanel(spec,payload){
  obj(spec,'Tấm pin');
  for(const [k,lo,hi]of[['watt_wp',100,1000],['length_mm',100,4000],['width_mm',100,4000],['voc_v',1,120],['vmp_v',1,120]])if(num(spec[k],k,lo,hi)===null)throw Error('Thiếu thông số tấm: '+k);
  if(!text(spec.brand,'Hãng',100)||!text(spec.model,'Model',160)||typeof spec.bifacial!=='boolean'||spec.confirmed!==true||spec.vmp_v>spec.voc_v)throw Error('Xác nhận model và thông số tấm trước khi chuyển báo giá.');
  if(!Number.isSafeInteger(payload.panels)||payload.panels<1||typeof payload.kwp!=='number'||!Number.isFinite(payload.kwp)||Math.abs(payload.kwp-payload.panels*spec.watt_wp/1000)>.005001)throw Error('Số tấm và kWp chưa khớp thông số tấm.');
  return clone(spec);
}
export function equipmentBOM(raw){
  const map=new Map();for(const i of normalizeDelivery(raw).equipment){const key=JSON.stringify([i.kind,i.brand,i.model,i.width,i.height,i.depth,i.powerKw,i.capacityKwh]);if(!map.has(key))map.set(key,{...i,quantity:0,ids:[],references:[]});const row=map.get(key);row.quantity++;row.ids.push(i.id);row.verified=row.verified&&i.verified;row.references.push({id:i.id,source:i.source,checkedAt:i.checkedAt,verified:i.verified});row.source=[...new Set(row.references.map(r=>r.source).filter(Boolean))].join('; ');}return[...map.values()];
}
export const escapeHTML = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(v,n=1)=>v==null?'Chưa có':Number(v).toLocaleString('vi-VN',{maximumFractionDigits:n});
export function equipmentElevation(raw){
  const d=normalizeDelivery(raw),scale=Math.min(760/d.wall.width,380/d.wall.height),ox=55,oy=35,h=d.wall.height*scale,w=d.wall.width*scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w+110} ${h+105}" role="img" aria-label="Mặt đứng thiết bị, đơn vị mm"><rect x="${ox}" y="${oy}" width="${w}" height="${h}" fill="#f5f3ee" stroke="#536b7b"/>${d.equipment.map((i,n)=>`<rect x="${ox+i.x*scale}" y="${oy+h-(i.y+i.height)*scale}" width="${i.width*scale}" height="${i.height*scale}" rx="2" fill="${i.kind==='battery'?'#b9ddcf':i.kind==='inverter'?'#d4e7f6':'#e2e4e8'}" stroke="#315a73"/><text x="${ox+(i.x+i.width/2)*scale}" y="${oy+h-(i.y+i.height/2)*scale}" text-anchor="middle" font-size="13" font-family="Arial">${n+1}</text>`).join('')}<text x="${ox+w/2}" y="${oy+h+30}" text-anchor="middle" font-size="14" font-family="Arial">${fmt(d.wall.width*1000,0)} mm</text><text x="10" y="22" font-size="13" font-family="Arial">Cao ${fmt(d.wall.height*1000,0)} mm · ${d.wall.measured?'Đã nhập số đo':'Tường nháp'}</text><text x="${ox}" y="${oy+h+60}" font-size="12" font-family="Arial">Số thứ tự đối chiếu bảng thiết bị; hình xem trước không có tỷ lệ in cố định.</text></svg>`;
}
export function buildDeliveryReport(input){
  const {audience='customer',identity={},panelSpec={},facts={},snapshot=null}=input;
  if(!['customer','internal','equipment'].includes(audience))throw Error('Loại báo cáo không hợp lệ.');
  const d=normalizeDelivery(input.delivery),est=estimateDelivery(d,facts),issues=equipmentIssues(d),x=escapeHTML;
  const title={customer:'ĐỀ XUẤT ĐIỆN MẶT TRỜI',internal:'HỒ SƠ KIỂM TRA NỘI BỘ',equipment:'BỐ TRÍ THIẾT BỊ'}[audience];
  const idText=`${identity.projectName||identity.projectId||'LOCAL'} · ${identity.variantName||identity.variantId||'Phương án hiện tại'} · r${identity.revision??1}`;
  const header=`<header><b>SOLAR 3D</b><span>${x(idText)}</span></header>`;
  const page=(heading,body)=>`<section class="page">${header}<h1>${x(heading)}</h1>${body}<footer>PHƯƠNG ÁN SƠ BỘ · ${x(idText)}<br>Mã snapshot: ${x(identity.snapshotSceneHash||'Chưa tạo')} · ${x(identity.createdAt||'')}</footer></section>`;
  const table=(heads,rows)=>`<div class="table-wrap"><table><thead><tr>${heads.map(h=>'<th>'+x(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(c=>'<td>'+x(c)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
  const metric=(label,value,unit)=>`<div class="metric"><small>${x(label)}</small><strong>${x(fmt(value,unit==='kWp'?2:1))}</strong><span>${x(unit)}</span></div>`;
  const list=items=>'<ul>'+items.map(s=>'<li>'+x(s)+'</li>').join('')+'</ul>';
  const storageItems=d.equipment.filter(i=>i.kind==='battery'||i.kind==='all-in-one');
  const batteryCapacity=storageItems.some(i=>i.capacityKwh===null)?null:storageItems.reduce((s,i)=>s+i.capacityKwh,0);
  const energyInputs=`<p style="font-size:11px">${x(est.mode==='irradiation'?'Bức xạ tháng (kWh/m²/ngày): '+d.energy.monthlyIrradiation.map(v=>fmt(v,3)).join('; ')+'. PR '+fmt(d.energy.pr,3)+'; hệ số hướng '+fmt(facts.solarFactor,3)+'; mặt sau '+fmt(facts.bifacialPct)+'%.':est.mode==='specific-yield'?'Suất phát '+fmt(d.energy.specificYield)+' kWh/kWp/năm, đã gồm PR và hướng.':'Dùng ước tính sơ bộ của bộ vẽ.')}<br>${x('Che bóng năm '+fmt(facts.shadingAnnualLoss_pct)+'%; tải '+fmt(d.energy.monthlyLoadKwh)+' kWh/tháng, ban ngày '+fmt(d.energy.dayLoadPct)+'%; lưu trữ đã nhập '+fmt(batteryCapacity)+' kWh, dùng được '+fmt(d.energy.usableBatteryPct)+'%, hiệu suất vòng '+fmt(d.energy.roundTripPct)+'%.')}</p>`;
  const image=typeof snapshot==='string'&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(snapshot)&&snapshot.length<12000000?`<img class="scene" src="${snapshot}" alt="Mô hình của snapshot này">`:'';
  const equipment=page('Thiết bị và vị trí lắp',`${equipmentElevation(d)}${table(['#','Hãng / model','Cách trái / sàn (mm)','R × C × S (mm)'],d.equipment.map((i,n)=>[n+1,[i.brand,i.model,i.powerKw===null?'':fmt(i.powerKw)+' kW AC',i.capacityKwh===null?'':fmt(i.capacityKwh)+' kWh'].filter(Boolean).join(' · '),`${fmt(i.x*1000,0)} / ${fmt(i.y*1000,0)}`,`${fmt(i.width*1000,0)} × ${fmt(i.height*1000,0)} × ${fmt(i.depth*1000,0)}`]))}${d.equipment.length?'':'<p>Chưa bố trí thiết bị trên tường.</p>'}${list(issues.map(i=>i.message))}<p>Khoảng hở theo thông số đã nhập; kiểm lại tài liệu hãng, vị trí và điều kiện lắp thực tế.</p>`);
  let pages=[];
  if(audience!=='equipment'){
    pages.push(page(title,`<p>${x(d.customer.name||'Khách hàng chưa có tên')}<br>${x(d.customer.address)}</p><div class="metrics">${metric('Công suất',facts.kwp,'kWp')}${metric('Số tấm',facts.panels,'tấm')}${metric('Điện tạo ra / năm',est.generatedAnnualKwh,'kWh ước tính')}${metric('Tiết kiệm / năm',est.annualSavingsVnd,'đồng')}</div>${image}<h2>Cấu hình tấm pin</h2><p>${x(panelSpec.brand)} ${x(panelSpec.model)} · ${x(panelSpec.watt_wp)} W · ${x(panelSpec.length_mm)} × ${x(panelSpec.width_mm)} mm</p><p>Người lập: ${x(d.customer.designer||'Chưa nhập')}.</p><p>Khối lượng, thiết bị, kết quả tính và ảnh trong báo cáo lấy cùng snapshot trên khung tên. Đây là đề xuất sơ bộ, cần khảo sát và kiểm tra trước thi công.</p>`));
    pages.push(page('Sản lượng và hiệu quả sử dụng',`<p>Nguồn: ${x(est.source)}${est.asOf?' · ngày '+x(est.asOf):''}.</p><div class="metrics">${metric('Điện tự dùng / năm',est.selfUsedAnnualKwh,'kWh')}${metric('Mua lưới / năm',est.gridAnnualKwh,'kWh')}${metric('Hoàn vốn đơn giản',est.simplePaybackYears,'năm')}${metric('Tỷ lệ tự dùng',est.selfUsePct,'%')}</div>${table(['Tháng','Tạo ra (kWh)','Tự dùng (kWh)','Mua lưới (kWh)','Tiết kiệm (đ)'],est.months.map(m=>[m.month,fmt(m.generatedKwh),fmt(m.selfUsedKwh),fmt(m.gridKwh),fmt(m.savingsVnd,0)]))}<p>Vốn ${x(fmt(d.finance.investmentVnd,0))} đ · giá điện cố định ${x(fmt(d.finance.tariffVndKwh,0))} đ/kWh · bảo trì ${x(fmt(d.finance.maintenanceVndYear,0))} đ/năm.</p>${energyInputs}${list([...est.warnings,...est.assumptions])}`));
  }
  pages.push(equipment);
  if(audience==='internal'){
    const rows=equipmentBOM(d).map(i=>[i.kind,[i.brand,i.model].join(' '),i.quantity,i.verified?'Đã đối chiếu':'Chưa đối chiếu',i.source]);
    pages.push(page('Kiểm tra và vật tư',`${list([...(facts.elec?.overV||[]).map(i=>'Voc cao: '+i.id),...(facts.elec?.underV||[]).map(i=>'Vmp thấp: '+i.id),...(facts.elec?.unassignedPanelIds?.length?['Còn tấm chưa gán chuỗi điện.']:[]),...(input.internalWarnings||[])])}${table(['Loại','Model','SL','Thông số','Nguồn'],rows)}<p>BoM thiết bị là danh sách đối tượng đã bố trí; chưa tự đổi danh mục giá VCC. Kiểm liên kết với thiết bị khảo sát để tránh tính trùng.</p>${table(['Cấu kiện','Chiều dài (m)','Khối lượng (kg)'],(input.memberRows||[]).map(m=>[m.name||m.sectionLabel||m.id,fmt(m.lengthM,3),fmt(m.massKg,2)]))}<p>Khối lượng cấu kiện sơ bộ theo mô hình; chưa thẩm định chịu lực, liên kết, tải gió hoặc mái hiện hữu.</p>`));
  }
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${x(title)} · ${x(idText)}</title><style>@page{size:A4;margin:12mm}*{box-sizing:border-box}body{margin:0;background:#e8edf2;color:#18354b;font:12px/1.5 Arial,sans-serif}.page{width:186mm;min-height:265mm;background:white;margin:15px auto;padding:8mm;break-after:page;position:relative;overflow-wrap:anywhere}.page:last-child{break-after:auto}header{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #176c86;padding-bottom:8px;font-size:10px}header span{max-width:72%;text-align:right}h1{font-size:23px;margin:24px 0 14px}h2{font-size:15px}footer{font-size:8px;border-top:1px solid #ccd5dd;margin-top:18px;padding-top:8px;word-break:break-all}.metrics{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin:20px 0}.metric{padding:12px;background:#edf5f8;border-radius:8px}.metric small,.metric span{display:block}.metric strong{font-size:24px;display:block}.scene{width:100%;max-height:95mm;object-fit:contain}svg{width:100%;max-height:108mm}table{border-collapse:collapse;width:100%;font-size:10px;table-layout:fixed}th,td{border-bottom:1px solid #dae2e8;padding:7px 5px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#edf3f6}tr{break-inside:avoid}thead{display:table-header-group}ul{padding-left:18px;font-size:11px}.actions{position:sticky;top:0;z-index:2;background:#18354b;color:white;padding:12px;text-align:center}.actions button{padding:10px 20px;font:inherit;cursor:pointer}@media(max-width:750px){.page{width:auto;margin:8px;padding:16px;min-height:0}.table-wrap{overflow-x:auto}}@media print{body{background:white}.page{width:100%;min-height:0;margin:0;padding:0}.actions{display:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><div class="actions"><button onclick="window.print()">In / lưu PDF</button> · Báo cáo từ snapshot cố định</div>${pages.join('')}</body></html>`;
}
