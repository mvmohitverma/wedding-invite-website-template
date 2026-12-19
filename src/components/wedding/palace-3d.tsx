import { Suspense,useEffect,useMemo,useRef,useState } from 'react';
import { Canvas,useFrame,useThree } from '@react-three/fiber';
import { useGLTF,useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { PalaceKit } from './palace-kit';
import { PetalWomen } from './petal-women';
import { RiggedWalker, RigidWheels, PalaceGarden } from './scene-upgrades';
import { useModelUrl, bakeStaticGeometry, ModelQualityContext } from './model-url';
import { SeatedRider,NativeWalker,CarriageSupport,ContactShadows } from './native-characters';
import { BaraatCast } from './baraat-cast';
import { perfTier } from './perf';
import { WEDDING } from '@/wedding.config';
import { CeremonyUpgrades } from './ceremony-upgrades';
import { FestiveDressing } from './festive-dressing';
import { GardenNature } from './garden-nature';
import { PersonalTouches, RathCrest } from './personal-touches';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

type Vec=[number,number,number];
export type ViewState={yaw:number;pitch:number};
type WorldProps={progress:React.RefObject<number>;view:React.RefObject<ViewState>;reduced:boolean;onReady:()=>void};
const ROOT='/assets/models/';
const IVORY_FOG=new THREE.Color('#F4EBDC'),DUSK_FOG=new THREE.Color('#EFD8C2');
const clamp=THREE.MathUtils.clamp;
const ease=(a:number,b:number,v:number)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};

/* The rath model ships with two loose shaft stubs that droop to the ground, and broken arcs left from its original wheels on both sides. Drop those triangles; shafts and wheels are drawn separately. */
function trimRathFront(scene:THREE.Object3D){scene.updateMatrixWorld(true);const v=new THREE.Vector3();scene.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh||!m.geometry.index)return;const g=m.geometry.clone();const pos=g.getAttribute('position') as THREE.BufferAttribute,idx=g.index!;
 const P:THREE.Vector3[]=[];for(let i=0;i<pos.count;i++)P.push(v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).clone());
 const T=idx.count/3,drop=new Uint8Array(T),cen=(t:number)=>P[idx.getX(t*3)].clone().add(P[idx.getX(t*3+1)]).add(P[idx.getX(t*3+2)]).divideScalar(3);
 // vertex -> triangles, matching vertices by position so seams don't stop the flood
 const key=(p:THREE.Vector3)=>`${Math.round(p.x*500)},${Math.round(p.y*500)},${Math.round(p.z*500)}`;const byPos=new Map<string,number[]>();for(let t=0;t<T;t++)for(let k=0;k<3;k++){const kk=key(P[idx.getX(t*3+k)]);let a=byPos.get(kk);if(!a)byPos.set(kk,a=[]);a.push(t)}
 const queue:number[]=[];for(let t=0;t<T;t++){const c=cen(t),q=P[idx.getX(t*3)];
  if(c.z< -1.7||(Math.abs(q.x)>.95&&c.y<1.45)){drop[t]=1;continue}
  if(c.y<.42&&Math.abs(c.x)>.5){drop[t]=2;queue.push(t)}}
 // grow from the low wheel-arc seeds through connected triangles, but never into the carriage body (above 1.0 m or inboard of 0.5 m)
 while(queue.length){const t=queue.pop()!;for(let k=0;k<3;k++)for(const n of byPos.get(key(P[idx.getX(t*3+k)]))??[]){if(drop[n])continue;const c=cen(n);if(c.y>1.0||Math.abs(c.x)<.5)continue;drop[n]=2;queue.push(n)}}
 const keep:number[]=[];for(let t=0;t<T;t++)if(!drop[t])keep.push(idx.getX(t*3),idx.getX(t*3+1),idx.getX(t*3+2));g.setIndex(keep);m.geometry=g})}
/* The palace model's own corridor walls are rough, shard-like AI geometry. Flatten that same wall: every vertex of the
   corridor block below the overhead arches is pressed onto one plane per side, keeping the palace's own texture.
   Deeper layers keep a tiny depth offset so the front face always wins, and the edit fades out at the block's edges. */
