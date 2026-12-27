/**
 * BallPhysics.js - 銀玉の物理（DOM に触らないので node でもそのまま検証できる）
 *
 * 座標は筐体写真と同じ 1200x896。レール・釘・風車・ワープ・ステージ・ヘソ・アウト口は
 * 写真に写っている位置から拾ってある。盤面の幅(約560px)が実機の約47cmにあたるので、
 * 玉(直径11mm)は約13px、重力は約11,700px/s²。玉は盤面やガラスに擦れて落ちるぶん、
 * 少し弱い 9,000px/s² を使う。速い玉がすり抜けないよう 1/960 秒刻みで計算する。
 *
 * 玉の状態: rail(発射レール) → free(盤面) → [warp → stage → drop] → free → sink(入賞/アウト)
 */
export const BALL_R = 6.5;
const G = 9000;
const SUB = 16;
const DT = 1 / 60 / SUB;
const NAIL_R = 1.8;

/** 折れ線を滑らかな点列にする (Catmull-Rom) */
function smooth(pts, step = 5) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[i - 1] || pts[i], pts[i], pts[i + 1], pts[i + 2] || pts[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const f = a => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** 発射レール（玉の中心が通る線）。最後の点で盤面に飛び出す */
const LAUNCH = smooth([[470, 757], [432, 743], [400, 716], [375, 686], [357, 657], [346, 628], [341, 595], [340, 500], [342, 450], [348, 412], [358, 386]]);

/** 外レール〜右側の壁 */
const OUTER = smooth([
  [334, 440], [341, 408], [352, 380], [374, 340], [403, 304], [438, 272], [470, 252], [503, 237], [543, 226], [590, 221],
  [663, 220], [740, 218], [815, 224], [862, 243], [890, 275], [903, 320], [905, 380], [903, 470], [897, 550], [890, 600], [880, 655], [865, 702], [851, 727]
]);
/** 内レール〜アウト口の左 */
const INNER = smooth([[374, 392], [360, 420], [351, 450], [349, 500], [349, 545], [352, 595], [363, 630], [383, 661], [408, 688], [438, 711], [476, 734], [525, 751], [586, 762]]);
/** 右下の傾斜（途中にアタッカーの扉） */
const SLOPE = [[851, 727], [776, 738], [712, 748], [632, 762]];
export const DOOR = { x1: 712, y1: 748, x2: 776, y2: 738 };

/** 液晶まわりの枠。左側面はワープ入口のぶんだけ開いている */
const FRAME_L = [[600, 268], [520, 290], [470, 318], [434, 350], [413, 385], [402, 417], [397, 455], [397, 485], [410, 505], [417, 520], [417, 530]];
const FRAME_B = [[417, 549], [432, 565], [432, 588], [460, 604], [500, 621], [537, 640], [562, 652], [585, 660], [607, 663], [629, 660], [652, 652], [677, 640], [715, 621], [750, 605], [765, 583], [782, 530], [790, 480], [806, 440], [856, 402], [867, 340], [850, 292], [790, 264], [700, 257], [600, 268]];

/**
 * 釘。写真に写っている釘のうち、玉(13px)が通れない狭い隙間を作るものは外してある
 * （挟まって止まるため）。ROADS は玉を乗せて転がす道釘で、隙間は「こぼし」になる。
 */
const ROADS = [
  [[403, 600], [411, 604], [421, 610], [432, 616]],
  [[449, 625], [458, 629.5], [468, 634], [478, 639], [489, 645], [501, 651], [513, 657]],
  [[530.5, 663], [541, 668], [552, 672], [563, 675], [574, 677]],
  [[640, 677], [651, 675], [662, 672], [676, 667], [686, 663], [697, 658], [707, 654], [717, 649], [727, 645], [738, 639], [748, 634], [757, 629]],
  [[886, 596], [875, 602], [864, 608], [853, 613.5], [842, 619], [831, 624.5], [820, 630], [809, 635.5]]
];
const LIFE = [[598.3, 685, 1], [615.7, 685, 1]];
const NAILS = [
  // 左上: ぶっこみ〜釘帯
  [420, 326], [352, 562], [403, 346], [386, 368], [383, 404], [369, 424], [379, 441], [369, 459], [380, 477], [368, 495],
  [388, 507], [370, 521], [396, 526], [383, 541], [366, 545], [402, 546], [417, 570],
  // 道釘の下
  [424, 636], [440, 648], [472, 661], [502, 677], [444, 673], [465, 683], [479, 694], [527, 688], [549, 700], [508, 706], [420, 662],
  // 右の道釘の下
  [690, 690], [724, 674], [742, 664], [664, 697],
  // 右打ちルート（右壁の返し釘から順に）
  [899, 414], [872, 440], [852, 456], [882, 468], [832, 478], [862, 490], [812, 505], [842, 514], [878, 516], [800, 540], [824, 545], [856, 546],
  [811, 574], [840, 580], [870, 572],
  ...ROADS.flat(), ...LIFE
];

const HESO = { x: 607, y: 713 };
const DENCHU = { x: 784, y: 655 };
const WARP_PATH = smooth([[420, 539], [440, 548], [462, 580], [505, 604], [562, 618]]);
const STAGE = { x: 607, half: 48 };
export const stageY = x => {
  const u = (x - STAGE.x) / STAGE.half;
  return 634 - 17 * u * u + 1.3 * Math.cos((u * Math.PI * 2) / 0.46);
};

const segs = [];
const addLine = (pts, e, name) => {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const len2 = (bx - ax) ** 2 + (by - ay) ** 2;
    if (len2 > 0.01) segs.push({ ax, ay, dx: bx - ax, dy: by - ay, len2, e, name });
  }
};
addLine(OUTER, 0.3, 'outer');
addLine(INNER, 0.3, 'inner');
addLine(SLOPE, 0.25, 'slope');
// 道釘は間隔が玉より狭く、玉は釘の頭を伝って転がる。頭より少し低い面を張って再現する
ROADS.forEach(r => addLine(r.map(([x, y]) => [x, y - 1]), 0.42, 'road'));
addLine(FRAME_L, 0.35, 'frame');
addLine(FRAME_B, 0.35, 'frame');

