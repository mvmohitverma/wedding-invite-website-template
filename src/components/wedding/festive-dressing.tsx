import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/* Wedding-night dressing built in code: Diwali string lights, floral torans, lit Ashoka trees, a golden-hour sky.
   All placement is deterministic (seeded) and fades with the world when the camera reaches Ganpati ji. */

type Fade = React.RefObject<number>;
type V3 = [number, number, number];
function prng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* ---------- One GPU point cloud for every bulb: warm core + soft halo, gentle twinkle ---------- */
function useBulbMaterial(color = '#FFD9A3') {
  return useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uScale: { value: 400 }, uFade: { value: 1 }, uColor: { value: new THREE.Color(color) } },
    vertexShader: `attribute float aPhase; attribute float aSize; uniform float uTime; uniform float uScale; varying float vI;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uScale / -mv.z, 1.5, 48.0); vI = 0.78 + 0.22 * sin(uTime * 1.7 + aPhase); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uFade; varying float vI;
      void main(){ float d = length(gl_PointCoord - 0.5); float halo = smoothstep(0.5, 0.0, d); float core = smoothstep(0.16, 0.0, d);
        vec3 c = uColor * (halo * halo * 0.9 + core * 1.6) * vI; gl_FragColor = vec4(c * uFade, halo * uFade); }`,
  }), [color]);
}
function Bulbs({ points, size = .16, color, fade }: { points: number[]; size?: number; color?: string; fade?: Fade }) {
  const mat = useBulbMaterial(color);
  const { size: view, gl } = useThree();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry(); const n = points.length / 3; const r = prng(n * 7 + 3);
    const phase = new Float32Array(n), sz = new Float32Array(n);
    for (let i = 0; i < n; i++) { phase[i] = r() * 6.28; sz[i] = size * (.85 + r() * .3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1)); g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    return g;
  }, [points, size]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame(({ clock }) => { mat.uniforms.uTime.value = clock.elapsedTime; mat.uniforms.uScale.value = view.height * gl.getPixelRatio() * .5; mat.uniforms.uFade.value = fade ? fade.current : 1; });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}
/* catenary helper: bulbs every `step` metres along a sagging strand from a to b */
function strand(out: number[], a: V3, b: V3, sag: number, step: number) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const n = Math.max(2, Math.round(len / step));
  for (let i = 0; i <= n; i++) { const t = i / n; out.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * sag, a[2] + (b[2] - a[2]) * t); }
}

