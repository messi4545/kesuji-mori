// K-CITY INCIDENT REMAKE - Audio System (Web Audio API Synthesizer + File Player)

class SoundManager {
  constructor() {
    this.ctx = null;
    this.initialized = false;
    this.bgmAudio = null;
    this.voiceAudio = null;
    this.vol = { master: 0.8, music: 0.7, voice: 0.9 };
  }

  setVolume(v) { Object.assign(this.vol, v); this.applyVolume(); }
  applyVolume() {
    if (!this.master) return;
    this.master.gain.value = this.vol.master; this.musicBus.gain.value = this.vol.music; this.sfxBus.gain.value = 0.85;
  }

  init() {
    if (this.initialized) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 5; comp.release.value = 0.18;
      this.master = this.ctx.createGain(); this.sfxBus = this.ctx.createGain(); this.musicBus = this.ctx.createGain();
      // 部屋鳴り（短い残響）
      const len = Math.floor(this.ctx.sampleRate * 1.3), ir = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      const verb = this.ctx.createConvolver(); verb.buffer = ir; this.verbGain = this.ctx.createGain(); this.verbGain.gain.value = 0.16;
      this.sfxBus.connect(verb); this.musicBus.connect(verb); verb.connect(this.verbGain); this.verbGain.connect(this.master);
      this.sfxBus.connect(this.master); this.musicBus.connect(this.master);
      this.master.connect(comp); comp.connect(this.ctx.destination);
      this.applyVolume();
      this.initialized = true;
    } catch (e) {
      console.warn('Web Audio API not supported', e);
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // 銃声（重低音＋インパルスノイズ＋薬莢音）
  playGunshot() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    // 1. ノイズ（マズルフラッシュの破裂音）
    const bufferSize = this.ctx.sampleRate * 0.4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.05));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.setValueAtTime(2000, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(100, now + 0.35);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(1.0, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.sfxBus);
    noise.start(now);

    // 2. 超重低音キック（ドンッ！）
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.25);

    oscGain.gain.setValueAtTime(1.2, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(oscGain);
    oscGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.3);

    // 3. 薬莢落下音（チャリン）少しディレイ
    setTimeout(() => {
      this.playShellCasing();
    }, 280);
  }

  // ショットガン発射音（ドゴォン！！＋ポンプアクション「ガシャコン！」）
  playShotgun() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    // 1. 散弾の重厚な爆発ノイズ
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.55);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.085));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + 0.5);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(1.35, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.52);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxBus);
    noise.start(now);

    // 2. 超重低音キャノンキック
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.38);

    oscGain.gain.setValueAtTime(1.4, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    osc.connect(oscGain);
    oscGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.4);

    // 3. ポンプアクション（ガシャ・コン！）
    setTimeout(() => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playClick(t, 520, 0.06, 0.35);
      this.playClick(t + 0.11, 880, 0.08, 0.42);
    }, 320);
  }

  // カラス型けすじーの不気味な鳴き声（カァァッ！）
  playCrowCaw() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.linearRampToValueAtTime(420, now + 0.28);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  // 犬型3つ首けすじーの唸り声（グルルル…ガウッ！）
  playDogGrowl() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(165, now + 0.15);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.35);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  // 巨大クモの毒糸射出音（ビシュッ！ベチャッ！）
  playWebShoot() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.28);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.07));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.25);
    filter.Q.setValueAtTime(3.0, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.27);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    noise.start(now);
  }

  // スライムけすじー集合体の粘液蠢き・攻撃音（グチュッ…ブヨォン！）
  playSlimeSquelch() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.32);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    filter.Q.setValueAtTime(4.5, now);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.34);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  // 目玉触手けすじーの怪光線チャージ音（キュゥゥゥン…！）
  playBeamCharge() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(1450, now + 0.55);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.linearRampToValueAtTime(0.25, now + 0.5);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  // 目玉触手けすじーの怪光線ビーム照射音（ビィィィィン！！）
  playBeamFire() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(980, now);
    osc1.frequency.exponentialRampToValueAtTime(420, now + 0.65);

    osc2.type = 'square';
    osc2.frequency.setValueAtTime(142, now);
    osc2.frequency.linearRampToValueAtTime(95, now + 0.65);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.68);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxBus);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.68);
    osc2.stop(now + 0.68);
  }

  // キャタピラ機甲ボスけすじーの重機駆動＆巨腕クラッシュ音（ガゴォン！！）
  playMechaSlam() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    // 金属クラッシュ重低音
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.42);

    gain.gain.setValueAtTime(0.65, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.45);

    this.playClick(now, 380, 0.09, 0.45);
    this.playClick(now + 0.08, 220, 0.12, 0.5);
  }

  playShellCasing() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1800 + Math.random() * 400, now);
    osc.frequency.exponentialRampToValueAtTime(3000, now + 0.06);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  // 空撃ち（カチッ）
  playDryFire() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.04);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  // リロード（カチャ…ジャキン！）
  playReload() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    // マガジン抜く
    this.playClick(now, 450, 0.08, 0.25);
    // マガジン挿入
    this.playClick(now + 0.35, 750, 0.07, 0.35);
    // スライド引く
    this.playClick(now + 0.65, 1100, 0.1, 0.4);
  }

  playClick(time, freq, dur, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.4, time + dur);

    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(time);
    osc.stop(time + dur);
  }

  // 足音（コツ…コツ…）
  playFootstep() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90 + Math.random() * 30, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.07);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  // ゾンビ唸り声（ウアァァァ……）
  playZombieGroan(isBoss = false) {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const baseFreq = isBoss ? 65 : 95 + Math.random() * 20;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 1.2, now + 0.4);
    osc.frequency.linearRampToValueAtTime(baseFreq * 0.7, now + 1.2);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(400, now);
    filter.Q.setValueAtTime(4, now);

    gain.gain.setValueAtTime(0.0, now);
    gain.gain.linearRampToValueAtTime(isBoss ? 0.35 : 0.22, now + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);

    osc.start(now);
    osc.stop(now + 1.2);
  }

  // ゾンビ噛みつき・被弾ダメージ（グチャッ）
  playBite() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    const bufferSize = this.ctx.sampleRate * 0.3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.06));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.8, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    noise.start(now);
  }

  // ジャム発生音（ガチッ…！と噛み込む金属音）
  playJamClick() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    this.playClick(now, 1500, 0.05, 0.4);
    this.playClick(now + 0.07, 260, 0.14, 0.45);
  }

  // 着弾音（敵に弾が当たった時のドスッ・グチャという肉弾着音）
  playFleshHit() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    // 1. 肉片スプラッシュノイズ
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.15);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.035));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(300, now + 0.12);
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.75, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxBus);
    noise.start(now);

    // 2. 肉体衝撃の重低音（ドスッ）
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.14);

    gain.gain.setValueAtTime(0.85, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  // クリティカルヘッドショット着弾音（頭蓋骨粉砕＆甲高いクリティカルヒット音）
  playHeadshotHit() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    // 1. 強烈な肉弾クラッシュノイズ
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.22);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.05));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.Q.setValueAtTime(2.5, now);
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.9, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxBus);
    noise.start(now);

    // 2. 爽快なクリティカル高周波ピン音
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);

    oscGain.gain.setValueAtTime(0.7, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(oscGain);
    oscGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  // ドア開閉音（ギィィ…バタン）連打によるSE重複防止ガード付き
  playDoor() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    if (this.lastDoorSoundTime && (now - this.lastDoorSoundTime) < 0.8) {
      return;
    }
    this.lastDoorSoundTime = now;

    // ドアノブ（カチャ）
    this.playClick(now, 500, 0.08, 0.3);

    // 軋み（ギィィ…）
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now + 0.2);
    osc.frequency.linearRampToValueAtTime(320, now + 1.0);
    gain.gain.setValueAtTime(0.01, now + 0.2);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.5);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now + 0.2);
    osc.stop(now + 1.2);

    // バタン！（閉まる重い音）
    setTimeout(() => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const thud = this.ctx.createOscillator();
      const thudGain = this.ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(110, t);
      thud.frequency.exponentialRampToValueAtTime(25, t + 0.25);
      thudGain.gain.setValueAtTime(0.8, t);
      thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      thud.connect(thudGain);
      thudGain.connect(this.sfxBus);
      thud.start(t);
      thud.stop(t + 0.3);
    }, 1300);
  }

  // アイテム取得・メニュー決定音（ピッ / チャリン）
  playItemGet() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1320, now + 0.08);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  // 心音（ドクン…ドクン…）
  playHeartbeat() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(65, now);
    osc1.frequency.exponentialRampToValueAtTime(20, now + 0.12);
    gain1.gain.setValueAtTime(0.5, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc1.connect(gain1);
    gain1.connect(this.sfxBus);
    osc1.start(now);
    osc1.stop(now + 0.12);

    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(55, now + 0.18);
    osc2.frequency.exponentialRampToValueAtTime(20, now + 0.3);
    gain2.gain.setValueAtTime(0.35, now + 0.18);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc2.connect(gain2);
    gain2.connect(this.sfxBus);
    osc2.start(now + 0.18);
    osc2.stop(now + 0.3);
  }

  // ファイル再生（ボイス・ジングル）
  playFile(src, volume = 0.8) {
    try {
      const audio = new Audio(src);
      audio.volume = Math.max(0, Math.min(1, volume * this.vol.master * this.vol.voice));
      audio.play().catch(e => console.log('Audio autoplay prevented', e));
      return audio;
    } catch (e) {
      console.warn('Audio play error:', e);
      return null;
    }
  }

  // 添付1：けすじー被ダメージ時ボイス（「痛」）
  playKesujiDamage() {
    this.playFile('assets/audio/kesuji_damage.mp3', 0.95);
  }

  // 添付2：けすじー撃破時ボイス（「イクー」）
  playKesujiDeath() {
    this.playFile('assets/audio/kesuji_death.mp3', 1.0);
  }

  // 添付3：けすじーがプレイヤーを発見した時のボイス（「ケツ穴ペロペロペペロンチーノ」）
  playKesujiSpot() {
    this.playFile('assets/audio/kesuji_spot.mp3', 1.0);
  }

  // 添付4：けすじー待機時の定期ボイス（「お尻の穴な、あ」）
  playKesujiIdle() {
    const now = Date.now();
    if (this._lastIdleVoiceTime && now - this._lastIdleVoiceTime < 2000) return;
    this._lastIdleVoiceTime = now;
    this.playFile('assets/audio/kesuji_idle.mp3', 0.9);
  }

  // ---------- 短いノイズ／音程の部品 ----------
  noise(dur, type, f0, f1, vol, q = 1, delay = 0, bus = this.sfxBus) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    if (!this._noise) { const b = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this._noise = b; }
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this._noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  tone(freq, f1, dur, type, vol, delay = 0, bus = this.sfxBus, attack = 0.005) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }

  playDodge() { this.noise(0.28, 'bandpass', 500, 1800, 0.5, 1.2); this.noise(0.12, 'lowpass', 300, 120, 0.6, 1, 0.22); }
  playSwing(heavy) { this.noise(heavy ? 0.32 : 0.2, 'bandpass', heavy ? 350 : 900, heavy ? 1100 : 3200, 0.6, 1.6, 0.06); }
  playMeleeHit(heavy) { this.tone(heavy ? 120 : 190, 40, heavy ? 0.3 : 0.16, 'triangle', heavy ? 1.2 : 0.7); this.noise(0.14, 'lowpass', 1800, 200, heavy ? 0.9 : 0.6); if (!heavy) this.noise(0.1, 'highpass', 3500, 6000, 0.25); }
  playPerfect() { this.tone(1300, 1250, 0.7, 'sine', 0.22); this.tone(1950, 1900, 0.9, 'sine', 0.14, 0.03); this.noise(0.8, 'lowpass', 900, 70, 0.5); }
  playFocus() { this.tone(220, 55, 0.9, 'sawtooth', 0.22); this.tone(880, 1320, 0.8, 'sine', 0.16); }
  playStagger() { this.tone(520, 780, 0.14, 'square', 0.09); this.tone(780, 1040, 0.18, 'square', 0.08, 0.08); }
  playUpgrade() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.35, 'triangle', 0.22, i * 0.09)); this.noise(0.3, 'highpass', 2500, 5000, 0.2, 1, 0.02); }
  playUI() { this.tone(660, 700, 0.06, 'triangle', 0.16); }
  playThunder() { this.noise(2.6, 'lowpass', 420, 45, 0.55, 0.7, 0.3); }

  // ---------- 状況で厚みが変わる音楽（探索 → 戦闘 → ボス） ----------
  startAmbientDrone() {
    if (!this.ctx || this.music) return;
    this.resume();
    const c = this.ctx, mk = v => { const g = c.createGain(); g.gain.value = v; g.connect(this.musicBus); return g; };
    const m = this.music = { calm: mk(0.0001), combat: mk(0.0001), boss: mk(0.0001), rain: mk(0.0001), step: 0, next: c.currentTime + 0.1, mood: 'calm', level: 0 };
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 170; f.connect(m.calm);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 70; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    [[55, 'sawtooth'], [55.4, 'sawtooth'], [82.6, 'triangle'], [58.27, 'sine']].forEach(([h, t]) => { const o = c.createOscillator(), g = c.createGain(); o.type = t; o.frequency.value = h; g.gain.value = 0.16; o.connect(g); g.connect(f); o.start(); });
    this.noise(0.01, 'lowpass', 100, 100, 0.0002);
    const r = c.createBufferSource(), rf = c.createBiquadFilter(); r.buffer = this._noise; r.loop = true; rf.type = 'bandpass'; rf.frequency.value = 2400; rf.Q.value = 0.35; r.connect(rf); rf.connect(m.rain); r.start();
    this.musicTimer = setInterval(() => this.tickMusic(), 60);
  }

  // mood: calm / boss / chase, level: 0..1 の緊張度
  setMusic(mood, level, rain) {
    const m = this.music; if (!m) return;
    m.mood = mood; m.level = level;
    const t = this.ctx.currentTime, boss = (mood !== 'calm') ? level : 0;
    m.calm.gain.setTargetAtTime(0.75 - 0.35 * level, t, 0.8); m.combat.gain.setTargetAtTime(mood === 'calm' ? level * 0.6 : 0.0001, t, 0.5);
    m.boss.gain.setTargetAtTime(boss * 0.62, t, 0.5); m.rain.gain.setTargetAtTime(rain ? 0.085 : 0.0001, t, 0.6);
  }

  tickMusic() {
    const m = this.music, c = this.ctx; if (!m || c.state !== 'running') return;
    if (m.next < c.currentTime) m.next = c.currentTime + 0.05;
    while (m.next < c.currentTime + 0.18) {
      const d = m.next - c.currentTime, s = m.step++, bar = Math.floor(s / 16) % 4, i = s % 16;
      const roots = [55, 51.91, 58.27, 49], root = roots[bar];
      if (i === 0 && bar % 2 === 0 && Math.random() < 0.7) { const n = [440, 466.2, 659.3, 622.3, 329.6][Math.floor(Math.random() * 5)]; this.tone(n, n * 0.998, 3.2, 'sine', 0.07, d, m.calm, 0.02); this.tone(n * 2.01, n * 2, 1.6, 'sine', 0.018, d, m.calm, 0.02); }
      if (m.level > 0.05) {
        if (m.mood === 'calm') {
          if (i % 4 === 0) this.tone(root * (i === 12 ? 1.19 : 1), root, 0.32, 'sawtooth', 0.2, d, m.combat);
          if (i % 8 === 0) this.tone(95, 34, 0.24, 'sine', 0.7, d, m.combat);
          if (i % 4 === 2) this.noise(0.05, 'highpass', 6000, 5000, 0.07, 1, d, m.combat);
        } else {
          const seq = [1, 1, 2, 1, 1.19, 1, 2, 1.41, 1, 1, 2, 1, 1.5, 1.41, 1.19, 1];
          this.tone(root * seq[i], root * seq[i] * 0.99, 0.14, 'sawtooth', 0.17, d, m.boss);
          if (i % 4 === 0) this.tone(130, 36, 0.2, 'sine', 0.95, d, m.boss);
          if (i % 8 === 4) this.noise(0.17, 'bandpass', 1900, 900, 0.42, 0.7, d, m.boss);
          if (i % 2 === 0) this.noise(0.035, 'highpass', 7500, 6500, 0.1, 1, d, m.boss);
          if (i === 0) for (const k of [1, 1.19, 1.5]) this.tone(root * 4 * k, root * 4 * k * 0.985, 1.5, 'sawtooth', 0.045, d, m.boss, 0.06);
          if (bar === 3 && i > 11) this.tone(200 - (i - 12) * 28, 60, 0.13, 'sine', 0.6, d, m.boss);
        }
      }
      m.next += m.mood === 'chase' ? 0.098 : m.mood === 'boss' ? 0.108 : 0.135;
    }
  }

  stopMusic() { if (this.music) { const t = this.ctx.currentTime; ['calm', 'combat', 'boss', 'rain'].forEach(k => this.music[k].gain.setTargetAtTime(0.0001, t, 0.4)); } }

  // ロケットランチャー発射音（シュゴォォォッ！！＋重低音噴射）
  playRocketLaunch() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.85);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.28));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + 0.25);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.8);
    filter.Q.setValueAtTime(1.8, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(1.1, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.82);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    noise.start(now);

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.55);
    oscGain.gain.setValueAtTime(0.95, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(oscGain);
    oscGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  // 大爆発音（ドゴォォォォン！！ 車爆破＆ロケット着弾）
  playExplosion() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 1.2);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.32));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 1.1);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(1.5, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 1.15);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    noise.start(now);

    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(18, now + 0.9);
    subGain.gain.setValueAtTime(1.4, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    sub.connect(subGain);
    subGain.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.96);
  }
}

window.soundManager = new SoundManager();
