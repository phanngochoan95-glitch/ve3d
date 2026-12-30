import assert from 'node:assert/strict';
import { createProjectStore, PROJECT_STORAGE_KEY } from '../design-projects.js';

class MemoryStorage {
  values = new Map(); blocked = false;
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { if (this.blocked) throw Error('QuotaExceededError'); this.values.set(key, value); }
}
let count = 0;
const test = async (name, run) => { await run(); count++; console.log('PASS ' + name); };
const config = storage => { let id = 0; return { storage, idFactory: () => 'id-' + ++id, clock: () => '2026-12-30T01:00:00Z' }; };
const scene = { v: 1, houseW: 9, houseL: 11, panelSpec: { brand: 'LONGi', model: 'TEST620', watt_wp: 620, length_mm: 2400, width_mm: 1200 }, roofOverhang_m: 0.8,
  strings: [{ slopeKey: 'bang', count: 9, disabled: [2], cx: 1.234, cy: 2 }],
  survey: { surveyLocation: { province: 'Hà Nội', lat: 21.0285, lon: 105.8542 }, surveyPhotos: [{ photo_id: 'photo1', dataUrl: 'data:image/jpeg;base64,AA==' }] },
  externalDevices: [{ item_id: 'battery-1', quantity: 1, capacity_kwh: 15.36 }] };
const facts = { panels: 8, kwp: 4.96, bom: { railM: 42.4 }, grossMonthlyKwh: 560 };
const errorCode = code => error => error.code === code;

await test('A/B snapshots are independent, immutable, and retain complete scene evidence', () => {
  const store = createProjectStore(config(new MemoryStorage()));
  const input = structuredClone(scene); let p = store.create({ name: 'Khảo sát Hà Nội', scene: input, facts, sharedSurvey: scene.survey });
  const aId = p.activeVariantId; input.houseW = 30;
  assert.equal(p.variants[0].scene.houseW, 9);
  assert.throws(() => { p.variants[0].scene.houseW = 40; }, TypeError);
  p = store.duplicateVariant(p.id, { expectedRevision: p.revision, name: 'B — mái rộng' });
  const bId = p.activeVariantId;
  p = store.updateVariant(p.id, { variantId: bId, expectedRevision: p.revision, scene: { ...scene, houseW: 12 }, facts: { ...facts, panels: 12, kwp: 7.44 } });
  assert.equal(p.variants.find(v => v.id === aId).scene.houseW, 9);
  assert.equal(p.variants.find(v => v.id === bId).scene.houseW, 12);
  assert.equal(p.variants.find(v => v.id === bId).revision, 2);
  assert.deepEqual(p.sharedSurvey, scene.survey);
  assert.deepEqual(p.variants[1].scene.survey.surveyPhotos, scene.survey.surveyPhotos);
  p = store.selectVariant(p.id, { variantId: aId, expectedRevision: p.revision });
  assert.equal(p.activeVariantId, aId);
});
await test('fresh expected revisions reject stale tabs without overwriting either variant', () => {
  const storage = new MemoryStorage(), store = createProjectStore(config(storage)), peer = createProjectStore(config(storage));
  const p = store.create({ scene, facts });
  const changed = peer.updateVariant(p.id, { expectedRevision: p.revision, scene: { ...scene, houseW: 13 } });
  const before = storage.getItem(PROJECT_STORAGE_KEY);
  assert.throws(() => store.updateVariant(p.id, { expectedRevision: p.revision, scene }), errorCode('PROJECT_CONFLICT'));
  assert.throws(() => store.selectVariant(p.id, { variantId: p.activeVariantId }), errorCode('PROJECT_REVISION_REQUIRED'));
  assert.equal(storage.getItem(PROJECT_STORAGE_KEY), before);
  assert.equal(store.get(p.id).revision, changed.revision);
  assert.equal(store.get(p.id).variants[0].scene.houseW, 13);
});
await test('bundle JSON roundtrip preserves images, panel spec, overhang, facts, survey and outside equipment', () => {
  const store = createProjectStore(config(new MemoryStorage()));
  const p = store.create({ name: 'Nguồn', scene, facts, sharedSurvey: scene.survey });
  const bundle = store.export(p.id); const imported = store.import(JSON.stringify(bundle));
  assert.notEqual(imported.id, p.id);
  assert.deepEqual(imported.variants, p.variants);
  assert.deepEqual(imported.sharedSurvey, p.sharedSurvey);
  assert.equal(store.list().length, 2);
  const replacement = store.import(bundle, { mode: 'replace', projectId: imported.id, expectedRevision: imported.revision });
  assert.equal(replacement.revision, imported.revision + 1);
});
await test('invalid imports and final-variant removal are atomic', () => {
  const storage = new MemoryStorage(), store = createProjectStore(config(storage)), p = store.create({ scene, facts });
  const before = storage.getItem(PROJECT_STORAGE_KEY), bundle = structuredClone(store.export(p.id));
  bundle.project.activeVariantId = 'missing';
  assert.throws(() => store.import(bundle), errorCode('PROJECT_INVALID'));
  assert.throws(() => store.removeVariant(p.id, { variantId: p.activeVariantId, expectedRevision: p.revision }), errorCode('VARIANT_LAST'));
  assert.throws(() => store.updateVariant(p.id, { expectedRevision: p.revision, scene: { w: NaN } }), errorCode('PROJECT_INVALID'));
  assert.equal(storage.getItem(PROJECT_STORAGE_KEY), before);
});
await test('removing active B selects retained A without changing its geometry', () => {
  const store = createProjectStore(config(new MemoryStorage())); let p = store.create({ scene, facts }); const aId = p.activeVariantId;
  p = store.duplicateVariant(p.id, { expectedRevision: p.revision });
  p = store.removeVariant(p.id, { expectedRevision: p.revision, variantId: p.activeVariantId });
  assert.equal(p.activeVariantId, aId); assert.deepEqual(p.variants[0].scene, scene);
});
await test('quota errors preserve previous saved data and never produce a success result', () => {
  const storage = new MemoryStorage(), store = createProjectStore(config(storage)), p = store.create({ scene, facts });
  const before = storage.getItem(PROJECT_STORAGE_KEY); storage.blocked = true;
  assert.throws(() => store.updateVariant(p.id, { expectedRevision: p.revision, scene: { ...scene, houseW: 20 } }), errorCode('STORAGE_WRITE_FAILED'));
  assert.equal(storage.getItem(PROJECT_STORAGE_KEY), before);
});
await test('corrupted local storage remains untouched instead of silently creating a blank project list', () => {
  const storage = new MemoryStorage(); storage.setItem(PROJECT_STORAGE_KEY, '{broken');
  assert.throws(() => createProjectStore(config(storage)).create({ scene }), errorCode('STORAGE_CORRUPT'));
  assert.equal(storage.getItem(PROJECT_STORAGE_KEY), '{broken');
});
await test('an intervening storage update is detected before write', () => {
  const storage = new MemoryStorage(), store = createProjectStore(config(storage)), p = store.create({ scene });
  const original = storage.getItem.bind(storage); let reads = 0;
  storage.getItem = key => { const value = original(key); if (++reads === 2) { const data = JSON.parse(value); data.storeRevision++; storage.values.set(key, JSON.stringify(data)); return storage.values.get(key); } return value; };
  assert.throws(() => store.updateVariant(p.id, { expectedRevision: p.revision, scene }), errorCode('PROJECT_CONFLICT'));
});
await test('missing cloud is reported accurately rather than treating a local export as sync', async () => {
  const store = createProjectStore(config(new MemoryStorage())), p = store.create({ scene });
  await assert.rejects(store.sync(p.id, { expectedRevision: p.revision }), errorCode('CLOUD_UNAVAILABLE'));
});

