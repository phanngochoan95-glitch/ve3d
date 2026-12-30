/** Runtime adapters; geometric groups remain independent of circuit assignment. */
import { containsPolygon, pointInPolygon, obstacleFootprint } from './design-model.js';

const EPS = 1e-7;
export const getPanelId = (stringId, slotIndex) => `panel-${stringId}-${slotIndex}`;
const finite = value => typeof value === 'number' && Number.isFinite(value);

/** u/v overrides are unrotated coordinates relative to the existing group origin. */
export function resolveDesignLayout(model, str, baseLayout) {
  const disabled = new Set(Array.isArray(str.disabled) ? str.disabled : []);
  const overrides = new Map((model?.panelPlacements || []).filter(p => p.stringId === str.id).map(p => [p.slotIndex, p]));
  const slots = (baseLayout.slots || []).map((s, i) => {
    const p = overrides.get(i);
    return { ...s, ...(p ? { x: p.u, y: p.v, ...(p.rotation === undefined ? {} : { rotation: p.rotation }) } : {}),
      slotIndex: i, panelId: p?.id || getPanelId(str.id, i), disabled: disabled.has(i) };
  });
  const active = slots.filter(s => !s.disabled), hasOverrides = overrides.size > 0;
  if (!hasOverrides) return { ...baseLayout, slots, activeCount: active.length, hasOverrides: false };
  let halfU = 0, halfV = 0;
  for (const s of active) {
    const rotation = (s.rotation || 0) * Math.PI / 180, c = Math.abs(Math.cos(rotation)), q = Math.abs(Math.sin(rotation));
    halfU = Math.max(halfU, Math.abs(s.x) + c * s.fU / 2 + q * s.fV / 2);
    halfV = Math.max(halfV, Math.abs(s.y) + q * s.fU / 2 + c * s.fV / 2);
  }
  const distinct = values => new Set(values.map(v => Math.round(v * 1e6))).size;
  return { ...baseLayout, slots, totalU: halfU * 2, totalV: halfV * 2,
    rows: distinct(active.map(s => s.y)), cols: distinct(active.map(s => s.x)), activeCount: active.length, hasOverrides: true };
}

function convexHull(points) {
  const sorted = points.map(p => ({ x: p.x, z: p.z })).sort((a, b) => a.x - b.x || a.z - b.z)
    .filter((p, i, ps) => !i || Math.hypot(p.x - ps[i - 1].x, p.z - ps[i - 1].z) > EPS);
  if (sorted.length <= 2) return sorted;
  const turn = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  const lower = [], upper = [];
  for (const p of sorted) { while (lower.length > 1 && turn(lower.at(-2), lower.at(-1), p) <= EPS) lower.pop(); lower.push(p); }
  for (const p of [...sorted].reverse()) { while (upper.length > 1 && turn(upper.at(-2), upper.at(-1), p) <= EPS) upper.pop(); upper.push(p); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
function toUV(THREE, slope, point) {
  const y = typeof slope.heightAt === 'function' ? slope.heightAt(point.x, point.z)
    : slope.origin.y - (slope.n.x * (point.x - slope.origin.x) + slope.n.z * (point.z - slope.origin.z)) / slope.n.y;
  const d = new THREE.Vector3(point.x, y, point.z).sub(slope.origin);
  return { x: d.dot(slope.u), z: d.dot(slope.v) };
}
function pointSegmentDistance(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, square = dx * dx + dz * dz;
  const t = square < EPS * EPS ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / square));
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}
function segmentsMeet(a, b, c, d) {
  const cross = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  const ca = cross(a, b, c), da = cross(a, b, d), ac = cross(c, d, a), bc = cross(c, d, b);
  if (((ca > EPS && da < -EPS) || (ca < -EPS && da > EPS)) && ((ac > EPS && bc < -EPS) || (ac < -EPS && bc > EPS))) return true;
  return pointSegmentDistance(a, c, d) < EPS || pointSegmentDistance(b, c, d) < EPS || pointSegmentDistance(c, a, b) < EPS || pointSegmentDistance(d, a, b) < EPS;
}
function boundariesDistance(a, b) {
  let result = Infinity;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const p = a[i], q = a[(i + 1) % a.length], r = b[j], s = b[(j + 1) % b.length];
    if (segmentsMeet(p, q, r, s)) return 0;
    result = Math.min(result, pointSegmentDistance(p, r, s), pointSegmentDistance(q, r, s), pointSegmentDistance(r, p, q), pointSegmentDistance(s, p, q));
  }
  return result;
}
function overlaps(a, b) {
  return boundariesDistance(a, b) < EPS || a.some(p => pointInPolygon(p, b)) || b.some(p => pointInPolygon(p, a));
}
function fallbackProjection(THREE, slope, slot, rotation) {
  const q = new THREE.Quaternion().setFromAxisAngle(slope.n, -rotation * Math.PI / 180);
  const u = slope.u.clone().applyQuaternion(q), v = slope.v.clone().applyQuaternion(q);
  const local = (slot.rotation || 0) * Math.PI / 180, c = Math.cos(local), s = Math.sin(local), points = [];
  for (const dx of [-slot.fU / 2, slot.fU / 2]) for (const dy of [-slot.fV / 2, slot.fV / 2]) {
    const p = u.clone().multiplyScalar(slot.x + c * dx - s * dy).addScaledVector(v, slot.y + s * dx + c * dy);
    points.push({ u: p.dot(slope.u), v: p.dot(slope.v), x: p.x, z: p.z });
  }
  return points;
}

