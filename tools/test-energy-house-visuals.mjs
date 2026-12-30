// Geometry, animation and lighting checks with real Three.js. No WebGL or image comparison.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../vendor/three/three.module.js';
import {createPresentationSite} from '../energy-site.js';
import { createHouseAppliance } from '../energy-appliances.js';
import { createEnergyWeather } from '../energy-weather.js';
import { calculateEnergyFlow } from '../energy-model.js';

registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'three') return next(new URL('../vendor/three/three.module.js', import.meta.url).href, context);
  if (specifier.startsWith('three/addons/')) return next(new URL('../vendor/' + specifier, import.meta.url).href, context);
  return next(specifier, context);
} });
globalThis.document = { hidden: false };
const { createEnergyHouse } = await import('../energy-house.js');
const { createEnergyScene } = await import('../energy-scene.js');
const { disposeEnergyObjects } = await import('../energy-equipment.js');
const ids = ['lamp', 'fridge', 'fan', 'tv', 'washer'];

function get(root, name) {
  const child = root.getObjectByName(name);
  assert.ok(child, 'Missing ' + name);
  return child;
}
function glowing(mesh) {
  const m = mesh.material;
  return !!m?.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0;
}
function pose(object) {
  object.updateWorldMatrix(true, false);
  return object.matrixWorld.toArray();
}

test('compact appliances retain their proportions, have finite geometry and rest on their origin', () => {
  for (const id of ids) {
    const { root } = createHouseAppliance(T, id);
    const bounds = new T.Box3().setFromObject(root, true);
    const size = bounds.getSize(new T.Vector3());
    assert.ok(size.toArray().every(n => Number.isFinite(n) && n > 0), id);
    assert.ok(Math.abs(bounds.min.y) < 1e-5, id + ' floats or clips through its support');
    const smaller = createHouseAppliance(T, id, { height: size.y * .6 });
    const scaled = new T.Box3().setFromObject(smaller.root, true).getSize(new T.Vector3());
    assert.ok(scaled.distanceTo(size.multiplyScalar(.6)) < 1e-5, id + ' distorted by resizing');
    disposeEnergyObjects(root);
    disposeEnergyObjects(smaller.root);
  }
});

test('powered TV illuminates only the display and status LED, and the picture disappears without power', () => {
  const tv = createHouseAppliance(T, 'tv');
  const picture = get(tv.root, 'tv-active-display');
  const screen = get(tv.root, 'tv-screen');
  for (const on of [true, false, true]) {
    tv.setPowered(on);
    assert.equal(picture.visible, on);
    assert.equal(glowing(screen), on);
    tv.root.traverseVisible(part => {
      if (!glowing(part)) return;
      assert.ok(on && (part === tv.indicator || part.name.startsWith('tv-screen')), 'Unexpected glow on ' + part.name);
    });
  }
  disposeEnergyObjects(tv.root);
});

for (const [id, moving, fixed] of [
  ['fan', 'fan-blade-0', 'fan-mount'],
  ['washer', 'washer-drum-paddle', 'washer-casing'],
]) test(id + ' moves only its working parts while powered and freezes on loss of supply', () => {
  const device = createHouseAppliance(T, id);
  const part = get(device.root, moving), casing = get(device.root, fixed);
  device.root.position.set(1, 2, -3);
  device.root.rotation.y = .35;
  const housing = pose(casing), initial = pose(part);
  device.setPowered(true);
  device.tick(.75);
  const running = pose(part);
  assert.notDeepEqual(running, initial);
  device.setPowered(false);
  device.tick(1.5);
  assert.deepEqual(pose(part), running);
  device.setPowered(true);
  device.tick(2);
  assert.notDeepEqual(pose(part), running);
  assert.deepEqual(pose(casing), housing);
  disposeEnergyObjects(device.root);
});

function fixture(houseW = 9, houseL = 11, wallH = 3, houseAngle = 0) {
  const state = { houseW, houseL, wallH, houseAngle, roofType: 'bang', roofAngle: 0 };
  const scene = new T.Scene(), houseGroup = new T.Group();
  const roof = new T.Mesh(new T.BoxGeometry(houseW, .1, houseL), new T.MeshStandardMaterial());
  roof.position.y = wallH + .05;
  houseGroup.add(roof);
  houseGroup.rotation.y = houseAngle * Math.PI / 180;
  houseGroup.updateMatrixWorld(true);
  scene.add(houseGroup);
  const camera = new T.PerspectiveCamera(45, 1.5, .1, 1000);
  camera.position.set(8, 9, 13);
  const controls = { target: new T.Vector3(), minDistance: 2, maxDistance: 90,
    dispatchEvent() {}, update() { camera.lookAt(this.target); camera.updateMatrixWorld(); } };
  const renderer = { localClippingEnabled: false, toneMappingExposure: 1,
    domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 600 }) } };
  return { THREE: T, state, scene, houseGroup, camera, controls, renderer,
    getSlopes: () => [{ mesh: roof }], sunPathGroup: () => null, roofDimGroups: () => [] };
}

