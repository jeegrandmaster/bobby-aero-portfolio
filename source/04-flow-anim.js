
/* ---------------------------------------------------------------------
   AIRFLOW: GPU downwash particles + animated streamlines / tip vortices
   --------------------------------------------------------------------- */
function buildFlow() {
  const group = new THREE.Group(); root.add(group);

  /* downwash particles, animated entirely in the vertex shader */
  const per = 170, n = per * rotors.length;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4), cen = new Float32Array(n * 3);
  let k = 0;
  rotors.forEach(function (r) {
    for (let i = 0; i < per; i++, k++) {
      seed[k * 4] = Math.sqrt(Math.random()); seed[k * 4 + 1] = Math.random() * 6.283;
      seed[k * 4 + 2] = 0.6 + Math.random() * 0.8; seed[k * 4 + 3] = Math.random();
      cen[k * 3] = r.x; cen[k * 3 + 1] = 0.35; cen[k * 3 + 2] = r.z;
    }
  });
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  pg.setAttribute('aCenter', new THREE.BufferAttribute(cen, 3));
  const pm = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uAlpha: U.uFlow, uPR: U.uPR, uSize: { value: 5 } },
    vertexShader: [
      'attribute vec4 aSeed; attribute vec3 aCenter;',
      'uniform float uTime; uniform float uPR; uniform float uSize; uniform float uAlpha;',
      'varying float vA;',
      'void main(){',
      '  float t = fract(aSeed.w + uTime * aSeed.z * 0.09);',
      '  float r = aSeed.x * 1.25 * (1.0 - 0.22 * t);',
      '  float th = aSeed.y + t * 5.0 * (0.6 + aSeed.z);',
      '  vec3 p = aCenter + vec3(r * cos(th), 0.2 - t * 5.2, r * sin(th));',
      '  vA = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.5, 1.0, t)) * uAlpha;',
      '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
      '  gl_Position = projectionMatrix * mv;',
      '  gl_PointSize = uSize * uPR * (14.0 / -mv.z);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'varying float vA;',
      'void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA;',
      '  gl_FragColor = vec4(0.22, 0.74, 0.97, a); }'
    ].join('\n'),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const points = new THREE.Points(pg, pm); points.frustumCulled = false; points.renderOrder = 8;
  group.add(points);

  /* streamlines: tip-vortex helices under each rotor + free-stream lines sweeping across the blades */
  const sp = [], st = [], ss = [];
  function addPath(pts, s) {
    const m = pts.length;
    for (let i = 0; i < m - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      sp.push(a.x, a.y, a.z, b.x, b.y, b.z); st.push(i / (m - 1), (i + 1) / (m - 1)); ss.push(s, s);
    }
  }
  rotors.forEach(function (r) {
    [0, Math.PI].forEach(function (a0) {
      [1.2, 0.72].forEach(function (R, j) {
        const pts = [];
        for (let i = 0; i < 100; i++) {
          const t = i / 99, a = a0 + r.dir * t * Math.PI * 7 + j;
          const rad = R * (1 - 0.3 * t);
          pts.push(new THREE.Vector3(r.x + Math.cos(a) * rad, 0.35 - t * 4.2, r.z + Math.sin(a) * rad));
        }
        addPath(pts, Math.random());
      });
    });
  });
  for (let j = 0; j < 18; j++) {
    const z0 = -3.1 + (j / 17) * 6.2, y0 = 0.35 + (j % 4) * 0.42, pts = [];
    for (let i = 0; i < 150; i++) {
      const t = i / 149, x = -6.8 + 13.6 * t;
      let dip = 0, sw = 0;
      rotors.forEach(function (r) {
        const dx = x - r.x, dz = z0 - r.z, g = Math.exp(-(dx * dx + dz * dz) / 1.15);
        dip += 1.9 * g; sw += 0.42 * g * Math.sin(dx * 5.5 + r.dir);
      });
      pts.push(new THREE.Vector3(x, y0 + 0.22 * Math.sin(x * 0.7 + z0) - dip, z0 + sw));
    }
    addPath(pts, Math.random());
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  sg.setAttribute('aT', new THREE.Float32BufferAttribute(st, 1));
  sg.setAttribute('aS', new THREE.Float32BufferAttribute(ss, 1));
  const sm = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uAlpha: U.uStream },
    vertexShader: [
      'attribute float aT; attribute float aS; varying float vT; varying float vS;',
      'void main(){ vT = aT; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
    ].join('\n'),
    fragmentShader: [
      'uniform float uTime; uniform float uAlpha; varying float vT; varying float vS;',
      'void main(){',
      '  float f = fract(vT * 2.4 - uTime * 0.38 + vS);',
      '  float a = smoothstep(0.0, 0.07, f) * (1.0 - smoothstep(0.22, 0.6, f));',
      '  float e = smoothstep(0.0, 0.05, vT) * (1.0 - smoothstep(0.9, 1.0, vT));',
      '  gl_FragColor = vec4(0.22, 0.74, 0.97, (0.1 + 0.9 * a) * e * uAlpha);',
      '}'
    ].join('\n'),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const lines = new THREE.LineSegments(sg, sm); lines.frustumCulled = false; lines.renderOrder = 9;
  group.add(lines);
  extras.flowPts = points; extras.streams = lines;
}

