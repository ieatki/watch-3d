// Geometry helpers. All units are millimetres; the dial faces +Z, 12 o'clock is +Y.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;

// Extrude a 2D shape and centre it on z = 0.
export function extrude(shape, depth, { bevel = 0, curve = 32 } = {}) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: curve,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function circleShape(r) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0, TAU, false);
  return s;
}

export function ringShape(ro, ri) {
  const s = circleShape(ro);
  const p = new THREE.Path();
  p.absarc(0, 0, ri, 0, TAU, true);
  s.holes.push(p);
  return s;
}

export function sectorShape(ro, ri, a0, a1) {
  const s = new THREE.Shape();
  s.absarc(0, 0, ro, a0, a1, false);
  s.absarc(0, 0, ri, a1, a0, true);
  s.closePath();
  return s;
}

// Toothed wheel. `profile` lists [radius fraction, angle fraction] points per tooth.
const PROFILES = {
  spur: [[0, 0], [1, 0.22], [1, 0.48], [0, 0.7]],
  ratchet: [[0, 0], [1, 0.88], [0, 0.9]],
  escape: [[0, 0], [1, 0.5], [0.72, 0.68], [0, 0.74]],
  knurl: [[0, 0], [1, 0.5]],
};

export function gearShape(teeth, r, depth = 0.22, opts = {}) {
  const { profile = 'spur', spokes = 0, rim = 0.45, hub = 0.6, spokeW = 0.32, bore = 0 } = opts;
  const prof = PROFILES[profile];
  const rr = r - depth;
  const step = TAU / teeth;
  const s = new THREE.Shape();
  let first = true;
  for (let i = 0; i < teeth; i++) {
    for (const [f, af] of prof) {
      const a = i * step + af * step;
      const rad = rr + (r - rr) * f;
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      if (first) { s.moveTo(x, y); first = false; } else s.lineTo(x, y);
    }
  }
  s.closePath();
  if (spokes > 0) {
    const ro = rr - rim, ri = hub;
    if (ro > ri + 0.2) {
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * TAU, b = ((i + 1) / spokes) * TAU;
        const dO = spokeW / 2 / ro, dI = spokeW / 2 / ri;
        if (b - dI <= a + dI) continue;
        const p = new THREE.Path();
        p.absarc(0, 0, ro, a + dO, b - dO, false);
        p.absarc(0, 0, ri, b - dI, a + dI, true);
        p.closePath();
        s.holes.push(p);
      }
    }
  }
  if (bore > 0) {
    const p = new THREE.Path();
    p.absarc(0, 0, bore, 0, TAU, true);
    s.holes.push(p);
  }
  return s;
}

export function gearGeo(teeth, r, thick, opts = {}) {
  return extrude(gearShape(teeth, r, opts.depth ?? Math.min(0.22, r * 0.12), opts), thick, { curve: 24 });
}

// Knurled cylinder along +X (crowns, pusher collars).
export function knurlX(r, len, ridges = 36) {
  const g = extrude(gearShape(ridges, r, 0.13, { profile: 'knurl' }), len, { curve: 8 });
  g.rotateY(Math.PI / 2);
  return g;
}

// Cylinder along an axis.
export function cylZ(r, h, seg = 48) {
  return new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2);
}
export function cylX(r, h, seg = 48) {
  return new THREE.CylinderGeometry(r, r, h, seg).rotateZ(-Math.PI / 2);
}

// Lathe revolved around Z. `runs` is a list of [r, z] polylines; each run is
// lathed separately so hard edges between runs keep crisp normals.
export function lathe(runs, segs = 128) {
  const geos = runs.map((run) => new THREE.LatheGeometry(run.map(([r, z]) => new THREE.Vector2(r, z)), segs));
  const g = mergeGeometries(geos);
  g.rotateX(Math.PI / 2);
  return g;
}

// Convex hull around a set of circles [x, y, r] (watch bridges).
export function hullShape(circles, n = 36) {
  const pts = [];
  for (const [x, y, r] of circles) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo.at(-2), lo.at(-1), p) <= 0) lo.pop(); lo.push(p); }
  for (const p of pts.slice().reverse()) { while (up.length >= 2 && cross(up.at(-2), up.at(-1), p) <= 0) up.pop(); up.push(p); }
  const h = lo.slice(0, -1).concat(up.slice(0, -1));
  const s = new THREE.Shape();
  h.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}

// Heart cam: radius grows linearly with |angle|, so a hammer always finds zero.
export function heartShape(r0, r1, n = 72) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const t = -Math.PI + (i / n) * TAU;
    const r = r0 + ((r1 - r0) * Math.abs(t)) / Math.PI;
    const x = Math.sin(t) * r, y = Math.cos(t) * r;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  s.closePath();
  const p = new THREE.Path();
  p.absarc(0, 0, 0.16, 0, TAU, true);
  s.holes.push(p);
  return s;
}

// Baton hand pointing +Y.
export function handShape(L, w, tail, tipL, tipW = 0) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -tail);
  s.lineTo(w / 2, -tail);
  s.lineTo(w / 2, L - tipL);
  s.lineTo(tipW / 2, L);
  s.lineTo(-tipW / 2, L);
  s.lineTo(-w / 2, L - tipL);
  s.closePath();
  return s;
}

class Spiral extends THREE.Curve {
  constructor(r0, r1, turns) { super(); this.r0 = r0; this.r1 = r1; this.turns = turns; }
  getPoint(t, o = new THREE.Vector3()) {
    const a = t * this.turns * TAU, r = this.r0 + (this.r1 - this.r0) * t;
    return o.set(Math.cos(a) * r, Math.sin(a) * r, 0);
  }
}
export function spiralTube(r0, r1, turns, tube) {
  return new THREE.TubeGeometry(new Spiral(r0, r1, turns), Math.round(turns * 64), tube, 5, false);
}
