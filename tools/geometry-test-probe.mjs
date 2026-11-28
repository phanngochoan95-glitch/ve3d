// Measurements use rendered panel corners/structural meshes, not layout count formulas.
export function geometryProbe() {
  const S = window.__solar, T = S.THREE;
  S.scene.updateMatrixWorld(true);
  const out = { panels: 0, placed: S.state.strings.reduce((n, s) => n + S.placedPanels(s), 0),
    badCorners: 0, cornerSamples: [], nonFinite: 0, flat: [], sloped: [],
    structures: { columns: 0, feet: 0, clamps: 0, railM: 0, columnM: 0, beamM: 0, braceM: 0 } };
  const close = (x, y) => Math.abs(x - y) < 0.0001;
  for (const slope of S.getSlopes()) {
    for (const value of [...slope.origin.toArray(), ...slope.n.toArray(), slope.uLen, slope.vLen]) if (!Number.isFinite(value)) out.nonFinite++;
  }
  S.houseGroup.traverse(mesh => {
    if (!mesh.matrixWorld.elements.every(Number.isFinite)) out.nonFinite++;
    const values = mesh.geometry?.attributes?.position?.array;
    if (values) for (const value of values) if (!Number.isFinite(value)) out.nonFinite++;
  });
  for (const string of S.state.strings) {
    const slope = S.getSlopes().find(s => s.key === string.slopeKey);
    if (!slope || !string.group) continue;
    const isFlat = slope.n.y > 1 - 1e-6;
    const expected = slope.n.clone().transformDirection(S.houseGroup.matrixWorld);
    string.group.traverse(mesh => {
      if (!mesh.isMesh) return;
      const p = mesh.geometry?.parameters || {};
      if (mesh.userData.stringId === string.id && Array.isArray(mesh.material)) {
        out.panels++;
        const normal = mesh.getWorldDirection(new T.Vector3());
        (isFlat ? out.flat : out.sloped).push({ x: normal.x, y: normal.y, z: normal.z, alignment: normal.dot(expected) });
        for (const x of [-p.width / 2, p.width / 2]) for (const y of [-p.height / 2, p.height / 2]) {
          const point = S.houseGroup.worldToLocal(mesh.localToWorld(new T.Vector3(x, y, p.depth / 2)));
          const relative = point.clone().sub(slope.origin);
          const u = relative.dot(slope.u), v = relative.dot(slope.v);
          const halfU = slope.uHalfAt ? slope.uHalfAt(v) : slope.uLen / 2;
          // Physical roof surface, without duplicating the application's placement algorithm.
          const violation = Math.max(Math.abs(u) - halfU, Math.abs(v) - slope.vLen / 2);
          if (![point.x, point.y, point.z, u, v, halfU, violation].every(Number.isFinite) || violation > 0.025) {
            out.badCorners++;
            if (out.cornerSamples.length < 5) out.cornerSamples.push({ string: string.id, slope: slope.key, u, v, halfU, violation });
          }
        }
        return;
      }
      const a = out.structures;
      if (mesh.geometry.type === 'CylinderGeometry') {
        if (close(p.radiusTop, 0.038)) { a.columns++; a.columnM += p.height; }
        if (close(p.radiusTop, 0.028) || close(p.radiusTop, 0.035)) a.braceM += p.height;
      }
      if (mesh.geometry.type === 'BoxGeometry') {
        if ((close(p.width, 0.26) && close(p.height, 0.2) && close(p.depth, 0.26)) || close(p.height, 0.016)) a.feet++;
        if (close(p.width, 0.045) && close(p.height, 0.06) && close(p.depth, 0.07)) a.clamps++;
        else if ((close(p.height, 0.045) || close(p.height, 0.06)) && Math.max(p.width, p.depth) > 0.3) a.railM += Math.max(p.width, p.depth);
        if (close(p.height, 0.08) && close(p.depth, 0.04)) a.beamM += p.width;
      }
    });
  }
  out.bifacial = S.calcBifacialGainPct();
  out.bom = typeof S.calcRackBOM === 'function' ? S.calcRackBOM() : null;
  return out;
}

export const probeExpression = '(' + geometryProbe.toString() + ')()';

export function scenarioExpression(overrides = {}, auto = true) {
  return `(function(){ const S=window.__solar;
    S.applyState({ ...S.collectState(), roofType:'ton', houseW:9, houseL:11, mount:'apmai', houseAngle:0,
      roofAngle:26, midFlatPct:40, wallH:3, ridgePct:50, edgeMargin:0.22, rackH:0.4, rackTilt:15, dirChoice:'doc', newCount:9, slopeKey:null,
      rackSpacing:0.6, showTumThang:false, showBonNuoc:false, showTuongBao:false, showSetback:false,
      roofPoly:null, targetKwp:null, strings:[], ${Object.entries(overrides).map(([k,v]) => JSON.stringify(k)+':'+JSON.stringify(v)).join(',')}
    });
    S.buildHouse(); ${auto ? "document.getElementById('autoBtn').click();" : ''} S.refreshAll();
    return S.state.strings.length;
  })()`;
}

export const validShadingFixture = '(' + function () {
  const S = window.__solar;
  S.applyState({ ...S.collectState(), roofType: 'bang', mount: 'apmai', houseW: 9, houseL: 11, houseAngle: 0,
    roofPoly: null, showTumThang: true, tumX: 0, tumZ: 0, tumW: 2.8, tumL: 3.5, tumH: 2.4,
    showBonNuoc: false, showTuongBao: false, showSetback: false, targetKwp: null,
    strings: [{ slopeKey: 'bang', count: 1, dir: 'doc', rot: 0, cx: 0, cy: -3.3, disabled: [] }] });
  S.buildHouse(); S.refreshAll();
  const v1 = S.calcShadingLossPct(), v2 = S.calcShadingLossPct();
  return { nStr: S.state.strings.length, active: S.state.strings.reduce((n, s) => n + S.placedPanels(s), 0), v1,
    cached: v1 === v2, warnings: S.getLayoutWarnings?.() || [] };
}.toString() + ')()';

export function bomMatchesGeometry(measurement) {
  const b = measurement.bom, s = measurement.structures;
  if (!b) return false;
  const near = (a, c) => Number.isFinite(a) && Math.abs(a - c) <= 0.11;
  return b.cotD.count === s.columns && b.numFeet === s.feet && b.numMidClamps + b.numEndClamps === s.clamps
    && near(b.rail3x6.len, s.railM) && near(b.cotD.len, s.columnM)
    && near(b.dam4x8.len, s.beamM) && near(b.giangCheo.len, s.braceM);
}
