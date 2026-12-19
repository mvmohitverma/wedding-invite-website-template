import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

/* Real CC0 assets from Poly Haven (jacaranda tree, shrubs, brass diya lantern, brass vase), thinned for the web and drawn instanced. Every placement is fixed and checked against the path, the procession and
   the opening camera so nothing sits in the way. */

type Fade = React.RefObject<number>;
type Place = { p: [number, number, number]; yaw: number; s: number };
const BASE = '/assets/nature/';

/* meshopt/quantized attributes are small normalized integers; expand to floats before baking transforms into them,
   otherwise every coordinate is clamped to [-1, 1] */
function toFloat(geo: THREE.BufferGeometry) {
  for (const name of ['position', 'normal', 'tangent']) { const a = geo.getAttribute(name) as THREE.BufferAttribute | undefined; if (!a || a.array instanceof Float32Array) continue; const out = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k); geo.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize)); }
  return geo;
}
/* Build one InstancedMesh per mesh in the glTF, with each node's own transform baked in. */
function useInstanced(url: string, places: Place[], tweak?: (m: THREE.MeshStandardMaterial, name: string) => void) {
  const gltf = useGLTF(url, false, true);
  return useMemo(() => {
    const parts: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; mesh: THREE.InstancedMesh }[] = [];
    gltf.scene.updateMatrixWorld(true);
    const o = new THREE.Object3D(), m4 = new THREE.Matrix4();
    gltf.scene.traverse(node => {
      const src = node as THREE.Mesh; if (!src.isMesh) return;
      const geo = toFloat(src.geometry.clone()); geo.applyMatrix4(src.matrixWorld);
      const mat = (src.material as THREE.MeshStandardMaterial).clone(); tweak?.(mat, mat.name);
      const mesh = new THREE.InstancedMesh(geo, mat, places.length); mesh.castShadow = true; mesh.receiveShadow = true;
      places.forEach((pl, i) => { o.position.set(...pl.p); o.rotation.set(0, pl.yaw, 0); o.scale.setScalar(pl.s); o.updateMatrix(); m4.copy(o.matrix); mesh.setMatrixAt(i, m4); });
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); parts.push({ geo, mat, mesh });
    });
    return parts;
  }, [gltf, places, tweak]);
}
function FadeGroup({ parts, fade, name }: { parts: ReturnType<typeof useInstanced>; fade: Fade; name: string }) {
  useEffect(() => () => parts.forEach(p => { p.geo.dispose(); p.mat.dispose(); p.mesh.dispose(); }), [parts]);
  useFrame(() => { const f = fade.current; for (const p of parts) { const blend = p.mat.alphaTest === 0 && p.mat.transparent && f >= .999; p.mat.transparent = f < .999 || blend; p.mat.opacity = f; p.mat.depthWrite = f > .95 || p.mat.alphaTest > 0; } });
  return <group name={name}>{parts.map((p, i) => <primitive key={i} object={p.mesh} />)}</group>;
}

/* Jacarandas: outside the lawns, canopy edges stay > 3 m from the path and clear of the opening camera at (12, 7, 18). */
const TREES_DESKTOP: Place[] = [{ p: [-17.5, 0, 13], yaw: .4, s: .44 }, { p: [-18.5, 0, -3], yaw: 2.2, s: .48 }, { p: [19, 0, 3], yaw: 4.1, s: .46 }, { p: [18, 0, -9.5], yaw: 1.1, s: .42 }];
const TREES_PHONE: Place[] = [TREES_DESKTOP[1], TREES_DESKTOP[2]];
export function Trees({ fade, mobile }: { fade: Fade; mobile: boolean }) {
  const places = mobile ? TREES_PHONE : TREES_DESKTOP;
  const parts = useInstanced(BASE + 'jacaranda.glb', places, mat => { if (mat.map) mat.map.anisotropy = 4; });
  return <FadeGroup parts={parts} fade={fade} name="jacaranda-trees" />;
}

