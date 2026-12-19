import {useMemo,useEffect,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {useGLTF,useTexture} from '@react-three/drei';
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js';
import * as THREE from 'three';
import {useModelUrl} from './model-url';
type Vec=[number,number,number];type Travel=React.RefObject<{speed:number;step:number}>;
export function ContactShadows({fade}:{fade:React.RefObject<number>}){const texture=useTexture('/assets/contact-shadow.png');const mat=useMemo(()=>new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,opacity:.7}),[texture]);useEffect(()=>()=>mat.dispose(),[mat]);useFrame(()=>{mat.opacity=.7*fade.current});return <group>{[{p:[0,-.004,1.1],s:[3,5.4]},{p:[0,-.003,-4],s:[1.8,3.2]}].map((v,i)=><mesh key={i} position={v.p as Vec} rotation={[-Math.PI/2,0,0]} material={mat}><planeGeometry args={v.s as [number,number]}/></mesh>)}</group>}
function useNative(name:string,clipFrom?:string){const asset=useGLTF(useModelUrl(name,'/assets/rig-v5'));const donor=useGLTF(useModelUrl(clipFrom??name,'/assets/rig-v5'));const data=useMemo(()=>{const scene=cloneSkeleton(asset.scene) as THREE.Group;const mats:THREE.Material[]=[];scene.traverse(o=>{const mesh=o as THREE.Mesh;if(mesh.isMesh){mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;const m=(Array.isArray(mesh.material)?mesh.material[0]:mesh.material).clone();mesh.material=m;mats.push(m)}});const mixer=new THREE.AnimationMixer(scene);const clip=clipFrom?donor.animations[0].clone():asset.animations[0];if(clipFrom)clip.tracks=clip.tracks.filter(t=>!/\.(position|scale)$/.test(t.name)||/^Hips\.position$/.test(t.name));return {scene,mixer,mats,clip,meta:(clipFrom?donor:asset).parser.json.extras||{}}},[asset,donor,clipFrom]);useEffect(()=>{const action=data.mixer.clipAction(data.clip);action.play();return()=>{action.stop();data.mixer.uncacheAction(data.clip)}},[data]);useEffect(()=>()=>{data.mats.forEach(m=>m.dispose())},[data]);return data}

const _q=new THREE.Quaternion(),_wq=new THREE.Quaternion(),_pq=new THREE.Quaternion();
/* Dhol: the source model's sticks are bent and partly skinned to the forearm, so they are collapsed away and replaced
   by straight wooden sticks (thick dagga in the right hand, thin tilli in the left). Each arm is solved with two-bone IK
   with the elbow kept low and close to the body; the stick tip lands on the measured drum head on every beat. */
const CONTACT={Right:new THREE.Vector3(-.22,.95,.22),Left:new THREE.Vector3(.3,.92,.205)};
const POLE={Right:new THREE.Vector3(-.45,.45,-.3),Left:new THREE.Vector3(.45,.45,-.3)};
const STICK={Right:{len:.3,r:.013,color:'#5E3A1E'},Left:{len:.32,r:.0075,color:'#B98E55'}};
const hidden=new WeakSet<THREE.BufferGeometry>();
type DholArm={arm:THREE.Object3D;fore:THREE.Object3D;hand:THREE.Object3D;fwd:THREE.Vector3;stick:THREE.Mesh|null};
function hideSourceSticks(mesh:THREE.SkinnedMesh){const geo=mesh.geometry;if(hidden.has(geo))return;hidden.add(geo);const bones=mesh.skeleton.bones,pos=geo.getAttribute('position') as THREE.BufferAttribute,si=geo.getAttribute('skinIndex'),sw=geo.getAttribute('skinWeight');const inv=mesh.bindMatrixInverse,v=new THREE.Vector3(),q=new THREE.Vector3();
 for(const side of ['Right','Left']){const hi=bones.findIndex(b=>b.name===side+'Hand'),fi=bones.findIndex(b=>b.name===side+'ForeArm');if(hi<0||fi<0)continue;const bp=(i:number)=>new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert());const H=bp(hi),F=bp(fi),axis=H.clone().sub(F).normalize();const sink=H.clone().applyMatrix4(inv);
  for(let i=0;i<pos.count;i++){let w=0;for(let k=0;k<4;k++){const b=si.getComponent(i,k);if(b===hi||b===fi)w+=sw.getComponent(i,k)}if(w<.5)continue;v.fromBufferAttribute(pos,i).applyMatrix4(mesh.bindMatrix);const along=v.clone().sub(H).dot(axis);if(along<-.14)continue;q.copy(v).sub(H).addScaledVector(axis,-along);if(q.length()>.085||along>.17){pos.setXYZ(i,sink.x,sink.y,sink.z)}}}
 pos.needsUpdate=true;geo.computeBoundingSphere()}
