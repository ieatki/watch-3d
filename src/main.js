import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWatch, poseWatch } from './watch.js';
import { setQuality } from './textures.js';
import { VARIANTS, PARTS } from './parts.js';

const TAU = Math.PI * 2;
const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};

// ---------- Renderer, scene, lights ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
setQuality(renderer.capabilities.maxTextureSize >= 8192 && Math.min(screen.width, screen.height) > 700);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 3000);

const key = new THREE.DirectionalLight(0xffffff, 1.9);
key.position.set(60, 90, 120);
const rim = new THREE.DirectionalLight(0xbfd4ff, 0.9);
rim.position.set(-90, 30, -80);
const fill = new THREE.HemisphereLight(0xffffff, 0x202024, 0.35);
// A soft lamp that rides with the camera, like a watchmaker's loupe light, so the works are lit from your view.
// Set above and to the side of the view so it never bounces straight back off the dial or crystal.
const loupe = new THREE.PointLight(0xfff6ea, 0.8, 0, 0);
loupe.position.set(-70, 90, 10);
camera.add(loupe);
// The key light casts shadows. Only the movement casts and receives, which keeps the cost down and stops
// the case from darkening the works; wheels then throw visible shadows onto the wheels and plates beneath them.
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const shade = key;
shade.castShadow = true;
shade.shadow.mapSize.set(2048, 2048);
shade.shadow.bias = -0.0004;
shade.shadow.normalBias = 0.03;
const SHADE_DIR = key.position.clone().normalize();
scene.add(key, rim, fill, camera, key.target);
const MOVEMENT = new Set(['motionWorks', 'mainplate', 'train', 'escapement', 'chrono', 'bridges']);
function applyShadows(w) {
  for (const l of w.layers) {
    const on = MOVEMENT.has(l.g.name);
    l.g.traverse((o) => { if (o.isMesh) { o.castShadow = on; o.receiveShadow = on; } });
  }
}

const pivot = new THREE.Group();
scene.add(pivot);
const HOME = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32, 0.5, 0.06, 'XYZ'));
pivot.quaternion.copy(HOME);
const EXPLODED = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, 0.88, 0.05, 'XYZ'));
let autoPose = true;
// When set, the watch eases round to this orientation (Face on / Reset view).
let orientGoal = null;
const FACE_ON = new THREE.Quaternion();

// ---------- State ----------
let watch = null;
let variantId = VARIANTS[store.get('watch.variant', 'panda')] ? store.get('watch.variant', 'panda') : 'panda';
let explode = 0, explodeT = 0, zoom = 1, zoomT = 1;
const ZMIN = 0.035, ZMAX = 1.6;
// Camera focus: a point fixed to one part of the watch, so the view follows it as you rotate or explode.
const focus = { obj: null, p: new THREE.Vector3(), world: new THREE.Vector3(), goal: new THREE.Vector3() };
let lastClick = { t: 0, x: 0, y: 0 };
let lume = false, ghost = false;
// Take-apart mode: clicked parts go to the tray; clicking a tray item puts it back.
let removeMode = false;
const removed = new Set();
const chrono = { running: false, start: 0, acc: 0, fly: null };
const anim = { colA: 0, colT: 0, hammer: 0, opPulse: 0, pressTop: 0, pressBot: 0, crownOut: 0, crownT: 0, crownSpin: 0, hackAt: 0 };
const rotor = { a: Math.PI, w: 0 };
let ratchetA = 0;
let selected = null;

// ---------- Build / swap variants ----------
const hiCache = new Map();
function hiMat(base) {
  let h = hiCache.get(base);
  if (!h) {
    h = base.clone();
    h.emissive = new THREE.Color(0x3a7bff);
    h.emissiveIntensity = 0.45;
    hiCache.set(base, h);
  }
  return h;
}
function paintSelection() {
  if (!watch) return;
  for (const m of watch.pick) m.material = m.userData.part === selected ? hiMat(m.userData.base) : m.userData.base;
}

