/**
 * ScreenDirector.js - 液晶演出の進行役
 *
 * ScenarioBuilder が決めた抽選結果 (scenario) を受け取り、保留消化 → 予告 → 擬似連 →
 * リーチ → 当落 → 大当り → RUSH突入/終了 までを、役物・ランプ・音と同期させて再生する。
 * 当落や出玉はここでは一切変えない。
 */
import { ReelAnimation } from './ReelAnimation.js';
import { StageFX, LCD_W, LCD_H } from './StageFX.js';
import { paintCover } from '../media/VideoPlayer.js';
import { Overlay, glyph, sized, wait } from './Overlay.js';

const IMG = n => `assets/img/${n}.webp`;
const EVO = [null, IMG('evo1'), IMG('evo2'), IMG('evo3'), IMG('evo4')];

const lv = (v, d = 'white') => (v && v !== 'NONE' ? v : d).toLowerCase();

const STAGES = {
  NORMAL: { video: 'stage_normal', cls: 'normal', name: '冒険の草原', fx: 'NORMAL' },
  RUSH_LOW: { video: 'stage_rush', cls: 'rush', name: 'けすジーRUSH', fx: 'RUSH' },
  RUSH_HIGH_LT: { video: 'stage_lt', cls: 'lt', name: '超ケスジーRUSH', fx: 'LT' },
  BONUS: { video: 'stage_lt', cls: 'bonus', name: 'BONUS', fx: null }
};

const ZONES = {
  OVERLORD_ZONE: { name: 'オーバードゾーン', cls: 'zone-over', lamp: 'red', img: EVO[3] },
  SUPER_EVOLUTION_ZONE: { name: '超進化ゾーン', cls: 'zone-evo', lamp: 'gold', img: EVO[4] }
};

export class ScreenDirector {
  constructor({ container, cabinet, mediaManager } = {}) {
    this.container = container;
    this.cabinet = cabinet || null;
    this.media = mediaManager || null;
    this.mode = 'NORMAL';
    this.isSpinning = false;
    this.fast = false;
    if (container) this.init();
  }

  get sound() { return this.media?.sound; }
  get video() { return this.media?.video; }

  // ------------------------------------------------------------------ 画面構築

  init() {
    this.container.innerHTML = `
      <div class="lcd-screen-container" id="lcd-screen-container">
        <div class="lcd-stage"><video class="lcd-stage-src" muted loop playsinline></video><canvas class="lcd-stage-video" width="843" height="576"></canvas><div class="lcd-stage-tint"></div></div>
        <div class="lcd-reels"></div>
        <div class="lcd-movie"></div>
        <div class="lcd-hud">
          <div class="hud-stage"></div>
          <div class="hud-rush"></div>
          <div class="hud-reserves"></div>
        </div>
        <div class="lcd-fx-host"></div>
        <div class="lcd-overlay"></div>
      </div>`;
    const q = s => this.container.querySelector(s);
    this.root = q('.lcd-screen-container');
    this.stageEl = q('.lcd-stage');
    this.stageVideo = q('.lcd-stage-src');
    this.stageCtx = q('.lcd-stage-video').getContext('2d');
    this.hud = { stage: q('.hud-stage'), rush: q('.hud-rush'), reserves: q('.hud-reserves') };
    this.movieHost = q('.lcd-movie');
    this.hud.reserves.innerHTML = `
      <div class="orbs orbs-heso">${'<i class="orb"></i>'.repeat(4)}</div>
      <div class="pedestal"><i class="orb now"></i></div>
      <div class="orbs orbs-denchu">${'<i class="orb"></i>'.repeat(4)}</div>`;

    this.reels = new ReelAnimation({
      container: q('.lcd-reels'),
      onReelStop: i => this.sound?.playReelStop(i),
      onTenpai: () => this.sound?.playTenpai()
    });
    this.fx = new StageFX(q('.lcd-fx-host'));
    this.ov = new Overlay(q('.lcd-overlay'));
    this.video?.mount(this.movieHost);
    this._setupScaling();
    this.setMode('NORMAL');
    this._paintStage();
  }

  /** ステージ背景。動画の準備ができるまでは静止画を映す */
  _paintStage() {
    const covered = this.movieHost.querySelector('.lcd-video')?.classList.contains('on');
    if (!covered) {
      if (paintCover(this.stageCtx, this.stageVideo)) this._stagePainted = this._stageKey;
      else if (this._stagePainted !== this._stageKey) {
        const still = this.video?.stillFor(this._stageKey);
        if (still && paintCover(this.stageCtx, still)) this._stagePainted = this._stageKey;
      }
    }
    requestAnimationFrame(() => this._paintStage());
  }

