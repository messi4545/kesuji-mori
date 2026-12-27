/**
 * PlayfieldCanvas.js - 盤面の描画と入賞の通知
 *
 * 玉の動きは BallPhysics、可動役物は GimmickUnit が計算し、ここは同じループで両方を進めて
 * 1200x896（筐体写真と同じ座標）の 2 枚のキャンバスに描く。
 */
import { GimmickUnit } from './GimmickUnit.js';
import { BallPhysics, DOOR, GEOMETRY } from './BallPhysics.js';

const { HESO, DENCHU } = GEOMETRY;

export class PlayfieldCanvas {
  constructor(options = {}) {
    this.container = options.container || null;
    this.width = 1200;
    this.height = 896;

    // 玉が入賞した時に呼ばれる
    this.onHesoEnter = options.onHesoEnter || null;
    this.onDenchuEnter = options.onDenchuEnter || null;
    this.onAttackerEnter = options.onAttackerEnter || null;

    this.gimmick = new GimmickUnit({ onImpact: options.onGimmickImpact, onMotor: options.onGimmickMotor });
    this.physics = new BallPhysics((type, ball) => this._onBallEvent(type, ball));
    this.gameMode = 'NORMAL';
    this.lit = { heso: 0, denchu: 0, attacker: 0 }; // 入賞口のランプ 0..1
    this.door = 0;  // アタッカーの扉の開き 0..1
    this.wing = 0;  // 電チューの羽根の開き 0..1

    this.startTime = performance.now();
    this.bgCanvas = null; // 釘・玉（写真のすぐ上）
    this.bgCtx = null;
    this.fgCanvas = null; // 可動役物（液晶より手前）
    this.fgCtx = null;
    this._rafId = null;

    if (this.container) this.mount(this.container);
  }

  get attackerOpen() { return this.physics.attackerOpen; }
  set attackerOpen(v) { this.physics.attackerOpen = v; }
  get denchuOpen() { return this.physics.denchuOpen; }
  set denchuOpen(v) { this.physics.denchuOpen = v; }

  _onBallEvent(type, ball) {
    if (type === 'heso') {
      this.lit.heso = 1;
      this.onHesoEnter?.();
    } else if (type === 'denchu') {
      this.lit.denchu = 1;
      this.onDenchuEnter?.();
    } else if (type === 'attacker') {
      this.lit.attacker = 1;
      this.onAttackerEnter?.();
    }
  }

  /**
   * Mount dual canvases into the cabinet machine container
   */
  mount(container) {
    this.container = container;
    if (!this.container) return;

    // 1. Playfield & Balls Canvas (sits above background photo, around/under Gimmick)
    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = this.width;
    this.bgCanvas.height = this.height;
    this.bgCanvas.className = 'playfield-balls-canvas';
    this.bgCanvas.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 22;
    `;
    this.bgCtx = this.bgCanvas.getContext('2d');

    // 2. Foreground Articulated Gimmick Canvas (sits ABOVE LCD so dropping Cyborg overlaps LCD!)
    this.fgCanvas = document.createElement('canvas');
    this.fgCanvas.width = this.width;
    this.fgCanvas.height = this.height;
    this.fgCanvas.className = 'playfield-gimmick-canvas';
    this.fgCanvas.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 28;
    `;
    this.fgCtx = this.fgCanvas.getContext('2d');

    this.container.appendChild(this.bgCanvas);
    this.container.appendChild(this.fgCanvas);

    this.startLoop();
  }

  /** 遊技状態に合わせて電チューとアタッカーを開閉する */
  setGameMode(mode) {
    this.gameMode = mode;
    this.denchuOpen = mode === 'RUSH_LOW' || mode === 'RUSH_HIGH_LT';
    this.attackerOpen = mode === 'BONUS';
  }

  /**
   * 1発打ち出す
   * @param {number} power ハンドルの強さ 0..100（75 を超えると右打ち）
   */
  launchBall(power = 55) {
    // RUSH・大当り中は、標準の強さのままでも右打ちになるよう補助する
    const assist = this.gameMode !== 'NORMAL' && power >= 50 && power <= 75;
    this.physics.launch(assist ? 85 : power);
  }

