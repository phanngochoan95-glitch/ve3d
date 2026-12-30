/**
 * Design model v2. Units: metres in house-local X/Z, Y up; sections are mm.
 * Azimuth describes the downslope direction (0 = north/-Z, 90 = east/+X).
 * This module has no application state or DOM dependencies. All imports are
 * validated before use; normalisation never clamps invalid geometry.
 */
const EPS = 1e-8;
const COORD_LIMIT = 1000;
const OBSTACLE_TYPES = new Set(['box', 'cylinder', 'hole', 'exclusion', 'tree', 'building']);
const DENSITIES = Object.freeze({ steel: 7850, 'galvanized-steel': 7850, 'stainless-steel': 8000, aluminium: 2700, aluminum: 2700 });
const MEMBER_ASSUMPTIONS = 'Khối lượng sơ bộ của tiết diện hộp rỗng lý tưởng, chưa cộng mối hàn, bản mã, bu lông, lớp mạ hoặc hao hụt; chưa kiểm tra khả năng chịu lực.';

function fail(path, message) { throw new Error(`${path}: ${message}`); }
function object(value, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail(path, 'phải là đối tượng');
  return value;
}
function number(value, path, min = -COORD_LIMIT, max = COORD_LIMIT) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(path, `phải là số hữu hạn từ ${min} đến ${max}`);
  return value;
}
function optionalNumber(value, fallback, path, min, max) { return value === undefined ? fallback : number(value, path, min, max); }
function text(value, fallback, path, max = 160) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || value.length > max) fail(path, `phải là chuỗi tối đa ${max} ký tự`);
  return value;
}
function id(value, path) {
  if (typeof value !== 'string' || !value.trim() || value.length > 100) fail(path, 'ID phải là chuỗi không rỗng, tối đa 100 ký tự');
  return value;
}
function boolean(value, fallback, path) {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') fail(path, 'phải là true/false');
  return value;
}
function list(value, path, max) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > max) fail(path, `phải là danh sách tối đa ${max} mục`);
  return value;
}
function uniqueIds(values, path) {
  const found = new Set();
  values.forEach((value, index) => { if (found.has(value.id)) fail(`${path}[${index}].id`, 'ID bị trùng'); found.add(value.id); });
  return found;
}
function jsonClone(value, path, depth = 0) {
  if (depth > 12) fail(path, 'dữ liệu lồng quá sâu');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return number(value, path, -Number.MAX_VALUE, Number.MAX_VALUE);
  if (Array.isArray(value)) {
    if (value.length > 10000) fail(path, 'danh sách quá lớn');
    return value.map((v, i) => jsonClone(v, `${path}[${i}]`, depth + 1));
  }
  object(value, path);
  const result = {};
  if (Object.keys(value).length > 1000) fail(path, 'quá nhiều trường');
  for (const [key, entry] of Object.entries(value)) {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) fail(path, 'tên trường không hợp lệ');
    result[key] = jsonClone(entry, `${path}.${key}`, depth + 1);
  }
  return result;
}
const samePoint = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) <= EPS;
const cross = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);

