(function () {
'use strict';

/* =====================================================================
   BOBBY KUMAR // AERO : scroll-driven 3D portfolio
   Editable hooks:
     LINKS.resume ........ put your resume PDF URL here
     buildDrone() ........ "SWAP WITH CUSTOM .GLB MODEL HERE"
     .slot .ph ........... drop an <img> in each media slot
   ===================================================================== */
const LINKS = { resume: '' };

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

/* shared input state (filled by the UI section below) */
const input = { mx: 0, my: 0, tmx: 0, tmy: 0, dAz: 0, dEl: 0, dragging: false };
/* shared choreography state (filled by the animation section) */
const ui = { manualEx: null, wire: false, hover: null, tapped: null, phase: 0 };

/* ---------------------------------------------------------------------
   WebGL context
   --------------------------------------------------------------------- */
let renderer = null, scene = null, camera = null, root = null, floor = null;
const U = { uTime: { value: 0 }, uStream: { value: 0 }, uFlow: { value: 0 }, uPR: { value: 1 } };
const mats = {};
const meshes = [];                       /* meshes whose material is swapped in wireframe mode */
const leds = [];
const HL = { airframe: [], payload: [], fc: [], motors: [], telem: [], rotors: [] };
const HLL = { airframe: [], payload: [], fc: [], motors: [], telem: [], rotors: [] };
const hl = { airframe: 0, payload: 0, fc: 0, motors: 0, telem: 0, rotors: 0 };
const parts = [];
const anchors = {};
const rotors = [];
const extras = { gimbal: null, ring: null, wireMat: null, discMats: [], dashMat: null, dashPts: null, flowPts: null };
let maxAniso = 4;

function initRenderer() {
  const canvas = $('#gl');
  renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  U.uPR.value = renderer.getPixelRatio();

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);

  /* soft studio environment so the metals have something to reflect */
  try {
    const pm = new THREE.PMREMGenerator(renderer);
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30), new THREE.MeshBasicMaterial({ color: 0x0a1018, side: THREE.BackSide })));
    const panel = (w, h, x, y, z, hex, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m);
    };
    panel(10, 5, -8, 9, 7, 0xffffff, 7);
    panel(14, 2, 9, 4, -8, 0x6fc4ff, 5);
    panel(8, 8, 0, -10, 3, 0xff7a45, 1.6);
    panel(18, 1.6, 0, 11, -4, 0xffffff, 3.5);
    panel(3, 10, 11, 0, 6, 0xdfeeff, 3);
    scene.environment = pm.fromScene(es, 0.03).texture;
    pm.dispose();
  } catch (e) { /* lights below still light the scene */ }

  scene.add(new THREE.HemisphereLight(0xa9c4e4, 0x0a0d12, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-5, 9, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0x5ec3ff, 1.5); rim.position.set(7, 3, -8); scene.add(rim);
  const warm = new THREE.DirectionalLight(0xff7a45, 0.55); warm.position.set(2, -6, 4); scene.add(warm);

  root = new THREE.Group();
  root.rotation.order = 'YXZ';
  scene.add(root);

  /* CAD floor: polar grid under the drone */
  floor = new THREE.PolarGridHelper(8, 16, 8, 96, 0x1d3a52, 0x16293a);
  floor.position.y = -4.6;
  floor.material.transparent = true;
  floor.material.opacity = 0.55;
  floor.material.depthWrite = false;
  scene.add(floor);
}

/* ---------------------------------------------------------------------
   Procedural textures and materials (zero external assets)
   --------------------------------------------------------------------- */