const WALL_X=3.1,PLASTER_UV=[660/2048,744/2048];
function flattenPalaceCorridor(scene:THREE.Object3D,zOffset:number){scene.updateMatrixWorld(true);const v=new THREE.Vector3(),inv=new THREE.Matrix4();
 const ramp=(x:number,a:number,b:number)=>Math.min(1,Math.max(0,(x-a)/(b-a)));
 const meshes:THREE.Mesh[]=[];scene.traverse(o=>{if((o as THREE.Mesh).isMesh)meshes.push(o as THREE.Mesh)});
 meshes.forEach(m=>{const g=m.geometry.clone();const src=g.getAttribute('position') as THREE.BufferAttribute;
  const pos=new THREE.BufferAttribute(new Float32Array(src.count*3),3);inv.copy(m.matrixWorld).invert();
  const srcN=g.getAttribute('normal') as THREE.BufferAttribute|undefined;const nor=new THREE.BufferAttribute(new Float32Array(src.count*3),3);const srcUV=g.getAttribute('uv') as THREE.BufferAttribute|undefined;const uv=srcUV?new THREE.BufferAttribute(new Float32Array(srcUV.count*2),2):null;const n=new THREE.Vector3(),face=new THREE.Vector3();const full=new Uint8Array(src.count);
  for(let i=0;i<src.count;i++){v.fromBufferAttribute(src,i).applyMatrix4(m.matrixWorld);const ax=Math.abs(v.x),z=v.z+zOffset;
   // full strength inside the corridor block; it starts behind the gate portal's face (z -14.3) and stops short of the
   // facade niches at |x| 7, so the portal, the niches and the front facade stay exactly as modelled
   const w=(1-ramp(ax,6.3,6.6))*(1-ramp(v.y,7.7,8.5))*ramp(z,-34.35,-33.9)*(1-ramp(z,-14.8,-14.55))*(ax>2.6?1:0);
   if(srcN)n.fromBufferAttribute(srcN,i).transformDirection(m.matrixWorld);else n.set(0,1,0);
   if(uv&&srcUV){let u=srcUV.getX(i),t=srcUV.getY(i);
    // fully flattened wall: sample the palace texture's own plain warm-ivory plaster patch (around 660,744 px of 2048)
    if(w>.999){full[i]=1;u=PLASTER_UV[0];t=PLASTER_UV[1]}
    uv.setXY(i,u,t)}
   if(w>0){const flat=WALL_X+(ax-WALL_X)*.025;face.set(-Math.sign(v.x),0,0);n.lerp(face,w).normalize();v.x=Math.sign(v.x)*(ax+(flat-ax)*w)}
   v.applyMatrix4(inv);pos.setXYZ(i,v.x,v.y,v.z);n.transformDirection(inv);nor.setXYZ(i,n.x,n.y,n.z)}
  g.userData.originalPosition=src;g.setAttribute('position',pos);g.setAttribute('normal',nor);if(uv)g.setAttribute('uv',uv);
  // the flattened wall becomes its own draw that ignores the jagged shadows cast by the old shards overhead
  const idx=g.index;if(idx&&m.parent){const a:number[]=[],b:number[]=[];for(let t=0;t<idx.count;t+=3){const i0=idx.getX(t),i1=idx.getX(t+1),i2=idx.getX(t+2);if(!(full[i0]&&full[i1]&&full[i2])){
     // triangles straddling the edge of the flattened block get dragged into long slivers (they showed up as beige spikes on
     // the floor by the gate); drop any that grew much longer than they were, the backing sheet covers the gap
     const grow=(p:THREE.BufferAttribute)=>{let m=0;for(const [u,w] of [[i0,i1],[i1,i2],[i2,i0]]){const d=Math.hypot(p.getX(u)-p.getX(w),p.getY(u)-p.getY(w),p.getZ(u)-p.getZ(w));if(d>m)m=d}return m};
     if(grow(pos)>grow(src)*1.6+.02/14)continue;a.push(i0,i1,i2);continue}
    // the model is double-sided and half these triangles are wound away from the corridor (lit as back faces, so dark): turn them all to face in
    const x0=pos.getX(i0),y0=pos.getY(i0),z0=pos.getZ(i0),ux=pos.getX(i1)-x0,uy=pos.getY(i1)-y0,uz=pos.getZ(i1)-z0,vx=pos.getX(i2)-x0,vy=pos.getY(i2)-y0,vz=pos.getZ(i2)-z0;
    const cx=uy*vz-uz*vy;const nx=nor.getX(i0);if(cx*nx<0)b.push(i0,i2,i1);else b.push(i0,i1,i2)}
   const wall=g.clone();wall.setIndex(b);wall.computeBoundingSphere();wall.computeBoundingBox();g.setIndex(a);const wm=new THREE.Mesh(wall,m.material);wm.name='palace-corridor-wall';wm.userData.noShadow=true;wm.position.copy(m.position);wm.quaternion.copy(m.quaternion);wm.scale.copy(m.scale);m.parent.add(wm)}
  g.computeBoundingSphere();g.computeBoundingBox();m.geometry=g})}