/**
 * The existing layoutProjection emits 8 points per slot: dx,dy,thickness.
 * This affine rotation preserves its flat-rack yaw/tilt/thickness transform.
 * Set projection.slotRotationsApplied=true when the caller already rotates slots.
 */
export function rotateProjectedSlot(points, slot) {
  if (!(slot.rotation % 360) || points.length !== 8) return points;
  const angle = slot.rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const keys = ['u', 'v', 'x', 'z'], center = {}, ax = {}, ay = {}, az = {};
  for (const key of keys) {
    center[key] = points.reduce((sum, p) => sum + p[key], 0) / 8;
    ax[key] = (points[4][key] - points[0][key]) / slot.fU;
    ay[key] = (points[2][key] - points[0][key]) / slot.fV;
    az[key] = (points[1][key] - points[0][key]) / 2;
  }
  const rotated = [];
  for (const dx of [-slot.fU / 2, slot.fU / 2]) for (const dy of [-slot.fV / 2, slot.fV / 2]) for (const side of [-1, 1]) {
    const x = c * dx - s * dy, y = s * dx + c * dy, p = {};
    for (const key of keys) p[key] = center[key] + ax[key] * x + ay[key] * y + az[key] * side;
    rotated.push(p);
  }
  return rotated;
}

/**
 * Additional physical-roof check. A legacy slope without poly is left alone.
 * projection is either the whole layout's {points}, or a callback receiving a
 * layout containing one slot, preserving the application's rack transforms.
 * Checks each active panel, not the hull enclosing the entire geometric group.
 */
export function designSlopeContains(THREE, slope, cx, cy, lay, rot = 0, projection, margin = 0) {
  if (!Array.isArray(slope?.poly) || slope.poly.length < 3) return true;
  if (!finite(cx) || !finite(cy) || !finite(margin) || margin < 0 || !lay?.slots?.length) return false;
  const roof = slope.polyUV || slope.poly.map(p => toUV(THREE, slope, p));
  const holes = (slope.holes || []).map(h => h.map(p => toUV(THREE, slope, p)));
  const wholePoints = typeof projection === 'object' ? projection?.points : null;
  const stride = wholePoints ? wholePoints.length / lay.slots.length : 0;
  if (wholePoints && (!Number.isInteger(stride) || stride < 3)) return false;
  for (let i = 0; i < lay.slots.length; i++) {
    const slot = lay.slots[i]; if (slot.disabled) continue;
    let points, applied = false;
    if (typeof projection === 'function') {
      const single = projection({ ...lay, slots: [slot] });
      points = single?.points; applied = !!single?.slotRotationsApplied;
    } else if (wholePoints) { points = wholePoints.slice(i * stride, (i + 1) * stride); applied = !!projection.slotRotationsApplied; }
    else { points = fallbackProjection(THREE, slope, slot, rot); applied = true; }
    if (!Array.isArray(points) || points.length < 3 || !points.every(p => finite(p.u) && finite(p.v))) return false;
    if (!applied && slot.rotation) points = rotateProjectedSlot(points, slot);
    const hull = convexHull(points.map(p => ({ x: cx + p.u, z: cy + p.v })));
    if (hull.length < 3 || !containsPolygon(hull, roof)) return false;
    if (margin > 0 && boundariesDistance(hull, roof) < margin - EPS) return false;
    for (const hole of holes) if (overlaps(hull, hole) || margin > 0 && boundariesDistance(hull, hole) < margin - EPS) return false;
  }
  return true;
}

/** Footprints are conservative UV bounding boxes, including explicit clearance. */
export function designObstacleFootprints(model, slope) {
  if (!slope?.origin || !slope.u || !slope.v || !slope.n || slope.n.y <= EPS) return [];
  const heightAt = (x, z) => typeof slope.heightAt === 'function' ? slope.heightAt(x, z)
    : slope.origin.y - (slope.n.x * (x - slope.origin.x) + slope.n.z * (z - slope.origin.z)) / slope.n.y;
  const toLocal = p => {
    const dx = p.x - slope.origin.x, dy = heightAt(p.x, p.z) - slope.origin.y, dz = p.z - slope.origin.z;
    return { x: dx * slope.u.x + dy * slope.u.y + dz * slope.u.z, z: dx * slope.v.x + dy * slope.v.y + dz * slope.v.z };
  };
  const result = [];
  for (const o of model?.obstacles || []) {
    if (o.slopeKey && o.slopeKey !== slope.key) continue;
    const footprint = obstacleFootprint(o), elevations = footprint.map(p => heightAt(p.x, p.z));
    const minY = Math.min(...elevations), maxY = Math.max(...elevations);
    const passive = o.type === 'hole' || o.type === 'exclusion';
    if (!passive && (o.y + o.height < minY - EPS || o.y > maxY + 0.05)) continue;
    const polyUV = footprint.map(toLocal), us = polyUV.map(p => p.x), vs = polyUV.map(p => p.z);
    const loU = Math.min(...us), hiU = Math.max(...us), loV = Math.min(...vs), hiV = Math.max(...vs);
    result.push({ id: o.id, name: o.name, type: o.type, cx: (loU + hiU) / 2, cy: (loV + hiV) / 2,
      hu: (hiU - loU) / 2, hv: (hiV - loV) / 2, isObstacle: true, footprint, polyUV, clearance: o.clearance, blocksLight: o.blocksLight });
  }
  return result;
}
