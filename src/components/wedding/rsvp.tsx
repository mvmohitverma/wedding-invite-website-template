import { useEffect,useRef,useState,type FormEvent } from 'react';
import { gsap } from 'gsap';
import { BrandMark } from './brand';
import { useGuest } from './guest';
import { WEDDING, COUPLE, MAIN_EVENT, CITIES, clock, longDate, placeOf } from '@/wedding.config';
import { WhatsappLogo } from '@phosphor-icons/react';
export function RSVP(){const guest=useGuest();const [open,setOpen]=useState(false),[attendance,setAttendance]=useState('yes'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<{id:string;whatsappUrl?:string}|null>(null);const submission=useRef('');const cover=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null),playing=useRef(false);
 const still=()=>typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 /* Opening the card: the silk bow comes undone, both ends of the ribbon slip off the sides, and the card face lifts
    away. Only then does the form take over, its fields arriving one after another. */
 function toggle(){if(playing.current)return;if(open){setOpen(false);return}const el=cover.current;if(!el||still()){setOpen(true);return}
  playing.current=true;const q=gsap.utils.selector(el);
  gsap.timeline({defaults:{ease:'power2.out'},onComplete:()=>{playing.current=false;setOpen(true)}})
   .to(q('.env-label'),{autoAlpha:0,y:6,duration:.25},0)
   .to(q('.rb-bow'),{scale:1.06,duration:.18,ease:'power1.inOut',yoyo:true,repeat:1},0)
   .to(q('.rb-loop-l'),{rotate:-38,scale:.35,autoAlpha:0,transformOrigin:'100% 50%',duration:.5,ease:'back.in(1.5)'},.3)
   .to(q('.rb-loop-r'),{rotate:38,scale:.35,autoAlpha:0,transformOrigin:'0% 50%',duration:.5,ease:'back.in(1.5)'},.3)
   .to(q('.rb-tail-l'),{rotate:22,y:40,autoAlpha:0,transformOrigin:'100% 0%',duration:.5,ease:'power2.in'},.36)
   .to(q('.rb-tail-r'),{rotate:-22,y:40,autoAlpha:0,transformOrigin:'0% 0%',duration:.5,ease:'power2.in'},.36)
   .to(q('.rb-knot'),{scale:0,transformOrigin:'50% 50%',duration:.3,ease:'power2.in'},.62)
   .to(q('.rb-half-l'),{xPercent:-104,duration:.7,ease:'power3.in'},.7)
   .to(q('.rb-half-r'),{xPercent:104,duration:.7,ease:'power3.in'},.7)
   .to(q('.rb-face'),{y:-22,autoAlpha:0,duration:.5,ease:'power2.in'},1.25)
   .to(el,{scaleY:.96,duration:.25,ease:'power2.in'},1.45)
   .to({},{duration:.1})}
 // the cover's inline animation state is cleared whenever it returns to rest (closed again, or turned into the header)
 useEffect(()=>{const el=cover.current;if(el)gsap.set([el,...el.querySelectorAll('*')],{clearProps:'all'});
  if(open&&panel.current&&!still())gsap.fromTo(panel.current.querySelectorAll('form > *, .rsvp-success > *'),{autoAlpha:0,y:18},{autoAlpha:1,y:0,stagger:.05,duration:.6,ease:'expo.out'})},[open]);
 /* After saving, the long form is replaced by a short thank-you card, so the page shrinks under the guest's thumb and
    the card can end up above the screen. Bring it back into view, then let the WhatsApp step arrive one line at a time. */
 useEffect(()=>{if(!result)return;const card=document.getElementById('rsvp-success');if(!card)return;
  const reduce=still();window.setTimeout(()=>{card.scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'});
   if(!reduce)gsap.fromTo(card.children,{autoAlpha:0,y:18},{autoAlpha:1,y:0,stagger:.08,duration:.6,ease:'expo.out',delay:.15})},60)},[result]);
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setError('');setBusy(true);const f=new FormData(e.currentTarget);if(!submission.current)submission.current=crypto.randomUUID();const payload={action:'rsvp',submissionKey:submission.current,name:String(f.get('name')||''),phone:String(f.get('phone')||''),attendance,partySize:attendance==='no'?0:Number(f.get('partySize')||1),events:attendance==='no'?[]:f.getAll('events').map(String),arrivalDate:String(f.get('arrivalDate')||''),arrivalTime:String(f.get('arrivalTime')||''),arrivalPlace:String(f.get('arrivalPlace')||''),notes:String(f.get('notes')||''),consent:f.get('consent')==='on',company:String(f.get('company')||'')};try{const r=await fetch('/api/wedding',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await r.json();if(!r.ok)throw new Error(data.error||'Could not save your RSVP');setResult(data)}catch(e){setError(e instanceof Error?e.message:'Please try again')}finally{setBusy(false)}}
 return <section id="rsvp" className="rsvp-section" aria-labelledby="rsvp-title"><p className="eyebrow">Your presence means everything</p><h2 id="rsvp-title">Will you join us?</h2><p>Please reply once for your family or group.</p><div className={'rsvp-envelope '+(open?'is-open':'')}>
 <button ref={cover} className="envelope-cover" onClick={toggle} aria-expanded={open} aria-controls="rsvp-form">
  {!open&&<span className="rb-face" aria-hidden="true"><em>{COUPLE}</em><b>Kindly reply</b></span>}
  {!open&&<span className="rb-band" aria-hidden="true"><i className="rb-half rb-half-l"/><i className="rb-half rb-half-r"/></span>}
  {!open&&<svg className="rb-bow" viewBox="0 0 220 130" aria-hidden="true"><defs><linearGradient id="rb-silk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#B42746"/><stop offset=".45" stopColor="#861731"/><stop offset=".7" stopColor="#5E0E1D"/><stop offset="1" stopColor="#8F1A34"/></linearGradient></defs>
   <path className="rb-tail-l" d="M104 64 L72 124 L86 118 L94 128 L112 70Z" fill="url(#rb-silk)"/>
   <path className="rb-tail-r" d="M116 64 L148 124 L134 118 L126 128 L108 70Z" fill="url(#rb-silk)"/>
   <path className="rb-loop-l" d="M106 60 C80 22 30 18 22 46 C14 74 62 84 106 66Z" fill="url(#rb-silk)"/>
   <path className="rb-loop-r" d="M114 60 C140 22 190 18 198 46 C206 74 158 84 114 66Z" fill="url(#rb-silk)"/>
   <path d="M40 48 C58 40 84 46 100 60" stroke="rgba(255,255,255,.18)" strokeWidth="3" fill="none" className="rb-loop-l"/><path d="M180 48 C162 40 136 46 120 60" stroke="rgba(255,255,255,.18)" strokeWidth="3" fill="none" className="rb-loop-r"/>
   <ellipse className="rb-knot" cx="110" cy="63" rx="15" ry="13" fill="url(#rb-silk)" stroke="rgba(0,0,0,.18)"/></svg>}
  <BrandMark/><span className="env-label">{open?'Your RSVP':'Open RSVP card'}</span><small className="env-label">{open?'Tap to close':'Untie the ribbon to reply'}</small></button>
 {open&&<div ref={panel} id="rsvp-form" className="rsvp-form-panel">{result?<div id="rsvp-success" className="rsvp-success" role="status"><h3>Thank you! Your RSVP is saved.</h3>{result.whatsappUrl&&<><p className="rsvp-step">One last step</p><p>Let us know on WhatsApp. Your message is already written, just tap the button and press Send.</p><a className="whatsapp-send" href={result.whatsappUrl} target="_blank" rel="noopener noreferrer"><WhatsappLogo size={22} weight="fill" aria-hidden="true"/>Send on WhatsApp</a><small>Your RSVP is saved even if you skip this step.</small></>}</div>:<form onSubmit={submit}>
 <div className="form-grid"><label>Your name<input name="name" autoComplete="name" required minLength={2} maxLength={100} defaultValue={guest??undefined}/></label><label><span>Phone number <small>(optional)</small></span><input name="phone" autoComplete="tel" type="tel" maxLength={25}/></label></div>
 <label>Your response<select name="attendance" value={attendance} onChange={e=>setAttendance(e.target.value)}><option value="yes">Yes, we’ll be there</option><option value="no">Sorry, we can’t attend</option><option value="maybe">Not sure yet</option></select></label>
 {attendance!=='no'&&<><label>Total guests, including you<input type="number" name="partySize" min="1" max="30" defaultValue="1" required/><small>Count everyone in your family/group, including children.</small></label>
 <fieldset><legend>Which celebrations?</legend>{WEDDING.events.map(e=><label key={e.key} className="check-row"><input type="checkbox" name="events" value={e.key} defaultChecked={e===MAIN_EVENT}/><span>{e.title}<small>{longDate(e.start)}, {clock(e.start)}<br/>{placeOf(e)}</small></span></label>)}<small>The guest count above applies to each selected celebration.</small></fieldset>
 <div className="form-grid"><label>Arrival date<input type="date" name="arrivalDate"/></label><label>Arrival time<input type="time" name="arrivalTime"/></label></div><p className="form-hint">Leave the date and time blank if they are not confirmed yet.</p><label>Arriving in<select name="arrivalPlace" defaultValue=""><option value="">Not confirmed</option>{CITIES.map(c=><option key={c}>{c}</option>)}<option>Other</option></select></label></>}
 <label><span>A note for us <small>(optional)</small></span><textarea name="notes" maxLength={1000} rows={3} placeholder="Travel plans, guest names, or anything we should know"/></label>
 <label className="form-honeypot" aria-hidden="true">Company<input name="company" tabIndex={-1} autoComplete="off"/></label>
 <label className="check-row consent"><input name="consent" type="checkbox" required/><span>I agree to share these details with {COUPLE} for wedding arrangements.</span></label>
 <p className="form-error" role="alert">{error}</p><button className="rsvp-submit" type="submit" disabled={busy}>{busy?'Saving your RSVP...':'Save my RSVP'}</button><p className="form-privacy">Your details are private to the hosts, not shown in a public guest list. WhatsApp opens only when you choose it.</p>
 </form>}</div>}
 </div></section>
}
