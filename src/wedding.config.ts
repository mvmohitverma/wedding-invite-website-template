/* Everything personal about the invitation lives in this file. Change it, swap the artwork in public/assets/placeholder,
   and the whole site (page, 3D scene, RSVP form, calendar file, WhatsApp message, link previews) follows. */

export type EventKey = 'haldi' | 'lagan' | 'wedding'; // the keys pick the colour theme in story.css; titles are free text
export type Venue = { name: string; area: string; city: string; mapQuery: string; photo: string; heading: string };
export type WeddingEvent = { key: EventKey; title: string; start: string; hours: number; dayLabel: string; timeNote?: string; line: [string, string]; venue: string; photo: string; alt: string };

export const WEDDING = {
  siteUrl: 'https://your-domain.example',
  groom: 'Groom',
  bride: 'Bride',
  hashtag: '#YourHashtag',
  timezone: 'Asia/Kolkata',
  timezoneNote: 'All times are India Standard Time (IST).',

  /* Digits only, with the country code (for example 91 followed by the number). Leave empty to hide the WhatsApp step. */
  whatsappNumber: '',

  /* 'start' must include the UTC offset. */
  events: [
    { key: 'haldi', title: 'Haldi', start: '2030-01-01T11:00:00+05:30', hours: 3, dayLabel: 'Day one', line: ['A little turmeric.', 'A lot of happiness.'], venue: 'one', photo: '/assets/placeholder/event-1.svg', alt: 'Placeholder artwork for the haldi' },
    { key: 'lagan', title: 'Lagan', start: '2030-01-01T17:00:00+05:30', hours: 3, dayLabel: 'Day one, evening', line: ['Traditions, blessings', 'and togetherness.'], venue: 'one', photo: '/assets/placeholder/event-2.svg', alt: 'Placeholder artwork for the lagan' },
    { key: 'wedding', title: 'Wedding', start: '2030-01-02T19:00:00+05:30', hours: 5, dayLabel: 'Day two, night', timeNote: 'Barat arrives', line: ['Seven pheras,', 'one lifetime.'], venue: 'two', photo: '/assets/placeholder/event-3.svg', alt: 'Placeholder artwork for the wedding' },
  ] as WeddingEvent[],

  venues: {
    one: { name: 'Venue One', area: 'Street, Area', city: 'Your City', mapQuery: 'Venue One, Your City', photo: '/assets/placeholder/venue-1.svg', heading: 'Haldi & Lagan' },
    two: { name: 'Venue Two', area: 'Street, Area', city: 'Your City', mapQuery: 'Venue Two, Your City', photo: '/assets/placeholder/venue-2.svg', heading: 'Wedding' },
  } as Record<string, Venue>,

  art: { couple: '/assets/placeholder/couple.svg', logo: '/assets/placeholder/logo.svg', socialPreview: '/icon-512.png' },

  /* A looping track you have the rights to use, for example '/assets/music.mp3'. Empty hides the music button. */
  music: '',

  /* Optional 3D models that are not in this repository (see "Optional 3D models" in the README). */
  models: { groom: false, dancers: false, petalWomen: false },
};

/* ---- helpers derived from the config ---- */
export const COUPLE = `${WEDDING.groom} & ${WEDDING.bride}`;
export const MAIN_EVENT = WEDDING.events[WEDDING.events.length - 1];
export const EVENT_KEYS = WEDDING.events.map(e => e.key) as string[];
export const CITIES = [...new Set(Object.values(WEDDING.venues).map(v => v.city))];
const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: WEDDING.timezone, ...o }).format(new Date(iso));
export const longDate = (iso: string) => part(iso, { day: 'numeric', month: 'long', year: 'numeric' });
export const shortDate = (iso: string) => part(iso, { day: 'numeric', month: 'long' });
export const dayNumber = (iso: string) => part(iso, { day: '2-digit' });
export const monthShort = (iso: string) => part(iso, { month: 'short' }).toUpperCase();
export const monthYear = (iso: string) => part(iso, { month: 'long', year: 'numeric' });
export const clock = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: WEDDING.timezone, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)).replace(':00', '').replace(/\s/g, ' ');
export const venueOf = (e: WeddingEvent) => WEDDING.venues[e.venue];
export const placeOf = (e: WeddingEvent) => `${venueOf(e).name}, ${venueOf(e).city}`;
export const summary = () => `Join ${WEDDING.groom} and ${WEDDING.bride} for their wedding celebration. ` + WEDDING.events.map(e => `${e.title}: ${longDate(e.start)}, ${clock(e.start)}, ${placeOf(e)}.`).join(' ');

const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
export const calendarRange = (e: WeddingEvent) => { const s = Date.parse(e.start); return `${utc(s)}/${utc(s + e.hours * 3600000)}`; };
const ics = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
export function calendarFile() {
  const rows = WEDDING.events.flatMap(e => { const [s, f] = calendarRange(e).split('/'); return ['BEGIN:VEVENT', `UID:${e.key}-${s}@wedding-invite`, `DTSTAMP:${s}`, `DTSTART:${s}`, `DTEND:${f}`, `SUMMARY:${ics(`${COUPLE} - ${e.title}`)}`, `LOCATION:${ics(placeOf(e))}`, 'END:VEVENT']; });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wedding Invite Template//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...rows, 'END:VCALENDAR', ''].join('\r\n');
}