function polygonPoints(raw, path = 'polygon') {
  if (!Array.isArray(raw) || raw.length < 3 || raw.length > 257) fail(path, 'cần từ 3 đến 256 đỉnh');
  const points = raw.map((p, i) => {
    object(p, `${path}[${i}]`);
    return { x: number(p.x, `${path}[${i}].x`), z: number(p.z, `${path}[${i}].z`) };
  });
  if (points.length > 3 && samePoint(points[0], points.at(-1))) points.pop();
  if (points.length > 256) fail(path, 'tối đa 256 đỉnh');
  return points;
}
function pointOnSegment(p, a, b) {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  return Math.abs(cross(a, b, p)) <= EPS * Math.max(1, length)
    && p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS
    && p.z >= Math.min(a.z, b.z) - EPS && p.z <= Math.max(a.z, b.z) + EPS;
}
function segmentParameters(a, b, c, d) {
  const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z;
  const det = rx * sz - rz * sx, qx = c.x - a.x, qz = c.z - a.z;
  if (Math.abs(det) > EPS) {
    const t = (qx * sz - qz * sx) / det, u = (qx * rz - qz * rx) / det;
    return t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS ? [Math.max(0, Math.min(1, t))] : [];
  }
  if (Math.abs(qx * rz - qz * rx) > EPS) return [];
  const rr = rx * rx + rz * rz;
  if (rr <= EPS * EPS) return pointOnSegment(a, c, d) ? [0] : [];
  const ts = [((c.x - a.x) * rx + (c.z - a.z) * rz) / rr, ((d.x - a.x) * rx + (d.z - a.z) * rz) / rr].sort((x, y) => x - y);
  return ts[1] < -EPS || ts[0] > 1 + EPS ? [] : [Math.max(0, ts[0]), Math.min(1, ts[1])];
}
function metricsUnchecked(points) {
  let twiceArea = 0, perimeter = 0;
  const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    twiceArea += p.x * q.z - q.x * p.z;
    perimeter += Math.hypot(q.x - p.x, q.z - p.z);
    bounds.minX = Math.min(bounds.minX, p.x); bounds.maxX = Math.max(bounds.maxX, p.x);
    bounds.minZ = Math.min(bounds.minZ, p.z); bounds.maxZ = Math.max(bounds.maxZ, p.z);
  });
  const winding = Math.sign(twiceArea) || 1;
  const interiorAngles = points.map((p, i) => {
    const a = points[(i + points.length - 1) % points.length], b = points[(i + 1) % points.length];
    const ix = p.x - a.x, iz = p.z - a.z, ox = b.x - p.x, oz = b.z - p.z;
    return (Math.PI - winding * Math.atan2(ix * oz - iz * ox, ix * ox + iz * oz)) * 180 / Math.PI;
  });
  return { area: Math.abs(twiceArea) / 2, signedArea: twiceArea / 2, perimeter, interiorAngles, bounds, winding };
}

/** Returns validation data; repeated closing endpoint is accepted and removed. */
export function validatePolygon(raw) {
  try {
    const points = polygonPoints(raw);
    const metrics = metricsUnchecked(points);
    if (metrics.area <= 1e-6) fail('polygon', 'diện tích phải lớn hơn 0');
    for (let i = 0; i < points.length; i++) {
      const ni = (i + 1) % points.length;
      if (samePoint(points[i], points[ni])) fail(`polygon[${i}]`, 'hai đỉnh kề bị trùng');
      const prev = points[(i + points.length - 1) % points.length], a = points[i], next = points[ni];
      if (Math.abs(cross(prev, a, next)) <= EPS && (a.x - prev.x) * (next.x - a.x) + (a.z - prev.z) * (next.z - a.z) < -EPS) fail(`polygon[${i}]`, 'cạnh quay ngược và chồng lên nhau');
      for (let j = i + 1; j < points.length; j++) {
        const nj = (j + 1) % points.length;
        if (j === ni || nj === i) continue;
        if (segmentParameters(points[i], points[ni], points[j], points[nj]).length) fail('polygon', 'đa giác tự cắt hoặc có đỉnh không kề chạm nhau');
      }
    }
    return { ok: true, errors: [], points, ...metrics };
  } catch (error) { return { ok: false, errors: [error.message] }; }
}
export function polygonMetrics(raw) {
  const result = validatePolygon(raw);
  if (!result.ok) fail('polygon', result.errors.join('; '));
  const { ok, errors, ...metrics } = result;
  return metrics;
}
function checkedPolygon(raw, path) {
  const result = validatePolygon(raw);
  if (!result.ok) fail(path, result.errors.join('; '));
  return result.points;
}
export function pointInPolygon(point, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i], b = points[j];
    if (pointOnSegment(point, a, b)) return true;
    if ((a.z > point.z) !== (b.z > point.z) && point.x < (b.x - a.x) * (point.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}
/** Tests every subsegment between boundary intersections, including concave bays. */
export function containsPolygon(inner, outer) {
  const a = validatePolygon(inner), b = validatePolygon(outer);
  if (!a.ok || !b.ok || !a.points.every(p => pointInPolygon(p, b.points))) return false;
  for (let i = 0; i < a.points.length; i++) {
    const start = a.points[i], end = a.points[(i + 1) % a.points.length], cuts = [0, 1];
    for (let j = 0; j < b.points.length; j++) cuts.push(...segmentParameters(start, end, b.points[j], b.points[(j + 1) % b.points.length]));
    cuts.sort((x, y) => x - y);
    for (let j = 1; j < cuts.length; j++) {
      const t = (cuts[j - 1] + cuts[j]) / 2;
      if (!pointInPolygon({ x: start.x + t * (end.x - start.x), z: start.z + t * (end.z - start.z) }, b.points)) return false;
    }
  }
  return true;
}

function boundariesMeet(a, b) {
  return a.some((p, i) => b.some((q, j) => segmentParameters(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length]).length));
}
function roofHoles(points, candidates, path) {
  const holes = [];
  candidates.forEach((hole, i) => {
    const contained = containsPolygon(hole, points);
    const meets = boundariesMeet(hole, points);
    if (meets || !contained && (hole.some(p => pointInPolygon(p, points)) || points.some(p => pointInPolygon(p, hole)))) fail(`${path}.holes[${i}]`, 'lỗ mái phải nằm hoàn toàn bên trong mái, không cắt/chạm mép mái');
    if (!contained) return; // An unbound hole on another, disjoint roof.
    if (holes.some(other => boundariesMeet(hole, other) || pointInPolygon(hole[0], other) || pointInPolygon(other[0], hole))) fail(`${path}.holes[${i}]`, 'các lỗ mái không được chạm/chồng lên nhau');
    holes.push(hole);
  });
  return holes;
}

