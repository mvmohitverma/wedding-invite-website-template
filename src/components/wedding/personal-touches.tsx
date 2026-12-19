import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { WEDDING, MAIN_EVENT, longDate, placeOf } from '@/wedding.config';

/* The couple's own marks inside the 3D world: the name board over the palace gate, the monogram crest on the
   back of the rath, and a welcome easel where the baraat begins. Text is drawn with the site's own fonts. */

type Fade = React.RefObject<number>;
const CHERRY = '#7E1426', GOLD = '#D2AE63', IVORY = '#FBF4E6';

async function fontsReady() { try { await Promise.all(['400 120px "Great Vibes"', '500 60px "Cormorant Garamond"', '500 40px "Manrope"'].map(f => document.fonts.load(f))); } catch { /* fall back to system faces */ } }
function goldGradient(g: CanvasRenderingContext2D, y0: number, y1: number) { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#F6E2A8'); gr.addColorStop(.45, '#D2AE63'); gr.addColorStop(.55, '#B88C3E'); gr.addColorStop(1, '#F1D58E'); return gr; }

/* ---------- Name board above the gate ---------- */
function boardTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const g = c.getContext('2d')!;
  g.fillStyle = CHERRY; g.fillRect(0, 0, 2048, 512);
  const v = g.createRadialGradient(1024, 256, 100, 1024, 256, 1100); v.addColorStop(0, 'rgba(255,255,255,.08)'); v.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = v; g.fillRect(0, 0, 2048, 512);
  g.strokeStyle = goldGradient(g, 0, 512); g.lineWidth = 10; g.strokeRect(22, 22, 2004, 468); g.lineWidth = 3; g.strokeRect(42, 42, 1964, 428);
  for (const [x, y] of [[42, 42], [2006, 42], [42, 470], [2006, 470]]) { g.fillStyle = GOLD; g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fill(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = goldGradient(g, 120, 330); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
  g.font = '400 190px "Great Vibes", "Snell Roundhand", cursive'; g.fillText(WEDDING.groom, 600, 225, 760);
  g.fillText(WEDDING.bride, 1450, 225, 760);
  g.font = 'italic 500 76px "Cormorant Garamond", Georgia, serif'; g.fillStyle = IVORY; g.fillText('weds', 1024, 235);
  g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.font = '500 44px "Manrope", system-ui, sans-serif'; g.fillStyle = IVORY; g.letterSpacing = '14px'; g.fillText(`${longDate(MAIN_EVENT.start)}  ·  ${WEDDING.hashtag}`.toUpperCase(), 1024, 400, 1900);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function NameBoard({ fade }: { fade: Fade }) {
  const { scene } = useThree(); const [tex, setTex] = useState<THREE.CanvasTexture | null>(null); const [spot, setSpot] = useState<{ y: number; z: number } | null>(null);
  useEffect(() => { let live = true; fontsReady().then(() => { if (live) setTex(boardTexture()); }); return () => { live = false; }; }, []);
  // sit the board on the gate wall: just above the arch, flush with the facade (same measurement the lights use)
  useFrame(() => { if (spot) return; const p = scene.getObjectByName('actor-palace'); if (!p) return; let found = false; const v = new THREE.Vector3(); let lo = 99, front = -99; p.updateMatrixWorld(true);
    p.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || m.name === 'palace-corridor-wall' || m.name.startsWith('palace-crown')) return; found = true; const a = (m.geometry.userData.originalPosition ?? m.geometry.getAttribute('position')) as THREE.BufferAttribute; for (let i = 0; i < a.count; i += 2) { v.fromBufferAttribute(a as THREE.BufferAttribute, i).applyMatrix4(m.matrixWorld); if (Math.abs(v.x) < 4.6 && v.y > 1 && v.y < 20) front = Math.max(front, v.z); /* include the gate frame so the board sits proud of it */ } for (let i = 0; i < a.count; i += 2) { v.fromBufferAttribute(a as THREE.BufferAttribute, i).applyMatrix4(m.matrixWorld); if (Math.abs(v.x) < .6 && v.y > 2 && v.z > front - .8) lo = Math.min(lo, v.y); /* the arch apex */ } });
    if (found && lo < 99) setSpot({ y: lo + 1.55, z: front + .12 }); });
  const mats = useMemo(() => tex ? { face: new THREE.MeshStandardMaterial({ map: tex, roughness: .55, metalness: .1, emissive: new THREE.Color('#2A0508'), emissiveIntensity: .25 }), frame: new THREE.MeshStandardMaterial({ color: '#C9A45A', metalness: .75, roughness: .3 }) } : null, [tex]);
  useEffect(() => () => { tex?.dispose(); mats?.face.dispose(); mats?.frame.dispose(); }, [tex, mats]);
  useFrame(() => { if (!mats) return; for (const m of [mats.face, mats.frame]) { m.transparent = fade.current < .999; m.opacity = fade.current; } });
  const bulbs = useMemo(() => { const out: number[] = []; const W = 3.35, H = .85; for (let x = -W; x <= W + 1e-6; x += .2) out.push(x, H, 0, x, -H, 0); for (let y = -H + .2; y < H; y += .2) out.push(-W, y, 0, W, y, 0); return new Float32Array(out); }, []);
  if (!mats || !spot) return null;
  return <group name="name-board" position={[0, spot.y, spot.z]}>
    <mesh material={mats.frame} position={[0, 0, -.03]} castShadow><boxGeometry args={[6.9, 1.85, .08]} /></mesh>
    <mesh material={mats.face} position={[0, 0, .015]}><planeGeometry args={[6.6, 1.65]} /></mesh>
    <points position={[0, 0, .06]}><bufferGeometry><bufferAttribute attach="attributes-position" args={[bulbs, 3]} /></bufferGeometry><pointsMaterial size={.11} color="#FFE2A8" transparent opacity={.95} toneMapped={false} sizeAttenuation /></points>
  </group>;
}

