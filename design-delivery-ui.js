import { normalizeDelivery, equipmentIssues, estimateDelivery, equipmentElevation } from './design-delivery.js';
import { mountEquipmentView } from './design-equipment-view.js';
import { mountEquipmentLibrary } from './design-equipment-library-ui.js';
import { equipmentLibraryAsset, sigenAssembly, splitLegacySigen } from './design-equipment-library.js';

const labelKind={inverter:'Inverter',battery:'Pin lưu trữ',base:'Chân đế','all-in-one':'Bộ inverter + pin tích hợp',cabinet:'Tủ điện',meter:'Công tơ',other:'Thiết bị khác'};
const format=(n,d=1)=>n==null?'Chưa có':Number(n).toLocaleString('vi-VN',{maximumFractionDigits:d});
export function mountDeliveryUI({host,THREE,getSnapshot,onAction}){
  const doc=host.ownerDocument,link=doc.createElement('button');link.type='button';link.id='deliveryOpenBtn';link.className='dw-button';link.textContent='Thiết bị · Sản lượng · Báo cáo';link.style.cssText='width:100%;min-height:44px;margin:4px 0 18px';host.prepend(link);
  const style=doc.createElement('style');style.textContent=`.delivery-dialog{width:min(1120px,96vw);max-height:94dvh;padding:0;border:1px solid #c6d3df;border-radius:14px;color:#18354b;background:white;font:13px/1.5 Arial,sans-serif}.delivery-dialog::backdrop{background:#0f253e88}.delivery-dialog *{box-sizing:border-box}.delivery-head{display:flex;justify-content:space-between;gap:12px;padding:16px 20px;border-bottom:1px solid #dce5ed;position:sticky;top:0;background:white;z-index:2}.delivery-head h2{font-size:18px;margin:0}.delivery-dialog button{min-height:40px;padding:8px 12px;border-radius:7px;border:1px solid #cbd7e2;background:#f4f8fb;color:#18354b;cursor:pointer;font:inherit}.delivery-tabs{display:flex;gap:6px;padding:12px 20px;flex-wrap:wrap}.delivery-tabs [aria-selected=true]{background:#176c86;color:white}.delivery-content{padding:6px 20px 22px}.delivery-columns{display:grid;grid-template-columns:minmax(240px,340px) minmax(0,1fr);gap:22px}.delivery-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}.delivery-form label{display:flex;flex-direction:column;gap:4px;font-size:12px}.delivery-form input,.delivery-form select,.delivery-form textarea{width:100%;min-width:0;min-height:40px;border:1px solid #cbd7e2;border-radius:6px;padding:8px;font:inherit;background:white;color:#18354b}.delivery-form input[type=checkbox]{width:20px;min-height:20px}.delivery-wide,.delivery-form>button{grid-column:1/-1}.delivery-notice{margin:8px 20px;padding:10px;background:#fff6df;border-radius:8px}.delivery-notice:empty{display:none}.delivery-note{font-size:12px;color:#586e7f}.delivery-alert{padding:8px;border-left:3px solid #c08026;background:#fff8e8;margin:8px 0}.delivery-scroll{overflow-x:auto}.delivery-table{width:100%;border-collapse:collapse;font-size:12px}.delivery-table td,.delivery-table th{border-bottom:1px solid #dce5ed;text-align:left;padding:8px;overflow-wrap:anywhere;min-width:72px}.delivery-table button{padding:5px;min-width:44px}.delivery-preview{background:#f2f5f7;border-radius:10px;overflow:hidden}.delivery-preview svg{width:100%;display:block}.delivery-3d{width:100%;height:320px}.delivery-3d canvas{width:100%;height:100%;display:block}.delivery-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0}.delivery-metric{background:#edf5f8;border-radius:8px;padding:12px;overflow-wrap:anywhere}.delivery-metric strong{display:block;font-size:22px}.delivery-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.delivery-dialog :focus-visible{outline:3px solid #2683bb;outline-offset:2px}@media(max-width:720px){.delivery-columns{grid-template-columns:1fr}.delivery-head{padding:12px}.delivery-tabs{padding:10px}.delivery-content{padding:0 12px 16px}.delivery-3d{height:270px}.delivery-dialog{max-height:96dvh}.delivery-metrics{gap:8px}.delivery-metric strong{font-size:19px}}`;
  doc.head.append(style);
  style.textContent+=`.delivery-library-cards{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:14px 0 20px}.delivery-dialog .delivery-library-card{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px;background:#f6f8f8;text-align:center;min-width:0}.delivery-library-card[aria-pressed=true]{outline:2px solid #176c86;background:#eaf5f6}.delivery-library-card img{width:100%;height:100px;object-fit:contain;mix-blend-mode:multiply}.delivery-library-card small{font-size:10px;overflow-wrap:anywhere}.delivery-library-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(250px,.8fr);gap:24px}.delivery-library-view{height:390px;border-radius:12px;overflow:hidden;background:#eef3f3}.delivery-library-view canvas{display:block;max-width:100%}.delivery-library-detail h3{margin:0;font-size:23px}.delivery-library-detail dt{font-size:12px;font-weight:bold;margin-top:10px}.delivery-library-detail dd{font-size:12px;margin:2px 0;color:#526879}.delivery-dialog .delivery-library-use{background:#176c86;color:white;width:100%;font-weight:bold}.delivery-library-detail a{min-height:40px;padding:8px;color:#176c86}.delivery-library-detail summary{cursor:pointer;min-height:40px;padding:8px 0}@media(max-width:720px){.delivery-library-cards{display:flex;overflow-x:auto;padding:4px 3px}.delivery-dialog .delivery-library-card{flex:0 0 132px}.delivery-library-columns{grid-template-columns:1fr}.delivery-library-view{height:300px}}`;
  const dialog=doc.createElement('dialog');dialog.className='delivery-dialog';dialog.id='deliveryDialog';dialog.setAttribute('aria-labelledby','deliveryTitle');
  const heading=doc.createElement('div');heading.className='delivery-head';const title=doc.createElement('h2');title.id='deliveryTitle';title.textContent='Hồ sơ phương án';heading.append(title);
  const close=button('Đóng',()=>dialog.close());heading.append(close);dialog.append(heading);
  const notice=doc.createElement('div');notice.className='delivery-notice';notice.setAttribute('role','status');dialog.append(notice);
  const nav=doc.createElement('div');nav.className='delivery-tabs';nav.setAttribute('role','tablist');dialog.append(nav);
  const content=doc.createElement('div');content.className='delivery-content';content.id='delivery-tabpanel';content.setAttribute('role','tabpanel');dialog.append(content);doc.body.append(dialog);
  style.textContent+='@media(min-width:721px){.delivery-library-cards{grid-template-columns:repeat(auto-fit,minmax(120px,1fr))}}';
  let tab='equipment',selected='',view=null,libraryView=null,pendingEquipment=null,pendingSigen=null,show3d=false,disposed=false;
  const tabs=new Map();for(const [key,name]of[['library','Thư viện thiết bị'],['equipment','Thiết bị / tường'],['energy','Năng lượng / kinh tế'],['reports','Báo cáo / kiểm tra']]){
    const b=button(name,()=>{tab=key;notice.textContent='';render();});b.setAttribute('role','tab');b.setAttribute('aria-controls',content.id);b.id='delivery-tab-'+key;nav.append(b);tabs.set(key,b);
  }
  function node(tag,text,cls){const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
  function button(text,fn){const b=doc.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',fn);return b;}
  function note(text,parent=content){parent.append(node('p',text,'delivery-note'));}
  function download(name,url,revoke=false){const a=doc.createElement('a');a.download=name;a.href=url;a.click();if(revoke)setTimeout(()=>URL.revokeObjectURL(url),3000);}
  function field(form,key,label,value,{type='number',wide=false,options=null,required=false,min,max,step='any'}={}){
    const wrap=node('label',undefined,wide?'delivery-wide':'');wrap.append(node('span',label));const input=node(options?'select':type==='textarea'?'textarea':'input');if(!options&&type!=='textarea')input.type=type;
    input.name=key;input.id='delivery-'+key;if(options){for(const [v,t]of options){const o=node('option',t);o.value=v;input.append(o);}input.value=value??options[0][0];}
    else if(type==='checkbox')input.checked=!!value;else input.value=value??'';
    input.required=required;if(min!==undefined)input.min=min;if(max!==undefined)input.max=max;if(type==='number')input.step=step;wrap.append(input);form.append(wrap);return input;
  }
  function value(form,key){return form.elements.namedItem(key)?.value??'';}
  function number(form,key,scale=1){const v=value(form,key).trim();if(!v)return null;const n=Number(v)/scale;if(!Number.isFinite(n))throw Error('Giá trị '+key+' không hợp lệ.');return n;}
  function check(form,key){return !!form.elements.namedItem(key)?.checked;}
  async function apply(next){
    notice.textContent='';try{await onAction({type:'set-delivery',delivery:normalizeDelivery(next)});render();notice.textContent='Đã áp dụng vào phương án. Undo hoặc mở lại hồ sơ để khôi phục.';}
    catch(error){notice.textContent=error.message;}
  }
  function form(parent,submit){const f=node('form',undefined,'delivery-form');f.addEventListener('submit',event=>{event.preventDefault();if(!f.reportValidity())return;try{submit(f);}catch(error){notice.textContent=error.message;}});parent.append(f);return f;}
  function submit(f,label){const b=node('button',label);b.type='submit';f.append(b);}
  function table(parent,heads,rows){const scroll=node('div',undefined,'delivery-scroll'),t=node('table',undefined,'delivery-table'),tr=node('tr');heads.forEach(h=>tr.append(node('th',h)));const head=node('thead');head.append(tr);t.append(head);const body=node('tbody');for(const values of rows){const row=node('tr');for(const v of values){const cell=node('td');if(v instanceof Node)cell.append(v);else cell.textContent=v??'';row.append(cell);}body.append(row);}t.append(body);scroll.append(t);parent.append(scroll);return t;}
  function renderEquipment(d){
    const columns=node('div',undefined,'delivery-columns'),left=node('div'),right=node('div');columns.append(left,right);content.append(columns);
    left.append(node('h3','Mảng tường'));
    const wall=form(left,f=>{const next=normalizeDelivery(getSnapshot().delivery);next.wall={width:number(f,'wall-width'),height:number(f,'wall-height'),measured:check(f,'wall-measured')};apply(next);});
    field(wall,'wall-width','Dài tường (m)',d.wall.width,{min:.5,required:true});field(wall,'wall-height','Cao tường (m)',d.wall.height,{min:.5,required:true});field(wall,'wall-measured','Đã đo hiện trường',d.wall.measured,{type:'checkbox',wide:true});submit(wall,'Áp dụng tường');
    if(pendingSigen!==null){
      left.append(node('h3','Lắp bộ Sigen'));
      const assembly=form(left,f=>{
        const next=normalizeDelivery(getSnapshot().delivery),items=sigenAssembly({includeBattery:check(f,'sigen-battery'),x:number(f,'sigen-x',1000),y:number(f,'sigen-y',1000),powerKw:number(f,'sigen-power'),capacityKwh:check(f,'sigen-battery')?number(f,'sigen-capacity'):null});
        next.equipment.push(...items);selected=items[0].id;pendingSigen=null;pendingEquipment=null;show3d=true;apply(next);
      });
      field(assembly,'sigen-x','Cách mép trái (mm)',300,{min:0,required:true});field(assembly,'sigen-y','Cách sàn (mm)',0,{min:0,required:true});
      field(assembly,'sigen-power','Công suất biến tần (kW AC)','',{min:.01});
      const battery=field(assembly,'sigen-battery','Có pin lưu trữ',pendingSigen,{type:'checkbox'});
      const capacity=field(assembly,'sigen-capacity','Dung lượng pin (kWh)','',{min:.01});capacity.disabled=!pendingSigen;
      const summary=node('p',pendingSigen?'3 phần: biến tần + pin + chân đế.':'2 phần: biến tần + chân đế.','delivery-note');summary.classList.add('delivery-wide');assembly.append(summary);
      battery.addEventListener('change',()=>{capacity.disabled=!battery.checked;summary.textContent=battery.checked?'3 phần: biến tần + pin + chân đế.':'2 phần: biến tần + chân đế.';});
      submit(assembly,'Thêm bộ Sigen vào phương án');left.append(button('Hủy thêm bộ Sigen',()=>{pendingSigen=null;render();}));
      note('Mỗi phần được lưu và kê riêng. Bỏ chọn pin sẽ không thêm pin hoặc dung lượng lưu trữ.',left);
    }
    const current=d.equipment.find(i=>i.id===selected),seed=current||pendingEquipment||{kind:'inverter',clearance:{}};left.append(node('h3',current?'Chỉnh thiết bị':'Thêm thiết bị'));
    left.append(button('Chọn SolaX / Sigen từ thư viện',()=>{tab='library';render();}));
    if(seed.assetId)note('Đã chọn mẫu 3D: '+seed.model+'. Công suất, dung lượng và khoảng hở cần nhập theo cấu hình thực.',left);
    const equipment=form(left,f=>{
      const next=normalizeDelivery(getSnapshot().delivery),item={id:current?.id||crypto.randomUUID(),kind:value(f,'kind'),brand:value(f,'brand'),model:value(f,'model'),source:value(f,'source'),checkedAt:value(f,'checked-at'),verified:check(f,'verified'),surveyItemId:current?.surveyItemId||'',x:number(f,'x',1000),y:number(f,'y',1000),width:number(f,'width',1000),height:number(f,'height',1000),depth:number(f,'depth',1000),powerKw:number(f,'power'),capacityKwh:number(f,'capacity'),clearance:Object.fromEntries(['left','right','top','bottom'].map(k=>[k,number(f,'gap-'+k,1000)]))};
      item.assetId=seed.assetId||'';if(!equipmentLibraryAsset(item))item.assetId='';
      next.equipment=current?next.equipment.map(i=>i.id===current.id?item:i):[...next.equipment,item];selected=item.id;pendingEquipment=null;apply(next);
    });
    field(equipment,'kind','Loại',seed.kind,{options:Object.entries(labelKind)});field(equipment,'brand','Hãng',seed.brand,{type:'text'});field(equipment,'model','Model / mã thiết bị',seed.model,{type:'text',required:true,wide:true});
    for(const [key,label]of[['width','Rộng'],['height','Cao'],['depth','Sâu'],['x','Cách mép trái'],['y','Cách sàn']])field(equipment,key,label+' (mm)',seed[key]==null?'':seed[key]*1000,{min:['x','y'].includes(key)?0:10,required:true});
    const powerField=field(equipment,'power','Công suất inverter (kW AC)',seed.powerKw,{min:.01}),capacityField=field(equipment,'capacity','Dung lượng lưu trữ (kWh)',seed.capacityKwh,{min:.01});
    const syncRatings=()=>{const kind=value(equipment,'kind');powerField.disabled=['battery','base'].includes(kind);capacityField.disabled=['inverter','base'].includes(kind);if(powerField.disabled)powerField.value='';if(capacityField.disabled)capacityField.value='';};syncRatings();equipment.elements.namedItem('kind').addEventListener('change',syncRatings);
    for(const [key,label]of[['left','Trái'],['right','Phải'],['top','Trên'],['bottom','Dưới']])field(equipment,'gap-'+key,'Khoảng hở '+label.toLowerCase()+' (mm)',seed.clearance[key]==null?'':seed.clearance[key]*1000,{min:0});
    field(equipment,'source','Nguồn / trang datasheet',seed.source,{type:'text',wide:true});field(equipment,'checked-at','Ngày đối chiếu',seed.checkedAt,{type:'date'});field(equipment,'verified','Đã đối chiếu tài liệu',seed.verified,{type:'checkbox'});submit(equipment,current?'Lưu thiết bị':'Thêm vào phương án');
    left.append(button('Nhập thiết bị mới',()=>{selected='';pendingEquipment=null;pendingSigen=null;render();}));note('Kích thước và khoảng hở lấy từ tài liệu đúng model. Ô trống nghĩa là chưa có dữ liệu.',left);
    right.append(node('h3','Bố trí lắp đặt'));
    const actions=node('div',undefined,'delivery-actions');actions.append(button(show3d?'Xem mặt đứng 2D':'Xem thiết bị 3D',()=>{show3d=!show3d;render();}),button('Tải mặt đứng SVG',()=>download('thiet-bi-mat-dung.svg',URL.createObjectURL(new Blob([equipmentElevation(d)],{type:'image/svg+xml'})),true)));
    if(show3d)actions.append(button('Lưu ảnh thiết bị 3D',async()=>{try{if(view){await view.ready;download('thiet-bi-3d.png',view.snapshot());}}catch(error){notice.textContent=error.message;}}));right.append(actions);
    const preview=node('div',undefined,'delivery-preview');right.append(preview);
    const modelStatus=node('p','','delivery-note');modelStatus.setAttribute('role','status');
    if(show3d){preview.classList.add('delivery-3d');try{view=mountEquipmentView(preview,THREE,d,{onStatus:text=>{modelStatus.textContent=text;}});}catch(error){preview.textContent='Không mở được 3D: '+error.message;}}
    else preview.innerHTML=equipmentElevation(d);
    if(show3d)right.append(modelStatus);
    note('Mẫu đã chọn dùng GLB từ Nắng Kể Chuyện; thiết bị nhập tay dùng khối kích thước. Các mẫu dựng theo tài liệu, có chi tiết giản lược.',right);
    const rows=d.equipment.map((i,n)=>{const a=node('div',undefined,'delivery-actions');a.append(button('Sửa',()=>{selected=i.id;render();}),button('Bỏ',()=>{const next=normalizeDelivery(getSnapshot().delivery);next.equipment=next.equipment.filter(item=>item.id!==i.id);selected='';apply(next);}));
      if(i.assetId==='sigenstor-neo'&&equipmentLibraryAsset(i))for(const [includeBattery,label]of[[false,'Đổi thành biến tần + đế'],[true,'Tách thành 3 phần']])a.append(button(label,()=>{const next=normalizeDelivery(getSnapshot().delivery),parts=splitLegacySigen(i,{includeBattery});next.equipment=next.equipment.flatMap(item=>item.id===i.id?parts:[item]);selected=parts[0].id;pendingEquipment=null;pendingSigen=null;apply(next);}));
      return[n+1,i.model,`${format(i.x*1000,0)} / ${format(i.y*1000,0)} mm`,a];});
    table(right,['#','Model','Trái / sàn','Thao tác'],rows);
    const issues=equipmentIssues(d);if(!issues.length)right.append(node('p','Không phát hiện xung đột theo kích thước và khoảng hở đã nhập.','delivery-alert'));
    for(const i of issues)right.append(node('p',i.message,'delivery-alert'));
  }
  function renderEnergy(d,snapshot){
    const columns=node('div',undefined,'delivery-columns'),left=node('div'),right=node('div');columns.append(left,right);content.append(columns);
    const f=form(left,f=>{
      const next=normalizeDelivery(getSnapshot().delivery),raw=value(f,'irradiation').trim();
      next.energy={...next.energy,specificYield:number(f,'specific'),monthlyIrradiation:raw?raw.split(/[;\s]+/).map(Number):null,source:value(f,'energy-source'),asOf:value(f,'asof'),pr:number(f,'pr'),monthlyLoadKwh:number(f,'load'),dayLoadPct:number(f,'day'),usableBatteryPct:number(f,'usable'),roundTripPct:number(f,'eff')};
      next.finance={investmentVnd:number(f,'investment'),tariffVndKwh:number(f,'tariff'),maintenanceVndYear:number(f,'maintenance')??0,degradationPct:number(f,'degradation')??0};apply(next);
    });
    field(f,'specific','Suất phát điện trước che bóng (kWh/kWp/năm)',d.energy.specificYield,{wide:true,min:1});
    field(f,'irradiation','Hoặc bức xạ ngang 12 tháng (kWh/m²/ngày), cách bằng dấu ;',d.energy.monthlyIrradiation?.join('; ')||'',{type:'textarea',wide:true});
    field(f,'energy-source','Nguồn dữ liệu / vị trí',d.energy.source,{type:'text',wide:true});field(f,'asof','Ngày dữ liệu',d.energy.asOf,{type:'date'});field(f,'pr','PR (chỉ dùng khi nhập bức xạ)',d.energy.pr,{min:.1,max:1});
    field(f,'load','Điện tiêu thụ (kWh/tháng)',d.energy.monthlyLoadKwh,{min:0});field(f,'day','Tỷ lệ tải ban ngày (%)',d.energy.dayLoadPct,{min:0,max:100});field(f,'usable','Dung lượng pin dùng được (%)',d.energy.usableBatteryPct,{min:1,max:100});field(f,'eff','Hiệu suất vòng sạc/xả (%)',d.energy.roundTripPct,{min:1,max:100});
    field(f,'investment','Vốn đầu tư (đ)',d.finance.investmentVnd,{min:0});field(f,'tariff','Giá điện cố định (đ/kWh)',d.finance.tariffVndKwh,{min:0});field(f,'maintenance','Bảo trì (đ/năm)',d.finance.maintenanceVndYear,{min:0});field(f,'degradation','Giả định suy giảm (%/năm)',d.finance.degradationPct,{min:0,max:10});submit(f,'Áp dụng số liệu');
    note('Để trống cả suất phát và bức xạ sẽ dùng ước tính sơ bộ hiện tại của bộ vẽ. Bức xạ được ưu tiên khi nhập cả hai. Suất phát đã gồm PR/hướng, chỉ trừ thêm che bóng năm.',left);
    const e=estimateDelivery(d,snapshot.facts),metrics=node('div',undefined,'delivery-metrics');right.append(metrics);
    for(const [label,n,unit]of[['Điện tạo ra / năm',e.generatedAnnualKwh,'kWh'],['Điện tự dùng / năm',e.selfUsedAnnualKwh,'kWh'],['Tiết kiệm năm đầu',e.annualSavingsVnd,'đ'],['Hoàn vốn đơn giản',e.simplePaybackYears,'năm']]){const card=node('div',undefined,'delivery-metric');card.append(node('span',label),node('strong',format(n)),node('small',unit));metrics.append(card);}
    note('Nguồn: '+e.source+(e.asOf?' · '+e.asOf:''),right);
    table(right,['Tháng','Tạo ra','Tự dùng','Mua lưới'],e.months.map(m=>[m.month,format(m.generatedKwh),format(m.selfUsedKwh),format(m.gridKwh)]));
    for(const message of [...e.warnings,...e.assumptions])note(message,right);
  }
  function renderReports(d,snapshot){
    const customer=form(content,f=>{const next=normalizeDelivery(getSnapshot().delivery);next.customer={name:value(f,'customer'),address:value(f,'address'),designer:value(f,'designer')};apply(next);});
    field(customer,'customer','Khách hàng',d.customer.name,{type:'text'});field(customer,'designer','Người lập',d.customer.designer,{type:'text'});field(customer,'address','Địa chỉ',d.customer.address,{type:'text',wide:true});submit(customer,'Lưu thông tin hồ sơ');
    const actions=node('div',undefined,'delivery-actions');for(const [audience,label]of[['customer','Báo cáo khách'],['internal','Hồ sơ nội bộ'],['equipment','Hồ sơ thiết bị']])actions.append(button(label,()=>{try{onAction({type:'delivery-report',audience}).catch(error=>{notice.textContent=error.message;});}catch(error){notice.textContent=error.message;}}));content.append(actions);
    note(`Bản đang xem: ${snapshot.identity||'LOCAL'} · revision ${snapshot.revision}. Báo cáo giữ nguyên snapshot tại lúc xuất.`,content);
    note('Mỗi loại báo cáo dùng cùng danh mục thiết bị và dữ liệu của phương án. Cảnh báo kỹ thuật nội bộ không đưa vào báo cáo khách.',content);
    const issues=[...equipmentIssues(d),...(snapshot.facts.elec?.overV||[]).map(i=>({message:'Voc cao: '+i.id})),...(snapshot.facts.elec?.underV||[]).map(i=>({message:'Vmp thấp: '+i.id}))];
    for(const i of issues)content.append(node('p',i.message,'delivery-alert'));
  }
  function render(){
    if(disposed)return;view?.dispose();view=null;libraryView?.dispose();libraryView=null;content.replaceChildren();
    try{const snapshot=getSnapshot(),d=normalizeDelivery(snapshot.delivery);title.textContent='Hồ sơ phương án · r'+snapshot.revision;for(const [key,b]of tabs){b.setAttribute('aria-selected',String(tab===key));b.tabIndex=tab===key?0:-1;}content.setAttribute('aria-labelledby','delivery-tab-'+tab);({library:()=>{libraryView=mountEquipmentLibrary(content,{onSigenAssembly:includeBattery=>{selected='';pendingEquipment=null;pendingSigen=includeBattery;tab='equipment';render();dialog.scrollTop=0;},onEquipment:item=>{selected='';pendingEquipment=item;pendingSigen=null;tab='equipment';render();},onPanel:async id=>{try{await onAction({type:'library-panel',id});notice.textContent='Đã áp dụng thông số tấm vào mái. Kiểm tra lại điện chuỗi.';}catch(error){notice.textContent=error.message;}}});},equipment:()=>renderEquipment(d),energy:()=>renderEnergy(d,snapshot),reports:()=>renderReports(d,snapshot)})[tab]();}
    catch(error){notice.textContent=error.message;}
  }
  link.addEventListener('click',()=>{notice.textContent='';dialog.showModal();render();});
  const libraryLink=button('Thư viện 3D · SolaX / Sigen / LONGi',()=>{tab='library';notice.textContent='';dialog.showModal();render();});libraryLink.id='equipmentLibraryOpenBtn';libraryLink.className='dw-button';libraryLink.style.cssText='width:100%;min-height:44px;margin:4px 0 6px';link.before(libraryLink);
  dialog.addEventListener('close',()=>{view?.dispose();view=null;libraryView?.dispose();libraryView=null;link.focus();});
  nav.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const keys=[...tabs.keys()],i=keys.indexOf(tab);tab=event.key==='Home'?keys[0]:event.key==='End'?keys.at(-1):keys[(i+(event.key==='ArrowRight'?1:keys.length-1))%keys.length];render();tabs.get(tab).focus();});
  return{openLibrary(){tab='library';notice.textContent='';if(!dialog.open)dialog.showModal();render();},refresh(){if(dialog.open&&tab!=='library'&&!content.contains(doc.activeElement))render();},dispose(){disposed=true;view?.dispose();libraryView?.dispose();dialog.remove();link.remove();libraryLink.remove();style.remove();}};
}
