/**
 * VideoPlayer.js - 液晶ムービーの再生制御
 *
 * - <video> は裏で動かすだけで、液晶には canvas に描き写した絵を出す。
 *   拡大中の <video> を直接見せると、端末によっては映像だけ黒くなるため。
 * - 実際に絵が出せるようになるまで前の画面を残す（黒い画面を見せない）
 * - 読み込みが遅い・再生を拒否された・途中で止まった時は、静止画と時計で演出を続ける
 * - 動画は先に blob として読み込み、演出の頭出しを待たせない
 * - play() はムービーの終了・スキップ・失敗のいずれでも必ず解決する（遊技を止めない）
 * - holdAt を渡すと、その秒数で一時停止した時点で解決する（ボタン待ちに使う）
 */

const dir = 'assets/video/';

/** この順に先読みする（リーチで先に使うものから） */
export const VIDEO_MANIFEST = Object.freeze({
  device: `${dir}device.mp4`,
  evolve: `${dir}evolve.mp4`,
  climax_sp: `${dir}climax.mp4`,
  battle_intro: `${dir}battle_intro.mp4`,
  battle: `${dir}battle.mp4`,
  mission: `${dir}mission.mp4`,
  heart: `${dir}heart.mp4`,
  logo: `${dir}logo.mp4`,
  golden: `${dir}golden.mp4`,
  mv: `${dir}mv.mp4`,
  stage_normal: `${dir}stage_normal.mp4`,
  stage_rush: `${dir}stage_rush.mp4`,
  stage_lt: `${dir}stage_lt.mp4`
});

const W = 843;
const H = 576;
const FIRST_FRAME_MS = 1600; // これを過ぎても絵が出なければ静止画で始める
const STALL_MS = 1500;       // 再生中にこれだけ止まったら時計で進める

