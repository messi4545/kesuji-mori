/**
 * StageFX.js - 液晶の上に重ねる 2D エフェクト（粒子・集中線・衝撃波・稲妻・画面割れ）
 * 仮想解像度 843x576 の canvas 1 枚で描く。何も動いていない間は描画を止める。
 */
export const LCD_W = 843;
export const LCD_H = 576;

const AMBIENT = {
  NORMAL: { every: 9, make: () => ({ x: Math.random() * LCD_W, y: LCD_H + 6, vx: 0.2, vy: -0.5 - Math.random(), life: 260, r: 1.6 + Math.random() * 2, c: '#eaffb0' }) },
  RUSH: { every: 1.3, make: () => ({ x: LCD_W + 20, y: Math.random() * LCD_H, vx: -20 - Math.random() * 16, vy: 0, life: 50, r: 1.4, c: '#8fd8ff', streak: 7 }) },
  LT: { every: 1.6, make: () => ({ x: Math.random() * LCD_W, y: LCD_H + 6, vx: (Math.random() - 0.5) * 1.6, vy: -2 - Math.random() * 4, life: 150, r: 1.5 + Math.random() * 3, c: Math.random() < 0.6 ? '#ffd75a' : '#ff8a2a' }) },
  ZONE: { every: 1.6, make: () => ({ x: Math.random() * LCD_W, y: LCD_H + 6, vx: 0, vy: -4 - Math.random() * 5, life: 130, r: 1.4, c: '#ff5b8a', streak: 4 }) }
};