function DetailedModel({name,position=[0,0,0],rotation=0,phase=0,walking=false,dancing=false,travel,fade,shadow=false}:{name:string;position?:Vec;rotation?:number;phase?:number;walking?:boolean;dancing?:boolean;travel?:React.RefObject<{speed:number;step:number}>;fade?:React.RefObject<number>;shadow?:boolean}){
 const asset=useGLTF(useModelUrl(name==='rath'?'rath-v2':name));
 const model=useMemo(()=>{const scene=asset.scene.clone(true) as THREE.Group;if(name==='rath')trimRathFront(scene);if(name==='palace')flattenPalaceCorridor(scene,position[2]);const wheels:THREE.Object3D[]=[];scene.traverse(o=>{if(o.userData.wheelCenter)wheels.push(o);const m=o as THREE.Mesh;if(!m.isMesh)return;m.castShadow=shadow&&!m.userData.noShadow;m.receiveShadow=!m.userData.noShadow;const source=Array.isArray(m.material)?m.material:[m.material];const mats=source.map(mat=>{const copy=mat.clone() as THREE.MeshStandardMaterial;copy.roughness=name==='rath'||name==='lamp'?.52:.82;copy.metalness=name==='rath'||name==='lamp'?.13:0;return copy});m.material=Array.isArray(m.material)?mats:mats[0]});for(const wheel of wheels){const parent=wheel.parent;if(!parent)continue;const center=wheel.userData.wheelCenter as Vec;const pivot=new THREE.Group();pivot.position.set(...center);pivot.userData.wheelPivot=true;parent.add(pivot);parent.remove(wheel);wheel.position.sub(pivot.position);pivot.add(wheel)}return scene},[asset.scene,name,shadow]);
 const group=useRef<THREE.Group>(null);
 useEffect(()=>()=>{model.traverse(o=>{const mesh=o as THREE.Mesh;if(mesh.isMesh){const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];mats.forEach(m=>m.dispose())}})},[model]);
 useFrame(({clock})=>{const motion=travel?.current;const moving=motion?.speed??0;const step=(motion?.step??0)+phase;const wave=Math.sin(step);const intensity=walking?moving:0;
  if(group.current){group.current.position.y=position[1]+(walking?Math.abs(wave)*.025*intensity:0);if(dancing){group.current.rotation.y=rotation+Math.sin(clock.elapsedTime*1.8+phase)*.1*intensity;group.current.rotation.z=Math.sin(clock.elapsedTime*2.8+phase)*.045*intensity}}
  model.traverse(o=>{if(o.userData.wheelPivot)o.rotation.x=0;const mesh=o as THREE.Mesh;if(!mesh.isMesh)return;if(mesh.morphTargetInfluences){mesh.morphTargetInfluences[0]=Math.max(0,wave)*intensity;mesh.morphTargetInfluences[1]=Math.max(0,-wave)*intensity}if(fade){const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];for(const mat of mats){mat.transparent=fade.current<.999;mat.opacity=fade.current;mat.depthWrite=fade.current>.95}}});
 });
 return <group ref={group} name={'actor-'+name} position={position} rotation={[0,rotation,0]}><primitive object={model}/></group>;
}

/* Harness that follows the mare's real body: measured once from her mesh, so nothing passes through her.
   Shafts run outside her flanks to the shoulder; traces run along her sides to the rath; reins go from the bit
   along the side of the neck, through the saddle terret, over her back and down to the driver's hands. */