/** 枠いっぱいに描く（object-fit: cover 相当）。描ける絵が無ければ false */
export function paintCover(ctx, src, zoom = 1) {
  const w = src.videoWidth || src.naturalWidth;
  const h = src.videoHeight || src.naturalHeight;
  if (!w || !h) return false;
  if ('readyState' in src && (src.readyState < 2 || src.seeking)) return false;
  const k = Math.max(W / w, H / h) * zoom;
  ctx.drawImage(src, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
  return true;
}

export class VideoPlayer {
  constructor(options = {}) {
    this.options = { basePath: '', volume: 1, muted: false, ...options };
    this.manifest = { ...VIDEO_MANIFEST };
    this.blobs = new Map();
    this.layers = [];
    this.active = 0;
    this.session = null;
    this.clipVolume = 1;
    this.stills = new Map();
    this.screen = null; // いま液晶に映している <video>
    if (this.options.container) this.mount(this.options.container);
  }

  get isPlaying() {
    return !!this.session;
  }

  mount(target) {
    if (typeof document === 'undefined') return;
    const host = typeof target === 'string' ? document.querySelector(target) : target;
    if (!host) return;
    this.wrapper = document.createElement('div');
    this.wrapper.className = 'lcd-video';
    this.layers = [0, 1].map(() => {
      const v = document.createElement('video');
      v.playsInline = true;
      v.preload = 'auto';
      v.className = 'lcd-video-layer';
      this.wrapper.appendChild(v);
      return v;
    });
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'lcd-video-screen';
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.wrapper.appendChild(this.canvas);
    this.wrapper.addEventListener('click', () => {
      if (this.session?.allowSkip) this.skip();
    });
    host.appendChild(this.wrapper);
  }

  resolvePath(key) {
    const path = this.manifest[key] || key;
    return this.options.basePath ? `${this.options.basePath}/${path}`.replace(/\/+/g, '/') : path;
  }

  srcFor(key) {
    return this.blobs.get(key) || this.resolvePath(key);
  }

  /** 動画が出せない時に代わりに見せる静止画 */
  stillFor(key) {
    let img = this.stills.get(key);
    if (!img) {
      img = new Image();
      img.src = this.resolvePath(key).replace('video/', 'img/still/').replace(/\.mp4$/, '.webp');
      this.stills.set(key, img);
    }
    return img;
  }

  /** 演出で使う順に1本ずつ取り込む */
  async preload(keys = Object.keys(this.manifest)) {
    if (typeof Image !== 'undefined') keys.forEach(k => this.stillFor(k));
    if (typeof fetch === 'undefined' || typeof URL === 'undefined') return;
    for (const key of keys) {
      if (this.blobs.has(key)) continue;
      try {
        const res = await fetch(this.resolvePath(key));
        if (res.ok) this.blobs.set(key, URL.createObjectURL(await res.blob()));
      } catch (e) {
        console.warn(`[VideoPlayer] preload failed: ${key}`, e);
      }
    }
  }

  _applyVolume(v) {
    v.volume = Math.max(0, Math.min(1, this.options.volume * this.clipVolume));
    v.muted = this.options.muted || this.clipVolume === 0;
  }

  /** 動画を入れて頭出しする。同じ動画が読めているなら読み直さない */
  _load(v, key, start) {
    if (v._key !== key || v.error || v.readyState < 2) {
      const src = this.srcFor(key);
      if (v.getAttribute('src') !== src || v.error) v.src = src;
      v._key = key;
    }
    const seek = () => {
      if (v._key === key && Math.abs(v.currentTime - start) > 0.04) v.currentTime = start;
    };
    if (v.readyState >= 1) seek();
    else v.addEventListener('loadedmetadata', seek, { once: true });
  }

  /** 次に play() する動画を裏で頭出ししておく。準備できるか ms が過ぎたら解決 */
  prepare(key, start = 0, ms = 900) {
    if (!this.wrapper) return Promise.resolve();
    const v = this.layers[(this.active + 1) % 2];
    v.pause();
    this._load(v, key, start);
    const t0 = performance.now();
    return new Promise(resolve => {
      const check = () => {
        if ((v.readyState >= 3 && !v.seeking) || performance.now() - t0 > ms) resolve();
        else setTimeout(check, 40);
      };
      check();
    });
  }

  /**
   * @param {string} key マニフェストのキー
   * @param {object} o start/end/holdAt(秒), rate, volume(0..1), allowSkip, cues:[{time,callback}], timeout(ms)
   * @returns {Promise<boolean>} 最後まで再生できたら true
   */
  play(key, o = {}) {
    this._finish(false);
    const {
      start = 0, end = 0, holdAt = 0, rate = 1, volume = 1,
      allowSkip = false, cues = [], fade = 160, timeout = 25000
    } = o;
    if (!this.wrapper) return new Promise(r => setTimeout(() => r(false), 300));

    this.clipVolume = volume;
    this.active = (this.active + 1) % 2;
    const v = this.layers[this.active];

    return new Promise(resolve => {
      const now = performance.now();
      const s = {
        v, key, resolve, allowSkip, start, end, holdAt, rate, fade,
        cues: cues.map(c => ({ ...c, done: c.time < start })),
        shown: false, clock: null, lastT: -1, movedAt: now
      };
      this.session = s;
      s.timer = setTimeout(() => this.session === s && this._finish(false), timeout);
      s.onEnded = () => this.session === s && this._finish(true);
      s.onError = () => this.session === s && this._useClock(s);

      this._load(v, key, start);
      v.loop = false;
      v.defaultPlaybackRate = rate; // 読み込み直後に playbackRate が 1 へ戻されるのを防ぐ
      v.playbackRate = rate;
      this._applyVolume(v);
      v.addEventListener('ended', s.onEnded);
      v.addEventListener('error', s.onError);

      v.play().catch(() => {
        if (this.session !== s) return;
        // 音声付き自動再生が拒否された場合は無音で続ける
        v.muted = true;
        v.play().catch(() => this.session === s && this._useClock(s));
      });
      this._run();
    });
  }

  /** 動画が進まない時に、演出の時間だけを時計で進める */
  _useClock(s) {
    if (s.clock) return;
    s.clock = { at: performance.now(), from: Math.max(s.start, s.lastT) };
    console.warn(`[VideoPlayer] ${s.key}: 動画が進まないため静止画で続行します`);
  }

  _run() {
    if (this._raf) return;
    let prev = performance.now();
    const loop = now => {
      this._raf = null;
      const gap = now - prev;
      prev = now;
      this._tick(now, gap);
      if (this.session || this.wrapper.classList.contains('on')) this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  _tick(now, gap) {
    const s = this.session;
    if (!s) {
      // 区間が終わった後も、次の映像か hide() までは動かしたまま見せる
      if (this.screen && !this.screen.paused) this._paint(this.screen, 1);
      return;
    }
    const { v } = s;
    if (gap > 400) s.movedAt += gap; // 別タブに居た・重かった時間は「停止」に数えない
    let t = v.currentTime;
    if (!s.clock) {
      const ready = v.readyState >= 2 && !v.seeking && t >= s.start - 0.3;
      if (ready && t !== s.lastT) {
        s.lastT = t;
        s.movedAt = now;
      } else if (now - s.movedAt > (s.shown ? STALL_MS : FIRST_FRAME_MS)) {
        this._useClock(s);
      }
      if (!ready) t = s.start;
    }
    if (s.clock) t = s.clock.from + (now - s.clock.at) / 1000 * s.rate;

    this._show(s, now, t);

    for (const c of s.cues) {
      if (!c.done && t >= c.time) {
        c.done = true;
        try { c.callback(t); } catch (e) { console.error('[VideoPlayer] cue error', e); }
      }
    }
    if (this.session !== s) return;
    if (s.holdAt && t >= s.holdAt) {
      v.pause();
      this._release(s, true);
    } else if ((s.end && t >= s.end) || (s.clock && !s.end && !s.holdAt && t >= (v.duration || s.start + 4))) {
      this._finish(true);
    }
  }

  /** 映せる絵があれば液晶に出す。最初の1枚が描けて初めて画面を切り替える */
  _show(s, now, t) {
    const on = this.wrapper.classList.contains('on');
    // 前の映像の上に重ねていき、黒を挟まずに切り替える
    const alpha = !on && !s.shown ? 1 : Math.min(1, s.shown ? (now - s.shownAt) / s.fade + 0.1 : 0.1);
    let drawn = !(s.clock && s.useStill) && s.v.readyState >= 2 && !s.v.seeking
      && (s.clock ? !s.v.paused || s.shown : s.lastT >= 0) && this._paint(s.v, alpha);
    if (!drawn && s.clock && (!s.shown || s.useStill)) {
      s.useStill = true;
      drawn = this._paint(this.stillFor(s.key), alpha, 1.04 + (t - s.start) * 0.012);
    }
    if (!drawn || s.shown) return;
    s.shown = true;
    s.shownAt = on ? now : now - s.fade;
    this.screen = s.useStill ? null : s.v;
    this.layers.forEach(l => { if (l !== s.v) l.pause(); });
    this.wrapper.style.transitionDuration = `${on ? 0 : s.fade}ms`;
    this.wrapper.classList.add('on');
  }

  _paint(src, alpha, zoom = 1) {
    this.ctx.globalAlpha = alpha;
    return paintCover(this.ctx, src, zoom);
  }

  /** セッションだけ終える（映像は最後のコマのまま残す） */
  _release(s, ok) {
    clearTimeout(s.timer);
    s.v.removeEventListener('ended', s.onEnded);
    s.v.removeEventListener('error', s.onError);
    if (this.session === s) this.session = null;
    s.resolve(ok);
  }

  _finish(ok) {
    const s = this.session;
    if (!s) return;
    this._release(s, ok);
  }

  skip() {
    this._finish(true);
  }

  /** 映像を消してリール画面に戻す */
  hide(fade = 200) {
    this._finish(false);
    if (!this.wrapper) return;
    this.wrapper.style.transitionDuration = `${fade}ms`;
    this.wrapper.classList.remove('on');
    this.screen = null;
    setTimeout(() => {
      if (!this.session && !this.wrapper.classList.contains('on')) this.layers.forEach(v => v.pause());
    }, fade + 20);
  }

  stop() {
    this.hide(0);
  }

  pause() {
    this.layers[this.active]?.pause();
  }

  resume() {
    this.layers[this.active]?.play().catch(() => {});
  }

  /** 現在の映像を指定倍率でゆっくりにする */
  setRate(rate) {
    const v = this.layers[this.active];
    if (v) v.playbackRate = rate;
  }

  fadeVolume(to = 0, ms = 600) {
    const from = this.clipVolume;
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      this.clipVolume = from + (to - from) * k;
      const v = this.layers[this.active];
      if (v) v.volume = Math.max(0, Math.min(1, this.options.volume * this.clipVolume));
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }

  /** 最初の操作の中で両レイヤーの音声再生許可を取る */
  unlock() {
    this.layers.forEach(v => {
      if (v.src || this.session) return;
      v.src = this.srcFor('device');
      v.muted = true;
      v.play().then(() => { if (!this.session) v.pause(); }).catch(() => {});
    });
  }

  setVolume(volume) {
    this.options.volume = Math.max(0, Math.min(1, volume));
    this.layers.forEach(v => this._applyVolume(v));
  }

  setMute(muted) {
    this.options.muted = !!muted;
    this.layers.forEach(v => this._applyVolume(v));
  }

  destroy() {
    this.stop();
    this.wrapper?.remove();
    this.blobs.forEach(u => URL.revokeObjectURL(u));
    this.blobs.clear();
    this.layers = [];
  }
}

export default VideoPlayer;