export class StageFX {
  constructor(host) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = LCD_W;
    this.canvas.height = LCD_H;
    this.canvas.className = 'lcd-fx';
    host.appendChild(this.canvas);
    this.g = this.canvas.getContext('2d');
    this.parts = [];
    this.waves = [];
    this.bolts = [];
    this.focus = null;
    this.cracks = null;
    this.ambient = null;
    this.acc = 0;
    this.raf = 0;
    this.last = 0;
  }

  _wake() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(t => this._tick(t));
  }

  setAmbient(name) {
    this.ambient = AMBIENT[name] || null;
    if (this.ambient) this._wake();
  }

  burst(x = LCD_W / 2, y = LCD_H / 2, { count = 40, colors = ['#fff', '#ffe27a', '#ff7a3c'], power = 13, gravity = 0.22, size = 4 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = power * (0.25 + Math.random() * 0.75);
      this.parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: gravity, drag: 0.97,
        life: 40 + Math.random() * 40, r: size * (0.4 + Math.random() * 0.8),
        c: colors[(Math.random() * colors.length) | 0], streak: 2.2
      });
    }
    this._wake();
  }

  /** 大当り中の紙吹雪とメダル */
  confetti(count = 90) {
    const cs = ['#ff3b6b', '#ffd23c', '#3cf0a0', '#48b8ff', '#c26bff', '#fff'];
    for (let i = 0; i < count; i++) {
      this.parts.push({
        x: Math.random() * LCD_W, y: -20 - Math.random() * 260, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3,
        g: 0.02, drag: 0.995, life: 260, r: 5 + Math.random() * 5, c: cs[(Math.random() * cs.length) | 0], spin: Math.random() * 6
      });
    }
    this._wake();
  }

  shockwave(x = LCD_W / 2, y = LCD_H / 2, color = '#ffffff', speed = 26) {
    this.waves.push({ x, y, r: 10, speed, color, life: 1 });
    this._wake();
  }

  lightning(count = 3, color = '#9fe8ff', from = null) {
    for (let i = 0; i < count; i++) {
      let x = from ? from.x : Math.random() * LCD_W;
      let y = from ? from.y : 0;
      const pts = [[x, y]];
      const a = from ? Math.random() * Math.PI * 2 : Math.PI / 2;
      for (let k = 0; k < 9; k++) {
        x += Math.cos(a) * 58 + (Math.random() - 0.5) * 90;
        y += Math.sin(a) * 58 + (Math.random() - 0.5) * (from ? 90 : 24);
        pts.push([x, y]);
      }
      this.bolts.push({ pts, color, life: 1, delay: i * 3 });
    }
    this._wake();
  }

  /** 集中線。color=null で消す */
  setFocus(color, density = 70) {
    this.focus = color ? { color, density } : null;
    if (color) this._wake();
  }

  /** 画面割れ（敗北・ブレイク） */
  crack(x = LCD_W / 2, y = LCD_H / 2) {
    const lines = [];
    const spokes = 15;
    const rings = [];
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const line = [[x, y]];
      let r = 0;
      while (r < 900) {
        r += 50 + Math.random() * 80;
        const j = a + (Math.random() - 0.5) * 0.12;
        line.push([x + Math.cos(j) * r, y + Math.sin(j) * r]);
      }
      lines.push(line);
    }
    for (let k = 1; k < 5; k++) {
      for (let i = 0; i < spokes; i++) {
        const p = lines[i][k];
        const q = lines[(i + 1) % spokes][k];
        if (p && q && Math.random() < 0.72) rings.push([p, q]);
      }
    }
    this.cracks = { lines, rings, life: 1 };
    this._wake();
  }

  clear() {
    this.parts = [];
    this.waves = [];
    this.bolts = [];
    this.focus = null;
    this.cracks = null;
  }

  _tick(now) {
    const f = Math.min(3, (now - this.last) / 16.667);
    this.last = now;
    const g = this.g;
    g.clearRect(0, 0, LCD_W, LCD_H);

    if (this.ambient && this.parts.length < 420) {
      this.acc += f;
      while (this.acc >= this.ambient.every) {
        this.acc -= this.ambient.every;
        this.parts.push({ g: 0, drag: 1, ...this.ambient.make() });
      }
    }

    if (this.focus) {
      const cx = LCD_W / 2;
      const cy = LCD_H / 2;
      g.fillStyle = this.focus.color;
      g.beginPath();
      for (let i = 0; i < this.focus.density; i++) {
        const a = Math.random() * Math.PI * 2;
        const w = 0.004 + Math.random() * 0.016;
        const r0 = 250 + Math.random() * 130;
        g.moveTo(cx + Math.cos(a) * r0 * 1.15, cy + Math.sin(a) * r0 * 0.85);
        g.lineTo(cx + Math.cos(a - w) * 700, cy + Math.sin(a - w) * 700);
        g.lineTo(cx + Math.cos(a + w) * 700, cy + Math.sin(a + w) * 700);
      }
      g.globalAlpha = 0.5;
      g.fill();
      g.globalAlpha = 1;
    }

    g.globalCompositeOperation = 'lighter';
    this.parts = this.parts.filter(p => {
      p.life -= f;
      p.vx *= Math.pow(p.drag, f);
      p.vy = p.vy * Math.pow(p.drag, f) + p.g * f;
      p.x += p.vx * f;
      p.y += p.vy * f;
      if (p.life <= 0 || p.y > LCD_H + 30 || p.x < -80) return false;
      g.globalAlpha = Math.min(1, p.life / 24);
      if (p.spin !== undefined) {
        p.spin += 0.12 * f;
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = p.c;
        const h = p.r * Math.abs(Math.cos(p.spin * 1.7));
        g.fillRect(p.x + Math.sin(p.spin) * 10, p.y, p.r * 1.5, h + 1);
        g.globalCompositeOperation = 'lighter';
      } else if (p.streak) {
        g.strokeStyle = p.c;
        g.lineWidth = p.r;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - p.vx * p.streak, p.y - p.vy * p.streak);
        g.stroke();
      } else {
        g.fillStyle = p.c;
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, 7);
        g.fill();
      }
      return true;
    });

    this.waves = this.waves.filter(w => {
      w.r += w.speed * f;
      w.life -= 0.032 * f;
      if (w.life <= 0) return false;
      g.globalAlpha = w.life * 0.85;
      g.strokeStyle = w.color;
      g.lineWidth = 5 + 30 * w.life;
      g.beginPath();
      g.arc(w.x, w.y, w.r, 0, 7);
      g.stroke();
      return true;
    });

    this.bolts = this.bolts.filter(b => {
      b.delay -= f;
      if (b.delay > 0) return true;
      b.life -= 0.075 * f;
      if (b.life <= 0) return false;
      const path = () => {
        g.beginPath();
        b.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      };
      g.globalAlpha = b.life * 0.5;
      g.strokeStyle = b.color;
      g.lineWidth = 13;
      path();
      g.globalAlpha = b.life;
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      path();
      return true;
    });
    g.globalCompositeOperation = 'source-over';

    if (this.cracks) {
      const c = this.cracks;
      g.globalAlpha = 0.95;
      const draw = (col, w, off) => {
        g.strokeStyle = col;
        g.lineWidth = w;
        g.beginPath();
        c.lines.forEach(l => l.forEach(([x, y], i) => (i ? g.lineTo(x + off, y + off) : g.moveTo(x + off, y + off))));
        c.rings.forEach(([p, q]) => { g.moveTo(p[0] + off, p[1] + off); g.lineTo(q[0] + off, q[1] + off); });
        g.stroke();
      };
      draw('rgba(0,0,0,.65)', 3, 2);
      draw('rgba(255,255,255,.92)', 2, 0);
    }
    g.globalAlpha = 1;

    const busy = this.parts.length || this.waves.length || this.bolts.length || this.focus || this.ambient;
    if (busy || this.cracks) this.raf = requestAnimationFrame(t => this._tick(t));
    else this.raf = 0;
  }
}