/* ---------- Monogram crest on the back of the rath (rides with the procession) ---------- */
export function RathCrest({ fade }: { fade: Fade }) {
  const logo = useTexture(WEDDING.art.logo);
  const mats = useMemo(() => { logo.colorSpace = THREE.SRGBColorSpace; logo.anisotropy = 8; return { disc: new THREE.MeshStandardMaterial({ color: '#F4EBDC', roughness: .5 }), logo: new THREE.MeshStandardMaterial({ map: logo, transparent: true, roughness: .5 }), rim: new THREE.MeshStandardMaterial({ color: '#C9A45A', metalness: .8, roughness: .28 }) }; }, [logo]);
  useEffect(() => () => Object.values(mats).forEach(m => m.dispose()), [mats]);
  useFrame(() => { for (const m of Object.values(mats)) { m.opacity = fade.current; m.transparent = true; } });
  return <group name="rath-crest" position={[0, 1.62, 3.2]}>
    <mesh material={mats.disc}><circleGeometry args={[.3, 48]} /></mesh>
    <mesh material={mats.logo} position={[0, 0, .004]}><planeGeometry args={[.46, .46]} /></mesh>
    <mesh material={mats.rim} position={[0, 0, .006]}><torusGeometry args={[.305, .022, 10, 64]} /></mesh>
  </group>;
}

/* ---------- Welcome easel where the path begins ---------- */
function easelTexture(logo: HTMLImageElement | null) {
  const c = document.createElement('canvas'); c.width = 900; c.height = 1260; const g = c.getContext('2d')!;
  g.fillStyle = IVORY; g.fillRect(0, 0, 900, 1260);
  g.strokeStyle = CHERRY; g.lineWidth = 14; g.strokeRect(30, 30, 840, 1200); g.strokeStyle = GOLD; g.lineWidth = 4; g.strokeRect(56, 56, 788, 1148);
  if (logo) g.drawImage(logo, 330, 110, 240, 240);
  g.textAlign = 'center'; g.fillStyle = '#5A3B2C';
  g.font = '500 40px "Manrope", system-ui, sans-serif'; g.letterSpacing = '10px'; g.fillText('WELCOME TO THE WEDDING OF', 450, 450); g.letterSpacing = '0px';
  g.fillStyle = CHERRY; g.font = '400 150px "Great Vibes", cursive'; g.fillText(WEDDING.groom, 450, 620, 760); g.font = 'italic 500 64px "Cormorant Garamond", Georgia, serif'; g.fillText('&', 450, 700); g.font = '400 150px "Great Vibes", cursive'; g.fillText(WEDDING.bride, 450, 840, 760);
  g.fillStyle = GOLD; g.fillRect(330, 905, 240, 3);
  g.fillStyle = '#5A3B2C'; g.font = '500 54px "Cormorant Garamond", Georgia, serif'; g.fillText(longDate(MAIN_EVENT.start), 450, 990);
  g.font = '500 38px "Manrope", system-ui, sans-serif'; g.fillText(placeOf(MAIN_EVENT), 450, 1056, 760);
  g.fillStyle = CHERRY; g.font = '600 46px "Cormorant Garamond", Georgia, serif'; g.fillText(WEDDING.hashtag, 450, 1150, 760);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function WelcomeEasel({ fade }: { fade: Fade }) {
  const [tex, setTex] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => { let live = true; const img = new Image(); img.src = WEDDING.art.logo; Promise.all([fontsReady(), img.decode().catch(() => null)]).then(() => { if (live) setTex(easelTexture(img.complete && img.naturalWidth ? img : null)); }); return () => { live = false; }; }, []);
  const mats = useMemo(() => tex ? { face: new THREE.MeshStandardMaterial({ map: tex, roughness: .7 }), gold: new THREE.MeshStandardMaterial({ color: '#C9A45A', metalness: .75, roughness: .3 }) } : null, [tex]);
  useEffect(() => () => { tex?.dispose(); mats?.face.dispose(); mats?.gold.dispose(); }, [tex, mats]);
  useFrame(() => { if (!mats) return; for (const m of [mats.face, mats.gold]) { m.transparent = fade.current < .999; m.opacity = fade.current; } });
  if (!mats) return null;
  // beside the path start, turned towards the opening camera
  return <group name="welcome-easel" position={[5.9, 0, 21.2]} rotation={[0, .62, 0]}>
    {[-.5, .5].map(x => <mesh key={x} material={mats.gold} position={[x, .95, -.12]} rotation={[-.12, 0, 0]} castShadow><cylinderGeometry args={[.03, .035, 1.95, 8]} /></mesh>)}
    <mesh material={mats.gold} position={[0, .95, -.32]} rotation={[.32, 0, 0]}><cylinderGeometry args={[.025, .03, 1.95, 8]} /></mesh>
    <group position={[0, 1.55, 0]} rotation={[-.1, 0, 0]}>
      <mesh material={mats.gold} position={[0, 0, -.025]} castShadow><boxGeometry args={[1.16, 1.6, .04]} /></mesh>
      <mesh material={mats.face} position={[0, 0, .0]}><planeGeometry args={[1.08, 1.51]} /></mesh>
    </group>
    <mesh material={mats.gold} position={[0, .72, .02]}><boxGeometry args={[1.12, .04, .14]} /></mesh>
  </group>;
}

export function PersonalTouches({ fade }: { fade: Fade }) {
  return <><NameBoard fade={fade} /><WelcomeEasel fade={fade} /></>;
}