type HorseShape={half:(z:number,y:number)=>number;top:(z:number,x:number)=>number;mouth:THREE.Vector3;saddleZ:number;rumpZ:number};
function measureHorse(mare:THREE.Object3D,space:THREE.Object3D):HorseShape|null{let mesh:THREE.Mesh|undefined;mare.traverse(o=>{if((o as THREE.Mesh).isMesh&&!mesh)mesh=o as THREE.Mesh});if(!mesh)return null;
 space.updateMatrixWorld(true);const inv=space.matrixWorld.clone().invert(),mat=mesh.matrixWorld.clone().premultiply(inv);const pos=mesh.geometry.getAttribute('position');const v=new THREE.Vector3();const P:number[]=[];for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos as THREE.BufferAttribute,i).applyMatrix4(mat);P.push(v.x,v.y,v.z)}
 const half=(z:number,y:number)=>{let m=0;for(let i=0;i<P.length;i+=3)if(Math.abs(P[i+2]-z)<.07&&Math.abs(P[i+1]-y)<.09)m=Math.max(m,Math.abs(P[i]));return m};
 const top=(z:number,x:number)=>{let m=0;for(let i=0;i<P.length;i+=3)if(Math.abs(P[i+2]-z)<.07&&Math.abs(P[i]-x)<.07)m=Math.max(m,P[i+1]);return m};
 let zMin=0;for(let i=0;i<P.length;i+=3)if(P[i+1]>1.6)zMin=Math.min(zMin,P[i+2]);let my=0,n=0;for(let i=0;i<P.length;i+=3)if(P[i+1]>1.6&&P[i+2]<zMin+.12){my+=P[i+1];n++}
 let rumpZ=-99;for(let i=0;i<P.length;i+=3)if(P[i+1]>1.5&&Math.abs(P[i])<.25)rumpZ=Math.max(rumpZ,P[i+2]);
 return {half,top,mouth:new THREE.Vector3(0,n?my/n-.06:2,zMin+.1),saddleZ:-3.9,rumpZ}}
function HorseGear({fade}:{fade:React.RefObject<number>}){
 const root=useRef<THREE.Group>(null);const [shape,setShape]=useState<HorseShape|null>(null);
 useFrame(()=>{if(shape||!root.current?.parent)return;const mare=root.current.parent.getObjectByName('actor-mare');if(mare){const m=measureHorse(mare,root.current.parent);if(m)setShape(m)}});
 const gold=useMemo(()=>new THREE.MeshStandardMaterial({color:'#C9A45A',metalness:.55,roughness:.32}),[]);
 const leather=useMemo(()=>new THREE.MeshStandardMaterial({color:'#3E2518',roughness:.65}),[]);
 useEffect(()=>()=>{gold.dispose();leather.dispose()},[gold,leather]);
 useFrame(()=>{for(const m of [gold,leather]){m.transparent=fade.current<.999;m.opacity=fade.current;m.depthWrite=fade.current>.95}});
 const parts=useMemo(()=>{if(!shape)return null;const H=shape;const out=(z:number,y:number,margin:number,min=.45)=>Math.max(min,H.half(z,y)+margin);const V=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
  return [-1,1].map(s=>{
   const shaftPts=[V(s*.8,.62,-1.66),V(s*.76,.84,-2.15)];for(const z of [-2.6,-3.0,-3.4,-3.9,-4.3,-4.65]){const y=THREE.MathUtils.lerp(1.02,1.36,(-2.6-z)/2.05);shaftPts.push(V(s*out(z,y,.075,.52),y,z))}
   const tracePts=[];for(const z of [-4.85,-4.5,-4.1,-3.6,-3.1,-2.6]){const y=THREE.MathUtils.lerp(1.47,1.08,(z+4.85)/2.25);tracePts.push(V(s*out(z,y,.035,.46),y,z))}tracePts.push(V(s*.78,.8,-2.1),V(s*.76,.66,-1.72));
   const bit=V(s*.09,H.mouth.y,H.mouth.z);const sadY=H.top(H.saddleZ,s*.12)+.08;const reinPts=[bit];
   for(let k=1;k<=6;k++){const t=k/7;const z=THREE.MathUtils.lerp(H.mouth.z,H.saddleZ,t);const y=THREE.MathUtils.lerp(H.mouth.y,sadY,t);reinPts.push(V(s*Math.max(.1,H.half(z,y)+.03),y,z))}
   reinPts.push(V(s*.12,sadY,H.saddleZ));for(const z of [-3.4,-2.9]){reinPts.push(V(s*.12,H.top(z,s*.12)+.06,z))}reinPts.push(V(s*.12,H.top(H.rumpZ-.08,s*.12)+.06,H.rumpZ-.05));
   reinPts.push(V(s===-1?-.17:.08,1.6,-.8));
   const tube=(p:THREE.Vector3[],r:number,seg=48)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p,false,'centripetal'),seg,r,8,false);
   const shaft=tube(shaftPts,.042);return {s,shaft,tip:shaftPts[shaftPts.length-1],trace:tube(tracePts,.02),rein:tube(reinPts,.014,80),terret:V(s*.12,sadY,H.saddleZ)}})},[shape]);
 useEffect(()=>()=>{parts?.forEach(p=>{p.shaft.dispose();p.trace.dispose();p.rein.dispose()})},[parts]);
 return <group ref={root} name="horse-gear">{parts?.map(p=><group key={p.s}>
  <mesh geometry={p.shaft} material={gold} castShadow/><mesh material={gold} position={p.tip}><sphereGeometry args={[.068,16,12]}/></mesh>
  <mesh geometry={p.trace} material={leather}/><mesh geometry={p.rein} material={leather}/>
  <mesh material={gold} position={p.terret} rotation={[0,Math.PI/2,0]}><torusGeometry args={[.035,.009,6,16]}/></mesh>
 </group>)}</group>}
