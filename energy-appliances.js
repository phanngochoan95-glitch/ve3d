// Original illustrative home appliances. Dimensions describe these drawings,
// not surveyed products, nameplate ratings, or an electrical specification.
// The caller owns positioning; every root is +Y up, +Z front, with its base at 0.
export const HOUSE_APPLIANCE_PALETTE = Object.freeze({
  cream: 0xe9e7dd, porcelain: 0xf7f5eb, sage: 0x8caaa0,
  charcoal: 0x283c43, dark: 0x182a31, metal: 0x9aaba9,
  wood: 0xae8058, amber: 0xffd598, active: 0x48b58b, idle: 0x72817f,
});

const DEFAULT_HEIGHTS = Object.freeze({ lamp: 1.55, fridge: 1.80, fan: .42, tv: .70, washer: .87 });

export function createHouseAppliance(T, id, { height = DEFAULT_HEIGHTS[id] } = {}) {
  if (!(id in DEFAULT_HEIGHTS)) throw new Error('Unknown illustrative appliance: ' + id);
  if (!Number.isFinite(height) || height <= 0) throw new RangeError('Appliance height must be a positive number in metres.');
  const C = HOUSE_APPLIANCE_PALETTE;
  const root = new T.Group(), art = new T.Group();
  root.name = 'appliance-' + id;
  root.userData.applianceId = id;
  root.userData.illustrative = true;
  root.add(art);
  const materialCache = new Map(), geometryCache = new Map(), poweredMaterials = [];
  let powered = false, indicator, movingPart = null, activeDisplay = null;

  function material(color, options = {}) {
    const key = JSON.stringify([color, options]);
    if (!materialCache.has(key)) materialCache.set(key, new T.MeshStandardMaterial({ color, roughness: .68, metalness: .035, emissiveIntensity: 0, ...options }));
    return materialCache.get(key);
  }
  const casing = material(C.cream), porcelain = material(C.porcelain), dark = material(C.charcoal);
  const rubber = material(C.dark, { roughness: .94 });
  const brushed = material(C.metal, { roughness: .38, metalness: .52 });
  function mesh(parent, name, geometry, mat, position = [0, 0, 0]) {
    const result = new T.Mesh(geometry, mat);
    result.name = name;
    result.position.set(...position);
    result.castShadow = true;
    result.receiveShadow = true;
    parent.add(result);
    return result;
  }
  function roundedGeometry(w, h, d, radius = .025) {
    const key = [w, h, d, radius].join(':');
    if (geometryCache.has(key)) return geometryCache.get(key);
    const bevel = Math.min(.008, w * .10, h * .10, d * .20);
    const x = w / 2 - bevel, y = h / 2 - bevel;
    const r = Math.max(.001, Math.min(radius - bevel, x, y));
    const shape = new T.Shape();
    shape.moveTo(-x + r, -y);
    shape.lineTo(x - r, -y); shape.quadraticCurveTo(x, -y, x, -y + r);
    shape.lineTo(x, y - r); shape.quadraticCurveTo(x, y, x - r, y);
    shape.lineTo(-x + r, y); shape.quadraticCurveTo(-x, y, -x, y - r);
    shape.lineTo(-x, -y + r); shape.quadraticCurveTo(-x, -y, -x + r, -y);
    const geometry = new T.ExtrudeGeometry(shape, { depth: d - bevel * 2, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: bevel, bevelThickness: bevel, curveSegments: 3 });
    geometry.translate(0, 0, -d / 2 + bevel);
    geometryCache.set(key, geometry);
    return geometry;
  }
  function box(parent, name, size, mat, position, radius = .025, outline = false) {
    const result = mesh(parent, name, roundedGeometry(...size, radius), mat, position);
    if (outline) {
      const edge = new T.LineSegments(new T.EdgesGeometry(result.geometry, 38), new T.LineBasicMaterial({ color: C.charcoal, transparent: true, opacity: .20 }));
      edge.name = name + '-outline'; result.add(edge);
    }
    return result;
  }
  function cylinder(parent, name, radius, length, mat, position, topRadius = radius) {
    return mesh(parent, name, new T.CylinderGeometry(topRadius, radius, length, 20), mat, position);
  }
  function disk(parent, name, radius, mat, position) {
    const result = mesh(parent, name, new T.CircleGeometry(radius, 28), mat, position);
    result.castShadow = false;
    return result;
  }
  function ring(parent, name, radius, tube, mat, position) {
    return mesh(parent, name, new T.TorusGeometry(radius, tube, 6, 32), mat, position);
  }
  function contactShadow(width, depth) {
    const shadow = disk(art, id + '-contact-shadow', 1, new T.MeshBasicMaterial({ color: 0x3c4840, transparent: true, opacity: .095, depthWrite: false }), [0, .002, 0]);
    shadow.scale.set(width / 2, depth / 2, 1); shadow.rotation.x = -Math.PI / 2;
    shadow.receiveShadow = false;
  }
  function feet(width, depth, y = .03, radius = .026) {
    for (const x of [-width / 2, width / 2]) for (const z of [-depth / 2, depth / 2]) cylinder(art, id + '-rubber-foot', radius, y * 2, rubber, [x, y, z]);
  }
  function led(parent, position, radius = .010) {
    // Kept separate from the casing so status never makes the entire body glow.
    indicator = mesh(parent, id + '-power-indicator', new T.SphereGeometry(radius, 10, 6), new T.MeshStandardMaterial({ color: C.idle, roughness: .5, emissive: C.active, emissiveIntensity: 0 }), position);
    indicator.castShadow = false;
    return indicator;
  }
  function poweredMaterial(mat, color, intensity) {
    poweredMaterials.push({ mat, color, intensity });
    return mat;
  }

  if (id === 'fridge') {
    contactShadow(.79, .70); feet(.56, .47);
    box(art, 'fridge-casing', [.78, 1.74, .66], casing, [0, .93, 0], .050, true);
    box(art, 'fridge-door-gasket', [.741, 1.69, .018], rubber, [0, .925, .334], .032);
    box(art, 'fridge-upper-door', [.733, .495, .056], porcelain, [0, 1.51, .356], .031);
    box(art, 'fridge-lower-door', [.733, 1.165, .056], porcelain, [0, .659, .356], .031);
    const handles = new T.Group(); handles.name = 'fridge-handles'; art.add(handles);
    box(handles, 'fridge-freezer-handle', [.028, .325, .038], brushed, [.285, 1.47, .406], .014);
    box(handles, 'fridge-main-handle', [.028, .49, .038], brushed, [.285, .955, .406], .014);
    box(art, 'fridge-control-display', [.128, .057, .008], dark, [-.13, 1.51, .389], .009);
    const display = poweredMaterial(material(0x86afa5, { emissive: 0x84c3af, emissiveIntensity: 0, roughness: .38 }), 0x84c3af, .28);
    box(art, 'fridge-display-mark', [.049, .005, .005], display, [-.142, 1.518, .395], .001);
    box(art, 'fridge-display-mark-small', [.023, .005, .005], display, [-.15, 1.502, .395], .001);
    box(art, 'fridge-bottom-plinth', [.66, .043, .018], dark, [0, .096, .385], .009);
    led(art, [-.087, 1.51, .396], .006);
  }

  if (id === 'tv') {
    const screenMaterial = poweredMaterial(new T.MeshStandardMaterial({ color: 0x101923, roughness: .34, metalness: .04, emissive: 0x326770, emissiveIntensity: 0 }), 0x4284ad, .30);
    box(art, 'tv-casing', [1.16, .59, .049], dark, [0, .405, 0], .027, true);
    box(art, 'tv-screen', [1.105, .534, .008], screenMaterial, [0, .409, .028], .016);
    for (const x of [-.395, .395]) {
      const leg = box(art, 'tv-stand-neck', [.030, .125, .036], dark, [x, .082, 0], .009);
      leg.rotation.z = x < 0 ? -.25 : .25;
      box(art, 'tv-stand-foot', [.235, .021, .17], rubber, [x, .0105, .013], .010);
    }
    box(art, 'tv-lower-bezel', [.30, .012, .007], material(0x41595e), [0, .129, .029], .003);
    activeDisplay = new T.Group(); activeDisplay.name = 'tv-active-display'; art.add(activeDisplay);
    const artwork = (color, emission = .09) => poweredMaterial(material(color, { emissive: color, emissiveIntensity: 0, roughness: .65 }), color, emission);
    const sea = mesh(activeDisplay, 'tv-screen-water', new T.PlaneGeometry(1.073, .147), artwork(0x50bab0,.29), [0, .247, .034]);
    sea.castShadow = false;
    const peak = new T.Shape();
    peak.moveTo(-.531,.28);peak.lineTo(-.531,.374);
    peak.quadraticCurveTo(-.27,.463,-.17,.398);
    peak.lineTo(.087,.513);peak.quadraticCurveTo(.12,.532,.151,.499);
    peak.lineTo(.358,.324);peak.lineTo(.532,.318);peak.lineTo(.532,.28);peak.closePath();
    const mountains=mesh(activeDisplay,'tv-screen-peaks',new T.ShapeGeometry(peak),artwork(0x599bb2,.28),[0,0,.033]);
    mountains.castShadow=false;
    const hill = new T.Shape(); hill.moveTo(-.536, .175); hill.lineTo(-.536, .307); hill.quadraticCurveTo(-.34, .47, -.12, .344); hill.quadraticCurveTo(.04, .43, .26, .284); hill.lineTo(.536, .25); hill.lineTo(.536, .175); hill.closePath();
    const land = mesh(activeDisplay, 'tv-screen-landscape', new T.ShapeGeometry(hill), artwork(0x598968,.23), [0, 0, .037]); land.castShadow = false;
    disk(activeDisplay, 'tv-screen-sun', .047, artwork(0xffcb66, .31), [.297, .565, .035]);
    box(activeDisplay, 'tv-screen-horizon', [.56, .003, .002], artwork(0xb1cdc1), [.18, .296, .036], .001);
    for(const [x,y,w] of [[.39,.286,.103],[.331,.271,.062],[.435,.26,.078]])
      box(activeDisplay,'tv-screen-glint',[w,.005,.001],artwork(0xffe69a,.30),[x,y,.038],.001);
    led(art, [.489, .132, .029], .0045);
  }

  if (id === 'washer') {
    contactShadow(.66, .66); feet(.45, .43, .027, .022);
    box(art, 'washer-casing', [.64, .816, .60], casing, [0, .462, 0], .036, true);
    box(art, 'washer-top', [.65, .032, .615], porcelain, [0, .849, .002], .017);
    box(art, 'washer-control-fascia', [.584, .133, .017], porcelain, [0, .761, .31], .015);
    box(art, 'washer-detergent-drawer', [.202, .072, .014], casing, [-.178, .77, .326], .007);
    box(art, 'washer-drawer-pull', [.132, .010, .013], brushed, [-.177, .754, .339], .004);
    const knob = cylinder(art, 'washer-control-knob', .038, .026, brushed, [.028, .773, .341]); knob.rotation.x = Math.PI / 2;
    box(art, 'washer-knob-marker', [.004, .014, .003], dark, [.028, .796, .356], .001);
    box(art, 'washer-display', [.125, .052, .007], dark, [.187, .778, .325], .006);
    const display = poweredMaterial(material(0x6fac9e, { emissive: 0x7db9ac, emissiveIntensity: 0 }), 0x7db9ac, .25);
    for (let i = 0; i < 3; i++) box(art, 'washer-display-bar', [.018, .005, .003], display, [.154 + i * .027, .781, .331], .001);
    ring(art, 'washer-door-surround', .211, .026, brushed, [0, .392, .316]);
    disk(art, 'washer-door-recess', .192, rubber, [0, .392, .32]);
    movingPart = new T.Group(); movingPart.name = 'washer-drum'; movingPart.position.set(0, .392, .333); art.add(movingPart);
    disk(movingPart, 'washer-drum-back', .169, material(0x637a7b, { roughness: .43, metalness: .48 }), [0, 0, 0]);
    for (let i = 0; i < 3; i++) {
      const theta = i * Math.PI * 2 / 3;
      const paddle = box(movingPart, 'washer-drum-paddle', [.022, .112, .009], brushed, [Math.sin(theta) * .08, Math.cos(theta) * .08, .007], .006);
      paddle.rotation.z = -theta;
    }
    for (const [i, x, y, color] of [[0, -.060, -.052, 0xabc4b4], [1, .052, -.045, 0xd6c49e]]) {
      const cloth = mesh(movingPart, 'washer-laundry-' + i, new T.SphereGeometry(.059, 10, 6), material(color, { roughness: .95 }), [x, y, .018]);
      cloth.scale.set(1.15, .7, .24); cloth.rotation.z = x < 0 ? .3 : -.4;
    }
    const glass = mesh(art, 'washer-door-glass', new T.SphereGeometry(.176, 24, 12), new T.MeshStandardMaterial({ color: 0x91bcc0, roughness: .15, metalness: .10, transparent: true, opacity: .27, depthWrite: false }), [0, .392, .353]);
    glass.scale.z = .18; glass.castShadow = false;
    ring(art, 'washer-door-rubber', .184, .011, dark, [0, .392, .357]);
    box(art, 'washer-door-handle', [.030, .112, .025], porcelain, [.181, .396, .365], .011);
    box(art, 'washer-lower-plinth', [.54, .045, .008], dark, [0, .095, .306], .009);
    led(art, [.259, .745, .326], .0055);
  }

  if (id === 'lamp') {
    contactShadow(.38, .38);
    cylinder(art, 'lamp-base', .145, .044, dark, [0, .022, 0]);
    cylinder(art, 'lamp-base-inset', .117, .010, brushed, [0, .049, 0]);
    cylinder(art, 'lamp-pole', .011, 1.215, dark, [0, .659, 0]);
    cylinder(art, 'lamp-neck', .018, .07, brushed, [0, 1.24, 0]);
    const shadeMaterial = poweredMaterial(material(0xeadbbd, { roughness: .94, side: T.DoubleSide }), 0xffbd59, .30);
    const shade = mesh(art, 'lamp-shade', new T.CylinderGeometry(.135, .225, .305, 28, 1, true), shadeMaterial, [0, 1.3825, 0]);
    shade.castShadow = true;
    const inner = poweredMaterial(material(0xf3e5c9, { roughness: .94, side: T.BackSide, emissive: C.amber, emissiveIntensity: 0 }), C.amber, .16);
    const inside = mesh(art, 'lamp-shade-lining', new T.CylinderGeometry(.132, .222, .301, 28, 1, true), inner, [0, 1.3825, 0]); inside.castShadow = false;
    const lower = ring(art, 'lamp-shade-lower-rim', .225, .0055, material(0xd1bb95), [0, 1.23, 0]); lower.rotation.x = Math.PI / 2;
    const upper = ring(art, 'lamp-shade-top-rim', .135, .005, material(0xd1bb95), [0, 1.535, 0]); upper.rotation.x = Math.PI / 2;
    const bulbMaterial = poweredMaterial(new T.MeshStandardMaterial({ color: 0xffedca, roughness: .38, emissive: C.amber, emissiveIntensity: 0 }), C.amber, .30);
    const bulb = mesh(art, 'lamp-bulb', new T.SphereGeometry(.050, 16, 10), bulbMaterial, [0, 1.248, 0]); bulb.castShadow = false;
    led(art, [.068, .054, .045], .006);
  }

  if (id === 'fan') {
    cylinder(art, 'fan-mount', .092, .035, porcelain, [0, .4025, 0]);
    cylinder(art, 'fan-downrod', .015, .215, brushed, [0, .2775, 0]);
    cylinder(art, 'fan-motor', .109, .069, casing, [0, .1495, 0]);
    const cap = mesh(art, 'fan-motor-cap', new T.SphereGeometry(.086, 20, 10), porcelain, [0, .043, 0]); cap.scale.y = .5;
    cylinder(art, 'fan-motor-trim', .09, .012, brushed, [0, .099, 0]);
    movingPart = new T.Group(); movingPart.name = 'fan-rotor'; movingPart.position.y = .114; art.add(movingPart);
    const bladeShape = new T.Shape();
    bladeShape.moveTo(.072, -.026); bladeShape.lineTo(.55, -.083); bladeShape.quadraticCurveTo(.655, -.086, .655, -.025);
    bladeShape.lineTo(.645, .054); bladeShape.quadraticCurveTo(.634, .099, .575, .086); bladeShape.lineTo(.086, .032); bladeShape.closePath();
    const bladeGeometry = new T.ExtrudeGeometry(bladeShape, { depth: .008, bevelEnabled: true, bevelSegments: 1, bevelSize: .003, bevelThickness: .003, steps: 1, curveSegments: 5 });
    bladeGeometry.rotateX(-Math.PI / 2);
    const bladeMaterial = material(C.wood, { roughness: .77 });
    for (let i = 0; i < 4; i++) {
      const blade = mesh(movingPart, 'fan-blade-' + i, bladeGeometry, bladeMaterial);
      blade.rotation.y = i * Math.PI / 2;
    }
    cylinder(movingPart, 'fan-blade-hub', .105, .025, dark, [0, .003, 0]);
    led(art, [0, .144, .111], .0055);
  }

  // Normalize the full assembly once, preserving all proportions when a compact
  // home requests a smaller illustrative object. No electrical data is changed.
  root.updateMatrixWorld(true);
  const initial = new T.Box3().setFromObject(root), initialSize = initial.getSize(new T.Vector3()), center = initial.getCenter(new T.Vector3());
  art.position.set(-center.x, -initial.min.y, -center.z);
  root.scale.setScalar(height / initialSize.y);
  root.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(root), size = bounds.getSize(new T.Vector3());
  const round = n => Math.round(n * 1e7) / 1e7;
  const visualMeta = Object.freeze({
    id, illustrative: true, detailVersion: 1, front: '+Z', floorY: 0,
    width: round(size.x), height: round(size.y), depth: round(size.z),
    localBounds: { min: bounds.min.toArray().map(round), max: bounds.max.toArray().map(round) },
    movingPart: movingPart?.name || null, screen: id === 'tv' ? 'tv-screen' : null,
  });
  const used = new Set();
  root.traverse(object => { if (object.isMesh) used.add(object.material); });
  for (const mat of materialCache.values()) if (!used.has(mat)) mat.dispose();
  root.userData.visualMeta = visualMeta;
  function setPowered(value,weather) {
    powered = Boolean(value); root.userData.powered = powered;
    indicator.material.color.setHex(powered ? C.active : C.idle);
    const dark=weather==='night';
    indicator.material.emissiveIntensity = powered ? (dark?1.2:.22) : 0;
    for (const { mat, color, intensity } of poweredMaterials) { mat.emissive.setHex(color); mat.emissiveIntensity = powered ? intensity*(dark?4:weather==='rain'?1.7:1) : 0; }
    if (activeDisplay) activeDisplay.visible = powered;
  }
  function tick(time) {
    if (!powered || !movingPart || !Number.isFinite(time)) return;
    if (id === 'fan') movingPart.rotation.y = time * 4.2;
    if (id === 'washer') movingPart.rotation.z = -time * .78;
  }
  setPowered(false);
  return { root, indicator, setPowered, tick, visualMeta };
}