function normaliseZone(raw, index) {
  const path = `designModel.zones[${index}]`; object(raw, path);
  const result = { id: id(raw.id, `${path}.id`), name: text(raw.name, raw.id, `${path}.name`), points: checkedPolygon(raw.points, `${path}.points`),
    elevation: number(raw.elevation, `${path}.elevation`, 0, 200),
    pitchDeg: optionalNumber(raw.pitchDeg, 0, `${path}.pitchDeg`, 0, 75),
    azimuthDeg: optionalNumber(raw.azimuthDeg, 0, `${path}.azimuthDeg`, 0, 360) };
  const { bounds } = metricsUnchecked(result.points), cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minZ + bounds.maxZ) / 2;
  const az = result.azimuthDeg * Math.PI / 180, rise = Math.tan(result.pitchDeg * Math.PI / 180);
  if (result.points.some(p => result.elevation - rise * ((p.x - cx) * Math.sin(az) - (p.z - cz) * Math.cos(az)) < -EPS)) fail(`${path}.elevation`, 'mặt mái nghiêng đi xuống dưới mặt đất');
  return result;
}
function normaliseObstacle(raw, index) {
  const path = `designModel.obstacles[${index}]`; object(raw, path);
  if (!OBSTACLE_TYPES.has(raw.type)) fail(`${path}.type`, 'loại vật cản không được hỗ trợ');
  const passive = raw.type === 'hole' || raw.type === 'exclusion';
  const result = { id: id(raw.id, `${path}.id`), type: raw.type, name: text(raw.name, raw.type, `${path}.name`),
    x: number(raw.x, `${path}.x`), z: number(raw.z, `${path}.z`),
    y: optionalNumber(raw.y, 0, `${path}.y`, 0, 200),
    width: optionalNumber(raw.width, 1, `${path}.width`, 0.01, 100),
    length: optionalNumber(raw.length, 1, `${path}.length`, 0.01, 100),
    height: optionalNumber(raw.height, passive ? 0 : 1, `${path}.height`, passive ? 0 : 0.01, 200),
    radius: optionalNumber(raw.radius, 0.5, `${path}.radius`, 0.005, 50),
    clearance: optionalNumber(raw.clearance, 0, `${path}.clearance`, 0, 20),
    blocksLight: boolean(raw.blocksLight, !passive, `${path}.blocksLight`) };
  if (passive && result.blocksLight) fail(`${path}.blocksLight`, 'lỗ/vùng cấm không phải vật thể che sáng');
  if (raw.slopeKey !== undefined && raw.slopeKey !== null) result.slopeKey = id(raw.slopeKey, `${path}.slopeKey`);
  return result;
}
function normaliseMember(raw, index = 0) {
  const path = `designModel.members[${index}]`; object(raw, path);
  const endpoint = (value, name) => {
    object(value, `${path}.${name}`);
    return { x: number(value.x, `${path}.${name}.x`), y: number(value.y, `${path}.${name}.y`, 0, 200), z: number(value.z, `${path}.${name}.z`) };
  };
  const a = endpoint(raw.a, 'a'), b = endpoint(raw.b, 'b');
  if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < 0.001) fail(path, 'chiều dài cấu kiện tối thiểu 1 mm');
  object(raw.section, `${path}.section`);
  const section = { width_mm: number(raw.section.width_mm, `${path}.section.width_mm`, 5, 1000), height_mm: number(raw.section.height_mm, `${path}.section.height_mm`, 5, 1000), thickness_mm: number(raw.section.thickness_mm, `${path}.section.thickness_mm`, 0.1, 100) };
  if (2 * section.thickness_mm >= Math.min(section.width_mm, section.height_mm)) fail(`${path}.section.thickness_mm`, 'bề dày phải nhỏ hơn nửa cạnh tiết diện');
  const material = text(raw.material, 'steel', `${path}.material`, 40);
  if (!Object.hasOwn(DENSITIES, material)) fail(`${path}.material`, 'vật liệu chưa có khối lượng riêng được khai báo');
  return { id: id(raw.id, `${path}.id`), name: text(raw.name, raw.id, `${path}.name`), a, b, section, material };
}
export function validateMember(raw) {
  try { return { ok: true, errors: [], member: normaliseMember(raw) }; }
  catch (error) { return { ok: false, errors: [error.message] }; }
}
export function measureMember(raw) {
  const m = normaliseMember(raw), { width_mm: w, height_mm: h, thickness_mm: t } = m.section;
  const lengthM = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y, m.b.z - m.a.z);
  const areaMm2 = w * h - (w - 2 * t) * (h - 2 * t), densityKgM3 = DENSITIES[m.material];
  return { id: m.id, name: m.name, lengthM, section: { ...m.section }, material: m.material, areaMm2, densityKgM3, massKg: areaMm2 * 1e-6 * lengthM * densityKgM3, assumptions: MEMBER_ASSUMPTIONS };
}
export function calculateMemberBOM(members) {
  const rows = list(members, 'members', 2048).map(measureMember);
  uniqueIds(rows, 'members');
  return { rows, totalLengthM: rows.reduce((s, m) => s + m.lengthM, 0), totalMassKg: rows.reduce((s, m) => s + m.massKg, 0), assumptions: MEMBER_ASSUMPTIONS };
}
function normalisePlacement(raw, index) {
  const path = `designModel.panelPlacements[${index}]`; object(raw, path);
  if (!(typeof raw.stringId === 'string' && raw.stringId.trim() && raw.stringId.length <= 100)
    && !(Number.isInteger(raw.stringId) && raw.stringId > 0)) fail(`${path}.stringId`, 'cần ID cụm/chuỗi hiện hữu');
  if (!Number.isInteger(raw.slotIndex) || raw.slotIndex < 0 || raw.slotIndex > 10000) fail(`${path}.slotIndex`, 'cần chỉ số tấm nguyên từ 0 đến 10000');
  const result = { id: id(raw.id, `${path}.id`), stringId: raw.stringId, slotIndex: raw.slotIndex,
    u: number(raw.u, `${path}.u`), v: number(raw.v, `${path}.v`) };
  if (raw.rotation !== undefined) result.rotation = number(raw.rotation, `${path}.rotation`, -3600, 3600);
  return result;
}

