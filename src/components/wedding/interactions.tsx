import { soundscape } from './soundscape';
import { WEDDING, COUPLE, MAIN_EVENT, longDate, monthYear, dayNumber, clock, placeOf } from '@/wedding.config';
import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react';
import { motion, useMotionValue, useSpring, useReducedMotion, useScroll, useMotionValueEvent } from 'motion/react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowDown, SpeakerHigh, SpeakerSlash, ShareNetwork, ArrowUpRight } from '@phosphor-icons/react';

export function EnterButton() {
  return <button className="enter-ticket" type="button" onClick={() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) document.getElementById('blessings')?.scrollIntoView();
    else window.scrollBy({ top: window.innerHeight * .7, behavior: 'smooth' });
  }}><span>Join the baraat</span><ArrowDown size={18} aria-hidden="true" /></button>;
}

export function SmoothMotion() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.registerPlugin(ScrollTrigger);
    // phones: the browser bar growing and shrinking while you scroll must not re-measure every scroll animation (that is
    // what made the page jump and the celebrations slide on their own), and touch scrolling stays the phone's own
    ScrollTrigger.config({ ignoreMobileResize: true });
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const lenis = touch ? null : new Lenis({ autoRaf: false, anchors: true, smoothWheel: true, duration: .85, syncTouch: false });
    lenis?.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis?.raf(time * 1000);
    if (lenis) gsap.ticker.add(tick);
    const ctx = gsap.context(() => {
      const reveal = (targets: string | Element[], trigger: string | Element, vars: gsap.TweenVars = {}) =>
        gsap.from(targets, { y: 26, opacity: 0, filter: 'blur(8px)', duration: .9, ease: 'expo.out', stagger: .09, clearProps: 'filter', ...vars, scrollTrigger: { trigger, start: 'top 82%', once: true } });
      // RSVP, hashtag, closing
      reveal('#rsvp > *', '#rsvp');
      reveal('.invite-hashtag > *', '.invite-hashtag');
      reveal('.closing-section > *:not(.signoff)', '.closing-section', { stagger: .08 });
      gsap.fromTo('.signoff span', { clipPath: 'inset(-30% 100% -30% 0%)' }, { clipPath: 'inset(-30% 0% -30% 0%)', duration: 2.2, ease: 'power2.inOut', scrollTrigger: { trigger: '.signoff', start: 'top 85%', once: true } });
      // Gold hairlines draw themselves in
      gsap.utils.toArray<HTMLElement>('.paper-section').forEach(sec => gsap.fromTo(sec, { '--rule': 0 }, { '--rule': 1, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: sec, start: 'top 80%', once: true } }));
      gsap.utils.toArray<HTMLElement>('.ceremony-art').forEach(el => {
        gsap.fromTo(el, { y: 18 }, { y: -18, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 1 } });
      });
    });
    return () => { ctx.revert(); if (lenis) { gsap.ticker.remove(tick); lenis.destroy(); } };
  }, []);
  return null;
}

export function JourneyInteraction({ children }: { children: ReactNode }) {
  const wrapper = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();
  const x = useMotionValue(0), y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 65, damping: 22 });
  const sy = useSpring(y, { stiffness: 65, damping: 22 });
  const { scrollYProgress } = useScroll({ target: wrapper, offset: ['start start', 'end start'] });
  useMotionValueEvent(sx, 'change', v => wrapper.current?.style.setProperty('--look-x', `${v}px`));
  useMotionValueEvent(sy, 'change', v => wrapper.current?.style.setProperty('--look-y', `${v}px`));
  useMotionValueEvent(scrollYProgress, 'change', p => {
    if (!wrapper.current) return;
    const total = wrapper.current.querySelector<HTMLElement>('[data-scroll-scrub-band]')?.offsetHeight ?? 1;
    const progress = Math.min(1, p * wrapper.current.offsetHeight / total);
    if (slider.current && document.activeElement !== slider.current) slider.current.value = String(Math.round(progress * 100));
    if (controls.current) {
      const hidden = p >= .95 || !!reduced;
      controls.current.style.visibility = hidden ? 'hidden' : 'visible';
      controls.current.inert = hidden;
    }
  });
  function look(e: PointerEvent<HTMLDivElement>) {
    if (reduced || e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX / r.width - .5) * 16);
    y.set((e.clientY / window.innerHeight - .5) * 10);
  }
  return <div ref={wrapper} id="entrance" className="palace-journey" onPointerMove={look} onPointerLeave={() => { x.set(0); y.set(0); }}>
    {children}
    <div className="journey-controls" ref={controls}>
      <label htmlFor="journey-position">Palace journey</label>
      <input ref={slider} id="journey-position" type="range" min="0" max="100" defaultValue="0" aria-label="Move the baraat towards the palace" onChange={e => {
        const root = wrapper.current;
        if (!root) return;
        const band = root.querySelector<HTMLElement>('[data-scroll-scrub-band]');
        const start = root.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: start + Number(e.target.value) / 100 * (band?.offsetHeight ?? 1), behavior: 'instant' });
      }} />
      <a href="#blessings">Skip entrance</a>
    </div>
  </div>;
}

