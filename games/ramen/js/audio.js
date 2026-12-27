// 音はWeb Audioで合成。声だけ過去作のファイルを使う
const Snd = {
  ctx: null, muted: false, tempo: 112, mode: 0, step: 0, next: 0, bufs: {},
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C();
      this.out = this.ctx.createGain(); this.out.gain.value = this.muted ? 0 : 0.8;
      const comp = this.ctx.createDynamicsCompressor(); this.out.connect(comp); comp.connect(this.ctx.destination);
      this.mus = this.ctx.createGain(); this.mus.gain.value = 0.32; this.mus.connect(this.out);
      const n = this.ctx.sampleRate; this.nb = this.ctx.createBuffer(1, n, n); const d = this.nb.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      for (const k in window.VOICES) { const s = atob(VOICES[k]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); this.ctx.decodeAudioData(b.buffer, r => { this.bufs[k] = r; }, () => {}); }
      this.next = this.ctx.currentTime + 0.1;
    } catch (e) { this.ctx = null; }
  },
  mute(v) { this.muted = v; if (this.ctx) this.out.gain.value = v ? 0 : 0.8; },
  tone(f, dur, o = {}) {
    if (!this.ctx) return; const t = (o.at || this.ctx.currentTime) + (o.d || 0), a = this.ctx.createOscillator(), g = this.ctx.createGain();
    a.type = o.type || 'triangle'; a.frequency.setValueAtTime(f, t); if (o.to) a.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v || 0.2, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    a.connect(g); g.connect(o.bus || this.out); a.start(t); a.stop(t + dur + 0.02);
  },
  noise(dur, f, o = {}) {
    if (!this.ctx) return; const t = (o.at || this.ctx.currentTime) + (o.d || 0), s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.nb; b.type = o.type || 'bandpass'; b.frequency.setValueAtTime(f, t); if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + dur); b.Q.value = o.q || 1;
    g.gain.setValueAtTime(o.v || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b); b.connect(g); g.connect(o.bus || this.out); s.start(t, Math.random() * 0.5, dur + 0.05);
  },
  voice(k, v = 0.8) { if (!this.ctx || !this.bufs[k]) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); g.gain.value = v; s.buffer = this.bufs[k]; s.connect(g); g.connect(this.out); s.start(); },
  play(n) {
    switch (n) {
      case 'pick': this.tone(520, 0.08, { to: 780, v: 0.14 }); break;
      case 'put': this.tone(300, 0.09, { to: 190, v: 0.18 }); this.noise(0.04, 900, { v: 0.1 }); break;
      case 'soup': this.noise(0.4, 700, { to: 1500, v: 0.2, q: 2 }); break;
      case 'drop': this.noise(0.3, 1400, { to: 400, v: 0.22, q: 1.5 }); break;
      case 'drain': for (let i = 0; i < 3; i++) this.noise(0.09, 2600, { d: i * 0.1, v: 0.28, q: 0.8 }); break;
      case 'chop': this.tone(210, 0.05, { to: 120, v: 0.22 }); this.noise(0.03, 3000, { v: 0.12 }); break;
      case 'wash': this.noise(0.12, 2200, { to: 3400, v: 0.09, q: 3 }); break;
      case 'done': this.tone(880, 0.1, { v: 0.14 }); this.tone(1175, 0.16, { d: 0.08, v: 0.14 }); break;
      case 'ready': this.tone(1320, 0.12, { v: 0.12, type: 'square' }); this.tone(1320, 0.12, { d: 0.16, v: 0.12, type: 'square' }); break;
      case 'door': this.noise(0.25, 500, { to: 900, v: 0.12 }); this.tone(660, 0.1, { d: 0.12, v: 0.08 }); break;
      case 'coin': [988, 1319, 1568].forEach((f, i) => this.tone(f, 0.18, { d: i * 0.06, v: 0.13 })); break;
      case 'angry': this.tone(220, 0.35, { to: 90, type: 'sawtooth', v: 0.16 }); break;
      case 'bonk': this.tone(420, 0.18, { to: 130, v: 0.35 }); this.tone(1700, 0.12, { v: 0.1 }); this.noise(0.05, 1500, { v: 0.2 }); break;
      case 'dash': this.noise(0.14, 700, { to: 2000, v: 0.09 }); break;
      case 'no': this.tone(170, 0.12, { type: 'square', v: 0.08 }); break;
      case 'raid': this.tone(196, 0.3, { type: 'sawtooth', v: 0.12 }); this.tone(185, 0.4, { d: 0.25, type: 'sawtooth', v: 0.12 }); break;
      case 'poison': this.noise(0.5, 300, { to: 90, v: 0.3, type: 'lowpass' }); break;
      case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.28, { d: i * 0.12, v: 0.17 })); break;
      case 'lose': [392, 370, 349, 294].forEach((f, i) => this.tone(f, 0.35, { d: i * 0.2, v: 0.15 })); break;
    }
  },
  // 屋台ばやし風の短い繰り返し。mode 0:なし 1:営業 2:残りわずか 3:蛇
  music() {
    if (!this.ctx || !this.mode || this.ctx.state !== 'running') { if (this.ctx) this.next = this.ctx.currentTime + 0.05; return; }
    const S = this.mode === 3 ? [220, 233, 294, 330, 349, 440, 466] : [294, 330, 392, 440, 494, 587, 659];
    const mel = this.mode === 3 ? [0, -1, 1, 0, 3, -1, 4, 3, 5, -1, 4, 3, 1, -1, 0, -1, 0, 0, 1, -1, 3, 4, 3, -1, 6, 5, 4, 3, 1, 0, 1, -1]
      : [3, -1, 5, 3, 2, -1, 0, 1, 2, -1, 3, 2, 1, 0, 1, -1, 3, -1, 5, 6, 5, 3, 2, -1, 1, 2, 3, 1, 0, -1, 0, -1];
    const bas = this.mode === 3 ? [110, 110, 147, 117] : [147, 98, 110, 147];
    const spb = 60 / (this.mode === 2 ? 150 : this.mode === 3 ? 134 : 116) / 2;
    if (this.next < this.ctx.currentTime - 0.5) this.next = this.ctx.currentTime + 0.05;
    while (this.next < this.ctx.currentTime + 0.18) {
      const i = this.step % 32, t = this.next, o = { at: t, bus: this.mus }, m = mel[i], b = bas[(i >> 3) % 4];
      if (m >= 0) { this.tone(S[m] * 2, 0.22, { ...o, v: 0.2, type: 'triangle' }); this.tone(S[m] * 4, 0.1, { ...o, v: 0.05, type: 'square' }); }
      if (i % 2 === 0) this.tone(i % 4 ? b * 1.5 : b, 0.2, { ...o, v: 0.34, type: 'triangle' });
      if (i % 4 === 0) this.tone(130, 0.12, { ...o, to: 50, v: 0.5, type: 'sine' });
      if (i % 4 === 2) this.noise(0.08, 1800, { ...o, v: 0.2 });
      this.noise(0.03, 7000, { ...o, v: i % 2 ? 0.05 : 0.1, type: 'highpass' });
      if (i === 14 || i === 30) this.tone(1568, 0.3, { ...o, v: 0.06 });
      this.step++; this.next += spb * (i % 2 ? 0.92 : 1.08);
    }
  }
};