function normalizeRack(raw) {
  if (raw === undefined) return {};
  object(raw, 'designModel.rack');
  const allowed = new Set(['columnSpacingM', 'columnSection', 'beamSection', 'railSection', 'braceSection', 'material']);
  const result = {};
  for (const [key, value] of Object.entries(raw)) {
    const path = `designModel.rack.${key}`;
    if (!allowed.has(key)) fail(path, 'thuộc tính khung không được hỗ trợ');
    if (key === 'columnSpacingM') { result[key] = number(value, path, 0.5, 6); continue; }
    if (key === 'material') {
      if (!['steel', 'aluminium'].includes(value)) fail(path, 'vật liệu phải là steel hoặc aluminium');
      result[key] = value; continue;
    }
    object(value, path);
    if (Object.keys(value).some(k => !['width_mm', 'height_mm', 'thickness_mm'].includes(k))) fail(path, 'trường tiết diện không được hỗ trợ');
    const section = { width_mm: number(value.width_mm, `${path}.width_mm`, 5, 1000), height_mm: number(value.height_mm, `${path}.height_mm`, 5, 1000), thickness_mm: number(value.thickness_mm, `${path}.thickness_mm`, 0.1, 100) };
    if (2 * section.thickness_mm >= Math.min(section.width_mm, section.height_mm)) fail(`${path}.thickness_mm`, 'bề dày phải nhỏ hơn nửa cạnh tiết diện');
    result[key] = section;
  }
  return result;
}

