/**
 * GimmickSfx.js - 役物・液晶演出用の合成効果音
 * SoundController に混ぜ込む。すべて Web Audio のみで鳴らし、音声ファイルは使わない。
 */
export const GimmickSfx = {
  /** 1音だけ鳴らす共通部品 */
  _tone({ type = 'sine', from = 440, to = from, at = 0, dur = 0.3, vol = 0.3, attack = 0.005, filter = 0 }) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = osc;
    if (filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filter;
      osc.connect(f);
      out = f;
    }
    out.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  },

  /** 帯域を絞ったノイズ（風切り・摩擦・破砕） */
  _noise({ at = 0, dur = 0.3, vol = 0.3, from = 1200, to = from, q = 1, type = 'bandpass' }) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + at;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
  },

  /** 役物が当たって止まる音。strength 0..1 */
  playImpact(strength = 1) {
    this._tone({ from: 150, to: 28, dur: 0.35 + 0.4 * strength, vol: 0.5 + 0.4 * strength });
    this._noise({ dur: 0.12 + 0.1 * strength, vol: 0.35 * strength, from: 3400, to: 500 });
    [523, 787, 1213].forEach((f, i) => this._tone({ type: 'square', from: f, to: f * 0.98, dur: 0.22, vol: 0.05 * strength, at: i * 0.004 }));
  },

  /** モーター駆動音 */
  playMotor(dur = 0.5, up = true) {
    this._tone({ type: 'sawtooth', from: up ? 70 : 190, to: up ? 210 : 60, dur, vol: 0.16, filter: 900 });
    this._noise({ dur, vol: 0.07, from: up ? 900 : 2200, to: up ? 2400 : 700, q: 4 });
  },

  /** 金属シャッター */
  playShutter() {
    this._noise({ dur: 0.18, vol: 0.28, from: 700, to: 2600, q: 2 });
    this._tone({ type: 'square', from: 95, to: 60, at: 0.15, dur: 0.3, vol: 0.3, filter: 700 });
    this._noise({ at: 0.15, dur: 0.16, vol: 0.4, from: 2500, to: 600 });
  },

  playWhoosh(dur = 0.35) {
    this._noise({ dur, vol: 0.3, from: 350, to: 4200, q: 1.4 });
  },

  /** ステップアップ予告（段が上がるほど高く厚く） */
  playStepUp(step = 1) {
    const base = 392 * Math.pow(2, (step - 1) * 3 / 12);
    [1, 1.26, 1.5, 2].slice(0, step + 1).forEach((m, i) =>
      this._tone({ type: 'sawtooth', from: base * m, at: i * 0.045, dur: 0.42, vol: 0.13, filter: 3200 }));
    if (step >= 3) this.playImpact(0.7);
  },

  playHeartbeat(count = 1, gap = 0.85) {
    for (let i = 0; i < count; i++) {
      this._tone({ from: 78, to: 38, at: i * gap, dur: 0.22, vol: 0.85 });
      this._tone({ from: 66, to: 34, at: i * gap + 0.2, dur: 0.26, vol: 0.6 });
    }
  },

  /** 画面が割れる・敗北 */
  playShatter() {
    this._noise({ dur: 0.5, vol: 0.4, from: 6200, to: 1800, type: 'highpass' });
    for (let i = 0; i < 9; i++) {
      this._tone({ type: 'triangle', from: 1800 + Math.random() * 3600, at: Math.random() * 0.25, dur: 0.18, vol: 0.09 });
    }
    this._tone({ from: 120, to: 32, dur: 0.7, vol: 0.6 });
  },

  /** 電源断（フリーズ・復活前の暗転） */
  playPowerDown() {
    this._tone({ type: 'sawtooth', from: 520, to: 26, dur: 1.0, vol: 0.32, filter: 1400 });
  },

  /** 全回転・昇格時の上昇音 */
  playRiser(dur = 1.4) {
    this._tone({ type: 'sawtooth', from: 110, to: 1320, dur, vol: 0.2, attack: dur * 0.8, filter: 3600 });
    this._noise({ dur, vol: 0.16, from: 300, to: 7000, q: 1 });
  },

  playCutIn(level = 'red') {
    this.playWhoosh(0.28);
    this._tone({ type: 'sawtooth', from: level === 'gold' || level === 'rainbow' ? 740 : 440, at: 0.18, dur: 0.5, vol: 0.28, filter: 2600 });
    this._tone({ from: 130, to: 40, at: 0.18, dur: 0.4, vol: 0.6 });
  },

  playTick(pitch = 1) {
    this._tone({ type: 'square', from: 1500 * pitch, dur: 0.035, vol: 0.09 });
  },

  playRoundUp() {
    [784, 1047, 1319].forEach((f, i) => this._tone({ type: 'triangle', from: f, at: i * 0.05, dur: 0.2, vol: 0.2 }));
  }
};