function setVariant(id) {
  variantId = id;
  store.set('watch.variant', id);
  if (watch) {
    pivot.remove(watch.root);
    watch.dispose();
  }
  for (const m of hiCache.values()) m.dispose();
  hiCache.clear();
  watch = buildWatch(VARIANTS[id]);
  pivot.add(watch.root);
  applyShadows(watch);
  watch.setLume(lume);
  watch.setGhost(ghost);
  watch.setRealistic(realistic);
  applyRemoved();
  paintSelection();
  $('variantSelect').value = id;
  const sw = $('variantSw');
  sw.style.setProperty('--a', VARIANTS[id].swatch[0]);
  sw.style.setProperty('--b', VARIANTS[id].swatch[1]);
  $('variantNote').textContent = VARIANTS[id].note;
}

// ---------- Chronograph ----------
function elapsed(now = performance.now()) {
  return chrono.acc + (chrono.running ? (now - chrono.start) / 1000 : 0);
}
function chronoAngles(el) {
  return {
    sec: ((Math.floor(el * 8) / 8) % 60) / 60 * TAU,
    min: (Math.floor(el / 60) % 30) / 30 * TAU,
    hour: ((el / 3600) % 12) / 12 * TAU,
  };
}
function startStop() {
  const n = performance.now();
  if (chrono.running) { chrono.acc = elapsed(n); chrono.running = false; }
  else { chrono.fly = null; chrono.start = n; chrono.running = true; }
  anim.colT += TAU / 7;
  anim.opPulse = 1;
  anim.pressTop = 1;
  updateChronoUI();
}
function reset() {
  anim.pressBot = 1;
  if (chrono.running) { flash('Stop the chronograph first. Like the real watch, reset only works when stopped.'); return; }
  if (chrono.acc === 0) return;
  chrono.fly = { from: chronoAngles(chrono.acc), t0: performance.now() };
  chrono.acc = 0;
  anim.hammer = 1;
  updateChronoUI();
}
function toggleCrown() {
  anim.crownT = anim.crownT ? 0 : 1;
  if (anim.crownT) anim.hackAt = Date.now();
  flash(anim.crownT ? 'Crown pulled out: the balance stops and the seconds hold still.' : 'Crown screwed home: the watch restarts on live time.');
}
function updateChronoUI() {
  $('startBtn').textContent = chrono.running ? 'Stop' : 'Start';
  $('startBtn').setAttribute('aria-pressed', String(chrono.running));
}

let flashTimer = 0;
function flash(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---------- Info card ----------
// Compact card docked bottom-left. Parts you click to *operate* (pushers, crown,
// rotor) only get a brief card that fades after a few seconds, so it never sits
// over the watch while you watch the chronograph run.
const ACTIVE = new Set(['pusherTop', 'pusherBottom', 'crown', 'rotor', 'columnWheel', 'operatingLever', 'resetHammers']);
let infoTimer = 0;
function select(part, opts = {}) {
  selected = part;
  paintSelection();
  const card = $('info');
  clearTimeout(infoTimer);
  if (!part) { card.hidden = true; return; }
  const p = PARTS[part];
  const brief = opts.brief ?? ACTIVE.has(part);
  card.hidden = false;
  card.classList.remove('open');
  $('infoMore').textContent = 'More';
  $('infoName').textContent = p.name;
  $('infoDesc').textContent = p.desc;
  $('infoTry').textContent = p.try || '';
  $('infoTry').hidden = !p.try;
  if (brief) infoTimer = setTimeout(() => { if (selected === part && !card.matches(':hover') && !card.classList.contains('open')) select(null); }, 3500);
}

function act(part) {
  if (part === 'pusherTop' || part === 'columnWheel' || part === 'operatingLever') startStop();
  else if (part === 'pusherBottom' || part === 'resetHammers') reset();
  else if (part === 'crown') toggleCrown();
  else if (part === 'rotor') rotor.w += (Math.random() < 0.5 ? -1 : 1) * 14;
}

// ---------- Remove parts into the tray ----------
function applyRemoved() {
  if (!watch) return;
  for (const m of watch.pick) m.visible = !removed.has(m.userData.part);
}
function removePart(part) {
  if (removed.has(part)) return;
  removed.add(part);
  if (selected === part) select(null);
  applyRemoved();
  renderTray();
}
function restorePart(part) {
  removed.delete(part);
  applyRemoved();
  renderTray();
  resize();
}
function renderTray() {
  const tray = $('tray');
  tray.hidden = !removeMode && removed.size === 0;
  document.body.classList.toggle('tray-open', !tray.hidden);
  $('trayCount').textContent = removed.size ? String(removed.size) : '';
  $('restoreAll').hidden = removed.size === 0;
  const list = $('trayList');
  list.innerHTML = '';
  if (!removed.size) {
    const p = document.createElement('p');
    p.className = 'trayEmpty';
    p.textContent = 'Click a part to remove it.';
    list.append(p);
    return;
  }
  for (const part of [...removed].reverse()) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.className = 'trayItem';
    b.title = 'Put it back';
    b.textContent = PARTS[part].name;
    b.addEventListener('click', () => restorePart(part));
    li.append(b);
    list.append(li);
  }
}
function setRemoveMode(on) {
  removeMode = on;
  $('removeBtn').setAttribute('aria-pressed', String(on));
  document.body.classList.toggle('removing', on);
  renderTray();
  resize();
  if (on) flash('Take-apart mode: click parts to remove them. Click them in the tray to put them back.');
}