/** Undefined means legacy/default. Null and invalid values are rejected. */
export function normalizeDesignModel(raw) {
  if (raw === undefined) raw = {};
  object(raw, 'designModel');
  if (raw.version !== undefined && raw.version !== 2) fail('designModel.version', 'chỉ hỗ trợ phiên bản 2');
  const zones = list(raw.zones, 'designModel.zones', 64).map(normaliseZone);
  const footprint = raw.footprint === undefined || raw.footprint === null ? null : checkedPolygon(raw.footprint, 'designModel.footprint');
  const obstacles = list(raw.obstacles, 'designModel.obstacles', 256).map(normaliseObstacle);
  const members = list(raw.members, 'designModel.members', 2048).map(normaliseMember);
  const panelPlacements = list(raw.panelPlacements, 'designModel.panelPlacements', 10000).map(normalisePlacement);
  uniqueIds(zones, 'designModel.zones'); uniqueIds(obstacles, 'designModel.obstacles'); uniqueIds(members, 'designModel.members');
  const zoneKeys = new Set(zones.map(z => `zone:${z.id}`));
  obstacles.forEach((o, i) => { if (o.slopeKey?.startsWith('zone:') && !zoneKeys.has(o.slopeKey)) fail(`designModel.obstacles[${i}].slopeKey`, 'vùng mái không tồn tại'); });
  const cutsFor = key => obstacles.filter(o => o.type === 'hole' && (!o.slopeKey || o.slopeKey === key)).map(o => obstacleFootprint(o, false));
  if (footprint) roofHoles(footprint, cutsFor('bang'), 'designModel.footprint');
  zones.forEach(z => roofHoles(z.points, cutsFor(`zone:${z.id}`), `designModel.zones.${z.id}`));
  const placementIds = uniqueIds(panelPlacements, 'designModel.panelPlacements');
  const slots = new Set();
  panelPlacements.forEach((p, i) => { const key = JSON.stringify([p.stringId, p.slotIndex]); if (slots.has(key)) fail(`designModel.panelPlacements[${i}]`, 'tấm đã có vị trí chỉnh riêng'); slots.add(key); });
  const assigned = new Set();
  const circuits = list(raw.circuits, 'designModel.circuits', 1024).map((c, i) => {
    const path = `designModel.circuits[${i}]`; object(c, path);
    const panelIds = list(c.panelIds, `${path}.panelIds`, 10000).map((value, j) => {
      id(value, `${path}.panelIds[${j}]`);
      if (!placementIds.has(value)) fail(`${path}.panelIds[${j}]`, 'ID tấm không tồn tại');
      if (assigned.has(value)) fail(`${path}.panelIds[${j}]`, 'một tấm không thể thuộc hai chuỗi điện hoặc bị lặp');
      assigned.add(value); return value;
    });
    return { id: id(c.id, `${path}.id`), name: text(c.name, c.id, `${path}.name`), mpptId: text(c.mpptId, '', `${path}.mpptId`, 100), panelIds };
  });
  uniqueIds(circuits, 'designModel.circuits');
  const rack = normalizeRack(raw.rack);
  const meta = raw.meta === undefined ? {} : jsonClone(object(raw.meta, 'designModel.meta'), 'designModel.meta');
  return { version: 2, footprint, zones, obstacles, members, panelPlacements, circuits, rack, meta };
}

