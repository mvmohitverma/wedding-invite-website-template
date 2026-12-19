import { useEffect, useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import * as THREE from 'three';
import { dressSadri, SADRI_COLOURS } from './sadri';

/* The baraatis and the band. The men are Sketchfab models ('Indian Man in Kurta' 1 and 2, Standard licence), web-optimised in public/assets/cast. Their motion is Mixamo's (Male Happy Walk,
   Happy Walk, Twist Dance, Clap), stored as light quaternion-only clips keyed by plain bone names, so one clip drives
   every rig. Every man wears a sadri (see sadri.ts); the band's is red, and they carry a brass trumpet held up to the mouth. */

type Vec = [number, number, number];
type Travel = React.RefObject<{ speed: number; step: number }>;
type Fade = React.RefObject<number>;
type Model = 'man-kurta' | 'man-kurta-2';
type Move = 'walk' | 'walk2' | 'twist' | 'clap';
type ClipJson = { name: string; duration: number; tracks: { name: string; times: number[]; values: number[] }[] };
const MOVES: Move[] = ['walk', 'walk2', 'twist', 'clap'];
const HEIGHT = 1.86, STRIDE = 1.45; // metres per walk cycle at full height

export type CastSpot = { model: Model; move: Move; p: Vec; phase: number; jacket?: number; trumpet?: boolean };
export const CAST_DESKTOP: CastSpot[] = [
  // dancing in front of the mare
  { model: 'man-kurta', move: 'twist', p: [-1.45, 0, -7.4], phase: 0, jacket: 0 },
  { model: 'man-kurta-2', move: 'clap', p: [1.35, 0, -7.9], phase: .7, jacket: 1 },
  { model: 'man-kurta-2', move: 'twist', p: [-.2, 0, -9.3], phase: 1.6, jacket: 2 },
  { model: 'man-kurta', move: 'clap', p: [1.9, 0, -10.1], phase: .3, jacket: 4 },
  // walking alongside
  { model: 'man-kurta', move: 'walk', p: [-3.05, 0, -6.2], phase: .4, jacket: 3 },
  { model: 'man-kurta-2', move: 'walk2', p: [3.05, 0, -5.4], phase: 1.1, jacket: 0 },
  // the band in red, beside the rath
  { model: 'man-kurta-2', move: 'walk', p: [-3.3, 0, .1], phase: .2, jacket: 5, trumpet: true },
  { model: 'man-kurta-2', move: 'walk2', p: [3.3, 0, .9], phase: 1.4, jacket: 5, trumpet: true },
  { model: 'man-kurta', move: 'walk', p: [-3.3, 0, 2.4], phase: .9, jacket: 5, trumpet: true },
  { model: 'man-kurta', move: 'walk2', p: [3.3, 0, 3.2], phase: .5, jacket: 5, trumpet: true },
];
export const CAST_MOBILE: CastSpot[] = [CAST_DESKTOP[0], CAST_DESKTOP[1], CAST_DESKTOP[2], CAST_DESKTOP[6], CAST_DESKTOP[7]];
export const CAST_LOW: CastSpot[] = [CAST_DESKTOP[0], CAST_DESKTOP[6], CAST_DESKTOP[7]];

const baseName = (n: string) => n.replace(/^mixamorig:?/, '').replace(/_\d+$/, '');
function clipFor(json: ClipJson, root: THREE.Object3D) {
  const names = new Map<string, string>(); root.traverse(o => { if ((o as THREE.Bone).isBone) names.set(baseName(o.name), o.name); });
  const tracks = json.tracks.flatMap(t => { const [b] = t.name.split('.'); const real = names.get(b); return real ? [new THREE.QuaternionKeyframeTrack(real + '.quaternion', t.times, t.values)] : []; });
  return new THREE.AnimationClip(json.name, json.duration, tracks);
}

// trumpet: a lathe bell on a short lead pipe with valves, built once
function trumpetGeometry() {
  const pts: THREE.Vector2[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(.008 + .003 * t + Math.pow(t, 7) * .065, t * .52)); }
  const body = new THREE.LatheGeometry(pts, 18); body.rotateX(Math.PI / 2); body.translate(0, 0, .02);
  const valves = new THREE.CylinderGeometry(.009, .009, .07, 8); valves.translate(0, -.035, .2);
  const loop = new THREE.TorusGeometry(.045, .006, 6, 18, Math.PI); loop.rotateY(Math.PI / 2); loop.translate(0, -.045, .16);
  return [body, valves, loop];
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _pq = new THREE.Quaternion();
function aim(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3) {
  bone.updateWorldMatrix(true, true); bone.getWorldPosition(_a); child.getWorldPosition(_b);
  _q.setFromUnitVectors(_b.sub(_a).normalize(), dir); bone.getWorldQuaternion(_wq); _wq.premultiply(_q);
  bone.parent!.getWorldQuaternion(_pq); bone.quaternion.copy(_pq.invert().multiply(_wq)); bone.updateWorldMatrix(false, true);
}
const _s = new THREE.Vector3(), _e = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();
/** Two-bone IK in world space: puts the wrist on `target`, the elbow bending towards `pole`. */
function reach(up: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3) {
  up.updateWorldMatrix(true, true); up.getWorldPosition(_s); fore.getWorldPosition(_e); hand.getWorldPosition(_w);
  const a = _s.distanceTo(_e), b = _e.distanceTo(_w); _d.copy(target).sub(_s); const dist = THREE.MathUtils.clamp(_d.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3); _d.normalize();
  _p.copy(pole).sub(_s); _p.addScaledVector(_d, -_p.dot(_d)).normalize();
  const cosA = THREE.MathUtils.clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
  const elbow = _s.clone().addScaledVector(_d, a * cosA).addScaledVector(_p, a * Math.sqrt(1 - cosA * cosA));
  aim(up, fore, elbow.sub(_s).normalize()); fore.getWorldPosition(_e); aim(fore, hand, target.clone().sub(_e).normalize());
}
const D = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

function Man({ spot, gltf, clips, travel, fade }: { spot: CastSpot; gltf: { scene: THREE.Object3D }; clips: Record<Move, ClipJson>; travel: Travel; fade: Fade }) {
  const data = useMemo(() => {
    const root = cloneSkeleton(gltf.scene) as THREE.Group;
    const box = new THREE.Box3().setFromObject(gltf.scene, true); const scale = HEIGHT / Math.max(.01, box.max.y - box.min.y);
    const mats: THREE.Material[] = [];
    root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; m.material = (m.material as THREE.Material).clone(); mats.push(m.material as THREE.Material); } });
    const sadri = spot.jacket !== undefined ? dressSadri(root, SADRI_COLOURS[spot.jacket % SADRI_COLOURS.length]) : null;
    if (sadri) mats.push(sadri.mat);
    const mixer = new THREE.AnimationMixer(root);
    // everyone walks while the baraat moves; the dancers break into their dance whenever it stops
    const walkJson = clips[spot.move.startsWith('walk') ? spot.move : 'walk'], walk = mixer.clipAction(clipFor(walkJson, root));
    const danceJson = spot.move.startsWith('walk') ? null : clips[spot.move], dance = danceJson ? mixer.clipAction(clipFor(danceJson, root)) : null;
    const find = (re: RegExp) => { let f: THREE.Object3D | null = null; root.traverse(o => { if (!f && (o as THREE.Bone).isBone && re.test(baseName(o.name))) f = o; }); return f as THREE.Object3D | null; };
    const bones = { rUp: find(/^RightArm$/), rFore: find(/^RightForeArm$/), rHand: find(/^RightHand$/), lUp: find(/^LeftArm$/), lFore: find(/^LeftForeArm$/), lHand: find(/^LeftHand$/), head: find(/^Head$/) };
    let horn: THREE.Group | null = null;
    if (spot.trumpet) {
      horn = new THREE.Group(); const brass = new THREE.MeshStandardMaterial({ color: '#D8B25A', metalness: .9, roughness: .25 }); mats.push(brass);
      for (const g of trumpetGeometry()) { const m = new THREE.Mesh(g, brass); m.castShadow = true; horn.add(m); }
    }
    return { root, scale, mats, mixer, walk, dance, walkDur: walkJson.duration, danceDur: danceJson?.duration ?? 1, bones, horn, blend: { w: 1 } };
  }, [gltf, clips, spot]);
  const holder = useMemo(() => new THREE.Group(), []);
  // played on commit (not in the memo) so React's dev double-mount, which runs the cleanup once, can't leave it stopped
  useEffect(() => { data.walk.play(); data.dance?.play(); holder.userData.cast = data; return () => { data.mixer.stopAllAction(); }; }, [data, holder]);
  useEffect(() => () => { data.mats.forEach(m => m.dispose()); data.horn?.children.forEach(c => (c as THREE.Mesh).geometry.dispose()); }, [data]);

  const wp = useMemo(() => new THREE.Vector3(), []), q = useMemo(() => new THREE.Quaternion(), []), up = useMemo(() => new THREE.Vector3(), []), fw = useMemo(() => new THREE.Vector3(), []), hp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }, dt) => {
        const f = fade.current; for (const m of data.mats) { m.transparent = f < .999; m.opacity = f; m.depthWrite = f > .95; }
    // keep to the lane inside the narrow palace corridor, like the rest of the procession
    if (holder.parent) { holder.parent.getWorldPosition(wp); const z = wp.z + spot.p[2]; const inside = 1 - THREE.MathUtils.smoothstep(z, -13.2, -9); const lane = Math.min(Math.abs(spot.p[0]), 2.05); holder.position.x = Math.sign(spot.p[0]) * THREE.MathUtils.lerp(Math.abs(spot.p[0]), lane, inside); }
    // the walk is driven by distance travelled, so each step lands where the foot is (no sliding); the dance by the clock
    const wd = data.walkDur, tw = (travel.current.step / 4.2) / STRIDE * wd + spot.phase * wd;
    data.walk.time = ((tw % wd) + wd) % wd;
    if (data.dance) {
      const target = THREE.MathUtils.smoothstep(travel.current.speed, .04, .3);
      data.blend.w = THREE.MathUtils.damp(data.blend.w, target, 6, Math.min(dt, .05));
      const dd = data.danceDur, td = clock.elapsedTime + spot.phase * 2; data.dance.time = ((td % dd) + dd) % dd;
      data.walk.setEffectiveWeight(data.blend.w); data.dance.setEffectiveWeight(1 - data.blend.w);
    }
    data.mixer.update(0);
    const b = data.bones;
    if (data.horn && b.rUp && b.rFore && b.rHand && b.lUp && b.lFore && b.lHand && b.head) {
      holder.getWorldQuaternion(q); // his facing
      // the mouthpiece at the lips, the bell forward and a little down, lifting and swaying with the tune
      const sway = Math.sin(clock.elapsedTime * 2.2 + spot.phase);
      b.head.updateWorldMatrix(true, false); b.head.getWorldPosition(hp); up.set(0, 1, 0);
      fw.set(.04 * sway, -.12 + .06 * sway, 1).normalize().applyQuaternion(q);
      hp.addScaledVector(up, -.1).addScaledVector(fw, .08);
      holder.worldToLocal(data.horn.position.copy(hp));
      const local = fw.clone().applyQuaternion(q.clone().invert()); data.horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), local);
      // hands on the horn: right on the valves, left cradling the lead pipe further out; elbows low and to the side
      const side = new THREE.Vector3(1, 0, 0).applyQuaternion(q); // his left
      const rT = hp.clone().addScaledVector(fw, .2).addScaledVector(up, -.06).addScaledVector(side, -.02), lT = hp.clone().addScaledVector(fw, .3).addScaledVector(up, -.07).addScaledVector(side, .03);
      reach(b.rUp, b.rFore, b.rHand, rT, hp.clone().addScaledVector(up, -.6).addScaledVector(side, -.5));
      reach(b.lUp, b.lFore, b.lHand, lT, hp.clone().addScaledVector(up, -.6).addScaledVector(side, .5));
    }
  });
  return <primitive object={holder} position={spot.p} rotation={[0, Math.PI, 0]}>
    <group scale={data.scale}><primitive object={data.root} /></group>
    {data.horn && <primitive object={data.horn} />}
  </primitive>;
}

export function BaraatCast({ travel, fade, mobile, few = false }: { travel: Travel; fade: Fade; mobile: boolean; few?: boolean }) {
  const kurta = useGLTF('/assets/cast/man-kurta.glb'), kurta2 = useGLTF('/assets/cast/man-kurta-2.glb');
  const raw = useLoader(THREE.FileLoader, MOVES.map(m => `/assets/cast/anim-${m}.json`)) as string[];
  const clips = useMemo(() => Object.fromEntries(MOVES.map((m, i) => [m, JSON.parse(raw[i]) as ClipJson])) as Record<Move, ClipJson>, [raw]);
  const models: Record<Model, { scene: THREE.Object3D }> = { 'man-kurta': kurta, 'man-kurta-2': kurta2 };
  return <group name="baraat-cast">{(few ? CAST_LOW : mobile ? CAST_MOBILE : CAST_DESKTOP).map((s, i) => <Man key={i} spot={s} gltf={models[s.model]} clips={clips} travel={travel} fade={fade} />)}</group>;
}
