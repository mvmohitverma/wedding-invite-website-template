/* How much 3D a device gets, decided once on load.
   high: laptops and desktops — everything.
   mid:  phones — 30 frames a second, no real-time shadows, fewer people and petals.
   low:  modest phones (4 GB memory or less, 4 cores or fewer) or Data Saver on — 24 frames a second at 1x resolution,
         only the essential figures (no peacocks, two women on the gate, a small band). */
export type Tier = 'high' | 'mid' | 'low';
let cached: Tier | null = null;
export function perfTier(): Tier {
  if (cached) return cached;
  if (typeof window === 'undefined') return 'high';
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const phone = window.innerWidth < 760 || window.matchMedia('(pointer: coarse)').matches;
  const weak = (nav.deviceMemory !== undefined && nav.deviceMemory <= 4) || (nav.hardwareConcurrency || 8) <= 4;
  const forced = new URLSearchParams(window.location.search).get('tier');
  cached = forced === 'high' || forced === 'mid' || forced === 'low' ? forced : nav.connection?.saveData ? 'low' : phone ? (weak ? 'low' : 'mid') : weak ? 'mid' : 'high';
  return cached;
}