function rectangle(x, z, width, length) {
  return [{ x: x - width / 2, z: z - length / 2 }, { x: x + width / 2, z: z - length / 2 }, { x: x + width / 2, z: z + length / 2 }, { x: x - width / 2, z: z + length / 2 }];
}
export function obstacleFootprint(obstacle, includeClearance = true) {
  const c = includeClearance ? obstacle.clearance : 0;
  if (obstacle.type === 'cylinder' || obstacle.type === 'tree') {
    const r = obstacle.radius + c;
    return Array.from({ length: 32 }, (_, i) => ({ x: obstacle.x + Math.cos(i * Math.PI / 16) * r, z: obstacle.z + Math.sin(i * Math.PI / 16) * r }));
  }
  return rectangle(obstacle.x, obstacle.z, obstacle.width + 2 * c, obstacle.length + 2 * c);
}
function makeRoof(THREE, points, elevation, pitchDeg, azimuthDeg, key, label, holes = []) {
  const angle = pitchDeg * Math.PI / 180, az = azimuthDeg * Math.PI / 180;
  const u = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
  const v = new THREE.Vector3(-Math.sin(az) * Math.cos(angle), Math.sin(angle), Math.cos(az) * Math.cos(angle));
  const n = new THREE.Vector3(Math.sin(az) * Math.sin(angle), Math.cos(angle), -Math.cos(az) * Math.sin(angle));
  const metrics = polygonMetrics(points), cx = (metrics.bounds.minX + metrics.bounds.maxX) / 2, cz = (metrics.bounds.minZ + metrics.bounds.maxZ) / 2;
  const centre = new THREE.Vector3(cx, elevation, cz);
  const heightAt = (x, z) => elevation - Math.tan(angle) * ((x - cx) * Math.sin(az) - (z - cz) * Math.cos(az));
  const pointAt = (x, z) => new THREE.Vector3(x, heightAt(x, z), z);
  const toLocal = p => { const d = pointAt(p.x, p.z).sub(centre); return { x: d.dot(u), z: d.dot(v) }; };
  const locals = points.map(toLocal), minU = Math.min(...locals.map(p => p.x)), maxU = Math.max(...locals.map(p => p.x)), minV = Math.min(...locals.map(p => p.z)), maxV = Math.max(...locals.map(p => p.z));
  const offsetU = (minU + maxU) / 2, offsetV = (minV + maxV) / 2;
  const origin = centre.clone().addScaledVector(u, offsetU).addScaledVector(v, offsetV);
  const validHoles = roofHoles(points, holes, `roof.${key}`);
  const contours = [points, ...validHoles];
  const indices = THREE.ShapeUtils.triangulateShape(points.map(p => new THREE.Vector2(p.x, p.z)), validHoles.map(h => h.map(p => new THREE.Vector2(p.x, p.z))));
  const flat = contours.flat(), positions = [];
  for (const triangle of indices) {
    const a = pointAt(flat[triangle[0]].x, flat[triangle[0]].z), b = pointAt(flat[triangle[1]].x, flat[triangle[1]].z), c = pointAt(flat[triangle[2]].x, flat[triangle[2]].z);
    if (new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).dot(n) < 0) positions.push(...a.toArray(), ...c.toArray(), ...b.toArray());
    else positions.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: 0xb9bec4, side: THREE.DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true; mesh.userData.designSlopeKey = key;
  const uLen = maxU - minU, vLen = maxV - minV;
  return { key, label, origin, u, v, n, uLen, vLen, uHalfAt: () => uLen / 2, mesh,
    poly: points.map(p => ({ ...p })), polyUV: locals.map(p => ({ x: p.x - offsetU, z: p.z - offsetV })),
    holes: validHoles.map(h => h.map(p => ({ ...p }))), pointAt, heightAt, planAreaM2: metrics.area - validHoles.reduce((s, h) => s + polygonMetrics(h).area, 0),
    areaM2: (metrics.area - validHoles.reduce((s, h) => s + polygonMetrics(h).area, 0)) / Math.cos(angle), pitchDeg, azimuthDeg };
}
function wallMesh(THREE, points, bottom, heightAt) {
  const positions = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length], ay = heightAt(a.x, a.z), by = heightAt(b.x, b.z);
    positions.push(a.x, bottom, a.z, b.x, bottom, b.z, b.x, by, b.z, a.x, bottom, a.z, b.x, by, b.z, a.x, ay, a.z);
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xe7e4dc, side: THREE.DoubleSide })); mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
function renderObstacle(THREE, o) {
  const group = new THREE.Group(); group.name = o.name;
  group.userData = { isDesignObstacle: true, designObstacleId: o.id, blocksLight: o.blocksLight, obstacleType: o.type };
  const passive = o.type === 'hole' || o.type === 'exclusion';
  let mesh;
  if (passive) {
    const positions = obstacleFootprint(o, false).map(p => new THREE.Vector3(p.x, o.y + 0.025, p.z)); positions.push(positions[0].clone());
    const geo = new THREE.BufferGeometry().setFromPoints(positions);
    mesh = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: o.type === 'hole' ? 0xef4444 : 0xf59e0b }));
    mesh.userData.isExclusionLine = true;
  } else {
    const isRound = o.type === 'cylinder' || o.type === 'tree';
    const geo = isRound ? new THREE.CylinderGeometry(o.radius, o.radius, o.height, 32) : new THREE.BoxGeometry(o.width, o.height, o.length);
    mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: o.type === 'tree' ? 0x4c8b47 : o.type === 'building' ? 0xb5aea0 : 0xa6b4bb }));
    mesh.position.set(o.x, o.y + o.height / 2, o.z);
    mesh.castShadow = o.blocksLight; mesh.receiveShadow = true;
  }
  mesh.userData.isDesignObstacle = true; mesh.userData.designObstacleId = o.id; mesh.userData.blocksLight = o.blocksLight;
  group.add(mesh);
  return group;
}
function plainBounds(THREE, group) {
  group.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(group);
  if (b.isEmpty()) return { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 }, size: { x: 0, y: 0, z: 0 }, empty: true };
  return { min: { x: b.min.x, y: b.min.y, z: b.min.z }, max: { x: b.max.x, y: b.max.y, z: b.max.z }, size: { x: b.max.x - b.min.x, y: b.max.y - b.min.y, z: b.max.z - b.min.z }, empty: false };
}