// ---------- Picking ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pickAt(x, y) {
  if (!watch) return null;
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const hits = ray.intersectObjects(watch.pick, false).filter((h) => shown(h.object));
  for (let i = 0; i < hits.length; i++) {
    const part = hits[i].object.userData.part;
    if (part === 'crystal' && explode < 0.4 && i < hits.length - 1) continue;
    if (watch.isGhost(part)) continue;
    return part;
  }
  return null;
}

// ---------- Input: drag to rotate, wheel to explode, pinch to explode ----------
const pointers = new Map();
let drag = null, vel = { x: 0, y: 0 }, pinchD = 0, pinchM = null, hoverXY = null;
// Drag mode: left-drag rotates by default; in Move mode it pans instead.
// Right-drag, middle-drag and Shift-drag always pan; a two-finger drag pans on touch.
let moveMode = false;
function setMoveMode(on) {
  moveMode = on;
  $('dragRotate').setAttribute('aria-pressed', String(!on));
  $('dragMove').setAttribute('aria-pressed', String(on));
  canvas.classList.toggle('moving', on);
}
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
function rotateBy(dx, dy) {
  autoPose = false;
  orientGoal = null;
  q.setFromAxisAngle(AY, dx * 0.006); pivot.quaternion.premultiply(q);
  q.setFromAxisAngle(AX, dy * 0.006); pivot.quaternion.premultiply(q);
}
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), alt: e.button === 2 || e.button === 1, pan: e.button === 2 || e.button === 1 || e.shiftKey || moveMode };
  else { drag = null; const [a, b] = [...pointers.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); pinchM = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  vel = { x: 0, y: 0 };
});
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    setExplode(explodeT + (d - pinchD) * 0.004);
    if (pinchM) panBy(m.x - pinchM.x, m.y - pinchM.y);
    pinchD = d; pinchM = m;
    return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) canvas.classList.add('dragging');
    if (drag.pan) panBy(dx, dy);
    else rotateBy(dx, dy);
    vel = drag.pan ? { x: 0, y: 0 } : { x: dx, y: dy };
    hideTip();
  } else if (e.pointerType === 'mouse') hoverXY = { x: e.clientX, y: e.clientY };
});
function endPointer(e) {
  pointers.delete(e.pointerId);
  if (drag && e.type === 'pointerup') {
    const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
    if (moved < 5 && performance.now() - drag.t < 600 && !drag.alt) {
      vel = { x: 0, y: 0 };
      const now = performance.now();
      const dbl = now - lastClick.t < 380 && Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < 12;
      lastClick = dbl ? { t: 0, x: 0, y: 0 } : { t: now, x: e.clientX, y: e.clientY };
      if (dbl) { focusOn(e.clientX, e.clientY); drag = null; return; }
      const part = pickAt(e.clientX, e.clientY);
      if (removeMode) { if (part) removePart(part); }
      else { select(part); if (part) act(part); }
    }
  }
  drag = null;
  canvas.classList.remove('dragging');
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerleave', () => { hoverXY = null; hideTip(); });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
  if (e.ctrlKey || e.metaKey || e.altKey) zoomAt(e.clientX, e.clientY, zoomT * Math.exp(dy * 0.008));
  else setExplode(explodeT + dy * 0.0012);
}, { passive: false });

