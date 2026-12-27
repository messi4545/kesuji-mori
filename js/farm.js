// けすじーの森：畑（種をまいて、水をやって、収穫）
// 野菜：名前、売値、種の値段、育ちかた、色、収穫の数、だじゃれ
const VEG = {
  daikon: ['ダイコン', 120, 80, 'root', '#f7f4ea', 3, 'ダイコンを収穫した！ これぞダイコン・ミュージック！'],
  ninjin: ['ニンジン', 130, 80, 'root', '#f08a2c', 3, 'ニンジンを収穫した！ ニンジンわりする、おいしさ！'],
  tomato: ['トマト', 160, 120, 'tall', '#e23a2a', 3, 'トマトを収穫した！ 赤いのに、トマらない！'],
  nasu: ['ナス', 150, 110, 'tall', '#5a3a86', 3, 'ナスを収穫した！ やればデキる、やらねばナスぬ！'],
  corn: ['トウモロコシ', 210, 150, 'tall', '#f5cf45', 3, 'トウモロコシを収穫した！ みごろし、もろこし、トウモロコシ！'],
  ichigo: ['イチゴ', 260, 190, 'low', '#e2304a', 3, 'イチゴを収穫した！ これぞイチゴ一会！'],
  kabo: ['カボチャ', 380, 260, 'low', '#e8882a', 2, 'カボチャを収穫した！ カボッと取れた！'],
  suika: ['スイカ', 420, 290, 'low', '#3f8a45', 2, 'スイカを収穫した！ これは、いいスイカげん！'],
  kesudai: ['けすじ大根', 2800, 0, 'root', '#f0d2b4', 1, 'けすじ大根を収穫した！ 引きぬくとき、「めっしー！！」と聞こえた！']
};
const VLEAF = '#4f9a3f', VL2 = '#6ab54e', VPART = {
  daikon: [['c', [.1, .045, .36, 14], '#f7f4ea', [0, .2, 0]], ['s', [.1, 12], '#f7f4ea', [0, .38, 0], [0, 0, 0], [1, .5, 1]], ...[-1, 0, 1].map(i => ['s', [.07, 8], i ? VLEAF : VL2, [i * .09, .52, 0], [0, 0, -i * .5], [.5, 2, .3]])],
  ninjin: [['o', [.095, .4, 14], '#f08a2c', [0, .22, 0], [Math.PI, 0, 0]], ['s', [.093, 12], '#f08a2c', [0, .42, 0], [0, 0, 0], [1, .4, 1]], ...[-1, 0, 1].map(i => ['s', [.06, 8], VL2, [i * .07, .54, 0], [0, 0, -i * .5], [.4, 1.9, .3]])],
  tomato: [['s', [.17, 16], '#e23a2a', [0, .15, 0], [0, 0, 0], [1.08, .88, 1.08]], ...[0, 1, 2, 3, 4].map(i => ['s', [.05, 8], VLEAF, [Math.cos(i * 1.257) * .07, .305, Math.sin(i * 1.257) * .07], [0, -i * 1.257, 0], [1.5, .3, .5]])],
  nasu: [['s', [.12, 14], '#4c2f78', [0, .16, 0], [0, 0, 0], [1, 1.3, 1]], ['s', [.09, 12], '#5a3a86', [0, .32, 0], [0, 0, 0], [.85, 1.2, .85]], ['o', [.09, .09, 7], VLEAF, [0, .42, 0]], ['c', [.02, .02, .08, 6], VLEAF, [0, .48, 0]]],
  corn: [['s', [.1, 14], '#f5cf45', [0, .25, 0], [0, 0, 0], [1, 2.3, 1]], ...[-1, 1].map(i => ['s', [.1, 10], '#8cc25a', [i * .07, .16, -.01], [0, 0, -i * .3], [.6, 1.9, .9]])],
  ichigo: [['o', [.13, .24, 14], '#e2304a', [0, .14, 0], [Math.PI, 0, 0]], ['s', [.13, 14], '#e2304a', [0, .25, 0], [0, 0, 0], [1, .55, 1]], ...[0, 1, 2, 3, 4].map(i => ['s', [.05, 8], VLEAF, [Math.cos(i * 1.257) * .07, .31, Math.sin(i * 1.257) * .07], [0, -i * 1.257, 0], [1.4, .35, .6]])],
  kabo: [...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ['s', [.13, 12], i % 2 ? '#e8882a' : '#d97a1e', [Math.cos(i * .785) * .11, .16, Math.sin(i * .785) * .11], [0, 0, 0], [1, 1.15, 1]]), ['c', [.02, .035, .12, 7], '#5f7a35', [0, .34, 0], [0, 0, .2]]],
  suika: [['s', [.22, 20], '#3f8a45', [0, .2, 0]], ...[0, 1, 2, 3, 4].map(i => ['t', [.217, .013, 24], '#1f4a2a', [0, .2, 0], [0, i * .628, 0]]), ['c', [.015, .015, .08, 6], '#6a8a3a', [0, .44, 0]]]
};
for (const k in VEG) { const v = VEG[k]; special('r_' + k, { n: v[0], p: v[1], cat: 'fruit', c: v[4], eat: 1, veg: k }); FRUITM[k] = VPART[k] || []; if (v[2]) item('n_' + k, { n: v[0] + 'の種', p: Math.round(v[2] / 4), buy: v[2], cat: 'seed', plant: 1, veg: k, note: '植えて、水をやると育つ' }); }
item('fert', { n: 'けすじ印の肥料', p: 60, cat: 'mat', note: 'ポケットから使うと、近くの野菜が、ひとまわり育つ' });
item('wood', { n: 'もくざい', p: 20, cat: 'mat', note: 'スコップで木をコンコンすると、とれる' }); item('stone', { n: 'いし', p: 25, cat: 'mat', note: 'スコップで岩をたたくと、とれる' });
{
  const im = itemModel; itemModel = function (id) {
    if (id === 'r_kesudai') { const g = new T.Group(), h = Heads.mesh('kesuji', '#fff0dc'); h.scale.setScalar(.4); h.position.y = .1; g.add(h, mesh(model('ksdi', [['o', [.1, .22, 10], '#f0d2b4', [0, .06, 0], [Math.PI, 0, 0]], ...[-1, 0, 1].map(i => ['s', [.08, 8], i ? VLEAF : VL2, [i * .09, .62, 0], [0, 0, -i * .5], [.5, 2, .3]])]), VC)); return g; }
    const it = ITEMS[id]; if (it && it.cat === 'seed') return mesh(model('sd' + it.veg, [['b', [.36, .46, .05], '#f6ecd2', [0, .25, 0], [-.08, 0, 0]], ['b', [.37, .09, .055], VEG[it.veg][4], [0, .44, -.015], [-.08, 0, 0]], ['s', [.1, 12], VEG[it.veg][4], [0, .22, .035], [0, 0, 0], [1, 1, .3]], ['s', [.05, 8], VLEAF, [.05, .33, .035], [0, 0, .6], [1.4, .5, .3]]]), VC);
    if (id === 'wood') return mesh(model('woodi', [['c', [.09, .09, .5, 12], '#9a6a3f', [-.09, .1, 0], [1.57, 0, 0]], ['c', [.09, .09, .5, 12], '#a87648', [.1, .1, .03], [1.57, 0, 0]], ['c', [.09, .09, .5, 12], '#94643a', [0, .26, .01], [1.57, 0, 0]], ...[[-.09, .1, 0], [.1, .1, .03], [0, .26, .01]].map(([x, y, z]) => ['c', [.07, .07, .505, 12], '#e8cc9a', [x, y, z], [1.57, 0, 0]])]), VC);
    if (id === 'stone') return mesh(model('stonei', [['i', [.17, 1], '#9aa0a5', [0, .13, 0], [0, .4, 0], [1.1, .75, .9]], ['i', [.09, 1], '#b2b7bb', [.17, .07, .08]]]), VC); if (id === 'fert') return mesh(model('ferti', [['s', [.2, 14], '#d9c08a', [0, .19, 0], [0, 0, 0], [1, 1.05, .8]], ['c', [.07, .11, .1, 12], '#d9c08a', [0, .42, 0]], ['t', [.075, .02, 14], '#a8352a', [0, .39, 0], [1.57, 0, 0]], ['s', [.08, 10], VLEAF, [0, .19, .14], [0, 0, .5], [1.3, .7, .3]]]), VC); return im(id);
  };
}
const Farm = {
  GROW: 150e3, near(x, z, r = 1) { return World.near(x, z, r, o => o.t === 'crop'); },
  seeds() { const R = seeded('sd' + G.key()), l = Object.keys(VEG).filter(k => VEG[k][2] && k !== 'daikon'), o = ['daikon']; while (o.length < 4) o.push(l.splice(R() * l.length | 0, 1)[0]); return o.map(k => ({ id: 'n_' + k, p: VEG[k][2], note: '植えて、水をやろう' })); },
  sow(p, id) { const [a, b] = G.front(p, 1), x = Math.floor(a) + .5, z = Math.floor(b) + .5, h = World.near(x, z, .8, o => o.t === 'hole' && !o.glow); if (h) World.del(h); if (!World.free(x, z, .7) || z > 15.5) { if (h) World.add(h); return UI.toast('ここには植えられない。草や道のない所をさがそう'); } let k = ITEMS[id].veg; if (k === 'daikon' && ITEMS[id].cat === 'seed') { S.dk = (S.dk || 0) + 1; if (Math.random() < .14 || S.dk % 6 === 3) k = 'kesudai'; } G.take(id); World.add({ t: 'crop', x, z, k, g: 0, wet: 0, wt: 0 }); S.st.plant++; Snd.play('dig'); Gfx.burst(x, .1, z, ['#8a6a45', '#6b4a2a'], 6); if (!S.seen.crop) { S.seen.crop = 1; UI.toast('種をまいた！ ジョウロで水をやると、数分でひとまわり育つ'); } },
  water(o) { if (o.wet || o.g > 2) return false; o.wet = 1; o.wt = +G.now(); World.redraw(o); return true; },
  grow(o, n = 1) { if (o.g > 2) return; o.g = Math.min(3, o.g + n); o.wet = 0; World.redraw(o); if (!G.room && Math.hypot(o.x - G.P[0].x, o.z - G.P[0].z) < 14) { for (let i = 0; i < 6; i++) Gfx.puff(o.x, .5, o.z, { c: '#b9f08a', up: .8, k: .2, a: .9 }); Snd.play(o.g > 2 ? 'grow' : 'pop'); } },
  tick() { const now = +G.now(); for (const o of World.objs) if (o.t === 'crop' && o.g < 3) { if (o.wt > now) o.wt = now; if (!o.wet && G.rain && !G.room) { o.wet = 1; o.wt = now; World.redraw(o); } if (o.wet && now - o.wt > this.GROW) this.grow(o); } },
  state(o) { const n = o.k === 'kesudai' && o.g < 2 ? 'daikon' : o.k, nm = VEG[n][0]; if (o.wet) { const m = Math.max(1, Math.ceil((this.GROW - (G.now() - o.wt)) / 6e4)); return `${nm}。${['土の中で、のびをしている', 'すくすく育っている', 'もうすぐ、実がなりそうだ'][o.g]}（あと${m}分くらい）`; } return `${nm}。土が、かわいている。水がほしそうだ`; },
  target(p, x, z) { const o = this.near(x, z, .95); if (!o) return null; const can = S.tools.includes('can'); return { l: o.g > 2 ? '収穫する' : !o.wet && can ? '水をやる' : 'ようすを見る', x: o.x, z: o.z, y: .9, f: () => { if (o.g > 2) return this.pick(p, o); if (!o.wet && can) { p.ch.play('water', .7); Snd.play('water'); for (let i = 0; i < 6; i++) Gfx.puff(o.x, .8, o.z, { c: '#8fd8ff', g: 4, k: .12, a: .9, j: .4 }); this.water(o); return; } Snd.play('ok'); UI.toast(this.state(o) + (can || o.wet ? '' : '。ジョウロは、けすきち商店で買える')); } }; },
  async pick(p, o) {
    if (o.pk) return; o.pk = 1; const v = VEG[o.k], id = 'r_' + o.k, f = !(S.veg || (S.veg = {}))[o.k], big = o.k === 'kesudai'; G.busy++; try {
      p.ch.play('shake', .5); Snd.play('shake'); await wait(420); if (big) { Snd.play('hurt'); G.N.forEach(n => { if (n.on && Math.hypot(n.x - o.x, n.z - o.z) < 9) n.ch.play('up', 1.4); }); for (let i = 0; i < 14; i++) Gfx.puff(o.x, .8, o.z, { c: i % 2 ? '#ffe07a' : '#fff', j: 1.4, up: 1, k: .3, a: .9 }); UI.lyric('め っ し ー ー ー ！ ！'); await wait(900); UI.lyric(''); }
      World.del(o); Gfx.burst(o.x, .2, o.z, ['#8a6a45', '#6b4a2a'], 8); S.veg[o.k] = (S.veg[o.k] || 0) + 1; S.st.crop = (S.st.crop || 0) + 1; for (let i = 0; i < v[5]; i++) G.give(id); if (f || big) { p.rot = 0; p.ch.play('up', 0); const s = itemSprite(id, .7); p.ch.up.add(s); Snd.play('catch'); await UI.say(null, v[6] + (v[5] > 1 ? `\n（${v[5]}つ、手に入れた）` : ''), id); p.ch.up.clear(); p.ch.mode = ''; } else { Snd.play('pick'); UI.toast(`${v[0]}を、${v[5]}つ収穫した！`, id); }
    } finally { G.busy--; } G.save();
  },
  fert(p) { const l = World.objs.filter(o => o.t === 'crop' && o.g < 3 && Math.hypot(o.x - p.x, o.z - p.z) < 2.6); if (!l.length) return UI.toast('近くに、育てている野菜がない'); G.take('fert'); l.forEach(o => this.grow(o)); UI.toast(`野菜が${l.length}つ、ぐんと育った！`, 'fert'); },
  // 0:芽 1:小さい葉 2:大きい葉と花 3:収穫できる
  draw(o) {
    const v = VEG[o.k], ty = v[3], g = new T.Group(), so = o.wet ? '#4f3420' : '#80593a', P = [['s', [.42, 14], so, [0, 0, 0], [0, 0, 0], [1.1, .26, .95]]], lf = (n, h, r, s = 1) => { for (let i = 0; i < n; i++) { const a = i * 6.283 / n + .4; P.push(['s', [.1 * s, 8], i % 2 ? VLEAF : VL2, [Math.cos(a) * r, h, Math.sin(a) * r], [Math.sin(a) * .7, 0, -Math.cos(a) * .7], [.6, 1.9, .4]]); } };
    if (o.g === 0) lf(2, .18, .05, .7); else if (ty === 'root') { lf(4 + o.g, .2 + o.g * .06, .1 + o.g * .02, .8 + o.g * .25); if (o.g > 2) P.push(['c', [.13, .13, .18, 14], v[4], [0, .14, 0]], ['s', [.13, 14], v[4], [0, .23, 0], [0, 0, 0], [1, .4, 1]]); }
    else if (ty === 'tall') { const h = [0, .4, .75, .95][o.g]; P.push(['c', [.025, .035, h, 7], VLEAF, [0, h / 2 + .05, 0]]); for (let i = 0; i < 2 + o.g * 2; i++) { const a = i * 2.4, y = .2 + i / (2 + o.g * 2) * h; P.push(['s', [.12, 8], i % 2 ? VLEAF : VL2, [Math.cos(a) * .15, y, Math.sin(a) * .15], [0, -a, .3], [1.5, .3, .7]]); } if (o.g === 2) for (let i = 0; i < 3; i++) P.push(['s', [.045, 8], '#ffe88a', [Math.cos(i * 2.1 + .8) * .17, .5 + i * .1, Math.sin(i * 2.1 + .8) * .17]]); }
    else { lf(5 + o.g * 2, .16, .16 + o.g * .06, .8 + o.g * .14); if (o.g === 2) for (let i = 0; i < 3; i++) P.push(['s', [.05, 8], o.k === 'ichigo' ? '#fff' : '#ffd84f', [Math.cos(i * 2.1 + .8) * .22, .25, Math.sin(i * 2.1 + .8) * .22]]); }
    g.add(mesh(model(`cr${o.k === 'kesudai' && o.g < 3 ? 'daikon' : o.k}${o.g}${o.wet ? 'w' : ''}`, P), VC));
    if (o.g > 2 && ty !== 'root') { const L = ty === 'tall' ? [[.18, .42, .16, .72], [-.2, .58, .12, .72], [.02, .74, .2, .72]] : o.k === 'ichigo' ? [[.22, .08, .24, .8], [-.24, .08, .2, .8], [0, .08, .34, .8]] : [[.12, .05, .24, 1.25], [-.3, .05, .1, 1]]; for (const [x, y, z, s] of L) { const q = itemModel('r_' + o.k); q.scale.setScalar(s); q.position.set(x, y, z); g.add(q); } }
    if (o.g > 2 && o.k === 'kesudai') { const h = Heads.mesh('kesuji', '#fff0dc'); h.scale.setScalar(.62); h.position.set(0, .04, .02); g.add(h); g.children[0].scale.set(1, 1, 1); g.children[0].position.y = -.02; const t = mesh(model('kstp', [-1, 0, 1].map(i => ['s', [.12, 8], i ? VLEAF : VL2, [i * .13, .92, 0], [0, 0, -i * .5], [.5, 2, .3]])), VC); g.add(t); o.ani = t2 => { g.rotation.z = Math.sin(t2 * 3 + o.x) * .07; }; }
    if (o.g > 2 && o.k !== 'kesudai') o.ani = t => { g.scale.setScalar(1 + Math.sin(t * 3 + o.x) * .02); };
    g.position.set(o.x, Math.max(groundH(o.x, o.z), 0), o.z); o.m = g; World.group.add(g);
  }
};
{
  const dr = World.draw, pl = G.plant, st = G.step, tg = G.target, us = G.use, dg = G.dig, nd = G.nextDay, sh = G.shake, kd = Noodle.kind;
  World.draw = function (o) { if (o.t === 'crop') return Farm.draw(o); if (o.t === 'bottle') return Diy.bottle(o); if (o.t === 'item' && (['wood', 'stone', 'fert'].includes(o.id) || ITEMS[o.id].cat === 'seed')) { const m = itemModel(o.id); m.position.set(o.x, Math.max(groundH(o.x, o.z), 0), o.z); o.m = m; this.group.add(m); return; } return dr.call(this, o); };
  G.plant = function (p, id) { const it = ITEMS[id]; if (it.cat === 'seed') return Farm.sow(p, id); if (id === 'fert') return Farm.fert(p); if (it.veg && it.cat === 'fruit') { const [x, z] = this.front(p, 1), h = World.near(x, z, 1.1, o => o.t === 'hole' && !o.glow); if (h) return Farm.sow(p, id); } return pl.call(this, p, id); };
  G.step = function (dt, i) { st.call(this, dt, i); if (this.mode === 'play' && !this.demo && (this.cropT = (this.cropT || 0) - dt) <= 0) { this.cropT = 1; Farm.tick(); } };
  G.nextDay = function () { nd.call(this); for (const o of World.objs) if (o.t === 'crop' && o.g < 3) { o.g++; o.wet = 0; World.redraw(o); } };
  G.target = function (p) { const r = tg.call(this, p); if (this.room || p.fish || Oni.s || r && r.l === 'はなす') return r; const [x, z] = this.front(p, .8); if (r && r.l === '拾う') return r; const b = World.near(x, z, 1.1, o => o.t === 'bottle'); if (b) return { l: 'ボトルを拾う', x: b.x, z: b.z, y: .8, f: () => Talk.run(() => Diy.open(b)) }; return Farm.target(p, x, z) || r; };
  G.use = function (p) { const c = S.tool[p.i] === 'can' && !this.room && !p.fish && !(p.act > 0), t0 = p.then; us.call(this, p); if (c && p.act > 0 && p.then && p.then !== t0) { const f = p.then; p.then = () => { f(); const [x, z] = this.front(p, 1); let n = 0; for (const o of World.objs.slice()) if (o.t === 'crop' && Math.hypot(o.x - x, o.z - z) < 1.7 && Farm.water(o)) n++; if (n) Snd.play('ok'); }; } };
  G.dig = function (p, o, x, z) {
    if (o && o.t === 'tree' && (o.age ?? 4) >= 4 && o.k !== 'palm') { Snd.play('rock'); p.ch.play('swing', .25); if (o.wd !== S.day) { o.wd = S.day; o.wn = 0; } o.ani = (t0 => t => { const k = (t - t0) / .3; if (o.m) o.m.rotation.z = k < 1 ? Math.sin(k * 20) * .03 * (1 - k) : 0; if (k >= 1) o.ani = null; })(this.t); for (let i = 0; i < 4; i++) Gfx.puff(o.x, .8, o.z + .4, { c: '#c79a68', g: 3, k: .14, a: .9, j: .5 }); if (o.wn > 2) return UI.toast('この木は、もうじゅうぶん。また明日'); o.wn++; this.drop(o.x + rnd([-1, 0, 1]), o.z + 1, 'wood'); Snd.play('put'); if (!S.seen.wood) { S.seen.wood = 1; UI.toast('「もくざい」だ！ DIY（工作）の材料になる', 'wood'); } return; }
    if (!o || o.t === 'hole') { const c = Farm.near(x, z, .8); if (c) { if (c.g > 2) return Farm.pick(p, c); Snd.play('dig'); World.del(c); this.give('n_' + (c.k === 'kesudai' ? 'daikon' : c.k)); return UI.toast('ほりおこして、種にもどした'); } }
    const rk = o && o.t === 'rock' && o.used !== S.day; dg.call(this, p, o, x, z); if (rk && o.used === S.day && !o.hit) { for (let i = 0; i < 2; i++) this.drop(o.x + (i ? 1 : -1), o.z + 1, 'stone'); if (!S.seen.stone) { S.seen.stone = 1; UI.toast('「いし」がとれた！ DIY（工作）の材料になる', 'stone'); } }
  };
  G.shake = async function (p, o) { const n = o.day !== S.day && !o.f; await sh.call(this, p, o); if (n && o.day === S.day && Math.random() < .4) this.drop(o.x + 1, o.z + .6, 'branch'); };
  Noodle.kind = function (t) { const it = ITEMS[t]; return !it ? kd.call(this, t) : t === 'r_kesudai' ? 'face' : it.veg && it.cat === 'fruit' ? 'veg' : t === 'stone' ? 'junk' : it.cat === 'mat' || it.cat === 'seed' ? 'weed' : kd.call(this, t); };
}
GOALS.push(['crop', '大地のめぐみ', '畑で、野菜を収穫する', s => s.st.crop >= 1, 800], ['crop8', '八百けす', '野菜を8種類、収穫する', s => Object.keys(s.veg || {}).length >= 8, 6000], ['kesudai', 'ぬいてはいけないやつ', 'けすじ大根を、引っこぬく', s => (s.veg || {}).kesudai >= 1, 3000]);
SCOOP.push(['crop', 3, () => ['畑から、ふしぎな声', `${G.me}さんの畑で、大豊作。「大根が、こっちを見ていた」との証言も。`]]);
