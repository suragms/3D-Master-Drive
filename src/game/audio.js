// Procedural audio. No sample assets: engine note, wind, tyre squeal, rain,
// horn and alert beeps are all synthesised with the Web Audio API.
//
// The context is only created after a user gesture (browser autoplay policy),
// and every method is defensive: audio failure must never break the game.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.volume = 0.7;
    this.failed = false;
    this.nodes = null;
    this._noiseBuffer = null;
    this._hornOn = false;
  }

  async start() {
    if (this.ready || this.failed) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        this.failed = true;
        return;
      }
      const ctx = new AC();
      this.ctx = ctx;
      if (ctx.state === "suspended") await ctx.resume();

      const master = ctx.createGain();
      master.gain.value = this.volume;
      master.connect(ctx.destination);

      // Reusable white noise.
      const length = Math.floor(ctx.sampleRate * 2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this._noiseBuffer = buffer;

      // --- Engine ---------------------------------------------------------
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = "lowpass";
      engineFilter.frequency.value = 700;
      engineFilter.Q.value = 2.5;
      const osc1 = ctx.createOscillator();
      osc1.type = "sawtooth";
      osc1.frequency.value = 40;
      const osc1Gain = ctx.createGain();
      osc1Gain.gain.value = 0.55;
      const osc2 = ctx.createOscillator();
      osc2.type = "square";
      osc2.frequency.value = 80;
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.18;
      osc1.connect(osc1Gain).connect(engineFilter);
      osc2.connect(osc2Gain).connect(engineFilter);
      engineFilter.connect(engineGain).connect(master);
      osc1.start();
      osc2.start();

      // --- Exhaust rasp ---------------------------------------------------
      const exhaust = ctx.createBufferSource();
      exhaust.buffer = buffer;
      exhaust.loop = true;
      const exhaustFilter = ctx.createBiquadFilter();
      exhaustFilter.type = "bandpass";
      exhaustFilter.frequency.value = 180;
      exhaustFilter.Q.value = 0.9;
      const exhaustGain = ctx.createGain();
      exhaustGain.gain.value = 0;
      exhaust.connect(exhaustFilter).connect(exhaustGain).connect(master);
      exhaust.start();

      // --- Wind -----------------------------------------------------------
      const wind = ctx.createBufferSource();
      wind.buffer = buffer;
      wind.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = "lowpass";
      windFilter.frequency.value = 800;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      wind.connect(windFilter).connect(windGain).connect(master);
      wind.start();

      // --- Tyre squeal ----------------------------------------------------
      const squeal = ctx.createBufferSource();
      squeal.buffer = buffer;
      squeal.loop = true;
      const squealFilter = ctx.createBiquadFilter();
      squealFilter.type = "bandpass";
      squealFilter.frequency.value = 1500;
      squealFilter.Q.value = 7;
      const squealGain = ctx.createGain();
      squealGain.gain.value = 0;
      squeal.connect(squealFilter).connect(squealGain).connect(master);
      squeal.start();

      // --- Rain -----------------------------------------------------------
      const rain = ctx.createBufferSource();
      rain.buffer = buffer;
      rain.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = "highpass";
      rainFilter.frequency.value = 1200;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rain.connect(rainFilter).connect(rainGain).connect(master);
      rain.start();

      // --- Horn -----------------------------------------------------------
      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;
      hornGain.connect(master);
      const hornA = ctx.createOscillator();
      hornA.type = "square";
      hornA.frequency.value = 392;
      const hornB = ctx.createOscillator();
      hornB.type = "square";
      hornB.frequency.value = 494;
      const hornMix = ctx.createGain();
      hornMix.gain.value = 0.5;
      hornA.connect(hornMix);
      hornB.connect(hornMix);
      hornMix.connect(hornGain);
      hornA.start();
      hornB.start();

      this.nodes = {
        master,
        engineGain,
        engineFilter,
        osc1,
        osc2,
        exhaustGain,
        windGain,
        squealGain,
        rainGain,
        hornGain,
      };
      this.ready = true;
    } catch (err) {
      console.warn("[MasterDrive] audio unavailable", err);
      this.failed = true;
    }
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.ready && this.nodes) {
      this.nodes.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  /**
   * @param {{rpm:number, throttle:number, speed:number, slip:number,
   *          braking:boolean, engineOn:boolean, rain:number, wetness:number}} state
   */
  update(state) {
    if (!this.ready || !this.nodes) return;
    const { ctx, nodes } = this;
    const now = ctx.currentTime;
    const rpm = Math.max(0, state.rpm || 0);
    const throttle = clamp(state.throttle || 0, 0, 1);
    const speed = Math.abs(state.speed || 0);
    const slip = clamp(state.slip || 0, 0, 1);

    const firing = clamp((rpm / 60) * 3, 22, 420);
    nodes.osc1.frequency.setTargetAtTime(firing, now, 0.04);
    nodes.osc2.frequency.setTargetAtTime(firing * 2.01, now, 0.04);
    nodes.engineFilter.frequency.setTargetAtTime(
      260 + rpm * 0.38 + throttle * 1500,
      now,
      0.06
    );
    const engineLevel = state.engineOn
      ? 0.035 + throttle * 0.16 + clamp(rpm / 7000, 0, 1) * 0.07
      : 0;
    nodes.engineGain.gain.setTargetAtTime(engineLevel, now, 0.06);
    nodes.exhaustGain.gain.setTargetAtTime(state.engineOn ? throttle * 0.055 : 0, now, 0.08);

    const windLevel = Math.pow(clamp(speed / 75, 0, 1), 1.6) * 0.13;
    nodes.windGain.gain.setTargetAtTime(windLevel, now, 0.12);
    const squealLevel = state.engineOn
      ? clamp(slip * clamp(speed / 22, 0, 1), 0, 1) * 0.11
      : 0;
    nodes.squealGain.gain.setTargetAtTime(squealLevel, now, 0.05);
    nodes.rainGain.gain.setTargetAtTime(clamp(state.rain || 0, 0, 1) * 0.11, now, 0.2);
  }

  horn(on) {
    if (!this._hornOn === !on) return;
    this._hornOn = !!on;
    if (!this.ready || !this.nodes) return;
    this.nodes.hornGain.gain.setTargetAtTime(on ? 0.14 : 0, this.ctx.currentTime, 0.02);
  }

  beep(kind = "lane") {
    if (!this.ready) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const specs = {
      warn: [
        { f: 920, start: 0, dur: 0.1 },
        { f: 920, start: 0.16, dur: 0.1 },
      ],
      collision: [
        { f: 1220, start: 0, dur: 0.08 },
        { f: 1220, start: 0.11, dur: 0.08 },
        { f: 1220, start: 0.22, dur: 0.08 },
      ],
      lane: [{ f: 660, start: 0, dur: 0.11 }],
      sign: [{ f: 540, start: 0, dur: 0.07 }],
      shift: [{ f: 780, start: 0, dur: 0.045 }],
    };
    const notes = specs[kind] || specs.lane;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = note.f;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain).connect(this.nodes ? this.nodes.master : ctx.destination);
      const t0 = now + note.start;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(0.16, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + note.dur);
      osc.start(t0);
      osc.stop(t0 + note.dur + 0.02);
    }
  }

  impact(strength = 1) {
    if (!this.ready || !this._noiseBuffer) return;
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    const level = clamp(0.12 + strength * 0.05, 0.1, 0.5);
    gain.gain.setValueAtTime(level, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    src.connect(filter).connect(gain).connect(this.nodes.master);
    src.start();
    src.stop(ctx.currentTime + 0.4);
  }
}
