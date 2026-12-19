import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* The palace, built in code instead of loaded as a model: a Rajasthani pol (gateway) with a great cusped arch, two burj
   towers, ivory wings with jharokhas and arcades, kangura parapets, chhatris with onion domes and gold kalash finials,
   an arcaded corridor and a rear gate that frames Ganpati ji. Everything is generated once, merged per material into a
   handful of draw calls, and costs nothing to download.

   Footprint (world units, metres): front face z = -13.6, back z = -34.4, half-width 14; corridor |x| < 3.1. The group is
   named 'actor-palace' so the festive lights, toran and name board measure it exactly as they measured the old model.
   Parts tagged as crown (chhatris, domes, finials, merlons) are kept in separate meshes named 'palace-crown-*', which
   those measurements skip, so lights hang from the parapet rather than from dome tips. */

type Fade = React.RefObject<number>;
type G = THREE.BufferGeometry;
const FRONT = -13.6, BACK = -34.4, HALF = 14, CORR = 3.1;
const GATE = { half: 5, depth: 2.2, height: 13.2, open: 3.3, spring: 6.4, apex: 9.2 };
const WING_H = 9.6;

/* ---------- small geometry helpers (all return non-indexed geometry in world space) ---------- */
const ni = (g: G) => (g.index ? g.toNonIndexed() : g);
function place(g: G, x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));
  const out = ni(g); out.applyMatrix4(m); return out;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) => place(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, ry);
const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 12) => place(new THREE.CylinderGeometry(r1, r0, h, seg), x, y + h / 2, z);

/* A cusped (multifoil) arch outline: straight jambs to the springing line, then a pointed arch of scalloped lobes. */
function archPoints(halfW: number, spring: number, apex: number, lobes = 7, cusp = .16, base = 0): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [new THREE.Vector2(-halfW, base), new THREE.Vector2(-halfW, spring)];
  const rise = apex - spring, seg = 6;
  const curve = (t: number) => { // pointed arch: two circular arcs meeting at the apex
    const side = t < .5 ? -1 : 1, u = t < .5 ? t * 2 : (1 - t) * 2; const a = u * Math.PI / 2;
    return new THREE.Vector2(side * halfW * Math.cos(a) * (1 - .08 * Math.sin(a * 2)), spring + rise * Math.pow(Math.sin(a), .85));
  };
  for (let l = 0; l < lobes; l++) {
    const t0 = l / lobes, t1 = (l + 1) / lobes;
    for (let k = 1; k <= seg; k++) {
      const t = t0 + (t1 - t0) * k / seg, p = curve(t);
      const bulge = Math.sin(Math.PI * k / seg) * cusp * (1 - Math.abs(t - .5) * .6); // scallop pushes into the opening
      const c = new THREE.Vector2(0, spring + rise * .35); const dir = p.clone().sub(c).normalize();
      pts.push(p.clone().addScaledVector(dir, -bulge));
    }
  }
  pts.push(new THREE.Vector2(halfW, spring), new THREE.Vector2(halfW, base));
  return pts;
}
/* A wall slab (facing +z) with arched openings cut through it. */
function archedWall(w: number, h: number, d: number, openings: { x: number; half: number; spring: number; apex: number; base?: number; cusp?: number; lobes?: number }[]) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  for (const o of openings) { const pts = archPoints(o.half, o.spring, o.apex, o.lobes ?? 7, o.cusp ?? .14, o.base ?? .001).map(p => new THREE.Vector2(p.x + o.x, p.y)); s.holes.push(new THREE.Path(pts.reverse())); }
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -d); return g;
}
/* An arched niche in relief: a frame with the arch cut out, and a recessed back panel. Returns [frame, back]. */
function niche(half: number, spring: number, apex: number, frame = .22, depth = .28): [G, G] {
  const outer = new THREE.Shape(archPoints(half + frame, spring, apex + frame * .9, 7, 0, 0));
  outer.holes.push(new THREE.Path(archPoints(half, spring, apex, 7, .12, .001).reverse()));
  const f = new THREE.ExtrudeGeometry(outer, { depth: .1, bevelEnabled: false, curveSegments: 4 });
  const back = new THREE.ExtrudeGeometry(new THREE.Shape(archPoints(half, spring, apex, 7, .12, 0)), { depth: .04, bevelEnabled: false });
  back.translate(0, 0, .004); void depth; // a shaded panel just proud of the wall reads as the recess
  return [f, back];
}
function onion(r: number, h: number, seg = 20) { // onion dome profile
  const pts: THREE.Vector2[] = [];
  // a true onion: narrow neck, full swell around a third of the height, then a long tapering tip
  for (let i = 0; i <= 24; i++) { const t = i / 24; const y = t * h;
    const rr = t < .42 ? r * (.82 + .36 * Math.sin((t / .42) * Math.PI / 2)) : r * 1.18 * Math.pow(Math.cos(((t - .42) / .58) * Math.PI / 2), 1.25);
    pts.push(new THREE.Vector2(Math.max(.001, rr), y)); }
  return new THREE.LatheGeometry(pts, seg);
}
function kalash(s: number) { // gold finial: stacked bulbs and a spike
  const pts = [[.0, 0], [.16, .02], [.2, .12], [.12, .22], [.18, .34], [.1, .46], [.06, .56], [.12, .62], [.04, .74], [.015, .92], [0, .98]].map(([x, y]) => new THREE.Vector2(x * s, y * s));
  return new THREE.LatheGeometry(pts, 12);
}
function merlon() { // kangura: a small lotus-bud battlement
  const pts = [[.0, 0], [.13, 0], [.13, .18], [.16, .26], [.12, .4], [.05, .5], [0, .56]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 8);
}