/* ---------- Palace: read the real facade so lights hang just in front of it ---------- */
type Facade = { bins: { x: number; roof: number; front: number; archTop: number | null }[] };
function readFacade(palace: THREE.Object3D): Facade {
  palace.updateMatrixWorld(true); const v = new THREE.Vector3(); const pts: number[] = [];
  palace.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || m.name === 'palace-corridor-wall' || m.name.startsWith('palace-crown')) return; const p = (m.geometry.userData.originalPosition ?? m.geometry.getAttribute('position')) as THREE.BufferAttribute; /* measure the palace as modelled, not the flattened corridor wall */ for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(m.matrixWorld); pts.push(v.x, v.y, v.z); } });
  const bins: Facade['bins'] = [];
  for (let x = -13.6; x <= 13.61; x += .45) {
    let roof = 0, front = -99;
    for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i] - x) < .23) { roof = Math.max(roof, pts[i + 1]); }
    if (roof < 1.5) continue;
    for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i] - x) < .23 && pts[i + 1] > 1 && pts[i + 1] < roof) front = Math.max(front, pts[i + 2]);
    let archTop: number | null = null;
    if (Math.abs(x) < 3.6) { let lo = 99; for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i] - x) < .23 && pts[i + 1] > 2 && pts[i + 2] > front - .8) lo = Math.min(lo, pts[i + 1]); archTop = lo < 99 ? lo : null; }
    bins.push({ x, roof, front, archTop });
  }
  return { bins };
}
const FLOWER = { rose: '#9B1B30', jasmine: '#FBF6EA', marigold: '#E9A23B', gold: '#C9A45A' };
function PalaceDressing({ fade }: { fade: Fade }) {
  const { scene } = useThree(); const [facade, setFacade] = useState<Facade | null>(null); const tries = useRef(0);
  useFrame(() => { if (facade || tries.current++ % 20) return; const p = scene.getObjectByName('actor-palace'); if (p) { let ok = false; p.traverse(o => { if ((o as THREE.Mesh).isMesh) ok = true; }); if (ok) setFacade(readFacade(p)); } });
  const lights = useMemo(() => {
    if (!facade) return null; const r = prng(5); const out: number[] = []; const outline: number[] = [];
    const { bins } = facade;
    for (let k = 0; k < bins.length; k++) {
      const b = bins[k]; const z = b.front + .14;
      // waterfall strands; above the gate they stop short of the arch
      // the gate block carries the name board, so it stays clear of light curtains; the wings and towers get them
      if (Math.abs(b.x) < 5.3) { if (k < bins.length - 1) { const c = bins[k + 1]; if (Math.abs(c.roof - b.roof) < 1.2) strand(outline, [b.x, b.roof + .03, z], [c.x, c.roof + .03, c.front + .14], .02, .15); } continue; }
      const bottom = b.archTop != null ? b.archTop + 2.7 : Math.max(.9, b.roof - 3.2 - r() * 1.2);
      for (let y = b.roof - .25; y > bottom; y -= .2) out.push(b.x + (r() - .5) * .04, y, z);
      if (k < bins.length - 1) { const c = bins[k + 1]; if (Math.abs(c.roof - b.roof) < 1.2) strand(outline, [b.x, b.roof + .03, z], [c.x, c.roof + .03, c.front + .14], .02, .15); }
    }
    return { out, outline };
  }, [facade]);
  const flowers = useMemo(() => {
    if (!facade) return null; const gate = facade.bins.filter(b => Math.abs(b.x) < 3.3 && b.archTop != null);
    const archTop = gate.length ? Math.min(...gate.map(b => b.archTop!)) : 6; const front = gate.length ? Math.max(...gate.map(b => b.front)) + .2 : -13.4;
    // Genda ladis hanging from the gate's arch like a curtain: each string starts on the arch line and falls to a soft
    // fringe, marigold with a mogra bead every few flowers, a mango leaf near the top and a rose tassel at the end.
    // Two full-height strings dress each jamb. (Gate arch: springs at 6.4 m, apex 9.2 m, half-span 3.3 m.)
    const r = prng(9); const items: { p: V3; c: string; s: number; leaf?: boolean }[] = [];
    const MARIGOLD = ['#F28C1B', '#F6A019', '#F7B733', '#EE7A14'];
    const archY = (x: number) => { const a = Math.acos(Math.min(1, Math.abs(x) / 3.3)); return 6.4 + 2.8 * Math.pow(Math.sin(a), .85); };
    const zf = front - .12;
    for (let x = -3.0; x <= 3.001; x += .3) {
      const top = archY(x) - .08, bottom = 5.85 + .55 * (x / 3) ** 2; let k = 0;
      for (let y = top; y > bottom; y -= .105, k++) items.push({ p: [x + (r() - .5) * .01, y, zf], c: k % 6 === 5 ? '#FBF4E6' : MARIGOLD[Math.floor(r() * MARIGOLD.length)], s: k % 6 === 5 ? .045 : .062 + r() * .01 });
      items.push({ p: [x, top - .06, zf + .03], c: '#3F7A3A', s: .09, leaf: true });
      items.push({ p: [x, bottom - .08, zf], c: '#A3172F', s: .07 });
    }
    for (const sx of [-1, 1]) for (const dx of [0, .17]) { const x = sx * (3.42 + dx); let k = 0; for (let y = 6.35; y > .45; y -= .105, k++) items.push({ p: [x, y, zf + .05], c: k % 6 === 5 ? '#FBF4E6' : MARIGOLD[Math.floor(r() * MARIGOLD.length)], s: k % 6 === 5 ? .045 : .062 }); }
    void archTop;
    return items;
  }, [facade]);
  const flowerMesh = useRef<THREE.InstancedMesh>(null);
  // a marigold head: a squat ball with ruffled petal tips (deterministic bumps), radius 1 so instances scale it in metres
  const bloomGeo = useMemo(() => { const g = new THREE.IcosahedronGeometry(1, 2); const p = g.getAttribute('position'), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const n = Math.sin(v.x * 23.1 + v.y * 7.3) * Math.sin(v.z * 19.7 - v.y * 11.1); const rr = 1 + .16 * n; p.setXYZ(i, v.x * rr, v.y * rr * .82, v.z * rr); }
    g.computeVertexNormals(); return g; }, []);
  useEffect(() => () => bloomGeo.dispose(), [bloomGeo]);
  const flowerMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: .65 }), []);
  useEffect(() => { const m = flowerMesh.current; if (!m || !flowers) return; const o = new THREE.Object3D(), c = new THREE.Color(); flowers.forEach((f, i) => { o.position.set(...f.p); if ((f as { leaf?: boolean }).leaf) o.scale.set(f.s * .35, f.s * 1.3, f.s * .12); else o.scale.setScalar(f.s); o.rotation.set(0, i * 1.7, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(f.c)); }); m.count = flowers.length; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }, [flowers]);
  useEffect(() => () => flowerMat.dispose(), [flowerMat]);
  useFrame(() => { const f = fade.current; flowerMat.transparent = f < .999; flowerMat.opacity = f; flowerMat.depthWrite = f > .95; });
  if (!lights) return null;
  return <group name="palace-dressing">
    <Bulbs points={lights.out} size={.13} fade={fade} />
    <Bulbs points={lights.outline} size={.15} color="#FFE6B8" fade={fade} />
    {flowers && <instancedMesh ref={flowerMesh} args={[bloomGeo, flowerMat, flowers.length]} castShadow />}
  </group>;
}

