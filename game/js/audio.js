// audio.js — WebAudio synthesis: engine hum follows throttle, ring chime, warning beep, splash, wind.
// Starts only on the first user gesture; M toggles mute.

export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.noiseBuf = null;
  }

  start() {
    if (this.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      // engine: sawtooth + lowpass, pitch and gain follow throttle
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
      this.engineOsc.start();
      // wind noise buffer
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.windSrc = this.ctx.createBufferSource();
      this.windSrc.buffer = this.noiseBuf;
      this.windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 700;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      this.windSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);
      this.windSrc.start();
      this.started = true;
    } catch { /* audio unavailable */ }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  update(throttle, speedKmh, dt) {
    if (!this.started || !this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 60 + throttle * 190 + speedKmh * 0.35;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.16, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.12, speedKmh / 320 * 0.12), t, 0.15);
  }

  blip(freq, dur, type = 'sine', vol = 0.25) {
    if (!this.started || !this.ctx || this.muted) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    o.connect(g).connect(this.master);
    o.start(); o.stop(this.ctx.currentTime + dur);
  }

  ring() { this.blip(880, 0.18, 'triangle', 0.3); this.blip(1320, 0.22, 'triangle', 0.2); }
  warn() { this.blip(440, 0.12, 'square', 0.18); }
  splash() {
    if (!this.started || !this.ctx || this.muted || !this.noiseBuf) return;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 900;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.3, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.4);
    s.connect(f).connect(g).connect(this.master);
    s.start(); s.stop(this.ctx.currentTime + 0.4);
  }
}