// Builds the watch: case, dial, hands, a full chronograph movement and bracelet.
// Every part sits in an explode "layer" that slides along its own offset.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as G from './geo.js';
import * as T from './textures.js';
import { SUB } from './parts.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DS = THREE.DoubleSide;

function makeMaterials(v, tex) {
  const metal = v.metal === 'gold' ? 0xe9c27a : 0xe3e5e8;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const M = {
    polished: std({ color: metal, metalness: 1, roughness: 0.16, side: DS }),
    brushed: std({ color: metal, metalness: 1, roughness: 0.32, side: DS }),
    matte: std({ color: metal, metalness: 1, roughness: 0.5, side: DS }),
    hand: std({ color: metal, metalness: 1, roughness: 0.14 }),
    lume: std({ color: 0xeef2e6, roughness: 0.6, emissive: 0x6dffc0, emissiveIntensity: 0.03 }),
    dial: phys({ map: tex.dial, roughness: v.gloss ? 0.3 : v.sunburst ? 0.42 : 0.7, metalness: v.sunburst ? 0.25 : 0, clearcoat: v.gloss ? 0.35 : 0, clearcoatRoughness: 0.25, specularIntensity: 0.4 }),
    crystal: phys({ color: 0xffffff, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.05, depthWrite: false, specularIntensity: 0.25, envMapIntensity: 0.35 }),
    plate: std({ color: 0xe4e7ea, metalness: 1, roughness: 0.28, map: tex.perlage }),
    bridge: std({ color: 0xeceef0, metalness: 1, roughness: 0.22, map: tex.cotes }),
    wheel: std({ color: 0xe8b27c, metalness: 1, roughness: 0.22 }),
    steel: std({ color: 0xdadde2, metalness: 1, roughness: 0.18 }),
    darkSteel: std({ color: 0x55585e, metalness: 1, roughness: 0.4 }),
    blue: std({ color: 0x2f55d4, metalness: 1, roughness: 0.25 }),
    jewel: phys({ color: 0xb3102e, metalness: 0, roughness: 0.05, clearcoat: 1, emissive: 0x3a0010, emissiveIntensity: 0.5 }),
    rotor: std({ color: 0xffffff, metalness: 1, roughness: 0.28, map: tex.rotor }),
    spacer: std({ color: 0x2b2d31, metalness: 0.2, roughness: 0.6, side: DS }),
  };
  M.bezelTop = v.bezel === 'ceramic'
    ? phys({ map: tex.bezel, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 })
    : std({ map: tex.bezel, color: 0xffffff, metalness: 1, roughness: 0.2 });
  M.sub = {};
  for (const k of Object.keys(SUB)) {
    M.sub[k] = phys({ map: tex.sub[k], roughness: v.gloss ? 0.35 : 0.65, metalness: v.sunburst ? 0.2 : 0, clearcoat: 0, specularIntensity: 0.4 });
  }
  return M;
}

