// Nhịp A (28/11/2026): nhất quán UI ↔ tính toán ↔ xuất liệu sau các sửa CALC-1/STATE-1/GEOM-1/GEOM-2/A11Y.
// Chạy: node tools/test-consistency-v127.mjs  (port động + profile Chrome riêng)
import { createHarness } from './cdp-test-harness.mjs';
import { validShadingFixture } from './geometry-test-probe.mjs';

let harness, failed = false;
try {
  harness = await createHarness();
  const { evalJs, evalJson } = harness;
  let pass = 0; const results = [];
  const check = (name, ok, detail = '') => {
    results.push((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : ''));
    if (ok) pass++; else failed = true;
  };

  // ===== S1/S2: checkbox Setback phải khớp state ngay lúc boot =====
  const s1 = await evalJson(`JSON.stringify({
    checked: document.getElementById('setbackCheck').checked,
    state: window.__solar.state.showSetback,
    meta: document.querySelector('meta[name="viewport"]').content
  })`);
  check('S1 boot: checkbox Setback ↔ state (mặc định TẮT)', s1.checked === false && s1.state === false, JSON.stringify(s1));
  check('S1b viewport không chặn zoom (WCAG 1.4.4)', !s1.meta.includes('maximum-scale') && !s1.meta.includes('user-scalable'), s1.meta);
  await evalJs(`(function(){ const c = document.getElementById('setbackCheck'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const s2 = await evalJs('window.__solar.state.showSetback === true');
  check('S2 bật checkbox → state.showSetback true', s2);
  await evalJs(`(function(){ const c = document.getElementById('setbackCheck'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); })()`);

  // ===== C1/C2: kWh luôn ghi nhãn "trước che bóng", payload có field mới =====
  const shade = await evalJs(validShadingFixture);
  const c1 = await evalJson(`JSON.stringify({
    sum: document.getElementById('summary').textContent,
    facts: (function(){ const f = window.__solar.buildReportFacts(); return { gross: f.grossMonthlyKwh, shade: f.shadePct }; })(),
    payload: (function(){ const p = window.__solar.prepareBaoGiaPayload(); return { pre: p.preShadeMonthlyKwh, shade: p.shadingLossPct }; })()
  })`);
  check('C1 summary ghi rõ kWh TRƯỚC che bóng + chỉ báo chưa trừ', c1.sum.includes('trước che bóng') && c1.sum.includes('chưa trừ vào sản lượng'), JSON.stringify({ shade, gross: c1.facts.gross, shadePct: c1.facts.shade }));
  check('C2 payload có preShadeMonthlyKwh khớp buildReportFacts', c1.payload.pre === c1.facts.gross && typeof c1.payload.shade === 'number', JSON.stringify(c1.payload));

  // ===== G1: tum thang trên "hai_doc_bang" phải nằm trong DẢI BẰNG =====
  const g1 = await evalJson(`(function(){
    const S = window.__solar;
    S.applyState({ ...S.collectState(), roofType: 'hai_doc_bang', mount: 'apmai', showTumThang: true, strings: [] });
    S.buildHouse(); S.refreshAll();
    const flat = S.getSlopes().find(s => s.key === 'bang-giua');
    const W = S.state.houseW, L = S.state.houseL;
    const pos = S.getTumPos(W, L, S.state.tumW ?? 2.8, S.state.tumL ?? 3.5);
    let mesh = null;
    S.houseGroup.traverse(o => { if (o.userData && o.userData.isTumThang && o.type === 'Group') mesh = o; });
    const halfW = (S.state.tumW ?? 2.8) / 2, halfL = (S.state.tumL ?? 3.5) / 2;
    const inside = flat ? (Math.abs(pos.x - flat.origin.x) + halfW <= flat.uLen / 2 + 1e-6 && Math.abs(pos.z - flat.origin.z) + halfL <= flat.vLen / 2 + 1e-6) : false;
    return JSON.stringify({ hasFlat: !!flat, inside, posY: mesh ? mesh.position.y : null, flatY: S.flatRoofY(),
      x: pos.x, z: pos.z, cx: flat ? flat.origin.x : null, uLen: flat ? flat.uLen : null });
  })()`);
  check('G1 tum nằm trong dải bằng (không tràn sang mái dốc)', g1.hasFlat && g1.inside, JSON.stringify(g1));
  check('G1b mesh tum đứng đúng mặt dải bằng', Math.abs(g1.posY - g1.flatY) < 1e-6, JSON.stringify({ posY: g1.posY, flatY: g1.flatY }));

  // ===== G2: kiểm tra setback phải dùng layoutProjection + slopeMargin =====
  const g2 = await evalJson(`(function(){
    const S = window.__solar;
    S.applyState({ ...S.collectState(), roofType: 'bang', mount: 'khungsat', rackTilt: 25, edgeMargin: 0.6, showSetback: true, strings: [] });
    S.buildHouse(); S.refreshAll();
    S.addString();
    const bad = S.checkSetbackViolations();
    const recomputed = S.state.strings.filter(s => {
      const slope = S.getSlopes().find(x => x.key === s.slopeKey);
      if (!slope) return false;
      const lay = S.layoutSlots(s.count, s.dir, slope, s.rot);
      const e = S.layoutProjection(slope, lay, s.rot);
      const d = Math.max(S.state.edgeMargin, 0.40);
      return Math.abs(s.cx) + e.hu > slope.uLen / 2 - d + 1e-6 || Math.abs(s.cy) + e.hv > slope.vLen / 2 - d + 1e-6;
    }).map(s => s.id);
    return JSON.stringify({ bad, recomputed, nStrings: S.state.strings.length });
  })()`);
  check('G2 checkSetbackViolations khớp layoutProjection + slopeMargin', g2.nStrings > 0 && JSON.stringify(g2.bad) === JSON.stringify(g2.recomputed), JSON.stringify(g2));

  // ===== A2: tour dialog semantics + notice live region =====
  const a2 = await evalJson(`JSON.stringify({
    role: document.getElementById('tourOverlay').getAttribute('role'),
    modal: document.getElementById('tourOverlay').getAttribute('aria-modal'),
    live: document.getElementById('notice').getAttribute('aria-live')
  })`);
  check('A2 tour có role=dialog/aria-modal + notice aria-live', a2.role === 'dialog' && a2.modal === 'true' && a2.live === 'polite', JSON.stringify(a2));

  console.log('Test URL: ' + harness.url);
  console.log(results.join('\n'));
  console.log(`=== KẾT QUẢ test-consistency-v127: ${pass}/${results.length} PASS ===`);
  await harness.artifact('consistency-v127-results.json', JSON.stringify({ pass, total: results.length, results }, null, 2));
  if (failed) process.exitCode = 1;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  if (harness) await harness.cleanup();
}