function setExplode(x) {
  explodeT = clamp(x, 0, 1);
  $('explode').value = String(Math.round(explodeT * 100));
}
function setZoom(z) {
  zoomT = clamp(z, ZMIN, ZMAX);
  $('zoom').value = String(Math.round(Math.log(zoomT / ZMAX) / Math.log(ZMIN / ZMAX) * 100));
  $('zoomPct').textContent = `${Math.round(100 / zoomT)}%`;
}

// Point on the plane through the focus (facing the camera) under a screen position.
const plane = new THREE.Plane(), tmpV = new THREE.Vector3();
function screenToFocusPlane(x, y, out) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  plane.setFromNormalAndCoplanarPoint(tmpV.set(0, 0, 1), focus.world);
  return ray.ray.intersectPlane(plane, out);
}
function setFocusWorld(obj, worldPoint) {
  focus.obj = obj;
  focus.p.copy(obj.worldToLocal(worldPoint.clone()));
}
// Zoom so the point under the cursor stays put.
function zoomAt(x, y, z) {
  const before = zoomT;
  setZoom(z);
  const k = 1 - zoomT / before;
  const hit = screenToFocusPlane(x, y, new THREE.Vector3());
  if (!hit || !k) return;
  setFocusWorld(pivot, focus.goal.clone().lerp(hit, k));
}
function panBy(dx, dy) {
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const perPx = (2 * camera.position.distanceTo(focus.world) * Math.tan(fov / 2)) / canvas.clientHeight;
  const w = focus.goal.clone().add(tmpV.set(-dx * perPx, dy * perPx, 0));
  setFocusWorld(focus.obj || pivot, w);
}
function layerOf(o) {
  while (o.parent && o.parent !== watch.root) o = o.parent;
  return o.parent === watch.root ? o : pivot;
}
// Fly in to a point on a part.
function focusOn(x, y) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(watch.pick, false).find((h) => h.object.visible && (h.object.userData.part !== 'crystal' || explode > 0.4) && !watch.isGhost(h.object.userData.part));
  if (!hit) return;
  setFocusWorld(layerOf(hit.object), hit.point);
  setZoom(Math.min(zoomT, 0.14));
}
function resetFocus() { focus.obj = pivot; focus.p.set(0, 0, 0); }

// Hover tooltip.
const tip = $('tip');
function hideTip() { tip.classList.remove('show'); canvas.classList.remove('hot'); }
function hover() {
  if (!hoverXY || drag) return;
  const part = pickAt(hoverXY.x, hoverXY.y);
  if (!part) { hideTip(); return; }
  tip.textContent = PARTS[part].name;
  tip.style.transform = `translate(${hoverXY.x + 14}px, ${hoverXY.y + 14}px)`;
  tip.classList.add('show');
  canvas.classList.add('hot');
}