const _S=new THREE.Vector3(),_E0=new THREE.Vector3(),_W0=new THREE.Vector3(),_T=new THREE.Vector3(),_P=new THREE.Vector3(),_dir=new THREE.Vector3(),_E=new THREE.Vector3(),_x=new THREE.Vector3(),_y=new THREE.Vector3();
function rotateBoneToward(bone:THREE.Object3D,from:THREE.Vector3,to:THREE.Vector3){_x.copy(from).normalize();_y.copy(to).normalize();if(_x.dot(_y)>.99999)return;_q.setFromUnitVectors(_x,_y);bone.getWorldQuaternion(_wq);bone.parent!.getWorldQuaternion(_pq);_wq.premultiply(_q);bone.quaternion.copy(_pq.invert().multiply(_wq));bone.updateWorldMatrix(false,true)}
function twoBoneIK(root:THREE.Object3D,a:DholArm,targetLocal:THREE.Vector3,poleLocal:THREE.Vector3){
 a.arm.updateWorldMatrix(true,true);a.arm.getWorldPosition(_S);a.fore.getWorldPosition(_E0);a.hand.getWorldPosition(_W0);
 const la=_S.distanceTo(_E0),lb=_E0.distanceTo(_W0);_T.copy(targetLocal);root.localToWorld(_T);_P.copy(poleLocal);root.localToWorld(_P);
 _dir.copy(_T).sub(_S);const dist=THREE.MathUtils.clamp(_dir.length(),Math.abs(la-lb)+1e-3,la+lb-1e-3);_dir.normalize();
 _P.sub(_S);_P.addScaledVector(_dir,-_P.dot(_dir)).normalize();
 const cosA=THREE.MathUtils.clamp((la*la+dist*dist-lb*lb)/(2*la*dist),-1,1);_E.copy(_S).addScaledVector(_dir,la*cosA).addScaledVector(_P,la*Math.sqrt(1-cosA*cosA));
 rotateBoneToward(a.arm,_E0.clone().sub(_S),_E.clone().sub(_S));
 a.fore.getWorldPosition(_E0);a.hand.getWorldPosition(_W0);rotateBoneToward(a.fore,_W0.clone().sub(_E0),_T.clone().sub(_E0));
}
function useDholArms(scene:THREE.Object3D,enabled:boolean){
 const rig=useMemo(()=>{if(!enabled)return null;let sk:THREE.SkinnedMesh|undefined;scene.traverse(o=>{if((o as THREE.SkinnedMesh).isSkinnedMesh)sk=o as THREE.SkinnedMesh});if(!sk)return null;const mesh=sk;hideSourceSticks(mesh);const bones=mesh.skeleton.bones;const arms:Partial<Record<'Right'|'Left',DholArm>>={};
  for(const side of ['Right','Left'] as const){const get=(n:string)=>bones.find(b=>b.name===side+n);const arm=get('Arm'),fore=get('ForeArm'),hand=get('Hand');if(!arm||!fore||!hand)return null;const hi=bones.indexOf(hand),fi=bones.indexOf(fore);const bp=(i:number)=>new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert());const H=bp(hi),axis=H.clone().sub(bp(fi)).normalize();const fwd=H.clone().addScaledVector(axis,.1).applyMatrix4(mesh.skeleton.boneInverses[hi]);
   arms[side]={arm,fore,hand,fwd,stick:null}}
  return arms as Record<'Right'|'Left',DholArm>},[scene,enabled]);
 // sticks are created at commit time so a discarded render never leaves a stray stick in the scene
 useEffect(()=>{if(!rig)return;for(const side of ['Right','Left'] as const){const spec=STICK[side];const stick=new THREE.Mesh(new THREE.CylinderGeometry(spec.r*.8,spec.r,1,10),new THREE.MeshStandardMaterial({color:spec.color,roughness:.55}));stick.castShadow=true;stick.frustumCulled=false;stick.visible=false;stick.name='dhol-stick-'+side;scene.add(stick);rig[side].stick=stick}
  return()=>{for(const a of Object.values(rig)){if(!a.stick)continue;a.stick.removeFromParent();a.stick.geometry.dispose();(a.stick.material as THREE.Material).dispose();a.stick=null}}},[rig,scene]);
 const tmp=useMemo(()=>({wrist:new THREE.Vector3(),dir:new THREE.Vector3(),grip:new THREE.Vector3(),tip:new THREE.Vector3(),up:new THREE.Vector3(0,1,0),hw:new THREE.Vector3(),fw:new THREE.Vector3()}),[]);
 return (time:number,root:THREE.Object3D,opacity:number)=>{if(!rig)return;const beat=time*2.15;
  // lift curve: quick strike down (tip touches at f=0), then a slower rise and hang
  const lift=(x:number)=>{const f=x-Math.floor(x);return f<.12?f/.12*.25:Math.min(1,.25+(f-.12)/.4*.75)};
  root.updateWorldMatrix(true,true);
  for(const side of ['Right','Left'] as const){const a=rig[side],spec=STICK[side],sign=side==='Right'?-1:1;const l=side==='Right'?lift(beat):lift(beat+.5)*.65;
   tmp.dir.set(sign*(.78-.12*l),.22+.32*l,.58-.06*l).normalize();
   tmp.wrist.copy(CONTACT[side]).addScaledVector(tmp.dir,spec.len+.05+.04*l);
   twoBoneIK(root,a,tmp.wrist,POLE[side]);
   // turn the fist so the stick leaves the hand in line with the forearm, towards the drum head
   a.hand.getWorldPosition(tmp.hw);tmp.fw.copy(a.fwd);a.hand.localToWorld(tmp.fw);tmp.tip.copy(CONTACT[side]);tmp.tip.y+=l*.08;root.localToWorld(tmp.tip);{const from=tmp.fw.sub(tmp.hw).normalize(),to=tmp.tip.clone().sub(tmp.hw).normalize();rotateBoneToward(a.hand,from,from.clone().lerp(to,.5));}
   // straight stick from the fist to the tip, in the character's own space
   a.hand.getWorldPosition(tmp.grip);root.worldToLocal(tmp.grip);tmp.tip.copy(CONTACT[side]);tmp.tip.y+=l*.08;
   tmp.dir.copy(tmp.tip).sub(tmp.grip);const len=tmp.dir.length();tmp.dir.normalize();tmp.grip.addScaledVector(tmp.dir,.04);
   const stick=a.stick;if(!stick)continue;stick.visible=true;stick.position.copy(tmp.grip).addScaledVector(tmp.dir,(len-.04)/2);stick.scale.set(1,len-.04+.05,1);stick.quaternion.setFromUnitVectors(tmp.up,tmp.dir);
   const m=stick.material as THREE.MeshStandardMaterial;m.transparent=opacity<.999;m.opacity=opacity;}
 };
}
export function SeatedRider({name,fade}:{name:'groom'|'driver';fade:React.RefObject<number>}){const data=useNative(name+'-seated');const p=data.meta.seatedPlacement as {time:number;scale:number;yaw:number;offset:Vec};useFrame(({clock})=>{data.mixer.setTime(p.time+(Math.sin(clock.elapsedTime*.55)*.5+.5)*.06);for(const m of data.mats){m.transparent=fade.current<.999;m.opacity=fade.current;m.depthWrite=fade.current>.95}});return <group name={'rider-'+name} position={p.offset} rotation={[0,p.yaw,0]} scale={p.scale}><primitive object={data.scene}/></group>}
export function NativeWalker({name,position,phase=0,travel,fade}:{name:'dhol-player';position:Vec;phase?:number;travel:Travel;fade:React.RefObject<number>}){const data=useNative(name+'-native',undefined);const meta=data.meta.nativeWalk as {start:number;duration:number;speed:number};const scale=1.95/1.7;const arms=useDholArms(data.scene,name==='dhol-player');const holder=useRef<THREE.Group>(null);const wp=useMemo(()=>new THREE.Vector3(),[]);useFrame(({clock})=>{if(holder.current?.parent){holder.current.parent.getWorldPosition(wp);const z=wp.z+position[2];const inside=1-THREE.MathUtils.smoothstep(z,-13.2,-9);const lane=Math.min(Math.abs(position[0]),2.05);holder.current.position.x=Math.sign(position[0])*THREE.MathUtils.lerp(Math.abs(position[0]),lane,inside)}const distance=travel.current.step/4.2;const t=distance/(meta.speed*scale)+phase;data.mixer.setTime(meta.start+((t%meta.duration)+meta.duration)%meta.duration);arms(clock.elapsedTime+phase*.37,data.scene,fade.current);for(const m of data.mats){m.transparent=fade.current<.999;m.opacity=fade.current;m.depthWrite=fade.current>.95}});return <group ref={holder} name={'native-'+name+'-'+position[0]} position={position} rotation={[0,Math.PI,0]} scale={scale}><primitive object={data.scene}/></group>}
export function CarriageSupport({fade}:{fade:React.RefObject<number>}){const group=useRef<THREE.Group>(null);const metal=useMemo(()=>new THREE.MeshStandardMaterial({color:'#977844',roughness:.65,metalness:.35}),[]);const wood=useMemo(()=>new THREE.MeshStandardMaterial({color:'#6C4D32',roughness:.8}),[]);useEffect(()=>()=>{metal.dispose();wood.dispose()},[metal,wood]);useFrame(()=>{for(const m of [metal,wood]){m.transparent=fade.current<.999;m.opacity=fade.current}});return <group ref={group} name="carriage-support">{[0,2.6].map(z=><group key={z}><mesh position={[0,.65,z]} rotation={[0,0,Math.PI/2]} material={metal} castShadow><cylinderGeometry args={[.065,.065,2.72,16]}/></mesh><mesh position={[0,.84,z]} material={wood} castShadow><boxGeometry args={[2.08,.12,.3]}/></mesh>{[-1,1].map(s=><mesh key={s} position={[s*.85,.74,z]} material={metal}><boxGeometry args={[.15,.3,.3]}/></mesh>)}</group>)}<mesh position={[0,.76,1.3]} material={wood} castShadow><boxGeometry args={[.22,.14,2.75]}/></mesh><mesh position={[0,1.02,1.23]} material={wood} receiveShadow><boxGeometry args={[.9,.09,.48]}/></mesh><mesh position={[0,.96,-.97]} material={wood} receiveShadow><boxGeometry args={[1,.09,.47]}/></mesh></group>}