function Procession({journey,reduced,fade,extras,late,mobile,few}:{journey:React.RefObject<number>;reduced:boolean;fade:React.RefObject<number>;extras:boolean;late:boolean;mobile:boolean;few:boolean}){
 const root=useRef<THREE.Group>(null),motion=useRef({speed:0,step:0});
 useFrame((_,dt)=>{if(!root.current)return;const goal=Math.max(-18.9,8-35*ease(0,.78,journey.current)); /* same pace as before, but it halts inside the corridor so the camera can glide over it to Ganpati ji */const before=root.current.position.z;root.current.position.z=goal;const distance=before-goal;const v=Math.abs(distance)/Math.max(dt,.001);motion.current.speed=reduced?0:THREE.MathUtils.damp(motion.current.speed,Math.min(1,v/.75),4,dt);motion.current.step+=distance*4.2;});
 return <group ref={root} position={[0,0,8]}>
  <ContactShadows fade={fade}/>
  <DetailedModel name="rath" shadow fade={fade} travel={motion}/>
  <RigidWheels travel={motion} fade={fade}/>
  <CarriageSupport fade={fade}/>
  <Suspense fallback={null}><RathCrest fade={fade}/></Suspense>
  {WEDDING.models.groom&&<SeatedRider name="groom" fade={fade}/>}
  <SeatedRider name="driver" fade={fade}/>
  <DetailedModel name="mare" position={[0,0,-4]} travel={motion} walking shadow fade={fade}/>
  <HorseGear fade={fade}/>
  {extras&&<Suspense fallback={null}>
  <NativeWalker name="dhol-player" position={[-2.75,0,-3.4]} travel={motion} phase={1.2} fade={fade}/>
  <NativeWalker name="dhol-player" position={[2.75,0,-2.7]} travel={motion} phase={3} fade={fade}/>
  {late&&WEDDING.models.dancers&&<BaraatCast travel={motion} fade={fade} mobile={mobile} few={few}/>}
  </Suspense>}
 </group>;
}

const LAMP_POSITIONS:Vec[]=[...[-1,1].flatMap(side=>[20,14,8,2,-4,-10].map(z=>[side*4.8,0,z] as Vec)),...[-1,1].flatMap(side=>[-19.1,-24,-28.9].map(z=>[side*2.62,0,z] as Vec))];
function Lamps(){const gltf=useGLTF(useModelUrl('lamp'));const ref=useRef<THREE.InstancedMesh>(null);const data=useMemo(()=>{const scene=gltf.scene as THREE.Group;scene.updateMatrixWorld(true);let found:THREE.Mesh|undefined;scene.traverse(o=>{if((o as THREE.Mesh).isMesh&&!found)found=o as THREE.Mesh});const mesh=found!;const material=(Array.isArray(mesh.material)?mesh.material[0]:mesh.material).clone() as THREE.MeshStandardMaterial;material.roughness=.55;material.metalness=.12;material.emissive=new THREE.Color('#5F3917');material.emissiveIntensity=.1;return {geometry:bakeStaticGeometry(mesh),material}},[gltf.scene]);
 useEffect(()=>{if(!ref.current)return;LAMP_POSITIONS.forEach((p,i)=>ref.current!.setMatrixAt(i,new THREE.Matrix4().makeTranslation(...p)));ref.current.instanceMatrix.needsUpdate=true;ref.current.computeBoundingBox();ref.current.computeBoundingSphere();return()=>{data.material.dispose();data.geometry.dispose()}},[data]);
 return <instancedMesh ref={ref} args={[data.geometry,data.material,LAMP_POSITIONS.length]} receiveShadow/>;
}
/* The flattened corridor wall had a few gaps where the old shards never covered; one plaster sheet right behind it
   (same plain ivory as the palace texture's plaster) closes them. */