  startLoop() {
    // 表示が 120Hz でも処理落ち中でも、玉と役物の速さを 60fps 相当に保つ
    let last = performance.now();
    let acc = 0;
    const tick = (now) => {
      acc += Math.min(80, now - last);
      last = now;
      while (acc >= 16.667) {
        acc -= 16.667;
        this.physics.step();
        this.gimmick.step();
        this._stepGates();
      }
      this._render(now, acc / 16.667);
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  stopLoop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _stepGates() {
    this.door += ((this.attackerOpen ? 1 : 0) - this.door) * 0.3;
    this.wing += ((this.denchuOpen ? 1 : 0) - this.wing) * 0.3;
    for (const k of Object.keys(this.lit)) this.lit[k] *= 0.93;
  }

  /** @param {number} f 前の計算から次の計算までの進み 0..1（玉を滑らかに見せる補間） */
  _render(now, f) {
    if (!this.bgCtx || !this.fgCtx) return;
    const g = this.bgCtx;
    const t = (now - this.startTime) * 0.001;
    g.clearRect(0, 0, this.width, this.height);
    this.fgCtx.clearRect(0, 0, this.width, this.height);

    this._drawAttacker(g, t);
    this._drawWindmills(g);
    for (const b of this.physics.balls) this._drawBall(g, b, f);
    this._drawNails(g);
    this._drawHeso(g);
    this._drawDenchu(g, t);
    // 役物の裏を通る玉を隠す
    this.gimmick.renderCover(g);
    this.gimmick.render(this.fgCtx, t);
  }

  _glow(g, x, y, r, rgb, a) {
    if (a < 0.03) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  }

  _drawNails(g) {
    // 影 → 真鍮の頭 → 光点
    g.fillStyle = 'rgba(0,0,0,.45)';
    g.beginPath();
    for (const n of this.physics.nails) { g.moveTo(n.x + 5, n.y + 3); g.arc(n.x + 1.6, n.y + 2.2, 2.7, 0, 7); }
    g.fill();
    g.fillStyle = '#c99a45';
    g.beginPath();
    for (const n of this.physics.nails) { g.moveTo(n.x + 2.7, n.y); g.arc(n.x, n.y, 2.7, 0, 7); }
    g.fill();
    g.fillStyle = '#fff0c4';
    g.beginPath();
    for (const n of this.physics.nails) { g.moveTo(n.x, n.y - 0.8); g.arc(n.x - 0.8, n.y - 0.8, 1.1, 0, 7); }
    g.fill();
    for (const n of this.physics.nails) if (n.flash > 0.1) this._glow(g, n.x, n.y, 9, '255,244,205', n.flash * 0.8);
  }

  _drawWindmills(g) {
    for (const w of this.physics.windmills) {
      g.save();
      g.translate(w.x, w.y);
      g.fillStyle = 'rgba(0,0,0,.4)';
      g.beginPath(); g.arc(1.5, 2.5, w.r + 1, 0, 7); g.fill();
      g.rotate(w.angle);
      for (let i = 0; i < 5; i++) {
        g.rotate((Math.PI * 2) / 5);
        g.fillStyle = i % 2 ? '#f4f6fb' : '#e8203f';
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(w.r * 0.9, -w.r * 0.75, w.r + 1, 0.5);
        g.quadraticCurveTo(w.r * 0.5, 0, 0, 0);
        g.fill();
      }
      g.fillStyle = '#ffd86b';
      g.beginPath(); g.arc(0, 0, 2.4, 0, 7); g.fill();
      g.restore();
    }
  }

  _drawBall(g, b, f) {
    const x = b.px + (b.x - b.px) * f;
    const y = b.py + (b.y - b.py) * f;
    const vx = b.x - b.px;
    const vy = b.y - b.py;
    g.globalAlpha = b.alpha * (b.state === 'warp' ? 0.6 : 1);
    // 速い時だけ残る残像
    if (vx * vx + vy * vy > 60) {
      g.strokeStyle = 'rgba(205,218,235,.28)';
      g.lineWidth = b.r * 1.7;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - vx * 0.7, y - vy * 0.7);
      g.lineTo(x, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,.45)';
    g.beginPath(); g.arc(x + 1.8, y + 2.6, b.r, 0, 7); g.fill();
    const k = (b.r * 2.3) / 32;
    const spr = PlayfieldCanvas.ballSprite();
    g.drawImage(spr, x - 16 * k, y - 16 * k, 32 * k, 32 * k);
    g.globalAlpha = 1;
  }

  /** 銀玉の絵は1回だけ描いて使い回す */
  static ballSprite() {
    if (this._sprite) return this._sprite;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.scale(2, 2);
    const R = 32 / 2.3;
    const gr = g.createRadialGradient(12, 10, 1, 16, 16, R);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.22, '#e9eff7');
    gr.addColorStop(0.55, '#93a0b2');
    gr.addColorStop(0.84, '#3a424f');
    gr.addColorStop(1, '#aeb9c8');
    g.fillStyle = gr;
    g.beginPath(); g.arc(16, 16, R, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.95)';
    g.beginPath(); g.ellipse(11.5, 9.5, 3.4, 2.2, -0.7, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,225,170,.5)';
    g.lineWidth = 1.4;
    g.beginPath(); g.arc(16, 16, R - 2.4, 0.5, 1.7); g.stroke();
    this._sprite = c;
    return c;
  }

  _drawHeso(g) {
    const { x, y } = HESO;
    // 受け皿の縁
    g.strokeStyle = '#e9edf5';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x - 11.5, y - 16); g.quadraticCurveTo(x - 10, y - 5, x, y - 4); g.quadraticCurveTo(x + 10, y - 5, x + 11.5, y - 16);
    g.stroke();
    this._glow(g, x, y - 8, 20 + 34 * this.lit.heso, '255,60,70', 0.25 + 0.75 * this.lit.heso);
  }