// ---------- Panel controls ----------
const vsel = $('variantSelect');
vsel.innerHTML = Object.values(VARIANTS).map((v) => `<option value="${v.id}">${v.name}</option>`).join('');
vsel.addEventListener('change', () => { if (vsel.value !== variantId) setVariant(vsel.value); vsel.blur(); });
$('dragRotate').addEventListener('click', () => setMoveMode(false));
$('dragMove').addEventListener('click', () => setMoveMode(true));
$('startBtn').addEventListener('click', () => { startStop(); select('pusherTop'); });
$('resetBtn').addEventListener('click', () => { reset(); select('pusherBottom'); });
$('explode').addEventListener('input', (e) => { explodeT = Number(e.target.value) / 100; });
$('zoom').addEventListener('input', (e) => { setZoom(ZMAX * (ZMIN / ZMAX) ** (Number(e.target.value) / 100)); });
$('zoomIn').addEventListener('click', () => setZoom(zoomT / 1.6));
$('zoomOut').addEventListener('click', () => setZoom(zoomT * 1.6));
$('lumeBtn').addEventListener('click', () => {
  lume = !lume;
  $('lumeBtn').setAttribute('aria-pressed', String(lume));
  document.body.classList.toggle('lume', lume);
  watch.setLume(lume);
  const k = lume ? 0.06 : 1;
  key.intensity = 1.6 * k; rim.intensity = 0.9 * k; fill.intensity = 0.35 * k; loupe.intensity = 1.1 * k;
});
$('removeBtn').addEventListener('click', () => setRemoveMode(!removeMode));
$('restoreAll').addEventListener('click', () => { removed.clear(); applyRemoved(); renderTray(); });
$('trayDone').addEventListener('click', () => setRemoveMode(false));
let realistic = store.get('watch.realistic', '0') === '1';
function setRealistic(on) {
  realistic = on;
  store.set('watch.realistic', on ? '1' : '0');
  $('realBtn').setAttribute('aria-pressed', String(on));
  for (const m of hiCache.values()) m.dispose();
  hiCache.clear();
  watch?.setRealistic(on);
  paintSelection();
}
$('realBtn').addEventListener('click', () => setRealistic(!realistic));
$('ghostBtn').addEventListener('click', () => {
  ghost = !ghost;
  $('ghostBtn').setAttribute('aria-pressed', String(ghost));
  for (const m of hiCache.values()) m.dispose();
  hiCache.clear();
  watch.setGhost(ghost);
  paintSelection();
  if (ghost) flash('See-through: the case, dial and caseback fade so you can watch the movement run.');
});
$('faceBtn').addEventListener('click', () => { autoPose = false; vel = { x: 0, y: 0 }; orientGoal = FACE_ON.clone(); resetFocus(); });
$('viewBtn').addEventListener('click', () => { autoPose = false; orientGoal = FACE_ON.clone(); vel = { x: 0, y: 0 }; setExplode(0); setZoom(1); resetFocus(); });
$('infoClose').addEventListener('click', () => select(null));
$('infoMore').addEventListener('click', () => { const c = $('info'); c.classList.toggle('open'); clearTimeout(infoTimer); $('infoMore').textContent = c.classList.contains('open') ? 'Less' : 'More'; });
window.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, button') && (e.key === ' ' || e.key === 'Enter')) return;
  if (e.key === ' ') { e.preventDefault(); startStop(); }
  else if (e.key === 'r' || e.key === 'R') reset();
  else if (e.key === 't' || e.key === 'T') setRemoveMode(!removeMode);
  else if (e.key === 'x' || e.key === 'X') $('ghostBtn').click();
  else if (e.key === 'e' || e.key === 'E') setExplode(explodeT > 0.5 ? 0 : 1);
  else if (e.key === 'm' || e.key === 'M') setMoveMode(!moveMode);
  else if (e.key === 'b' || e.key === 'B') setRealistic(!realistic);
  else if (e.key.startsWith('Arrow')) {
    const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
    if (moveMode || e.shiftKey) panBy(d[0], d[1]); else { autoPose = false; rotateBy(d[0], d[1]); }
  }
  else if (e.key === '+' || e.key === '=') setZoom(zoomT / 1.4);
  else if (e.key === '-' || e.key === '_') setZoom(zoomT * 1.4);
  else if (e.key === 'f' || e.key === 'F') $('faceBtn').click();
  else if (e.key === '0') $('viewBtn').click();
  else if (e.key === 'Escape') select(null);
});

