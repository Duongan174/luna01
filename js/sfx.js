/**
 * Tiny, zero-asset coin impact SFX (WebAudio synth).
 * - No external files => fast on 4G/5G
 * - Autoplay-safe: call `unlock()` from a user gesture before first `play()`
 * - Polyphony capped to avoid audio overload
 */

export class CoinSfx {
    /**
     * @param {{enabled?: boolean, maxVoices?: number, masterGain?: number}} [opts]
     */
    constructor(opts = {}) {
      this.enabled = opts.enabled ?? true;
      this.maxVoices = Math.max(1, Math.min(8, opts.maxVoices ?? 5));
      this.masterGainValue = Math.max(0, Math.min(1, opts.masterGain ?? 0.18));
  
      /** @type {AudioContext | null} */
      this.ctx = null;
      /** @type {GainNode | null} */
      this.master = null;
      /** @type {number[]} */
      this.voiceEnds = [];
    }
  
    /** Call once from a user gesture (pointerdown/click) to satisfy autoplay rules. */
    async unlock() {
      if (!this.enabled) return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) {
          this.enabled = false;
          return;
        }
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.masterGainValue;
        this.master.connect(this.ctx.destination);
      }
  
      if (this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          // If resume fails, disable to avoid repeated errors.
          this.enabled = false;
        }
      }
    }
  
    /**
     * @param {number} strength01 0..1 (impact strength)
     */
    play(strength01) {
      if (!this.enabled || !this.ctx || !this.master) return;
      if (this.ctx.state !== 'running') return;
  
      const now = this.ctx.currentTime;
  
      // Voice limiting: drop if too many overlapping voices.
      this.voiceEnds = this.voiceEnds.filter((t) => t > now);
      if (this.voiceEnds.length >= this.maxVoices) return;
  
      const s = Math.max(0, Math.min(1, strength01));
  
      // Envelope
      const g = this.ctx.createGain();
      const base = 0.04 + s * 0.10; // perceived loudness
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(base, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
  
      // "Clink" = 2 short partials + a tiny noise tick
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      o1.type = 'triangle';
      o2.type = 'sine';
  
      // Random detune per hit to feel natural
      const det = (Math.random() - 0.5) * 30;
      o1.detune.value = det;
      o2.detune.value = -det * 0.7;
  
      // Map strength to pitch (harder = slightly higher)
      const f1 = 1700 + s * 800;
      const f2 = 2700 + s * 1100;
      o1.frequency.setValueAtTime(f1, now);
      o2.frequency.setValueAtTime(f2, now);
  
      // Optional: a tiny filtered noise tick
      const noiseBuf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.03), this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 5200;
      bp.Q.value = 2.2;
  
      // Mix
      o1.connect(g);
      o2.connect(g);
      noise.connect(bp);
      bp.connect(g);
      g.connect(this.master);
  
      // Schedule
      const end = now + 0.11;
      o1.start(now);
      o2.start(now);
      noise.start(now);
      o1.stop(end);
      o2.stop(end);
      noise.stop(end);
  
      this.voiceEnds.push(end);
    }
  }
  