  _drawDenchu(g, t) {
    const { x, y } = DENCHU;
    const k = this.wing;
    g.fillStyle = '#10141f';
    g.beginPath(); g.roundRect(x - 13, y - 7, 26, 18, 5); g.fill();
    g.strokeStyle = '#c9d3e4';
    g.lineWidth = 2;
    g.stroke();
    // 左右の羽根
    for (const s of [-1, 1]) {
      g.save();
      g.translate(x + s * 12, y - 3);
      g.rotate(s * (0.1 + k * 0.75));
      g.fillStyle = k > 0.5 ? '#38f0d0' : '#8fa0ba';
      g.beginPath(); g.roundRect(-3, -17, 6, 19, 3); g.fill();
      g.restore();
    }
    this._glow(g, x, y, 30 + 26 * this.lit.denchu, '40,255,210', k * (0.35 + 0.15 * Math.sin(t * 9)) + 0.6 * this.lit.denchu);
  }

  /** アタッカー: 傾斜の途中の扉が手前に倒れて穴が開く */
  _drawAttacker(g, t) {
    const { x1, y1, x2, y2 } = DOOR;
    const k = this.door;
    g.save();
    g.lineCap = 'round';
    if (k > 0.03) {
      g.fillStyle = '#05060b';
      g.beginPath();
      g.moveTo(x1, y1 - 3); g.lineTo(x2, y2 - 3); g.lineTo(x2 - 3, y2 + 17); g.lineTo(x1 + 3, y1 + 17);
      g.fill();
      g.strokeStyle = `rgba(255,${190 + 50 * Math.sin(t * 10)},60,${k})`;
      g.lineWidth = 2.5;
      g.stroke();
    }
    g.strokeStyle = k > 0.5 ? '#ffd23c' : '#77829a';
    g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(x1, y1 + 2 + k * 15); g.lineTo(x2, y2 + 2 + k * 15); g.stroke();
    g.restore();
    this._glow(g, (x1 + x2) / 2, (y1 + y2) / 2, 46 + 26 * this.lit.attacker, '255,190,50', k * 0.35 + 0.65 * this.lit.attacker);
  }
}

export default PlayfieldCanvas;
