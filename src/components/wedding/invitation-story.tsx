import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGuest } from './guest';
import { WEDDING, COUPLE, MAIN_EVENT, calendarRange, clock, dayNumber, longDate, monthYear, placeOf, shortDate, venueOf, type WeddingEvent } from '@/wedding.config';

/* The invitation below the 3D baraat, told as a scroll story. The opening plays by itself on arrival; the
   celebrations pin and scrub with the scroll. With reduced motion the
   stages un-pin and everything is simply shown. */

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function useScrub(build: (root: HTMLElement) => void) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = ref.current; if (!root || reduced()) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => build(root), root);
    return () => ctx.revert();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

const gcal = (e: WeddingEvent) => `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${e.title} · ${COUPLE}`)}&dates=${calendarRange(e)}&ctz=${encodeURIComponent(WEDDING.timezone)}&location=${encodeURIComponent(placeOf(e))}&details=${encodeURIComponent(WEDDING.hashtag)}`;
const mapLink = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

/* ---------------- 1. Invitation: the arch draws itself, the portrait rises, the names are written ---------------- */
export function StoryInvitation() {
  const guest = useGuest();
  const ref = useScrub(root => {
    const path = root.querySelector<SVGPathElement>('.ps-arch-line path');
    // the gold line follows the photo's round top exactly, 10px outside it, drawn in real pixels so it never distorts
    const svg = path?.ownerSVGElement;
    const fit = () => { if (!svg || !path) return; const b = svg.getBoundingClientRect(); const w = b.width, h = b.height; if (!w || !h) return; const g = 4, r = (w - 2 * g) / 2;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`); path.setAttribute('d', `M${g} ${h} V${g + r} A${r} ${r} 0 0 1 ${w - g} ${g + r} V${h}`); };
    fit(); const ro = new ResizeObserver(() => { const done = Number(gsap.getProperty(path!, 'strokeDashoffset')) === 0; fit(); const l = path!.getTotalLength(); gsap.set(path!, { strokeDasharray: l, strokeDashoffset: done ? 0 : l }); }); if (svg) ro.observe(svg);
    const len = path?.getTotalLength() ?? 2000;
    gsap.set('.ps-arch-line path', { strokeDasharray: len, strokeDashoffset: len });
    // plays by itself, once, as soon as the invitation comes into view: no long scroll needed
    const tl = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
    tl.to('.ps-arch-line path', { strokeDashoffset: 0, duration: 1.3, ease: 'power2.inOut' }, 0)
      .fromTo('.ps-invite .ps-kicker', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: .7 }, .1)
      .fromTo('.ps-arch-photo', { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.1, ease: 'power3.inOut' }, .25)
      .fromTo('.ps-arch-photo img', { scale: 1.18 }, { scale: 1, duration: 1.8 }, .25)
      .fromTo('.ps-name-a', { clipPath: 'inset(-40% 120% -40% -25%)' }, { clipPath: 'inset(-40% -25% -40% -25%)', duration: .8, ease: 'power2.inOut', clearProps: 'clipPath' }, .9)
      .fromTo('.ps-amp', { autoAlpha: 0, scale: .6 }, { autoAlpha: 1, scale: 1, duration: .5, ease: 'back.out(2)' }, 1.45)
      .fromTo('.ps-name-b', { clipPath: 'inset(-40% 120% -40% -25%)' }, { clipPath: 'inset(-40% -25% -40% -25%)', duration: .8, ease: 'power2.inOut', clearProps: 'clipPath' }, 1.55)
      .fromTo('.ps-invite-line', { autoAlpha: 0, y: 16, filter: 'blur(6px)' }, { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: .8 }, 2.1)
      .fromTo('.ps-dateline > *', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, stagger: .08, duration: .7 }, 2.3);
    ScrollTrigger.create({ trigger: root, start: 'top 70%', once: true, onEnter: () => tl.play() });
  });
  return <section ref={ref} className="ps-invite" id="invitation" aria-labelledby="ps-names">
    <div className="ps-stage">
      <p className="ps-kicker">Together with our families</p>
      <div className="ps-invite-grid">
        <span className="ps-name ps-name-a" aria-hidden="true">{WEDDING.groom}</span>
        <div className="ps-arch">
          <svg className="ps-arch-line" viewBox="0 0 400 640" preserveAspectRatio="none" aria-hidden="true"><path d="M14 638 V236 C14 112 104 22 200 10 C296 22 386 112 386 236 V638" /></svg>
          <div className="ps-arch-photo"><img src={WEDDING.art.couple} alt={'Illustration of '+COUPLE} width="941" height="1672" loading="lazy" decoding="async" /></div><span className="ps-amp ps-amp-seal" aria-hidden="true">&amp;</span>
        </div>
        <span className="ps-name ps-name-b" aria-hidden="true">{WEDDING.bride}</span>
      </div>
      <h2 id="ps-names" className="ps-names-mobile"><span className="ps-name ps-name-a">{WEDDING.groom}</span> <span className="ps-amp">&amp;</span> <span className="ps-name ps-name-b">{WEDDING.bride}</span></h2>
      <p className="ps-invite-line">joyfully invite {guest ? <em className="ps-guest">{guest}</em> : 'you'} to celebrate our wedding</p>
      <p className="ps-dateline"><time dateTime={MAIN_EVENT.start.slice(0,10)}>{longDate(MAIN_EVENT.start)}</time><i aria-hidden="true" /><time dateTime={MAIN_EVENT.start}>{clock(MAIN_EVENT.start)}</time><i aria-hidden="true" /><span>{placeOf(MAIN_EVENT)}</span></p>
    </div>
  </section>;
}