/* Brass urns of roses and jasmine: flanking the palace gate and at the head of the path. */
const URNS: Place[] = [{ p: [-4.1, 0, -13.1], yaw: 0, s: 1.7 }, { p: [4.1, 0, -13.1], yaw: 0, s: 1.7 }, { p: [-4.1, 0, 23.2], yaw: 0, s: 1.6 }, { p: [4.1, 0, 23.2], yaw: 0, s: 1.6 }, { p: [-4.1, 0, 5], yaw: 0, s: 1.4 }, { p: [4.1, 0, 5], yaw: 0, s: 1.4 }];
function Urns({ fade }: { fade: Fade }) {
  const parts = useInstanced(BASE + 'brass-kalash.glb', URNS, m => { m.metalness = .85; m.roughness = .32; });
  const flowers = useRef<THREE.InstancedMesh>(null);
  const flowerMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: .6 }), []);
  const blooms = useMemo(() => { let s = 5; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); const out: { p: THREE.Vector3; c: string }[] = [];
    for (const u of URNS) { const top = .53 * u.s; for (let k = 0; k < 46; k++) { const a = r() * Math.PI * 2, el = Math.acos(1 - r()), rad = .2 * u.s * .75; out.push({ p: new THREE.Vector3(u.p[0] + Math.cos(a) * Math.sin(el) * rad, top + .02 + Math.cos(el) * rad * .8, u.p[2] + Math.sin(a) * Math.sin(el) * rad), c: r() < .55 ? '#9B1B30' : r() < .7 ? '#FBF6EA' : '#E9A23B' }); } }
    return out; }, []);
  useEffect(() => { const m = flowers.current; if (!m) return; const o = new THREE.Object3D(), c = new THREE.Color(); blooms.forEach((b, i) => { o.position.copy(b.p); o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(b.c)); }); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); return () => flowerMat.dispose(); }, [blooms, flowerMat]);
  useFrame(() => { flowerMat.transparent = fade.current < .999; flowerMat.opacity = fade.current; });
  return <><FadeGroup parts={parts} fade={fade} name="brass-urns" /><instancedMesh ref={flowers} args={[undefined, flowerMat, blooms.length]} castShadow><icosahedronGeometry args={[.055, 1]} /></instancedMesh></>;
}

/* Brass diya lanterns hang from a short arm near the top of every string-light pole (poles at x ±5.25, top 6.2 m). */
const LANTERNS: Place[] = [20, 14, 8, 2, -4, -10].flatMap(z => [-1, 1].map(s => ({ p: [s * 4.98, 4.7, z] as [number, number, number], yaw: 0, s: 1.5 })));
function Lanterns({ fade }: { fade: Fade }) {
  const parts = useInstanced(BASE + 'diya-lantern.glb', LANTERNS, (m, name) => { if (/flame/.test(name)) { m.emissive = new THREE.Color('#FFB347'); m.emissiveIntensity = 2.2; m.toneMapped = false; } if (/glass/.test(name)) { m.transparent = true; m.opacity = .35; } });
  const arm = useMemo(() => new THREE.MeshStandardMaterial({ color: '#B8924F', metalness: .6, roughness: .35 }), []);
  useEffect(() => () => arm.dispose(), [arm]);
  useFrame(() => { arm.transparent = fade.current < .999; arm.opacity = fade.current; });
  return <><FadeGroup parts={parts} fade={fade} name="diya-lanterns" />{LANTERNS.map((l, i) => <mesh key={i} material={arm} position={[(l.p[0] + Math.sign(l.p[0]) * 5.25) / 2, 5.32, l.p[2]]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[.015, .015, .3, 6]} /></mesh>)}</>;
}

export function GardenNature({ fade, mobile }: { fade: Fade; mobile: boolean }) {
  // the big jacarandas were dropped to keep the garden light (about 1 MB and a lot of leaves to draw)
  return <><Urns fade={fade} /><Lanterns fade={fade} /><GardenColour fade={fade} mobile={mobile} /></>;
}

/* ---------- Garden colour: marigolds on every hedge, fairy lights draped along them, and genda-mogra garlands
   swinging between the brass poles that line the path. All instanced; the light dots share one points draw. ---------- */
