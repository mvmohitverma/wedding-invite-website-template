import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/* Ivory & cherry dressing for the palace corridor, the Ganpati finale and the air of the whole journey.
   Everything is procedural (no extra downloads) and deterministic. */

type Fade = React.RefObject<number>;
const CHERRY = '#7E1426', GOLD = '#C9A45A';

function prng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function applyFade(mats: THREE.Material[], f: number) { for (const m of mats) { m.transparent = true; m.opacity = f * ((m.userData.baseOpacity as number) ?? 1); m.depthWrite = f > .95; m.visible = f > .002; } }

/* ---------- Ganpati finale: turning mandala halo, glow, diyas and a petal ring ---------- */
function mandalaTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!; const C = 512;
  g.translate(C, C);
  const ring = (r: number, w: number, col: string, a = 1) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); };
  const petals = (n: number, r0: number, r1: number, w: number, col: string, fill?: string, a = 1) => {
    for (let i = 0; i < n; i++) { g.save(); g.rotate(i / n * Math.PI * 2); g.globalAlpha = a; g.beginPath(); g.moveTo(0, -r0); g.bezierCurveTo(w, -r0 - (r1 - r0) * .35, w * .6, -r1 + (r1 - r0) * .2, 0, -r1); g.bezierCurveTo(-w * .6, -r1 + (r1 - r0) * .2, -w, -r0 - (r1 - r0) * .35, 0, -r0); if (fill) { g.fillStyle = fill; g.fill(); } g.strokeStyle = col; g.lineWidth = 3; g.stroke(); g.restore(); }
  };
  const glow = g.createRadialGradient(0, 0, 60, 0, 0, 500); glow.addColorStop(0, 'rgba(255,240,214,.95)'); glow.addColorStop(.55, 'rgba(250,232,205,.55)'); glow.addColorStop(1, 'rgba(250,232,205,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(0, 0, 500, 0, Math.PI * 2); g.fill();
  petals(32, 380, 470, 26, GOLD, 'rgba(201,164,90,.10)', .9);
  ring(372, 3, GOLD, .9); ring(360, 1.5, CHERRY, .8);
  for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2; g.globalAlpha = .85; g.fillStyle = i % 2 ? GOLD : CHERRY; g.beginPath(); g.arc(Math.cos(a) * 344, Math.sin(a) * 344, i % 2 ? 4 : 3, 0, 7); g.fill(); }
  petals(16, 230, 330, 44, CHERRY, 'rgba(126,20,38,.14)', .9);
  petals(16, 240, 318, 22, GOLD, undefined, .8);
  ring(222, 2.5, GOLD, .9);
  petals(12, 120, 210, 40, GOLD, 'rgba(201,164,90,.12)', .85);
  ring(112, 2, CHERRY, .7);
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function glowTexture(inner: string) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, inner); r.addColorStop(.35, inner.replace(/[\d.]+\)$/, '.45)')); r.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

const GANPATI_Z = -39;
function GanpatiFinale({ reveal }: { reveal: Fade }) {
  const halo = useRef<THREE.Mesh>(null), glow = useRef<THREE.Sprite>(null), flames = useRef<THREE.InstancedMesh>(null), petalRing = useRef<THREE.InstancedMesh>(null);
  const assets = useMemo(() => {
    const mandala = mandalaTexture(), flameTex = glowTexture('rgba(255,214,140,1)'), haloTex = glowTexture('rgba(255,236,206,.9)');
    const haloMat = new THREE.MeshBasicMaterial({ map: mandala, transparent: true, depthWrite: false, toneMapped: false });
    const glowMat = new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const flameMat = new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const clay = new THREE.MeshStandardMaterial({ color: '#9A5B34', roughness: .8 });
    const goldRim = new THREE.MeshStandardMaterial({ color: GOLD, roughness: .3, metalness: .6 });
    const petalMat = new THREE.MeshStandardMaterial({ roughness: .6, side: THREE.DoubleSide });
    const bowl = new THREE.LatheGeometry([[0, 0], [.09, .005], [.13, .04], [.14, .07], [.125, .075]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
    const diyas: THREE.Vector3[] = []; for (let i = 0; i < 11; i++) { const a = -1.25 + i / 10 * 2.5; diyas.push(new THREE.Vector3(Math.sin(a) * 2.35, .02, GANPATI_Z + Math.cos(a) * 2.35)); }
    return { mandala, flameTex, haloTex, haloMat, glowMat, flameMat, clay, goldRim, petalMat, bowl, diyas };
  }, []);
  useEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color(), r = prng(11);
    if (petalRing.current) { for (let i = 0; i < 150; i++) { const a = r() * Math.PI * 2, rad = 1.72 + r() * .38; o.position.set(Math.cos(a) * rad, .012 + r() * .01, GANPATI_Z + Math.sin(a) * rad); o.rotation.set(-Math.PI / 2 + (r() - .5) * .3, 0, r() * Math.PI * 2); o.scale.setScalar(.8 + r() * .6); o.updateMatrix(); petalRing.current.setMatrixAt(i, o.matrix); petalRing.current.setColorAt(i, c.set(r() < .62 ? '#8E1730' : '#FBF4E6')); } petalRing.current.instanceMatrix.needsUpdate = true; if (petalRing.current.instanceColor) petalRing.current.instanceColor.needsUpdate = true; petalRing.current.computeBoundingSphere(); }
    return () => { const a = assets; [a.mandala, a.flameTex, a.haloTex].forEach(t => t.dispose()); [a.haloMat, a.glowMat, a.flameMat, a.clay, a.goldRim, a.petalMat].forEach(m => m.dispose()); a.bowl.dispose(); };
  }, [assets]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, k = reveal.current;
    if (halo.current) { halo.current.rotation.z = t * .045; const s = .86 + .14 * k; halo.current.scale.setScalar(s); }
    assets.haloMat.opacity = .25 + .75 * k;
    if (glow.current) { glow.current.material.opacity = (.35 + .45 * k) * (.92 + Math.sin(t * 1.3) * .08); }
    if (flames.current) { const o = new THREE.Object3D(); assets.diyas.forEach((p, i) => { const f = .85 + Math.sin(t * 9.1 + i * 1.7) * .1 + Math.sin(t * 5.3 + i) * .07; o.position.set(p.x, p.y + .16 + f * .03, p.z); o.scale.set(.2 * f, .34 * f, 1); o.updateMatrix(); flames.current!.setMatrixAt(i, o.matrix); }); flames.current.instanceMatrix.needsUpdate = true; }
  });
  return <group name="ganpati-finale">
    <sprite ref={glow} material={assets.glowMat} position={[0, 2.5, GANPATI_Z - 1.4]} scale={[8.5, 8.5, 1]} />
    <mesh ref={halo} material={assets.haloMat} position={[0, 2.55, GANPATI_Z - 1.25]}><planeGeometry args={[5.4, 5.4]} /></mesh>
    {assets.diyas.map((p, i) => <group key={i} position={p}><mesh geometry={assets.bowl} material={assets.clay} castShadow /><mesh material={assets.goldRim} position={[0, .075, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[.125, .008, 6, 24]} /></mesh></group>)}
    <instancedMesh ref={flames} args={[undefined, assets.flameMat, assets.diyas.length]} frustumCulled={false}><planeGeometry args={[1, 1]} /></instancedMesh>
    <instancedMesh ref={petalRing} args={[undefined, assets.petalMat, 150]}><circleGeometry args={[.055, 7]} /></instancedMesh>
  </group>;
}

