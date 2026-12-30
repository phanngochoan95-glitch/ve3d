// Educational, steady-state power balance at an AC-equivalent bus (kW).
// Irradiance, load, inverter and battery limits are scenario assumptions, not
// surveyed equipment or an hourly energy/yield simulation. SOC does not advance.
// Rain reuses the cloudy scenario factor; the illustration is not a forecast.
export const ENERGY_WEATHER = Object.freeze({ sun: 0.9, cloud: 0.28, rain: 0.28, night: 0 });
export const ENERGY_PRESETS = Object.freeze([
  { id: 'sunny', label: 'Nắng, tải nhẹ', short: 'Nắng', description: 'Dùng điện mặt trời, sạc phần dư rồi mới đưa ra lưới.', values: { weather: 'sun', loadKw: 1.2, batterySoc: 55, gridAvailable: true, topology: 'hybrid', batteryEnabled: true } },
  { id: 'cloudy', label: 'Mây, tải cao', short: 'Mây', description: 'Khi PV không đủ, xem ắc quy và lưới bù phần còn thiếu.', values: { weather: 'cloud', loadKw: 5, batterySoc: 55, gridAvailable: true, topology: 'hybrid', batteryEnabled: true } },
  { id: 'rainy', label: 'Mưa, tải cao', short: 'Mưa', description: 'Hiện trời mưa; giữ cùng mức nắng giả định với tình huống nhiều mây.', values: { weather: 'rain', loadKw: 5, batterySoc: 55, gridAvailable: true, topology: 'hybrid', batteryEnabled: true } },
  { id: 'night', label: 'Đêm & lưu trữ', short: 'Đêm', description: 'Không còn nắng. Năng lượng đến từ đâu?', values: { weather: 'night', loadKw: 2.5, batterySoc: 65, gridAvailable: true, topology: 'hybrid', batteryEnabled: true } },
  { id: 'outage', label: 'Mất điện lưới', short: 'Mất điện', description: 'So sánh Hybrid có EPS với inverter chỉ hòa lưới.', values: { weather: 'sun', loadKw: 3.5, batterySoc: 65, gridAvailable: false, topology: 'hybrid', batteryEnabled: true } },
]);

const finite = (value, fallback) => typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const clean = value => Math.abs(value) < 1e-9 ? 0 : value;

export function calculateEnergyFlow(input = {}) {
  const config = {
    installedKwp: clamp(finite(input.installedKwp, 0), 0, 1000),
    inverterKw: clamp(finite(input.inverterKw, 5), 0.1, 1000),
    loadKw: clamp(finite(input.loadKw, 2.5), 0, 1000),
    weather: Object.hasOwn(ENERGY_WEATHER, input.weather) ? input.weather : 'sun',
    nightRain: input.weather === 'night' && input.nightRain === true,
    topology: input.topology === 'grid' ? 'grid' : 'hybrid',
    gridAvailable: input.gridAvailable !== false,
    allowExport: input.allowExport !== false,
    batteryEnabled: input.batteryEnabled !== false,
    batterySoc: clamp(finite(input.batterySoc, 60), 0, 100),
    reserveSoc: clamp(finite(input.reserveSoc, 20), 0, 100),
    batteryKw: clamp(finite(input.batteryKw, 3), 0, 1000),
  };
  const availablePvKw = config.installedKwp * ENERGY_WEATHER[config.weather];
  const hybridBattery = config.topology === 'hybrid' && config.batteryEnabled;
  const batteryReady = hybridBattery && config.batterySoc > config.reserveSoc;
  // This illustrative hybrid explicitly assumes a working EPS/backup output.
  // A grid-tied inverter must stop during an outage, even in full sunshine.
  const inverterRunning = config.gridAvailable || (hybridBattery && (availablePvKw > 0 || batteryReady));
  const limitedPvKw = inverterRunning ? Math.min(availablePvKw, config.inverterKw) : 0;
  const pvToLoadKw = Math.min(limitedPvKw, config.loadKw);
  const surplusKw = Math.max(0, limitedPvKw - pvToLoadKw);
  const deficitKw = Math.max(0, config.loadKw - pvToLoadKw);
  const batteryChargeKw = hybridBattery && config.batterySoc < 100 ? Math.min(surplusKw, config.batteryKw) : 0;
  const batteryDischargeKw = batteryReady && inverterRunning
    ? Math.min(deficitKw, config.batteryKw, Math.max(0, config.inverterKw - pvToLoadKw)) : 0;
  const gridImportKw = config.gridAvailable ? Math.max(0, deficitKw - batteryDischargeKw) : 0;
  const gridExportKw = config.gridAvailable && config.allowExport ? Math.max(0, surplusKw - batteryChargeKw) : 0;
  const pvKw = clean(pvToLoadKw + batteryChargeKw + gridExportKw);
  const servedLoadKw = clean(pvToLoadKw + batteryDischargeKw + gridImportKw);
  const unservedLoadKw = clean(Math.max(0, config.loadKw - servedLoadKw));
  const curtailedPvKw = clean(Math.max(0, availablePvKw - pvKw));
  const inverterToBusKw = clean(pvKw - batteryChargeKw + batteryDischargeKw);
  let status = 'self-powered';
  if (!config.gridAvailable && config.topology === 'grid') status = 'anti-islanding';
  else if (unservedLoadKw > 1e-8) status = 'shortfall';
  else if (gridImportKw > 1e-8) status = 'importing';
  else if (gridExportKw > 1e-8) status = 'exporting';
  else if (batteryChargeKw > 1e-8) status = 'charging';
  else if (batteryDischargeKw > 1e-8) status = 'battery';
  return Object.freeze({
    config: Object.freeze(config), availablePvKw, pvKw, pvToLoadKw, batteryChargeKw,
    batteryDischargeKw, gridImportKw, gridExportKw, servedLoadKw, unservedLoadKw,
    curtailedPvKw, inverterToBusKw, inverterRunning, status,
    // Positive battery flow charges; positive grid flow exports.
    batteryFlowKw: clean(batteryChargeKw - batteryDischargeKw),
    gridFlowKw: clean(gridExportKw - gridImportKw),
    balanceErrorKw: clean(pvKw + batteryDischargeKw + gridImportKw - servedLoadKw - batteryChargeKw - gridExportKw),
  });
}

