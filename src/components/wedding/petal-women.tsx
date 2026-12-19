import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import * as THREE from 'three';

/* Women in sarees stand on the palace roof, each with a brass thali of petals, and in turn throw handfuls of rose,
   jasmine and marigold petals down onto the baraat. The petals leave the hand, open out, flutter down and settle.
   The petals are one instanced mesh. */

type Fade = React.RefObject<number>;
type V3 = [number, number, number];
function prng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* where they stand: behind the parapet of the gate (13.2 m) and of the two wings (9.6 m), facing the path */
function spots(mobile: boolean, few = false): { p: V3; turn: number }[] {
  const z = -14.45; const s: { p: V3; turn: number }[] = [];
  for (const x of [-2.4, 2.4]) s.push({ p: [x, 13.2, z], turn: -x * .03 });
  if (few) return s;
  for (const x of mobile ? [-8.1, 8.1] : [-10.6, -8.1, 8.1, 10.6]) s.push({ p: [x, 9.6, z], turn: -x * .045 });
  return s;
}

/* The women: 'Indian Woman in Saree' by Pixel_Monster (Sketchfab Standard licence), a Mixamo-rigged figure with an
   idle animation, web-optimised in public/assets/cast. Her arms are posed on top of the idle each frame: the left holds a
   brass thali of petals at the waist, the right reaches into it and throws forward over the baraat. Directions are in her
   own frame (she faces +z, her right hand is on -x). */