function CorridorBacking({fade}:{fade:React.RefObject<number>}){const mat=useMemo(()=>new THREE.MeshStandardMaterial({color:'#F2E2CC',roughness:.82,side:THREE.DoubleSide}),[]);useEffect(()=>()=>mat.dispose(),[mat]);
 useFrame(()=>{mat.transparent=fade.current<.999;mat.opacity=fade.current;mat.depthWrite=fade.current>.95});
 return <>{[-1,1].map(s=><mesh key={s} material={mat} position={[s*(WALL_X+.06),4,-24.45]} rotation={[0,-s*Math.PI/2,0]}><planeGeometry args={[19.6,8]}/></mesh>)}</>}
function Ground(){const paving=useTexture('/assets/palace-paving.webp');const texture=useMemo(()=>{const t=paving.clone();t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,20);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;t.needsUpdate=true;return t},[paving]);useEffect(()=>()=>texture.dispose(),[texture]);return <>
 <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.04,-12]} receiveShadow><planeGeometry args={[160,160]}/><meshStandardMaterial color="#93A86F" roughness={1}/></mesh>
 <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.03,-38]} receiveShadow><planeGeometry args={[30,22]}/><meshStandardMaterial color="#E8DDCB" roughness={1}/></mesh>
 <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.015,-12]} receiveShadow><planeGeometry args={[9,64]}/><meshStandardMaterial map={texture} roughness={.9} bumpMap={texture} bumpScale={.025}/></mesh>
 </>}