function canvasTex(w, h, draw, srgb) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  if (srgb) t.encoding = THREE.sRGBEncoding;
  return t;
}
function drawCarbon(g, w, h) {
  g.fillStyle = '#0a0d12'; g.fillRect(0, 0, w, h);
  const n = 8, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = i * s, y = j * s, a = (i + j) % 2 === 0;
    const gr = g.createLinearGradient(x, y, x + s, y + s);
    if (a) { gr.addColorStop(0, '#222932'); gr.addColorStop(0.5, '#0f1318'); gr.addColorStop(1, '#1b2129'); }
    else { gr.addColorStop(0, '#161b22'); gr.addColorStop(0.5, '#080a0e'); gr.addColorStop(1, '#131820'); }
    g.fillStyle = gr; g.fillRect(x + 1, y + 1, s - 2, s - 2);
    g.strokeStyle = 'rgba(255,255,255,.055)'; g.lineWidth = 1;
    for (let k = 1; k < 4; k++) {
      g.beginPath();
      if (a) { g.moveTo(x, y + k * s / 4); g.lineTo(x + s, y + k * s / 4); }
      else { g.moveTo(x + k * s / 4, y); g.lineTo(x + k * s / 4, y + s); }
      g.stroke();
    }
  }
}
function drawBrushed(g, w, h) {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1100; i++) {
    const v = 90 + Math.floor(Math.random() * 90);
    g.strokeStyle = 'rgba(' + v + ',' + v + ',' + v + ',.35)';
    const x = Math.random() * w, y = Math.random() * h;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20 + Math.random() * 140, y); g.stroke();
  }
}
function drawLipo(g, w, h) {
  g.fillStyle = '#0e131a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#FF5A1F'; g.fillRect(0, h * 0.8, w, h * 0.06);
  g.fillStyle = '#E8EDF3'; g.font = '700 58px "JetBrains Mono", monospace'; g.fillText('LiPo 4S', 28, 86);
  g.fillStyle = '#9AA6B6'; g.font = '500 30px "JetBrains Mono", monospace'; g.fillText('1500mAh  14.8V  100C', 28, 134);
  g.fillStyle = '#38BDF8'; g.fillRect(w - 120, 30, 92, 6);
}
function glowTex() {
  return canvasTex(64, 64, function (g) {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.28, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }, true);
}
function buildMaterials() {
  const carbonMap = canvasTex(256, 256, drawCarbon, true);
  const armMap = carbonMap.clone(); armMap.needsUpdate = true; armMap.repeat.set(0.25, 2.2);
  const bump = canvasTex(256, 256, drawBrushed, false);
  const lipoMap = canvasTex(512, 192, drawLipo, true); lipoMap.wrapS = lipoMap.wrapT = THREE.ClampToEdgeWrapping;
  mats.glow = glowTex();
  mats.carbon = new THREE.MeshStandardMaterial({ map: carbonMap, color: 0xffffff, metalness: 0.35, roughness: 0.42, envMapIntensity: 1.1 });
  mats.carbonArm = new THREE.MeshStandardMaterial({ map: armMap, color: 0xffffff, metalness: 0.35, roughness: 0.38, envMapIntensity: 1.1 });
  mats.titanium = new THREE.MeshStandardMaterial({ color: 0xa4adb8, metalness: 0.94, roughness: 0.36, bumpMap: bump, bumpScale: 0.5, envMapIntensity: 1.35 });
  mats.steel = new THREE.MeshStandardMaterial({ color: 0x4a525c, metalness: 0.9, roughness: 0.45, envMapIntensity: 1.1 });
  mats.copper = new THREE.MeshStandardMaterial({ color: 0xc2692f, metalness: 1, roughness: 0.26, envMapIntensity: 1.5 });
  mats.gold = new THREE.MeshStandardMaterial({ color: 0xd9ac4e, metalness: 1, roughness: 0.3, envMapIntensity: 1.3 });
  mats.pcb = new THREE.MeshStandardMaterial({ color: 0x0f2c27, metalness: 0.2, roughness: 0.5, envMapIntensity: 0.9 });
  mats.black = new THREE.MeshStandardMaterial({ color: 0x151a21, metalness: 0.3, roughness: 0.55, envMapIntensity: 1 });
  mats.white = new THREE.MeshStandardMaterial({ color: 0xdfe5ec, metalness: 0.05, roughness: 0.6 });
  mats.yellow = new THREE.MeshStandardMaterial({ color: 0xe0b100, metalness: 0.1, roughness: 0.5 });
  mats.orange = new THREE.MeshStandardMaterial({ color: 0xff5a1f, metalness: 0.55, roughness: 0.34, envMapIntensity: 1.2 });
  mats.rubber = new THREE.MeshStandardMaterial({ color: 0xff5a1f, metalness: 0, roughness: 0.8 });
  mats.lipoSide = new THREE.MeshStandardMaterial({ map: lipoMap, metalness: 0.1, roughness: 0.55 });
  mats.lipoDark = new THREE.MeshStandardMaterial({ color: 0x0e131a, metalness: 0.1, roughness: 0.6 });
  mats.glass = new THREE.MeshPhysicalMaterial({ color: 0x06101c, metalness: 0.2, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2 });
  mats.blade = new THREE.MeshPhysicalMaterial({ color: 0x2b3440, metalness: 0.15, roughness: 0.38, transparent: true, opacity: 0.66, side: THREE.DoubleSide, clearcoat: 0.6, envMapIntensity: 1.2 });
  extras.wireMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.55 });
}

/* ---------------------------------------------------------------------
   Small build helpers
   --------------------------------------------------------------------- */
function add(parent, geom, mat, x, y, z, keep) {
  const m = new THREE.Mesh(geom, mat);
  m.position.set(x || 0, y || 0, z || 0);
  parent.add(m);
  if (!keep) meshes.push(m);
  return m;
}
const box = (p, w, h, d, mat, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const cyl = (p, rt, rb, h, mat, x, y, z, seg, open) => add(p, new THREE.CylinderGeometry(rt, rb, h, seg || 24, 1, !!open), mat, x, y, z);

/* orange CAD outline that fades in when a subsystem is highlighted */
function outline(mesh, group, ang) {
  const eg = new THREE.EdgesGeometry(mesh.geometry, ang || 25);
  const m = new THREE.LineBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  const l = new THREE.LineSegments(eg, m);
  l.renderOrder = 20; l.frustumCulled = false; l.visible = false;
  mesh.add(l);
  HL[group].push(m); HLL[group].push(l);
  return l;
}
/* register an assembly that moves along `dir` in the exploded view */
function addPart(obj, dir, delay) {
  obj.userData.base = obj.position.clone();
  obj.userData.dir = dir.clone();
  obj.userData.delay = delay || 0;
  root.add(obj);
  parts.push(obj);
  return obj;
}
function addLed(parent, x, y, z, hex, rate, size, sprite) {
  const color = new THREE.Color(hex);
  const m = new THREE.MeshBasicMaterial({ color: color.clone() });
  const s = add(parent, new THREE.SphereGeometry(size || 0.03, 12, 10), m, x, y, z, true);
  let sm = null;
  if (sprite) {
    sm = new THREE.SpriteMaterial({ map: mats.glow, color: color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9 });
    const sp = new THREE.Sprite(sm); sp.scale.set(sprite, sprite, 1); sp.position.set(x, y, z); parent.add(sp);
  }
  leds.push({ m: m, base: color.clone(), sm: sm, rate: rate || 2, ph: Math.random() * 6 });
  return s;
}