export const GEOMETRY = { LAUNCH, OUTER, INNER, SLOPE, FRAME_L, FRAME_B, NAILS, HESO, DENCHU, WARP_PATH, STAGE };

/** 32px 升目ごとに、触れうる壁と釘だけを引けるようにする */
const CELL = 32;
const grid = new Map();
const key = (cx, cy) => cy * 64 + cx;
const put = (x0, y0, x1, y1, kind, item) => {
  const m = BALL_R + 4;
  for (let cy = Math.floor((y0 - m) / CELL); cy <= Math.floor((y1 + m) / CELL); cy++) {
    for (let cx = Math.floor((x0 - m) / CELL); cx <= Math.floor((x1 + m) / CELL); cx++) {
      const k = key(cx, cy);
      if (!grid.has(k)) grid.set(k, { segs: [], nails: [] });
      grid.get(k)[kind].push(item);
    }
  }
};
segs.forEach(s => put(Math.min(s.ax, s.ax + s.dx), Math.min(s.ay, s.ay + s.dy), Math.max(s.ax, s.ax + s.dx), Math.max(s.ay, s.ay + s.dy), 'segs', s));
const NAIL_OBJS = NAILS.map(([x, y, life]) => ({ x, y, life: !!life, flash: 0 }));
NAIL_OBJS.forEach(n => put(n.x, n.y, n.x, n.y, 'nails', n));
const EMPTY = { segs: [], nails: [] };

