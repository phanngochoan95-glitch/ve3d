// Project/variant persistence. The scene remains the complete editor JSON,
// including survey photos; exports never replace it with a screenshot.
// Local operations are synchronous and check expectedRevision against fresh
// storage. Servers/adapters must provide atomic compare-and-swap for cloud writes.
export const PROJECT_SCHEMA_VERSION = 1;
export const PROJECT_STORAGE_KEY = 'solar3d.projects.v1';
const BUNDLE_KIND = 'solar3d-project-bundle';
const LIMIT = 24 * 1024 * 1024;
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);

export class ProjectStoreError extends Error {
  constructor(code, message, details = {}) { super(message); this.name = 'ProjectStoreError'; this.code = code; this.details = details; }
}
const fail = (code, message, details) => { throw new ProjectStoreError(code, message, details); };

function jsonClone(value) {
  let encoded;
  try {
    encoded = JSON.stringify(value, (key, item) => {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) throw Error('Unsafe property');
      if (typeof item === 'number' && !Number.isFinite(item)) throw Error('Non-finite number');
      if (['function', 'symbol', 'bigint'].includes(typeof item)) throw Error('Not JSON');
      return item;
    });
    if (encoded === undefined) throw Error('Missing JSON');
    if (new TextEncoder().encode(encoded).length > LIMIT) fail('PROJECT_TOO_LARGE', 'Dự án vượt giới hạn 24 MB; dữ liệu chưa được lưu.');
    return JSON.parse(encoded);
  } catch (error) {
    if (error instanceof ProjectStoreError) throw error;
    fail('PROJECT_INVALID', 'Dữ liệu dự án phải là JSON hợp lệ với các số hữu hạn.');
  }
}
function freeze(value) { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); for (const item of Object.values(value)) freeze(item); } return value; }
const snapshot = value => freeze(jsonClone(value));
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);
function nameOf(value, fallback) {
  const result = typeof value === 'string' ? value.trim() : '';
  if (result.length > 200) fail('PROJECT_INVALID', 'Tên dự án hoặc phương án dài quá 200 ký tự.');
  return result || fallback;
}
function validateScene(scene) {
  if (!object(scene)) fail('PROJECT_INVALID', 'Thiếu dữ liệu thiết kế của phương án.');
  return jsonClone(scene);
}
function validateProject(raw) {
  const p = jsonClone(raw);
  if (!object(p) || p.schemaVersion !== PROJECT_SCHEMA_VERSION || !identifier(p.id)
    || !Number.isSafeInteger(p.revision) || p.revision < 1 || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 200
    || typeof p.createdAt !== 'string' || !Number.isFinite(Date.parse(p.createdAt))
    || typeof p.updatedAt !== 'string' || !Number.isFinite(Date.parse(p.updatedAt))
    || !Array.isArray(p.variants) || !p.variants.length || p.variants.length > 30) fail('PROJECT_INVALID', 'Cấu trúc hoặc phiên bản dự án không hợp lệ.');
  const ids = new Set();
  for (const v of p.variants) {
    if (!object(v) || !identifier(v.id) || ids.has(v.id) || typeof v.name !== 'string' || !v.name.trim() || v.name.length > 200
      || !Number.isSafeInteger(v.revision) || v.revision < 1 || !object(v.scene) || !object(v.facts)
      || typeof v.createdAt !== 'string' || !Number.isFinite(Date.parse(v.createdAt))
      || typeof v.updatedAt !== 'string' || !Number.isFinite(Date.parse(v.updatedAt))) fail('PROJECT_INVALID', 'Phương án trùng mã, thiếu scene hoặc dữ liệu không hợp lệ.');
    ids.add(v.id);
  }
  if (!ids.has(p.activeVariantId) || p.sharedSurvey !== null && !object(p.sharedSurvey)) fail('PROJECT_INVALID', 'Phương án đang chọn hoặc hồ sơ khảo sát dùng chung không hợp lệ.');
  return p;
}

/**
 * cloud, when supplied, is an authenticated adapter, never a download:
 *   read({projectId}) -> {project, version} | null
 *   write({project, expectedVersion}) -> {project, version}
 * write MUST atomically reject a stale expectedVersion (null means create).
 * Optional list() returns remote summaries. Tokens belong to the adapter.
 */
