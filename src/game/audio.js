// Procedural Web Audio Tennis Sound Engine (no external audio files needed)
class TennisAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.speechEnabled = true;
    this.master = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.72;
    this.master.connect(this.ctx.destination);
  }

  _noiseBuffer(duration = 0.25) {
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  playHit(power = 0.8, shotType = 'flat') {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;

    // String pop (resonant bandpass noise burst)
    const n = this.ctx.createBufferSource();
    n.buffer = this._noiseBuffer(0.09);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(shotType === 'slice' ? 1450 : shotType === 'smash' ? 760 : 980 + power * 280, t);
    bp.Q.value = shotType === 'drop' ? 3.5 : 2.1;
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.45 * Math.max(0.35, power), t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    n.connect(bp).connect(g1).connect(this.master);
    n.start(t);

    // Body thwack
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const baseF = shotType === 'smash' ? 210 : shotType === 'drop' ? 310 : 185 + power * 60;
    osc.frequency.setValueAtTime(baseF, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.11);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.55 * Math.max(0.35, power), t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g2).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  playBounce(surface = 'hard', strength = 0.7) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.42, 0.12 + strength * 0.08);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const f = surface === 'clay' ? 145 : surface === 'grass' ? 115 : 205;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 0.36, t + 0.065);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.08);

    if (surface === 'clay') {
      const n = this.ctx.createBufferSource();
      n.buffer = this._noiseBuffer(0.06);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      const gn = this.ctx.createGain();
      gn.gain.setValueAtTime(vol * 0.5, t);
      gn.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      n.connect(lp).connect(gn).connect(this.master);
      n.start(t);
    }
  }

  playNet() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.18);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(lp).connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  playCrowdCheer(intensity = 0.8) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const dur = 1.15 + intensity * 0.6;
    const n = this.ctx.createBufferSource();
    n.buffer = this._noiseBuffer(dur);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(750, t);
    bp.frequency.linearRampToValueAtTime(1250, t + 0.25);
    bp.frequency.linearRampToValueAtTime(680, t + dur);
    bp.Q.value = 0.85;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.22 * intensity, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(bp).connect(g).connect(this.master);
    n.start(t);
  }

  playChime(type = 'point') {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = type === 'match' ? [523, 659, 784, 1046] : type === 'out' ? [340, 250] : type === 'ace' ? [587, 880, 1174] : [523, 659];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      const s = t + i * 0.085;
      g.gain.setValueAtTime(0.001, s);
      g.gain.linearRampToValueAtTime(0.14, s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.34);
      osc.connect(g).connect(this.master);
      osc.start(s);
      osc.stop(s + 0.35);
    });
  }

  speakCall(text) {
    if (!this.enabled || !this.speechEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.04;
      u.pitch = 0.94;
      u.volume = 0.72;
      window.speechSynthesis.speak(u);
    } catch {}
  }
}

export const tennisAudio = new TennisAudio();