/** 長さに沿って点列上の位置を返す */
function along(path) {
  const acc = [0];
  for (let i = 1; i < path.length; i++) acc.push(acc[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const total = acc[acc.length - 1];
  return {
    total,
    at(s) {
      let i = 1;
      while (i < acc.length - 1 && acc[i] < s) i++;
      const t = Math.max(0, Math.min(1, (s - acc[i - 1]) / (acc[i] - acc[i - 1])));
      const [ax, ay] = path[i - 1];
      const [bx, by] = path[i];
      const l = acc[i] - acc[i - 1];
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, tx: (bx - ax) / l, ty: (by - ay) / l };
    }
  };
}
const launchPath = along(LAUNCH);
const warpPath = along(WARP_PATH);

const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;

export class BallPhysics {
  /** @param {(type:'heso'|'denchu'|'attacker'|'out'|'foul'|'warp'|'nail', ball, strength?) => void} onEvent */
  constructor(onEvent = () => {}) {
    this.onEvent = onEvent;
    this.balls = [];
    this.nails = NAIL_OBJS;
    this.windmills = [{ x: 376, y: 584, r: 8, angle: 0, w: 0 }];
    this.denchuOpen = false;
    this.attackerOpen = false;
  }

  /** ハンドルの強さ 0..100 → 発射速度。ストロークには実機なみのムラがある */
  launch(power) {
    const v = 2863 + power * 6 + gauss() * 14;
    const p = launchPath.at(0);
    this.balls.push({ state: 'rail', s: 0, v, x: p.x, y: p.y, px: p.x, py: p.y, vx: 0, vy: 0, r: BALL_R, alpha: 1, still: 0, age: 0 });
  }

  /** 1/60 秒進める */
  step() {
    for (const w of this.windmills) {
      w.angle += w.w / 60;
      w.w *= 0.985;
    }
    for (const n of this.nails) if (n.flash > 0) n.flash -= 0.12;
    for (const b of this.balls) {
      b.px = b.x;
      b.py = b.y;
      b.age += 1 / 60;
    }
    for (let i = 0; i < SUB; i++) {
      for (const b of this.balls) this[`_${b.state}`](b);
      this._ballPairs();
    }
    for (const b of this.balls) this._unstick(b);
    this.balls = this.balls.filter(b => !b.dead);
  }

  _rail(b) {
    const p = launchPath.at(b.s);
    b.v += (G * p.ty - 260) * DT; // 上りで減速、レールとの摩擦
    b.s += b.v * DT;
    if (b.s <= 0) {
      // 届かず戻ってきたファール玉
      b.dead = true;
      this.onEvent('foul', b);
      return;
    }
    const q = launchPath.at(b.s);
    b.x = q.x;
    b.y = q.y;
    if (b.s >= launchPath.total) {
      b.state = 'free';
      b.vx = q.tx * b.v;
      b.vy = q.ty * b.v;
    }
  }

  _free(b) {
    b.vy += G * DT;
    // 盤面・ガラスとの擦れ
    const drag = 1 - 0.55 * DT;
    b.vx *= drag;
    b.vy *= drag;
    b.x += b.vx * DT;
    b.y += b.vy * DT;

    const cell = grid.get(key(Math.floor(b.x / CELL), Math.floor(b.y / CELL))) || EMPTY;
    for (const n of cell.nails) this._hitPoint(b, n.x, n.y, NAIL_R, 0.52, n);
    for (const s of cell.segs) {
      if (s.name === 'slope' && this.attackerOpen && b.x > DOOR.x1 && b.x < DOOR.x2) continue;
      const t = Math.max(0, Math.min(1, ((b.x - s.ax) * s.dx + (b.y - s.ay) * s.dy) / s.len2));
      this._hitPoint(b, s.ax + s.dx * t, s.ay + s.dy * t, 0, s.e, null);
    }
    for (const w of this.windmills) this._hitWheel(b, w);
    this._pockets(b);
  }

  /** 点（釘の頭、壁の最近点）との衝突 */
  _hitPoint(b, x, y, r, e, nail) {
    let nx = b.x - x;
    let ny = b.y - y;
    const min = b.r + r;
    const d2 = nx * nx + ny * ny;
    if (d2 >= min * min || d2 < 1e-6) return;
    const d = Math.sqrt(d2);
    nx /= d;
    ny /= d;
    b.x = x + nx * min;
    b.y = y + ny * min;
    let vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) return;
    if (nail && vn < -60) {
      // 釘は丸棒で玉は少し前後にも動くので、当たる角度は毎回わずかに違う
      const a = gauss() * 0.07;
      const c = Math.cos(a);
      const s = Math.sin(a);
      [nx, ny] = [nx * c - ny * s, nx * s + ny * c];
      vn = Math.min(0, b.vx * nx + b.vy * ny);
      if (vn < -260) {
        nail.flash = 1;
        this.onEvent('nail', b, -vn);
      }
    }
    const rest = vn < -45 ? e : 0; // 弱い当たりは跳ねずに転がる
    b.vx -= (1 + rest) * vn * nx;
    b.vy -= (1 + rest) * vn * ny;
    if (rest) {
      const vt = -b.vx * ny + b.vy * nx;
      const loss = vt * (nail ? 0.05 : 0.02);
      b.vx += loss * ny;
      b.vy -= loss * nx;
    }
  }

  /** 風車: 当たった側へ回り、羽根が玉を横へ送る */
  _hitWheel(b, w) {
    const nx0 = b.x - w.x;
    const ny0 = b.y - w.y;
    const d = Math.hypot(nx0, ny0);
    if (d >= b.r + w.r || d < 1e-3) return;
    const nx = nx0 / d;
    const ny = ny0 / d;
    b.x = w.x + nx * (b.r + w.r);
    b.y = w.y + ny * (b.r + w.r);
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= 1.35 * vn * nx;
      b.vy -= 1.35 * vn * ny;
    }
    const surf = w.w * w.r;
    const vt = -b.vx * ny + b.vy * nx;
    const f = (surf - vt) * 0.16;
    b.vx += -ny * f;
    b.vy += nx * f;
    w.w -= (f * 1.1) / w.r;
  }

  _ballPairs() {
    const bs = this.balls;
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (a.state !== 'free') continue;
      for (let k = i + 1; k < bs.length; k++) {
        const b = bs[k];
        if (b.state !== 'free') continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        if (dx > min || dx < -min || dy > min || dy < -min) continue;
        const d = Math.hypot(dx, dy);
        if (d >= min || d < 1e-3) continue;
        const nx = dx / d;
        const ny = dy / d;
        const push = (min - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) {
          const j = (-(1 + 0.75) * vn) / 2;
          a.vx -= j * nx; a.vy -= j * ny;
          b.vx += j * nx; b.vy += j * ny;
        }
      }
    }
  }

  _pockets(b) {
    const { x, y } = b;
    // ワープ入口: 枠の切れ目から中へ入った玉
    if (x > 415 && x < 432 && y > 530 && y < 551) {
      b.state = 'warp';
      b.s = 0;
      b.v = 260;
      this.onEvent('warp', b);
      return;
    }
    if (Math.abs(x - HESO.x) < 8 && y > 690 && y < 706) return this._enter(b, HESO.x, 710, 'heso');
    // ヘソの本体（横から来た玉は弾かれる）
    this._hitPoint(b, HESO.x, HESO.y, 12.5, 0.4, null);

    if (this.denchuOpen && x > DENCHU.x - 20 && x < DENCHU.x + 24 && y > DENCHU.y - 14 && y < DENCHU.y + 6) return this._enter(b, DENCHU.x, DENCHU.y + 8, 'denchu');
    if (!this.denchuOpen) this._hitPoint(b, DENCHU.x, DENCHU.y + 2, 9, 0.4, null);

    if (this.attackerOpen && x > DOOR.x1 && x < DOOR.x2 && y > 738) return this._enter(b, x, y + 10, 'attacker');
    if (y > 754 && x > 580 && x < 638) return this._enter(b, x, y + 14, 'out');
    if (y > 790) b.dead = true;
  }

  _enter(b, x, y, type) {
    b.state = 'sink';
    b.tx = x;
    b.ty = y;
    b.t = 0;
    this.onEvent(type, b);
  }

  _sink(b) {
    b.t += DT / 0.11;
    b.x += (b.tx - b.x) * 0.012;
    b.y += (b.ty - b.y) * 0.02;
    b.alpha = Math.max(0, 1 - b.t);
    b.r = BALL_R * (1 - 0.3 * b.t);
    if (b.t >= 1) b.dead = true;
  }

  /** ワープ通路（透明樹脂の中を転がる） */
  _warp(b) {
    const p = warpPath.at(b.s);
    b.v = Math.min(420, b.v + G * p.ty * 0.12 * DT);
    b.s += b.v * DT;
    const q = warpPath.at(b.s);
    b.x = q.x;
    b.y = q.y;
    if (b.s >= warpPath.total) {
      b.state = 'stage';
      b.vx = 150 + Math.random() * 130;
      b.vy = 0;
      b.side = 1;
    }
  }

  /** ステージ: 皿の上を左右に揺れ、勢いが落ちた所の溝から手前へ落ちる */
  _stage(b) {
    const slope = (stageY(b.x + 0.5) - stageY(b.x - 0.5));
    b.vx += (G * 0.32 * slope) / (1 + slope * slope) * DT;
    b.vx *= 1 - 1.0 * DT;
    b.vx -= Math.sign(b.vx) * Math.min(Math.abs(b.vx), 26 * DT);
    b.x += b.vx * DT;
    const lim = STAGE.half - 2;
    if (Math.abs(b.x - STAGE.x) > lim) {
      b.x = STAGE.x + Math.sign(b.x - STAGE.x) * lim;
      b.vx *= -0.4;
    }
    b.y = stageY(b.x) - 2;
    if (Math.abs(b.vx) < 34 && Math.abs(slope) < 0.09) {
      b.state = 'drop';
      b.vy = 20;
      b.vx = b.vx * 0.5 + gauss() * 7;
    }
  }

  /** ステージの縁から、枠の手前を落ちる */
  _drop(b) {
    b.vy += G * DT * 0.8;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    if (b.y > 670) b.state = 'free';
  }

  /** 釘の間などで止まった玉。実機でも台の振動で動き出す程度の揺れを与える */
  _unstick(b) {
    if (b.state !== 'free') return;
    if (Math.hypot(b.x - b.px, b.y - b.py) > 0.7) {
      b.still = 0;
      return;
    }
    b.still += 1;
    if (b.still > 14) {
      const g = 1 + b.still / 40;
      b.vx += (Math.random() - 0.5) * 320 * g;
      b.vy -= Math.random() * 190 * g;
    }
  }
}

export default BallPhysics;
