import {PUBLIC_EQUIPMENT_CATALOG,libraryPath,libraryEquipment,librarySource} from './design-equipment-library.js';
import {mountLibraryModelView} from './design-model-assets.js';

export function mountEquipmentLibrary(host,{onEquipment,onPanel,onSigenAssembly}){
  const doc=host.ownerDocument;
  let selected=PUBLIC_EQUIPMENT_CATALOG[0].id,view=null,disposed=false;
  const el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(text,fn)=>{const b=el('button',text);b.type='button';b.addEventListener('click',fn);return b;};
  host.append(el('p','SolaX / Sigenergy / LONGi · Sigen có biến tần, pin và chân đế riêng','delivery-note'));
  const configurations=el('div',undefined,'delivery-actions');
  configurations.append(button('Bộ Sigen không pin',()=>onSigenAssembly(false)),button('Bộ Sigen có pin',()=>onSigenAssembly(true)));host.append(configurations);
  const cards=el('div',undefined,'delivery-library-cards');cards.setAttribute('role','group');cards.setAttribute('aria-label','Chọn mẫu thiết bị');host.append(cards);
  const details=el('section',undefined,'delivery-library-detail');details.setAttribute('aria-label','Chi tiết mẫu đã chọn');host.append(details);
  const cardButtons=new Map();
  for(const a of PUBLIC_EQUIPMENT_CATALOG){
    const b=button('',()=>{selected=a.id;render();});b.className='delivery-library-card';b.setAttribute('aria-label','Xem '+a.title);
    const img=el('img');img.src=libraryPath(a.id,'preview');img.alt='';img.loading='lazy';img.width=160;img.height=120;
    b.append(img,el('strong',a.title),el('small',a.kind==='panel'?a.model:a.subtitle));cards.append(b);cardButtons.set(a.id,b);
  }
  function render(){
    view?.dispose();view=null;details.replaceChildren();
    const a=PUBLIC_EQUIPMENT_CATALOG.find(a=>a.id===selected);
    for(const [id,b]of cardButtons)b.setAttribute('aria-pressed',String(id===selected));
    const columns=el('div',undefined,'delivery-library-columns'),visual=el('div'),info=el('div');columns.append(visual,info);details.append(columns);
    const canvas=el('div',undefined,'delivery-library-view'),status=el('p','Đang chuẩn bị 3D…','delivery-note');status.setAttribute('role','status');visual.append(canvas,status);
    const views=el('div',undefined,'delivery-actions');for(const [key,label]of[['hero','Phối cảnh'],['front','Mặt trước'],['back','Mặt sau'],['top','Phía trên'],['bottom','Mặt dưới']])views.append(button(label,()=>view?.setView(key)));visual.append(views);
    const links=el('div',undefined,'delivery-actions');
    for(const [file,label]of[['glb','Tải GLB'],['note','Ghi chú nguồn']]){const link=el('a',label);link.href=libraryPath(a.id,file);link.download=a.id+(file==='glb'?'.glb':'-NOTE.md');links.append(link);}visual.append(links);
    const h=el('h3',a.title);h.tabIndex=-1;info.append(h,el('p',a.subtitle),el('p',a.dimensions_mm.join(' × ')+' mm · '+a.dimension_label,'delivery-note'));
    const add=button(a.kind==='panel'?'Áp dụng tấm cho mái':'Dùng cho bố trí thiết bị',()=>a.kind==='panel'?onPanel(a.id):onEquipment(libraryEquipment(a.id)));
    add.className='delivery-library-use';add.dataset.libraryUse=a.id;info.append(add);
    if(a.panelSpec){const p=a.panelSpec;info.append(el('p',`${p.watt_wp} Wp · Voc ${p.voc_v} V · Vmp ${p.vmp_v} V (STC)`));}
    else info.append(el('p',a.kind==='base'?'Chân đế là một phần cơ khí riêng, không có công suất hay dung lượng.':'Mẫu ngoại hình đại diện. Chọn công suất, dung lượng và khoảng hở theo đúng cấu hình lắp đặt.','delivery-alert'));
    if(a.capacityNote)info.append(el('p',a.capacityNote,'delivery-note'),el('p','IP40 · đặt trong nhà. Nguồn LD160 V1.0 có dấu Preliminary; đối chiếu bản phát hành và nhãn thiết bị khi chốt cấu hình.','delivery-alert'));
    const facts=el('dl');for(const f of a.facts){facts.append(el('dt',f.label),el('dd',f.value+(a.source_group?'':' · '+f.source)));}info.append(facts);
    const note=el('details'),summary=el('summary','Nguồn và lưu ý của mẫu');note.append(summary,el('p',librarySource(a),'delivery-note'));
    for(const text of [...a.remember,...a.limits])note.append(el('p',text,'delivery-note'));info.append(note);
    try{view=mountLibraryModelView(canvas,a.id,{onStatus:text=>{if(!disposed&&selected===a.id)status.textContent=text;}});}catch(error){status.textContent='Không mở được 3D: '+error.message;}
  }
  render();
  return{dispose(){disposed=true;view?.dispose();host.replaceChildren();}};
}
