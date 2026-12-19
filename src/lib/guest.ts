/* Personal invitation links: your-domain.example/rahul, /rahul-bhaiya, /sharma-family, /नानी-जी …
   Whatever is written after the slash becomes the guest's name on the page. It is cleaned first: hyphens, underscores and
   dots become spaces, anything that isn't a letter, space, & or apostrophe is dropped, it is cut to a sensible length and
   Latin words are capitalised ("ji", "and" stay small). If nothing usable is left, the page is the normal invitation. */

const SMALL = new Set(['ji', 'and', 'ka', 'ki', 'ke', 'se', 'aur']);

export function guestName(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let s = raw;
  try { s = decodeURIComponent(raw); } catch { /* keep it as typed */ }
  s = s.replace(/[-_.+]+/g, ' ').replace(/\s+and\s+|\s*&\s*/gi, ' & ');
  s = s.replace(/[^\p{L}\p{M}\s&']/gu, '').replace(/\s+/g, ' ').trim();
  if (!s || !/\p{L}/u.test(s)) return null;
  if (s.length > 40) s = s.slice(0, 40).replace(/\s+\S*$/, '') || s.slice(0, 40);
  return s.split(' ').map((w, i) => {
    const lower = w.toLowerCase();
    if (i > 0 && SMALL.has(lower)) return lower;
    return /^[a-z']/i.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
  }).join(' ');
}