function World({progress,view,reduced,onReady}:WorldProps){const {camera,size,scene,gl}=useThree();const [extras,setExtras]=useState(false);const ready=useRef(false),worldGroup=useRef<THREE.Group>(null),sanctumFloor=useRef<THREE.Mesh>(null),pedestal=useRef<THREE.Mesh>(null),worldGroup2=useRef<THREE.Group>(null),caravanGroup=useRef<THREE.Group>(null),worldFade=useRef(1),caravanFade=useRef(1),reveal=useRef(0);const look=useRef(new THREE.Vector3(0,3,-3));const journey=useRef(0),journeyV=useRef(0);const desired=useRef(new THREE.Vector3());const target=useRef(new THREE.Vector3());
 useEffect(()=>{const timer=setTimeout(()=>setExtras(true),350);return()=>clearTimeout(timer)},[]);
 // the second wave (the women on the roof, the baraatis and band) arrives once the first is built and the browser is idle,
 // so the two heavy batches never land in the same moment and the opening stays smooth
 const tier=useMemo(perfTier,[]);const few=tier==='low';const [late,setLate]=useState(false);
 useEffect(()=>{if(!extras)return;let idle=0;const w=window as Window&{requestIdleCallback?:(cb:()=>void,o?:{timeout:number})=>number;cancelIdleCallback?:(id:number)=>void};const t=window.setTimeout(()=>{idle=w.requestIdleCallback?w.requestIdleCallback(()=>setLate(true),{timeout:2500}):window.setTimeout(()=>setLate(true),0)},tier==='high'?900:1600);return()=>{clearTimeout(t);if(idle&&w.cancelIdleCallback)w.cancelIdleCallback(idle)}},[extras,tier]);
 // soft studio reflections so gold reads as metal and the peacocks' plumage catches light
 useEffect(()=>{const pm=new THREE.PMREMGenerator(gl);const env=pm.fromScene(new RoomEnvironment(),.04).texture;scene.environment=env;(scene as any).environmentIntensity=.45;return()=>{scene.environment=null;env.dispose();pm.dispose()}},[gl,scene]);
 useEffect(()=>{if(new URLSearchParams(window.location.search).get('qa')!=='1')return;const debug={scene,camera,progress,view,THREE,freezeCamera:false,gl};(window as any).__weddingDebug=debug;(debug as any).journey=journey;return()=>{if((window as any).__weddingDebug===debug)delete (window as any).__weddingDebug}},[scene,camera,progress,view]);
 useFrame((_,dt)=>{
  /* One smoothed, speed-limited journey drives the camera and the baraat together, so a scroll flick becomes a steady roll instead of a lurch-and-brake. */
  {const raw=progress.current,diff=raw-journey.current;if(reduced){journey.current=raw;journeyV.current=0}else{const maxV=.06+Math.max(0,Math.abs(diff)-.1)*1.4;const want=clamp(diff*2.2,-maxV,maxV);journeyV.current=THREE.MathUtils.damp(journeyV.current,want,3,Math.min(dt,.05));if(journeyV.current*diff<0)journeyV.current=0;let next=journey.current+journeyV.current*Math.min(dt,.05);if((next-raw)*diff>0){next=raw;journeyV.current=0}journey.current=clamp(next,0,1)}}
  const p=journey.current;let cx,cy,cz,tx,ty,tz;if(p<.48){const q=ease(0,.48,p);cx=12-9.4*q;cy=7-1.6*q;cz=18-25*q;tx=0;ty=2.5;tz=1-17*q}else if(p<.8){const q=ease(.48,.8,p);cx=2.6-.6*q;cy=5.25;cz=-7-16*q;tx=0;ty=2.6;tz=-16-20*q}else{/* one unbroken glide over the halted baraat to Ganpati ji: he stays in view the whole way and comes to rest in the
     upper frame, leaving room for the blessing beneath */const q=ease(.8,1,p);cx=2*(1-q);cy=5.25-1.55*q;cz=-23-4.4*q;tx=0;ty=2.6-1.75*q;tz=-36-3*q}
  const mobile=size.width<760;if(mobile&&p<.48){const q=ease(0,.48,p);tx-=2.2*(1-q);tz+=1.2*(1-q)}let ox=cx-tx,oz=cz-tz;const yaw=view.current.yaw;const c=Math.cos(yaw),s=Math.sin(yaw);const distanceScale=mobile?1.26:1;desired.current.set(tx+(ox*c+oz*s)*distanceScale,cy+view.current.pitch+(mobile?1.25:0),tz+(-ox*s+oz*c)*distanceScale);target.current.set(tx,ty,tz);
  if(desired.current.z< -11&&desired.current.z> -35){desired.current.x=clamp(desired.current.x,-2.6,2.6);desired.current.y=Math.min(desired.current.y,5.25)}
  const k=reduced?1:1-Math.exp(-5*dt);if(!(window as any).__weddingDebug?.freezeCamera){camera.position.lerp(desired.current,k);look.current.lerp(target.current,k);camera.lookAt(look.current)}if(camera instanceof THREE.PerspectiveCamera){const fov=mobile?49:42;if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}}
  /* The palace and garden melt into ivory around Ganpati ji, who never fades. Faded-out groups are hidden outright so
     they cast no stray shadows; the baraat has halted behind the camera, so it never needs to fade at all. */
  worldFade.current=1-ease(.86,.99,p);reveal.current=ease(.78,.98,p);caravanFade.current=1;
  {const on=worldFade.current>.01;for(const g of [worldGroup.current,worldGroup2.current])if(g&&g.visible!==on)g.visible=on;if(sanctumFloor.current)sanctumFloor.current.visible=p>.8}
  if(scene.fog instanceof THREE.Fog){scene.fog.color.lerpColors(IVORY_FOG,DUSK_FOG,worldFade.current);scene.fog.near=THREE.MathUtils.lerp(45,14,ease(.8,1,p));scene.fog.far=THREE.MathUtils.lerp(110,26,ease(.8,1,p))}
  if(!ready.current){ready.current=true;requestAnimationFrame(onReady)}
 });
 return <>
 <color attach="background" args={['#F4EBDC']}/><fog attach="fog" args={['#EFD8C2',45,110]}/>
 <ambientLight intensity={.32}/><hemisphereLight args={['#FFE6CC','#7A5E4A',.8]}/><directionalLight position={[-20,13,15]} intensity={3.1} color="#FFCD96" castShadow shadow-mapSize={size.width<760?[1024,1024]:[2048,2048]} shadow-camera-left={-22} shadow-camera-right={22} shadow-camera-top={24} shadow-camera-bottom={-24} shadow-normalBias={.035}/>
 <Ground/>{/* sanctum floor: shown only after the dissolve, wide enough that its far edge melts into the fog instead of drawing a horizon */}
 <mesh ref={sanctumFloor} visible={false} rotation={[-Math.PI/2,0,0]} position={[0,-.025,-60]} receiveShadow><planeGeometry args={[140,80]}/><meshStandardMaterial color="#E8DDCB" roughness={1}/></mesh><group ref={worldGroup}>{extras&&<Suspense fallback={null}><PalaceGarden fade={worldFade} peacocks={!few}/></Suspense>}<PalaceKit fade={worldFade} mobile={size.width<760}/>{late&&WEDDING.models.petalWomen&&<Suspense fallback={null}><PetalWomen fade={worldFade} mobile={size.width<760} few={few}/></Suspense>}<Lamps/></group><group ref={caravanGroup}><Procession journey={journey} reduced={reduced} fade={caravanFade} extras={extras} late={late} mobile={size.width<760} few={few}/></group>
 {extras&&<Suspense fallback={null}><DetailedModel name="ganpati" position={[0,.45,-39]} shadow/></Suspense>}
 <group ref={worldGroup2}>{extras&&<Suspense fallback={null}><GardenNature fade={worldFade} mobile={size.width<760}/></Suspense>}
 {extras&&<PersonalTouches fade={worldFade}/>}
 {extras&&<FestiveDressing worldFade={worldFade} mobile={size.width<760}/>}</group>
 {extras&&<CeremonyUpgrades worldFade={worldFade} reveal={reveal} mobile={size.width<760} few={few}/>}
 <DetailedModel name="lamp" position={[-2.15,0,-38]}/><DetailedModel name="lamp" position={[2.15,0,-38]}/>
 <mesh ref={pedestal} position={[0,.2,-39]} receiveShadow><cylinderGeometry args={[1.55,1.65,.4,64]}/><meshStandardMaterial color="#B6975C" roughness={.7} metalness={.18}/></mesh>
 <pointLight position={[-2,1.6,-37.5]} color="#FFD197" intensity={9} distance={8}/><pointLight position={[2,1.6,-37.5]} color="#FFD197" intensity={9} distance={8}/>
 </>;
}
/* Phones (any touch screen, portrait or landscape): the scene is drawn at 30 frames a second instead of 60, at a lower
   pixel ratio and without real-time shadows (the soft contact shadows stay). That roughly quarters the GPU work, which is
   what made phones run hot. */