function convexIntersection(subject, clip) {
  let result = subject.map(p => ({ ...p }));
  const winding = metricsUnchecked(clip).winding;
  for (let i = 0; i < clip.length && result.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length], input = result; result = [];
    const side = p => winding * cross(a, b, p);
    let previous = input.at(-1), dp = side(previous);
    for (const current of input) {
      const dc = side(current);
      if ((dc >= -EPS) !== (dp >= -EPS)) {
        const t = dp / (dp - dc);
        result.push({ x: previous.x + t * (current.x - previous.x), z: previous.z + t * (current.z - previous.z) });
      }
      if (dc >= -EPS) result.push(current);
      previous = current; dp = dc;
    }
  }
  return result;
}

/** Builds additions only. With footprint:null, the caller retains its legacy roof. */
export function createDesignGeometry(THREE, raw, options = {}) {
  const model = normalizeDesignModel(raw);
  const wallH = optionalNumber(options.wallH, 3, 'options.wallH', 0.1, 200);
  // Custom footprint describes the physical roof boundary. No implicit offset:
  // automatic concave polygon expansion could silently change measured geometry.
  const group = new THREE.Group(); group.name = 'Design model v2';
  const roofGroup = new THREE.Group(); group.add(roofGroup);
  const slopes = [];
  const holesFor = key => model.obstacles.filter(o => o.type === 'hole' && (!o.slopeKey || o.slopeKey === key)).map(o => obstacleFootprint(o, false));
  let primaryReplacement = null;
  // A legacy flat slab retains its installation dimensions and its walls. Only
  // its physical mesh is replaced when a roof opening actually cuts that slab.
  if (!model.footprint && options.legacyMainSlope && options.legacyRoofPoints) {
    const legacy = options.legacyMainSlope;
    if (legacy.n?.y < 1 - EPS) fail('options.legacyMainSlope', 'chỉ hỗ trợ cắt lỗ mái chính bằng');
    const physicalPoints = checkedPolygon(options.legacyRoofPoints, 'options.legacyRoofPoints');
    const holes = roofHoles(physicalPoints, holesFor(legacy.key), 'options.legacyRoofPoints');
    if (holes.length) {
      const replacement = makeRoof(THREE, physicalPoints, legacy.origin.y, 0, 0, legacy.key, legacy.label, holes);
      const mesh = new THREE.Group(); mesh.name = 'Mái bằng có lỗ mở'; mesh.add(replacement.mesh);
      const bottom = legacy.origin.y - 0.25;
      mesh.add(wallMesh(THREE, physicalPoints, bottom, () => legacy.origin.y));
      holes.forEach(h => mesh.add(wallMesh(THREE, h, bottom, () => legacy.origin.y)));
      const polyUV = [{ x: -legacy.uLen / 2, z: -legacy.vLen / 2 }, { x: legacy.uLen / 2, z: -legacy.vLen / 2 }, { x: legacy.uLen / 2, z: legacy.vLen / 2 }, { x: -legacy.uLen / 2, z: legacy.vLen / 2 }];
      const poly = polyUV.map(p => { const point = legacy.origin.clone().addScaledVector(legacy.u, p.x).addScaledVector(legacy.v, p.z); return { x: point.x, z: point.z }; });
      const cutArea = holes.reduce((sum, hole) => { const clipped = convexIntersection(hole, poly); return sum + (clipped.length >= 3 ? metricsUnchecked(clipped).area : 0); }, 0);
      primaryReplacement = { slopeKey: legacy.key, mesh, previousMesh: legacy.mesh };
      legacy.mesh = mesh; legacy.holes = holes; legacy.poly = poly; legacy.polyUV = polyUV;
      legacy.planAreaM2 = metricsUnchecked(poly).area - cutArea; legacy.areaM2 = legacy.planAreaM2;
      legacy.physicalPlanAreaM2 = replacement.planAreaM2;
      legacy.heightAt = () => legacy.origin.y;
      legacy.pointAt = (x, z) => new THREE.Vector3(x, legacy.origin.y, z);
      roofGroup.add(mesh);
    }
  }
  if (model.footprint) {
    const slope = makeRoof(THREE, model.footprint, wallH + 0.45, 0, 0, 'bang', 'Mái bằng theo số đo', holesFor('bang'));
    roofGroup.add(slope.mesh); slopes.push(slope);
    const walls = wallMesh(THREE, model.footprint, 0, () => wallH + 0.2); group.add(walls);
    const slabEdge = wallMesh(THREE, model.footprint, wallH + 0.2, () => wallH + 0.45); group.add(slabEdge);
    slope.holes.forEach(h => group.add(wallMesh(THREE, h, wallH + 0.2, () => wallH + 0.45)));
  }
  model.zones.forEach(zone => {
    const key = `zone:${zone.id}`;
    const slope = makeRoof(THREE, zone.points, zone.elevation, zone.pitchDeg, zone.azimuthDeg, key, zone.name, holesFor(key));
    // An elevation at the centre must not produce a below-ground roof edge.
    if (zone.points.some(p => slope.heightAt(p.x, p.z) < -EPS)) fail(`designModel.zones.${zone.id}.elevation`, 'mặt mái nghiêng đi xuống dưới mặt đất');
    slopes.push(slope); roofGroup.add(slope.mesh);
    group.add(wallMesh(THREE, zone.points, 0, slope.heightAt));
  });
  const obstacles = model.obstacles.map(o => {
    const mesh = renderObstacle(THREE, o); group.add(mesh);
    return { ...o, mesh, footprint: obstacleFootprint(o), bounds: plainBounds(THREE, mesh) };
  });
  const memberBOM = calculateMemberBOM(model.members);
  model.members.forEach((member, i) => {
    const row = memberBOM.rows[i], a = new THREE.Vector3(member.a.x, member.a.y, member.a.z), b = new THREE.Vector3(member.b.x, member.b.y, member.b.z);
    const geo = new THREE.BoxGeometry(member.section.width_mm / 1000, row.lengthM, member.section.height_mm / 1000);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x7a8792 }));
    mesh.position.copy(a).add(b).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData = { isDesignMember: true, designMemberId: member.id, lengthM: row.lengthM, massKg: row.massKg, section: { ...member.section }, material: member.material };
    group.add(mesh);
  });
  return { group, slopes, obstacles, memberRows: memberBOM.rows, memberBOM, primaryReplacement, bounds: plainBounds(THREE, group), roofBounds: plainBounds(THREE, roofGroup) };
}
