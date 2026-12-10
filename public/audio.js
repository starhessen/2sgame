'use strict';

(function () {
  const STORAGE_KEY = 'csd_audio_muted';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuffer = null;
      this.muted = false;
      try {
        this.muted = window.localStorage.getItem(STORAGE_KEY) === '1';
      } catch {
        this.muted = false;
      }
    }

    _ensureContext() {
      if (this.muted) return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.42;
        this.master.connect(this.ctx.destination);
        this._buildNoiseBuffer();
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _buildNoiseBuffer() {
      if (!this.ctx) return;
      const length = Math.floor(this.ctx.sampleRate * 0.5);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    unlock() {
      if (!this.muted) {
        this._ensureContext();
      }
    }

    isMuted() {
      return this.muted;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      try {
        window.localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.01);
      }
      return this.muted;
    }

    toggleMute() {
      const next = this.setMuted(!this.muted);
      if (!next) {
        this._ensureContext();
      }
      return next;
    }

    play(eventName, detail = {}) {
      if (this.muted) return;
      const ctx = this._ensureContext();
      if (!ctx) return;

      switch (eventName) {
        case 'shoot':
          if (detail.kind === 'megalaser') {
            this._playMegaShoot(ctx);
          } else {
            this._playShoot(ctx, detail.side);
          }
          break;
        case 'bounce':
          this._playBounce(ctx);
          break;
        case 'hit':
          this._playHit(ctx);
          break;
        case 'dash':
          this._playDash(ctx);
          break;
        case 'powerup':
          this._playPowerup(ctx, detail.kind);
          break;
        case 'round_win':
          this._playRoundWin(ctx);
          break;
        case 'slot_tick':
          this._playSlotTick(ctx);
          break;
        case 'slot_lock':
          this._playSlotLock(ctx, detail.reelIndex || 0);
          break;
        case 'arena_expand':
          this._playArenaExpand(ctx);
          break;
        case 'supernova_charge':
          this._playSupernovaCharge(ctx);
          break;
        case 'supernova_blast':
          this._playSupernovaBlast(ctx);
          break;
        case 'railbeam_charge':
          this._playRailbeamCharge(ctx);
          break;
        case 'railbeam_fire':
          this._playMegaShoot(ctx);
          break;
        default:
          break;
      }
    }

    _playShoot(ctx, side) {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      const startFreq = side === 'right' ? 880 : 1040;
      const endFreq = side === 'right' ? 210 : 260;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.11);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, now);
      filter.frequency.exponentialRampToValueAtTime(700, now + 0.11);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);

      osc.start(now);
      osc.stop(now + 0.13);
    }

    _playBounce(ctx) {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.065);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.11);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      osc.connect(gain);
      gain.connect(this.master);

      osc.start(now);
      osc.stop(now + 0.13);
    }

    _playHit(ctx) {
      const now = ctx.currentTime;

      // Sub punch
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);

      oscGain.gain.setValueAtTime(0.0001, now);
      oscGain.gain.linearRampToValueAtTime(0.55, now + 0.006);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(oscGain);
      oscGain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.25);

      // Crunch noise burst
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(900, now);
        filter.frequency.exponentialRampToValueAtTime(220, now + 0.18);
        filter.Q.value = 1.4;

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.38, now);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.master);
        src.start(now);
        src.stop(now + 0.2);
      }
    }

    _playDash(ctx) {
      const now = ctx.currentTime;

      // Filtered noise whoosh
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(320, now);
        filter.frequency.exponentialRampToValueAtTime(2400, now + 0.09);
        filter.frequency.exponentialRampToValueAtTime(520, now + 0.18);
        filter.Q.value = 2.0;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.32, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        src.start(now);
        src.stop(now + 0.2);
      }

      // Rising synth shimmer
      const osc = ctx.createOscillator();
      const oGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.14);

      oGain.gain.setValueAtTime(0.0001, now);
      oGain.gain.linearRampToValueAtTime(0.14, now + 0.02);
      oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(oGain);
      oGain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.17);
    }

    _playMegaShoot(ctx) {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.28);

      sub.type = 'sine';
      sub.frequency.setValueAtTime(160, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.28);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(320, now + 0.28);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.42, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);

      osc.start(now);
      sub.start(now);
      osc.stop(now + 0.31);
      sub.stop(now + 0.31);
    }

    _playPowerup(ctx, kind) {
      const now = ctx.currentTime;

      if (kind === 'wormhole' || kind === 'wormhole_exit' || kind === 'wormhole_return') {
        // Dimensional warp sweep
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(920, now + 0.14);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.3);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.28, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

        osc.connect(gain);
        gain.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.33);
        return;
      }

      if (kind === 'emp') {
        // Descending electric EMP pulse
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(760, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.36);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1800, now);
        filter.frequency.exponentialRampToValueAtTime(180, now + 0.36);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.35, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.39);
        return;
      }

      if (kind === 'freeze') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1480, now);
        osc.frequency.exponentialRampToValueAtTime(310, now + 0.34);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.28, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

        osc.connect(gain);
        gain.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.36);
        return;
      }

      const chords = {
        shield: [523.25, 659.25, 783.99, 1046.5],
        rapid: [587.33, 739.99, 880.0, 1174.66],
        triple: [493.88, 659.25, 987.77, 1318.51],
        heal: [440.0, 554.37, 659.25, 880.0],
        megalaser: [329.63, 440.0, 659.25, 880.0],
        homing: [554.37, 698.46, 830.61, 1108.73],
        overdrive: [587.33, 783.99, 987.77, 1479.98],
        reflect: [392.0, 523.25, 783.99, 1046.5],
        nova_burst: [440.0, 659.25, 880.0, 1318.51],
        vortex: [369.99, 493.88, 739.99, 987.77],
        pierce: [659.25, 880.0, 1174.66, 1567.98],
        blackhole: [196.0, 261.63, 329.63, 440.0],
        beacon: [523.25, 659.25, 783.99, 1046.5, 1318.51]
      };
      const notes = chords[kind] || chords.shield;

      notes.forEach((freq, idx) => {
        const start = now + idx * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.22, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);

        osc.connect(gain);
        gain.connect(this.master);
        osc.start(start);
        osc.stop(start + 0.19);
      });
    }

    _playSupernovaCharge(ctx) {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.78);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.84);
    }

    _playSupernovaBlast(ctx) {
      const now = ctx.currentTime;
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(135, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.72);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.6, now + 0.02);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
      sub.connect(subGain);
      subGain.connect(this.master);
      sub.start(now);
      sub.stop(now + 0.78);

      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2400, now);
        filter.frequency.exponentialRampToValueAtTime(140, now + 0.7);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.55, now);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.master);
        src.start(now);
        src.stop(now + 0.75);
      }
    }

    _playRailbeamCharge(ctx) {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(1240, now + 0.5);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.54);
    }

    _playRoundWin(ctx) {
      const now = ctx.currentTime;
      const melody = [
        { freq: 523.25, t: 0.0, dur: 0.14 },
        { freq: 659.25, t: 0.11, dur: 0.14 },
        { freq: 783.99, t: 0.22, dur: 0.16 },
        { freq: 1046.5, t: 0.35, dur: 0.48 }
      ];

      melody.forEach((step) => {
        const start = now + step.t;
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc2.type = 'sawtooth';
        osc.frequency.setValueAtTime(step.freq, start);
        osc2.frequency.setValueAtTime(step.freq * 0.5, start);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2400, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.24, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + step.dur);

        osc.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);

        osc.start(start);
        osc2.start(start);
        osc.stop(start + step.dur + 0.02);
        osc2.stop(start + step.dur + 0.02);
      });
    }

    _playSlotTick(ctx) {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.026);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.03);
    }

    _playSlotLock(ctx, reelIndex = 0) {
      const now = ctx.currentTime;
      const pitches = [659.25, 783.99, 1046.5];
      const freq = pitches[reelIndex % pitches.length];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.2, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    _playArenaExpand(ctx) {
      const now = ctx.currentTime;
      // Deep space breach bass sweep + klaxon warning pulse
      const bass = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(92, now);
      bass.frequency.exponentialRampToValueAtTime(42, now + 0.9);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.9);
      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.32, now + 0.05);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      bass.connect(filter);
      filter.connect(bassGain);
      bassGain.connect(this.master);
      bass.start(now);
      bass.stop(now + 0.98);

      [0, 0.24].forEach((offset) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(640, now + offset);
        osc.frequency.setValueAtTime(480, now + offset + 0.09);
        g.gain.setValueAtTime(0.0001, now + offset);
        g.gain.linearRampToValueAtTime(0.18, now + offset + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.2);
      });
    }
  }

  window.GameAudio = new SoundEngine();
})();
