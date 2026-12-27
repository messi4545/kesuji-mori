/**
 * ReelAnimation.js - 3図柄ドラムの表示と停止制御
 *
 * 各列は 1〜9 の図柄が並ぶ輪。位置 pos は「何番目の図柄が中央にあるか」の実数で持ち、
 * 停止は必ず目標図柄へ減速して入り、最後に少し行き過ぎて戻る。
 */
export const SYMBOLS = [
  { id: 1, name: 'けすじー', tone: 'red' },
  { id: 2, name: 'メッシ', tone: 'blue' },
  { id: 3, name: 'メイシー', tone: 'red' },
  { id: 4, name: 'キタCUE', tone: 'blue' },
  { id: 5, name: 'ケスモン', tone: 'red' },
  { id: 6, name: 'ドラグ', tone: 'blue' },
  { id: 7, name: '神ケスモン', tone: 'gold' },
  { id: 8, name: 'ダーク', tone: 'blue' },
  { id: 9, name: 'オーバード', tone: 'red' }
];

const N = SYMBOLS.length;
const STEP = 300; // 図柄1個ぶんの送り(px)
const mod = v => ((v % N) + N) % N;

export class ReelAnimation {
  constructor({ container, onReelStop, onTenpai } = {}) {
    this.container = container;
    this.onReelStop = onReelStop || (() => {});
    this.onTenpai = onTenpai || (() => {});
    this.cols = [];
    this.raf = 0;
    if (container) this.init();
  }

  init() {
    const card = s => `
      <div class="sym sym-${s.tone}" data-id="${s.id}">
        <div class="sym-art" style="background-image:url('assets/img/sym${s.id}.webp')"></div>
        <div class="sym-num" data-n="${s.id}">${s.id}</div>
        <div class="sym-name">${s.name}</div>
      </div>`;
    const special = `
      <div class="sym sym-chain" data-id="chain"><div class="sym-art" style="background-image:url('assets/img/evo2.webp')"></div>
      <div class="sym-num sym-num-chain" data-n="連">連</div></div>`;
    this.container.innerHTML = `
      <div class="reels" id="reels-stage">
        ${[0, 1, 2].map(i => `<div class="reel" data-col="${i}">${SYMBOLS.map(card).join('')}${i === 1 ? special : ''}</div>`).join('')}
        <div class="reach-line"></div>
      </div>`;
    this.stage = this.container.querySelector('.reels');
    this.cols = [...this.container.querySelectorAll('.reel')].map((el, i) => ({
      el, i,
      cards: [...el.querySelectorAll('.sym:not(.sym-chain)')],
      chain: el.querySelector('.sym-chain'),
      pos: [2, 6, 4][i],
      v: 0,
      mode: 'stop'
    }));
    this.cols.forEach(c => this._place(c));
  }

  _place(c) {
    const blur = Math.abs(c.v) > 0.09;
    if (blur !== c.blur) {
      c.blur = blur;
      c.el.classList.toggle('blur', blur);
    }
    for (let k = 0; k < N; k++) {
      let d = mod(k - c.pos);
      if (d > N / 2) d -= N;
      const el = c.cards[k];
      if (Math.abs(d) > 1.6) {
        if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
        continue;
      }
      el.style.visibility = 'visible';
      // 円筒に沿って上下の図柄を奥へ倒す
      el.style.transform = `translateY(${-d * STEP}px) rotateX(${d * 34}deg) scale(${1 - Math.abs(d) * 0.1})`;
      el.style.opacity = 1 - Math.min(0.62, Math.abs(d) * 0.55);
    }
  }