/* ---------------- 2. Celebrations: three full-screen occasions sliding past ---------------- */
const EVENTS = WEDDING.events;
export function StoryCelebrations() {
  const [active, setActive] = useState(0);
  const ref = useScrub(root => {
    const track = root.querySelector<HTMLElement>('.ps-track')!;
    const panels = gsap.utils.toArray<HTMLElement>('.ps-event', root);
    // one paused reveal per panel; the horizontal ride below decides how far each one has played
    const reveals = panels.map(panel => gsap.timeline({ paused: true, defaults: { ease: 'power2.out' } })
      .fromTo(panel.querySelectorAll('.ps-event-body > *'), { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, stagger: .08, duration: .5 }, 0)
      .fromTo(panel.querySelectorAll('.ps-event-arch'), { autoAlpha: 0, y: 40, clipPath: 'inset(30% 0% 0% 0% round 999px 999px 0 0)' }, { autoAlpha: 1, y: 0, clipPath: 'inset(0% 0% 0% 0% round 999px 999px 0 0)', duration: .7 }, .05)
      .fromTo(panel.querySelectorAll('.ps-event-photo'), { scale: 1.15 }, { scale: 1, duration: .9 }, .05));
    const nums = panels.map(p => p.querySelector('.ps-event-num'));
    const n = panels.length - 1;
    const apply = (progress: number) => {
      setActive(Math.min(n, Math.round(progress * n)));
      panels.forEach((_, i) => {
        const local = progress * n - i; // 0 when panel i is centred, -1 one panel before, +1 one after
        reveals[i].progress(gsap.utils.clamp(0, 1, (local + .8) / .55));
        gsap.set(nums[i], { xPercent: -local * 22 });
      });
    };
    // follow the smoothed tween (not the raw scroll) so text and panels move as one
    gsap.to(track, { x: () => -(track.scrollWidth - window.innerWidth), ease: 'none', onUpdate() { apply(this.progress()); }, scrollTrigger: { trigger: root, start: () => `top+=${window.innerHeight * .3} top`, end: () => `bottom-=${window.innerHeight * .3} bottom`, scrub: .6, invalidateOnRefresh: true } });
    apply(0);
  });
  return <section ref={ref} className="ps-celebrations" id="celebrations" aria-labelledby="ps-cel-title">
    <div className="ps-stage ps-stage-flush">
      <h2 id="ps-cel-title" className="ps-sr">The celebrations</h2>
      <div className="ps-track">
        {EVENTS.map(e => <article key={e.key} className={'ps-event ps-' + e.key} aria-labelledby={'ps-ev-' + e.key}>
          <span className="ps-event-num" aria-hidden="true">{dayNumber(e.start)}</span>
          <div className="ps-event-body">
            <p className="ps-kicker">{e.dayLabel}</p>
            <h3 id={'ps-ev-' + e.key} className="ps-event-title">{e.title}</h3>
            <p className="ps-event-date"><time dateTime={e.start}>{dayNumber(e.start)} {monthYear(e.start)}</time><i aria-hidden="true" /><span>{clock(e.start)}{e.timeNote ? ' · ' + e.timeNote : ''}</span></p>
            <p className="ps-event-line">{e.line[0]}<br />{e.line[1]}</p>
            <p className="ps-event-place">{placeOf(e)}</p>
            <p className="ps-event-actions"><a href={gcal(e)} target="_blank" rel="noopener noreferrer">Add to calendar</a><a href={mapLink(venueOf(e).mapQuery)} target="_blank" rel="noopener noreferrer">Directions</a></p>
          </div>
          <div className="ps-event-arch has-photo"><img className="ps-event-photo" src={e.photo} alt={e.alt} width="800" height="1000" loading="lazy" decoding="async" />{Array.from({ length: 9 }, (_, i) => <i key={i} className="ps-petal" aria-hidden="true" style={{ '--i': i } as CSSProperties} />)}</div>
        </article>)}
      </div>
      <ol className="ps-progress" aria-hidden="true">{EVENTS.map((e, i) => <li key={e.key} className={i === active ? 'is-on' : ''}>{e.title}</li>)}</ol>
      <p className="ps-ist">{WEDDING.timezoneNote}</p>
    </div>
  </section>;
}

