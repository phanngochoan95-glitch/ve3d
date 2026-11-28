// Đánh giá 2 vai V4 — đo trực tiếp trên LIVE https://ve3d.onrender.com (hoặc --local).
// Phương pháp như V3: drive bằng API window.__solar, đo geometry/scene (không tin screenshot).
// Run: node tools/evaluate-v4-live.mjs [--local] [--root=SNAPSHOT] [--url=URL] [--output=DIR]
// Dynamic ports, isolated profile, TEMP artifacts; every failed check sets exit code 1.
import { createHarness, testOptions } from './cdp-test-harness.mjs';
import { probeExpression, scenarioExpression, bomMatchesGeometry, validShadingFixture } from './geometry-test-probe.mjs';

let harness;
async function main() {
  harness = await createHarness({ url: testOptions().url || (process.argv.includes('--local') ? undefined : 'https://ve3d.onrender.com/') });
  const { evalJs, evalJson, send, shot } = harness;
  let pass = 0; const out = [];
  const check = (name, ok, detail = '') => { out.push((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : '')); if (ok) pass++; };

  // ===== A. Live integrity: marker của các nhịp hôm nay =====
  const live = await evalJson(`JSON.stringify({
    vendor: !!document.querySelector('link[rel="preconnect"]') || [...document.querySelectorAll('script[type="importmap"]')].some(s => s.textContent.includes('./vendor/three')),
    veilGone: !document.getElementById('loadingVeil') || document.getElementById('loadingVeil').classList.contains('done'),
    focusCSS: [...document.styleSheets].some(ss => { try { return [...ss.cssRules].some(r => r.selectorText && r.selectorText.includes(':focus-visible')); } catch { return false; } }),
    reducedMotion: [...document.styleSheets].some(ss => { try { return [...ss.cssRules].some(r => r.media && (r.media.mediaText || '').includes('prefers-reduced-motion')); } catch { return false; } }),
    metaDesc: !!document.querySelector('meta[name="description"]'),
    clearTarget: typeof window.clearTargetKwp === 'function',
    sunPathAPI: typeof window.__solar.sunPathGroup === 'function'
  })`);
  check('A. Live có đủ marker các nhịp hôm nay (vendor/veil/focus/reduced-motion/meta/clearTarget/sunPath)',
    live.vendor && live.veilGone && live.focusCSS && live.reducedMotion && live.metaDesc && live.clearTarget && live.sunPathAPI, JSON.stringify(live));

  // ===== B. Geometry regression trên live: pháp tuyến NAM 4 góc + số tấm =====
  const setup = (roof, mount) => evalJs(scenarioExpression({ roofType: roof, mount, houseAngle: 180 }));
  const normals4 = {};
  for (const ang of [0, 90, 180, 270]) {
    await evalJs(scenarioExpression({ roofType: 'bang', mount: 'khungsat', houseAngle: ang }));
    normals4[ang] = await evalJson(`(function(){
      const S = window.__solar;
      S.scene.updateMatrixWorld(true);
      let bad = 0, total = 0; const v = new S.THREE.Vector3();
      for (const st of S.state.strings) {
        if (!st.group) continue;
        S.houseGroup.traverse(o => {
          if (!o.isMesh || o.userData.stringId !== st.id || !Array.isArray(o.material)) return;
          o.getWorldDirection(v); total++;
          if (!(Math.abs(v.x) < 0.05 && Math.abs(v.y - 0.966) < 0.02 && Math.abs(v.z - 0.259) < 0.02)) bad++;
        });
      }
      return JSON.stringify({ panels: total, bad });
    })()`);
  }
  check('B. Flat rack panels face south at 4 house angles (nonempty, bad=0)',
    Object.values(normals4).every(n => n.panels > 0 && n.bad === 0), JSON.stringify(normals4));

  // C: physical fit, not historical counts that can encode a geometry bug.
  const counts = {};
  for (const roof of ['ton', 'ngoi', 'nhat', 'bang', 'hai_doc_bang']) {
    for (const mount of ['apmai', 'khungsat']) {
      await setup(roof, mount);
      const m = await evalJs(probeExpression);
      counts[roof + '/' + mount] = { panels: m.panels, placed: m.placed, badCorners: m.badCorners, nonFinite: m.nonFinite };
    }
  }
  check('C. All 5 roofs x 2 mounting modes have finite, physically fitting panels',
    Object.values(counts).every(m => m.panels > 0 && m.panels === m.placed && m.badCorners === 0 && m.nonFinite === 0), JSON.stringify(counts));

  // D: measure rendered structural meshes independently of the BOM calculator.
  const boms = [];
  for (const roofType of ['ton', 'bang']) {
    await evalJs(scenarioExpression({ roofType, mount: 'khungsat' }));
    const m = await evalJs(probeExpression);
    boms.push({ roof: roofType, pass: m.panels > 0 && bomMatchesGeometry(m), bom: m.bom, geometry: m.structures });
  }
  check('D. BOM quantities match actual sloped/flat rack meshes', boms.every(m => m.pass), JSON.stringify(boms));

  // ===== E. Che bóng quỹ đạo (weighted) trên live =====
  const shade = await evalJs(validShadingFixture);
  check('E. Valid panel north of tum receives weighted winter shade and stable cache', shade.active === 1 && shade.warnings.length === 0 && shade.v1 > 0 && shade.v1 <= 60 && shade.cached, JSON.stringify(shade));

  // ===== F. Perf probe: kéo slider hướng nhà CÓ VẬT CẢN (mỗi tick invalidate cache shading) =====
  const tickMs = await evalJson(`(function(){
    const S = window.__solar;
    S.applyState({ ...S.collectState(), roofType: 'bang', mount: 'apmai', houseAngle: 0, showTumThang: true, showBonNuoc: true, showTuongBao: true, targetKwp: null, strings: [] });
    S.buildHouse();
    document.getElementById('autoBtn').click(); // valid auto-placement + 3 obstacle types
    const times = [];
    for (let a = 91; a <= 100; a++) {
      const t0 = performance.now();
      S.state.houseAngle = a;
      S.houseGroup.rotation.y = a * Math.PI / 180;
      (window.__solar.refreshAll)(); // renderSummary bên trong → calcShadingLossPct recompute (houseAngle trong signature)
      times.push(performance.now() - t0);
    }
    return JSON.stringify({ avg: Math.round(times.reduce((x, y) => x + y, 0) / times.length), max: Math.round(Math.max(...times)) });
  })()`);
  check('F. Perf tick hướng nhà CÓ vật cản (auto-layout + refreshAll + shading recompute 13 giờ) avg < 60ms', tickMs.avg < 60, JSON.stringify(tickMs) + ' (P2 nếu >60, P3 nếu 30-60)');

  // ===== G. Shortfall + poly + sun path (tính năng mới trên live) — tách bước nhỏ =====
  await evalJs(`(function(){
    const S = window.__solar;
    S.applyState({ ...S.collectState(), roofType: 'nhat', mount: 'apmai', strings: [], targetKwp: 10 });
    S.buildHouse(); S.refreshAll();
    document.getElementById('autoBtn').click();
    return true;
  })()`);
  const shortTxt = await evalJs('document.getElementById("summary").textContent');
  const shortOk = shortTxt.includes('Mục tiêu 10 kWp — mới đạt') && shortTxt.includes('Bỏ mục tiêu');
  await evalJs('window.clearTargetKwp()');
  const area = await evalJs(`(function(){
    const S = window.__solar;
    S.applyState({ ...S.collectState(), roofType: 'ton', strings: [], targetKwp: null });
    S.buildHouse(); S.refreshAll();
    document.getElementById('polyBtn').click();
    document.getElementById('polyRect').click();
    const m = document.getElementById('polyInfo').textContent.match(/([0-9.]+) m²/);
    document.getElementById('polyCancel').click();
    return m ? +m[1] : 0;
  })()`);
  const sunPath = await evalJson(`(function(){
    const S = window.__solar;
    const g = S.sunPathGroup();
    if (!g) return JSON.stringify({ err: 'none' });
    const dots = g.children.filter(c => c.isMesh && c.geometry.type === 'SphereGeometry');
    const sun = S.scene.children.find(o => o.isMesh && o.geometry.type === 'SphereGeometry' && o.material.color.getHex() === 0xffd54a);
    const a = sun.position.clone().normalize();
    let best = 0; for (const d of dots) best = Math.max(best, a.dot(d.position.clone().normalize()));
    return JSON.stringify({ sunDot: +best.toFixed(4), arcPts: g.children.filter(c => c.isLine)[0].geometry.attributes.position.count });
  })()`);
  const feat = { shortOk, area, sunDot: sunPath.sunDot, arcPts: sunPath.arcPts };
  check('G. Shortfall Nhật 10kWp cảnh báo + poly 115.6 m² + cung nắng 49 điểm trùng hướng mặt trời',
    feat.shortOk && feat.area > 110 && feat.area < 125 && feat.sunDot >= 0.999 && feat.arcPts >= 48, JSON.stringify(feat));

  // hover + focus ring + tween cancel
  await evalJs('window.__solar.setCameraView("front")');
  await new Promise(r => setTimeout(r, 1200));
  const hov = await evalJson(`(function(){
    try {
      const S = window.__solar;
      S.addString(); S.addString();
      const st = S.state.strings[0];
      let mesh = null; st.group.traverse(o => { if (!mesh && o.isMesh && o.userData.stringId === st.id) mesh = o; });
      const c = new S.THREE.Box3().setFromObject(mesh).getCenter(new S.THREE.Vector3());
      const v = c.project(S.camera);
      const el = S.renderer.domElement;
      const r = el.getBoundingClientRect();
      const x = Math.round(r.left + (v.x + 1) / 2 * r.width), y = Math.round(r.top + (1 - v.y) / 2 * r.height);
      el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: 0 }));
      return JSON.stringify({ id: S.getHoverStringId(), cursor: S.renderer.domElement.style.cursor });
    } catch (e) { return JSON.stringify({ err: String(e && e.message || e) }); }
  })()`);
  check('H. Hover highlight chuỗi trên LIVE', hov.id !== null && hov.cursor === 'pointer', JSON.stringify(hov));
  await shot('screenshot_evalv4_hover.png');

  // ===== I. Screenshot cấu hình đầy đủ (tum + bồn + cung nắng + chuỗi) cho vai GĐ huyện =====
  await evalJs(scenarioExpression({ roofType: 'hai_doc_bang', mount: 'apmai', houseAngle: 180, hour: 9, showTumThang: true, showBonNuoc: true }));
  const full = await evalJs(probeExpression);
  check('I. Mixed-roof obstacle scene produces finite panels inside roof', full.panels > 0 && full.nonFinite === 0 && full.badCorners === 0,
    JSON.stringify({ panels: full.panels, badCorners: full.badCorners, nonFinite: full.nonFinite }));
  await shot('screenshot_evalv4_full.png');

  // ===== J. Mobile 390 =====
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await new Promise(r => setTimeout(r, 700));
  const mob = await evalJson(`JSON.stringify({
    fab: getComputedStyle(document.getElementById('fab')).display !== 'none',
    anim: getComputedStyle(document.getElementById('panel')).animationName,
    dirBtnFont: getComputedStyle(document.querySelector('.dir-btn')).fontSize,
    dirBtnH: Math.round(document.querySelector('.dir-btn').getBoundingClientRect().height)
  })`);
  check('J. Mobile: FAB hiện, panel không entrance, nút hướng nhà chạm được (chuẩn ≥44px → FAIL nếu <40, P2 cũ đã vá min-height 44px)',
    mob.fab && (mob.anim === 'none' || mob.anim === '') && mob.dirBtnH >= 40, JSON.stringify(mob));
  await shot('screenshot_evalv4_mobile.png');
  await send('Emulation.clearDeviceMetricsOverride');

  // ===== K. Tab stops đầu tiên (a11y) =====
  await evalJs('document.body.focus && document.body.focus(); document.activeElement.blur && document.activeElement.blur();');
  const stops = [];
  for (let i = 0; i < 5; i++) {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    stops.push(await evalJs(`(function(){ const el = document.activeElement; return (el.tagName || '') + (el.id ? '#' + el.id : '') + (el.matches(':focus-visible') ? ' fv' : ''); })()`));
    await new Promise(r => setTimeout(r, 60));
  }
  check('K. 5 Tab đầu đều :focus-visible', stops.length === 5 && stops.every(s => s.includes(' fv')), stops.join(' | '));

  check('L. No uncaught browser errors', harness.runtimeErrors.length === 0, JSON.stringify(harness.runtimeErrors));

  console.log('=== ĐÁNH GIÁ V4 LIVE: ' + pass + '/' + out.length + ' PASS ===');
  for (const r of out) console.log(r);
  await harness.artifact('evaluate-v4-results.json', JSON.stringify({ pass, total: out.length, results: out, runtimeErrors: harness.runtimeErrors }, null, 2));
  if (pass !== out.length) process.exitCode = 1;
}

try { await main(); }
catch (error) { console.error('LỖI:', error.stack || error); process.exitCode = 1; }
finally { await harness?.cleanup(); }
