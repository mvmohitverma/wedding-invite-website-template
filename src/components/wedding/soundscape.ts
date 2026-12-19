/* The site's music: the track set as WEDDING.music in wedding.config.ts, looping through the whole site.
   start() tries to play as soon as the page allows it; browsers that block sound until a first interaction get it
   on the first tap, click or key (see SoundToggle). */

class Soundscape {
  private el: HTMLAudioElement | null = null; private enabled = false;
  attach(el: HTMLAudioElement) { this.el = el; }
  /** Try to start. Returns true if the music is playing. */
  async start() {
    this.enabled = true; const el = this.el; if (!el) return false;
    el.volume = .22;
    try { await el.play(); } catch { return false; }
    return !el.paused;
  }
  stop() { this.enabled = false; this.el?.pause(); }
  get running() { return this.enabled && !!this.el && !this.el.paused; }
}

export const soundscape = new Soundscape();
