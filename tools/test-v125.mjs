// Test V1.25 — Fix P1 đánh giá V3: khung mái bằng azimuth cố định Nam (tilt.rotation.x = −θ)
// Kiểm: (1) pháp tuyến pin mặt bằng + dải bằng hai_doc_bang hướng NAM ở cả 4 góc nhà;
// (2) rail vẫn NGỒI ĐÚNG trên dầm ở ĐÚNG hàng z sau khi mirror buildFlatRack (bẫy lật dấu yAt);
// (3) 5 mái × 2 lắp: tấm thật nằm trong mái, số tấm khớp mesh; (4) áp mái mái dốc không bị ảnh hưởng;
// (5) badge đón nắng mái bằng 98% (P2 tự khép theo P1); (6) ảnh minh chứng mép cao về Bắc.
// Chạy: node tools/test-v125.mjs  (ports động + Chrome profile/output TEMP riêng; --root=... --output=...)
import { createHarness } from './cdp-test-harness.mjs';
import { scenarioExpression, probeExpression } from './geometry-test-probe.mjs';

let harness;
try {
  harness = await createHarness();
  const { evalJs, evalJson, shot } = harness;
    // Đổi cấu hình + xếp tự động full mái
    const setup = (roof, mount, angle) => evalJs(scenarioExpression({ roofType: roof, mount, houseAngle: angle }));

    // Gom số liệu pin: pháp tuyến world (getWorldDirection = mặt +z texture), phân loại flat/dốc
    const measure = () => evalJson(`(function(){
      const s = window.__solar;
      s.scene.updateMatrixWorld(true);
      const out = { flat: [], sloped: [], structures: [] };
      const v = new s.THREE.Vector3();
      for (const st of s.state.strings) {
        if (!st.group) continue;
        const slope = s.getSlopes().find(k => k.key === st.slopeKey);
        const isFlat = slope && slope.n.y > 1 - 1e-6;
        s.houseGroup.traverse(o => {
          if (!o.isMesh || o.userData.stringId !== st.id || !Array.isArray(o.material)) return;
          o.getWorldDirection(v);
          (isFlat ? out.flat : out.sloped).push({ x: +v.x.toFixed(3), y: +v.y.toFixed(3), z: +v.z.toFixed(3) });
        });
        if (isFlat) {
          // đo descendants để hỗ trợ canonical rack root; dầm Box height0.08, cột Cylinder r0.038
          const g = st.group;
          const meshes = []; g.traverse(c => { if (c.isMesh) meshes.push(c); });
          const beams = meshes.filter(c => c.geometry.type === 'BoxGeometry' && Math.abs(c.geometry.parameters.height - 0.08) < 0.001)
            .map(c => { const b = new s.THREE.Box3().setFromObject(c); return { z: +((b.min.z + b.max.z) / 2).toFixed(3), top: +b.max.y.toFixed(3) }; });
          const cols = meshes.filter(c => c.geometry.type === 'CylinderGeometry' && Math.abs(c.geometry.parameters.radiusTop - 0.038) < 0.001)
            .map(c => { const b = new s.THREE.Box3().setFromObject(c); return { z: +((b.min.z + b.max.z) / 2).toFixed(3), top: +b.max.y.toFixed(3) }; });
          const rails = [];
          g.traverse(o => {
            if (!o.isMesh || o.geometry.type !== 'BoxGeometry') return;
            const p = o.geometry.parameters;
            if (Math.abs(p.height - 0.06) < 0.001 && (p.width > 1 || p.depth > 1)) rails.push(o);
          });
          const railsInfo = rails.map(r => {
            const p = r.geometry.parameters;
            const ends = p.depth > 1
              ? [new s.THREE.Vector3(0, -p.height / 2, -p.depth / 2), new s.THREE.Vector3(0, -p.height / 2, p.depth / 2)]
              : [new s.THREE.Vector3(-p.width / 2, -p.height / 2, 0), new s.THREE.Vector3(p.width / 2, -p.height / 2, 0)];
            const w = ends.map(e => r.localToWorld(e.clone()));
            return { z1: +w[0].z.toFixed(3), y1: +w[0].y.toFixed(3), z2: +w[1].z.toFixed(3), y2: +w[1].y.toFixed(3), halfH: p.height / 2 };
          });
          out.structures.push({ slopeKey: st.slopeKey, nCols: cols.length, nRails: rails.length, beams, rails: railsInfo, cols });
        }
      }
      out.nStrings = s.state.strings.length;
      out.panels = s.state.strings.reduce((a, st) => a + s.placedPanels(st), 0);
      return JSON.stringify(out);
    })()`);

    const r = {};

    // ===== 1. P1: pháp tuyến pin mái bằng + khungsat ở 4 góc nhà — mọi tấm phải hướng NAM (z>0.2, y>0.9) =====
    r.t1_flatNormals = {};
    for (const a of [0, 90, 180, 270]) {
      await setup('bang', 'khungsat', a);
      const m = await measure();
      const bad = m.flat.filter(n => !(n.z > 0.2 && n.y > 0.9));
      r.t1_flatNormals['house' + a] = { panels: m.flat.length, bad: bad.length, sample: m.flat[0] || null };
    }

    // ===== 2. P1 nhánh hai_doc_bang: các tấm trên DẢI BẰNG cũng phải hướng Nam =====
    await setup('hai_doc_bang', 'khungsat', 90);
    {
      const m = await measure();
      const bad = m.flat.filter(n => !(n.z > 0.2 && n.y > 0.9));
      r.t2_haiDocBangFlat = { flatPanels: m.flat.length, bad: bad.length, sample: m.flat[0] || null };
    }

    // ===== 3. Cấu trúc: đỉnh cột D76 phải SAT mép rail tại đúng z của cột (bẫy lật dấu yAt: =====
    // sai mirror thì cột cao 1.6m đâm xuyên rail/panel ở phía mép thấp, lệch > 1m) =====
    await setup('bang', 'khungsat', 0);
    {
      const m = await measure();
      let worstGap = 0, checks = 0;
      const dbg = [];
      for (const st of m.structures) {
        dbg.push({ dir: st.dir, nCols: st.nCols, nRails: st.nRails, cols: st.cols, rails: st.rails, beams: st.beams });
        for (const c of st.cols) {
          let best = null;
          for (const rail of st.rails) {
            const lo = Math.min(rail.z1, rail.z2), hi = Math.max(rail.z1, rail.z2);
            const yLo = rail.z1 < rail.z2 ? rail.y1 : rail.y2, yHi = rail.z1 < rail.z2 ? rail.y2 : rail.y1;
            const zc = Math.min(hi, Math.max(lo, c.z));
            const t = (zc - lo) / Math.max(0.001, hi - lo);
            const railTopAtCol = yLo + (yHi - yLo) * t + rail.halfH;
            const gap = Math.abs(c.top - railTopAtCol);
            if (best === null || gap < best) best = gap;
          }
          if (best !== null) { worstGap = Math.max(worstGap, best); checks++; }
        }
      }
      r.t3_colMeetsRail = { worstGap: +worstGap.toFixed(3), checks, strings: m.structures.length, pass: checks > 0 && worstGap < 0.2, dbg };
    }

    // ===== 4. Physical-fit regression: 5 roofs × 2 mounting modes =====
    r.t4_counts = {};
    for (const roof of ['ton', 'ngoi', 'nhat', 'bang', 'hai_doc_bang']) {
      for (const mount of ['apmai', 'khungsat']) {
        await setup(roof, mount, 180);
        const m = await measure();
        const physical = await evalJs(probeExpression);
        r.t4_counts[roof + '/' + mount] = { panels: m.panels, rendered: physical.panels, badCorners: physical.badCorners, nonFinite: physical.nonFinite };
      }
    }
    // Capacity may change when physical-fit bugs are fixed; rendered corners are authoritative.

    // ===== 5. Áp mái mái dốc không bị ảnh hưởng: pin theo dốc mái (tôn: 2 dốc trái/phải = ±x) =====
    await setup('ton', 'khungsat', 0);
    {
      const m0 = await measure();
      await setup('ton', 'khungsat', 180);
      const m180 = await measure();
      const xMax0 = Math.max(...m0.sloped.map(n => Math.abs(n.x)));
      const zMax0 = Math.max(...m0.sloped.map(n => Math.abs(n.z)));
      const xMax180 = Math.max(...m180.sloped.map(n => Math.abs(n.x)));
      const zMax180 = Math.max(...m180.sloped.map(n => Math.abs(n.z)));
      // dốc 26°: |x| ≈ sin26 = 0.438, z ≈ 0 ở CẢ HAI góc (không phải hướng Nam cố định)
      r.t5_slopedFollowsRoof = { xMaxHouse0: xMax0, zMaxHouse0: zMax0, xMaxHouse180: xMax180, zMaxHouse180: zMax180, pass: Math.abs(xMax0 - 0.438) < 0.06 && Math.abs(xMax180 - 0.438) < 0.06 && zMax0 < 0.1 && zMax180 < 0.1 };
    }

    // ===== 6. P2: badge đón nắng mái bằng khungsat = 98% (đúng vì pin luôn Nam sau fix) =====
    await setup('bang', 'khungsat', 0);
    r.t6_solarFactor = await evalJson(`(function(){ try { const f = window.__solar.calcSolarFactor(); return JSON.stringify({ bangKhungsat: Math.round(f * 1000) / 10 }); } catch (e) { return JSON.stringify({ err: String(e) }); } })()`);

    // ===== 7. Ảnh minh chứng: mép cao khung về BẮC (house0) và không quay theo nhà (house180 cùng pose) =====
    await setup('bang', 'khungsat', 0);
    await shot('screenshot_v125_flat_h0.png');
    await setup('bang', 'khungsat', 180);
    await shot('screenshot_v125_flat_h180.png');

    const checks = [
      ['flat south 4 angles', Object.values(r.t1_flatNormals).every(v => v.panels > 0 && v.bad === 0)],
      ['mixed roof flat south', r.t2_haiDocBangFlat.flatPanels > 0 && r.t2_haiDocBangFlat.bad === 0],
      ['columns measured and meet rail', r.t3_colMeetsRail.pass],
      ['all 10 layouts physically fit', Object.values(r.t4_counts).every(v => v.panels > 0 && v.panels === v.rendered && v.badCorners === 0 && v.nonFinite === 0)],
      ['sloped rack follows roof', r.t5_slopedFollowsRoof.pass],
      ['south 15deg solar factor', Number.isFinite(r.t6_solarFactor.bangKhungsat) && Math.abs(r.t6_solarFactor.bangKhungsat - 98) < 1],
      ['no uncaught browser errors', harness.runtimeErrors.length === 0],
    ];
    console.log(JSON.stringify({ flatNormals:r.t1_flatNormals, mixedRoof:r.t2_haiDocBangFlat,
      columns:{worstGap:r.t3_colMeetsRail.worstGap,checks:r.t3_colMeetsRail.checks},
      counts:r.t4_counts, checks, runtimeErrors:harness.runtimeErrors },null,2));
    for (const [name, pass] of checks) console.log((pass ? 'PASS ' : 'FAIL ') + name);
    await harness.artifact('v125-results.json', JSON.stringify({ ...r, checks }, null, 2));
    if (checks.some(([, pass]) => !pass)) process.exitCode = 1;
} catch (error) {
  console.error('TEST ERROR:', error.stack || error);
  process.exitCode = 1;
} finally {
  await harness?.cleanup();
}