test('all five roofs keep finite batched exteriors, including offset ridges and a collapsed gable side',()=>{
  for(const roofType of ['ton','ngoi','nhat','bang','hai_doc_bang']){
    for(const [w,l,h,angle,ridgePct,midFlatPct] of [[4,4,2.6,90,20,40],[9,11,3,0,50,40],[30,25,4.5,217,80,70]]){
      const api=fixture(w,l,h,angle);
      Object.assign(api.state,{roofType,roofAngle:32,ridgePct,midFlatPct});
      const before=JSON.stringify(api.state);
      const scene=createPresentationSite(T,api.scene,api,{hx:w/2,hz:l/2,scale:1,designer:true});
      const exterior=get(scene.site,'house-exterior');
      const meshes=exterior.children.filter(m=>m.isInstancedMesh);
      assert.ok(meshes.length<=10&&meshes.reduce((n,m)=>n+m.count,0)>100);
      for(const mesh of meshes)assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
      assert.ok(new T.Box3().setFromObject(exterior).max.y<h+w/2*Math.tan(32*Math.PI/180)+.55);
      assert.equal(JSON.stringify(api.state),before);
      disposeEnergyObjects(api.scene);
    }
  }
});

test('porch light, windows, roof cut, rain and interior follow the presentation state',()=>{
  const api=fixture(9,11,3,31);
  const site=createPresentationSite(T,api.scene,api,{hx:7,hz:8,scale:1});
  const exterior=get(site.site,'house-exterior');
  const porch=get(exterior,'energy-porch'),window=get(exterior,'house-window-glass');
  const set=(lit,open=false,interior=false)=>site.update({lit,weather:'night',raining:true,open,interior});
  set(true);site.tick(.53);
  assert.ok(exterior.visible&&porch.intensity>0&&glowing(window));
  assert.ok(get(site.site,'energy-puddles').visible);
  assert.deepEqual(pose(exterior),pose(api.houseGroup));
  set(false);assert.equal(porch.intensity,0);assert.ok(!glowing(window));
  set(true,true);assert.ok(!exterior.visible&&site.site.visible);assert.equal(porch.intensity,0);
  set(true,true,true);assert.equal(site.site.visible,false);
  set(true);assert.ok(exterior.visible&&site.site.visible&&glowing(window));
  disposeEnergyObjects(api.scene);
});

function checkPower(room, powered) {
  for (const id of ids) {
    const holder = get(room, 'house-device-' + id);
    const on = powered.includes(id);
    assert.equal(glowing(get(holder, id + '-power-indicator')), on, id + ' LED');
    assert.equal(glowing(get(room, 'house-circuit-' + id)), on, id + ' cable');
    assert.equal(get(room, 'house-arrow-' + id).visible, on, id + ' flow arrow');
    if (!on) holder.traverseVisible(part => assert.ok(!glowing(part), 'Unpowered light on ' + part.name));
  }
  assert.equal(get(room, 'tv-active-display').visible, powered.includes('tv'));
  const lampOn = powered.includes('lamp');
  assert.equal(glowing(get(room, 'lamp-bulb')), lampOn);
  assert.equal(get(room, 'energy-house-lamp-light').intensity > 0, lampOn);
  assert.equal(get(room, 'energy-house-room-light').intensity > 0, lampOn);
  assert.equal(get(room, 'energy-house-light-pools').visible, lampOn);
}

test('powered floor lighting covers a real surface and becomes more pronounced in rain and at night', t => {
  const api = fixture(), house = createEnergyHouse(api, api.scene);
  t.after(() => { house.dispose(); disposeEnergyObjects(api.scene); });
  house.setOpen(true);
  const pools = get(house.room, 'energy-house-light-pools');
  const { index, attributes: { position, color } } = pools.geometry;
  // Coincident glow rings can be visible in the scene graph yet rasterize no pixels.
  let area = 0;
  const triangle = new T.Triangle();
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    triangle.setFromAttributeAndIndices(position, a, b, c);
    area += triangle.getArea() * (color.getW(a) + color.getW(b) + color.getW(c)) / 3;
  }
  assert.ok(area > .5, 'Power-on lighting has no visible footprint');
  const intensity = weather => {
    house.update(calculateEnergyFlow({ installedKwp: 5.58, weather }));
    return pools.material.opacity;
  };
  const sun = intensity('sun'), rain = intensity('rain'), night = intensity('night');
  assert.ok(sun > 0 && rain > sun && night > rain);
});

test('night blackout, EPS, reserve cut-off and power restoration update the same room in place', async t => {
  const api = fixture();
  const scene = createEnergyScene(api, { sun: new T.DirectionalLight(), sunMesh: new T.Group(), resize() {} });
  t.after(() => { scene.dispose(); disposeEnergyObjects(api.houseGroup); });
  await scene.houseReady;
  scene.setHouseOpen(true);
  const room = get(scene.group, 'energy-house-interior');
  const night = { installedKwp: 5.58, weather: 'night', loadKw: 2.5, batterySoc: 65 };
  for (const [topology, gridAvailable, batterySoc, supplied] of [
    ['grid', true, 65, ids], ['grid', false, 65, []],
    ['hybrid', false, 65, ids], ['hybrid', false, 20, []], ['hybrid', true, 20, ids],
  ]) {
    scene.update(calculateEnergyFlow({ ...night, topology, gridAvailable, batterySoc }));
    checkPower(room, supplied);
  }
});