export function buildWatch(v) {
  const tex = {
    dial: T.dialTexture(v),
    bezel: T.bezelTexture(v),
    sub: { min: T.subdialTexture(v, 'min'), hour: T.subdialTexture(v, 'hour'), sec: T.subdialTexture(v, 'sec') },
    perlage: T.perlage(),
    cotes: T.cotes(),
    rotor: T.rotorTexture('#b8955a'),
  };
  const M = makeMaterials(v, tex);
  const root = new THREE.Group();
  const layers = [];
  const pick = [];
  const A = { sub: {} };

  const layer = (name, off) => {
    const g = new THREE.Group();
    g.name = name;
    root.add(g);
    layers.push({ g, off });
    return g;
  };
  const mesh = (parent, geo, mat, part, pos, rotZ) => {
    const m = new THREE.Mesh(geo, mat);
    m.userData.part = part;
    m.userData.base = mat;
    if (pos) m.position.set(pos[0], pos[1], pos[2] || 0);
    if (rotZ) m.rotation.z = rotZ;
    parent.add(m);
    pick.push(m);
    return m;
  };
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const rbox = (w, h, d, r = 0.1) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

  // ---------- Case ----------
  const caseL = layer('case', V(0, 0, 0));
  mesh(caseL, G.lathe([
    [[14.7, -4.4], [18.0, -4.4]],
    [[18.0, -4.4], [19.0, -4.15], [19.65, -3.5], [19.95, -2.5], [20, -1.6]],
    [[20, -1.6], [20, 1.7]],
    [[20, 1.7], [19.9, 2.6], [19.55, 3.25], [18.7, 3.8]],
    [[18.7, 3.8], [15.4, 3.8]],
    [[15.4, 3.8], [14.7, 3.25]],
    [[14.7, 3.25], [14.7, -4.4]],
  ]), M.polished, 'case');

  const lugGeo = (sy) => {
    const s = new THREE.Shape();
    const P = [[13.5, -3.9], [21.2, -3.3], [23.2, -2.7], [23.7, -1.9], [23.6, -0.7], [22.8, 0.4], [19.5, 1.9], [16, 2.7], [13.5, 2.9]];
    P.forEach(([y, z], i) => (i ? s.lineTo(sy * y, z) : s.moveTo(sy * y, z)));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelSegments: 3, curveSegments: 8 });
    g.translate(0, 0, -1.2);
    g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
    return g;
  };
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) mesh(caseL, lugGeo(sy), M.brushed, 'case', [sx * 11.55, 0, 0]);

  // Crown guards.
  for (const sy of [-1, 1]) {
    const s = new THREE.Shape();
    const P = [[19.4, 3.1], [21.7, 3.2], [22.3, 3.8], [22.0, 4.8], [19.4, 6.0]];
    P.forEach(([x, y], i) => (i ? s.lineTo(x, sy * y) : s.moveTo(x, sy * y)));
    s.closePath();
    mesh(caseL, G.extrude(s, 3.8, { bevel: 0.3, curve: 8 }), M.polished, 'case', [0, 0, -0.4]);
  }
  mesh(caseL, G.cylX(1.45, 2.0), M.polished, 'case', [20.6, 0, 0]);
  mesh(caseL, G.lathe([[[14.2, 2.25], [15.3, 3.78]]]), M.matte, 'flange');

  // ---------- Crown (screw-down) ----------
  const crownL = layer('crown', V(11, 0, 0));
  const crown = group(crownL);
  A.crown = crown;
  mesh(crown, G.knurlX(2.9, 3.0, 40), M.polished, 'crown', [23.0, 0, 0]);
  mesh(crown, G.cylX(2.7, 0.25), M.polished, 'crown', [24.6, 0, 0]);
  mesh(crown, G.cylX(1.1, 0.1), M.brushed, 'crown', [24.75, 0, 0]);
  mesh(crown, G.cylX(1.55, 1.2), M.polished, 'crown', [21.2, 0, 0]);
  mesh(crown, G.cylX(0.45, 4.0, 16), M.steel, 'crown', [19.0, 0, 0]);

  // ---------- Pushers at 2 and 4 o'clock ----------
  for (const [key, ang] of [['pusherTop', TAU / 12], ['pusherBottom', -TAU / 12]]) {
    const pl = layer(key, V(Math.cos(ang) * 12, Math.sin(ang) * 12, 0));
    const g = group(pl);
    g.rotation.z = ang;
    mesh(g, G.knurlX(2.05, 2.3, 30), M.polished, key, [20.9, 0, 0]);
    const press = group(g);
    A[key] = press;
    mesh(press, G.cylX(1.0, 1.6, 32), M.steel, key, [22.7, 0, 0]);
    mesh(press, G.cylX(1.5, 1.0, 48), M.polished, key, [23.9, 0, 0]);
    mesh(press, G.cylX(1.3, 0.25, 48), M.brushed, key, [24.45, 0, 0]);
  }

  // ---------- Bezel ----------
  const bezL = layer('bezel', V(0, 0, 41));
  mesh(bezL, G.lathe([
    [[15.3, 3.85], [15.3, 5.2]],
    [[15.3, 5.2], [15.62, 5.46]],
    [[19.42, 5.46], [19.8, 5.2], [19.9, 4.7]],
    [[19.9, 4.7], [19.9, 4.05], [19.6, 3.85]],
    [[19.6, 3.85], [15.3, 3.85]],
  ]), M.polished, 'bezel');
  mesh(bezL, new THREE.RingGeometry(15.6, 19.45, 192, 1), M.bezelTop, 'bezel', [0, 0, 5.465]);

  // ---------- Crystal ----------
  const cryL = layer('crystal', V(0, 0, 50));
  mesh(cryL, G.cylZ(15.45, 1.5, 128), M.crystal, 'crystal', [0, 0, 4.6]);

  // ---------- Hands ----------
  const handGeo = (L, w, tail, tipL, tipW = 0, th = 0.16) => G.extrude(G.handShape(L, w, tail, tipL, tipW), th, { bevel: 0.02, curve: 4 });

  const chL = layer('chronoHand', V(0, 0, 33));
  A.chronoHand = group(chL, 0, 0, 3.2);
  mesh(A.chronoHand, handGeo(13.9, 0.22, 3.8, 0.6, 0.05, 0.12), M.hand, 'chronoHand');
  mesh(A.chronoHand, G.cylZ(0.55, 0.14, 32), M.hand, 'chronoHand', [0, -3.2, 0]);
  mesh(A.chronoHand, G.cylZ(0.3, 0.16, 24), M.lume, 'chronoHand', [0, -3.2, 0.03]);
  mesh(chL, G.cylZ(0.7, 0.35, 32), M.hand, 'chronoHand', [0, 0, 3.4]);

  const minL = layer('minuteHand', V(0, 0, 29));
  A.minuteHand = group(minL, 0, 0, 2.95);
  mesh(A.minuteHand, handGeo(13.0, 1.05, 2.0, 0.8), M.hand, 'minuteHand');
  mesh(A.minuteHand, G.cylZ(0.75, 0.16, 32), M.hand, 'minuteHand');
  mesh(A.minuteHand, rbox(0.52, 9.6, 0.08, 0.03), M.lume, 'minuteHand', [0, 7.1, 0.11]);

  const hourL = layer('hourHand', V(0, 0, 26));
  A.hourHand = group(hourL, 0, 0, 2.7);
  mesh(A.hourHand, handGeo(8.6, 1.3, 1.6, 0.9), M.hand, 'hourHand');
  mesh(A.hourHand, G.cylZ(1.0, 0.16, 32), M.hand, 'hourHand');
  mesh(A.hourHand, rbox(0.62, 5.4, 0.08, 0.03), M.lume, 'hourHand', [0, 4.6, 0.11]);

  const subHL = layer('subHands', V(0, 0, 21));
  const subHandPart = { min: 'minCounterHand', hour: 'hourCounterHand', sec: 'secondsHand' };
  for (const [k, [x, y]] of Object.entries(SUB)) {
    const g = group(subHL, x, y, 2.42);
    A.sub[k] = g;
    mesh(g, handGeo(3.55, 0.26, 0.8, 0.35, 0.04, 0.1), M.hand, subHandPart[k]);
    mesh(g, G.cylZ(0.38, 0.22, 24), M.hand, subHandPart[k], [0, 0, 0.05]);
  }

  // ---------- Dial ----------
  const dialL = layer('dial', V(0, 0, 15));
  mesh(dialL, new THREE.CircleGeometry(14.6, 192), M.dial, 'dial', [0, 0, 2.2]);
  const subPart = { min: 'subMin', hour: 'subHour', sec: 'subSec' };
  for (const [k, [x, y]] of Object.entries(SUB)) {
    mesh(dialL, new THREE.CircleGeometry(3.9, 128), M.sub[k], subPart[k], [x, y, 2.212]);
    mesh(dialL, new THREE.TorusGeometry(3.92, 0.05, 6, 96), M.polished, subPart[k], [x, y, 2.215]);
  }
  for (const h of [1, 2, 4, 5, 7, 8, 10, 11, 12]) {
    const gi = group(dialL, 0, 0, 2.2);
    gi.rotation.z = (-h / 12) * TAU;
    const w = h === 12 ? 1.55 : 0.95;
    mesh(gi, rbox(w, 2.3, 0.4, 0.12), M.polished, 'indices', [0, 11.75, 0.2]);
    mesh(gi, rbox(w * 0.46, 1.8, 0.1, 0.04), M.lume, 'indices', [0, 11.75, 0.42]);
  }

  // ---------- Motion works (under the dial) ----------
  const mwL = layer('motionWorks', V(0, 0, 8));
  A.cannon = group(mwL, 0, 0, 1.75);
  mesh(A.cannon, G.gearGeo(12, 0.9, 0.6), M.steel, 'motionWorks');
  mesh(A.cannon, G.cylZ(0.45, 0.9, 24), M.steel, 'motionWorks', [0, 0, 0.2]);
  A.hourWheel = group(mwL, 0, 0, 1.95);
  mesh(A.hourWheel, G.gearGeo(48, 2.6, 0.2, { bore: 0.95, spokes: 4, rim: 0.4, hub: 1.2 }), M.wheel, 'motionWorks');
  A.minuteWheel = group(mwL, 2.6, -2.25, 1.7);
  mesh(A.minuteWheel, G.gearGeo(36, 1.6, 0.2, { spokes: 3, rim: 0.3, hub: 0.45 }), M.wheel, 'motionWorks');
  mesh(A.minuteWheel, G.gearGeo(10, 0.55, 0.5), M.steel, 'motionWorks', [0, 0, -0.3]);

  // ---------- Mainplate ----------
  const mpL = layer('mainplate', V(0, 0, -11));
  mesh(mpL, G.extrude(G.circleShape(13.3), 1.3, { curve: 96 }), M.plate, 'mainplate', [0, 0, 0.65]);
  mesh(mpL, G.lathe([
    [[13.3, -4.2], [14.65, -4.2]], [[14.65, -4.2], [14.65, 1.4]],
    [[14.65, 1.4], [13.3, 1.4]], [[13.3, 1.4], [13.3, -4.2]],
  ]), M.spacer, 'movementRing');

  // ---------- Going train ----------
  const trL = layer('train', V(0, 0, -19));
  const arbor = (g, part, len = 2.4) => mesh(g, G.cylZ(0.17, len, 12), M.steel, part);
  const wheel = (parent, part, x, y, z, w, p) => {
    const g = group(parent, x, y, z);
    if (w) mesh(g, G.gearGeo(w[0], w[1], w[2], w[3] || {}), M.wheel, part);
    if (p) mesh(g, G.gearGeo(p[0], p[1], p[2]), M.steel, part, [0, 0, p[3] ?? 0.45]);
    arbor(g, part);
    return g;
  };
  A.barrel = wheel(trL, 'barrel', 3.0, 4.25, -1.0, [84, 4.2, 1.5, { depth: 0.2 }]);
  mesh(A.barrel, G.cylZ(3.7, 0.1, 96), M.wheel, 'barrel', [0, 0, -0.8]);
  mesh(A.barrel, G.cylZ(1.0, 0.2, 32), M.steel, 'barrel', [0, 0, -0.9]);
  A.center = wheel(trL, 'centerWheel', 0, 0, -0.6, [80, 3.4, 0.2, { spokes: 4, rim: 0.45, hub: 0.7 }], [12, 1.0, 0.8]);
  A.third = wheel(trL, 'thirdWheel', -3.4, -2.6, -1.15, [75, 3.2, 0.2, { spokes: 4, rim: 0.4, hub: 0.6 }], [10, 0.9, 0.7]);
  A.fourth = wheel(trL, 'fourthWheel', -6.3, 0, -0.7, [70, 2.6, 0.2, { spokes: 4, rim: 0.35, hub: 0.5 }], [10, 0.7, 0.7]);

  // ---------- Escapement ----------
  const esL = layer('escapement', V(0, 0, -29));
  const E = [-7.2, -3.1], B = [-4.5, -8.6];
  A.escape = group(esL, E[0], E[1], -1.2);
  mesh(A.escape, G.gearGeo(20, 1.7, 0.16, { profile: 'escape', depth: 0.45, spokes: 4, rim: 0.25, hub: 0.35, spokeW: 0.2 }), M.steel, 'escapeWheel');
  mesh(A.escape, G.gearGeo(8, 0.5, 0.6), M.steel, 'escapeWheel', [0, 0, 0.4]);
  arbor(A.escape, 'escapeWheel', 2.0);

  const P = [E[0] + (B[0] - E[0]) * 0.44, E[1] + (B[1] - E[1]) * 0.44];
  A.palletBase = Math.atan2(B[1] - P[1], B[0] - P[0]) - Math.PI / 2;
  A.pallet = group(esL, P[0], P[1], -1.25);
  A.pallet.rotation.z = A.palletBase;
  mesh(A.pallet, rbox(0.34, 2.8, 0.16, 0.06), M.steel, 'palletFork', [0, 1.4, 0]);
  mesh(A.pallet, rbox(2.8, 0.42, 0.16, 0.08), M.steel, 'palletFork', [0, -0.75, 0]);
  mesh(A.pallet, rbox(0.5, 0.9, 0.16, 0.08), M.steel, 'palletFork', [0, -0.3, 0]);
  for (const sx of [-1, 1]) {
    mesh(A.pallet, rbox(0.24, 0.62, 0.2, 0.03), M.jewel, 'palletFork', [sx * 1.22, -1.12, 0]);
    mesh(A.pallet, rbox(0.14, 0.5, 0.16, 0.04), M.steel, 'palletFork', [sx * 0.27, 2.95, 0]);
  }
  mesh(A.pallet, G.cylZ(0.16, 1.4, 12), M.steel, 'palletFork');

  A.balance = group(esL, B[0], B[1], -2.1);
  mesh(A.balance, G.extrude(G.ringShape(3.6, 3.15), 0.45, { curve: 96 }), M.wheel, 'balance');
  mesh(A.balance, rbox(6.5, 0.42, 0.28, 0.08), M.wheel, 'balance');
  mesh(A.balance, G.cylZ(0.5, 0.4, 24), M.wheel, 'balance');
  for (let i = 0; i < 4; i++) {
    const a = TAU / 8 + (i * TAU) / 4;
    mesh(A.balance, G.cylZ(0.3, 0.42, 16), M.wheel, 'balance', [Math.cos(a) * 2.92, Math.sin(a) * 2.92, 0]);
  }
  mesh(A.balance, G.cylZ(0.17, 2.0, 12), M.steel, 'balance');
  mesh(A.balance, G.cylZ(0.55, 0.15, 24), M.steel, 'balance', [0, 0, 0.85]);
  mesh(A.balance, rbox(0.16, 0.16, 0.4, 0.03), M.jewel, 'balance', [0, 0.45, 0.95]);
  A.hairspring = group(esL, B[0], B[1], -2.45);
  mesh(A.hairspring, G.spiralTube(0.35, 2.35, 13, 0.028), M.blue, 'hairspring');
  mesh(esL, rbox(0.3, 0.6, 0.3, 0.05), M.steel, 'hairspring', [B[0] + 2.45, B[1], -2.45]);

  // ---------- Chronograph mechanism ----------
  const chrL = layer('chrono', V(0, 0, -24));
  A.column = group(chrL, 6.0, -4.5, -1.3);
  mesh(A.column, G.gearGeo(21, 1.6, 0.25, { profile: 'ratchet', depth: 0.3 }), M.steel, 'columnWheel');
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    mesh(A.column, rbox(0.48, 0.48, 0.8, 0.08), M.steel, 'columnWheel', [Math.cos(a) * 1.0, Math.sin(a) * 1.0, -0.5]);
  }
  mesh(A.column, G.cylZ(0.72, 0.15, 32), M.polished, 'columnWheel', [0, 0, -0.95]);
  A.chronoWheel = wheel(chrL, 'chronoWheel', 0, 0, -1.9, [90, 2.9, 0.2, { spokes: 5, rim: 0.4, hub: 0.6 }]);
  mesh(A.chronoWheel, G.cylZ(1.1, 0.5, 48), M.steel, 'chronoWheel', [0, 0, -0.35]);
  const counter = (x, y) => {
    const g = wheel(chrL, 'counterWheels', x, y, -1.5, [60, 1.6, 0.2, { spokes: 3, rim: 0.3, hub: 0.45 }]);
    mesh(g, G.extrude(G.heartShape(0.35, 0.9), 0.2, { curve: 8 }), M.polished, 'counterWheels', [0, 0, -0.25]);
    return g;
  };
  A.minCounter = counter(...SUB.min);
  A.hourCounter = counter(...SUB.hour);
  const lever = (part, px, py, tx, ty, w = 0.5) => {
    const g = group(chrL, px, py, -1.75);
    const len = Math.hypot(tx - px, ty - py);
    g.rotation.z = Math.atan2(ty - py, tx - px);
    g.userData.base = g.rotation.z;
    mesh(g, rbox(len, w, 0.18, 0.08), M.steel, part, [len / 2, 0, 0]);
    mesh(g, G.cylZ(w * 0.7, 0.3, 24), M.polished, part);
    return g;
  };
  A.clutch = lever('clutchLever', 4.9, -2.3, 1.4, -0.7);
  A.hammerMin = lever('resetHammers', 9.3, -2.7, 7.0, -0.4, 0.6);
  A.hammerHour = lever('resetHammers', 3.4, -9.5, 0.9, -7.2, 0.6);
  A.opLever = lever('operatingLever', 10.6, 3.0, 7.0, -3.2, 0.45);

  // ---------- Bridges ----------
  const brL = layer('bridges', V(0, 0, -37));
  const bridge = (circles, part = 'bridges') => mesh(brL, G.extrude(G.hullShape(circles), 0.6, { bevel: 0.08 }), M.bridge, part, [0, 0, -3.0]);
  bridge([[3.0, 4.25, 4.3], [0, 0, 1.6], [7.4, 7.6, 1.1]]);
  bridge([[-3.4, -2.6, 1.3], [-6.3, 0, 1.3], [-7.2, -3.1, 1.2], [-9.8, 1.8, 1.0]]);
  bridge([[-8.7, -6.6, 1.0], [B[0], B[1], 1.0]], 'balanceBridge');
  bridge([[B[0], B[1], 1.0], [-0.8, -11.0, 1.0]], 'balanceBridge');
  bridge([[6.3, 0, 1.2], [3.2, -3.3, 0.9], [0, -6.3, 1.2]]);
  for (const [x, y] of [[0, 0], [-3.4, -2.6], [-6.3, 0], E, B, [6.3, 0], [0, -6.3], [-9.8, 1.8]]) {
    mesh(brL, G.cylZ(0.62, 0.08, 24), M.wheel, 'jewels', [x, y, -3.4]);
    mesh(brL, G.cylZ(0.4, 0.12, 24), M.jewel, 'jewels', [x, y, -3.45]);
  }
  for (const [x, y, a] of [[7.4, 7.6, 0.3], [0.6, -1.3, 1.2], [-9.8, 1.8, 2.1], [-8.7, -6.6, 0.8], [-0.8, -11.0, 2.6], [3.2, -3.3, 1.7], [-5.2, 4.6, 0.4]]) {
    mesh(brL, G.cylZ(0.5, 0.25, 24), M.polished, 'screws', [x, y, -3.45]);
    mesh(brL, new THREE.BoxGeometry(0.9, 0.12, 0.06), M.darkSteel, 'screws', [x, y, -3.58], a);
  }
  A.ratchet = group(brL, 3.0, 4.25, -3.5);
  mesh(A.ratchet, G.gearGeo(40, 3.3, 0.25, { profile: 'ratchet', depth: 0.28 }), M.steel, 'winding');
  mesh(A.ratchet, G.cylZ(0.7, 0.1, 24), M.polished, 'winding', [0, 0, -0.15]);
  A.crownWheel = group(brL, 7.3, 4.0, -3.5);
  mesh(A.crownWheel, G.gearGeo(20, 1.0, 0.25), M.steel, 'winding');
  mesh(A.crownWheel, G.cylZ(0.35, 0.1, 16), M.polished, 'winding', [0, 0, -0.15]);

  // ---------- Rotor ----------
  const roL = layer('rotor', V(0, 0, -47));
  A.rotor = group(roL, 0, 0, -3.9);
  mesh(A.rotor, G.extrude(G.sectorShape(12.9, 1.4, 0, Math.PI), 0.35, { curve: 96 }), M.rotor, 'rotor');
  mesh(A.rotor, G.extrude(G.sectorShape(13.0, 10.6, 0.03, Math.PI - 0.03), 0.62, { curve: 96, bevel: 0.05 }), M.rotor, 'rotor', [0, 0, -0.36]);
  mesh(A.rotor, G.cylZ(1.9, 0.8, 48), M.steel, 'rotor');
  mesh(A.rotor, G.cylZ(1.2, 0.9, 48), M.wheel, 'rotor');
  mesh(A.rotor, G.cylZ(0.6, 1.0, 24), M.polished, 'rotor');

  // ---------- Caseback ----------
  const cbL = layer('caseback', V(0, 0, -58));
  mesh(cbL, G.lathe([
    [[0, -6.5], [12.5, -6.35], [16.2, -6.05]],
    [[16.2, -6.05], [17.2, -5.4]],
    [[17.2, -5.4], [17.2, -4.4]],
    [[17.2, -4.4], [14.65, -4.4]],
    [[14.65, -4.4], [14.65, -4.6]],
    [[14.65, -4.6], [0, -4.6]],
  ]), M.polished, 'caseback');
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const m = mesh(cbL, new THREE.BoxGeometry(0.5, 0.9, 0.8), M.darkSteel, 'caseback', [Math.cos(a) * 17.05, Math.sin(a) * 17.05, -4.95]);
    m.rotation.z = a;
  }
  mesh(cbL, new THREE.TorusGeometry(9, 0.08, 8, 128), M.brushed, 'caseback', [0, 0, -6.42]);

  // ---------- Bracelet ----------
  for (const s of [1, -1]) {
    const bl = layer(s > 0 ? 'braceletTop' : 'braceletBottom', V(0, s * 18, 0));
    layers.at(-1).hideAt = 0.55;
    let y = 22.6, z = -1.0, phi = -0.3;
    const Lk = 3.6, n = 10;
    mesh(bl, G.cylX(0.45, 20.2, 12), M.brushed, 'bracelet', [0, s * 22.4, -1.0]);
    for (let i = 0; i < n; i++) {
      const dy = Math.cos(phi), dz = Math.sin(phi);
      const cy = y + (dy * Lk) / 2, cz = z + (dz * Lk) / 2;
      const g = group(bl, 0, s * cy, cz);
      g.rotation.x = s > 0 ? phi : Math.PI - phi;
      const w = 20.2 - i * 0.32;
      if (i === 0) {
        mesh(g, rbox(w, Lk - 0.15, 2.9, 0.5), M.brushed, 'bracelet');
      } else {
        const cw = w * 0.34, ow = (w - cw - 0.3) / 2;
        mesh(g, rbox(cw, Lk - 0.2, 2.5, 0.45), M.polished, 'bracelet');
        for (const sx of [-1, 1]) mesh(g, rbox(ow, Lk - 0.2, 2.7, 0.5), M.brushed, 'bracelet', [sx * (cw / 2 + 0.15 + ow / 2), 0, 0]);
      }
      y += dy * Lk; z += dz * Lk; phi -= 0.2;
    }
    if (s < 0) {
      const dy = Math.cos(phi), dz = Math.sin(phi);
      const g = group(bl, 0, s * (y + dy * 3.6), z + dz * 3.6);
      g.rotation.x = Math.PI - phi;
      mesh(g, rbox(16.8, 7.2, 3.2, 0.7), M.brushed, 'clasp');
      mesh(g, rbox(6.5, 6.2, 0.3, 0.12), M.polished, 'clasp', [0, 0, 1.6]);
    }
  }

  const materials = new Set();
  pick.forEach((m) => materials.add(m.material));
  // Movement parts get extra reflected light so the works read clearly inside the case.
  const face = new Set([M.dial, M.hand, M.lume, ...Object.values(M.sub)]);
  const works = new Set([M.plate, M.bridge, M.wheel, M.steel, M.darkSteel, M.blue, M.rotor, M.jewel]);
  // Parts that fade out in see-through mode, so you can look into the movement.
  const ghostMats = new Set([M.polished, M.brushed, M.matte, M.bezelTop, M.dial, M.crystal, M.spacer, M.plate, ...Object.values(M.sub)]);
  const ghostParts = new Set(['case', 'bezel', 'crystal', 'flange', 'dial', 'subMin', 'subHour', 'subSec', 'indices', 'mainplate', 'movementRing', 'caseback', 'bracelet', 'clasp']);
  const keep = new Map([...ghostMats].map((m) => [m, { t: m.transparent, o: m.opacity, d: m.depthWrite }]));
  let ghost = false;

  return {
    root, layers, pick, A, M,
    setLume(on) {
      for (const m of materials) if (m !== M.crystal) m.envMapIntensity = on ? 0.06 : works.has(m) ? 2.4 : face.has(m) ? 0.7 : 1.5;
      M.lume.emissiveIntensity = on ? 4 : 0.03;
      M.lume.color.set(on ? 0x335544 : 0xeef2e6);
      M.jewel.emissiveIntensity = on ? 0.05 : 0.5;
    },
    setGhost(on) {
      ghost = on;
      for (const m of ghostMats) {
        const k = keep.get(m);
        m.transparent = on || k.t;
        m.opacity = on ? (m === M.plate ? 0.22 : 0.1) : k.o;
        m.depthWrite = on ? false : k.d;
        m.needsUpdate = true;
      }
    },
    isGhost(part) { return ghost && ghostParts.has(part); },
    dispose() {
      root.traverse((o) => o.geometry && o.geometry.dispose());
      for (const m of materials) m.dispose();
      for (const t of [tex.dial, tex.bezel, tex.perlage, tex.cotes, tex.rotor, ...Object.values(tex.sub)]) t.dispose();
    },
  };
}

