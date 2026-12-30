import { calculateEnergyFlow, describeEnergyFlow, ENERGY_PRESETS, formatEnergyKw as kw } from './energy-model.js';
import { createEnergyScene } from './energy-scene.js';
import { placeEnergyTags } from './energy-layout.js';
import { ENERGY_EQUIPMENT, inverterEquipment, panelEquipment, equipmentPanelSpec, matchingPanelEquipment,energyEquipmentSelection,energyEquipmentReference } from './energy-equipment.js';
import { HOUSE_LOADS,allocateHouseLoads } from './energy-house-loads.js';
import { ENERGY_CONNECTIONS,energyWiringState } from './energy-wiring.js';
import { ENERGY_WEATHER_LABELS } from './energy-weather.js';

const paths = {
  bolt: '<path d="m13 2-8 12h6l-1 8 9-12h-6z"/>',
  back: '<path d="m10 5-7 7 7 7M3 12h18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  cloud: '<path d="M6 18a4 4 0 0 1-.5-8A6 6 0 0 1 17 8a5 5 0 0 1 1 10z"/>',
  rain: '<path d="M6 15a4 4 0 0 1-.5-8A6 6 0 0 1 17 6a5 5 0 0 1 1 10H7M8 18l-1 3m6-3-1 3m6-3-1 3"/>',
  moon: '<path d="M20.5 14.5A9 9 0 0 1 9.5 3.5a9 9 0 1 0 11 11z"/>',
  outage: '<path d="M8 3v5m8-5v5M5 8h14v4a7 7 0 0 1-7 7m0 0v3M3 3l18 18"/>',
  pause: '<path d="M8 5v14m8-14v14"/>',
  play: '<path d="m8 4 12 8-12 8z"/>',
  fit: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><circle cx="12" cy="12" r="3"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  rotate: '<path d="M4 10a8 8 0 1 1 1.5 7M4 4v6h6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  house: '<path d="m3 11 9-8 9 8M5 10v11h14V10M9 21v-7h6v7"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.bolt}</svg>`;
const nodeNames = { pv: 'Tấm quang điện', inverter: 'Inverter', bus: 'Tủ DC / AC', main:'Tủ điện tổng của nhà', load: 'Tải trong nhà', battery: 'Lưu trữ', grid: 'Điện lưới' };
const nodeCopy = {
  pv: 'Tấm quang điện tạo điện DC khi có ánh sáng. Công suất lắp đặt lấy từ số tấm đang có trên mái; nắng trong mô phỏng là một giả định.',
  inverter: 'Chuyển điện DC thành AC. Hệ chỉ hòa lưới ngừng khi mất lưới. Cấu hình Hybrid trong ví dụ giả định có ngõ EPS và hỗ trợ vận hành dự phòng bằng nguồn DC.',
  bus: 'PV đi theo mép mái, xuống góc nhà vào ngăn bảo vệ DC rồi sang ngõ PV của biến tần. Ngăn AC nối ngõ GRID của biến tần với lưới. Hai ngăn DC/AC tách biệt; không nối pin lưu trữ vào tủ PV này. Với Hybrid, tải đang xem nằm sau tủ EPS riêng, cách ly với lưới khi mất điện.',
  main:'Tủ điện tổng trong nhà phân phối điện AC tới các thiết bị. Trong tình huống Hybrid, ví dụ giả định nhóm tải đang xét được cấp từ tủ EPS riêng; ngõ GRID được cách ly khi mất lưới. Khi chọn chỉ hòa lưới, tủ tổng nhận từ thanh cái AC nối lưới. Đây là hai cấu hình thay thế, không nối chung EPS và lưới.',
  load: 'Mở cắt mái để xem đèn, TV, tủ lạnh, quạt và máy giặt. Ở ví dụ Hybrid, các tải đang xem đặt sau ngõ EPS và tủ tải dự phòng riêng; điện lưới có thể đi qua inverter để cấp nhóm này khi có lưới. Cấu hình chỉ hòa lưới cấp tải qua tủ AC. Nếu thiếu nguồn, ví dụ ưu tiên đèn, tủ lạnh, quạt, TV rồi máy giặt; chưa tính dòng khởi động.',
  battery: 'Pin lưu trữ nối qua bảo vệ DC riêng vào ngõ BAT của biến tần; không nối vào tủ DC/AC của PV. Đường nét đứt là giao tiếp BMS, không phải dây truyền công suất. Mức dự phòng mặc định 20%; tại mức này lưu trữ dừng xả. SOC là giá trị đặt, không tự chạy theo thời gian.',
  grid: 'Bù phần tải còn thiếu khi có điện và nhận phần dư nếu được cho phép trong mô phỏng. Mũi tên đổi chiều theo chiều trao đổi.',
};
const schematicNodes = {pv:[60,25],dc:[184,25],inverter:[184,90],battery:[60,90],bus:[310,90],grid:[310,165],eps:[184,165],main:[184,235],load:[60,235]};
const diagramEdges=ENERGY_CONNECTIONS;
function diagramPoints(edge){
  const start=schematicNodes[edge.from],end=schematicNodes[edge.to];
  if(edge.id==='eps-load')return[start,[start[0],end[1]],end];
  if(edge.id==='load')return[start,[365,start[1]],[365,end[1]],end];
  return[start,end];
}

function schematic() {
  return `<svg class="energy-schematic" viewBox="0 0 372 262" role="group" aria-label="Sơ đồ chức năng: PV, BAT, GRID và EPS tách biệt">
    <defs><marker id="energyArrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto-start-reverse"><path d="m0 0 6 3-6 3z" fill="context-stroke"/></marker></defs>
    ${diagramEdges.map(edge=>`<polyline data-energy-wire="${edge.id}" points="${diagramPoints(edge).map(p=>p.join(',')).join(' ')}" fill="none" stroke="#${edge.color.toString(16).padStart(6,'0')}" stroke-width="2.5"/>`).join('')}
    <g data-energy-optional="battery"><rect x="115" y="82" width="14" height="16" rx="2" fill="#fffdf5" stroke="#8560b1"/><path d="M118 94l8-8" fill="none" stroke="#8560b1"/><path d="M102 103h40" stroke="#526d77" stroke-dasharray="3 2"/><text x="122" y="116" text-anchor="middle" font-size="7" fill="#526d77">BMS</text></g>
    ${Object.entries(schematicNodes).map(([key,[x,y]]) => `<g class="energy-diagram-node" ${key==='eps'?'data-energy-optional="eps"':''} data-energy-node="${key==='dc'?'bus':key==='eps'?'load':key}" role="button" tabindex="0" aria-label="Giải thích ${key==='dc'?'ngăn DC':key==='eps'?'tủ EPS riêng':nodeNames[key]}"><rect x="${x-42}" y="${y-20}" width="84" height="40" rx="7"/><text x="${x}" y="${y-2}" text-anchor="middle">${key==='pv'?'PV':key==='dc'?'DC PV':key==='bus'?'AC / GRID':key==='eps'?'Tủ EPS':key==='main'?'Tủ tổng nhà':key==='load'?'Tải đang xét':key==='battery'?'Pin lưu trữ':nodeNames[key]}</text><text class="energy-diagram-value" data-energy-diagram-value="${key}" x="${x}" y="${y+12}" text-anchor="middle"></text></g>`).join('')}
  </svg>`;
}

export function createEnergyExperience(api, services) {
  const wrap = api.renderer.domElement.parentElement;
  const hostApp = document.getElementById('root');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let active = false, paused = media.matches, scene = null, selectedNode = 'pv', lastFocus = null;
  let source = { panels: 0, watt: 620, kwp: 0 }, flow = null;
  let config = { weather:'sun', loadKw:1.2, batterySoc:55, reserveSoc:20, batteryKw:3, inverterKw:5, topology:'hybrid', gridAvailable:true, batteryEnabled:true, allowExport:true };
  let selectedPreset = 'sunny';
  let houseOpen=new URLSearchParams(location.search).get('house')!=='closed';
  const savedModel=(()=>{try{return localStorage.getItem('ve3d.energy.model.v1');}catch{return null;}})();
  const requestedModel=new URLSearchParams(location.search).get('equipment')||savedModel;
  const requestedInverter=requestedModel==='sigenstor-neo'||inverterEquipment.some(item=>item.id===requestedModel)?requestedModel:'solax-x1-hyb-lv';
  const requestedBattery=new URLSearchParams(location.search).get('battery')||(()=>{try{return localStorage.getItem('ve3d.energy.battery.v1');}catch{return null;}})();
  const initialEquipment=energyEquipmentSelection(requestedInverter,requestedBattery);
  let inverterModel=initialEquipment.inverterId,batteryModel=initialEquipment.batteryId;
  let loadedInverter=null,loadedPanel=null,loadedBattery=null,equipmentBusy=false,equipmentError='',equipmentTicket=0;
  let placeholder = null, previousInert = false, originalOverflow = '', lastProjectionSignature = '';
  const launch = document.createElement('button');
  launch.id = 'energyLaunch';
  launch.type = 'button';
  launch.className = 'energy-launch';
  launch.innerHTML = `${icon('bolt')}<span><b>Trình bày hệ điện</b><small>Xem dòng năng lượng</small></span><span aria-hidden="true">↗</span>`;
  wrap.append(launch);

  const dialog = document.createElement('section');
  dialog.className = 'energy-experience';
  dialog.hidden = true;
  dialog.setAttribute('role','dialog');
  dialog.setAttribute('aria-modal','true');
  dialog.setAttribute('aria-labelledby','energyTitle');
  dialog.innerHTML = `
    <header class="energy-header">
      <div class="energy-brand"><span class="energy-brand-mark">${icon('bolt')}</span><div><p class="energy-eyebrow">VE3D · TRÌNH BÀY HỆ ĐIỆN</p><h1 id="energyTitle">Điện đang đi đâu?</h1></div></div>
      <div class="energy-header-right"><span class="energy-source" id="energySource"></span><button type="button" class="energy-back" id="energyClose">${icon('back')}<span>Về thiết kế</span></button></div>
    </header>
    <div class="energy-layout">
      <main class="energy-visual" aria-label="Mô hình hệ điện và các tình huống">
        <div class="energy-stage" id="energyStage">
          <div class="energy-stage-caption"><span class="energy-live-dot"></span><span>MÔ HÌNH TỪ THIẾT KẾ CỦA BẠN</span></div>
          <div class="energy-weather-label" id="energyWeatherStatus" role="status" aria-live="polite"></div>
          <div class="energy-hotspots" id="energyHotspots"><svg class="energy-leaders" aria-hidden="true">${Object.keys(nodeNames).map(key=>`<g data-energy-leader="${key}"><line/><circle r="2"/></g>`).join('')}</svg>${Object.keys(nodeNames).map(key=>`<button type="button" class="energy-tag" data-energy-node="${key}" aria-label="Giải thích ${nodeNames[key]}"><span>${nodeNames[key]}</span><b data-energy-tag-value="${key}"></b></button>`).join('')}</div>
          <div class="energy-viewbar" role="toolbar" aria-label="Góc nhìn trình bày">
            <button type="button" id="energyRotate" aria-label="Xoay góc nhìn">${icon('rotate')}</button>
            <button type="button" id="energyZoomOut" aria-label="Thu nhỏ mô hình">${icon('minus')}</button>
            <button type="button" id="energyZoomIn" aria-label="Phóng to mô hình">${icon('plus')}</button>
            <button type="button" id="energyFit" aria-label="Vừa toàn bộ hệ điện">${icon('fit')}</button>
            <span class="energy-toolbar-rule"></span><button type="button" id="energyPause"></button>
            <button type="button" id="energySave" aria-label="Lưu ảnh trình bày">${icon('download')}</button>
          </div>
          <p class="energy-stage-hint">Kéo để xoay · Cuộn để phóng to · Chọn thiết bị để tìm hiểu</p>
        </div>
        <div class="energy-housebar"><button type="button" id="energyHouseToggle" aria-pressed="true">${icon('house')}<span>Đóng nhà</span></button><span class="energy-house-power" id="energyHousePower" role="status" aria-live="polite"></span><span class="energy-housebar-note">Cắt mái · Giữ cao độ thật · Dây theo mép nhà</span></div>
        <div class="energy-scenario-area"><div class="energy-scenario-heading"><span class="energy-eyebrow">THỬ MỘT TÌNH HUỐNG</span><span>Cùng hệ điện, khác cách vận hành</span></div><div class="energy-scenarios">${ENERGY_PRESETS.map((preset,index)=>`<button type="button" class="energy-scenario" data-energy-preset="${preset.id}" aria-pressed="${index===0}"><span class="energy-scenario-number">0${index+1}</span>${icon(preset.id==='outage'?'outage':preset.values.weather==='night'?'moon':preset.values.weather)}<span>${preset.label}</span><span class="energy-scenario-arrow" aria-hidden="true">↗</span></button>`).join('')}</div></div>
      </main>
      <aside class="energy-panel" aria-label="Điều khiển dòng năng lượng">
        <div class="energy-panel-intro"><p class="energy-eyebrow">QUAN SÁT · THAY ĐỔI · HIỂU</p><h2>Mỗi nguồn, một vai trò.</h2><p>Thay nắng và tải. Theo mũi tên để xem điện được cấp, lưu trữ hay trao đổi với lưới.</p></div>
        <p class="energy-design-warning" id="energyDesignWarning" role="status" hidden></p>
        <div class="energy-panel-tabs" role="tablist" aria-label="Nội dung trình bày"><button id="energyTabFlow" type="button" role="tab" aria-selected="true" aria-controls="energyFlowPanel" tabindex="0">Vận hành</button><button id="energyTabDevice" type="button" role="tab" aria-selected="false" aria-controls="energyDevicePanel" tabindex="-1">Thiết bị & sơ đồ</button></div>
        <div class="energy-metrics" aria-label="Công suất tức thời quy đổi AC">
          <div data-color="pv"><span>PV hữu ích</span><b id="energyPv">0,0 kW</b></div><div data-color="load"><span>Tải được cấp</span><b id="energyLoad">0,0 kW</b></div>
          <div data-color="battery"><span id="energyBatteryLabel">Lưu trữ</span><b id="energyBattery">0,0 kW</b></div><div data-color="grid"><span id="energyGridLabel">Điện lưới</span><b id="energyGrid">0,0 kW</b></div>
        </div>
        <section class="energy-appliances" aria-label="Thiết bị minh họa trong nhà"><div class="energy-appliance-heading"><b>Điện vào từng thiết bị</b><span>Minh họa theo tổng tải</span></div><ul>${HOUSE_LOADS.map(item=>`<li data-house-device="${item.id}"><i aria-hidden="true"></i><span>${item.name}</span><b>Chưa cấp</b></li>`).join('')}</ul></section>
        <section class="energy-tab-panel" id="energyFlowPanel" role="tabpanel" aria-labelledby="energyTabFlow"><div class="energy-controls">
          <details class="energy-model-picker"><summary>Model 3D <span id="energyModelSummary"></span></summary><label class="energy-label" for="energyEquipmentInput">Inverter / hệ tích hợp</label><select id="energyEquipmentInput">${inverterEquipment.map(item=>`<option value="${item.id}">${item.name}</option>`).join('')}</select><label class="energy-label" for="energyBatteryModelInput">Pin lưu trữ</label><select id="energyBatteryModelInput"><option value="none">Không lắp pin lưu trữ</option><option value="solax-ld160">SolaX LD160 · 16 kWh</option><option value="sigen-neo-bat">Sigen NEO · BAT (chưa chọn kWh)</option><option value="generic">Khối pin minh họa</option></select><p id="energyBatteryModelHint"></p><label class="energy-label" for="energyPanelModelInput">Tấm pin trên mái</label><select id="energyPanelModelInput"><option value="current">Theo thiết kế hiện có</option>${panelEquipment.map(item=>`<option value="${item.id}">${item.name}</option>`).join('')}</select><button type="button" class="energy-apply-panel" id="energyApplyPanel" disabled>Áp dụng tấm pin vào thiết kế</button><p id="energyPanelModelHint">Áp dụng tấm pin sẽ cập nhật model, Wp và Voc/Vmp; có thể Hoàn tác khi về thiết kế.</p><p>Inverter và pin dùng kích thước thật, cùng đơn vị mét với nhà. Giới hạn công suất ví dụ đặt riêng ở phần Giả định.</p></details>
          <p class="energy-model-status" id="energyModelStatus" role="status" aria-live="polite"></p>
          <label class="energy-label" for="energyTopology">Cấu hình minh họa</label><select id="energyTopology"><option value="hybrid">Hybrid có ngõ dự phòng EPS</option><option value="grid">Inverter chỉ hòa lưới</option></select>
          <span class="energy-label" id="energyWeatherLabel">Thời tiết</span><div class="energy-segment" role="group" aria-labelledby="energyWeatherLabel"><button type="button" data-energy-weather="sun">${icon('sun')}Nắng</button><button type="button" data-energy-weather="cloud">${icon('cloud')}Mây</button><button type="button" data-energy-weather="rain">${icon('rain')}Mưa</button><button type="button" data-energy-weather="night">${icon('moon')}Đêm</button></div>
          <div class="energy-range-heading"><label for="energyLoadInput">Tải đang xét</label><output id="energyLoadValue" for="energyLoadInput"></output></div><input id="energyLoadInput" type="range" min="0" max="12" step="0.1" value="1.2">
          <div id="energyBatteryControls"><label class="energy-switch-row"><span>Sử dụng lưu trữ</span><input id="energyBatteryEnabled" type="checkbox" checked></label><div class="energy-range-heading"><label for="energySocInput">Mức lưu trữ (SOC)</label><output id="energySocValue" for="energySocInput"></output></div><input id="energySocInput" type="range" min="0" max="100" step="5" value="55"></div>
          <label class="energy-switch-row"><span>Điện lưới đang có</span><input id="energyGridInput" type="checkbox" checked></label>
          <label class="energy-switch-row"><span>Cho phép đưa điện dư ra lưới</span><input id="energyExportInput" type="checkbox" checked></label>
        </div>
        <section class="energy-explanation" id="energyExplanation" aria-live="polite" aria-atomic="true"><h3 id="energyExplanationTitle"></h3><p id="energyExplanationBody"></p></section>
        <div class="energy-empty" id="energyEmpty" hidden><button type="button" id="energyAddPanels">Về thiết kế để xếp pin</button></div>
        </section><section class="energy-tab-panel" id="energyDevicePanel" role="tabpanel" aria-labelledby="energyTabDevice" hidden>
        <section class="energy-inspector" aria-live="polite"><span class="energy-eyebrow">THIẾT BỊ ĐANG CHỌN</span><h3 id="energyNodeTitle"></h3><p id="energyNodeBody"></p><div class="energy-model-reference" id="energyModelReference" hidden><img id="energyModelPreview" alt="" width="96" height="104"><div><b id="energyModelName"></b><span id="energyModelDimensions"></span><a id="energyModelNote" target="_blank" rel="noopener">Nguồn & ghi chú model ↗</a></div></div></section>
        <section class="energy-diagram-card"><div class="energy-small-heading"><span>SƠ ĐỒ CHỨC NĂNG</span><span>kW quy đổi AC</span></div>${schematic()}<p class="energy-wiring-note">Vàng: DC PV · Tím: DC BAT qua bảo vệ riêng · Nét đứt: BMS · Xanh ngọc: EPS. Mỗi nét công suất đại diện một tuyến cáp. Sơ đồ chưa thể hiện PE, cực N, CT và thông số bảo vệ để thi công.</p></section></section>
        <details class="energy-assumptions"><summary>Giả định của mô phỏng</summary><p>Đây là minh họa công suất tức thời. Tải, nắng và lưu trữ là giá trị giả định, không phải thiết bị khảo sát hay kết quả đo.</p><div class="energy-assumption-grid"><label for="energyInverterLimit">Giới hạn inverter (kW)<input id="energyInverterLimit" type="number" min="0.5" max="100" step="0.5" value="5"></label><label for="energyBatteryLimit">Giới hạn sạc/xả (kW)<input id="energyBatteryLimit" type="number" min="0" max="50" step="0.5" value="3"></label></div><p>PV khả dụng = kWp đã xếp × hệ số nắng (nắng 0,90; mây/mưa 0,28; đêm 0). Mưa dùng cùng mức giả định với mây để so sánh; không phải dự báo thời tiết hay sản lượng. SOC giữ nguyên; dự phòng 20%. Hybrid giả định nhóm tải trong nhà dùng EPS, cách ly khỏi lưới khi mất điện. Chưa tính tổn hao, ba pha, công suất đỉnh hoặc thiết kế bảo vệ.</p><p>Tình huống và mở nhà giữ nguyên hồ sơ. Nút Áp dụng tấm pin là thao tác cập nhật model tấm vào thiết kế.</p></details>
      </aside>
    </div>`;
  document.body.append(dialog);
  const find = id => dialog.querySelector(`#${id}`);
  const tags = [...dialog.querySelectorAll('.energy-tag')];
  const stage = find('energyStage');
  const stageCaption = dialog.querySelector('.energy-stage-caption');
  const leaders = dialog.querySelector('.energy-leaders');
  const leaderElements = Object.fromEntries([...leaders.querySelectorAll('[data-energy-leader]')].map(el=>[el.dataset.energyLeader,{group:el,line:el.querySelector('line'),circle:el.querySelector('circle')}]));
  const canvas = api.renderer.domElement;

  function readSource() {
    const panels = api.state.strings.reduce((sum, string) => sum + api.placedPanels(string), 0);
    const watt = api.getPanelSpec().watt_wp;
    const electrical = api.stringElectricalCheck();
    const warnings = [
      ...electrical.overV.map(item => `Chuỗi ${item.id}: Voc lạnh ${item.v} V vượt MPPT ${api.state.mpptMax ?? 850} V.`),
      ...electrical.underV.map(item => `Chuỗi ${item.id}: Vmp nóng ${item.v} V dưới MPPT ${api.state.mpptMin ?? 150} V.`),
    ];
    return { panels, watt, kwp: panels * watt / 1000, warnings, spec:api.getPanelSpec() };
  }
  function valuesForNodes() {
    return { pv:kw(flow.pvKw), inverter:kw(flow.inverterToBusKw), bus:`AC ${kw(energyWiringState(flow).busKw)}`, main:kw(flow.servedLoadKw), load:kw(flow.servedLoadKw), battery: batteryModel==='none'?'Không lắp pin':config.topology==='grid'||!flow.config.batteryEnabled?'Không sử dụng':`${config.batterySoc}% · ${flow.batteryFlowKw>0?'sạc':flow.batteryFlowKw<0?'xả':'chờ'}`, grid:!config.gridAvailable?'Mất lưới':flow.gridImportKw>0?`Mua ${kw(flow.gridImportKw)}`:flow.gridExportKw>0?`Dư ${kw(flow.gridExportKw)}`:'Không trao đổi' };
  }
  function showPanel(panel) {
    const device=panel==='device';
    find('energyFlowPanel').hidden=device;find('energyDevicePanel').hidden=!device;
    find('energyTabFlow').setAttribute('aria-selected',String(!device));find('energyTabDevice').setAttribute('aria-selected',String(device));
    find('energyTabFlow').tabIndex=device?-1:0;find('energyTabDevice').tabIndex=device?0:-1;
    dialog.querySelector('.energy-panel').scrollTop=0;
  }
  function selectNode(key,reveal=false) {
    if (!nodeNames[key]) return;
    selectedNode = key;
    for (const el of dialog.querySelectorAll('[data-energy-node]')) el.setAttribute('aria-pressed',String(el.dataset.energyNode===key));
    find('energyNodeTitle').textContent = nodeNames[key];
    find('energyNodeBody').textContent = nodeCopy[key];
    const id=key==='pv'?loadedPanel:key==='inverter'?loadedInverter:key==='battery'?loadedBattery:null;
    const record=ENERGY_EQUIPMENT[id];
    find('energyModelReference').hidden=!record;
    if(record){
      const reference=energyEquipmentReference(id);
      find('energyModelPreview').src=reference.preview;find('energyModelPreview').alt=record.name;
      find('energyModelName').textContent=record.name;find('energyModelDimensions').textContent=record.size;
      find('energyModelNote').href=reference.note;
      find('energyNodeBody').textContent+=' '+record.note;
    }
    if(key==='battery'&&!loadedBattery)find('energyNodeBody').textContent+=batteryModel==='none'?' Cấu hình hiện tại không lắp pin; không có công suất sạc/xả.':' Hình lưu trữ này là minh họa chung, chưa chọn model và chưa xác nhận tương thích với SolaX.';
    if(reveal)showPanel('device');
  }
  function syncEquipmentStatus(){
    find('energyEquipmentInput').value=inverterModel;
    const sigen=inverterModel==='sigen-neo-ec',picker=find('energyBatteryModelInput');
    for(const option of picker.options)option.hidden=option.value!=='none'&&(sigen?option.value!=='sigen-neo-bat':option.value==='sigen-neo-bat');
    picker.value=batteryModel;
    find('energyBatteryModelHint').textContent=sigen?(batteryModel==='none'?'Sigen EC + chân đế, không có pin lưu trữ.':'Sigen EC + BAT + chân đế, ba model riêng; dung lượng BAT chưa chọn.'):batteryModel==='none'?'Không lắp pin; công suất sạc/xả bằng 0.':batteryModel==='solax-ld160'?'LD160: 16 kWh danh định · 356 × 953 × 289 mm. Chọn model giữ nguyên giả định công suất và SOC.':'Khối pin minh họa, chưa gắn model cụ thể.';
    find('energyModelSummary').textContent=`${ENERGY_EQUIPMENT[loadedInverter||inverterModel].short} · ${batteryModel==='none'?'Không pin':ENERGY_EQUIPMENT[loadedBattery||batteryModel]?.short||'Pin minh họa'} · ${ENERGY_EQUIPMENT[loadedPanel]?.short||source.spec?.model||'Theo thiết kế'}`;
    find('energyModelStatus').textContent=equipmentBusy?'Đang tải model 3D…':equipmentError||`Thư viện Nắng Kể Chuyện · ${loadedPanel?'đã nạp model tấm pin':'tấm pin giữ hình hiện có; chưa có GLB đúng mã'}`;
    find('energyModelStatus').dataset.tone=equipmentError?'warning':'normal';
    dialog.setAttribute('aria-busy',String(equipmentBusy));
    find('energySave').disabled=equipmentBusy;
  }
  async function refreshEquipment(){
    const ticket=++equipmentTicket,currentScene=scene;
    equipmentBusy=true;equipmentError='';syncEquipmentStatus();
    const panelId=matchingPanelEquipment(source.spec);
    try{
      if(!await currentScene.setEquipment(inverterModel,panelId,batteryModel)||ticket!==equipmentTicket||!active)return;
      loadedInverter=inverterModel;loadedPanel=panelId;loadedBattery=['generic','none'].includes(batteryModel)?null:batteryModel;
      nodeNames.inverter=ENERGY_EQUIPMENT[inverterModel].short;
      nodeNames.battery=batteryModel==='none'?'Không lắp pin':ENERGY_EQUIPMENT[loadedBattery]?.short||'Lưu trữ minh họa';
      nodeNames.pv=ENERGY_EQUIPMENT[panelId]?.short||'Tấm quang điện';
      for(const key of ['inverter','battery','pv']){
        dialog.querySelector(`.energy-tag[data-energy-node="${key}"]>span`).textContent=nodeNames[key];
        for(const node of dialog.querySelectorAll(`[data-energy-node="${key}"]`))node.setAttribute('aria-label',`Giải thích ${nodeNames[key]}`);
      }
      selectNode(selectedNode);lastProjectionSignature='';sync();
      try{localStorage.setItem('ve3d.energy.model.v1',inverterModel);localStorage.setItem('ve3d.energy.battery.v1',batteryModel);}catch{}
    }catch(error){
      if(ticket!==equipmentTicket||!active)return;
      equipmentError='Chưa tải được model 3D. Đang giữ hình hiện có; chọn lại để thử.';
      console.warn('Không tải được model thiết bị:',error);
      if(loadedInverter)inverterModel=loadedInverter;
      if(loadedInverter)batteryModel=loadedBattery||(loadedInverter==='sigen-neo-ec'?'none':'generic');
    }finally{if(ticket===equipmentTicket&&active){equipmentBusy=false;syncEquipmentStatus();}}
  }
  function syncMotionButton() {
    find('energyPause').innerHTML = `${icon(paused?'play':'pause')}<span>${paused?'Tiếp tục':'Tạm dừng'}</span>`;
    find('energyPause').setAttribute('aria-pressed',String(paused));
    find('energyPause').setAttribute('aria-label',paused?'Tiếp tục mũi tên chuyển động':'Tạm dừng mũi tên chuyển động');
  }
  function syncHouse(){
    const status=allocateHouseLoads(flow);
    find('energyHouseToggle').setAttribute('aria-pressed',String(houseOpen));
    find('energyHouseToggle').setAttribute('aria-label',houseOpen?'Đóng lại phần mái cắt':'Mở cắt mái để xem thiết bị ở đúng cao độ tường');
    find('energyHouseToggle').querySelector('span').textContent=houseOpen?'Đóng nhà':'Mở nhà';
    find('energyHousePower').textContent=`${status.poweredCount}/${status.total} thiết bị có điện`;
    find('energyHousePower').dataset.powered=String(status.poweredCount>0);
    dialog.dataset.houseOpen=String(houseOpen);
    for(const device of status.devices){
      const item=dialog.querySelector(`[data-house-device="${device.id}"]`);
      item.dataset.powered=String(device.powered);item.querySelector('b').textContent=device.powered?'Đang cấp':'Chưa cấp';
    }
  }
  function sync() {
    source = readSource();
    const physical=energyEquipmentSelection(inverterModel,batteryModel);
    flow = calculateEnergyFlow({ ...config, batteryEnabled:config.batteryEnabled&&physical.hasBattery, installedKwp:source.kwp });
    const description = describeEnergyFlow(flow);
    find('energySource').textContent = `${source.panels} tấm · ${new Intl.NumberFormat('vi-VN',{maximumFractionDigits:2}).format(source.kwp)} kWp`;
    find('energyDesignWarning').hidden = source.warnings.length === 0;
    find('energyDesignWarning').textContent = source.warnings.length ? `${source.warnings.join(' ')} Về thiết kế để kiểm tra điện chuỗi. Dòng năng lượng bên dưới chỉ minh họa theo tổng kWp.` : '';
    find('energyPv').textContent = kw(flow.pvKw);
    find('energyLoad').textContent = kw(flow.servedLoadKw);
    find('energyBattery').textContent = kw(Math.abs(flow.batteryFlowKw));
    find('energyBatteryLabel').textContent = !physical.hasBattery?'Không lắp pin':flow.batteryFlowKw>0?'Đang sạc':flow.batteryFlowKw<0?'Đang xả':'Lưu trữ chờ';
    find('energyGrid').textContent = kw(Math.abs(flow.gridFlowKw));
    find('energyGridLabel').textContent = !config.gridAvailable?'Lưới đã mất':flow.gridFlowKw<0?'Nhận từ lưới':flow.gridFlowKw>0?'Đưa ra lưới':'Điện lưới';
    find('energyTopology').value = config.topology;
    find('energyLoadInput').value = config.loadKw;
    find('energyLoadValue').textContent = kw(config.loadKw);
    find('energySocInput').value = config.batterySoc;
    find('energySocValue').textContent = `${config.batterySoc}%`;
    find('energyGridInput').checked = config.gridAvailable;
    find('energyExportInput').checked = config.allowExport;
    find('energyBatteryEnabled').checked = flow.config.batteryEnabled;
    find('energyBatteryEnabled').disabled = !physical.hasBattery;
    find('energySocInput').disabled = !flow.config.batteryEnabled;
    find('energyBatteryControls').hidden = config.topology==='grid';
    find('energyInverterLimit').value = config.inverterKw;
    find('energyBatteryLimit').value = config.batteryKw;
    find('energyExplanationTitle').textContent = description.title;
    find('energyExplanationBody').textContent = description.body;
    find('energyExplanation').dataset.tone = description.tone;
    find('energyEmpty').hidden = source.panels>0;
    dialog.dataset.weather = config.weather;
    find('energyWeatherStatus').textContent=ENERGY_WEATHER_LABELS[config.weather];
    dialog.dataset.paused = String(paused);
    for (const button of dialog.querySelectorAll('[data-energy-weather]')) button.setAttribute('aria-pressed',String(button.dataset.energyWeather===config.weather));
    for (const button of dialog.querySelectorAll('[data-energy-preset]')) button.setAttribute('aria-pressed',String(button.dataset.energyPreset===selectedPreset));
    const nodeValues = valuesForNodes();
    for (const [key,value] of Object.entries(nodeValues)) {
      dialog.querySelector(`[data-energy-tag-value="${key}"]`).textContent=value;
      dialog.querySelector(`[data-energy-diagram-value="${key}"]`).textContent=key==='battery'?(physical.hasBattery?`${config.batterySoc}%`:'Không pin'):key==='grid'?kw(Math.abs(flow.gridFlowKw)):value;
    }
    dialog.querySelector('[data-energy-diagram-value="dc"]').textContent=kw(flow.pvKw);
    const wiring=energyWiringState(flow),powers=wiring.powers;
    dialog.querySelector('[data-energy-diagram-value="eps"]').textContent=kw(flow.servedLoadKw);
    for(const key of ['eps','battery'])for(const el of dialog.querySelectorAll(`[data-energy-optional="${key}"]`))el.setAttribute('visibility',(key==='eps'?wiring.hybrid:wiring.visible.has('battery'))?'visible':'hidden');
    const epsNode=dialog.querySelector('.energy-diagram-node[data-energy-optional="eps"]');epsNode.tabIndex=wiring.hybrid?0:-1;epsNode.setAttribute('aria-hidden',String(!wiring.hybrid));
    for(const {id}of diagramEdges) {
      const line=dialog.querySelector(`[data-energy-wire="${id}"]`),power=powers[id];
      line.setAttribute('visibility',wiring.visible.has(id)?'visible':'hidden');
      line.setAttribute('opacity',Math.abs(power)>1e-8?'1':'0.25');
      line.removeAttribute('marker-start');line.removeAttribute('marker-end');
      if(power>1e-8)line.setAttribute('marker-end','url(#energyArrow)');
      if(power< -1e-8)line.setAttribute('marker-start','url(#energyArrow)');
    }
    scene?.update(flow);
    syncHouse();
    syncMotionButton();
  }
  function setConfig(patch, preset='') {
    config = {...config,...patch};
    selectedPreset = preset;
    sync();
  }
  function open() {
    if(active)return;
    active=true;
    lastProjectionSignature='';
    lastFocus=document.activeElement;
    placeholder=document.createComment('designer canvas returns here');
    wrap.before(placeholder);
    previousInert=hostApp.inert;
    originalOverflow=document.body.style.overflow;
    hostApp.inert=true;
    document.body.style.overflow='hidden';
    document.body.classList.add('energy-presenting');
    dialog.hidden=false;
    stage.prepend(wrap);
    source=readSource();
    loadedInverter=null;loadedPanel=null;loadedBattery=null;
    nodeNames.inverter='Inverter';nodeNames.battery='Lưu trữ minh họa';nodeNames.pv='Tấm quang điện';
    for(const key of ['inverter','battery','pv'])dialog.querySelector(`.energy-tag[data-energy-node="${key}"]>span`).textContent=nodeNames[key];
    scene=createEnergyScene(api,services);
    scene.setHouseOpen(houseOpen);
    showPanel('flow');
    selectNode(selectedNode);
    sync();
    find('energyPanelModelInput').value=matchingPanelEquipment(source.spec)||'current';
    find('energyApplyPanel').disabled=true;
    refreshEquipment();
    find('energyClose').focus();
  }
  function close() {
    if(!active)return;
    active=false;
    equipmentTicket++;equipmentBusy=false;
    scene?.dispose();scene=null;
    placeholder.replaceWith(wrap);placeholder=null;
    dialog.hidden=true;
    hostApp.inert=previousInert;
    document.body.classList.remove('energy-presenting');
    document.body.style.overflow=originalOverflow;
    services.resize();
    if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
  }
  function zoom(factor) {
    api.controls.dispatchEvent({type:'start'});
    const offset=api.camera.position.clone().sub(api.controls.target).multiplyScalar(factor);
    const length=offset.length();
    if(length>=api.controls.minDistance&&length<=api.controls.maxDistance)api.camera.position.copy(api.controls.target).add(offset);
    api.controls.update();
  }
  async function saveImage() {
    if(!active)return;
    const button=find('energySave');
    button.disabled=true;
    try {
    api.renderer.render(api.scene,api.camera);
    const image=document.createElement('canvas');
    const width=1600,pad=44,viewHeight=Math.round(width*canvas.height/canvas.width);
    image.width=width;image.height=viewHeight+250+(source.warnings.length?70:0);
    const ctx=image.getContext('2d');
    ctx.fillStyle='#f7faf3';ctx.fillRect(0,0,image.width,image.height);
    ctx.fillStyle='#243447';ctx.font='700 30px "Segoe UI",sans-serif';ctx.fillText('VE3D · Dòng năng lượng',pad,48);
    ctx.font='18px "Segoe UI",sans-serif';ctx.fillText(find('energySource').textContent+' · '+({sun:'Nắng',cloud:'Mây',rain:'Mưa',night:'Ban đêm'}[config.weather])+' · '+(config.gridAvailable?'Có điện lưới':'Mất điện lưới')+' · '+(ENERGY_EQUIPMENT[loadedInverter]?.name||'Inverter minh họa')+' · '+(ENERGY_EQUIPMENT[loadedPanel]?.model||source.spec.model),pad,80);
    ctx.drawImage(canvas,0,106,width,viewHeight);
    const canvasRect=canvas.getBoundingClientRect(),ratio=width/canvasRect.width;
    const nodeValues=valuesForNodes();
    for(const tag of tags){
      if(getComputedStyle(tag).visibility==='hidden')continue;
      const r=tag.getBoundingClientRect(),key=tag.dataset.energyNode;
      const x=(r.left-canvasRect.left)*ratio,y=106+(r.top-canvasRect.top)*ratio,w=r.width*ratio,h=r.height*ratio;
      const anchor=scene.project(key),ax=(anchor.x+1)/2*width,ay=106+(1-anchor.y)/2*viewHeight;
      ctx.strokeStyle='#6a8075';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x+w/2,y+h);ctx.lineTo(ax,ay);ctx.stroke();
      ctx.fillStyle=key===selectedNode?'#e9f5e7':'#fffcf3';ctx.beginPath();ctx.roundRect(x,y,w,h,5*ratio);ctx.fill();ctx.stroke();
      ctx.fillStyle='#364e57';ctx.textAlign='center';ctx.font=`600 ${10*ratio}px "Segoe UI",sans-serif`;ctx.fillText(nodeNames[key],x+w/2,y+h*.4);ctx.font=`700 ${11*ratio}px "Segoe UI",sans-serif`;ctx.fillText(nodeValues[key],x+w/2,y+h*.76);
    }
    ctx.textAlign='left';ctx.fillStyle='#243447';ctx.font='700 22px "Segoe UI",sans-serif';
    ctx.fillText(describeEnergyFlow(flow).title,pad,viewHeight+145);
    ctx.font='19px "Segoe UI",sans-serif';
    ctx.fillText(`PV ${kw(flow.pvKw)}    Tải ${kw(flow.servedLoadKw)}    ${find('energyBatteryLabel').textContent} ${kw(Math.abs(flow.batteryFlowKw))}    ${find('energyGridLabel').textContent} ${kw(Math.abs(flow.gridFlowKw))}`,pad,viewHeight+180);
    ctx.font='16px "Segoe UI",sans-serif';ctx.fillText((houseOpen?'Nhà mở · ':'Nhà đóng · ')+find('energyHousePower').textContent+' · Phân bổ tải minh họa · Không thay thế hồ sơ thiết kế.',pad,viewHeight+218);
    if(source.warnings.length){
      ctx.fillStyle='#974c21';ctx.font='17px "Segoe UI",sans-serif';
      const words=('Cảnh báo thiết kế: '+source.warnings.join(' ')).split(' ');let line='',y=viewHeight+250;
      for(const word of words){const next=line+word+' ';if(ctx.measureText(next).width>width-pad*2&&line){ctx.fillText(line,pad,y);line=word+' ';y+=23;}else line=next;}
      if(line)ctx.fillText(line,pad,y);
    }
    const blob=await new Promise((resolve,reject)=>image.toBlob(value=>value?resolve(value):reject(new Error('Không tạo được ảnh PNG.')),'image/png'));
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.download=`ve3d-dong-nang-luong-${Date.now()}.png`;link.href=url;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
    } catch(error) {
      console.warn('Không xuất được ảnh trình bày:',error);
      button.setAttribute('aria-label','Chưa xuất được ảnh. Bấm để thử lại.');
    } finally {
      button.disabled=equipmentBusy;
    }
  }

  launch.addEventListener('click',open);
  find('energyClose').addEventListener('click',close);
  find('energyAddPanels').addEventListener('click',()=>{close();document.getElementById('autoBtn')?.focus();});
  dialog.addEventListener('click',event=>{
    const node=event.target.closest('[data-energy-node]');if(node)selectNode(node.dataset.energyNode,true);
    const preset=event.target.closest('[data-energy-preset]');if(preset){const selected=ENERGY_PRESETS.find(item=>item.id===preset.dataset.energyPreset);setConfig(selected.values,selected.id);}
    const weather=event.target.closest('[data-energy-weather]');if(weather)setConfig({weather:weather.dataset.energyWeather});
  });
  dialog.addEventListener('keydown',event=>{
    if(!active)return;
    const node=event.target.closest('.energy-diagram-node');
    if(node&&['Enter',' '].includes(event.key)){event.preventDefault();selectNode(node.dataset.energyNode,true);}
    if(event.target.matches('.energy-panel-tabs [role=tab]')&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
      event.preventDefault();const device=event.key==='End'||(event.key!=='Home'&&event.target.id==='energyTabFlow');showPanel(device?'device':'flow');find(device?'energyTabDevice':'energyTabFlow').focus();
    }
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
    if(event.key==='Tab'){
      const focusable=[...dialog.querySelectorAll('button:not(:disabled),select,input:not(:disabled),summary,[tabindex="0"]')].filter(el=>el.getClientRects().length);
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  find('energyTopology').addEventListener('change',event=>setConfig({topology:event.target.value}));
  find('energyLoadInput').addEventListener('input',event=>setConfig({loadKw:Number(event.target.value)}));
  find('energySocInput').addEventListener('input',event=>setConfig({batterySoc:Number(event.target.value)}));
  find('energyGridInput').addEventListener('change',event=>setConfig({gridAvailable:event.target.checked}));
  find('energyExportInput').addEventListener('change',event=>setConfig({allowExport:event.target.checked}));
  find('energyBatteryEnabled').addEventListener('change',event=>setConfig({batteryEnabled:event.target.checked}));
  for(const [id,key,min,max]of [['energyInverterLimit','inverterKw',0.5,100],['energyBatteryLimit','batteryKw',0,50]])find(id).addEventListener('change',event=>{
    const value=event.target.valueAsNumber;
    if(Number.isFinite(value)&&value>=min&&value<=max){event.target.removeAttribute('aria-invalid');setConfig({[key]:value});}
    else{event.target.setAttribute('aria-invalid','true');event.target.reportValidity();}
  });
  find('energyPause').addEventListener('click',()=>{paused=!paused;syncMotionButton();});
  find('energyFit').addEventListener('click',()=>scene?.fit());
  find('energyZoomIn').addEventListener('click',()=>zoom(0.85));
  find('energyZoomOut').addEventListener('click',()=>zoom(1.18));
  find('energyRotate').addEventListener('click',()=>{
    api.controls.dispatchEvent({type:'start'});
    const offset=api.camera.position.clone().sub(api.controls.target);offset.applyAxisAngle(new api.THREE.Vector3(0,1,0),Math.PI/6);
    api.camera.position.copy(api.controls.target).add(offset);api.controls.update();
  });
  find('energySave').addEventListener('click',saveImage);
  find('energyHouseToggle').addEventListener('click',()=>{houseOpen=!houseOpen;scene?.setHouseOpen(houseOpen);lastProjectionSignature='';syncHouse();});
  find('energyTabFlow').addEventListener('click',()=>showPanel('flow'));
  find('energyTabDevice').addEventListener('click',()=>showPanel('device'));
  find('energyEquipmentInput').addEventListener('change',event=>{const next=energyEquipmentSelection(event.target.value,batteryModel);inverterModel=next.inverterId;batteryModel=next.batteryId;refreshEquipment();});
  find('energyBatteryModelInput').addEventListener('change',event=>{batteryModel=energyEquipmentSelection(inverterModel,event.target.value).batteryId;refreshEquipment();});
  find('energyPanelModelInput').addEventListener('change',event=>{
    find('energyApplyPanel').disabled=event.target.value==='current'||event.target.value===matchingPanelEquipment(source.spec);
  });
  find('energyApplyPanel').addEventListener('click',async()=>{
    const id=find('energyPanelModelInput').value;
    if(!ENERGY_EQUIPMENT[id]||id===matchingPanelEquipment(source.spec))return;
    close();try{await services.applyPanelSpecification(equipmentPanelSpec(id));}catch(error){api.notify(error.message,'warn');}open();
  });
  window.addEventListener('resize',()=>{if(active){services.resize();scene?.fit();lastProjectionSignature='';}});
  media.addEventListener('change',event=>{if(event.matches){paused=true;syncMotionButton();}});
  let pointerDown=null;
  canvas.addEventListener('pointerdown',event=>{if(active)pointerDown={x:event.clientX,y:event.clientY};});
  canvas.addEventListener('pointerup',event=>{
    if(!active||!pointerDown)return;
    const movement=Math.hypot(event.clientX-pointerDown.x,event.clientY-pointerDown.y);pointerDown=null;
    if(movement<7){const key=scene?.pick(event.clientX,event.clientY);if(key)selectNode(key,true);}
  });
  function tick(time) {
    if(!active||!scene)return;
    scene.tick(time,!paused);
    const rect=canvas.getBoundingClientRect();
    const anchors=tags.map(tag=>{
      const p=scene.project(tag.dataset.energyNode);
      return {key:tag.dataset.energyNode,tag,x:(p.x+1)/2*rect.width,y:(1-p.y)/2*rect.height-14,anchorX:(p.x+1)/2*rect.width,anchorY:(1-p.y)/2*rect.height,visible:p.visible&&(tag.dataset.energyNode!=='battery'||batteryModel!=='none'),width:tag.offsetWidth||90,height:tag.offsetHeight||44};
    });
    const signature=`${rect.width},${rect.height}:`+anchors.map(p=>`${Math.round(p.x)},${Math.round(p.y)},${p.width},${p.height},${p.visible}`).join(';');
    if(signature!==lastProjectionSignature){
      lastProjectionSignature=signature;
      leaders.setAttribute('viewBox',`0 0 ${rect.width} ${rect.height}`);
      const footer=matchMedia('(max-width:760px),(max-height:520px)').matches;
      const layout=placeEnergyTags(anchors,rect.width,rect.height,{top:footer?36:54,bottom:footer?12:78});
      for(const item of layout){
        item.tag.style.visibility=item.visible?'visible':'hidden';
        item.tag.style.left=`${item.x}px`;item.tag.style.top=`${item.y}px`;
        const leader=leaderElements[item.key];leader.group.style.visibility=item.visible?'visible':'hidden';
        leader.line.setAttribute('x1',item.x);leader.line.setAttribute('y1',item.y);leader.line.setAttribute('x2',item.anchorX);leader.line.setAttribute('y2',item.anchorY);
        leader.circle.setAttribute('cx',item.anchorX);leader.circle.setAttribute('cy',item.anchorY);
      }
    }
    stageCaption.dataset.paused=String(paused);
  }
  return {open,close,tick,get active(){return active;},snapshot:()=>({active,paused,houseOpen,house:scene?.houseSnapshot(),source:{...source},config:{...config},flow,selectedNode,sceneObjects:scene?.group.children.length??0})};
}