const isPhone=()=>typeof window!=='undefined'&&(window.innerWidth<760||window.matchMedia('(pointer: coarse)').matches);
function FrameCap({fps}:{fps:number}){const invalidate=useThree(s=>s.invalidate);useEffect(()=>{let raf=0,last=0;const step=(t:number)=>{if(t-last>=1000/fps-2){last=t;invalidate()}raf=requestAnimationFrame(step)};raf=requestAnimationFrame(step);return()=>cancelAnimationFrame(raf)},[fps,invalidate]);return null}
export default function Palace3D({progress,view,reduced,active,onReady,detailRequested=false}:WorldProps&{active:boolean;detailRequested?:boolean}){const phone=useMemo(isPhone,[]);const tier=useMemo(perfTier,[]);const fps=tier==='low'?24:phone||tier==='mid'?30:0;return <Canvas shadows={tier==='high'} frameloop={!active?'never':fps?'demand':'always'} dpr={tier==='low'?1:phone?[1,1.25]:[1,1.5]} camera={{position:[12,7,18],fov:42,near:.1,far:180}} gl={{antialias:true,alpha:false,powerPreference:'high-performance'}}>{fps>0&&active&&<FrameCap fps={fps}/>}<ModelQualityContext.Provider value={detailRequested}><Suspense fallback={null}><World progress={progress} view={view} reduced={reduced} onReady={onReady}/></Suspense></ModelQualityContext.Provider></Canvas>}