export function createProjectStore({ storage, clock = () => new Date(), idFactory = () => crypto.randomUUID(), cloud = null, storageKey = PROJECT_STORAGE_KEY } = {}) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') fail('STORAGE_UNAVAILABLE', 'Chưa có bộ nhớ dự án trên máy này.');
  const now = () => { const date = new Date(clock()); if (!Number.isFinite(date.getTime())) fail('PROJECT_INVALID', 'Thời gian lưu dự án không hợp lệ.'); return date.toISOString(); };
  const makeId = () => { const id = idFactory(); if (!identifier(id)) fail('PROJECT_INVALID', 'Mã dự án không hợp lệ.'); return id; };
  function read() {
    let raw;
    try { raw = storage.getItem(storageKey); } catch { fail('STORAGE_READ_FAILED', 'Không đọc được bộ nhớ dự án.'); }
    if (raw === null || raw === undefined || raw === '') return { raw: raw ?? null, data: { schemaVersion: 1, storeRevision: 0, projects: [], cloudVersions: {} } };
    let data;
    try { data = JSON.parse(raw); } catch { fail('STORAGE_CORRUPT', 'Bộ nhớ dự án hỏng. Chưa ghi đè dữ liệu đang có.'); }
    if (!object(data) || data.schemaVersion !== 1 || !Number.isSafeInteger(data.storeRevision) || data.storeRevision < 0
      || !Array.isArray(data.projects) || !object(data.cloudVersions)) fail('STORAGE_CORRUPT', 'Bộ nhớ dự án có cấu trúc không được hỗ trợ; chưa ghi đè.');
    const ids = new Set();
    try { data.projects = data.projects.map(validateProject); } catch { fail('STORAGE_CORRUPT', 'Có dự án không hợp lệ trong bộ nhớ; chưa ghi đè.'); }
    for (const p of data.projects) { if (ids.has(p.id)) fail('STORAGE_CORRUPT', 'Mã dự án bị trùng trong bộ nhớ.'); ids.add(p.id); }
    return { raw, data };
  }
  function write(state) {
    state.data.storeRevision++;
    const encoded = JSON.stringify(jsonClone(state.data));
    try {
      // Detect an intervening tab update before replacing the shared envelope.
      if (storage.getItem(storageKey) !== state.raw && !(state.raw === null && storage.getItem(storageKey) == null)) fail('PROJECT_CONFLICT', 'Dự án đã thay đổi ở tab khác. Mở lại trước khi lưu.');
      if (typeof storage.compareAndSwap === 'function') {
        if (!storage.compareAndSwap(storageKey, state.raw, encoded)) fail('PROJECT_CONFLICT', 'Dự án đã thay đổi ở tab khác. Mở lại trước khi lưu.');
      } else storage.setItem(storageKey, encoded);
    } catch (error) {
      if (error instanceof ProjectStoreError) throw error;
      fail('STORAGE_WRITE_FAILED', 'Không lưu được dự án: bộ nhớ đầy hoặc bị chặn. Tải file dự án để giữ dữ liệu.');
    }
  }
  function find(state, projectId) { const p = state.data.projects.find(v => v.id === projectId); if (!p) fail('PROJECT_NOT_FOUND', 'Không tìm thấy dự án.'); return p; }
  function expect(p, expectedRevision) {
    if (!Number.isSafeInteger(expectedRevision)) fail('PROJECT_REVISION_REQUIRED', 'Cần phiên bản đã mở trước khi cập nhật dự án.');
    if (p.revision !== expectedRevision) fail('PROJECT_CONFLICT', 'Dự án đã có bản mới hơn. Mở lại hoặc tạo bản sao trước khi lưu.', { expectedRevision, actualRevision: p.revision });
  }
  function edit(projectId, options, change) {
    const state = read(), p = find(state, projectId); expect(p, options.expectedRevision);
    change(p, state); p.revision++; p.updatedAt = now();
    validateProject(p); write(state); return snapshot(p);
  }
  function variant(p, id = p.activeVariantId) { const v = p.variants.find(item => item.id === id); if (!v) fail('VARIANT_NOT_FOUND', 'Không tìm thấy phương án.'); return v; }
  function checkNewId(state, id) { if (state.data.projects.some(p => p.id === id)) fail('PROJECT_CONFLICT', 'Mã dự án đã tồn tại; chưa ghi đè.'); }
  const api = {
    list() { return snapshot(read().data.projects.map(p => ({ id: p.id, name: p.name, revision: p.revision, activeVariantId: p.activeVariantId, variantCount: p.variants.length, updatedAt: p.updatedAt }))); },
    get(projectId) { return snapshot(find(read(), projectId)); },
    create({ name, scene, facts = {}, sharedSurvey = null, variantName = 'Phương án A' } = {}) {
      const state = read(), id = makeId(), variantId = makeId(), ts = now(); checkNewId(state, id);
      const p = validateProject({ schemaVersion: 1, id, name: nameOf(name, 'Dự án mới'), revision: 1, createdAt: ts, updatedAt: ts,
        activeVariantId: variantId, sharedSurvey: jsonClone(sharedSurvey), variants: [{ id: variantId, name: nameOf(variantName, 'Phương án A'), revision: 1, scene: validateScene(scene), facts: jsonClone(facts), createdAt: ts, updatedAt: ts }] });
      state.data.projects.push(p); write(state); return snapshot(p);
    },
    duplicateVariant(projectId, options = {}) {
      return edit(projectId, options, p => {
        if (p.variants.length >= 30) fail('VARIANT_LIMIT', 'Mỗi dự án tối đa 30 phương án.');
        const from = variant(p, options.variantId), id = makeId(), ts = now();
        if (p.variants.some(v => v.id === id)) fail('PROJECT_CONFLICT', 'Mã phương án đã tồn tại.');
        p.variants.push({ ...jsonClone(from), id, name: nameOf(options.name, 'Bản sao ' + from.name), revision: 1, createdAt: ts, updatedAt: ts });
        p.activeVariantId = id;
      });
    },
    updateVariant(projectId, options = {}) {
      return edit(projectId, options, p => {
        const v = variant(p, options.variantId);
        if (own(options, 'scene')) v.scene = validateScene(options.scene);
        if (own(options, 'facts')) v.facts = jsonClone(options.facts);
        if (own(options, 'name')) v.name = nameOf(options.name, v.name);
        if (own(options, 'sharedSurvey')) p.sharedSurvey = jsonClone(options.sharedSurvey);
        if (own(options, 'projectName')) p.name = nameOf(options.projectName, p.name);
        v.revision++; v.updatedAt = now();
      });
    },
    selectVariant(projectId, options = {}) { return edit(projectId, options, p => { p.activeVariantId = variant(p, options.variantId).id; }); },
    removeVariant(projectId, options = {}) {
      return edit(projectId, options, p => {
        if (p.variants.length === 1) fail('VARIANT_LAST', 'Cần giữ ít nhất một phương án trong dự án.');
        const id = variant(p, options.variantId).id; p.variants = p.variants.filter(v => v.id !== id);
        if (p.activeVariantId === id) p.activeVariantId = p.variants[0].id;
      });
    },
    export(projectId) { return snapshot({ kind: BUNDLE_KIND, schemaVersion: 1, exportedAt: now(), project: find(read(), projectId) }); },
    import(bundle, options = {}) {
      let raw = bundle;
      if (typeof bundle === 'string') { try { raw = JSON.parse(bundle); } catch { fail('PROJECT_INVALID', 'File dự án không phải JSON hợp lệ.'); } }
      if (!object(raw) || raw.kind !== BUNDLE_KIND || raw.schemaVersion !== 1) fail('PROJECT_INVALID', 'File không đúng định dạng dự án hoặc phiên bản chưa được hỗ trợ.');
      const p = validateProject(raw.project), state = read(), ts = now();
      const mode = options.mode ?? 'new';
      if (mode === 'new') {
        p.id = makeId(); checkNewId(state, p.id); p.revision = 1; p.createdAt = ts; p.updatedAt = ts;
        state.data.projects.push(p);
      } else if (mode === 'replace') {
        const existing = find(state, options.projectId ?? p.id); expect(existing, options.expectedRevision);
        p.id = existing.id; p.revision = existing.revision + 1; p.createdAt = existing.createdAt; p.updatedAt = ts;
        state.data.projects[state.data.projects.indexOf(existing)] = p;
      } else fail('PROJECT_INVALID', 'Chế độ nhập dự án không hợp lệ.');
      validateProject(p); write(state); return snapshot(p);
    },
    async listCloud() {
      if (!cloud || typeof cloud.list !== 'function') fail('CLOUD_UNAVAILABLE', 'Chưa kết nối kho dự án dùng chung. Dự án hiện chỉ lưu trên máy này.');
      try { return snapshot(await cloud.list()); } catch (error) { if (error instanceof ProjectStoreError) throw error; fail(error.code === 'PROJECT_CONFLICT' ? error.code : 'CLOUD_FAILED', error.message || 'Không đọc được kho dự án dùng chung.'); }
    },
    async sync(projectId, options = {}) {
      if (!cloud || typeof cloud.read !== 'function' || typeof cloud.write !== 'function') fail('CLOUD_UNAVAILABLE', 'Chưa kết nối kho dự án dùng chung. Dự án hiện chỉ lưu trên máy này.');
      const direction = options.direction ?? 'push';
      try {
        if (direction === 'pull') {
          // Require a revision before replacing any existing local document.
          const before = read(), existing = before.data.projects.find(p => p.id === projectId);
          if (existing) expect(existing, options.expectedRevision);
          const remote = await cloud.read({ projectId });
          if (!remote) fail('PROJECT_NOT_FOUND', 'Không tìm thấy dự án trong kho dùng chung.');
          const p = validateRemote(remote, projectId), state = read(), current = state.data.projects.find(item => item.id === projectId);
          if (existing) { if (!current || current.revision !== existing.revision) fail('PROJECT_CONFLICT', 'Bản local đã thay đổi trong khi tải; chưa ghi đè.'); }
          else if (current) fail('PROJECT_CONFLICT', 'Dự án vừa được tạo trên máy này; chưa ghi đè.');
          if (current) state.data.projects[state.data.projects.indexOf(current)] = p; else state.data.projects.push(p);
          state.data.cloudVersions[projectId] = remote.version; write(state);
          return snapshot({ status: 'synced', project: p, version: remote.version, storage: remote.storage ?? 'remote' });
        }
        if (direction !== 'push') fail('PROJECT_INVALID', 'Hướng đồng bộ không hợp lệ.');
        const before = read(), p = find(before, projectId); expect(p, options.expectedRevision);
        const expectedVersion = before.data.cloudVersions[projectId] ?? null;
        const remote = await cloud.write({ project: snapshot(p), expectedVersion });
        const accepted = validateRemote(remote, projectId);
        if (JSON.stringify(accepted) !== JSON.stringify(p)) fail('CLOUD_INVALID', 'Kho dùng chung trả về dữ liệu khác bản đã gửi; chưa báo đồng bộ.');
        const state = read(), current = find(state, projectId);
        if ((state.data.cloudVersions[projectId] ?? null) !== expectedVersion) fail('PROJECT_CONFLICT', 'Một phiên đồng bộ khác đã cập nhật dự án. Mở lại trước khi tiếp tục.');
        state.data.cloudVersions[projectId] = remote.version; write(state);
        return snapshot({ status: current.revision === p.revision ? 'synced' : 'local-changes-pending', project: current, version: remote.version, syncedRevision: p.revision, storage: remote.storage ?? 'remote' });
      } catch (error) {
        if (error instanceof ProjectStoreError) throw error;
        fail(error.code === 'PROJECT_CONFLICT' ? error.code : 'CLOUD_FAILED', error.message || 'Chưa đồng bộ được dự án. Bản trên máy được giữ nguyên.');
      }
    },
  };
  function validateRemote(remote, id) {
    if (!object(remote) || typeof remote.version !== 'string' || !remote.version || remote.version.length > 200) fail('CLOUD_INVALID', 'Kho dùng chung không xác nhận phiên bản lưu.');
    const p = validateProject(remote.project); if (p.id !== id) fail('CLOUD_INVALID', 'Kho dùng chung trả về sai dự án.'); return p;
  }
  return Object.freeze(api);
}