/* ---------- Air: falling rose petals for the whole route + gold motes in the corridor light ---------- */
function Petals({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const data = useMemo(() => {
    const r = prng(7); const geo = new THREE.CircleGeometry(.06, 7); geo.scale(1, .72, 1);
    const pos = geo.getAttribute('position'); for (let i = 0; i < pos.count; i++) pos.setZ(i, (pos.getX(i) ** 2) * 2.2); // cupped petal
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ roughness: .55, side: THREE.DoubleSide });
    const items = Array.from({ length: count }, () => ({ x: (r() - .5) * 11, z: 20 - r() * 62, y: r() * 9, v: .32 + r() * .3, w: r() * 6.28, spin: .6 + r() * 1.4, tilt: r() * 6.28, cherry: r() < .58 }));
    return { geo, mat, items };
  }, [count]);
  useEffect(() => { const c = new THREE.Color(); if (ref.current) { data.items.forEach((p, i) => ref.current!.setColorAt(i, c.set(p.cherry ? '#8E1730' : '#FBF4E6'))); if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true; } return () => { data.geo.dispose(); data.mat.dispose(); }; }, [data]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }, dt) => {
    if (!ref.current) return; const t = clock.elapsedTime; const step = Math.min(dt, .05);
    data.items.forEach((p, i) => {
      p.y -= p.v * step; if (p.y < .02) p.y += 9;
      o.position.set(p.x + Math.sin(t * .7 + p.w) * .35, p.y, p.z + Math.cos(t * .5 + p.w) * .25);
      o.rotation.set(Math.sin(t * p.spin + p.tilt) * 1.2, t * p.spin * .6 + p.tilt, Math.cos(t * p.spin * .8 + p.w) * .9);
      o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[data.geo, data.mat, count]} frustumCulled={false} />;
}
function GoldMotes({ fade }: { fade: Fade }) {
  const ref = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const r = prng(23), n = 260, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = (r() - .5) * 6; pos[i * 3 + 1] = .4 + r() * 5; pos[i * 3 + 2] = -14 - r() * 28; seed[i] = r() * 6.28; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = glowTexture('rgba(255,226,170,1)');
    const m = new THREE.PointsMaterial({ map: tex, size: .07, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#F3D79C', opacity: .8, toneMapped: false });
    return { g, m, tex, base: pos.slice(), seed };
  }, []);
  useEffect(() => () => { data.g.dispose(); data.m.dispose(); data.tex.dispose(); }, [data]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, a = data.g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < data.seed.length; i++) { const s = data.seed[i]; a.setXYZ(i, data.base[i * 3] + Math.sin(t * .23 + s) * .25, data.base[i * 3 + 1] + Math.sin(t * .31 + s * 1.7) * .3, data.base[i * 3 + 2] + Math.cos(t * .19 + s) * .25); }
    a.needsUpdate = true; data.m.opacity = .8 * Math.max(.35, fade.current);
  });
  return <points ref={ref} geometry={data.g} material={data.m} frustumCulled={false} />;
}

export function CeremonyUpgrades({ worldFade, reveal, mobile, few = false }: { worldFade: Fade; reveal: Fade; mobile: boolean; few?: boolean }) {
  return <>
    <GanpatiFinale reveal={reveal} />
    <Petals count={few ? 50 : mobile ? 90 : 160} /> {/* a light drift everywhere; the main showers now come from the women on the palace roof */}
    <GoldMotes fade={worldFade} />
  </>;
}