/* ---------- textures (drawn once) ---------- */
function marbleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!;
  g.fillStyle = '#F5ECDD'; g.fillRect(0, 0, 512, 512);
  let s = 11; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 7000; i++) { const v = r(); g.fillStyle = `rgba(${150 + v * 60},${130 + v * 50},${100 + v * 40},${r() * .05})`; g.fillRect(r() * 512, r() * 512, 2 + r() * 3, 2 + r() * 3); }
  g.strokeStyle = 'rgba(170,150,120,.10)'; g.lineWidth = 1.2;
  for (let k = 0; k < 9; k++) { g.beginPath(); let x = r() * 512, y = r() * 512; g.moveTo(x, y); for (let j = 0; j < 14; j++) { x += (r() - .4) * 40; y += (r() - .5) * 26; g.lineTo(x, y); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function jaaliTexture() { // pierced lattice for jharokha windows
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
  g.fillStyle = '#F2E6D2'; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'destination-out';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.ellipse(16 + x * 32, 16 + y * 32, 9, 12, 0, 0, Math.PI * 2); g.fill(); }
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { g.beginPath(); g.arc(x * 32, y * 32, 5, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function inlayTexture() { // pietra-dura spandrel: gold vine with cherry and green flowers on ivory
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d')!;
  g.fillStyle = '#F1E5D1'; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#C9A45A'; g.lineWidth = 2.5; g.beginPath(); for (let x = 0; x <= 256; x += 4) { const y = 64 + Math.sin(x / 256 * Math.PI * 4) * 26; x === 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
  for (let i = 0; i < 8; i++) { const x = 16 + i * 32, y = 64 + Math.sin(x / 256 * Math.PI * 4) * 26 + (i % 2 ? 16 : -16);
    g.fillStyle = i % 2 ? '#8E1A33' : '#B8344F'; for (let p = 0; p < 5; p++) { const a = p / 5 * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 5, 2.6, a, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#E9C77B'; g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6B8F5A'; g.beginPath(); g.ellipse(x + (i % 2 ? -10 : 10), y + (i % 2 ? -8 : 8), 6, 2.4, .6, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* ---------- the build ---------- */
type Parts = { marble: G[]; shade: G[]; gold: G[]; inlay: G[]; jaali: G[]; crownMarble: G[]; crownGold: G[]; merlons: THREE.Matrix4[] };

function chhatri(P: Parts, x: number, y: number, z: number, s: number, cols = 4) {
  P.crownMarble.push(box(1.7 * s, .18 * s, 1.7 * s, x, y, z));
  const r = .62 * s; for (let i = 0; i < cols; i++) { const a = Math.PI / 4 + i / cols * Math.PI * 2; P.crownMarble.push(cyl(.075 * s, .065 * s, 1.15 * s, x + Math.cos(a) * r, y + .18 * s, z + Math.sin(a) * r, 8)); }
  P.crownMarble.push(box(1.75 * s, .14 * s, 1.75 * s, x, y + 1.33 * s, z));
  P.crownMarble.push(cyl(1.08 * s, .92 * s, .18 * s, x, y + 1.27 * s, z, 16)); // chhajja ring
  P.crownMarble.push(cyl(.62 * s, .62 * s, .12 * s, x, y + 1.47 * s, z, 16)); // drum
  P.crownMarble.push(place(onion(.62 * s, 1.35 * s, 24), x, y + 1.59 * s, z));
  P.crownGold.push(place(new THREE.TorusGeometry(.63 * s, .028 * s, 6, 28).rotateX(Math.PI / 2), x, y + 1.6 * s, z));
  P.crownGold.push(place(kalash(.55 * s), x, y + 2.9 * s, z));
}
function jharokha(P: Parts, x: number, y: number, z: number, w: number, ry = 0) {
  // a projecting oriel window: brackets, a ledge, three arched openings with jaali, a sloping chhajja and a curved bangaldar roof
  const f = (g: G, dx: number, dy: number, dz: number) => place(g, 0, 0, 0).translate(dx, dy, dz);
  const local: { m: G[]; s: G[]; g: G[]; j: G[] } = { m: [], s: [], g: [], j: [] };
  for (const sx of [-1, 1]) local.m.push(f(new THREE.BoxGeometry(.16, .5, .5), sx * (w / 2 - .2), -.25, .25));
  local.m.push(f(new THREE.BoxGeometry(w + .16, .16, .78), 0, 0, .39));
  local.g.push(f(new THREE.BoxGeometry(w + .2, .035, .035), 0, .17, .78));
  const n = 3, ow = (w - .3) / n;
  const front = archedWall(w, 1.25, .1, Array.from({ length: n }, (_, i) => ({ x: -w / 2 + .15 + ow * (i + .5), half: ow / 2 - .08, spring: .62, apex: 1.0, base: .2 })));
  local.m.push(f(front, 0, .16, .74));
  local.j.push(f(new THREE.PlaneGeometry(w - .2, .95), 0, .16 + .62, .66));
  for (const sx of [-1, 1]) local.m.push(f(new THREE.BoxGeometry(.1, 1.25, .7), sx * (w / 2 - .05), .16 + .62, .35));
  const eave = new THREE.Shape(); eave.moveTo(-w / 2 - .25, 0); eave.lineTo(w / 2 + .25, 0); eave.lineTo(w / 2 + .1, .14); eave.lineTo(-w / 2 - .1, .14); eave.closePath();
  const ch = new THREE.ExtrudeGeometry(eave, { depth: 1.05, bevelEnabled: false }); ch.translate(0, 1.42, -.1); local.s.push(ni(ch));
  const roof = new THREE.CylinderGeometry(.55, .55, w + .1, 18, 1, false, -Math.PI / 2, Math.PI); roof.rotateZ(Math.PI / 2); roof.scale(1, .55, 1); local.m.push(f(roof, 0, 1.56, .45));
  local.g.push(f(kalash(.32), 0, 1.86, .45));
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
  for (const g of local.m) P.marble.push(g.applyMatrix4(m)); for (const g of local.s) P.shade.push(g.applyMatrix4(m)); for (const g of local.g) P.gold.push(g.applyMatrix4(m)); for (const g of local.j) P.jaali.push(g.applyMatrix4(m));
}
function parapet(P: Parts, x0: number, x1: number, y: number, z: number, axis: 'x' | 'z' = 'x') {
  const len = Math.abs(x1 - x0), n = Math.max(1, Math.round(len / .55));
  for (let i = 0; i <= n; i++) { const t = x0 + (x1 - x0) * i / n; P.merlons.push(new THREE.Matrix4().makeTranslation(axis === 'x' ? t : z, y, axis === 'x' ? z : t)); }
}

function buildPalace(mobile: boolean): Parts {
  const P: Parts = { marble: [], shade: [], gold: [], inlay: [], jaali: [], crownMarble: [], crownGold: [], merlons: [] };
  const { half: gh, depth: gd, height: gH, open: go, spring: gs, apex: ga } = GATE;

  // plinth and front steps
  // the plinth is cut away along the processional path, so the baraat walks in at garden level instead of sinking into it;
  // the cut leaves a raised ledge along each corridor wall for the niches and pilasters to stand on
  { const W = HALF * 2 + .6, D = FRONT - BACK + .6, zc = (FRONT + BACK) / 2, wh = CORR - .45;
    for (const sx of [-1, 1]) P.shade.push(box(W / 2 - wh, .45, D, sx * (wh + (W / 2 - wh) / 2), 0, zc));
    P.marble.push(box(wh * 2, .012, D, 0, 0, zc)); // walkway paving
    for (const sx of [-1, 1]) P.gold.push(box(.04, .03, D - .1, sx * (wh - .02), .45, zc)); // gilt edge on each ledge
    for (let i = 0; i < 3; i++) { const sw = (go * 2 + 1.6 - i * .4) / 2 - wh; if (sw > 0) for (const sx of [-1, 1]) P.marble.push(box(sw, .15 * (i + 1), .45, sx * (wh + sw / 2), 0, FRONT + .9 - i * .3)); } }

  // ---- the pol: gate block with the great cusped arch, cut right through ----
  P.marble.push(place(archedWall(gh * 2, gH, gd, [{ x: 0, half: go, spring: gs, apex: ga, cusp: .32, lobes: 9 }]), 0, 0, FRONT));
  // pishtaq frame: a raised gold-edged rectangle around the arch, with inlay spandrels
  for (const sx of [-1, 1]) { P.marble.push(box(.36, ga + 1.1, .2, sx * (go + .62), 0, FRONT + .1)); P.gold.push(box(.05, ga + 1.1, .05, sx * (go + .42), 0, FRONT + .21)); }
  P.marble.push(box(go * 2 + 1.6, .36, .2, 0, ga + 1.1, FRONT + .1)); P.gold.push(box(go * 2 + .9, .05, .05, 0, ga + 1.02, FRONT + .21));
  for (const sx of [-1, 1]) { const sp = new THREE.Shape(); sp.moveTo(0, 0); sp.lineTo(.62, 0); sp.lineTo(.62, ga + 1 - gs); sp.lineTo(0, ga + 1 - gs); sp.closePath();
    P.inlay.push(place(new THREE.ShapeGeometry(sp), sx > 0 ? go - .2 : -go - .42, gs + .05, FRONT + .015)); }
  // arch intrados lined in gold
  { const pts = archPoints(go, gs, ga, 9, .32, 0); const path = new THREE.CatmullRomCurve3(pts.slice(1, -1).map(p => new THREE.Vector3(p.x, p.y, FRONT + .02)));
    P.gold.push(ni(new THREE.TubeGeometry(path, 90, .045, 5, false))); }
  // cornice bands and a jharokha gallery above the arch, crowned by a central bangaldar pavilion
  P.shade.push(box(gh * 2 + .5, .28, gd + .5, 0, gH - .28, FRONT - gd / 2 + .25)); P.gold.push(box(gh * 2 + .52, .04, .04, 0, gH - .3, FRONT + .51));
  P.shade.push(box(gh * 2 + .3, .2, gd + .3, 0, 12.0, FRONT - gd / 2 + .15));
  parapet(P, -gh + .2, gh - .2, gH, FRONT - .15);
  chhatri(P, 0, gH, FRONT - gd / 2, 1.35);

  // ---- burj: octagonal towers either side of the gate ----
  for (const sx of [-1, 1]) {
    const x = sx * (gh + .75), z = FRONT - gd / 2, H = 14.6;
    P.marble.push(cyl(1.18, 1.05, H, x, 0, z, 8));
    for (const y of [3.4, 7.2, 10.8]) { P.shade.push(cyl(1.28, 1.28, .22, x, y, z, 8)); P.gold.push(cyl(1.29, 1.29, .03, x, y + .22, z, 8)); }
    for (const y of [4.4, 8.1]) { const [fr, bk] = niche(.32, .55, .95, .12, .1); P.marble.push(place(fr, x, y, z + 1.1)); P.shade.push(place(bk, x, y, z + 1.1)); }
    P.shade.push(cyl(1.5, 1.2, .3, x, H, z, 8));
    chhatri(P, x, H + .3, z, 1.05, 6);
  }

  // ---- wings: ivory blocks with arcades below, jharokhas above, kangura parapet and corner chhatris ----
  for (const sx of [-1, 1]) {
    const xi = gh + 1.9, xo = HALF, wFront = xo - xi, cx = sx * (xi + xo) / 2;
    P.marble.push(box(wFront, WING_H, BACK - FRONT < 0 ? FRONT - BACK : 1, cx, 0, (FRONT + BACK) / 2)); // solid mass of the wing
    // ground-floor arcade of three niches on the front face
    for (let i = 0; i < 3; i++) { const x = sx * (xi + wFront * (i + .5) / 3); const [fr, bk] = niche(.82, 2.6, 4.0); P.marble.push(place(fr, x, .45, FRONT + .02)); P.shade.push(place(bk, x, .45, FRONT + .02)); P.gold.push(box(1.9, .04, .04, x, 4.86, FRONT + .1)); }
    P.shade.push(box(wFront + .3, .22, .5, cx, 5.1, FRONT + .2)); P.gold.push(box(wFront + .3, .03, .03, cx, 5.32, FRONT + .45));
    for (let i = 0; i < 3; i++) jharokha(P, sx * (xi + wFront * (i + .5) / 3), 6.0, FRONT, 1.55);
    P.shade.push(box(wFront + .4, .3, .7, cx, WING_H - .3, FRONT + .25)); P.gold.push(box(wFront + .42, .04, .04, cx, WING_H - .32, FRONT + .6));
    parapet(P, sx * (xi + .2), sx * (xo - .4), WING_H, FRONT - .1);
    parapet(P, FRONT - .6, BACK + .4, WING_H, sx * (xo - .1), 'z');
    chhatri(P, sx * (xo - .9), WING_H, FRONT - .9, 1.0);
    if (!mobile) chhatri(P, sx * (xo - .9), WING_H, BACK + .9, 1.0);
    // the corridor face of the wing, behind the gate block
    const cz0 = FRONT - gd, cz1 = BACK;
    P.marble.push(box(xi - CORR, WING_H, cz0 - cz1, sx * (CORR + (xi - CORR) / 2), 0, (cz0 + cz1) / 2));
  }

  // ---- corridor: arcaded walls with niches, a gallery cornice, and a rear gate framing Ganpati ji ----
  const cz0 = FRONT - gd, cz1 = BACK + .9, bays = 7, bw = (cz0 - cz1) / bays;
  for (const sx of [-1, 1]) {
    const facing = sx > 0 ? -Math.PI / 2 : Math.PI / 2; // face into the corridor
    for (let i = 0; i < bays; i++) {
      const z = cz0 - bw * (i + .5);
      const [fr, bk] = niche(.78, 3.0, 4.5, .2, .3); P.marble.push(place(fr, sx * CORR, .45, z, facing)); P.shade.push(place(bk, sx * CORR, .45, z, facing));
      P.marble.push(box(.34, 6.4, .42, sx * (CORR - .1), .45, cz0 - bw * i, 0)); // pilaster between bays
      P.gold.push(box(.06, .06, .5, sx * (CORR - .28), 5.4, cz0 - bw * i));
      if (i % 2 === 0) jharokha(P, sx * CORR, 6.5, z, 1.3, facing); // high enough that the camera never brushes it
    }
    P.marble.push(box(.34, 6.4, .42, sx * (CORR - .1), .45, cz1));
    P.shade.push(box(.5, .26, cz0 - cz1, sx * (CORR - .15), 7.6, (cz0 + cz1) / 2)); P.gold.push(box(.03, .03, cz0 - cz1, sx * (CORR - .41), 7.62, (cz0 + cz1) / 2));
    parapet(P, cz0, cz1, WING_H, sx * (CORR + .15), 'z');
  }
  // rear gate: a second cusped arch across the corridor's end
  P.marble.push(place(archedWall(CORR * 2 + 1.2, WING_H + .6, .9, [{ x: 0, half: CORR - .25, spring: 5.6, apex: 8.2 }]), 0, 0, BACK + .9));
  { const pts = archPoints(CORR - .25, 5.6, 8.2, 7, .14, 0); const path = new THREE.CatmullRomCurve3(pts.slice(1, -1).map(p => new THREE.Vector3(p.x, p.y, BACK + .92)));
    P.gold.push(ni(new THREE.TubeGeometry(path, 70, .04, 5, false))); }
  chhatri(P, 0, WING_H + .6, BACK + .45, 1.0);
  return P;
}

export function PalaceKit({ fade, mobile }: { fade: Fade; mobile: boolean }) {
  const built = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const P = buildPalace(mobile);
    const marbleMap = marbleTexture(), jaali = jaaliTexture(), inlay = inlayTexture();
    const mats = {
      marble: new THREE.MeshStandardMaterial({ color: '#F6EEE2', map: marbleMap, roughness: .48, metalness: 0, envMapIntensity: .8 }),
      shade: new THREE.MeshStandardMaterial({ color: '#E6CDB2', map: marbleMap, roughness: .62 }), // warm sandstone for recesses, cornices and the plinth
      gold: new THREE.MeshStandardMaterial({ color: '#C9A45A', metalness: .85, roughness: .3, envMapIntensity: 1.2 }),
      inlay: new THREE.MeshStandardMaterial({ map: inlay, roughness: .4 }),
      jaali: new THREE.MeshStandardMaterial({ map: jaali, alphaTest: .5, transparent: false, side: THREE.DoubleSide, roughness: .6 }),
    };
    // planar world-space UVs so the marble grain is continuous and to scale (about 3 m per tile)
    const uvWorld = (g: G, scale: number) => { const p = g.getAttribute('position'), n = g.getAttribute('normal'); if (!p || !n) return g; const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); const u = ax > .6 ? p.getZ(i) : p.getX(i), v = ay > .6 ? p.getZ(i) : p.getY(i); uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
    const merge = (list: G[], world = true) => { const clean = list.map(g => { const n = ni(g); n.deleteAttribute('uv2' as never); if (!n.getAttribute('normal')) n.computeVertexNormals(); if (world) uvWorld(n, 3); else if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2)); for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; });
      const g = mergeGeometries(clean, false)!; g.computeBoundingSphere(); g.computeBoundingBox(); clean.forEach(c => c.dispose()); return g; };
    const meshes: THREE.Mesh[] = [];
    const add = (name: string, list: G[], mat: THREE.Material, world = true, shadow = true) => { if (!list.length) return; const m = new THREE.Mesh(merge(list, world), mat); m.name = name; m.castShadow = shadow; m.receiveShadow = true; meshes.push(m); };
    add('palace-body', P.marble, mats.marble); add('palace-shade', P.shade, mats.shade); add('palace-gold', P.gold, mats.gold, false); add('palace-inlay', P.inlay, mats.inlay, false, false); add('palace-jaali', P.jaali, mats.jaali, false, false);
    add('palace-crown-marble', P.crownMarble, mats.marble); add('palace-crown-gold', P.crownGold, mats.gold, false);
    const merl = new THREE.InstancedMesh(ni(merlon()), mats.marble, P.merlons.length); P.merlons.forEach((m, i) => merl.setMatrixAt(i, m)); merl.name = 'palace-crown-merlons'; merl.castShadow = true; merl.computeBoundingSphere(); meshes.push(merl);
    return { meshes, mats, textures: [marbleMap, jaali, inlay] };
  }, [mobile]);
  useEffect(() => () => { if (!built) return; built.meshes.forEach(m => m.geometry.dispose()); Object.values(built.mats).forEach(m => m.dispose()); built.textures.forEach(t => t.dispose()); }, [built]);
  useFrame(() => { if (!built) return; const f = fade.current; for (const m of Object.values(built.mats)) { const t = f < .999; if (m.transparent !== t && m !== built.mats.jaali) { m.transparent = t; m.needsUpdate = true; } m.opacity = f; m.depthWrite = f > .95; } });
  if (!built) return null;
  return <group name="actor-palace">{built.meshes.map(m => <primitive key={m.name} object={m} />)}</group>;
}
