
/* ---------------------------------------------------------------------
   THE QUADCOPTER (procedural, forward = +Z, up = +Y, 1 unit = 1 dm)

   // SWAP WITH CUSTOM .GLB MODEL HERE
   To use your Fusion 360 / Inventor export instead of this model:
     1. Export a .glb and either embed it as a base64 data: URI or publish it
        next to this page and fetch it by relative URL.
     2. Add GLTFLoader (cdnjs: three.js r128, examples/js/loaders/GLTFLoader.js).
     3. In the loader callback, call root.add(gltf.scene) and register each
        movable node with addPart(node, new THREE.Vector3(dx, dy, dz), delay),
        where (dx, dy, dz) is how far it travels in the exploded view.
     4. Skip the rest of this function (or delete it). Pins, airflow, scroll
        choreography and the toggles keep working with the parts you register.
        Re-point anchors.airframe / fc / motors / telem at your own nodes.
   --------------------------------------------------------------------- */
function buildDrone() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ARM_ANG = [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4];
  const ARM_END = 2.35;

  function plateShape(hw, hl, ch, holes) {
    const s = new THREE.Shape();
    s.moveTo(-hw + ch, -hl); s.lineTo(hw - ch, -hl); s.lineTo(hw, -hl + ch); s.lineTo(hw, hl - ch);
    s.lineTo(hw - ch, hl); s.lineTo(-hw + ch, hl); s.lineTo(-hw, hl - ch); s.lineTo(-hw, -hl + ch); s.closePath();
    (holes || []).forEach(function (h) { const p = new THREE.Path(); p.absarc(h[0], h[1], h[2], 0, Math.PI * 2, true); s.holes.push(p); });
    return s;
  }
  function plateGeo(shape, th) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.01, bevelSegments: 1, curveSegments: 14 });
    g.rotateX(-Math.PI / 2); g.translate(0, -th / 2, 0);
    return g;
  }
  const holes4 = (r, a) => [[a, a, r], [-a, a, r], [a, -a, r], [-a, -a, r]];

  /* ---- chassis plates ---- */
  const bottom = new THREE.Group(); bottom.position.set(0, -0.13, 0);
  const bm = add(bottom, plateGeo(plateShape(0.95, 1.35, 0.42, holes4(0.045, 0.4).concat([[0.62, 0.95, 0.05], [-0.62, 0.95, 0.05], [0.62, -0.95, 0.05], [-0.62, -0.95, 0.05]])), 0.06), mats.carbon);
  outline(bm, 'airframe');
  addPart(bottom, V(0, -0.35, 0), 0.16);

  const mid = new THREE.Group(); mid.position.set(0, 0.13, 0);
  const mm = add(mid, plateGeo(plateShape(0.95, 1.35, 0.42, holes4(0.045, 0.4)), 0.06), mats.carbon);
  box(mid, 0.7, 0.012, 0.05, mats.orange, 0, 0.036, 1.02);
  outline(mm, 'airframe');
  const aAir = new THREE.Object3D(); aAir.position.set(0.7, 0.04, 0.85); mid.add(aAir); anchors.airframe = aAir;
  addPart(mid, V(0, 0.3, 0), 0.14);

  /* ---- arms, motors, rotors ---- */
  function bladeGeo(dir) {
    const s = new THREE.Shape();
    s.moveTo(0.1, -0.07); s.bezierCurveTo(0.35, -0.17, 0.85, -0.22, 1.22, -0.05);
    s.bezierCurveTo(1.27, 0.0, 1.27, 0.06, 1.2, 0.07);
    s.bezierCurveTo(0.8, 0.14, 0.45, 0.16, 0.1, 0.07); s.lineTo(0.1, -0.07);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false });
    g.rotateX(-Math.PI / 2); g.rotateX(dir * 0.26);
    return g;
  }
  ARM_ANG.forEach(function (ang, i) {
    const dx = Math.sin(ang), dz = Math.cos(ang);
    const front = (i === 0 || i === 3);
    const dirSpin = (i % 2 === 0) ? 1 : -1;

    /* carbon arm tube + titanium clamp */
    const arm = new THREE.Group();
    const am = add(arm, new THREE.BoxGeometry(0.3, 0.2, 2.35), mats.carbonArm, dx * 1.325, 0, dz * 1.325); am.rotation.y = ang;
    outline(am, 'airframe', 20);
    const cl = add(arm, new THREE.BoxGeometry(0.38, 0.27, 0.14), mats.titanium, dx * 1.75, 0, dz * 1.75); cl.rotation.y = ang;
    addPart(arm, V(dx * 0.6, 0, dz * 0.6), 0.18);

    /* brushless motor: stator with copper windings (stays on the arm) */
    const st = new THREE.Group(); st.position.set(dx * ARM_END, 0.15, dz * ARM_END);
    cyl(st, 0.34, 0.34, 0.05, mats.titanium, 0, -0.025, 0, 40);
    const core = cyl(st, 0.16, 0.16, 0.14, mats.steel, 0, 0.07, 0, 24);
    outline(core, 'motors');
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      const c = box(st, 0.12, 0.13, 0.07, mats.copper, Math.cos(a) * 0.2, 0.07, Math.sin(a) * 0.2);
      c.rotation.y = -a;
    }
    const ring = add(st, new THREE.TorusGeometry(0.215, 0.032, 10, 36), mats.copper, 0, 0.015, 0); ring.rotation.x = Math.PI / 2;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4;
      cyl(st, 0.018, 0.018, 0.02, mats.steel, Math.cos(a) * 0.27, 0.01, Math.sin(a) * 0.27, 10);
    }
    addLed(st, -dx * 0.5, -0.02, -dz * 0.5, front ? 0xff5a1f : 0x38bdf8, 1.4 + i * 0.2, 0.045, 0.6);
    addPart(st, V(dx * 1.5, 0, dz * 1.5), 0.24);

    /* rotor bell + spinning propeller */
    const bp = new THREE.Group(); bp.position.set(dx * ARM_END, 0.15, dz * ARM_END);
    const spin = new THREE.Group(); bp.add(spin);
    const bell = cyl(spin, 0.29, 0.29, 0.26, mats.titanium, 0, 0.13, 0, 44);
    outline(bell, 'motors');
    [0.04, 0.215].forEach(function (y) { const r = add(spin, new THREE.TorusGeometry(0.29, 0.012, 8, 44), mats.titanium, 0, y, 0); r.rotation.x = Math.PI / 2; });
    box(spin, 0.07, 0.02, 0.025, mats.orange, 0.2, 0.265, 0);
    cyl(spin, 0.035, 0.035, 0.1, mats.steel, 0, 0.3, 0, 12);
    cyl(spin, 0.09, 0.09, 0.05, mats.orange, 0, 0.3, 0, 24);
    cyl(spin, 0.055, 0.055, 0.05, mats.orange, 0, 0.375, 0, 6);
    const bg = bladeGeo(dirSpin);
    const b1 = add(spin, bg, mats.blade, 0, 0.325, 0);
    const b2 = add(spin, bg, mats.blade, 0, 0.325, 0); b2.rotation.y = Math.PI;
    outline(b1, 'rotors', 10); outline(b2, 'rotors', 10);
    box(spin, 0.07, 0.024, 0.12, mats.orange, 1.2, 0.34, 0);
    box(spin, 0.07, 0.024, 0.12, mats.orange, -1.2, 0.34, 0);
    /* motion-blur disc (not part of the spinning group) */
    const dm = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const dg = new THREE.CircleGeometry(1.27, 64); dg.rotateX(-Math.PI / 2);
    add(bp, dg, dm, 0, 0.335, 0, true);
    const rm = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const rg = new THREE.RingGeometry(1.2, 1.27, 72); rg.rotateX(-Math.PI / 2);
    add(bp, rg, rm, 0, 0.335, 0, true);
    extras.discMats.push({ m: dm, base: 0.05 }, { m: rm, base: 0.2 });
    rotors.push({ spin: spin, dir: dirSpin, x: dx * ARM_END, z: dz * ARM_END });
    if (i === 3) { const a = new THREE.Object3D(); a.position.set(0.2, 0.28, 0); bp.add(a); anchors.motors = a; }
    addPart(bp, V(dx * 1.5, 1.35, dz * 1.5), 0.3);
  });

  /* ---- avionics stack: ESC, flight controller, standoffs ---- */
  const esc = new THREE.Group(); esc.position.set(0, 0.42, 0);
  const em = add(esc, plateGeo(plateShape(0.5, 0.5, 0.12, holes4(0.04, 0.4)), 0.035), mats.pcb);
  outline(em, 'fc', 20);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) box(esc, 0.11, 0.028, 0.07, mats.black, -0.3 + i * 0.2, 0.03, j ? 0.3 : -0.3);
  cyl(esc, 0.07, 0.07, 0.14, mats.black, -0.2, 0.09, 0, 20);
  cyl(esc, 0.071, 0.071, 0.012, mats.steel, -0.2, 0.162, 0, 20);
  [-0.15, 0.15].forEach(function (x) { cyl(esc, 0.06, 0.06, 0.008, mats.gold, x, 0.022, -0.42, 20); });
  addPart(esc, V(0, 0.75, 0), 0.1);

  const fc = new THREE.Group(); fc.position.set(0, 0.7, 0);
  const fm = add(fc, plateGeo(plateShape(0.46, 0.46, 0.12, holes4(0.04, 0.4)), 0.035), mats.pcb);
  outline(fm, 'fc', 20);
  box(fc, 0.2, 0.03, 0.2, mats.black, 0, 0.032, 0);
  cyl(fc, 0.012, 0.012, 0.004, mats.steel, -0.07, 0.049, -0.07, 10);
  box(fc, 0.07, 0.02, 0.07, mats.black, 0.2, 0.028, -0.18);
  box(fc, 0.15, 0.04, 0.07, mats.steel, 0, 0.04, 0.45);
  box(fc, 0.16, 0.05, 0.07, mats.white, -0.2, 0.045, -0.42);
  box(fc, 0.16, 0.05, 0.07, mats.white, 0.16, 0.045, -0.42);
  for (let i = 0; i < 5; i++) { cyl(fc, 0.02, 0.02, 0.006, mats.gold, -0.35 + i * 0.175, 0.02, 0.36, 12); cyl(fc, 0.02, 0.02, 0.006, mats.gold, -0.35 + i * 0.175, 0.02, -0.28, 12); }
  addLed(fc, -0.36, 0.05, 0.3, 0xff5a1f, 2.2, 0.028, 0.24);
  addLed(fc, -0.29, 0.05, 0.3, 0x38bdf8, 1.3, 0.028, 0.24);
  addLed(fc, -0.22, 0.05, 0.3, 0x4ade80, 3.1, 0.028, 0.24);
  const aFc = new THREE.Object3D(); aFc.position.set(0.3, 0.05, 0.3); fc.add(aFc); anchors.fc = aFc;
  addPart(fc, V(0, 1.35, 0), 0.06);

  const stand = new THREE.Group(); stand.position.set(0, 0.57, 0);
  [[0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]].forEach(function (p) {
    const s = cyl(stand, 0.032, 0.032, 0.82, mats.orange, p[0], 0, p[1], 14); outline(s, 'fc', 20);
  });
  addPart(stand, V(0, 1.05, 0), 0.08);

  /* ---- top cover + GPS puck ---- */
  const cover = new THREE.Group(); cover.position.set(0, 1.0, 0);
  const cm = add(cover, plateGeo(plateShape(0.72, 0.9, 0.28, holes4(0.04, 0.4)), 0.05), mats.carbon);
  box(cover, 0.5, 0.014, 0.05, mats.orange, 0, 0.034, 0.7);
  outline(cm, 'airframe');
  addPart(cover, V(0, 1.7, 0), 0);

  const gps = new THREE.Group(); gps.position.set(0, 1.025, 0);
  cyl(gps, 0.03, 0.03, 0.34, mats.black, 0, 0.17, 0, 10);
  cyl(gps, 0.3, 0.3, 0.07, mats.black, 0, 0.4, 0, 40);
  cyl(gps, 0.26, 0.26, 0.012, mats.carbon, 0, 0.44, 0, 40);
  const gr = add(gps, new THREE.TorusGeometry(0.3, 0.012, 8, 48), mats.orange, 0, 0.4, 0); gr.rotation.x = Math.PI / 2;
  box(gps, 0.08, 0.012, 0.2, mats.orange, 0, 0.452, 0);
  addPart(gps, V(0, 2.5, 0), 0);

  /* ---- telemetry radio ---- */
  const tele = new THREE.Group(); tele.position.set(0, 0.215, -1.0);
  const tb = box(tele, 0.5, 0.1, 0.28, mats.black, 0, 0, 0); outline(tb, 'telem', 20);
  box(tele, 0.34, 0.012, 0.12, mats.orange, 0, 0.056, 0);
  cyl(tele, 0.03, 0.03, 0.08, mats.gold, 0.2, 0.02, -0.18, 12);
  const ant = cyl(tele, 0.016, 0.016, 0.55, mats.black, 0.23, 0.33, -0.19, 8); ant.rotation.z = -0.22; outline(ant, 'telem', 20);
  addLed(tele, -0.15, 0.06, 0.08, 0x38bdf8, 1.7, 0.022, 0.2);
  const aTe = new THREE.Object3D(); aTe.position.set(-0.2, 0.06, 0); tele.add(aTe); anchors.telem = aTe;
  addPart(tele, V(0, 0.9, -1.6), 0.2);

  /* ---- battery bay: carbon tray + LiPo + straps ---- */
  const tray = new THREE.Group(); tray.position.set(0, -0.4, -0.15);
  [-0.42, 0.42].forEach(function (x) { const r = box(tray, 0.04, 0.44, 1.5, mats.carbon, x, 0, 0); outline(r, 'payload', 20); });
  const tf = box(tray, 0.88, 0.03, 1.6, mats.carbon, 0, -0.22, 0); outline(tf, 'payload', 20);
  addPart(tray, V(0, -0.7, 0), 0.1);

  const bat = new THREE.Group(); bat.position.set(0, -0.42, -0.15);
  const bb = add(bat, new THREE.BoxGeometry(0.72, 0.38, 1.5), [mats.lipoSide, mats.lipoSide, mats.lipoDark, mats.lipoDark, mats.lipoDark, mats.lipoDark], 0, 0, 0);
  outline(bb, 'payload', 20);
  [-0.5, 0.35].forEach(function (z) { box(bat, 0.76, 0.42, 0.09, mats.black, 0, 0, z); });
  box(bat, 0.14, 0.1, 0.2, mats.yellow, 0, 0.0, 0.84);
  const w1 = cyl(bat, 0.018, 0.018, 0.35, mats.black, -0.04, 0.12, 0.7, 8); w1.rotation.x = Math.PI / 2;
  const w2 = cyl(bat, 0.018, 0.018, 0.35, mats.orange, 0.04, 0.12, 0.7, 8); w2.rotation.x = Math.PI / 2;
  addPart(bat, V(0, -1.9, 0), 0.05);

  /* ---- camera / payload gimbal ---- */
  const gim = new THREE.Group(); gim.position.set(0, -0.3, 1.0);
  const gp = box(gim, 0.74, 0.04, 0.55, mats.carbon, 0, 0, 0); outline(gp, 'payload', 20);
  [[0.28, 0.2], [-0.28, 0.2], [0.28, -0.2], [-0.28, -0.2]].forEach(function (p) { cyl(gim, 0.06, 0.06, 0.08, mats.rubber, p[0], 0.06, p[1], 14); });
  [-0.235, 0.235].forEach(function (x) { box(gim, 0.04, 0.3, 0.07, mats.titanium, x, -0.12, 0); });
  const piv = new THREE.Group(); piv.position.set(0, -0.22, 0); gim.add(piv); extras.gimbal = piv;
  const gb = box(piv, 0.38, 0.3, 0.4, mats.black, 0, 0, 0); outline(gb, 'payload', 20);
  [-0.26, 0.26].forEach(function (x) { const m = cyl(piv, 0.05, 0.05, 0.05, mats.orange, x, 0, 0, 16); m.rotation.z = Math.PI / 2; });
  const lens = cyl(piv, 0.12, 0.12, 0.2, mats.black, 0, 0, 0.28, 28); lens.rotation.x = Math.PI / 2;
  const gl = cyl(piv, 0.095, 0.095, 0.02, mats.glass, 0, 0, 0.385, 28); gl.rotation.x = Math.PI / 2;
  add(piv, new THREE.TorusGeometry(0.125, 0.014, 8, 32), mats.orange, 0, 0, 0.3);
  addLed(piv, 0.12, 0.1, 0.2, 0xff5a1f, 1.2, 0.018, 0.14);
  addPart(gim, V(0, -1.1, 1.2), 0.1);

  /* ---- landing skids (left + right) ---- */
  [1, -1].forEach(function (sx) {
    const sk = new THREE.Group(); sk.position.set(sx * 1.12, 0, 0);
    const path = new THREE.CatmullRomCurve3([V(0, -1.55, -1.45), V(0, -1.75, -1.22), V(0, -1.78, 0), V(0, -1.75, 1.22), V(0, -1.55, 1.45)]);
    const tube = add(sk, new THREE.TubeGeometry(path, 48, 0.05, 10, false), mats.carbon, 0, 0, 0);
    outline(tube, 'motors', 30);
    [-0.55, 0.55].forEach(function (z) {
      const sl = cyl(sk, 0.064, 0.064, 0.4, mats.rubber, 0, -1.78, z, 14); sl.rotation.x = Math.PI / 2;
      const T = V(-sx * 0.5, -0.2, z), B = V(0, -1.72, z);
      const dir = B.clone().sub(T), len = dir.length();
      const s = add(sk, new THREE.CylinderGeometry(0.04, 0.04, len, 10), mats.black, (T.x + B.x) / 2, (T.y + B.y) / 2, z);
      s.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
      box(sk, 0.12, 0.06, 0.14, mats.titanium, T.x, T.y, T.z);
    });
    addPart(sk, V(sx * 0.55, -0.9, 0), 0.12);
  });

  /* ---- exploded-view alignment lines: assembled centre -> exploded centre ---- */
  root.updateMatrixWorld(true);
  const pts = [], c = new THREE.Vector3(), bx = new THREE.Box3();
  parts.forEach(function (p) {
    bx.setFromObject(p); bx.getCenter(c);
    const d = p.userData.dir;
    p.userData.c0 = c.clone();
    pts.push(c.x, c.y, c.z, c.x + d.x, c.y + d.y, c.z + d.z);
  });
  pts.push(0, -3.3, 0, 0, 4.3, 0);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const dashLines = new THREE.LineSegments(lg, new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 0.16, gapSize: 0.1, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  dashLines.computeLineDistances(); dashLines.frustumCulled = false; dashLines.renderOrder = 15; dashLines.visible = false;
  root.add(dashLines); extras.dashMat = dashLines.material; extras.dashObj = dashLines;
  const pg = new THREE.BufferGeometry();
  const pp = []; for (let i = 0; i < pts.length - 6; i++) pp.push(pts[i]);
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
  const dots = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x38bdf8, size: 8, sizeAttenuation: false, map: mats.glow, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  dots.frustumCulled = false; dots.renderOrder = 16; dots.visible = false;
  root.add(dots); extras.dashPts = dots;

  /* ---- orange pulse ring used when the parts snap back together ---- */
  const rg = new THREE.RingGeometry(0.9, 1.0, 96); rg.rotateX(-Math.PI / 2);
  const ringM = new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ringMesh = new THREE.Mesh(rg, ringM); ringMesh.visible = false; ringMesh.position.y = 0.1; root.add(ringMesh);
  extras.ring = ringMesh;
}
