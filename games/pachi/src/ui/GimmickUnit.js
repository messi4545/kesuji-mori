/**
 * GimmickUnit.js - 筐体の可動役物
 *
 * 筐体写真から切り出したパーツ（頭・胴・左右の腕・ロゴ）と、描き起こしの機構
 * （竜翼・鉄扉・神ケスモン紋章・サイドランプ・歯車）を、ばね＋減衰で別々に動かす。
 * 座標はすべて筐体写真と同じ 1200x896。
 *
 * 役物のポーズは POSES の目標値の組で、pose() は「当たって止まる」まで待てる Promise を返す。
 */
export const CAB_W = 1200;
export const CAB_H = 896;
const LCD = { x: 466, y: 410, w: 281, h: 192 };
const CX = LCD.x + LCD.w / 2;
const CY = LCD.y + LCD.h / 2;

/** 切り出し画像の貼り位置 [x, y, w, h] */
const PARTS = {
  bay_cyborg: [425, 140, 486, 437],
  bay_logo: [385, 0, 484, 186],
  logo: [388, 1, 478, 182],
  body: [610, 171, 231, 236],
  arm_l: [430, 260, 216, 145],
  arm_r: [801, 321, 105, 252],
  head: [712, 144, 170, 219]
};
const JOINT = { neck: [748, 338], armL: [612, 286], armR: [824, 346], body: [700, 330], logo: [627, 92] };

/** 各軸の静止値と、ばねの硬さ・減衰 */
const AXES = {
  drop: { k: 0.052, d: 0.74 },     // 本体の落下 0..1
  lean: { k: 0.06, d: 0.78 },      // 本体の傾き rad
  head: { k: 0.09, d: 0.76 },      // 頭の傾き rad
  armL: { k: 0.07, d: 0.76 },
  armR: { k: 0.07, d: 0.76 },
  logo: { k: 0.05, d: 0.72 },      // ロゴ落下 0..1
  tilt: { k: 0.07, d: 0.8 },       // ロゴの傾き
  wings: { k: 0.05, d: 0.74 },     // 竜翼の展開
  shutter: { k: 0.16, d: 0.58 },
  crest: { k: 0.06, d: 0.7 },      // 紋章の合体
  glow: { k: 0.12, d: 0.6 }        // 目・胸コア
};

const POSES = {
  idle: {},
  reach: { drop: 0.1, head: -0.06, armL: 0.1, armR: -0.06, glow: 0.7 },
  sakiyomi: { drop: 0.2, head: 0.1, armL: 0.2, armR: -0.12, logo: 0.12, tilt: 0.02, glow: 1, shake: 1 },
  pseudo2: { drop: 0.38, lean: -0.04, head: -0.1, armL: 0.3, armR: -0.16, glow: 1 },
  pseudo3: { drop: 0.62, lean: 0.05, head: 0.13, armL: 0.45, armR: -0.28, wings: 0.45, glow: 1, shake: 0.5 },
  charge: { drop: 0.24, head: -0.05, armL: -0.12, armR: 0.1, logo: 0.1, wings: 0.25, glow: 1, shake: 1.2 },
  wings: { drop: 0.42, lean: -0.03, head: -0.06, armL: 0.42, armR: -0.3, wings: 1, glow: 1 },
  climax_drop: { drop: 1, lean: -0.07, head: 0.1, armL: 0.62, armR: -0.36, logo: 1, tilt: -0.035, wings: 1, glow: 1, shake: 0.4 },
  // 予告なしの直撃。モーター音なしで勢いをつけて落とす
  chokugeki: { drop: 1, lean: -0.07, head: 0.1, armL: 0.62, armR: -0.36, logo: 1, tilt: -0.035, wings: 1, glow: 1, shake: 0.4, sudden: 0.2 },
  crest: { drop: 0.12, head: -0.05, armL: 0.55, armR: -0.4, wings: 1, crest: 1, glow: 1 },
  fever: { drop: 0.55, head: 0, armL: 0.5, armR: -0.32, logo: 0.35, wings: 0.8, glow: 1, dance: 1 },
  shutter: { shutter: 1, glow: 0.6 },
  down: { drop: 0.06, lean: 0.03, head: 0.2, armL: -0.16, armR: 0.14, glow: 0 }
};