// ---------- Layout ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const side = w > 900 ? $('panel').offsetWidth + 16 : 0;
  const bottom = w <= 900 ? Math.min($('panel').offsetHeight, h * 0.5) : 0;
  stageFrac = (h - bottom - 60) / h;
  camera.setViewOffset(w, h, side / 2, (bottom - 50) / 2 * (bottom ? 1 : 0), w, h);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
let stageFrac = 1;

// ---------- Loop ----------
const easeInOut = (t) => t * t * (3 - 2 * t);
const gLocal = new THREE.Vector3(), qi = new THREE.Quaternion();
let last = performance.now();
const pad = (n, w = 2) => String(n).padStart(w, '0');

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // Inertia.
  if (!drag && (Math.abs(vel.x) + Math.abs(vel.y) > 0.01) && !autoPose) {
    rotateBy(vel.x, vel.y);
    vel.x *= 0.92; vel.y *= 0.92;
  }

  explode += (explodeT - explode) * Math.min(1, dt * 7);
  zoom += (zoomT - zoom) * Math.min(1, dt * 7);
  const e = easeInOut(explode);
  for (const L of watch.layers) {
    L.g.position.copy(L.off).multiplyScalar(e);
    if (L.hideAt) L.g.visible = e < L.hideAt;
  }
  // Until the viewer takes over, swing to a side-on view as the watch opens up.
  if (orientGoal) {
    pivot.quaternion.slerp(orientGoal, Math.min(1, dt * 7));
    if (pivot.quaternion.angleTo(orientGoal) < 0.002) { pivot.quaternion.copy(orientGoal); orientGoal = null; }
  } else if (autoPose && !drag) pivot.quaternion.slerpQuaternions(HOME, EXPLODED, e);

  // Camera distance: fit the watch (and its exploded stack) to the viewport.
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const needH = 92 + 10 * e, needW = 80 + 75 * e;
  const dH = needH / 2 / Math.tan(fov / 2) / stageFrac, dW = needW / 2 / Math.tan(fov / 2) / camera.aspect;
  // Follow the focus point; ease the camera toward it.
  focus.goal.copy(focus.p);
  (focus.obj || pivot).localToWorld(focus.goal);
  focus.world.lerp(focus.goal, Math.min(1, dt * 8));
  camera.position.set(focus.world.x, focus.world.y, focus.world.z + Math.max(dH, dW) * zoom);
  camera.lookAt(focus.world);
  // Keep the shadow lamp's box around what's on screen, so shadows stay sharp when zoomed in.
  {
    const span = Math.max(6, camera.position.distanceTo(focus.world) * Math.tan(fov / 2) * 1.3);
    const sc = shade.shadow.camera;
    if (Math.abs(sc.top - span) > span * 0.05) { sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.updateProjectionMatrix(); }
    sc.near = 1; sc.far = 260;
    shade.target.position.copy(focus.world);
    shade.position.copy(SHADE_DIR).multiplyScalar(120).add(focus.world);
  }

  // Crown animation (unscrew, then pull).
  anim.crownOut += (anim.crownT - anim.crownOut) * Math.min(1, dt * 5);
  anim.crownSpin = anim.crownOut * 4 * TAU;
  const hacked = anim.crownOut > 0.5;

  // Time: Date.now() keeps the balance and seconds in step with the beat.
  const t = hacked ? anim.hackAt : Date.now();
  const d = new Date(t);
  const s = d.getSeconds() + d.getMilliseconds() / 1000;
  const secA = (Math.floor(s * 8) / 8) / 60 * TAU;
  const minA = (d.getMinutes() + s / 60) / 60 * TAU;
  const hourA = ((d.getHours() % 12) + d.getMinutes() / 60 + s / 3600) / 12 * TAU;
  const balA = 4.7 * Math.sin((t / 1000) * TAU * 4);
  // Centre-wheel angle, continuous through the day and stepped 8 times a second like the train.
  const trainA = ((d.getHours() * 3600 + d.getMinutes() * 60 + Math.floor(s * 8) / 8) / 3600) * TAU;

  // Chronograph angles, with a quick fly-back on reset.
  let ch = chronoAngles(elapsed(now));
  if (chrono.fly) {
    const p = (now - chrono.fly.t0) / 260;
    if (p >= 1) chrono.fly = null;
    else {
      const k = (1 - p) ** 2;
      const f = chrono.fly.from;
      ch = { sec: f.sec * k, min: f.min * k, hour: f.hour * k };
    }
  }

  // Mechanism pulses.
  anim.colA += (anim.colT - anim.colA) * Math.min(1, dt * 12);
  anim.hammer = Math.max(0, anim.hammer - dt * 2.5);
  anim.opPulse = Math.max(0, anim.opPulse - dt * 4);
  anim.pressTop = Math.max(0, anim.pressTop - dt * 5);
  anim.pressBot = Math.max(0, anim.pressBot - dt * 5);

  // Rotor: a pendulum under gravity, in the watch's own frame.
  qi.copy(pivot.quaternion).invert();
  gLocal.set(0, -1, 0).applyQuaternion(qi);
  const mx = -Math.sin(rotor.a), my = Math.cos(rotor.a);
  const torque = mx * gLocal.y - my * gLocal.x;
  rotor.w += (torque * 38 - rotor.w * 0.8) * dt;
  rotor.a += rotor.w * dt;
  ratchetA -= Math.abs(rotor.w * dt) * 0.03;

  poseWatch(watch, {
    hourA, minA, secA, trainA, balA: hacked ? 0.6 : balA, chrono: ch, running: chrono.running,
    colA: anim.colA, hammer: Math.sin(anim.hammer * Math.PI), opPulse: Math.sin(anim.opPulse * Math.PI),
    pressTop: Math.sin(anim.pressTop * Math.PI), pressBot: Math.sin(anim.pressBot * Math.PI),
    rotorA: rotor.a, ratchetA, crownOut: anim.crownOut, crownSpin: anim.crownSpin,
  });

  hover();
  readouts(d, now);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