export function InvitationTilt({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0), y = useMotionValue(0);
  const rx = useSpring(y, { stiffness: 100, damping: 20 });
  const ry = useSpring(x, { stiffness: 100, damping: 20 });
  return <motion.div className="invitation-tilt" style={{ rotateX: rx, rotateY: ry, transformPerspective: 1400 }} onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
    if (reduce) return;
    const rect = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - rect.left - rect.width / 2) / rect.width * 5);
    y.set(-(e.clientY - rect.top - rect.height / 2) / rect.height * 4);
  }} onPointerLeave={() => { x.set(0); y.set(0); }}>{children}</motion.div>;
}

export function SoundToggle() {
  // the configured track, autoplaying where the browser allows it; see soundscape.ts
  const audio=useRef<HTMLAudioElement>(null),wanted=useRef(true);
  const [playing,setPlaying]=useState(false),[blocked,setBlocked]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    if(audio.current)soundscape.attach(audio.current);
    try{wanted.current=localStorage.getItem('invite-music')!=='off'}catch{}
    const start=async()=>{if(!wanted.current||soundscape.running||document.hidden)return;const ok=await soundscape.start();setPlaying(ok);setBlocked(!ok);if(ok)remove()};
    // autoplay: try as soon as the page loads; browsers that block sound until a first interaction get it on the first tap, click or key
    const gesture=(e:Event)=>{if((e.target as HTMLElement)?.closest?.('.sound-control'))return;void start()};
    const events=['pointerdown','touchend','click','keydown'] as const;
    const remove=()=>events.forEach(n=>document.removeEventListener(n,gesture,true));
    events.forEach(n=>document.addEventListener(n,gesture,true));
    const t=window.setTimeout(()=>{void start()},400);
    const vis=()=>{if(document.hidden){if(soundscape.running){soundscape.stop();setPlaying(false)}}else if(wanted.current)void start()};
    document.addEventListener('visibilitychange',vis);
    return()=>{clearTimeout(t);remove();document.removeEventListener('visibilitychange',vis)};
  },[]);
  if(!WEDDING.music)return null;
  return <div className="sound-control"><audio ref={audio} src={WEDDING.music} preload="auto" loop onError={()=>{setError('Music unavailable')}}/><button aria-label={playing?'Mute music':'Play music'} aria-pressed={playing} onClick={async()=>{setError('');if(soundscape.running){wanted.current=false;soundscape.stop();setPlaying(false);try{localStorage.setItem('invite-music','off')}catch{}}else{wanted.current=true;const ok=await soundscape.start();setPlaying(ok);setBlocked(!ok);try{localStorage.setItem('invite-music','on')}catch{}}}}>{playing?<SpeakerHigh size={20}/>:<SpeakerSlash size={20}/>}<span>{playing?'Music on':blocked?'Tap for music':'Music off'}</span></button>{error&&<span className="sound-error" role="status">{error}</span>}</div>;
}

// Adapted from Magic UI NumberTicker (MIT): spring-driven text updates without
// per-frame React state. Render the actual value on SSR and respect reduced motion.
function WeddingNumber({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const mv = useMotionValue(value);
  const spring = useSpring(mv, { damping: 60, stiffness: 100 });
  const reduce = useReducedMotion();
  useEffect(() => { mv.set(value); if (reduce && ref.current) ref.current.textContent = String(value).padStart(2, '0'); }, [value, mv, reduce]);
  useEffect(() => spring.on('change', latest => { if (!reduce && ref.current) ref.current.textContent = String(Math.round(latest)).padStart(2, '0'); }), [spring, reduce]);
  return <span ref={ref}>{String(value).padStart(2, '0')}</span>;
}

export function Countdown() {
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setDays(Math.max(0, Math.ceil((Date.parse(MAIN_EVENT.start) - Date.now()) / 86400000)));
    update(); const id = window.setInterval(update, 60000); return () => clearInterval(id);
  }, []);
  return <div className="countdown">{days === null ? <><span>{dayNumber(MAIN_EVENT.start)}</span><p>{monthYear(MAIN_EVENT.start)}</p></> : days === 0 ? <p>Our wedding celebration</p> : <><WeddingNumber value={days} /><p>days until our wedding</p></>}</div>;
}

export function ShareInvitation() {
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState('');
  async function share() {
    const url = window.location.origin;
    const data = { title: `${COUPLE} | Wedding Invitation`, text: `${COUPLE} are getting married! Join us on ${longDate(MAIN_EVENT.start)}, ${clock(MAIN_EVENT.start)}, at ${placeOf(MAIN_EVENT)}. ${WEDDING.hashtag}`, url };
    try {
      if (navigator.share) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(url); setMessage('Invitation link copied');
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
      setManual(url); setMessage('Copy your invitation link below');
    }
  }
  return <div className="share-wrap"><button className="share-stamp" onClick={share}><ShareNetwork size={18} /> Share invitation</button><p role="status">{message}</p>{manual && <input readOnly aria-label="Invitation link to copy" value={manual} onFocus={e => e.target.select()} />}</div>;
}

export function MapLink() {
  return <a className="map-route" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(placeOf(MAIN_EVENT))} target="_blank" rel="noopener noreferrer"><span>Open map</span><ArrowUpRight size={26} aria-hidden="true" /></a>;
}