/* ---------------- 3. Venues: photograph / line illustration, live map on request ---------------- */
function Directions({ query, title }: { query: string; title: string }) {
  return <a className="ps-directions" href={mapLink(query)} target="_blank" rel="noopener noreferrer" aria-label={'Directions to ' + title + ' in Google Maps'}>
    <span className="ps-map-pin" aria-hidden="true" /><span>Get directions</span><span aria-hidden="true">↗</span>
  </a>;
}
export function StoryVenues() {
  const ref = useScrub(root => {
    gsap.utils.toArray<HTMLElement>('.ps-venue').forEach((card, i) => {
      gsap.fromTo(card.querySelector('.ps-venue-frame'), { clipPath: 'inset(18% 10% 0% 10% round 999px 999px 0 0)' }, { clipPath: 'inset(0% 0% 0% 0% round 999px 999px 0 0)', ease: 'none', scrollTrigger: { trigger: card, start: 'top 90%', end: 'top 35%', scrub: .6 } });
      gsap.fromTo(card.querySelector('.ps-venue-frame > *'), { scale: 1.15 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: card, start: 'top bottom', end: 'bottom top', scrub: .6 } });
      gsap.fromTo(card.querySelectorAll('.ps-venue-copy > *'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, stagger: .07, duration: .8, ease: 'expo.out', delay: i * .08, scrollTrigger: { trigger: card, start: 'top 70%', once: true } });
    });
    gsap.fromTo('.ps-venues-head > *', { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, stagger: .08, duration: .9, ease: 'expo.out', scrollTrigger: { trigger: root, start: 'top 75%', once: true } });
  });
  return <section ref={ref} className="ps-venues" id="venue" aria-labelledby="ps-venue-title">
    <div className="ps-venues-head"><p className="ps-kicker">Where we celebrate</p><h2 id="ps-venue-title">Where to find us.</h2></div>
    <div className="ps-venue-grid">
      {Object.entries(WEDDING.venues).map(([id, v]) => { const first = EVENTS.find(e => e.venue === id); return <article key={id} className="ps-venue">
        <div className="ps-venue-frame"><img src={v.photo} alt={v.name} width="900" height="1120" loading="lazy" decoding="async" /></div>
        <div className="ps-venue-copy"><p className="ps-kicker">{v.heading}{first ? ' · ' + shortDate(first.start) : ''}</p><h3>{v.name}</h3><p className="ps-venue-city">{v.area}, {v.city}</p><Directions query={v.mapQuery} title={v.name} /></div>
      </article>; })}
    </div>
  </section>;
}

/* ---------------- 4. Countdown: live digits that roll ---------------- */
const WEDDING_AT = Date.parse(MAIN_EVENT.start);
function split(ms: number) { let s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; return [d, h, Math.floor(s / 60), s % 60]; }
export function StoryCountdown() {
  const [parts, setParts] = useState<number[] | null>(null);
  useEffect(() => { const tick = () => setParts(split(WEDDING_AT - Date.now())); tick(); const id = window.setInterval(tick, 1000); return () => clearInterval(id); }, []);
  const labels = ['Days', 'Hours', 'Minutes', 'Seconds'];
  return <div className="ps-countdown" role="timer" aria-label="Time until the wedding">
    {labels.map((l, i) => <div key={l} className="ps-count-unit"><span className="ps-count-num">{parts ? <span key={parts[i]} className="ps-roll">{String(parts[i]).padStart(2, '0')}</span> : '··'}</span><span className="ps-count-label">{l}</span></div>)}
  </div>;
}
