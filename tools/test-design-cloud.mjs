// Cross-device project roundtrip against the actual VCC FastAPI routes and
// private local object store. No .env, credentials or external services load.
// node tools/test-design-cloud.mjs D:/SolarAuditorPro
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createProjectStore } from '../design-projects.js';
import { createVccProjectCloud } from '../design-cloud.js';

const vccRoot = process.argv[2] || process.env.VCC_REPO_DIR;
assert.ok(vccRoot && existsSync(path.join(vccRoot, 'backend/services/design_project_api.py')), 'Pass the VCC repository containing design_project_api.py');
const directory = mkdtempSync(path.join(tmpdir(), 've3d-project-cloud-test-'));
const python = `
import os,socket,uvicorn
from fastapi import FastAPI
from backend.services.design_project_api import register_design_project_routes
app=FastAPI()
register_design_project_routes(app,lambda:None)
sock=socket.socket();sock.bind(('127.0.0.1',0));sock.listen(128)
print('READY:'+str(sock.getsockname()[1]),flush=True)
uvicorn.Server(uvicorn.Config(app,log_level='error',access_log=False)).run(sockets=[sock])
`;
const child = spawn(process.env.PYTHON || 'python', ['-u', '-c', python], { cwd: vccRoot, windowsHide: true,
  env: { ...process.env, SALES_KIT_STORAGE: 'local', SALES_KIT_LOCAL_DIR: directory, RENDER: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
let errors = '';
child.stderr.on('data', value => { errors += value; });
try {
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Local VCC test server did not start: ' + errors.slice(-1000))), 15000);
    child.once('error', reject); child.once('exit', code => { clearTimeout(timer); reject(Error('Local VCC test server exited ' + code + ': ' + errors.slice(-1000))); });
    let output = ''; child.stdout.on('data', chunk => { output += chunk; const match = output.match(/READY:([0-9]+)/); if (match) { clearTimeout(timer); resolve(Number(match[1])); } });
  });
  const apiOrigin = 'http://127.0.0.1:' + port;
  let created;
  for (let i = 0; i < 30; i++) {
    try { const response = await fetch(apiOrigin + '/api/design-projects/workspaces', { method: 'POST' }); if (response.ok) { created = await response.json(); break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.ok(created?.owner_token, 'Real backend created a private owner workspace');
  const cloud = createVccProjectCloud({ apiOrigin, workspaceId: created.workspace_id, ownerToken: created.owner_token });
  const makeDevice = prefix => { const map = new Map(); let next = 0; return createProjectStore({ cloud, storage: { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) }, idFactory: () => prefix + '-' + ++next }); };
  const first = makeDevice('first'), second = makeDevice('second');
  const scene = { v: 1, panelSpec: { brand: 'LONGi', watt_wp: 650, length_mm: 2400, width_mm: 1200 }, roofOverhang_m: 0.8,
    designModel: { version: 2, faces: [{ id: 'face-A', polygon: [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 5 }] }] },
    survey: { surveyLocation: { province: 'Hà Nội', lat: 21.0285, lon: 105.8542 }, surveyPhotos: [{ photo_id: 'proof-1', dataUrl: 'data:image/jpeg;base64,AA==' }] },
    externalDevices: [{ item_id: 'battery-1', quantity: 1 }], strings: [{ id: 'string-1', count: 9, disabled: [2] }] };
  let project = first.create({ name: 'Two devices synthetic acceptance', scene, facts: { panels: 8, kwp: 5.2 }, sharedSurvey: scene.survey });
  project = first.duplicateVariant(project.id, { name: 'B', expectedRevision: project.revision });
  const synced = await first.sync(project.id, { expectedRevision: project.revision });
  assert.equal(synced.storage, 'local');
  console.log('PASS real VCC response identifies local test storage accurately');
  const listing = await second.listCloud(); assert.equal(listing.length, 1); assert.equal(listing[0].variantCount, 2);
  const loaded = await second.sync(listing[0].id, { direction: 'pull' });
  assert.deepEqual(loaded.project, project);
  console.log('PASS independent device restores both variants, custom geometry, spec, survey photo and equipment');
  project = first.updateVariant(project.id, { expectedRevision: project.revision, scene: { ...scene, houseW: 12 } });
  await first.sync(project.id, { expectedRevision: project.revision });
  const competing = second.updateVariant(loaded.project.id, { expectedRevision: loaded.project.revision, scene: { ...scene, houseW: 13 } });
  await assert.rejects(second.sync(competing.id, { expectedRevision: competing.revision }), error => error.code === 'PROJECT_CONFLICT');
  assert.equal(second.get(competing.id).variants.find(v => v.id === competing.activeVariantId).scene.houseW, 13);
  console.log('PASS actual remote compare-and-swap rejects stale second-device write and preserves its local edit');
  const privateResponse = await fetch(apiOrigin + '/api/design-projects/workspaces/' + created.workspace_id + '/projects/' + project.id);
  assert.equal(privateResponse.status, 404);
  console.log('PASS project and survey photos remain inaccessible without the owner capability');
} finally { child.kill(); }