/** ランプの色と動き。t 秒・i 番目・n 個中 → [色, 明るさ] */
const hsl = (h, l = 58) => `hsl(${h % 360} 100% ${l}%)`;
const LAMPS = {
  idle: (t, i) => [hsl(190 + 40 * Math.sin(i * 0.4 + t * 0.6)), 0.28 + 0.3 * Math.max(0, Math.sin(t * 1.8 - i * 0.42))],
  rush: (t, i) => [i % 2 ? '#ff2b3f' : '#ff8a2b', (t * 9 - i * 0.5) % 3 < 1.2 ? 0.95 : 0.2],
  lt: (t, i) => ['#ffc93a', 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(t * 7 - i * 0.6)), 3)],
  red: t => ['#ff1f3a', Math.floor(t * 14) % 2 ? 1 : 0.06],
  blue: (t, i) => ['#3cb8ff', (t * 12 + i) % 4 < 2 ? 0.95 : 0.15],
  green: (t, i) => ['#45ff7a', (t * 14 - i) % 5 < 2.4 ? 1 : 0.12],
  gold: (t, i) => ['#ffd23c', (t * 16 + i * 1.7) % 3 < 1.7 ? 1 : 0.25],
  white: t => ['#ffffff', Math.floor(t * 12) % 2 ? 0.95 : 0.1],
  rainbow: (t, i) => [hsl(t * 420 + i * 24), 1],
  off: () => ['#000000', 0]
};

export class GimmickUnit {
  constructor({ onImpact, onMotor, base = 'assets/gimmick/' } = {}) {
    this.onImpact = onImpact || (() => {});
    this.onMotor = onMotor || (() => {});
    this.v = {};
    for (const k of Object.keys(AXES)) this.v[k] = { x: 0, v: 0, to: 0 };
    this.state = 'idle';
    this.shake = 0;
    this.dance = 0;
    this.gear = 0;
    this.kick = 0;
    this.sparks = [];
    this.waiters = [];
    this.lamp = 'idle';
    this.baseLamp = 'idle';
    this.button = null;
    this.img = {};
    this.crestCanvas = null;
    if (typeof Image !== 'undefined') {
      for (const name of Object.keys(PARTS)) {
        const im = new Image();
        im.src = `${base}${name}.webp`;
        this.img[name] = im;
      }
      this.face = new Image();
      this.face.src = 'assets/img/evo4.webp';
    }
  }

  static get poses() { return Object.keys(POSES); }

  /**
   * ポーズを取る。ms 経過で元に戻る。
   * @returns {Promise<void>} 主役の軸が目標に当たった瞬間に解決
   */
  pose(name = 'idle', ms = 0) {
    const p = POSES[name] || POSES.idle;
    clearTimeout(this.timer);
    this.state = name;
    this.shake = p.shake || 0;
    this.dance = p.dance || 0;
    let lead = null;
    for (const k of Object.keys(AXES)) {
      const to = p[k] || 0;
      const move = Math.abs(to - this.v[k].x);
      this.v[k].to = to;
      if (['drop', 'crest', 'wings', 'shutter', 'logo'].includes(k) && to > this.v[k].x && (!lead || move > lead.move)) lead = { k, move };
    }
    if (p.sudden) {
      this.v.drop.v = p.sudden;
      this.v.logo.v = p.sudden;
    } else if (name !== 'idle') this.onMotor(name);
    if (ms > 0 && name !== 'idle') this.timer = setTimeout(() => this.pose('idle'), ms);
    this.waiters.forEach(w => w.done());
    this.waiters = [];
    if (!lead || lead.move < 0.08) return Promise.resolve();
    return new Promise(done => this.waiters.push({ k: lead.k, done, strength: Math.min(1, lead.move) }));
  }

  setLamp(name, ms = 0) {
    clearTimeout(this.lampTimer);
    this.lamp = LAMPS[name] ? name : 'idle';
    if (ms > 0) this.lampTimer = setTimeout(() => { this.lamp = this.baseLamp; }, ms);
  }

  setBaseLamp(name) {
    if (this.lamp === this.baseLamp) this.lamp = name;
    this.baseLamp = name;
  }

