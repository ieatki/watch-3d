// Procedural canvas textures: dial, subdials, tachymeter bezel, movement finishes.
import * as THREE from 'three';

const TAU = Math.PI * 2;
// Close-ups need sharper print; phones get half size to save memory.
let HI = true;
export function setQuality(hi) { HI = hi; }

export const FONT = '"Jost", "Futura", "Helvetica Neue", Arial, sans-serif';

function mk(n) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return [c, c.getContext('2d')];
}

function toTex(c, { srgb = true, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Draw in millimetres: origin at the centre, canvas y points down (6 o'clock).
function mm(g, N, R, mirror = false) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.translate(N / 2, N / 2);
  const k = N / 2 / R;
  g.scale(mirror ? -k : k, k);
  g._k = k;
}

function txt(g, s, x, y, size, { weight = 500, color, rot = 0, spacing = 0, align = 'center' } = {}) {
  const k = g._k;
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  g.scale(1 / k, 1 / k);
  g.font = `${weight} ${size * k}px ${FONT}`;
  if ('letterSpacing' in g) g.letterSpacing = `${spacing * k}px`;
  if (color) g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(s, 0, 0);
  g.restore();
}

// Angle a is measured clockwise from 12 o'clock.
function tick(g, a, r0, r1, w) {
  const s = Math.sin(a), c = -Math.cos(a);
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(s * r0, c * r0);
  g.lineTo(s * r1, c * r1);
  g.stroke();
}

function arcText(g, s, r, aCenter, size, opts = {}) {
  const k = g._k;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.font = `${opts.weight || 500} ${size * k}px ${FONT}`;
  const sp = opts.spacing || 0;
  const widths = [...s].map((ch) => g.measureText(ch).width / k + sp);
  g.restore();
  const total = widths.reduce((a, b) => a + b, 0);
  let a = aCenter - total / 2 / r;
  [...s].forEach((ch, i) => {
    const am = a + widths[i] / 2 / r;
    txt(g, ch, Math.sin(am) * r, -Math.cos(am) * r, size, { ...opts, spacing: 0, rot: am });
    a += widths[i] / r;
  });
}

// Subdial centres in canvas coordinates (y down).
const SUBS = [[6.3, 0], [0, 6.3], [-6.3, 0]];

export function dialTexture(v) {
  const N = HI ? 4096 : 2048, R = 14.6;
  const [c, g] = mk(N);
  mm(g, N, R);
  g.fillStyle = v.dial;
  g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();

  if (v.sunburst) {
    if (g.createConicGradient) {
      const cg = g.createConicGradient(-Math.PI / 4, 0, 0);
      const n = 8;
      for (let i = 0; i <= n; i++) cg.addColorStop(i / n, i % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.16)');
      g.fillStyle = cg;
      g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
    }
    for (let i = 0; i < 1200; i++) {
      g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
      tick(g, (i / 1200) * TAU, 0.4, R, 0.012);
    }
  } else {
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, R);
    rg.addColorStop(0, 'rgba(255,255,255,0.05)');
    rg.addColorStop(1, 'rgba(0,0,0,0.07)');
    g.fillStyle = rg;
    g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
  }

  // Soft shadow where each subdial is recessed.
  for (const [x, y] of SUBS) {
    const rg = g.createRadialGradient(x, y, 3.75, x, y, 4.4);
    rg.addColorStop(0, 'rgba(0,0,0,0.35)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.beginPath(); g.arc(x, y, 4.4, 0, TAU); g.fill();
  }

  // Quarter-second minute track: 240 divisions (28,800 vph = 8 beats/s, shown as 1/4 s).
  g.strokeStyle = v.print;
  for (let i = 0; i < 240; i++) {
    const a = (i / 240) * TAU;
    if (i % 20 === 0) tick(g, a, 13.05, 14.25, 0.17);
    else if (i % 4 === 0) tick(g, a, 13.5, 14.25, 0.07);
    else tick(g, a, 13.88, 14.25, 0.035);
  }
  g.lineWidth = 0.04;
  g.beginPath(); g.arc(0, 0, 14.25, 0, TAU); g.stroke();
  g.beginPath(); g.arc(0, 0, 13.88, 0, TAU); g.stroke();

  g.fillStyle = v.print;
  txt(g, 'CHRONOGRAPH', 0, -4.1, 0.95, { weight: 600, spacing: 0.14 });
  txt(g, 'AUTOMATIC', 0, -2.95, 0.6, { weight: 500, spacing: 0.2 });
  txt(g, 'CERTIFIED CHRONOMETER', 0, 11.2, 0.52, { weight: 500, spacing: 0.12 });
  return toTex(c);
}

export function subdialTexture(v, kind) {
  const N = HI ? 2048 : 1024, R = 3.9;
  const [c, g] = mk(N);
  mm(g, N, R);
  g.fillStyle = v.subCenter;
  g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
  // Snailed (concentric) finish.
  for (let i = 0, r = 0.15; r < 3.05; r += 0.07, i++) {
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    g.lineWidth = 0.035;
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
  }
  // Contrasting outer ring.
  g.fillStyle = v.subRing;
  g.beginPath(); g.arc(0, 0, R, 0, TAU); g.arc(0, 0, 3.0, 0, TAU, true); g.fill();

  const spec = {
    sec: { n: 60, major: 5, nums: [[60, 0], [20, 1 / 3], [40, 2 / 3]] },
    min: { n: 30, major: 5, nums: [[30, 0], [10, 1 / 3], [20, 2 / 3]], special: [3, 6, 9] },
    hour: { n: 24, major: 2, nums: [[12, 0], [3, 0.25], [6, 0.5], [9, 0.75]] },
  }[kind];
  g.strokeStyle = v.subRingPrint;
  for (let i = 0; i < spec.n; i++) {
    const big = i % spec.major === 0;
    tick(g, (i / spec.n) * TAU, big ? 3.12 : 3.45, 3.84, big ? 0.12 : 0.05);
  }
  if (spec.special) {
    g.fillStyle = v.subRingPrint;
    for (const m of spec.special) {
      const a = (m / 30) * TAU;
      g.beginPath(); g.arc(Math.sin(a) * 3.3, -Math.cos(a) * 3.3, 0.13, 0, TAU); g.fill();
    }
  }
  g.strokeStyle = v.subPrint;
  g.lineWidth = 0.035;
  g.beginPath(); g.arc(0, 0, 2.98, 0, TAU); g.stroke();
  g.fillStyle = v.subPrint;
  for (const [num, f] of spec.nums) {
    const a = f * TAU;
    txt(g, String(num), Math.sin(a) * 2.25, -Math.cos(a) * 2.25, 0.82, { weight: 500 });
  }
  return toTex(c);
}

export const TACHY_LABELS = [400, 300, 240, 200, 180, 160, 150, 140, 130, 120, 110, 100, 90, 85, 80, 75, 70, 65, 60];

export function bezelTexture(v, R = 19.45) {
  const N = HI ? 4096 : 2048;
  const [c, g] = mk(N);
  mm(g, N, R);
  g.fillStyle = v.bezelBase;
  g.fillRect(-R, -R, 2 * R, 2 * R);
  if (v.bezel === 'ceramic') {
    const rg = g.createRadialGradient(0, 0, 15, 0, 0, R);
    rg.addColorStop(0, 'rgba(255,255,255,0.03)');
    rg.addColorStop(1, 'rgba(0,0,0,0.2)');
    g.fillStyle = rg;
    g.fillRect(-R, -R, 2 * R, 2 * R);
  } else {
    for (let i = 0; i < 900; i++) {
      g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
      tick(g, (i / 900) * TAU, 15.5, R, 0.02);
    }
  }
  g.strokeStyle = v.bezelPrint;
  g.fillStyle = v.bezelPrint;
  const ticks = [];
  for (let s = 400; s >= 60;) {
    ticks.push(s);
    s -= s > 300 ? 20 : s > 200 ? 10 : s > 100 ? 5 : 1;
  }
  for (const s of ticks) {
    const a = (3600 / s / 60) * TAU;
    const major = TACHY_LABELS.includes(s);
    tick(g, a, 15.78, major ? 16.8 : 16.3, major ? 0.14 : 0.06);
  }
  g.lineWidth = 0.05;
  g.beginPath(); g.arc(0, 0, 15.78, 0, TAU); g.stroke();
  for (const s of TACHY_LABELS) {
    const a = (3600 / s / 60) * TAU;
    const r = 17.9;
    txt(g, String(s), Math.sin(a) * r, -Math.cos(a) * r, 1.35, { weight: 500, rot: a, spacing: -0.03 });
  }
  arcText(g, 'UNITS PER HOUR', 17.9, 0.47, 0.92, { weight: 500, spacing: 0.08 });
  return toTex(c);
}

// Perlage: overlapping circular graining (greyscale, tileable).
export function perlage() {
  const N = 1024, n = 8, step = N / n;
  const [c, g] = mk(N);
  g.fillStyle = '#9b9ea2';
  g.fillRect(0, 0, N, N);
  for (let row = -1; row <= n; row++) {
    for (let col = -1; col <= n; col++) {
      const x = col * step + (row % 2 ? step / 2 : 0), y = row * step * 0.86;
      const r = step * 0.62;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, '#f2f3f4');
      rg.addColorStop(0.55, '#c3c6ca');
      rg.addColorStop(1, '#8d9094');
      g.fillStyle = rg;
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      for (let j = 1; j < 9; j++) {
        g.strokeStyle = j % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
        g.lineWidth = 1.5;
        g.beginPath(); g.arc(x, y, (r * j) / 9, 0, TAU); g.stroke();
      }
    }
  }
  const t = toTex(c, { repeat: true });
  t.repeat.set(1 / 4, 1 / 4);
  return t;
}

function cotesBands(g, x0, x1, y0, y1, band) {
  for (let y = y0; y < y1; y += band) {
    const lg = g.createLinearGradient(0, y, 0, y + band);
    lg.addColorStop(0, '#f1f2f3');
    lg.addColorStop(0.45, '#c8cbcf');
    lg.addColorStop(0.55, '#a5a9ae');
    lg.addColorStop(1, '#eceef0');
    g.fillStyle = lg;
    g.fillRect(x0, y, x1 - x0, band);
  }
}

// Côtes de Genève stripes, tileable.
export function cotes() {
  const N = 512;
  const [c, g] = mk(N);
  cotesBands(g, 0, N, 0, N, N / 4);
  const t = toTex(c, { repeat: true });
  t.repeat.set(1 / 10, 1 / 10);
  t.rotation = 0.6;
  return t;
}

// Rotor: stripes plus engraved calibre text. Mirrored, because it is read from the back.
export function rotorTexture(gold) {
  const N = 2048, R = 13.3;
  const [c, g] = mk(N);
  mm(g, N, R, true);
  g.save();
  g.rotate(-0.5);
  cotesBands(g, -20, 20, -20, 20, 2.6);
  g.restore();
  g.fillStyle = gold;
  arcText(g, 'CALIBRE C·40  ·  44 JEWELS', 11.75, 0, 0.95, { weight: 600, spacing: 0.15 });
  arcText(g, 'ADJUSTED TO FIVE POSITIONS', 9.9, 0, 0.75, { weight: 500, spacing: 0.15 });
  const t = toTex(c);
  t.repeat.set(1 / (2 * R), 1 / (2 * R));
  t.offset.set(0.5, 0.5);
  return t;
}