let lastText = '';
function readouts(d, now) {
  const el = elapsed(now);
  const tenths = Math.floor(el * 10);
  const txt = `${pad(Math.floor(el / 3600))}:${pad(Math.floor(el / 60) % 60)}:${pad(Math.floor(el) % 60)}.${tenths % 10}`;
  const clock = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const tach = el >= 9 && el <= 60 ? `${Math.round(3600 / el)} units/h` : el > 0 ? (el < 9 ? 'Under 9 s: off scale' : 'Over 60 s: off scale') : 'Start the chronograph';
  const key2 = txt + clock + tach;
  if (key2 === lastText) return;
  lastText = key2;
  $('chrono').textContent = txt;
  $('clock').textContent = clock;
  $('tachy').textContent = tach;
  if (selected === 'bezel' || selected === 'chronoHand') $('infoLive').textContent = `Tachymeter reading: ${tach}`;
  else $('infoLive').textContent = '';
}

// ---------- Boot ----------
async function boot() {
  const fontWait = Promise.all([
    document.fonts.load('500 40px Jost'), document.fonts.load('600 40px Jost'),
  ]).catch(() => {});
  await Promise.race([fontWait, new Promise((r) => setTimeout(r, 2500))]);
  setVariant(variantId);
  setRealistic(realistic);
  resetFocus();
  setZoom(1);
  setExplode(Number(store.get('watch.explode', 0)) || 0);
  explode = explodeT;
  updateChronoUI();
  resize();
  $('loading').hidden = true;
  requestAnimationFrame(frame);
  addEventListener('beforeunload', () => store.set('watch.explode', String(explodeT)));
}
window.__w = { shade, renderer, get pivot() { return pivot; }, get watch() { return watch; }, focusOn, zoomAt, rotateBy, setExplode, select, startStop, reset, toggleCrown, setVariant };
boot().catch((err) => {
  $('loading').textContent = 'Could not start 3D: ' + err.message;
  console.error(err);
});
