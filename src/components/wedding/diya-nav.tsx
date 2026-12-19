import { useEffect, useState } from 'react';
import { WEDDING } from '@/wedding.config';

/* The invitation's menu as a row of brass diyas on a gold thread. As the reader scrolls, the diya of every chapter
   they have reached is lit and the thread glows up to it; the chapter they are in flickers a little brighter.
   Tapping a diya goes to that chapter. */

const STOPS = [
  { id: 'celebrations', label: 'Celebrations', short: 'Events' },
  { id: 'venue', label: 'Venue', short: 'Venue' },
  { id: 'rsvp', label: 'RSVP', short: 'RSVP' },
  { id: 'save-date', label: 'Save the date', short: 'Date' },
];

function Diya({ i }: { i: number }) {
  return <svg className="dn-diya" viewBox="0 0 48 44" aria-hidden="true">
    <defs>
      <radialGradient id={'dn-glow-' + i} cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#FFD58A" stopOpacity=".9" /><stop offset="1" stopColor="#FFD58A" stopOpacity="0" /></radialGradient>
      <linearGradient id={'dn-flame-' + i} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#E3612B" /><stop offset=".45" stopColor="#FFB347" /><stop offset="1" stopColor="#FFF6D0" /></linearGradient>
      <linearGradient id={'dn-brass-' + i} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E9C77B" /><stop offset=".55" stopColor="#B88C3E" /><stop offset="1" stopColor="#7E5A22" /></linearGradient>
    </defs>
    <circle className="dn-glow" cx="24" cy="18" r="17" fill={`url(#dn-glow-${i})`} />
    <g className="dn-flame"><path d="M24 27 C18.5 21 21 14 24 6 C27 14 29.5 21 24 27Z" fill={`url(#dn-flame-${i})`} /><path d="M24 26 C22 23 22.6 19.5 24 16 C25.4 19.5 26 23 24 26Z" fill="#FFF8E2" /></g>
    <path d="M6 28 Q24 44 42 28 Q36 26 30 26.5 L27 24.5 L21 24.5 L18 26.5 Q12 26 6 28Z" fill={`url(#dn-brass-${i})`} />
    <path d="M9 28.5 Q24 34 39 28.5" stroke="rgba(255,240,200,.55)" strokeWidth="1" fill="none" />
  </svg>;
}

export function DiyaNav() {
  const [active, setActive] = useState(-1);
  useEffect(() => {
    let raf = 0;
    const measure = () => { raf = 0; const line = window.innerHeight * .45; let a = -1;
      STOPS.forEach((s, i) => { const el = document.getElementById(s.id); if (el && el.getBoundingClientRect().top <= line) a = i; });
      setActive(a); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure(); window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);
  const fill = active < 0 ? 0 : (active / (STOPS.length - 1)) * 100;
  return <nav className="diya-nav" aria-label="Wedding invitation">
    <a className="dn-mark" href="#invitation">{WEDDING.hashtag}</a>
    <ol className="dn-rail" style={{ '--dn-fill': fill / 100 } as React.CSSProperties}>
      {STOPS.map((s, i) => <li key={s.id} className={(i <= active ? 'is-lit' : '') + (i === active ? ' is-here' : '')} style={{ '--i': i } as React.CSSProperties}>
        <a href={'#' + s.id} aria-current={i === active ? 'location' : undefined}><Diya i={i} /><span className="dn-label"><span className="dn-long">{s.label}</span><span className="dn-short">{s.short}</span></span></a>
      </li>)}
    </ol>
  </nav>;
}