test('night rain continues during a blackout while street and household lighting follow their own supplies', t => {
  const api = fixture(), house = createEnergyHouse(api, api.scene);
  const sky = createEnergyWeather(T, api.scene, api.camera);
  t.after(() => { house.dispose(); disposeEnergyObjects(api.scene); });
  house.setOpen(true);
  const shower = get(api.scene, 'weather-rain-shower');
  const uniforms = get(api.scene, 'energy-sky').material.uniforms;
  const drops = shower.children[0].geometry.attributes.position;
  function update(time, gridAvailable, batterySoc, nightRain) {
    const flow = calculateEnergyFlow({ weather: 'night', installedKwp: 5.58, loadKw: 2.5, gridAvailable, batterySoc });
    assert.equal(flow.pvKw, 0);
    house.update(flow);
    sky.update(flow.config.weather, { nightRain, gridAvailable });
    sky.tick(time);
    assert.equal(shower.visible, nightRain);
    assert.equal(uniforms.night.value, 1);
    assert.equal(uniforms.rain.value, Number(nightRain));
    assert.equal(uniforms.grid.value, Number(gridAvailable));
  }
  update(1, false, 20, true);
  checkPower(house.room, []);
  const start = drops.getY(0);
  update(1.1, false, 65, true);
  assert.ok(drops.getY(0) < start, 'Rain should keep falling without grid power');
  checkPower(house.room, ids);
  update(1.2, true, 20, false);
  checkPower(house.room, ids);
});

test('rain with limited EPS leaves the washing machine dark and still until the grid returns', async t => {
  const api = fixture(), house = createEnergyHouse(api, api.scene);
  t.after(() => { house.dispose(); disposeEnergyObjects(api.scene); });
  await house.ready;
  house.setOpen(true);
  const flow = gridAvailable => calculateEnergyFlow({ installedKwp: 5.58, weather: 'rain', loadKw: 5,
    topology: 'hybrid', batterySoc: 65, batteryKw: 3, gridAvailable });
  house.update(flow(false));
  checkPower(house.room, ['lamp', 'fridge', 'fan', 'tv']);
  const drum = get(house.room, 'washer-drum'), rotor = get(house.room, 'fan-rotor');
  house.tick(1);
  const paused = pose(drum), turning = pose(rotor);
  house.tick(2);
  assert.deepEqual(pose(drum), paused);
  assert.notDeepEqual(pose(rotor), turning);
  house.update(flow(true));
  checkPower(house.room, ids);
  house.tick(3);
  assert.notDeepEqual(pose(drum), paused);
});

test('appliances stay within the house and their inspection targets follow the rotated room', async () => {
  for (const [w, l, h, angle] of [[4, 4, 2.6, 0], [4, 5, 3, 90], [9, 11, 3, 270], [20, 30, 4.5, 0]]) {
    const api = fixture(w, l, h, angle), house = createEnergyHouse(api, api.scene);
    await house.ready;
    house.setOpen(true);
    house.tick(.5);
    api.scene.updateMatrixWorld(true);
    const roomBox = new T.Box3(new T.Vector3(-w / 2, 0, -l / 2), new T.Vector3(w / 2, h, l / 2))
      .applyMatrix4(api.houseGroup.matrixWorld).expandByScalar(1e-5);
    const boxes = [];
    for (const id of ids) {
      const box = new T.Box3().setFromObject(get(house.room, 'appliance-' + id), true);
      assert.ok(!box.isEmpty() && roomBox.containsBox(box), id + ' exceeds ' + w + '×' + l + ' room');
      assert.ok(box.containsPoint(house.appliancePoint(id)), id + ' close-up misses device at ' + angle + '°');
      for (const [other, bounds] of boxes) assert.ok(!box.intersectsBox(bounds), id + ' overlaps ' + other);
      boxes.push([id, box]);
    }
    house.dispose();
    disposeEnergyObjects(api.scene);
  }
});

test('interior focus hides the roof and a replacement PV asset until returning to the overview', () => {
  const api = fixture(), house = createEnergyHouse(api, api.scene);
  const panel = () => new T.Mesh(new T.BoxGeometry(1, .04, 2), new T.MeshStandardMaterial());
  const first = panel(), second = panel();
  api.scene.add(first, second);
  house.setOpen(true);
  house.setPanelAsset(first);
  house.setInteriorView(true);
  assert.ok(!house.roof.visible && !first.visible && house.room.visible);
  house.setPanelAsset(second);
  assert.equal(second.visible, false, 'Late PV load must not cover the selected room');
  house.setInteriorView(false);
  assert.ok(house.roof.visible && second.visible && house.room.visible);
  house.setOpen(false);
  assert.ok(api.houseGroup.visible && !house.room.visible && !house.roof.visible && second.visible);
  house.dispose();
  disposeEnergyObjects(api.scene);
});