/* ---------- Garden: light canopy over the path ---------- */
const LAMP_ROWS = [20, 14, 8, 2, -4, -10];
/* String lights hang between gilded poles beside each lamp pair. Anchors at 6.2 m with 0.5 m sag keep the lowest bulb at 5.7 m:
   clear of the rath canopy (4.0 m) and of the camera's lowest pass (5.25 m). */
const POLE_X = 5.25, ANCHOR_Y = 6.2, SAG = .5, SIDE_SAG = .4;
function PathLights({ fade }: { fade: Fade }) {
  const pts = useMemo(() => { const out: number[] = []; for (const z of LAMP_ROWS) strand(out, [-POLE_X, ANCHOR_Y, z], [POLE_X, ANCHOR_Y, z], SAG, .22); for (const s of [-1, 1]) for (let i = 0; i < LAMP_ROWS.length - 1; i++) strand(out, [s * POLE_X, ANCHOR_Y, LAMP_ROWS[i]], [s * POLE_X, ANCHOR_Y, LAMP_ROWS[i + 1]], SIDE_SAG, .22); return out; }, []);
  const wires = useMemo(() => { const out: THREE.BufferGeometry[] = []; const cat = (a: V3, b: V3, sag: number) => { const p: THREE.Vector3[] = []; for (let i = 0; i <= 24; i++) { const t = i / 24; p.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * sag, a[2] + (b[2] - a[2]) * t)); } out.push(new THREE.BufferGeometry().setFromPoints(p)); };
    for (const z of LAMP_ROWS) cat([-POLE_X, ANCHOR_Y, z], [POLE_X, ANCHOR_Y, z], SAG); for (const s of [-1, 1]) for (let i = 0; i < LAMP_ROWS.length - 1; i++) cat([s * POLE_X, ANCHOR_Y, LAMP_ROWS[i]], [s * POLE_X, ANCHOR_Y, LAMP_ROWS[i + 1]], SIDE_SAG); return out; }, []);
  const lineMat = useMemo(() => new THREE.LineBasicMaterial({ color: '#3B2A1E', transparent: true, opacity: .5 }), []);
  const lines = useMemo(() => wires.map(g => new THREE.Line(g, lineMat)), [wires, lineMat]);
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#B8924F', metalness: .6, roughness: .35 }), []);
  // a brass diya crowns every pole: a turned collar, a stem and a wide oil bowl, with a live flame above it
  const diyaGeo = useMemo(() => new THREE.LatheGeometry([[0, 0], [.07, 0], [.075, .04], [.05, .07], [.045, .14], [.09, .17], [.06, .2], [.035, .24], [.05, .27], [.16, .3], [.2, .34], [.21, .37], [.18, .375], [.16, .35], [0, .35]].map(([x, y]) => new THREE.Vector2(x, y)), 18), []);
  const flamePts = useMemo(() => { const p: number[] = []; for (const z of LAMP_ROWS) for (const sx of [-1, 1]) p.push(sx * POLE_X, ANCHOR_Y + .56, z); return new Float32Array(p); }, []);
  const flameMat = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uTime: { value: 0 }, uFade: { value: 1 }, uScale: { value: 400 } },
    vertexShader: `uniform float uTime; uniform float uScale; varying float vF; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
      vF = .86 + .1 * sin(uTime * 9.0 + position.z * 3.1) + .05 * sin(uTime * 17.0 + position.x); gl_PointSize = clamp(1.35 * uScale / -mv.z, 4.0, 110.0); }`,
    fragmentShader: `uniform float uFade; varying float vF; void main(){ vec2 p = gl_PointCoord - vec2(.5, .62); p.y *= -1.0;
      float tear = length(vec2(p.x * (1.9 + p.y * 2.2), p.y * 1.05)); float core = smoothstep(.17 * vF, .0, tear); float body = smoothstep(.3 * vF, .05, tear);
      float glow = smoothstep(.5, .0, length(gl_PointCoord - vec2(.5, .6))) * .45;
      vec3 c = vec3(1., .55, .18) * body + vec3(1., .93, .7) * core * 1.6 + vec3(1., .7, .35) * glow * glow;
      gl_FragColor = vec4(c * uFade, (body + glow) * uFade); }` }), []);
  const poles = useRef<THREE.InstancedMesh>(null), caps = useRef<THREE.InstancedMesh>(null), feet = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => { const o = new THREE.Object3D(); let i = 0; for (const z of LAMP_ROWS) for (const s of [-1, 1]) { o.position.set(s * POLE_X, ANCHOR_Y / 2, z); o.updateMatrix(); poles.current?.setMatrixAt(i, o.matrix); o.position.y = ANCHOR_Y; o.updateMatrix(); caps.current?.setMatrixAt(i, o.matrix); o.position.y = .12; o.updateMatrix(); feet.current?.setMatrixAt(i, o.matrix); i++; }
    for (const m of [poles.current, caps.current, feet.current]) if (m) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }); // every commit, so remounted meshes never sit at the origin
  useEffect(() => () => { lineMat.dispose(); brass.dispose(); wires.forEach(w => w.dispose()); diyaGeo.dispose(); flameMat.dispose(); }, [lineMat, brass, wires, diyaGeo, flameMat]);
  const { size: view, gl: renderer } = useThree();
  useFrame(({ clock }) => { const f = fade.current; lineMat.opacity = .5 * f; brass.transparent = f < .999; brass.opacity = f; flameMat.uniforms.uTime.value = clock.elapsedTime; flameMat.uniforms.uFade.value = f; flameMat.uniforms.uScale.value = view.height * renderer.getPixelRatio() * .5; });
  const n = LAMP_ROWS.length * 2;
  return <group name="path-lights">
    {lines.map((l, i) => <primitive key={i} object={l} />)}
    <instancedMesh ref={poles} args={[undefined, brass, n]} castShadow><cylinderGeometry args={[.035, .05, ANCHOR_Y, 10]} /></instancedMesh>
    <instancedMesh ref={caps} args={[diyaGeo, brass, n]} castShadow />
    <points material={flameMat} frustumCulled={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[flamePts, 3]} /></bufferGeometry></points>
    <instancedMesh ref={feet} args={[undefined, brass, n]} castShadow><cylinderGeometry args={[.12, .16, .24, 12]} /></instancedMesh>
    <Bulbs points={pts} size={.15} fade={fade} />
  </group>;
}
function OuterLawn({ fade }: { fade: Fade }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7F9A5E', roughness: 1 }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(() => { mat.transparent = fade.current < .999; mat.opacity = fade.current; });
  return <>{[-1, 1].map(s => <mesh key={s} material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[s * 31, -.025, 4]} receiveShadow><planeGeometry args={[32, 60]} /></mesh>)}</>;
}