/* ---------------------------------------------------------------------
   SCROLL CHOREOGRAPHY
   Each section has two keyframes (start and end of its hold). Between
   sections the state eases; inside a section it moves linearly.
   --------------------------------------------------------------------- */
const D = {
  px: 0, py: 0, pz: 0, ry: 0.6, rx: 0.05, rz: 0,         /* drone transform */
  az: 0, el: 0.3, dist: 14.5, tx: 0, ty: -0.1, tz: 0,     /* camera orbit about target */
  sx: 0.2, sy: 0,                                         /* screen shift as fraction of the viewport */
  ex: 0, spin: 1, flow: 0.55, stream: 0,                  /* explode, rotor speed, airflow */
  gAir: 0, gRot: 0, pins: 0                               /* highlights, callout pins */
};
const KN = Object.keys(D);
const st = (o) => Object.assign({}, D, o);
const SK = [
  [st({ ry: 0.62, sx: 0.22 }), st({ ry: 0.8, sx: 0.22, py: 0.1 })],                                                                             /* 00 hover */
  [st({ ry: 0.95, rz: 0.16, el: 0.2, dist: 12.5, sx: -0.2, gAir: 1, flow: 0.2 }), st({ ry: 1.15, rz: 0.2, el: 0.15, dist: 12, sx: -0.22, gAir: 1, flow: 0.2 })], /* 01 airframe */
  [st({ ry: 0.5, el: 0.3, dist: 8.2, tx: 1.3, ty: 0.2, tz: 0.5, sx: 0.25, spin: 1.7, flow: 1, stream: 1, gRot: 0.9 }), st({ ry: 0.62, el: 0.38, dist: 7.4, tx: 1.6, ty: 0.2, tz: 0.6, sx: 0.27, spin: 1.9, flow: 1, stream: 1, gRot: 0.9 })], /* 02 rotors */
  [st({ ry: 0.7, rx: 0.1, el: 0.22, dist: 16.5, sx: 0, ty: 0.3, ex: 1, spin: 0.12, flow: 0 }), st({ ry: 0.9, rx: 0.1, el: 0.2, dist: 16, sx: 0, ty: 0.3, ex: 1, spin: 0.12, flow: 0 })],   /* 03 exploded */
  [st({ ry: 0.3, el: 0.3, dist: 15.5, ty: 0.3, sx: 0, ex: 1, spin: 0.12, flow: 0, pins: 1, az: -0.55 }), st({ ry: 0.3, el: 0.3, dist: 15.5, ty: 0.3, sx: 0, ex: 1, spin: 0.12, flow: 0, pins: 1, az: 0.65 })], /* 04 avionics */
  [st({ ry: 0.5, rz: 0.4, el: 0.24, dist: 14, sx: -0.2, spin: 1.2, flow: 0.4 }), st({ ry: 0.2, rz: -0.4, el: 0.2, dist: 14, sx: 0.2, spin: 1.2, flow: 0.4 })],      /* 05 reassembly */
  [st({ ry: 0.35, el: 1.0, dist: 21, sx: 0, sy: 0, spin: 0.9, flow: 0.6 }), st({ ry: 0.5, el: 1.05, dist: 21, sx: 0, sy: 0, spin: 0.9, flow: 0.6 })]              /* 06 comms */
];
const S = Object.assign({}, D);
let keys = [], secs = [], maxScroll = 1, viewH = 1;

