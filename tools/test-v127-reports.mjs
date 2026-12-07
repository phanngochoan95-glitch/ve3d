// Report regression: inspect the actual CSV Blob, populated print DOM, and canvas text.
// node tools/test-v127-reports.mjs [--root=SNAPSHOT] [--output=DIR]
import { createHarness } from './cdp-test-harness.mjs';
import { validShadingFixture } from './geometry-test-probe.mjs';

let harness;
const results = [];
const check = (name, pass, detail) => {
  results.push({ name, pass: !!pass, detail });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(detail));
};
const run = async (name, task) => {
  try { await task(); } catch (error) { check(name, false, { error: error.message }); }
};
try {
  harness = await createHarness({
    initScript: "try { localStorage.setItem('solar3d.tour_done_v1', '1'); } catch {}",
  });
  const { evalJs, send } = harness;
  const evaluate = (fn, ...args) => evalJs('(' + fn.toString() + ')(' + args.map(a => JSON.stringify(a)).join(',') + ')');
  const captureCSV = () => evaluate(async function () {
    const blobs = [], downloads = [];
    const originalCreate = URL.createObjectURL;
    const originalClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = function (blob) { blobs.push(blob); return originalCreate.call(URL, blob); };
    HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download, href: this.href }); };
    try {
      window.__solar.exportCSV();
      return { texts: await Promise.all(blobs.map(blob => blob.text())), downloads };
    } finally {
      URL.createObjectURL = originalCreate;
      HTMLAnchorElement.prototype.click = originalClick;
    }
  });
  const capturePDF = () => evaluate(function () {
    const originalPrint = window.print;
    let printed = 0;
    window.print = () => { printed++; };
    try {
      window.__solar.exportPDF();
      const text = id => document.getElementById(id).textContent;
      return { printed, monthly: text('pMonthlyYield'), shade: text('pShadingNote'),
        shadeDisplay: document.getElementById('pShadingRow').style.display,
        panels: text('pTotalPanels'), kwp: text('pTotalKw'), electrical: text('pElecCheck'),
        image: document.getElementById('printImg').src.startsWith('data:image/png;base64,') };
    } finally { window.print = originalPrint; }
  });
  const captureWatermark = kind => evaluate(function (kind) {
    const originalFillText = CanvasRenderingContext2D.prototype.fillText;
    const records = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      const value = String(text), metric = this.measureText(value), matrix = this.getTransform();
      const scale = Number.isFinite(maxWidth) && maxWidth > 0 && metric.width > maxWidth ? maxWidth / metric.width : 1;
      const left = x - metric.actualBoundingBoxLeft * scale;
      const right = x + metric.actualBoundingBoxRight * scale;
      const top = y - metric.actualBoundingBoxAscent, bottom = y + metric.actualBoundingBoxDescent;
      const corners = [[left, top], [right, top], [right, bottom], [left, bottom]]
        .map(([px, py]) => ({ x: matrix.a * px + matrix.c * py + matrix.e, y: matrix.b * px + matrix.d * py + matrix.f }));
      records.push({ text: value, width: this.canvas.width, height: this.canvas.height,
        left: Math.min(...corners.map(p => p.x)), right: Math.max(...corners.map(p => p.x)),
        top: Math.min(...corners.map(p => p.y)), bottom: Math.max(...corners.map(p => p.y)) });
      return originalFillText.apply(this, arguments);
    };
    try {
      const S = window.__solar;
      const dataUrl = kind === 'plan' ? S.renderPlanCanvas().toDataURL('image/png')
        : S.captureSnapshotForView('current', 'REPORT');
      const start = records.findIndex(r => r.text.startsWith(kind === 'plan' ? 'BẢN VẼ' : 'REPORT'));
      const watermark = start < 0 ? [] : records.slice(start);
      return { dataUrl, watermark, width: S.renderer.domElement.width, height: S.renderer.domElement.height };
    } finally { CanvasRenderingContext2D.prototype.fillText = originalFillText; }
  }, kind);
  const fixture = await evalJs(validShadingFixture);
  const facts = await evaluate(function () {
    const f = window.__solar.buildReportFacts();
    return { panels: f.panels, kwp: f.kwp, gross: f.grossMonthlyKwh, shade: f.shadePct,
      solar: f.solarFactor, bifacial: f.bifacialPct };
  });
  check('R1 valid fixture has one placed, shaded panel with no layout warning',
    fixture.active === 1 && fixture.warnings.length === 0 && facts.panels === 1 && facts.shade > 0, { fixture, facts });
  const monthly = facts.gross.toLocaleString('vi-VN');
  check('R2 reported monthly energy remains gross before the winter-solstice shade indicator',
    facts.gross === Math.round(facts.kwp * 4 * facts.solar * (1 + facts.bifacial / 100) * 30)
      && facts.gross !== Math.round(facts.gross * (1 - facts.shade / 100)), facts);

  await run('CSV actual export', async () => {
    const csv = await captureCSV();
    const text = csv.texts[0] || '';
    const yieldRow = text.split(/\r?\n/).find(row => row.includes('Sản lượng dự kiến')) || '';
    const shadeRow = text.split(/\r?\n/).find(row => row.includes('Suy hao che bóng')) || '';
    check('C1 CSV produces exactly one CSV Blob and download intent without opening it',
      csv.texts.length === 1 && csv.downloads.length === 1 && csv.downloads[0].name.endsWith('.csv'), { downloads: csv.downloads.map(d => d.name), blobs: csv.texts.length });
    check('C2 CSV yield row explicitly labels gross and matches the facts value',
      yieldRow.includes('TRƯỚC che bóng') && yieldRow.includes(facts.gross + ' kWh/tháng'), { yieldRow, gross: facts.gross });
    check('C3 CSV shade is an indicator explicitly not deducted from energy',
      shadeRow.includes('chỉ báo') && shadeRow.includes('~' + facts.shade + '%') && shadeRow.includes('CHƯA trừ vào sản lượng'), { shadeRow });
    await harness.artifact('reports-v127.csv', text);
  });
  await run('PDF prepared print output', async () => {
    const pdf = await capturePDF();
    check('P1 PDF action prepares a real snapshot and prints once with the actual panel count',
      pdf.printed === 1 && pdf.image && pdf.panels === facts.panels + ' tấm', pdf);
    check('P2 PDF monthly row labels before-shade energy and matches the facts value',
      pdf.monthly.includes('trước che bóng') && pdf.monthly.includes('≈ ' + monthly + ' kWh/tháng'), { monthly: pdf.monthly, gross: facts.gross });
    check('P3 PDF shade indicator remains visible and explicitly not deducted',
      pdf.shadeDisplay !== 'none' && pdf.shade.includes('~' + facts.shade + '%') && pdf.shade.includes('đông chí') && pdf.shade.includes('chưa trừ vào sản lượng'), pdf);
  });
  const verifyWatermark = async (viewport, kind) => {
    const image = await captureWatermark(kind);
    const joined = image.watermark.map(r => r.text).join(' ').replace(/\s+/g, ' ');
    const clipped = image.watermark.filter(r => ![r.left, r.right, r.top, r.bottom].every(Number.isFinite)
      || r.left < -0.75 || r.right > r.width + 0.75 || r.top < -0.75 || r.bottom > r.height + 0.75);
    check('W1 ' + viewport + ' ' + kind + ' renders a real image with gross-energy watermark',
      /^data:image\/(jpeg|png);base64,/.test(image.dataUrl) && image.dataUrl.length > 2000 && image.watermark.length > 4
      && joined.includes('trước che bóng') && joined.includes('≈ ' + monthly + ' kWh/tháng'),
    { width: image.width, height: image.height, text: joined });
    check('W2 ' + viewport + ' ' + kind + ' watermark text stays inside the image canvas',
      image.watermark.length > 4 && clipped.length === 0,
    { width: image.width, height: image.height, clipped });
    const extension = kind === 'plan' ? 'png' : 'jpg';
    await harness.artifact('watermark-v127-' + viewport + '-' + kind + '.' + extension, Buffer.from(image.dataUrl.split(',')[1], 'base64'));
  };
  await run('Desktop snapshot watermark', () => verifyWatermark('desktop', 'snapshot'));
  await run('Desktop plan watermark', () => verifyWatermark('desktop', 'plan'));
  await run('Mobile watermarks', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await evalJs('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    await verifyWatermark('mobile390', 'snapshot');
    await verifyWatermark('mobile390', 'plan');
    await harness.shot('reports-v127-mobile.png');
  });
  await run('Payload gross and shade values', async () => {
    const payload = await evaluate(function () {
      const p = window.__solar.prepareBaoGiaPayload();
      return { panels: p.panels, gross: p.preShadeMonthlyKwh, shade: p.shadingLossPct,
        mount: p.mount, roles: p.snapshots.map(s => s.id),
        snapshots: p.snapshots.length, validImages: p.snapshots.every(s => /^data:image\//.test(s.dataUrl)), geometryValid: p.geometryValid };
    });
    const requiredRoles = ['snap_iso', 'snap_top', 'snap_front', 'snap_plan'];
    if (payload.mount === 'khungsat') requiredRoles.push('snap_detail');
    check('B1 VCC payload preserves separate gross energy, shade indicator and valid snapshots',
      payload.geometryValid && payload.panels === facts.panels && payload.gross === facts.gross && payload.shade === facts.shade
      && payload.snapshots === requiredRoles.length && requiredRoles.every(role => payload.roles.includes(role)) && payload.validImages, payload);
  });
  await run('Removing shade clears output without changing gross energy', async () => {
    const next = await evaluate(function () {
      const S = window.__solar;
      S.applyState({ ...S.collectState(), showTumThang: false, showBonNuoc: false, showTuongBao: false });
      S.buildHouse(); S.refreshAll();
      const f = S.buildReportFacts();
      return { shade: f.shadePct, gross: f.grossMonthlyKwh };
    });
    const csv = await captureCSV(), pdf = await capturePDF();
    const shadeRow = csv.texts[0]?.split(/\r?\n/).find(row => row.includes('Suy hao che bóng')) || '';
    check('Z1 obstacle removal leaves gross energy unchanged and clears shade indicator',
      next.gross === facts.gross && next.shade === 0, { previous: facts, next });
    check('Z2 CSV and print DOM clear obsolete shading after obstacle removal',
      shadeRow.includes('Không có vật cản') && pdf.shadeDisplay === 'none'
      && pdf.monthly.includes('≈ ' + monthly + ' kWh/tháng'), { shadeRow, pdf });
  });
  check('E1 no uncaught browser errors during report generation', harness.runtimeErrors.length === 0, harness.runtimeErrors);
  await harness.artifact('v127-report-results.json', JSON.stringify(results, null, 2));
  console.log('V127 reports: ' + results.filter(r => r.pass).length + '/' + results.length + ' PASS');
  if (results.some(r => !r.pass)) process.exitCode = 1;
} catch (error) {
  console.error('TEST ERROR:', error.stack || error);
  process.exitCode = 1;
} finally { await harness?.cleanup(); }
