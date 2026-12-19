import { Component,Suspense,lazy,useEffect,useRef,useState,type ReactNode,type PointerEvent } from 'react';
import { useScroll,useMotionValueEvent } from 'motion/react';
import { useGLTF } from '@react-three/drei';
import type { ViewState } from './palace-3d';
import { useGuest } from './guest';
import { WEDDING } from '@/wedding.config';
const Palace3D=lazy(()=>import('./palace-3d'));
class SceneBoundary extends Component<{children:ReactNode},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return {failed:true}}render(){return this.state.failed?<div className="scene-fallback"><p>The detailed 3D scene could not load on this device.</p><a href="#invitation">Open invitation</a></div>:this.props.children}}
export function InteractiveEntrance(){const guest=useGuest();
 const [mounted,setMounted]=useState(false),[ready,setReady]=useState(false),[reduced,setReduced]=useState(false),[active,setActive]=useState(true),[detailRequested,setDetailRequested]=useState(false);
 const section=useRef<HTMLElement>(null),progress=useRef(0),view=useRef<ViewState>({yaw:0,pitch:0}),pointer=useRef<{id:number;x:number;y:number;type:string}|null>(null);
 const {scrollYProgress}=useScroll({target:section,offset:['start start','end end']});
 useMotionValueEvent(scrollYProgress,'change',v=>{progress.current=Math.max(0,Math.min(1,v));section.current?.style.setProperty('--journey',String(v));});
 /* Safari paints its own toolbars (and, on small screens, the strip beside the page with its buttons) in the page's
    colour. While the procession is on screen that colour is the evening sky, so the strip blends into the scene; on the
    paper sections below it goes back to ivory. */
 const tinted=useRef<boolean|null>(null);
 function tint(sky:boolean){if(tinted.current===sky)return;tinted.current=sky;const c=sky?'#E1A27F':'#F4EBDC';document.documentElement.style.backgroundColor=c;document.body.style.backgroundColor=c;document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(m=>m.content=c)}
 useEffect(()=>{const check=()=>{const el=section.current;if(!el)return;const r=el.getBoundingClientRect();tint(r.bottom>window.innerHeight*1.15)};check();window.addEventListener('scroll',check,{passive:true});window.addEventListener('resize',check);return()=>{window.removeEventListener('scroll',check);window.removeEventListener('resize',check);tint(false)}},[]);
 useEffect(()=>{const suffix='-mobile';const phone=window.innerWidth<760;for(const n of ['lamp','rath-v2','mare'])useGLTF.preload((phone?'/assets/models-lite/':'/assets/models-fast-v4/')+n+suffix+'.glb',false,true);for(const n of [...(WEDDING.models.groom?['groom-seated']:[]),'driver-seated'])useGLTF.preload((phone?'/assets/rig-lite/':'/assets/rig-v5/')+n+suffix+'.glb',false,true);setMounted(true);const motion=window.matchMedia('(prefers-reduced-motion: reduce)');setReduced(motion.matches);const update=()=>setReduced(motion.matches);motion.addEventListener('change',update);return()=>motion.removeEventListener('change',update)},[]);
 useEffect(()=>{if(ready)window.dispatchEvent(new Event('invite:scene-ready'))},[ready]);
 /* no automatic upgrade to the full-detail models (about 10 MB more): the opening models are kept for everyone, and only a mouse drag on the scene asks for the detailed ones */
 useEffect(()=>{if(!section.current)return;const observer=new IntersectionObserver(entries=>setActive(entries[0].isIntersecting),{rootMargin:'80px'});observer.observe(section.current);return()=>observer.disconnect()},[]);
 function down(e:PointerEvent<HTMLDivElement>){if(pointer.current||e.button>0)return;pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,type:e.pointerType};e.currentTarget.setPointerCapture(e.pointerId)}
 function move(e:PointerEvent<HTMLDivElement>){const p=pointer.current;if(!p||p.id!==e.pointerId)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(p.type==='touch'&&Math.abs(dy)>Math.abs(dx)*1.15)return;view.current.yaw=Math.max(-1.1,Math.min(1.1,view.current.yaw-dx*.006));if(p.type==='mouse')view.current.pitch=Math.max(-1,Math.min(2,view.current.pitch+dy*.009))}
 function up(e:PointerEvent<HTMLDivElement>){if(pointer.current?.id===e.pointerId)pointer.current=null}
 return <section ref={section} id="entrance" className="detailed-journey" aria-label="Scroll-driven detailed 3D wedding procession">
  <div className="detailed-stage">
   <div className={'detailed-stage-media '+(ready?'is-ready':'')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={()=>{pointer.current=null}}>
    <picture><source media="(max-width: 759px)" srcSet="/assets/placeholder/poster.svg"/><img className="detailed-poster" src="/assets/placeholder/poster.svg" alt="" width="1600" height="1000" fetchPriority="high" decoding="sync"/></picture>
    <SceneBoundary>{mounted&&<Suspense fallback={null}><Palace3D progress={progress} view={view} reduced={reduced} active={active} detailRequested={detailRequested} onReady={()=>setReady(true)}/></Suspense>}</SceneBoundary>
   </div>
   <div className="detailed-stage-fade"/>
   <div className="journey-intro">{guest&&<p className="journey-dear">Hello {guest},</p>}<h1>Join the baraat</h1><p>Scroll towards the palace.<br/>Drag to look around.</p></div>
  </div>
  <article className="journey-blessing" id="blessings" aria-labelledby="blessing-title"><div><p lang="sa" className="devotional shloka">वक्रतुण्ड महाकाय सूर्यकोटि समप्रभ।<br/>निर्विघ्नं कुरु मे देव सर्वकार्येषु सर्वदा॥</p><h2 id="blessing-title">With Ganpati ji’s blessings</h2><p>We begin a lifetime together.<br/>Your presence will make it even more special.</p></div></article>
 </section>
}
