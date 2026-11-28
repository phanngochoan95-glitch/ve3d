// Test nhịp "số liệu báo giá thông minh hơn":
//  (1) Che bóng quét quỹ đạo 6→18h đông chí trọng số năng lượng (thay 3 mốc 9/12/15h)
//  (3) Cảnh báo shortfall kWp mục tiêu + chip đạt + Bỏ mục tiêu
//  (4) Poly editor hiện diện tích + sức chứa ước tính (cả chế độ ▭ Nguyên mái)
// Chạy: node tools/test-quote-v2.mjs  (dynamic ports + isolated Chrome profile + TEMP output; --root=... --output=...)
import { createHarness } from './cdp-test-harness.mjs';
import { validShadingFixture } from './geometry-test-probe.mjs';

let harness, failed = false;
try {
    harness = await createHarness();
    const { evalJs, evalJson } = harness;
    let pass = 0; const results = [];
    const check = (name, ok, detail = '') => { results.push((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : '')); if (ok) pass++; };

    // ===== (3) Shortfall kWp mục tiêu =====
    // T1a: Nhật 9×11 + mục tiêu 10 kWp → chỉ 14 tấm ≈ 8.68 kWp → cảnh báo thiếu + gợi ý + link Bỏ mục tiêu
    const t1a = await evalJson(`(function(){
      const S = window.__solar;
      S.applyState({ ...S.collectState(), roofType: 'nhat', mount: 'apmai', strings: [], targetKwp: 10 });
      S.buildHouse(); S.refreshAll();
      document.getElementById('autoBtn').click();
      const panels = S.state.strings.reduce((a, s) => a + S.placedPanels(s), 0);
      const txt = document.getElementById('summary').textContent;
      return JSON.stringify({ panels, hasShort: txt.includes('Mục tiêu 10 kWp — mới đạt'), hasGap: txt.includes('thiếu'), hasHint: txt.includes('giảm mép mái'), hasLink: txt.includes('Bỏ mục tiêu'), hasCap: txt.includes('Toàn mái tối đa') });
    })()`);
    check('T1a shortfall: Nhật 14 tấm < 17 tấm mục tiêu 10 kWp → cảnh báo đủ 4 phần', t1a.panels === 14 && t1a.hasShort && t1a.hasGap && t1a.hasHint && t1a.hasLink && t1a.hasCap, JSON.stringify(t1a));
    // T1b: Bỏ mục tiêu → hết cảnh báo
    await evalJs('window.clearTargetKwp()');
    const txt1b = await evalJs('document.getElementById("summary").textContent');
    const stateNull = await evalJs('window.__solar.state.targetKwp === null');
    const t1b = { cleared: !txt1b.includes('Mục tiêu 10 kWp'), stateNull };
    check('T1b Bỏ mục tiêu → state.targetKwp null + summary sạch', t1b.cleared && t1b.stateNull);
    // T1c: tôn 9×11 mục tiêu 5.58 kWp → 36 tấm 22.32 kWp → chip ĐẠT
    const t1c = await evalJson(`(function(){
      const S = window.__solar;
      S.applyState({ ...S.collectState(), roofType: 'ton', mount: 'apmai', strings: [], targetKwp: 5.58 });
      S.buildHouse(); S.refreshAll();
      document.getElementById('autoBtn').click();
      const txt = document.getElementById('summary').textContent;
      return JSON.stringify({ panels: S.state.strings.reduce((a, s) => a + S.placedPanels(s), 0), met: txt.includes('Đạt mục tiêu 5.58 kWp ✓') });
    })()`);
    check('T1c đạt mục tiêu: tôn 36 tấm ≥ 5.58 kWp → chip xanh Đạt', t1c.panels === 36 && t1c.met, JSON.stringify(t1c));
    // T1d: mục tiêu khi chưa có chuỗi → dòng dẫn bấm Xếp tự động
    const t1d = await evalJson(`(function(){
      const S = window.__solar;
      S.applyState({ ...S.collectState(), strings: [], targetKwp: 8 });
      S.buildHouse(); S.refreshAll();
      const txt = document.getElementById('summary').textContent;
      return JSON.stringify({ guide: txt.includes('Mục tiêu 8 kWp') && txt.includes('Xếp tự động') });
    })()`);
    check('T1d mục tiêu khi mái trống → dòng dẫn bấm Xếp tự động', t1d.guide);

    // ===== (1) Che bóng quét quỹ đạo =====
    // T2a: valid panel north of tum; shading is measured without obstacle collision.
    const t2a = await evalJs(validShadingFixture);
    check('T2a valid panel north of tum: active=1, shade>0, no collision, stable cache', t2a.active === 1 && t2a.warnings.length === 0 && t2a.v1 > 0 && t2a.v1 <= 60 && t2a.cached, JSON.stringify(t2a));
    // T2b: không vật cản nào → 0
    const t2b = await evalJson(`(function(){
      const S = window.__solar;
      S.applyState({ ...S.collectState(), showTumThang: false, showBonNuoc: false, showTuongBao: false });
      S.buildHouse(); S.refreshAll();
      return JSON.stringify({ v: S.calcShadingLossPct() });
    })()`);
    check('T2b không vật cản → che bóng 0%', t2b.v === 0, 'v=' + t2b.v);

    // ===== (4) Poly editor: diện tích + sức chứa ước tính =====
    const t3 = await evalJson(`(function(){
      const S = window.__solar;
      S.applyState({ ...S.collectState(), roofType: 'ton', mount: 'apmai', strings: [] });
      S.buildHouse(); S.refreshAll();
      document.getElementById('polyBtn').click();
      document.getElementById('polyRect').click();
      const info = document.getElementById('polyInfo').textContent;
      const okFull = info.includes('Nguyên mái') && info.includes('m²') && info.includes('tấm (≈') && /[0-9]+(\.[0-9]+)? m²/.test(info);
      const m = info.match(/([0-9.]+) m²/); const area = m ? +m[1] : 0;
      document.getElementById('polyCancel').click();
      return JSON.stringify({ okFull, area, closed: document.getElementById('polyModal').style.display === 'none' });
    })()`);
    check('T3 poly ▭ Nguyên mái: hiện m² + sức chứa ước tính (tôn 9×11 ≈ 115.6 m²)', t3.okFull && t3.area > 110 && t3.area < 125 && t3.closed, JSON.stringify(t3));

    // ===== T4. Bifacial gain (#2): chỉ khung mái bằng, theo rackH, theo tỉ lệ tấm trên dốc phẳng =====
    const bif = await evalJson(`(function(){
      const S = window.__solar;
      const set = (o) => { S.applyState({ ...S.collectState(), targetKwp: null, strings: [], ...o }); S.buildHouse(); S.refreshAll(); document.getElementById('autoBtn').click(); return S.calcBifacialGainPct(); };
      const gApmai = set({ roofType: 'bang', mount: 'apmai' });
      const g04 = set({ roofType: 'bang', mount: 'khungsat', rackH: 0.4 });
      const g10 = set({ roofType: 'bang', mount: 'khungsat', rackH: 1.0 });
      const chip = document.getElementById('summary').textContent.includes('☀ Bifacial +8%');
      const gHaiDoc = set({ roofType: 'hai_doc_bang', mount: 'khungsat', rackH: 1.0 });
      return JSON.stringify({ gApmai, g04, g10, chip, gHaiDoc });
    })()`);
    check('T4 bifacial: apmai=0 · khung 0.4m=3% · 1.0m=8% + chip · hai_doc_bang chỉ phần dải bằng (0<g<8)',
      bif.gApmai === 0 && bif.g04 === 3 && bif.g10 === 8 && bif.chip && bif.gHaiDoc > 0 && bif.gHaiDoc < 8, JSON.stringify(bif));

    // ===== T5. URL VCC kwp → targetKwp + shortfall (P3-1 của đánh giá V4) =====
    await evalJs('location.href = location.origin + "/?from=vcc&dir=180&kwp=10&roof=nhat&w=9&l=11"');
    await new Promise(r => setTimeout(r, 4500));
    for (let i = 0; i < 30; i++) {
      if (await evalJs('typeof window.__solar !== "undefined" && !!window.__solar.state') === true) break;
      await new Promise(r => setTimeout(r, 500));
    }
    const vcc = await evalJson(`(function(){
      const S = window.__solar;
      const txt = document.getElementById('summary').textContent;
      return JSON.stringify({ target: S.state.targetKwp, short: txt.includes('Mục tiêu 10 kWp — mới đạt'), roof: S.state.roofType });
    })()`);
    check('T5 URL VCC kwp=10 roof=nhat → targetKwp=10 + shortfall hiện', vcc.target === 10 && vcc.short && vcc.roof === 'nhat', JSON.stringify(vcc));

    console.log('=== KẾT QUẢ test-quote-v2: ' + pass + '/' + results.length + ' PASS ===');
    for (const r of results) console.log(r);
    if (pass !== results.length) failed = true;
    await harness.artifact('quote-v2-results.json',JSON.stringify({pass,total:results.length,results,runtimeErrors:harness.runtimeErrors},null,2));
    if (harness.runtimeErrors.length) { failed = true; console.error('Uncaught browser errors:',harness.runtimeErrors); }
} catch (err) {
    failed = true;
    console.error('TEST ERROR:',err.stack || err);
} finally {
    await harness?.cleanup();
    if (failed) process.exitCode = 1;
}