function remoteMemory() {
  const rows = new Map(); let n = 0;
  return {
    rows,
    async read({ projectId }) { return rows.has(projectId) ? structuredClone(rows.get(projectId)) : null; },
    async write({ project, expectedVersion }) {
      const previous = rows.get(project.id);
      if ((previous?.version ?? null) !== expectedVersion) throw Object.assign(Error('Remote revision conflict'), { code: 'PROJECT_CONFLICT' });
      const result = { project: structuredClone(project), version: 'remote-' + ++n }; rows.set(project.id, result); return structuredClone(result);
    },
  };
}
await test('authenticated adapter contract supports a second device and rejects competing cloud updates', async () => {
  const cloud = remoteMemory(), store = createProjectStore({ ...config(new MemoryStorage()), cloud }), other = createProjectStore({ ...config(new MemoryStorage()), cloud });
  let p = store.create({ scene, facts }); await store.sync(p.id, { expectedRevision: p.revision });
  const loaded = await other.sync(p.id, { direction: 'pull' }); assert.deepEqual(loaded.project.variants[0].scene, scene);
  const b = other.updateVariant(p.id, { expectedRevision: loaded.project.revision, scene: { ...scene, houseW: 13 } });
  p = store.updateVariant(p.id, { expectedRevision: p.revision, scene: { ...scene, houseW: 12 } }); await store.sync(p.id, { expectedRevision: p.revision });
  await assert.rejects(other.sync(b.id, { expectedRevision: b.revision }), errorCode('PROJECT_CONFLICT'));
  assert.equal(other.get(b.id).variants[0].scene.houseW, 13);
});
await test('edits made during an upload survive and are explicitly reported as not yet synced', async () => {
  const cloud = remoteMemory(); const original = cloud.write.bind(cloud); let finish;
  cloud.write = input => new Promise(resolve => { finish = async () => resolve(await original(input)); });
  const store = createProjectStore({ ...config(new MemoryStorage()), cloud }); let p = store.create({ scene });
  const syncing = store.sync(p.id, { expectedRevision: p.revision });
  p = store.updateVariant(p.id, { expectedRevision: p.revision, scene: { ...scene, houseW: 14 } });
  await finish(); const result = await syncing;
  assert.equal(result.status, 'local-changes-pending'); assert.equal(result.project.variants[0].scene.houseW, 14);
  assert.equal(cloud.rows.get(p.id).project.variants[0].scene.houseW, 9);
});
await test('a remote payload with the wrong project id is never imported', async () => {
  const backing = createProjectStore(config(new MemoryStorage())); const p = backing.create({ scene });
  const store = createProjectStore({ ...config(new MemoryStorage()), cloud: { read: async () => ({ project: p, version: 'remote-1' }), write: async () => {} } });
  await assert.rejects(store.sync('different-project', { direction: 'pull' }), errorCode('CLOUD_INVALID'));
  assert.equal(store.list().length, 0);
});
console.log(`Design projects: ${count}/${count} checks passed`);
