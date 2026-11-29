
/* ---------------------------------------------------------------------
   UI: HUD, navigation, toggles, pins, copy, drag-to-orbit
   --------------------------------------------------------------------- */
let gl = false;
const PH = ['HOVER', 'AIRFRAME', 'AERODYNAMICS', 'EXPLODED CAD', 'AVIONICS', 'LEADERSHIP', 'COMMS'];
const el = {
  phase: $('#gPhase'), alt: $('#gAlt'), pct: $('#gPct'), fill: $('#gFill'), mk: $('#gMk'), track: $('.g-track'),
  toast: $('#toast'), ex: $('#tgExplode'), wire: $('#tgWire')
};
let toastTimer = 0;
function toast(msg) {
  el.toast.textContent = msg; el.toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 3200);
}

/* jump to a section */
function go(id) {
  const i = secs.findIndex(function (s) { return s.id === id; });
  const top = i >= 0 ? secs[i].anchor : 0;
  window.scrollTo({ top: id === 'hover' ? 0 : top, behavior: reduce ? 'auto' : 'smooth' });
}
$$('[data-go]').forEach(function (a) {
  a.addEventListener('click', function (e) { e.preventDefault(); go(a.getAttribute('data-go')); });
});

/* gauge ticks double as navigation */
let ticks = [];
function layoutGauge() {
  if (!ticks.length) {
    ticks = secs.map(function (s, i) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'g-tick';
      b.setAttribute('aria-label', '0' + i + ' ' + PH[i]);
      b.innerHTML = '<span>0' + i + '</span>';
      b.addEventListener('click', function () { go(s.id); });
      el.track.appendChild(b);
      return b;
    });
  }
  ticks.forEach(function (b, i) { b.style.top = (secs[i].anchor / maxScroll * 100) + '%'; });
}

/* resume placeholder */
const resume = $('#resume');
if (LINKS.resume) { resume.href = LINKS.resume; resume.target = '_blank'; resume.rel = 'noopener'; }
else resume.addEventListener('click', function (e) { e.preventDefault(); toast('Resume link not set yet. Add your PDF URL to LINKS.resume in the page source.'); });

/* copy email */
$('#copyEmail').addEventListener('click', function () {
  const btn = this, text = $('#emailText').textContent.trim();
  const done = function () { btn.textContent = 'Copied'; btn.classList.add('copyok'); setTimeout(function () { btn.textContent = 'Copy email'; btn.classList.remove('copyok'); }, 1800); };
  const fallback = function () {
    const r = document.createRange(); r.selectNodeContents($('#emailText'));
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    toast('Press Ctrl+C (or Cmd+C) to copy the selected address.');
  };
  try { navigator.clipboard.writeText(text).then(done, fallback); } catch (e) { fallback(); }
});

/* toggles */
let manualAt = 0;
el.ex.addEventListener('click', function () {
  ui.manualEx = smoothEx > 0.5 ? 0 : 1;
  manualAt = window.pageYOffset;
  if (ui.manualEx === 0) wasHigh = true;
});
el.wire.addEventListener('click', function () { if (gl) setWire(!ui.wire); else toast('3D view is unavailable in this browser.'); });
function syncControls() {
  const exploded = smoothEx > 0.5;
  $$('span', el.ex).forEach(function (s) { s.classList.toggle('on', (s.dataset.v === 'explode') === exploded); });
  el.ex.setAttribute('aria-pressed', exploded ? 'true' : 'false');
  $$('span', el.wire).forEach(function (s) { s.classList.toggle('on', (s.dataset.v === 'wire') === ui.wire); });
  el.wire.setAttribute('aria-pressed', ui.wire ? 'true' : 'false');
}

/* callout pins */
const pinEls = $$('.pin').map(function (p) { return { el: p, lab: $('.lab', p), key: p.dataset.key, o: { x: 0, y: 0, vis: true }, side: '' }; });
pinEls.forEach(function (p) {
  $$('.dot, .lab', p.el).forEach(function (n) {
    n.addEventListener('pointerenter', function () { ui.hover = p.key; });
    n.addEventListener('pointerleave', function () { if (ui.hover === p.key) ui.hover = null; });
  });
  const dot = $('.dot', p.el);
  dot.addEventListener('focus', function () { ui.hover = p.key; });
  dot.addEventListener('blur', function () { if (ui.hover === p.key) ui.hover = null; });
  dot.addEventListener('click', function () { ui.tapped = ui.tapped === p.key ? null : p.key; });
  dot.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ui.tapped = ui.tapped === p.key ? null : p.key; } });
});
function updatePins() {
  const a = S.pins;
  pinEls.forEach(function (p) {
    const show = gl && a > 0.02;
    p.el.style.visibility = show ? 'visible' : 'hidden';
    if (!show) { if (ui.tapped === p.key) ui.tapped = null; return; }
    p.el.style.opacity = a.toFixed(3);
    if (projectAnchor(p.key, p.o)) {
      p.el.style.transform = 'translate3d(' + p.o.x.toFixed(1) + 'px,' + p.o.y.toFixed(1) + 'px,0)';
      /* put the label on whichever side has room, with hysteresis so it does not flicker while orbiting */
      const W = window.innerWidth, off = W < 900 ? 40 : 72;
      const roomR = W - p.o.x - off - 10, roomL = p.o.x - off - 10;
      let side = p.side || (roomR >= roomL ? 'r' : 'l');
      if (side === 'r' && roomL > roomR + 40) side = 'l';
      else if (side === 'l' && roomR > roomL + 40) side = 'r';
      if (side !== p.side) { p.el.classList.remove('l', 'r'); p.el.classList.add(side); p.side = side; }
      p.lab.style.maxWidth = Math.round(clamp(side === 'r' ? roomR : roomL, 90, 320)) + 'px';
      p.el.classList.toggle('on', S.active === p.key);
    }
  });
}