const BED_SPOTS: [number, number][] = ([-1, 1] as const).flatMap(s => [18, 11, 4, -3, -10].map(z => [s * 6.1, z] as [number, number]));
const POLE_X = 5.25, POLE_Z = [20, 14, 8, 2, -4, -10];
function gardenPrng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function GardenColour({ fade, mobile }: { fade: Fade; mobile: boolean }) {
  const blooms = useMemo(() => {
    const r = gardenPrng(42); const out: { p: [number, number, number]; c: string; s: number }[] = [];
    const pal = ['#F28C1B', '#F6B21B', '#E8601A', '#F7C640', '#F28C1B', '#B3122E'];
    for (const [bx, bz] of BED_SPOTS) {
      for (let k = 0; k < (mobile ? 70 : 120); k++) out.push({ p: [bx + (r() - .5) * 1.1, 1.06 + r() * .1, bz + (r() - .5) * 3.7], c: pal[Math.floor(r() * pal.length)], s: .038 + r() * .02 });
      for (let k = 0; k < (mobile ? 16 : 30); k++) { const side = r() < .5 ? -1 : 1; out.push({ p: [bx + side * (.62 + r() * .04), .6 + r() * .42, bz + (r() - .5) * 3.8], c: pal[Math.floor(r() * 4)], s: .034 + r() * .014 }); }
    }
    // garlands between consecutive poles on both sides of the path: marigold with a jasmine bead every few flowers
    for (const s of [-1, 1]) for (let i = 0; i < POLE_Z.length - 1; i++) {
      const z0 = POLE_Z[i], z1 = POLE_Z[i + 1], n = mobile ? 36 : 56;
      for (let k = 0; k <= n; k++) { const t = k / n; out.push({ p: [s * (POLE_X - .02), 5.05 - Math.sin(Math.PI * t) * .55, z0 + (z1 - z0) * t], c: k % 5 === 0 ? '#FBF4E6' : k % 2 ? '#F28C1B' : '#F6B21B', s: .06 }); }
      for (let k = 1; k < 4; k++) { const t = k / 4, top = 5.05 - Math.sin(Math.PI * t) * .55; for (let j = 0; j < 5; j++) out.push({ p: [s * (POLE_X - .02), top - .1 - j * .09, z0 + (z1 - z0) * t], c: j === 4 ? '#B3122E' : '#F28C1B', s: .048 }); }
    }
    return out;
  }, [mobile]);
  const lights = useMemo(() => { const pts: number[] = []; const r = gardenPrng(7);
    for (const [bx, bz] of BED_SPOTS) for (const side of [-1, 1]) for (let z = -1.9; z <= 1.9; z += .14) pts.push(bx + side * .6, .95 + Math.sin(z * 2.4 + side) * .09 + r() * .02, bz + z);
    return new Float32Array(pts); }, []);
  const flowerMesh = useRef<THREE.InstancedMesh>(null);
  const flowerMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: .7 }), []);
  const bloomGeo = useMemo(() => { const g = new THREE.IcosahedronGeometry(1, 1); const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * .7); g.computeVertexNormals(); return g; }, []);
  const lightMat = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uTime: { value: 0 }, uFade: { value: 1 } },
    vertexShader: `uniform float uTime; varying float vI; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(110.0 / -mv.z, 1.5, 22.0); vI = .75 + .25 * sin(uTime * 2.1 + position.z * 9.0 + position.x * 3.0); }`,
    fragmentShader: `uniform float uFade; varying float vI; void main(){ float d = length(gl_PointCoord - .5); float h = smoothstep(.5, 0., d); float c = smoothstep(.15, 0., d); gl_FragColor = vec4(vec3(1., .82, .55) * (h * h * .8 + c * 1.4) * vI * uFade, h * uFade); }` }), []);
  useEffect(() => { const m = flowerMesh.current; if (!m) return; const o = new THREE.Object3D(), c = new THREE.Color(), r = gardenPrng(3);
    blooms.forEach((b, i) => { o.position.set(...b.p); o.rotation.set(r() * 3, r() * 3, 0); o.scale.setScalar(b.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(b.c)); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }, [blooms]);
  useEffect(() => () => { flowerMat.dispose(); bloomGeo.dispose(); lightMat.dispose(); }, [flowerMat, bloomGeo, lightMat]);
  useFrame(({ clock }) => { const f = fade.current; flowerMat.transparent = f < .999; flowerMat.opacity = f; lightMat.uniforms.uTime.value = clock.elapsedTime; lightMat.uniforms.uFade.value = f; });
  return <group name="garden-colour">
    <instancedMesh ref={flowerMesh} args={[bloomGeo, flowerMat, blooms.length]} castShadow />
    <points material={lightMat} frustumCulled={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[lights, 3]} /></bufferGeometry></points>
  </group>;
}