  spark(x, y, n = 14, color = '#ffd86b') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const p = 2 + Math.random() * 7;
      this.sparks.push({ x, y, vx: Math.cos(a) * p, vy: Math.sin(a) * p - 2, life: 1, c: color });
    }
  }

  /** 1/60秒ぶん進める */
  step() {
    for (const [k, cfg] of Object.entries(AXES)) {
      const a = this.v[k];
      const before = a.x;
      a.v = (a.v + (a.to - a.x) * cfg.k) * cfg.d;
      a.x += a.v;
      const hit = this.waiters.find(w => w.k === k);
      if (hit && before < a.to * 0.97 && a.x >= a.to * 0.97) {
        this.waiters = this.waiters.filter(w => w !== hit);
        this._land(k, hit.strength);
        hit.done();
      }
    }
    const moving = Math.abs(this.v.drop.v) + Math.abs(this.v.wings.v) + Math.abs(this.v.crest.v);
    this.gear += 0.006 + moving * 1.1 + (this.state === 'idle' ? 0 : 0.03);
    this.kick *= 0.82;
    this.sparks = this.sparks.filter(s => {
      s.x += s.vx; s.y += s.vy; s.vy += 0.32; s.life -= 0.032;
      return s.life > 0;
    });
  }

  _land(k, strength) {
    this.kick = 11 * strength;
    this.onImpact(strength, k);
    if (k === 'crest') {
      this.spark(CX - 60, CY, 26, '#fff2b0');
      this.spark(CX + 60, CY, 26, '#9dffc0');
    } else if (k === 'shutter') {
      this.spark(LCD.x + 10, CY, 10);
      this.spark(LCD.x + LCD.w - 10, CY, 10);
    } else {
      this.spark(640, 360 + 90 * this.v.drop.x, 20 * strength + 6);
      this.spark(820, 330 + 90 * this.v.drop.x, 16 * strength + 4);
    }
  }

  get idle() {
    return this.state === 'idle' && !this.sparks.length && Object.values(this.v).every(a => Math.abs(a.x) < 0.004 && Math.abs(a.v) < 0.002);
  }

  // ------------------------------------------------------------------ 描画

  _part(g, name) {
    const im = this.img[name];
    const [x, y, w, h] = PARTS[name];
    if (im?.complete && im.naturalWidth) g.drawImage(im, x, y, w, h);
  }

  _about(g, [px, py], rot, fn) {
    g.save();
    g.translate(px, py);
    g.rotate(rot);
    g.translate(-px, -py);
    fn();
    g.restore();
  }

  /** 静止中の本体を玉の上に重ね直す（右打ちの玉が頭や腕の裏を通って見えるように） */
  renderCover(g) {
    if (!this.idle) return;
    for (const name of ['arm_l', 'arm_r', 'body', 'head']) this._part(g, name);
  }

  render(g, t) {
    const v = this.v;
    const j = n => (Math.random() - 0.5) * n;
    const active = !this.idle;
    this._lamps(g, t);

    if (active) {
      g.save();
      if (this.kick > 0.3) g.translate(j(this.kick), j(this.kick));
      const sway = this.dance ? Math.sin(t * 9) : 0;
      const sh = this.shake * 3.2;

      // 役物が抜けた後の機関部。動いていない間は写真のまま
      const open = Math.min(1, (Math.abs(v.drop.x) + Math.abs(v.lean.x) * 3 + Math.abs(v.head.x) * 2 + Math.abs(v.armL.x) + Math.abs(v.armR.x)) * 9);
      if (open > 0.02) {
        g.globalAlpha = open;
        this._part(g, 'bay_cyborg');
        this._bayGears(g);
        g.globalAlpha = 1;
      }
      const logoOpen = Math.min(1, (Math.abs(v.logo.x) + Math.abs(v.tilt.x) * 6) * 9);
      if (logoOpen > 0.02) {
        g.globalAlpha = logoOpen;
        this._part(g, 'bay_logo');
        g.globalAlpha = 1;
      }

      if (v.wings.x > 0.01) this._wings(g, v.wings.x, t);
      if (v.shutter.x > 0.01) this._shutter(g, v.shutter.x);

      if (open > 0.02) {
        g.save();
        g.globalAlpha = open;
        this._shaft(g, v.drop.x);
        g.translate(-v.drop.x * 44 + j(sh) + sway * 7, v.drop.x * 84 + j(sh) + Math.abs(sway) * -6);
        this._about(g, JOINT.body, v.lean.x + sway * 0.02, () => {
          this._about(g, JOINT.armL, -v.armL.x * 0.75 + sway * 0.13, () => this._part(g, 'arm_l'));
          this._about(g, JOINT.armR, -v.armR.x * 0.6 + sway * 0.13, () => this._part(g, 'arm_r'));
          this._part(g, 'body');
          this._core(g, t, v.glow.x);
          g.fillStyle = '#0b0a10';
          g.beginPath();
          g.ellipse(748, 318, 40, 34, 0.3, 0, 7);
          g.fill();
          this._about(g, JOINT.neck, v.head.x - sway * 0.06, () => {
            this._part(g, 'head');
            this._eyes(g, t, v.glow.x);
          });
        });
        g.restore();
      }

      if (logoOpen > 0.02) {
        g.save();
        g.globalAlpha = logoOpen;
        g.translate(j(sh * 0.7), v.logo.x * 74 + j(sh * 0.7));
        this._chains(g, v.logo.x);
        this._about(g, JOINT.logo, v.tilt.x + sway * 0.015, () => this._part(g, 'logo'));
        g.restore();
      }
      if (v.crest.x > 0.01) this._crest(g, v.crest.x, t);
      g.restore();
    } else {
      this._core(g, t, 0.22 + 0.14 * Math.sin(t * 2.2));
    }

    this._button(g, t);
    g.globalCompositeOperation = 'lighter';
    for (const s of this.sparks) {
      g.globalAlpha = s.life;
      g.strokeStyle = s.c;
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(s.x, s.y);
      g.lineTo(s.x - s.vx * 2.4, s.y - s.vy * 2.4);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  _glowDot(g, x, y, r, color, a = 1) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.28, color);
    gr.addColorStop(1, 'transparent');
    g.globalAlpha = Math.max(0, Math.min(1, a));
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  get _hot() {
    return { lt: '#ffc93a', gold: '#ffc93a', rainbow: hsl(performance.now() * 0.4), green: '#45ff7a', blue: '#3cb8ff' }[this.lamp] || '#ff2b3f';
  }

  _core(g, t, a) {
    if (a <= 0.02) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    this._glowDot(g, 696, 385, 22 + 22 * a + 4 * Math.sin(t * 9), a > 0.5 ? this._hot : '#5ce1ff', a * 0.9);
    g.restore();
  }

  _eyes(g, t, a) {
    if (a <= 0.35) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const c = this._hot;
    for (const [x, y] of [[771, 248], [824, 271]]) {
      this._glowDot(g, x, y, 15 + 3 * Math.sin(t * 22), c, a * 0.75);
      g.globalAlpha = a * 0.6;
      g.fillStyle = c;
      g.save();
      g.translate(x, y);
      g.rotate(0.4);
      g.fillRect(-46, -1.3, 92, 2.6);
      g.restore();
    }
    g.restore();
  }

  _gearShape(g, x, y, r, n, rot, c1, c2) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    gr.addColorStop(0, c1);
    gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832;
      const w = 6.2832 / n;
      g.arc(0, 0, r, a, a + w * 0.45);
      g.arc(0, 0, r * 0.84, a + w * 0.55, a + w * 0.95);
    }
    g.closePath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.2832;
      g.moveTo(Math.cos(a) * r * 0.5 + r * 0.17, Math.sin(a) * r * 0.5);
      g.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.17, 0, 6.2832, true);
    }
    g.fill('evenodd');
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(0,0,0,.55)';
    g.stroke();
    g.fillStyle = '#3a2a12';
    g.beginPath();
    g.arc(0, 0, r * 0.16, 0, 7);
    g.fill();
    g.restore();
  }

  _bayGears(g) {
    const a = this.gear;
    const A = g.globalAlpha;
    g.save();
    // 機関部の中だけに収める
    g.beginPath();
    g.moveTo(440, 395); g.lineTo(520, 272); g.lineTo(712, 262); g.lineTo(730, 178); g.lineTo(800, 150);
    g.lineTo(874, 176); g.lineTo(880, 300); g.lineTo(862, 372); g.lineTo(806, 404); g.lineTo(630, 404); g.lineTo(570, 330); g.lineTo(500, 350); g.closePath();
    g.clip();
    g.globalAlpha = A * 0.85;
    this._gearShape(g, 806, 226, 58, 16, a, '#d9a648', '#5a3a10');
    this._gearShape(g, 716, 318, 46, 13, -a * 1.26, '#aeb7c6', '#39404e');
    this._gearShape(g, 640, 336, 40, 12, a * 1.45 + 0.2, '#d9a648', '#5a3a10');
    this._gearShape(g, 800, 348, 50, 14, -a * 1.16, '#c58a35', '#4a2c0a');
    this._gearShape(g, 560, 300, 28, 10, a * 2, '#aeb7c6', '#39404e');
    g.restore();
    // 右の「G」コア（普段は手に隠れている）
    g.save();
    g.globalCompositeOperation = 'lighter';
    this._glowDot(g, 836, 508, 46, '#2dff8a', A * (0.45 + 0.35 * Math.sin(a * 6)));
    g.restore();
  }

  /** 本体を吊る昇降シャフト */
  _shaft(g, d) {
    if (d < 0.03) return;
    for (const x of [668, 742]) {
      const y0 = 268;
      const y1 = 330 + d * 84;
      const gr = g.createLinearGradient(x - 7, 0, x + 7, 0);
      gr.addColorStop(0, '#343b4a');
      gr.addColorStop(0.4, '#f1f5fc');
      gr.addColorStop(1, '#4a5264');
      g.fillStyle = gr;
      g.fillRect(x - 6 - d * 20, y0, 12, y1 - y0);
    }
  }

  _chains(g, d) {
    if (d < 0.05) return;
    g.strokeStyle = '#c9a24a';
    g.lineWidth = 4;
    g.setLineDash([7, 4]);
    g.beginPath();
    for (const x of [470, 790]) {
      g.moveTo(x, 30);
      g.lineTo(x, 30 - d * 74);
    }
    g.stroke();
    g.setLineDash([]);
  }

  /** 竜翼: 骨3本＋皮膜。k=0 で畳まれ、1 で全開 */
  _wings(g, k, t) {
    const open = Math.max(0, Math.min(1.15, k));
    const flap = Math.sin(t * 5) * 0.05 * open;
    const y = 300 + this.v.drop.x * 50;
    for (const s of [-1, 1]) {
      g.save();
      g.translate(CX + 68 + s * 62, y);
      g.scale(s, 1);
      g.rotate((1 - open) * 1.15 - 0.12 + flap);
      g.scale(0.42 + open * 0.6, 0.42 + open * 0.6);
      const tips = [[250, -176], [300, -62], [262, 44], [176, 112]];
      const root = [12, 26];
      const elbow = [112, -118];
      const skin = g.createLinearGradient(0, -120, 260, 90);
      skin.addColorStop(0, '#5a1505');
      skin.addColorStop(0.45, '#e8641c');
      skin.addColorStop(1, '#6e1a08');
      g.beginPath();
      g.moveTo(...root);
      g.lineTo(...elbow);
      g.lineTo(...tips[0]);
      for (let i = 1; i < tips.length; i++) {
        const mx = (tips[i - 1][0] + tips[i][0]) / 2 - 46;
        const my = (tips[i - 1][1] + tips[i][1]) / 2 + 4;
        g.quadraticCurveTo(mx, my, ...tips[i]);
      }
      g.quadraticCurveTo(80, 62, ...root);
      g.closePath();
      g.fillStyle = skin;
      g.shadowColor = 'rgba(0,0,0,.7)';
      g.shadowBlur = 14;
      g.fill();
      g.shadowBlur = 0;
      g.save();
      g.clip();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(255,190,90,${0.25 + 0.25 * Math.sin(t * 10)})`;
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i < tips.length - 1; i++) {
        for (let q = 1; q < 4; q++) {
          g.moveTo(...elbow);
          g.lineTo(tips[i][0] + (tips[i + 1][0] - tips[i][0]) * q / 4, tips[i][1] + (tips[i + 1][1] - tips[i][1]) * q / 4);
        }
      }
      g.stroke();
      g.restore();
      const bone = (a, b, w) => {
        g.lineCap = 'round';
        g.strokeStyle = '#1b2417';
        g.lineWidth = w + 5;
        g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
        g.strokeStyle = '#7d9a4a';
        g.lineWidth = w;
        g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      };
      tips.forEach(p => bone(elbow, p, 5));
      bone(root, elbow, 13);
      for (const [x, yy] of [elbow, tips[0]]) {
        g.fillStyle = '#f3e4bd';
        g.beginPath();
        g.moveTo(x - 9, yy + 4); g.lineTo(x + 6, yy - 34); g.lineTo(x + 11, yy + 6);
        g.fill();
      }
      g.restore();
    }
  }

  /** 液晶前の鉄扉（左右から閉じる） */
  _shutter(g, k) {
    const c = Math.max(0, Math.min(1, k));
    const w = (LCD.w / 2 + 16) * c;
    g.save();
    g.beginPath();
    g.rect(LCD.x - 16, LCD.y - 14, LCD.w + 32, LCD.h + 28);
    g.clip();
    for (const s of [-1, 1]) {
      g.save();
      g.translate(CX + s * (LCD.w / 2 + 16 - w), CY);
      g.scale(s, 1);
      const L = LCD.w / 2 + 18;
      const H = LCD.h / 2 + 16;
      const gr = g.createLinearGradient(0, -H, 0, H);
      gr.addColorStop(0, '#8691a8');
      gr.addColorStop(0.5, '#39415a');
      gr.addColorStop(1, '#151927');
      g.fillStyle = gr;
      // 合わせ目は噛み合う歯形
      g.beginPath();
      g.moveTo(0, -H);
      for (let i = 0; i < 6; i++) {
        const y0 = -H + (i * H) / 3;
        const o = (i % 2 ? 12 : 0) * s;
        g.lineTo(o, y0); g.lineTo(o, y0 + H / 3);
      }
      g.lineTo(L, H); g.lineTo(L, -H);
      g.closePath();
      g.fill();
      g.strokeStyle = '#0a0c14';
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = '#ffc62a';
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        const y0 = -H + i * 34;
        g.moveTo(20, y0); g.lineTo(38, y0 - 17); g.lineTo(38, y0); g.lineTo(20, y0 + 17);
        g.fill();
      }
      g.fillStyle = '#cfd7e8';
      for (const y of [-80, -30, 30, 80]) for (const x of [58, 128]) {
        g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
      }
      g.restore();
    }
    g.restore();
  }

  /** 神ケスモン紋章: 左右の翼・上の冠・中央の円盤が液晶前で合体する */
  _crest(g, k, t) {
    const c = Math.max(0, k);
    const y = CY - 6;
    const spread = (1 - Math.min(1, c)) * 230;
    const gold = (x0, y0, x1, y1) => {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, '#fff6c4');
      gr.addColorStop(0.35, '#ffcb3d');
      gr.addColorStop(0.7, '#b06a00');
      gr.addColorStop(1, '#ffe48a');
      return gr;
    };
    g.save();
    g.beginPath();
    g.rect(330, 150, 550, 640);
    g.clip();
    const locked = Math.max(0, Math.min(1, (c - 0.8) * 5));
    if (locked > 0) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.translate(CX, y);
      g.rotate(t * 0.7);
      g.fillStyle = `rgba(255,214,90,${0.3 * locked})`;
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 6.2832;
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * 300, Math.sin(a) * 300);
        g.lineTo(Math.cos(a + 0.17) * 300, Math.sin(a + 0.17) * 300);
      }
      g.fill();
      g.restore();
    }
    for (const s of [-1, 1]) {
      g.save();
      g.translate(CX + s * (48 + spread), y);
      g.scale(s, 1);
      for (let i = 4; i >= 0; i--) {
        g.save();
        g.rotate(-0.78 + i * 0.34 + (1 - Math.min(1, c)) * 0.6);
        const len = 164 - i * 17;
        g.beginPath();
        g.moveTo(6, -13);
        g.quadraticCurveTo(len * 0.6, -24, len, -3);
        g.quadraticCurveTo(len * 0.62, 17, 6, 13);
        g.closePath();
        g.fillStyle = i % 2 ? '#f6f9ff' : gold(0, -14, 0, 16);
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = '#6b3b00';
        g.stroke();
        g.fillStyle = '#18a764';
        g.beginPath();
        g.moveTo(34, -5); g.lineTo(len * 0.7, -5); g.lineTo(34, 6);
        g.fill();
        g.restore();
      }
      g.restore();
    }
    // 冠
    g.save();
    g.translate(CX, y - 62 - spread * 0.7);
    g.beginPath();
    g.moveTo(-46, 16); g.lineTo(-54, -28); g.lineTo(-25, -9); g.lineTo(0, -52); g.lineTo(25, -9); g.lineTo(54, -28); g.lineTo(46, 16);
    g.closePath();
    g.fillStyle = gold(0, -50, 0, 18);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#6b3b00';
    g.stroke();
    this._gem(g, 0, -8, 10, t);
    g.restore();
    // 円盤
    g.save();
    g.translate(CX, y + spread * 0.9);
    this._gearShape(g, 0, 0, 78, 20, this.gear * 1.4, '#ffe48a', '#9a5a00');
    g.fillStyle = gold(-60, -60, 60, 60);
    g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill();
    g.save();
    g.beginPath(); g.arc(0, 0, 53, 0, 7);
    g.fillStyle = '#0c4b2c';
    g.fill();
    g.clip();
    if (this.face?.complete && this.face.naturalWidth) g.drawImage(this.face, 195, 0, 370, 370, -56, -54, 112, 112);
    g.restore();
    g.lineWidth = 3;
    g.strokeStyle = '#6b3b00';
    g.beginPath(); g.arc(0, 0, 53, 0, 7); g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2832 + this.gear * 0.4;
      this._gem(g, Math.cos(a) * 62, Math.sin(a) * 62, 5, t + i);
    }
    if (locked > 0) {
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = this._hot;
      g.globalAlpha = locked * (0.55 + 0.45 * Math.sin(t * 16));
      g.lineWidth = 7;
      g.beginPath(); g.arc(0, 0, 88, 0, 7); g.stroke();
    }
    g.restore();
    g.restore();
  }

  _gem(g, x, y, r, t) {
    const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.4, 0, x, y, r);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.4, '#3dff9c');
    gr.addColorStop(1, `rgba(0,${100 + 60 * Math.sin(t * 6)},60,1)`);
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }

  /** 左右フレームと上部の電飾 */
  _lamps(g, t) {
    const fn = LAMPS[this.lamp];
    g.save();
    if (this.lamp === 'off') {
      // 消灯: 写真に写り込んだ電飾も沈める
      g.fillStyle = 'rgba(0,0,4,.62)';
      g.beginPath();
      g.rect(0, 0, CAB_W, CAB_H);
      g.rect(LCD.x, LCD.y, LCD.w, LCD.h);
      g.fill('evenodd');
      g.restore();
      return;
    }
    g.globalCompositeOperation = 'lighter';
    const dot = (x, y, i, r) => {
      const [c, a] = fn(t, i);
      if (a < 0.05) return;
      g.globalAlpha = a * 0.34;
      g.fillStyle = c;
      g.beginPath(); g.arc(x, y, r * 2.1, 0, 7); g.fill();
      g.globalAlpha = a * 0.85;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.globalAlpha = a;
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(x, y, r * 0.42, 0, 7); g.fill();
    };
    for (let i = 0; i < 13; i++) {
      const y = 388 + i * 25;
      dot(320 - i * 0.3, y, i, 6.5);
      dot(912 + i * 0.4, y, i, 6.5);
    }
    for (let i = 0; i < 6; i++) {
      dot(313 + i * 4.6, 30 + i * 25, i, 6);
      dot(940 - i * 4.6, 30 + i * 25, i, 6);
    }
    for (let i = 0; i < 22; i++) dot(394 + i * 21.8, 190 + Math.sin(i * 0.15) * 2, i, 3.6);
    if (this.lamp !== 'idle') {
      // 強い点灯のときは盤面にも色を回す
      const [c, a] = fn(t, 0);
      g.globalAlpha = a * 0.16;
      g.fillStyle = c;
      g.beginPath();
      g.rect(300, 0, 660, CAB_H);
      g.rect(LCD.x, LCD.y, LCD.w, LCD.h);
      g.fill('evenodd');
    }
    g.restore();
  }

  /** 台のボタン: 待ち受け中はせり上がって光る */
  _button(g, t) {
    if (!this.button) return;
    const c = { red: '#ff3b4d', big: '#ff5a2e', lever: '#ffcf3f', rainbow: hsl(t * 400) }[this.button] || '#4dc3ff';
    const p = 0.5 + 0.5 * Math.sin(t * 13);
    g.save();
    g.translate(835, 792 - p * 7);
    g.globalCompositeOperation = 'lighter';
    this._glowDot(g, 0, 0, 92 + p * 26, c, 0.95);
    g.globalAlpha = 1;
    g.strokeStyle = c;
    g.lineWidth = 6;
    g.beginPath(); g.ellipse(0, 0, 66 + p * 14, 46 + p * 10, 0, 0, 7); g.stroke();
    g.restore();
  }
}

export default GimmickUnit;