  _run() {
    if (this.raf) return;
    let last = performance.now();
    const tick = now => {
      const f = Math.min(3, (now - last) / 16.667);
      last = now;
      let active = false;
      for (const c of this.cols) {
        if (c.mode === 'stop') continue;
        active = true;
        if (c.mode === 'spin') {
          c.v += (c.target - c.v) * 0.14 * f;
          c.pos += c.v * f;
        } else if (c.mode === 'ease') {
          const k = Math.min(1, (now - c.t0) / c.dur);
          const next = c.from + (c.to - c.from) * c.ease(k);
          c.v = (next - c.pos) / f;
          c.pos = next;
          if (k >= 1) {
            c.pos = mod(c.to);
            c.v = 0;
            c.mode = 'stop';
            const done = c.done;
            c.done = null;
            done?.();
          }
        }
        this._place(c);
      }
      this.raf = active ? requestAnimationFrame(tick) : 0;
    };
    this.raf = requestAnimationFrame(tick);
  }

  startSpin(speed = 0.42) {
    this.resetTenpai();
    this.cols.forEach(c => this._spin(c, speed));
  }

  _spin(c, speed) {
    if (c.chain) c.chain.classList.remove('show');
    c.el.classList.remove('chained');
    c.el.querySelector('.hit')?.classList.remove('hit');
    c.mode = 'spin';
    c.target = speed;
    this._run();
  }

  spinColumn(i, speed) {
    this._spin(this.cols[i], speed);
  }

  _ease(c, to, dur, ease) {
    return new Promise(resolve => {
      c.done?.();
      Object.assign(c, { mode: 'ease', from: c.pos, to, dur, ease, t0: performance.now(), done: resolve });
      this._run();
    });
  }

  /** symbol(1..9) を中央に止める */
  async stopReel(i, symbol, dur = 380) {
    const c = this.cols[i];
    if (symbol === 'chain') {
      c.mode = 'stop';
      c.el.classList.add('chained');
      c.chain.classList.add('show');
      this.onReelStop(i, symbol);
      return;
    }
    const k = Math.max(0, SYMBOLS.findIndex(s => s.id === symbol));
    const to = c.pos + mod(k - c.pos) + (mod(k - c.pos) < 1.2 ? N : 0);
    c.pos = to - Math.min(to - c.pos, 2.4); // 遠くても待たせない
    // 行き過ぎて戻る停止
    await this._ease(c, to, dur, x => {
      const s = 1.5;
      const y = x - 1;
      return y * y * ((s + 1) * y + s) + 1;
    });
    c.cards[k].classList.remove('land');
    void c.cards[k].offsetWidth;
    c.cards[k].classList.add('land');
    this.onReelStop(i, symbol);
  }

  /** リーチ中の中図柄。target の手前 `before` 個から1コマずつゆっくり送る */
  async crawlMiddle(target, before = 3, beat = 620) {
    const c = this.cols[1];
    const k = SYMBOLS.findIndex(s => s.id === target);
    const start = k - before;
    c.pos = start - 1;
    for (let n = 0; n < before; n++) {
      await this._ease(c, start + n, beat, x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2));
    }
  }

  setTenpai(symbol) {
    this.stage.classList.add('tenpai');
    [0, 2].forEach(i => this.cols[i].cards[symbol - 1]?.classList.add('hit'));
    this.onTenpai(symbol);
  }

  resetTenpai() {
    this.stage.classList.remove('tenpai', 'win');
    this.stage.querySelectorAll('.hit').forEach(el => el.classList.remove('hit'));
  }

  celebrate(symbol) {
    this.stage.classList.add('win');
    this.cols.forEach(c => c.cards[symbol - 1]?.classList.add('hit'));
  }

  /** 全回転: 3列を同じ位置で揃えて流す */
  syncSpin(speed = 0.05) {
    this.cols.forEach(c => {
      c.pos = 0;
      c.v = speed;
      c.mode = 'spin';
      c.target = speed;
      c.chain?.classList.remove('show');
      c.el.classList.remove('chained');
    });
    this._run();
  }

  /** 'full' | 'mini' | 'hidden' */
  setView(view) {
    this.stage.classList.toggle('mini', view === 'mini');
    this.stage.classList.toggle('away', view === 'hidden');
  }

  reset() {
    this.resetTenpai();
    this.setView('full');
  }
}
