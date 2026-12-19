import { createFileRoute } from '@tanstack/react-router';
import { InteractiveEntrance } from '@/components/wedding/interactive-entrance';
import { RSVP } from '@/components/wedding/rsvp';
import { ForegroundFrame } from '@/components/wedding/foreground-frame';
import { BrandMark,Hashtag } from '@/components/wedding/brand';
import { SoundToggle,SmoothMotion,ShareInvitation } from '@/components/wedding/interactions';
import { DiyaNav } from '@/components/wedding/diya-nav';
import { StoryInvitation,StoryCelebrations,StoryVenues,StoryCountdown } from '@/components/wedding/invitation-story';
import { GuestContext } from '@/components/wedding/guest';
import { COUPLE,MAIN_EVENT,calendarFile,dayNumber,monthShort } from '@/wedding.config';
export const Route=createFileRoute('/')({component:()=><WeddingPage guest={null}/>});
/** The whole invitation; `guest` is the name from a personal link (see routes/$guest.tsx), or null. */
export function WeddingPage({guest}:{guest:string|null}){return <GuestContext.Provider value={guest}><main className="wedding-site invite-theme">
 <ForegroundFrame/><SmoothMotion/><a className="access-skip" href="#invitation">Skip to wedding invitation</a>
 <header className="entrance-header"><a href="#entrance" aria-label={COUPLE+', palace entrance'}><BrandMark className="header-brand"/></a><SoundToggle/></header>
 <InteractiveEntrance/>
 <div className="palace-interior">
 <DiyaNav/>
 <StoryInvitation/>
 <StoryCelebrations/>
 <StoryVenues/>
 <RSVP/><Hashtag/>
 <section id="save-date" className="closing-section paper-section" aria-labelledby="closing-title"><img className="closing-flower" src="/assets/icons/jasmine.png" alt="" width="100" height="100" loading="lazy"/><h2 id="closing-title">Come for the celebration.<br/>Stay for the memories.</h2><p className="closing-joke">We can’t wait to see you.</p><StoryCountdown/><a className="calendar-ticket" href={'data:text/calendar;charset=utf-8,'+encodeURIComponent(calendarFile())} download="wedding.ics"><span className="calendar-day">{dayNumber(MAIN_EVENT.start)}<small>{monthShort(MAIN_EVENT.start)}</small></span><span>Save the date<small>All functions, with their start times</small></span></a><ShareInvitation/><p className="signoff">With love,<span>{COUPLE}</span></p><a className="replay-link" href="#entrance">Replay entrance</a></section>
 </div></main></GuestContext.Provider>}