// Drives every moving part from one state object.
export function poseWatch(w, s) {
  const A = w.A;
  A.hourHand.rotation.z = -s.hourA;
  A.minuteHand.rotation.z = -s.minA;
  A.sub.sec.rotation.z = -s.secA;
  A.chronoHand.rotation.z = -s.chrono.sec;
  A.sub.min.rotation.z = -s.chrono.min;
  A.sub.hour.rotation.z = -s.chrono.hour;

  // Going train: adjacent wheels turn in opposite directions.
  A.cannon.rotation.z = -s.minA;
  A.hourWheel.rotation.z = -s.hourA;
  A.minuteWheel.rotation.z = s.minA * 4.5;
  A.center.rotation.z = -s.minA;
  A.barrel.rotation.z = s.minA / 6;
  A.third.rotation.z = s.secA / 8;
  A.fourth.rotation.z = -s.secA;
  A.escape.rotation.z = s.secA * 12;

  // Balance and pallet fork: the fork snaps to one side every beat.
  A.balance.rotation.z = s.balA;
  A.hairspring.rotation.z = s.balA * 0.22;
  const breathe = 1 + 0.035 * (s.balA / 4.7);
  A.hairspring.scale.set(breathe, breathe, 1);
  A.pallet.rotation.z = A.palletBase + (s.balA >= 0 ? 0.13 : -0.13);

  // Chronograph works.
  A.chronoWheel.rotation.z = -s.chrono.sec;
  A.minCounter.rotation.z = -s.chrono.min;
  A.hourCounter.rotation.z = -s.chrono.hour;
  A.column.rotation.z = s.colA;
  A.clutch.rotation.z = A.clutch.userData.base + (s.running ? 0 : 0.09);
  A.hammerMin.rotation.z = A.hammerMin.userData.base - s.hammer * 0.16;
  A.hammerHour.rotation.z = A.hammerHour.userData.base + s.hammer * 0.16;
  A.opLever.rotation.z = A.opLever.userData.base + s.opPulse * 0.05;

  // Winding.
  A.rotor.rotation.z = s.rotorA;
  A.ratchet.rotation.z = s.ratchetA;
  A.crownWheel.rotation.z = -s.ratchetA * 3.3 + s.crownSpin * 2;

  // Crown and pushers.
  A.crown.position.x = s.crownOut * 1.6;
  A.crown.rotation.x = s.crownSpin;
  A.pusherTop.position.x = -0.55 * s.pressTop;
  A.pusherBottom.position.x = -0.55 * s.pressBot;
}
