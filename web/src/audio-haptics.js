/**
 * Optional ultra-subtle Web Audio feedback for UI actions & agent events.
 * Muted by default so studios stay quiet unless enabled.
 */

class MicroSound {
  constructor() {
    this.enabled = false;
    this.ctx = null;
  }

  _ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new AudioContext();
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq = 520, duration = 0.055, gainVal = 0.028) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  select() { this.playTone(460, 0.04, 0.022); }
  beam() { this.playTone(680, 0.075, 0.02); }
  snap() { this.playTone(340, 0.05, 0.025); }
}

export const microSound = new MicroSound();