export const formatEnergyKw = value => `${new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)} kW`;

export function describeEnergyFlow(flow) {
  const f = formatEnergyKw;
  if (flow.status === 'anti-islanding') return {
    title: flow.availablePvKw > 0 ? 'Có nắng, nhưng hệ hòa lưới vẫn ngắt.' : 'Mất lưới, inverter hòa lưới đã ngắt.', tone: 'warning',
    body: 'Khi mất lưới, inverter chỉ hòa lưới dừng để chống phát điện vào lưới đã mất điện. Muốn cấp điện dự phòng cần hệ hỗ trợ EPS/backup và cấu hình tải phù hợp.',
  };
  if (flow.config.installedKwp === 0 && flow.config.gridAvailable && !flow.batteryDischargeKw) return {
    title: 'Mái này chưa có tấm pin hoạt động.', tone: 'neutral',
    body: 'Quay về thiết kế để xếp pin. Công suất PV trong phần trình bày luôn lấy từ số tấm thực sự đã đặt, không dùng công suất mẫu.',
  };
  const parts = [];
  if(flow.config.weather==='rain')parts.push('Trời mưa trong cảnh minh họa; mức PV giả định bằng tình huống nhiều mây.');
  if (flow.config.weather === 'night') parts.push(flow.config.nightRain?'Mưa đêm, PV không phát điện.':'Ban đêm, PV không phát điện.');
  else parts.push(`PV đang cấp ${f(flow.pvKw)} hữu ích.`);
  if (flow.batteryChargeKw > 0) parts.push(`Sạc lưu trữ ${f(flow.batteryChargeKw)}.`);
  if (flow.batteryDischargeKw > 0) parts.push(`Lưu trữ cấp ${f(flow.batteryDischargeKw)}.`);
  if (flow.gridImportKw > 0) parts.push(`Lưới bù ${f(flow.gridImportKw)}.`);
  if (flow.gridExportKw > 0) parts.push(`Đưa phần dư ${f(flow.gridExportKw)} ra lưới.`);
  if (flow.unservedLoadKw > 0) parts.push(`Còn thiếu ${f(flow.unservedLoadKw)} cho tải đang xét.`);
  if (flow.curtailedPvKw > 0.05) parts.push(`Giảm phát ${f(flow.curtailedPvKw)} do giới hạn inverter, sạc hoặc phát dư.`);
  if (flow.config.batteryEnabled && flow.config.topology === 'hybrid' && flow.config.batterySoc <= flow.config.reserveSoc)
    parts.push(`Lưu trữ đã chạm mức dự phòng ${flow.config.reserveSoc}%, nên không xả thêm.`);
  const title = flow.unservedLoadKw > 0 ? 'Nguồn hiện tại chưa cấp đủ tải.'
    : !flow.config.gridAvailable ? flow.servedLoadKw ? 'Tải được cấp qua ngõ dự phòng EPS.' : 'Đang mất lưới, không có tải yêu cầu.'
      : flow.gridImportKw > 0 ? 'Lưới đang bù phần điện còn thiếu.'
        : flow.gridExportKw > 0 ? 'Điện dư đang được đưa ra lưới.'
          : flow.batteryChargeKw > 0 ? 'Điện mặt trời vừa cấp tải vừa sạc.'
            : flow.batteryDischargeKw > 0 ? 'Lưu trữ đang cấp điện cho tải.' : 'Nguồn hiện tại đáp ứng tải.';
  return { title, body: parts.join(' '), tone: flow.unservedLoadKw > 0 ? 'warning' : 'normal' };
}