/* mouse parallax + drag to orbit */
window.addEventListener('pointermove', function (e) {
  if (e.pointerType !== 'mouse') return;
  input.tmx = (e.clientX / window.innerWidth - 0.5) * 2;
  input.tmy = (e.clientY / window.innerHeight - 0.5) * 2;
}, { passive: true });
const cv = $('#gl');
let dragId = null, lx = 0, ly = 0;
cv.addEventListener('pointerdown', function (e) {
  if (!gl) return;
  dragId = e.pointerId; lx = e.clientX; ly = e.clientY; input.dragging = true; cv.classList.add('drag');
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* not supported */ }
});
cv.addEventListener('pointermove', function (e) {
  if (!input.dragging || e.pointerId !== dragId) return;
  input.dAz -= (e.clientX - lx) * 0.006;
  input.dEl = clamp(input.dEl + (e.clientY - ly) * 0.004, -0.8, 0.8);
  lx = e.clientX; ly = e.clientY;
});
['pointerup', 'pointercancel'].forEach(function (ev) {
  cv.addEventListener(ev, function (e) { if (e.pointerId === dragId) { input.dragging = false; dragId = null; cv.classList.remove('drag'); } });
});

/* HUD readouts */
const navLinks = $$('#top nav a');
let lastPhase = -1, lastPct = -1;
function updateHUD(sy) {
  const mid = sy + viewH / 2;
  let ph = 0;
  for (let i = 0; i < secs.length; i++) if (mid >= secs[i].top) ph = i;
  ui.phase = ph;
  const p = clamp(sy / maxScroll, 0, 1), pct = Math.round(p * 100);
  el.mk.style.top = (p * 100) + '%';
  el.fill.style.height = (p * 100) + '%';
  if (pct !== lastPct) { lastPct = pct; el.pct.textContent = pct; el.alt.textContent = String(Math.round(p * 120)).padStart(3, '0'); }
  if (ph !== lastPhase) {
    lastPhase = ph;
    el.phase.textContent = '0' + ph + ' ' + PH[ph];
    navLinks.forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-go') === secs[ph].id); });
    ticks.forEach(function (b, i) { b.classList.toggle('on', i === ph); });
  }
}

/* main loop */
let last = performance.now(), smoothY = window.pageYOffset || 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  smoothY += (window.pageYOffset - smoothY) * (1 - Math.exp(-dt * (reduce ? 60 : 7)));
  if (ui.manualEx !== null && Math.abs(window.pageYOffset - manualAt) > 140) ui.manualEx = null;
  updateHUD(smoothY);
  if (!gl) return;
  const k = 1 - Math.exp(-dt * 4);
  input.mx += (input.tmx - input.mx) * k; input.my += (input.tmy - input.my) * k;
  renderFrame(dt, now / 1000, smoothY);
  updatePins();
  syncControls();
}

/* layout + boot */
let keysTimer = 0;
function relayout() { buildKeys(); layoutGauge(); }
function scheduleLayout() { clearTimeout(keysTimer); keysTimer = setTimeout(relayout, 60); }
function boot() {
  try {
    if (typeof THREE === 'undefined') throw new Error('Three.js did not load');
    initRenderer(); buildMaterials(); buildDrone(); buildFlow(); resizeGL();
    gl = true;
  } catch (err) {
    console.warn('3D view disabled:', err && err.message ? err.message : err);
    document.documentElement.classList.add('no-gl');
  }
  buildKeys(); layoutGauge();
  window.addEventListener('resize', function () { if (gl) resizeGL(); scheduleLayout(); });
  window.addEventListener('load', scheduleLayout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleLayout);
  $$('details.media').forEach(function (d) { d.addEventListener('toggle', scheduleLayout); });
  if (window.ResizeObserver) new ResizeObserver(scheduleLayout).observe($('#flight'));
  if (location.hash && $(location.hash.replace(/[^#\w-]/g, '')) && $(location.hash.replace(/[^#\w-]/g, '')).classList.contains('sec')) {
    setTimeout(function () { go(location.hash.slice(1)); }, 120);
  }
  requestAnimationFrame(loop);
}
boot();

})();