function buildKeys() {
  viewH = window.innerHeight;
  maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const sy = window.pageYOffset || 0;
  secs = $$('.sec').map(function (el) {
    const r = el.getBoundingClientRect();
    return { el: el, id: el.id, top: r.top + sy, h: r.height };
  });
  keys = [];
  let prev = -1;
  secs.forEach(function (s, i) {
    const c = s.top + s.h / 2 - viewH / 2;
    let pa = c - 0.16 * s.h, pb = c + 0.16 * s.h;
    if (i === 0) { pa = 0; pb = viewH * 0.5; }
    if (i === secs.length - 1) { pa = maxScroll - viewH * 0.4; pb = maxScroll; }
    pa = Math.max(clamp(pa, 0, maxScroll), prev + 1); pb = Math.max(clamp(pb, 0, maxScroll), pa + 1);
    s.anchor = clamp(c, 0, maxScroll);
    keys.push({ p: pa, s: SK[i][0], lin: false }, { p: pb, s: SK[i][1], lin: true });
    prev = pb;
  });
}
function evalState(y) {
  const n = keys.length;
  if (!n) return;
  let a, b, t;
  if (y <= keys[0].p) { a = b = keys[0].s; t = 0; }
  else if (y >= keys[n - 1].p) { a = b = keys[n - 1].s; t = 0; }
  else {
    let i = 0; while (i < n - 2 && y > keys[i + 1].p) i++;
    a = keys[i].s; b = keys[i + 1].s;
    t = clamp((y - keys[i].p) / Math.max(1, keys[i + 1].p - keys[i].p), 0, 1);
    if (!keys[i + 1].lin) t = smoother(t);
  }
  for (let k = 0; k < KN.length; k++) { const key = KN[k]; S[key] = a[key] + (b[key] - a[key]) * t; }
}

/* ---------------------------------------------------------------------
   Per-frame update
   --------------------------------------------------------------------- */
const AUTO = ['airframe', 'fc', 'motors', 'telem'];
let smoothEx = 0, wasHigh = false, pulse = 0, ringT = -1;
const tgt = { airframe: 0, payload: 0, rotors: 0, fc: 0, motors: 0, telem: 0 };
const tmp = new THREE.Vector3();

function triggerSnap() { pulse = 1; ringT = 0; if (extras.ring) extras.ring.visible = true; }

function setWire(on) {
  ui.wire = on;
  meshes.forEach(function (m) {
    if (on) { if (!m.userData.orig) m.userData.orig = m.material; m.material = extras.wireMat; }
    else if (m.userData.orig) { m.material = m.userData.orig; }
  });
  floor.material.opacity = on ? 0.9 : 0.55;
}