/* ---------- Golden-hour sky dome that melts back to ivory at the Ganpati finale ---------- */
function Sky({ fade }: { fade: Fade }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { uFade: { value: 1 }, top: { value: new THREE.Color('#9AA6C6') }, mid: { value: new THREE.Color('#E7BFAE') }, low: { value: new THREE.Color('#F6E2C8') }, ivory: { value: new THREE.Color('#F4EBDC') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 ivory; uniform float uFade; varying vec3 vP;
      void main(){ float h = clamp(vP.y, 0.0, 1.0); vec3 c = mix(low, mid, smoothstep(0.02, 0.22, h)); c = mix(c, top, smoothstep(0.22, 0.75, h)); gl_FragColor = vec4(mix(ivory, c, uFade), 1.0); }`,
  }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ camera }) => { mat.uniforms.uFade.value = fade.current; ref.current?.position.copy(camera.position); });
  const ref = useRef<THREE.Mesh>(null);
  return <mesh ref={ref} material={mat} renderOrder={-1} frustumCulled={false}><sphereGeometry args={[160, 32, 16]} /></mesh>;
}

export function FestiveDressing({ worldFade }: { worldFade: Fade; mobile?: boolean }) {
  return <>
    <Sky fade={worldFade} />
    <OuterLawn fade={worldFade} />
    <PathLights fade={worldFade} />
    <PalaceDressing fade={worldFade} />
  </>;
}