  _setupScaling() {
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = this.container;
      if (w && h) this.root.style.setProperty('--lcd-scale', Math.max(w / LCD_W, h / LCD_H));
    };
    fit();
    new ResizeObserver(fit).observe(this.container);
  }

  /** 遊技状態に合わせてステージ・ランプ・BGMを切り替える */
  setMode(mode) {
    this.mode = mode;
    const st = STAGES[mode] || STAGES.NORMAL;
    this.stageEl.className = `lcd-stage st-${st.cls}`;
    this.root.dataset.mode = st.cls;
    this.hud.stage.textContent = st.name;
    const src = this.video?.srcFor(st.video) || '';
    if (src && this._stageKey !== st.video) {
      this._stageKey = st.video;
      this.stageVideo.src = src;
      this.stageVideo.play().catch(() => {});
    }
    this.fx.setAmbient(st.fx);
    this.cabinet?.setPlayfieldMode(mode);
    this.cabinet?.setBaseLamp({ RUSH_LOW: 'rush', RUSH_HIGH_LT: 'lt', BONUS: 'rainbow' }[mode] || 'idle');
    if (mode !== 'BONUS') this.playStageBgm();
  }

  playStageBgm() {
    if (!this.bgmEnabled) return;
    if (this.mode === 'NORMAL') this.sound?.playBGM('theme', { volume: 0.55 });
    else if (this.mode === 'RUSH_LOW') this.sound?.playBGM('rush', { volume: 0.8 });
    else if (this.mode === 'RUSH_HIGH_LT') this.sound?.playBGM('rush', { volume: 0.95, startTime: this.sound.currentBgmName === 'rush' ? 0 : 62 });
  }

  /** 最初の操作で音が出せるようになってから呼ばれる */
  enableBgm() {
    this.bgmEnabled = true;
    this.playStageBgm();
    this.stageVideo.play().catch(() => {});
  }

  /** RUSH中の残り回転・連チャン・獲得玉 */
  updateRush(stats) {
    const on = stats.state === 'RUSH_LOW' || stats.state === 'RUSH_HIGH_LT';
    this.hud.rush.classList.toggle('on', on);
    if (!on) return;
    this.hud.rush.innerHTML = `
      <div class="rs-left"><small>残り</small><b class="${stats.stRemaining <= 10 ? 'last' : ''}">${stats.stRemaining}</b><small>回</small></div>
      <div class="rs-right"><span><b>${stats.rushStreak}</b> 連</span><span><b>${stats.currentStreakPayout.toLocaleString()}</b> 発</span></div>`;
  }

  updateReserves(heso = [], denchu = []) {
    const paint = (sel, list) => this.hud.reserves.querySelectorAll(`${sel} .orb`).forEach((orb, i) => {
      const icon = list[i]?.icon;
      const cls = `orb${icon ? ` on ic-${icon.toLowerCase()}` : ''}`;
      if (orb.className !== cls) {
        orb.className = cls;
        if (icon && icon !== 'WHITE' && icon !== 'POINT') this.fx.burst(...this._at(orb), { count: 14, power: 6, size: 3 });
      }
    });
    paint('.orbs-heso', heso);
    paint('.orbs-denchu', denchu);
  }

  _at(el) {
    const r = el.getBoundingClientRect();
    const o = this.root.getBoundingClientRect();
    const k = LCD_W / (o.width || 1);
    return [(r.left + r.width / 2 - o.left) * k, (r.top + r.height / 2 - o.top) * k];
  }

  _setCurrent(icon) {
    this.hud.reserves.querySelector('.now').className = `orb now${icon ? ` on ic-${icon.toLowerCase()}` : ''}`;
  }

  // ------------------------------------------------------------------ 共通部品

  t(ms) { return wait(this.fast ? ms * 0.42 : ms); }
  gimmick(pose, ms) { return this.cabinet?.gimmick(pose, ms); }
  lamp(p, ms) { this.cabinet?.setLightingPattern(p, ms); }

  shake(level = 1, ms = 420) {
    this.root.classList.remove('shake1', 'shake2');
    void this.root.offsetWidth;
    this.root.classList.add(level > 1 ? 'shake2' : 'shake1');
    clearTimeout(this._shake);
    this._shake = setTimeout(() => this.root.classList.remove('shake1', 'shake2'), ms);
  }

  impact(color = '#fff', level = 2) {
    this.ov.flash(color, 340);
    this.fx.shockwave(LCD_W / 2, LCD_H / 2, color);
    this.fx.burst(LCD_W / 2, LCD_H / 2, { count: 46 });
    this.shake(level);
    this.sound?.playImpact(level / 2);
  }

  async shutterCut(change) {
    this.sound?.playShutter();
    this.gimmick('shutter', 900);
    await this.ov.shutter(true);
    this.shake(1, 220);
    await change?.();
    await wait(170);
    await this.ov.shutter(false);
  }

  /** 先バレ（入賞した瞬間） */
  sakibare() {
    this.sound?.playKesuBarePokyun();
    if (this.isSpinning) {
      // 変動の途中では、進行中の役物とランプを邪魔しない
      this.ov.flash('#ff2244', 420);
      return;
    }
    this.gimmick('sakiyomi', 1900);
    this.lamp('red', 1900);
    this.cabinet?.rumbleCabinet(700, 'heavy');
    this.ov.show('ov-sakibare', glyph('!'), 900);
    this.fx.lightning(4, '#ff5577');
  }

  revaburu(ms = 1400) {
    this.sound?.playRevaburu(ms / 1000);
    this.cabinet?.rumbleCabinet(ms, 'heavy');
    this.shake(1, ms);
  }

  vFlash() {
    this.sound?.playVFlash();
    this.cabinet?.triggerVFlash();
    this.ov.show('ov-vflash', glyph('V'), 1500);
    this.fx.burst(LCD_W / 2, LCD_H / 2, { count: 90, colors: ['#ff4d6d', '#ffd84d', '#4dff9e', '#4dc3ff', '#d07bff'], power: 18 });
  }

  /**
   * ボタン/レバー待ち。液晶の表示・台のボタン・キー操作のどれでも進む。
   * 押さなくても制限時間で進む。
   */
  prompt(kind = 'normal', { label = '押せ！', ms = 4200 } = {}) {
    const lever = kind === 'lever';
    const look = { normal: 'normal', red: 'red', big: 'big', lever: 'lever', rainbow: 'rainbow' }[kind] || 'normal';
    return new Promise(resolve => {
      let done = false;
      const finish = pressed => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.sound?.stopButtonPrompt();
        this.cabinet?.controls?.hidePrompt();
        this.cabinet?.setButtonPrompt(null);
        this.sound?.playButtonPush();
        el.classList.add('pushed');
        this.fx.shockwave(LCD_W / 2, 330, '#ffffff', 20);
        setTimeout(() => this.ov.drop('prompt'), 110);
        resolve(pressed);
      };
      const el = this.ov.put('prompt', `ov-prompt pk-${look}`, `
        <div class="pk-label">${glyph(lever ? '引け！！' : label)}</div>
        <button type="button" id="active-decision-device" class="pk-device">
          ${lever ? '<i class="pk-lever"><u></u></i>' : '<i class="pk-dome"><b>PUSH</b></i>'}
        </button>
        <div class="pk-time"><i style="animation-duration:${ms}ms"></i></div>`);
      el.querySelector('button').addEventListener('click', () => finish(true));
      this.sound?.startButtonPrompt();
      this.cabinet?.setButtonPrompt(look);
      this.cabinet?.controls?.showPrompt({
        type: { big: 'deka', rainbow: 'rainbow', lever: 'lever' }[look] || 'normal',
        duration: ms + 500,
        onTrigger: () => finish(true)
      });
      const timer = setTimeout(() => finish(false), ms);
    });
  }

  promptKind(chanceUp) {
    return { NORMAL: 'normal', RED: 'red', BIG: 'big', POPUPOUT_LEVER: 'lever', RAINBOW_V: 'rainbow' }[chanceUp?.button] || 'normal';
  }

  async cutIn(chanceUp, text) {
    const c = chanceUp?.cutin;
    if (!c || c === 'NONE') return;
    const level = lv(c);
    this.sound?.playCutIn(level);
    this.lamp(level === 'green' ? 'green' : level, 1500);
    if (level === 'gold' || level === 'rainbow') this.gimmick('wings', 1700);
    await this.ov.cutIn(EVO[{ green: 1, red: 2, gold: 4, rainbow: 4 }[level]] || EVO[2], text, level, 1300);
  }

  async stopSides(sym, gap = 260) {
    await this.reels.stopReel(0, sym.left);
    await this.t(gap);
    await this.reels.stopReel(2, sym.right);
  }

  async tenpai(sym) {
    await this.stopSides(sym);
    this.reels.setTenpai(sym.left);
    this.lamp('red', 1800);
    this.gimmick('reach', 1300);
    this.fx.burst(LCD_W / 2, LCD_H / 2, { count: 30, power: 9 });
    this.shake(1, 260);
    this.ov.show('ov-reach', glyph('リーチ！'), this.fast ? 500 : 950);
    this.reels.spinColumn(1, 0.3);
    await this.t(900);
  }

  // ------------------------------------------------------------------ 1回転

  async playScenario(s) {
    if (this.isSpinning) return { isHit: false };
    this.isSpinning = true;
    try {
      const rush = s.reachType.startsWith('RUSH_');
      this._vDone = !s.flags?.vFlash;
      this._setCurrent(s.reserveIcon);
      this.sound?.playReelSpinStart();
      this.reels.setView('full');
      this.reels.startSpin(rush ? 0.6 : 0.42);

      if (rush) await this.playRushSpin(s);
      else await this.playNormalSpin(s);

      if (s.isHit) await this.playHit(s);
      return { isHit: s.isHit, payout: s.payout, nextState: s.nextState };
    } finally {
      this.sound?.stopReelSpin();
      this.sound?.stopButtonPrompt();
      this.video?.hide();
      this.ov.clear();
      this.fx.clear();
      this.fx.setAmbient(STAGES[this.mode]?.fx);
      this.root.classList.remove('zone-over', 'zone-evo', 'lose', 'freeze');
      this.reels.setView('full');
      if (!s.isHit) this.reels.resetTenpai();
      this._setCurrent(null);
      this.cabinet?.notifyReachEnd();
      this.sound?.resumeBGM();
      this.isSpinning = false;
    }
  }

  async playNormalSpin(s) {
    const type = s.reachType;
    if (type === 'ZENKAITEN') return this.reachZenkaiten(s);

    if (s.flags?.kesuBare) {
      this.lamp('red', 1500);
      this.gimmick('sakiyomi', 1300);
      await this.t(500);
    }
    if (s.flags?.revaburu) {
      this.revaburu(900);
      await this.t(500);
    }
    if (ZONES[s.zone]) await this.enterZone(ZONES[s.zone]);

    await this.stepUp(s);
    for (let n = 2; n <= Math.min(3, s.pseudoChains || 1); n++) await this.pseudo(n);

    switch (type) {
      case 'CHARACTER_SP':
        return /メイシー|捜索/.test(s.reachName) ? this.reachMission(s) : this.reachBattle(s);
      case 'CLIMAX_SP': return this.reachClimax(s);
      case 'REVIVAL': return this.reachRevival(s);
      case 'SUDDEN_DROP': return this.suddenDrop(s);
      case 'NORMAL_REACH': return this.reachNormal(s);
      default:
        await this.stopMiss(s.symbols, s.quick);
    }
    return undefined;
  }

  /** リーチにならない停止。保留が溜まっている時は短縮する */
  async stopMiss(sym, quick) {
    await this.t(this.fast ? 200 : quick ? 220 : 480);
    const stop = quick ? 220 : 320;
    this.reels.stopReel(0, sym.left, stop);
    await this.t(quick ? 110 : 200);
    await this.reels.stopReel(2, sym.right, stop);
    await this.t(quick ? 30 : 90);
    await this.reels.stopReel(1, sym.middle, stop);
    await this.t(quick ? 150 : 300);
  }

  /**
   * 役物直撃: 何の前触れもない変動で、いきなり本体が落ちてきて当り。
   * 台全体が見えるよう、液晶には寄らない。
   */
  async suddenDrop(s) {
    const n = s.symbols.left;
    const other = k => ((n - 1 + k) % 9) + 1;
    const timing = Math.random();
    if (timing < 0.45) {
      await this.t(380 + Math.random() * 500); // 回転中にいきなり
    } else if (timing < 0.75) {
      await this.t(480); // 左右がバラバラに止まって、リーチにもならないと思った所で
      await this.stopSides({ left: n, right: other(3) }, 160);
      await this.t(120);
    } else {
      await this.stopMiss({ left: other(2), right: other(5), middle: other(7) }, false); // ハズレ停止した直後
    }
    await this.chokugeki('役物直撃');
    this.reels.startSpin(0.9);
    await this.t(260);
    await this.settle(s);
  }

  /** 無音のまま役物が落ち、当たった瞬間に全部が鳴って光る */
  async chokugeki(text) {
    this.sound?.stopReelSpin();
    this.sound?.pauseBGM();
    this.lamp('off', 600);
    await Promise.race([this.gimmick('chokugeki', 2600) || wait(200), wait(700)]);
    this.lamp('rainbow', 3200);
    this.impact('#ffffff', 2);
    this.sound?.playKesuBarePokyun();
    this.cabinet?.rumbleCabinet(1100, 'heavy');
    this.fx.confetti(70);
    this._maybeV('last');
    // 液晶の上半分は落ちてきた役物で隠れるので、文字は下に出す
    await this.ov.show('ov-slam low lv-rainbow', `${sized(text, 150)}<small>大当り確定</small>`, this.fast ? 500 : 1300);
  }

  /** ゾーン突入: 鉄扉で画面を切り替え、変動が終わるまで背景を染める */
  async enterZone(z) {
    this.sound?.playMotor(0.5);
    await this.shutterCut(() => {
      this.root.classList.add(z.cls);
      this.fx.setAmbient('ZONE');
    });
    this.lamp(z.lamp, 2600);
    this.gimmick(z.lamp === 'gold' ? 'wings' : 'sakiyomi', 1800);
    this.sound?.playChanceUp(z.lamp);
    await this.ov.show(`ov-zone ${z.cls}`, `<img src="${z.img}" alt=""><div>${glyph(z.name)}<small>突入</small></div>`, this.fast ? 700 : 1500);
  }

  /** ステップアップ予告。段数はリーチの強さに従う（4段目は当り限定） */
  async stepUp(s) {
    const max = { CLIMAX_SP: 3, CHARACTER_SP: 2, REVIVAL: 2, NORMAL_REACH: 1 }[s.reachType] || 0;
    let steps = 0;
    if (max) steps = Math.max(1, max - (Math.random() < 0.35 ? 1 : 0));
    else if (!s.quick && s.reachType === 'NONE' && Math.random() < 0.08) steps = 1;
    if (steps === 3 && s.isHit && Math.random() < 0.3) steps = 4;
    if (!steps || (this.fast && steps < 3)) return;
    await this.t(420);
    const names = ['', 'ケスモン', 'ドラグケスモン', 'オーバードケスモン', '神ケスモン'];
    const levels = ['', 'white', 'green', 'red', 'gold'];
    for (let n = 1; n <= steps; n++) {
      this.sound?.playStepUp(n);
      if (n >= 3) {
        this.shake(1, 260);
        this.lamp(levels[n], 900);
        this.gimmick(n === 4 ? 'crest' : 'sakiyomi', 1100);
      }
      this.ov.put(`step${n}`, `ov-step s${n} lv-${levels[n]}`, `
        <img src="${EVO[n]}" alt=""><span>STEP ${n}</span><b>${names[n]}</b>`);
      await this.t(n >= 3 ? 900 : 520);
    }
    await this.t(260);
    for (let n = 1; n <= steps; n++) this.ov.drop(`step${n}`);
  }

  /** 擬似連: 中図柄に「連」が止まる → 鉄扉が閉じて再始動。3連目は進化ムービー */
  async pseudo(n) {
    await this.t(620);
    await this.reels.stopReel(0, 1 + ((Math.random() * 9) | 0));
    await this.t(160);
    await this.reels.stopReel(1, 'chain');
    this.sound?.playPseudoAdvance(n);
    this.impact('#7dfcff', 1);
    this.gimmick(n >= 3 ? 'pseudo3' : 'pseudo2', n >= 3 ? 2200 : 1700);
    this.cabinet?.rumbleCabinet(600, n >= 3 ? 'heavy' : 'light');
    this.lamp(n >= 3 ? 'red' : 'blue', 1700);
    await this.ov.slam(`×${n}`, n >= 3 ? 'red' : 'blue', this.fast ? 500 : 850, '擬似連');
    if (n >= 3 && !this.fast) {
      this.sound?.pauseBGM();
      this.ov.telop('進化しろ、ケスモン！！', 'red', 1700);
      await this.video?.play('evolve', { start: 0.4, end: 5.7, rate: 1.35, volume: 0.6, allowSkip: true, cues: [
        { time: 2.1, callback: () => { this.ov.flash('#fff', 500); this.gimmick('wings', 2200); } },
        { time: 5.2, callback: () => this.impact('#ffb35c', 2) }
      ] });
      this.sound?.resumeBGM();
    }
    await this.shutterCut(() => this.video?.hide(0));
    this.sound?.playReelSpinStart();
    this.reels.startSpin(0.46);
  }

  _maybeV(point) {
    if (this._vDone) return;
    if (point === 'last' || Math.random() < 0.4) {
      this._vDone = true;
      this.vFlash();
    }
  }

  // ------------------------------------------------------------------ リーチ

  async reachNormal(s) {
    const sym = s.symbols;
    await this.t(500);
    await this.tenpai(sym);
    this.cabinet?.notifyReachStart(false);
    this._maybeV('tenpai');
    if (s.chanceUp?.telop && s.chanceUp.telop !== 'WHITE') this.ov.telop('来い……！', lv(s.chanceUp.telop), 1600);
    // 期待の薄いハズレは引っ張らない
    const cold = !s.isHit && lv(s.chanceUp?.title) === 'white';
    await this.finishMiddle(s, cold ? { before: 2, beat: 400 } : { before: 3 });
  }

  /** 中図柄の決着。ハズレは1コマずれ、当りは最後のひと押しで止まる */
  async finishMiddle(s, { before = 2, beat = 560 } = {}) {
    const sym = s.symbols;
    this.reels.setView('full');
    const target = s.isHit ? sym.left : sym.middle;
    await this.reels.crawlMiddle(target, before, this.fast ? beat * 0.45 : beat);
    this._maybeV('last');
    if (s.isHit) {
      this.sound?.playHeartbeat(1);
      await this.t(360);
    }
    await this.reels.stopReel(1, target, s.isHit ? 260 : 460);
    if (!s.isHit) await this.t(420);
  }

  /** 決着後にリール画面へ戻す */
  async backToReels() {
    this.ov.shutter(false);
    this.video?.hide(160);
    this.root.classList.remove('lose');
    this.reels.setView('full');
    await this.t(200);
  }

  async lose(text, sub) {
    this.sound?.playShatter();
    this.fx.setFocus(null);
    this.fx.crack(LCD_W * 0.52, LCD_H * 0.45);
    this.root.classList.add('lose');
    this.lamp('off', 1700);
    this.gimmick('down', 1700);
    this.shake(1, 300);
    await this.ov.slam(text, 'dark', 1300, sub);
    this.fx.clear();
  }

  /** VS バトルリーチ（ドラグケスモン vs ダークケスモン） */
  async reachBattle(s, { short = false } = {}) {
    const { chanceUp } = s;
    if (!short) {
      await this.t(500);
      await this.tenpai(s.symbols);
    }
    this.cabinet?.notifyReachStart(false);
    this.sound?.pauseBGM();

    await this.shutterCut(() => {
      this.reels.setView('hidden');
      this.ov.put('vs', 'ov-vs', `
        <div class="vs-l"><img src="${EVO[2]}" alt=""><b>ドラグケスモン</b></div>
        <div class="vs-r"><i style="background-image:url('${IMG('sym8')}')"></i><b>ダークケスモン</b></div>
        <div class="vs-x">${glyph('VS')}</div>`);
    });
    this.impact('#ff7755', 1);
    this.lamp(lv(chanceUp?.title) === 'white' ? 'blue' : 'red', 1600);
    this.sound?.playCutIn('red');
    await this.t(short ? 700 : 1400);
    this.ov.drop('vs');

    if (!short) {
      this.ov.title(short ? '疾風バトル' : '宿命の対決', 'VS BATTLE REACH', lv(chanceUp?.title), 1900);
      await this.video?.play('battle_intro', { start: 1.6, end: 4.4, volume: 0.5, cues: [
        { time: 2.9, callback: () => { this.fx.lightning(4, '#c78bff'); this.shake(1, 300); } }
      ] });
    }

    // HPゲージは演出表示。最後の一撃だけが当落で変わる
    const hud = this.ov.put('hp', 'ov-hp', `
      <div class="hp hp-l"><b>ドラグケスモン</b><i><u></u></i></div>
      <div class="hp hp-r"><b>ダークケスモン</b><i><u></u></i></div>`);
    const hp = (side, v) => { hud.querySelector(`.hp-${side} u`).style.width = `${v}%`; };
    requestAnimationFrame(() => { hp('l', 100); hp('r', 100); });
    const strong = lv(chanceUp?.telop) !== 'white';
    const rate = short ? 1.5 : 1.1;

    await this.video?.play('battle', { start: short ? 2.4 : 0.2, holdAt: 7.35, rate, volume: 0.5, cues: [
      { time: 1.0, callback: () => { hp('l', 72); this.shake(1, 240); this.sound?.playImpact(0.5); this.ov.flash('#b06bff', 180); } },
      { time: 2.2, callback: () => { hp('r', 66); this.shake(1, 240); this.sound?.playImpact(0.6); this.ov.flash('#8dff9a', 180); } },
      { time: 3.0, callback: () => this.ov.telop(strong ? 'ここで決める……超進化砲！！' : '負けるもんか……！', lv(chanceUp?.telop), 1700) },
      { time: 3.6, callback: () => { hp('l', 38); this.shake(1, 240); this.sound?.playRiser(1.2); } },
      { time: 4.6, callback: () => { this.gimmick('pseudo3', 1900); this.lamp('green', 1600); this.fx.setFocus('#d6ffe0', 50); } },
      { time: 5.6, callback: () => { hp('r', 34); this.shake(2, 500); this.sound?.playImpact(0.9); } }
    ] });

    if (!short) await this.cutIn(chanceUp, '撃ち抜けぇぇ！！');
    this._maybeV('last');
    await this.prompt(this.promptKind(chanceUp), { label: '押し切れ！' });
    this.fx.setFocus(null);

    if (s.isHit) {
      hp('r', 0);
      this.gimmick('climax_drop', 2600);
      this.lamp('gold', 2600);
      await this.video?.play('battle', { start: 7.9, end: 9.9, volume: 0.7, cues: [
        { time: 8.25, callback: () => { this.impact('#ffd27a', 2); this.cabinet?.rumbleCabinet(900, 'heavy'); this.ov.slam('撃破！！', 'gold', 1300); } }
      ] });
      this.ov.drop('hp');
      await this.shutterCut(() => this.video?.hide(0));
    } else {
      hp('l', 0);
      await this.lose('敗北……', 'ドラグケスモン');
      this.ov.drop('hp');
    }
    await this.backToReels();
    if (!short) await this.finishMiddle(s, { before: 1, beat: 420 });
    else await this.settle(s);
  }

  /** RUSH用: リールを一気に確定させる */
  async settle(s) {
    const { left, middle, right } = s.symbols;
    await Promise.all([this.reels.stopReel(0, left, 240), this.reels.stopReel(1, middle, 240), this.reels.stopReel(2, right, 240)]);
    await this.t(260);
  }

  /** メイシー捜索リーチ（ヘリでネオン街を捜索、反応が近づくほど期待） */
  async reachMission(s) {
    const { chanceUp } = s;
    await this.t(500);
    await this.tenpai(s.symbols);
    this.cabinet?.notifyReachStart(false);
    this.sound?.pauseBGM();
    await this.shutterCut(() => this.reels.setView('hidden'));
    this.ov.title('メイシー捜索リーチ', 'MISSION : SEARCH', lv(chanceUp?.title), 2000);
    this.lamp(lv(chanceUp?.title) === 'white' ? 'blue' : 'red', 1800);

    const radar = this.ov.put('radar', 'ov-radar', `<div class="dish"><i></i><u></u></div><div class="sig">反応 <b>――</b></div>`);
    const sig = (t, c) => {
      radar.querySelector('b').textContent = t;
      radar.dataset.lv = c;
      this.sound?.playTick(1 + c * 0.25);
    };
    await this.video?.play('mission', { start: 2.1, end: 6.9, volume: 0.75, cues: [
      { time: 3.4, callback: () => sig('微弱', 1) },
      { time: 5.0, callback: () => { sig('接近中', 2); this.ov.telop('近いぞ……どこだ、メイシー！', lv(chanceUp?.telop), 1700); } }
    ] });
    await this.cutIn(chanceUp, '見つけ出す！！');
    await this.video?.play('mission', { start: 12.2, holdAt: 15.6, volume: 0.75, cues: [
      { time: 13.4, callback: () => { sig(lv(chanceUp?.lightGuide) === 'red' ? '最大！！' : '接近中', lv(chanceUp?.lightGuide) === 'red' ? 3 : 2); this.fx.setFocus('#ff9ad8', 40); } }
    ] });
    this._maybeV('last');
    await this.prompt(this.promptKind(chanceUp), { label: '捜し出せ！' });
    this.fx.setFocus(null);
    if (s.isHit) {
      sig('発見！', 3);
      this.gimmick('climax_drop', 2600);
      this.lamp('gold', 2600);
      this.impact('#ffb3e6', 2);
      this.ov.slam('発見！！', 'gold', 1500, 'メイシー');
      await this.video?.play('mission', { start: 9.2, end: 11.8, volume: 0.9 });
      this.ov.drop('radar');
      await this.shutterCut(() => this.video?.hide(0));
    } else {
      sig('ロスト', 0);
      await this.lose('見失った……', 'SIGNAL LOST');
      this.ov.drop('radar');
    }
    await this.backToReels();
    await this.finishMiddle(s, { before: 1, beat: 420 });
  }

  /** 最強リーチ: 溜め → 起動 → 超進化ムービー → 神ケスモン紋章の合体で決着 */
  async reachClimax(s, { revival = false } = {}) {
    const { chanceUp } = s;
    await this.t(500);
    await this.tenpai(s.symbols);
    this.sound?.stopReelSpin();
    this.sound?.pauseBGM();
    this.cabinet?.notifyReachStart(true);

    // 溜め
    this.ov.black('charge');
    this.lamp('off', 1300);
    this.sound?.playHeartbeat(2, 0.62);
    await Promise.all([this.t(1000), this.video?.prepare('device', 0.3)]);
    this.reels.setView('hidden');
    this.gimmick('pseudo3', 2500);
    this.lamp('blue', 2400);
    this.sound?.playRiser(1.2);
    this.ov.drop('black');
    this.ov.telop('お前の力……見せてやれ！！', lv(chanceUp?.telop), 1900);
    await this.video?.play('device', { start: 0.3, end: 3.1, rate: 1.15, volume: 0.6, cues: [
      { time: 1.0, callback: () => { this.ov.flash('#c9fbff', 400); this.fx.lightning(4); this.shake(1, 400); } }
    ] });

    // タイトル
    const title = lv(chanceUp?.title);
    this.impact(title === 'gold' ? '#ffe27a' : title === 'red' ? '#ff6a6a' : '#ffffff', 2);
    this.lamp(title === 'white' ? 'green' : title, 2400);
    this.ov.title('超進化', 'オーバードケスモン覚醒リーチ', title, 2100);

    await this.video?.play('climax_sp', { start: 0.2, holdAt: 12.4, volume: 0.9, allowSkip: true, cues: [
      { time: 2.6, callback: () => { this.gimmick('sakiyomi', 1200); this.fx.setFocus('#d9ffcf', 46); } },
      { time: 3.5, callback: () => { this.fx.setFocus(null); this.impact('#c6ffb0', 2); this.gimmick('wings', 3000); this.cabinet?.rumbleCabinet(800, 'heavy'); } },
      { time: 5.5, callback: () => this.ov.telop('これが……オーバードケスモンだ！！', lv(chanceUp?.telop), 1700) },
      { time: 7.0, callback: () => { this.fx.shockwave(LCD_W / 2, LCD_H * 0.55, '#8dff9a', 18); this.shake(1, 700); } },
      { time: 8.5, callback: () => { this.sound?.playMotor(1.2); this.lamp('green', 1500); } },
      { time: 12.0, callback: () => { this.fx.lightning(3, '#7db8ff'); this.shake(1, 300); } }
    ] });

    await this.cutIn(chanceUp, '超・進・化ァァ！！');
    this._maybeV('last');
    this.gimmick('charge', 5200);
    this.ov.black('dim', 'dim');
    await this.prompt(this.promptKind(chanceUp), { label: '覚醒せよ！', ms: 4800 });
    this.ov.drop('dim');

    if (s.isHit && !revival) {
      await this.crestFinish('神ケスモン降臨', 'gold');
      await this.shutterCut(() => this.video?.hide(0));
    } else {
      await this.lose('覚醒ならず……', '超進化');
    }
    await this.backToReels();
    if (!revival) await this.finishMiddle(s, { before: 1, beat: 420 });
  }

  /** 神ケスモン紋章: 台の役物が合体する瞬間に液晶も合わせる */
  async crestFinish(text, level = 'gold', sub = '') {
    this.sound?.playRiser(0.7);
    this.lamp('rainbow', 4200);
    const landed = this.gimmick('crest', 3300);
    await Promise.race([landed || wait(520), wait(900)]);
    this.impact('#fff3c0', 2);
    this.cabinet?.rumbleCabinet(1100, 'heavy');
    this.ov.put('god', 'ov-god', `<div class="rays"></div><img src="${EVO[4]}" alt="">`);
    await wait(this.fast ? 500 : 1100);
    await this.ov.slam(text, level, this.fast ? 700 : 1500, sub);
    this.ov.drop('god');
  }

  /** 復活: 一度ハズレ目を見せて完全消灯、そこから再点灯 */
  async reachRevival(s) {
    const sym = s.symbols;
    const vLater = !this._vDone;
    this._vDone = true; // 告知は復活の瞬間まで伏せる
    const miss = { left: sym.left, right: sym.right, middle: (sym.left % 9) + 1 };
    await this.reachClimax(s, { revival: true });
    await this.finishMiddle({ ...s, isHit: false, symbols: miss }, { before: 1 });
    this.sound?.playPowerDown();
    this.root.classList.add('freeze');
    this.ov.black('pulse');
    this.lamp('off', 2600);
    this.gimmick('down', 2300);
    await wait(1300);
    this.sound?.playKesuBarePokyun();
    this.ov.drop('black', true);
    this.root.classList.remove('freeze');
    this.ov.flash('#fff', 600);
    this.revaburu(900);
    if (vLater) this.vFlash();
    await this.video?.play('heart', { start: 1.6, end: 5.4, rate: 1.2, volume: 0.6, cues: [
      { time: 3.6, callback: () => this.impact('#ff9a7a', 2) }
    ] });
    await this.crestFinish('復活！！', 'rainbow');
    this.video?.hide(100);
    await this.reels.stopReel(1, sym.middle, 420);
  }

  /** 全回転: フリーズ → 紋章合体 → キタCUE */
  async reachZenkaiten(s) {
    const n = s.symbols.left;
    await wait(500);
    this.sound?.stopReelSpin();
    this.sound?.pauseBGM();
    this.sound?.playPowerDown();
    this.root.classList.add('freeze');
    this.lamp('off', 3200);
    this.reels.cols.forEach(c => { c.mode = 'stop'; });
    await wait(700);
    this.ov.black('pulse');
    this.cabinet?.notifyReachStart(true);
    await wait(600);
    this.sound?.playHeartbeat(2, 0.7);
    await wait(1200);
    this.root.classList.remove('freeze');
    this._maybeV('last');
    this.ov.drop('black');
    await this.crestFinish('全回転', 'rainbow', 'プレミアムリーチ');

    this.reels.syncSpin(0.03);
    this.reels.setView('mini');
    this.lamp('rainbow', 14000);
    this.ov.title('キタCUE⇒⇒SKY', '歓喜の全回転', 'rainbow', 2300);
    this.fx.confetti(60);
    await this.video?.play('mv', { start: 26, end: 38.4, volume: 1, cues: [
      { time: 27.6, callback: () => this.ov.telop('3000発 ＋ 超ケスジーRUSH 確定！！', 'rainbow', 3200) },
      { time: 31.0, callback: () => { this.gimmick('fever', 3800); this.fx.confetti(70); this.impact('#ffd1f5', 1); } },
      { time: 35.0, callback: () => { this.fx.confetti(60); this.gimmick('wings', 2500); } }
    ] });
    this.reels.setView('full');
    this.video?.hide(300);
    this.sound?.playRiser(0.8);
    await wait(500);
    await Promise.all([0, 1, 2].map(i => this.reels.stopReel(i, n, 700)));
  }

  // ------------------------------------------------------------------ RUSH中

  async playRushSpin(s) {
    if (s.flags?.kesuBare) this.lamp('red', 700);
    switch (s.reachType) {
      case 'RUSH_INSTANT_HIT': {
        await this.t(260 + Math.random() * 260);
        await this.chokugeki('一撃！！');
        await this.settle(s);
        return;
      }
      case 'RUSH_BATTLE_REACH':
        await this.t(300);
        await this.stopSides(s.symbols, 60);
        this.reels.setTenpai(s.symbols.left);
        this.ov.slam('疾風バトル', 'red', 600);
        this.gimmick('reach', 1000);
        this.lamp('red', 1200);
        await this.t(620);
        await this.reachBattle(s, { short: true });
        return;
      default:
        await this.t(this.fast ? 160 : 330);
        await this.settle(s);
    }
  }

  // ------------------------------------------------------------------ 大当り

  async playHit(s) {
    const n = s.symbols.left;
    this.video?.hide(120);
    this.reels.setView('full');
    this.reels.celebrate(n);
    this.sound?.stopReelSpin();
    this.sound?.playFeverFanfare();
    this.lamp('rainbow', 5000);
    this.gimmick('fever', 4200);
    this.cabinet?.rumbleCabinet(900, 'heavy');
    this.impact(n === 7 ? '#ffe27a' : '#ffffff', 2);
    this.fx.confetti(120);
    await this.t(1300);
    const big = s.payout >= 3000;
    await this.ov.show(`ov-jackpot ${big ? 'big' : ''}`, `
      <div class="rays"></div>
      <div class="jp-t">${glyph(big ? '極 大当り' : '大当り')}</div>
      <div class="jp-n">${glyph(s.payout.toLocaleString())}<small>発</small></div>`, this.fast ? 1000 : 2300);
  }

  /**
   * 大当りラウンド。payRound() を1ラウンドごとに呼び、払い出しはエンジンが行う。
   */
  async playBonus(bonus, payRound) {
    this.setMode('BONUS');
    this.sound?.stopBGM();
    this.reels.setView('hidden');
    this.isBonus = true;
    this.countBoost = 0;
    this.cabinet?.setAttacker(true);
    const total = bonus.totalRounds || 10;
    const goal = bonus.targetPayout;
    this.video?.play('mv', { start: goal >= 3000 ? 0 : 5, end: 39.8, volume: 0.9, timeout: 60000 });
    const el = this.ov.put('bonus', `ov-bonus ${goal >= 3000 ? 'big' : ''}`, `
      <div class="bn-round"><b>1</b><small>ROUND</small></div>
      <div class="bn-aim">右打ち ▶▶▶</div>
      <div class="bn-count">${'<i></i>'.repeat(10)}</div>
      <div class="bn-pay"><b>0</b><small>発 GET</small></div>`);
    const dots = [...el.querySelectorAll('.bn-count i')];
    const pay = el.querySelector('.bn-pay b');
    let shown = 0;
    let last = null;
    for (let r = 1; r <= total; r++) {
      el.querySelector('.bn-round b').textContent = r;
      el.querySelector('.bn-round').classList.remove('pop');
      void el.offsetWidth;
      el.querySelector('.bn-round').classList.add('pop');
      this.sound?.playRoundUp();
      dots.forEach(d => d.classList.remove('on'));
      for (let c = 0; c < 10; c++) {
        dots[c].classList.add('on');
        this.sound?.playTick(1 + c * 0.03);
        shown = Math.round(((r - 1) * 10 + c + 1) * goal / (total * 10));
        pay.textContent = shown.toLocaleString();
        if (this.countBoost > 0) this.countBoost--; // アタッカー入賞ぶん早く進む
        else await wait(this.fast ? 14 : 78);
      }
      last = payRound();
      this.fx.burst(LCD_W * 0.5, LCD_H * 0.9, { count: 16, colors: ['#fff', '#ffe27a', '#ffd23c'], power: 9 });
      if (r % 5 === 0) this.gimmick('fever', 1500);
      if (last?.isFinished) break;
    }
    this.cabinet?.setAttacker(false);
    await this.t(700);
    this.video?.fadeVolume(0, 500);
    this.ov.drop('bonus');
    await this.ov.show('ov-total', `<small>TOTAL</small>${glyph(goal.toLocaleString())}<small>発</small>`, this.fast ? 700 : 1700);
    this.video?.hide(200);
    this.isBonus = false;
    this.ov.clear();
    this.reels.reset();
    return last;
  }

  /** アタッカーに玉が入った */
  attackerHit() {
    if (this.isBonus) this.countBoost += 1;
  }

  /** ボーナス後の行き先 */
  async playEntry(next, { promoted = false, continued = false, streak = 0 } = {}) {
    if (continued) {
      await this.shutterCut(() => { this.video?.hide(0); this.setMode(next); });
      this.gimmick('wings', 1900);
      this.lamp(next === 'RUSH_HIGH_LT' ? 'gold' : 'red', 1900);
      await this.ov.slam('RUSH継続！', next === 'RUSH_HIGH_LT' ? 'gold' : 'red', this.fast ? 500 : 1300, `${streak}連目`);
      return;
    }
    if (next === 'RUSH_HIGH_LT') {
      if (!this.fast) {
        this.sound?.pauseBGM();
        this.lamp('gold', 5000);
        this.ov.telop(promoted ? '限界を……超えろ！！' : 'ここからが本当の進化だ！！', 'gold', 2200);
        await this.video?.play('golden', { start: 0.6, end: 5.2, volume: 0.6, allowSkip: true, cues: [
          { time: 3.0, callback: () => { this.impact('#ffe9a0', 2); this.gimmick('wings', 3000); } }
        ] });
      }
      await this.shutterCut(() => { this.video?.hide(0); this.setMode(next); });
      await this.crestFinish('超ケスジーRUSH', 'gold', promoted ? 'ラッキートリガー昇格' : 'ラッキートリガー突入');
      this.ov.telop('ST165回・継続率 約89.5％', 'gold', 1900);
    } else if (next === 'RUSH_LOW') {
      if (!this.fast) {
        this.sound?.pauseBGM();
        await this.video?.play('logo', { start: 0, end: 2.4, volume: 0.6, allowSkip: true });
      }
      await this.shutterCut(() => { this.video?.hide(0); this.setMode(next); });
      this.lamp('red', 2600);
      this.gimmick('climax_drop', 2000);
      this.impact('#ff8a8a', 2);
      await this.ov.slam('けすジーRUSH', 'red', this.fast ? 700 : 1600, '突入');
      this.ov.telop('ST100回・継続率 約75％　右打ちだ！', 'red', 1900);
    } else {
      await this.shutterCut(() => { this.setMode('NORMAL'); });
      await this.ov.slam('チャレンジ終了', 'blue', this.fast ? 500 : 1100, '通常ステージへ');
    }
    await this.t(500);
  }

  /** RUSH終了のリザルト */
  async playRushResult({ finalStreak, totalPayout }) {
    this.sound?.stopBGM();
    this.sound?.playPowerDown();
    this.lamp('off', 1600);
    await this.ov.shutter(true);
    this.setMode('NORMAL');
    await this.ov.show('ov-result', `
      <h3>RUSH 終了</h3>
      <p><small>連チャン</small><b>${finalStreak}</b><small>連</small></p>
      <p><small>総獲得</small><b>${totalPayout.toLocaleString()}</b><small>発</small></p>
      <em>${finalStreak >= 10 ? 'お前こそ、神ケスモンの相棒だ！' : finalStreak >= 4 ? 'ナイスファイト！また冒険に出よう' : '次こそ、超進化だ！'}</em>`, this.fast ? 1200 : 3200);
    await this.ov.shutter(false);
  }
}


export default ScreenDirector;