function renderFrame(dt, t, y) {
  evalState(y);
  const final = ui.phase === 6;

  const targetEx = ui.manualEx !== null ? ui.manualEx : S.ex;
  smoothEx += (targetEx - smoothEx) * (1 - Math.exp(-dt * (reduce ? 30 : 3.4)));
  if (smoothEx > 0.5) wasHigh = true;
  if (wasHigh && smoothEx < 0.05) { wasHigh = false; triggerSnap(); }
  S.exDisplay = smoothEx;

  /* drone transform: scroll state + hover bob + mouse parallax tilt */
  const bob = reduce ? 0 : Math.sin(t * 1.3) * 0.07 * (1 - smoothEx * 0.7);
  root.position.set(S.px, S.py + bob, S.pz);
  root.rotation.set(S.rx + input.my * 0.05 + (reduce ? 0 : Math.sin(t * 0.9) * 0.012), S.ry + input.mx * 0.12, S.rz + (reduce ? 0 : Math.sin(t * 1.1) * 0.015), 'YXZ');

  /* exploded view */
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i], u = p.userData;
    const e = smoother(clamp(smoothEx * 1.3 - u.delay, 0, 1));
    p.position.copy(u.base).addScaledVector(u.dir, e);
  }
  const dOp = clamp(smoothEx * 1.4 - 0.1, 0, 1) * 0.7;
  extras.dashMat.opacity = dOp; extras.dashObj.visible = dOp > 0.01;
  extras.dashPts.material.opacity = dOp; extras.dashPts.visible = dOp > 0.01;

  /* rotors */
  const spinK = reduce ? 0.25 : 1;
  for (let i = 0; i < rotors.length; i++) rotors[i].spin.rotation.y += rotors[i].dir * dt * 16 * S.spin * spinK;
  const dk = clamp(S.spin, 0, 1.4);
  extras.discMats.forEach(function (d) { d.m.opacity = d.base * dk; });
  U.uTime.value = t;
  U.uFlow.value = S.flow * (1 - smoothEx);
  U.uStream.value = S.stream * (1 - smoothEx);

  /* LEDs, gimbal */
  for (let i = 0; i < leds.length; i++) {
    const l = leds[i], p = 0.5 + 0.5 * Math.sin(t * l.rate * (final ? 1.1 : 2) + l.ph);
    l.m.color.copy(l.base).multiplyScalar(0.3 + 0.7 * p);
    if (l.sm) l.sm.opacity = 0.2 + 0.8 * p;
  }
  extras.gimbal.rotation.x = Math.sin(t * 0.7) * 0.09 + 0.05;

  /* orange CAD highlights */
  const active = ui.hover || ui.tapped || (S.pins > 0.5 ? AUTO[Math.floor(t / 2.6) % 4] : null);
  const ps = 0.6 + 0.4 * Math.sin(t * 3.2);
  pulse *= Math.exp(-dt * 1.5);
  tgt.airframe = Math.max(S.gAir * ps, active === 'airframe' ? 1 : 0, pulse * 0.9);
  tgt.payload = Math.max(S.gAir * ps, pulse * 0.9);
  tgt.rotors = Math.max(S.gRot * (0.55 + 0.45 * Math.sin(t * 2.1)), pulse * 0.9);
  tgt.fc = Math.max(active === 'fc' ? 1 : 0, pulse * 0.9);
  tgt.motors = Math.max(active === 'motors' ? 1 : 0, pulse * 0.9);
  tgt.telem = Math.max(active === 'telem' ? 1 : 0, pulse * 0.9);
  const hk = 1 - Math.exp(-dt * 9);
  for (const k in hl) {
    hl[k] += (tgt[k] - hl[k]) * hk;
    const o = hl[k] * 0.9, vis = o > 0.01;
    for (let i = 0; i < HL[k].length; i++) { HL[k][i].opacity = o; HLL[k][i].visible = vis; }
  }
  S.active = active;

  if (ringT >= 0) {
    ringT += dt;
    const s = 1 + ringT * 5;
    extras.ring.scale.set(s, 1, s);
    extras.ring.material.opacity = Math.max(0, 1 - ringT / 1.3) * 0.85;
    if (ringT > 1.3) { ringT = -1; extras.ring.visible = false; }
  }

  /* camera */
  const W = window.innerWidth, H = window.innerHeight, aspect = W / H;
  if (!input.dragging && !final) { input.dAz *= Math.exp(-dt * 1.6); input.dEl *= Math.exp(-dt * 1.6); }
  const az = S.az + input.dAz + input.mx * 0.05 + (final && !reduce ? Math.sin(t * 0.18) * 0.09 : 0);
  const el = clamp(S.el + input.dEl - input.my * 0.03, -0.05, 1.5);
  const dist = S.dist * Math.max(1, 1.1 / aspect);
  const cp = Math.cos(el);
  camera.position.set(S.tx + dist * cp * Math.sin(az), S.ty + dist * Math.sin(el), S.tz + dist * cp * Math.cos(az));
  camera.lookAt(S.tx, S.ty, S.tz);
  const narrow = clamp(aspect / 1.3, 0.3, 1);
  const sx = S.sx * narrow, sy = S.sy + (aspect < 0.9 ? 0.26 : 0);
  camera.aspect = aspect;
  camera.setViewOffset(W, H, -sx * W, sy * H, W, H);
  floor.rotation.y = t * 0.02;

  renderer.render(scene, camera);
}

function projectAnchor(key, out) {
  const a = anchors[key];
  if (!a) return false;
  a.getWorldPosition(tmp);
  tmp.project(camera);
  out.x = (tmp.x * 0.5 + 0.5) * window.innerWidth;
  out.y = (-tmp.y * 0.5 + 0.5) * window.innerHeight;
  out.vis = tmp.z < 1;
  return true;
}
function resizeGL() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  U.uPR.value = renderer.getPixelRatio();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