const WOMAN_URL = '/assets/cast/saree-woman.glb', WOMAN_H = 1.62, SRC_H = 3.22;
const D = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
const POSE = { restUp: D(-.15, -.95, .25), restFore: D(.05, -.25, 1), throwUp: D(-.25, .55, .85), throwFore: D(-.15, .85, .5), leftUp: D(.18, -.9, .35), leftFore: D(-.3, -.05, 1) };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _pq = new THREE.Quaternion();
function aim(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3) {
  bone.updateWorldMatrix(true, true); bone.getWorldPosition(_a); child.getWorldPosition(_b);
  _q.setFromUnitVectors(_b.sub(_a).normalize(), dir); bone.getWorldQuaternion(_wq); _wq.premultiply(_q);
  bone.parent!.getWorldQuaternion(_pq); bone.quaternion.copy(_pq.invert().multiply(_wq)); bone.updateWorldMatrix(false, true);
}
const CAP = 720, GRAV = 2.2;
export function PetalWomen({ fade, mobile, few = false }: { fade: Fade; mobile: boolean; few?: boolean }) {
  const places = useMemo(() => spots(mobile, few), [mobile, few]);
  const gltf = useGLTF(WOMAN_URL);
  const women = useMemo(() => places.map((s, i) => {
    const root = cloneSkeleton(gltf.scene) as THREE.Group; root.scale.setScalar(WOMAN_H / SRC_H);
    const find = (re: RegExp) => { let f: THREE.Object3D | null = null; root.traverse(o => { if (!f && (o as THREE.Bone).isBone && re.test(o.name)) f = o; }); return f as unknown as THREE.Object3D; };
    const mats: THREE.Material[] = []; root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; const c = (m.material as THREE.MeshStandardMaterial).clone(); m.material = c; mats.push(c); } });
    const mixer = new THREE.AnimationMixer(root); const act = gltf.animations[0] ? mixer.clipAction(gltf.animations[0]) : null;
    return { root, mixer, act, mats, rUp: find(/^RightArm/), rFore: find(/^RightForeArm_/), rHand: find(/^RightHand_/), lUp: find(/^LeftArm/), lFore: find(/^LeftForeArm_/), lHand: find(/^LeftHand_/), spot: s };
  }), [gltf, places]);
  useEffect(() => { women.forEach((w, i) => { if (w.act) { w.act.play(); w.act.time = i * 1.7; } }); return () => women.forEach(w => w.mixer.stopAllAction()); }, [women]);
  useEffect(() => () => women.forEach(w => w.mats.forEach(m => m.dispose())), [women]);
  const assets = useMemo(() => {
    const petal = new THREE.CircleGeometry(.05, 7); petal.scale(1, .72, 1); { const p = petal.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) ** 2) * 2.4); } petal.computeVertexNormals();
    const petalMat = new THREE.MeshStandardMaterial({ roughness: .55, side: THREE.DoubleSide });
    const brass = new THREE.MeshStandardMaterial({ color: '#C9A45A', metalness: .8, roughness: .3 });
    return { petal, petalMat, brass };
  }, []);
  useEffect(() => () => { assets.petal.dispose(); assets.petalMat.dispose(); assets.brass.dispose(); }, [assets]);
  const thalis = useRef<(THREE.Group | null)[]>([]);
  const petals = useRef<THREE.InstancedMesh>(null);
  const sim = useMemo(() => { const r = prng(23); return { r, n: 0, pos: new Float32Array(CAP * 3), vel: new Float32Array(CAP * 3), life: new Float32Array(CAP).fill(-1), spin: Float32Array.from({ length: CAP }, () => .8 + r() * 2.2), ph: Float32Array.from({ length: CAP }, () => r() * 6.28), released: places.map(() => -1) }; }, [places]);
  useEffect(() => { const m = petals.current; if (!m) return; const c = new THREE.Color(); for (let i = 0; i < CAP; i++) { const k = sim.r(); m.setColorAt(i, c.set(k < .55 ? '#9E1630' : k < .82 ? '#FBF4E6' : '#E8A13A')); } if (m.instanceColor) m.instanceColor.needsUpdate = true; }, [sim]);

  const o = useMemo(() => new THREE.Object3D(), []), hp = useMemo(() => new THREE.Vector3(), []), fwd = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }, rawDt) => {
    const t = clock.elapsedTime, dt = Math.min(rawDt, .05), f = fade.current;
    for (const m of [assets.petalMat, assets.brass]) { m.transparent = f < .999; m.opacity = f; }
    women.forEach((w, i) => {
      for (const m of w.mats) { m.transparent = f < .999; m.opacity = f; }
      w.mixer.update(dt);
      // the throw: reach into the thali, swing forward and up, release at the top, then ease back
      const period = 3.4, u = ((t + i * 1.13) % period) / period;
      const k = u < .22 ? 0 : u < .42 ? Math.sin(((u - .22) / .2) * Math.PI / 2) : u < .55 ? 1 : 1 - (u - .55) / .45;
      const e = k * k * (3 - 2 * k), q = (w.root.parent ?? w.root).getWorldQuaternion(new THREE.Quaternion()); // her facing (the spot's turn), not the model's internal axis fix
      if (w.rUp && w.rFore && w.rHand) { aim(w.rUp, w.rFore, POSE.restUp.clone().lerp(POSE.throwUp, e).normalize().applyQuaternion(q)); aim(w.rFore, w.rHand, POSE.restFore.clone().lerp(POSE.throwFore, e).normalize().applyQuaternion(q)); }
      if (w.lUp && w.lFore && w.lHand) { aim(w.lUp, w.lFore, POSE.leftUp.clone().applyQuaternion(q)); aim(w.lFore, w.lHand, POSE.leftFore.clone().applyQuaternion(q)); }
      const th = thalis.current[i]; if (th && w.lHand) { w.lHand.getWorldPosition(hp); th.position.copy(hp).add(_b.set(0, .02, .05).applyQuaternion(q)); th.quaternion.copy(q); }
      const cycle = Math.floor((t + i * 1.13) / period);
      if (u > .42 && sim.released[i] !== cycle && f > .5 && w.rHand) { sim.released[i] = cycle; w.rHand.getWorldPosition(hp); fwd.set(0, 0, 1).applyQuaternion(q);
        for (let n = 0; n < (mobile ? 18 : 26); n++) { const j = sim.n++ % CAP, r = sim.r; sim.pos.set([hp.x + (r() - .5) * .12, hp.y + (r() - .5) * .1, hp.z + (r() - .5) * .12], j * 3);
          const sp = 1.4 + r() * 1.6; sim.vel.set([fwd.x * sp + (r() - .5) * 1.6, .9 + r() * 1.3, fwd.z * sp + (r() - .5) * .8], j * 3); sim.life[j] = 0; } }
    });
    // petals: thrown out, slowed by the air, then fluttering down; they rest on the ground a moment and fade
    const m = petals.current; if (!m) return;
    for (let j = 0; j < CAP; j++) {
      if (sim.life[j] < 0) { o.position.set(0, -50, 0); o.scale.setScalar(0); o.updateMatrix(); m.setMatrixAt(j, o.matrix); continue; }
      const i3 = j * 3; let x = sim.pos[i3], y = sim.pos[i3 + 1], z = sim.pos[i3 + 2]; let vx = sim.vel[i3], vy = sim.vel[i3 + 1], vz = sim.vel[i3 + 2];
      sim.life[j] += dt; const L = sim.life[j];
      if (y > .03) { vy -= GRAV * dt; const drag = Math.exp(-2.1 * dt); vx *= drag; vz *= drag; vy = Math.max(vy * Math.exp(-.6 * dt), -.95); // flutter at a gentle terminal speed
        x += (vx + Math.sin(t * 1.7 + sim.ph[j]) * .35) * dt; y += vy * dt; z += (vz + Math.cos(t * 1.3 + sim.ph[j]) * .25) * dt; if (y <= .03) { y = .03; sim.life[j] = Math.max(L, 30); } }
      if (L > 34 || L > 60) { sim.life[j] = -1; continue; }
      sim.pos[i3] = x; sim.pos[i3 + 1] = y; sim.pos[i3 + 2] = z; sim.vel[i3] = vx; sim.vel[i3 + 1] = vy; sim.vel[i3 + 2] = vz;
      const sp = sim.spin[j], landed = y <= .031, sc = landed ? Math.max(0, 1 - (L - 30) / 4) : Math.min(1, .3 + L * 3);
      o.position.set(x, y, z); o.rotation.set(landed ? -Math.PI / 2 : Math.sin(t * sp + sim.ph[j]) * 1.3, landed ? sim.ph[j] : t * sp * .7, landed ? 0 : Math.cos(t * sp * .8) * .9); o.scale.setScalar(sc); o.updateMatrix(); m.setMatrixAt(j, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return <group name="petal-women">
    {women.map((w, i) => <group key={i} position={w.spot.p} rotation={[0, w.spot.turn, 0]}><primitive object={w.root} /></group>)}
    {women.map((_, i) => <group key={'t' + i} ref={el => { thalis.current[i] = el; }}>
      <mesh material={assets.brass}><cylinderGeometry args={[.13, .09, .035, 18]} /></mesh>
      {[[0, .03, 0], [.05, .035, .03], [-.05, .03, -.02], [.02, .04, -.05], [-.03, .035, .05]].map((p, j) => <mesh key={j} position={p as V3} material={assets.petalMat}><sphereGeometry args={[.035, 6, 5]} /></mesh>)}
    </group>)}
    <instancedMesh ref={petals} args={[assets.petal, assets.petalMat, CAP]} frustumCulled={false} />
  </group>;
}
