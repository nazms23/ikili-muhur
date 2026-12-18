// Procedural Web Audio Synthesizer — zero external sound files required
class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  tone(freq, duration = 0.12, type = 'sine', vol = 0.12, slideTo = null) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  plateOn() {
    this.tone(440, 0.11, 'triangle', 0.12, 660);
  }

  plateOff() {
    this.tone(360, 0.1, 'triangle', 0.08, 240);
  }

  ping(isP1 = true) {
    const base = isP1 ? 680 : 540;
    this.tone(base, 0.14, 'sine', 0.13, base * 1.35);
    setTimeout(() => this.tone(base * 1.5, 0.2, 'sine', 0.1), 85);
  }

  sealUnlocked() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, 0.24, 'triangle', 0.14), idx * 75);
    });
  }

  zap() {
    this.tone(190, 0.24, 'sawtooth', 0.14, 75);
  }

  levelWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, 0.32, 'sine', 0.15), idx * 90);
    });
  }
}

export const sfx = new SoundFX();
