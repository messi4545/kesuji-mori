// けすじーの森：けすじ相撲（ひとりは住民と、ふたりは、めっし対けすじー）
special('k_mawashi', { n: '横綱のまわし', cat: 'furn', w: 1, d: 1, p: 2400, parts: [['b', [.8, .1, .5], '#7a4a2a', [0, .05, 0]], ['c', [.05, .05, .8, 8], '#7a4a2a', [0, .5, -.1]], ['c', [.3, .3, .2, 20], '#1f3a8a', [0, .85, 0]], ['t', [.31, .06, 24], '#fff6e3', [0, .9, 0], [1.57, 0, 0]], ['b', [.24, .5, .05], '#1f3a8a', [0, .6, .3]], ...[-1, 0, 1].map(i => ['b', [.05, .22, .02], '#fff', [i * .16, .72, .34]]), ['b', [.12, .12, .02], '#f3c13a', [0, .5, .335]]] });
const RIKI = [['ichi', 'ケスイチ山', 1], ['momo', '×の海', 2], ['jiro', 'ケスジロ錦', 3], ['kesmon', 'ケスモン龍', 4], ['yon', 'ケス四ノ富士', 5]], SR = 3.15;
const Sumo = {
  s: null, rec() { return S.sumo || (S.sumo = { messi: 0, kesuji: 0, lv: 0 }); },
  async menu() {
    const r = this.rec(); if (Hide.s || G.cup) return UI.say(null, 'いまは、ほかの遊びのまっさいちゅうだ！'); if (S.two) { const i = await UI.ask(null, `けすじ相撲！ めっし 対 けすじー\n通算　めっし ${r.messi}勝　けすじー ${r.kesuji}勝`, ['はっけよい！（2本先取）', 'やめる']); if (i === 0) return this.go(null); return; }
    const l = RIKI.slice(0, Math.min(RIKI.length, r.lv + 1)), i = await UI.ask(null, `けすじ相撲の対戦相手をえらぼう。\nふたりプレイなら、${G.mate}と対戦できる。`, [...l.map(q => `${q[1]}（強さ${q[2]}）`), 'やめる']); if (l[i]) return this.go(l[i]);
  },
  async go(o) { await UI.fade(() => { G.save(); G.P.forEach(p => { G.endFish(p); p.goto = null; Gfx.out.remove(p.ch.g); }); const q = G.P[0]; G.room = { k: 'sumo', bx: clamp(q.x, 9, 17), bz: PLAZA.z + 5, o }; Gfx.inside(true); document.body.classList.add('sumo'); Rooms.fill('sumo'); G.P.forEach(p => { Gfx.room.add(p.ch.g); p.ch.tool(null); }); this.reset(); }); UI.place('けすじ相撲'); const s = this.s; await wait(300); await UI.say(this.gyo, s.round || !S.seen.sumo ? `${document.body.classList.contains('touch') ? '赤いボタンで、つっぱり。白いボタンで、ふんばる。' : 'F で、つっぱり。G で、ふんばる。（二人目は、K と L）'}\nつっぱりを、ふんばりで受けると、はねかえせます。` : 'では……。'); S.seen.sumo = 1; await this.ready(); },
  get gyo() { return { ...NPC.hebi, n: '行司の館長', k: 'hebi' }; },
  build() {
    const R = Rooms, w = 13, d = 10, g = new T.Group(); if (R.g) Gfx.room.remove(R.g); R.g = g; Gfx.room.add(g); Object.assign(R, { w, d, solids: [], hot: [], npc: [], ani: [], items: [], party: 0, hh: 2.7, sky: null });
    const fl = mesh(new T.CircleGeometry(30, 40), new T.MeshStandardMaterial({ color: lin('#8a5a36'), roughness: 1 }), 0, -.42, 0, false); fl.rotation.x = -HALF; g.add(fl); const tw = []; for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; if (i % 7 !== 3) tw.push(['s', [.12, 10], i % 2 ? '#d9b873' : '#cfab62', [Math.cos(a) * (SR + .06), .03, Math.sin(a) * (SR + .06)], [0, -a - HALF, 0], [2.9, .9, 1]]); } g.add(mesh(build([['b', [8.6, .4, 8.2], '#c99a62', [0, -.21, 0]], ['b', [8.7, .1, 8.3], '#a87a48', [0, -.36, 0]], ['c', [SR + .06, SR + .06, .02, 48], '#dcb27a', [0, 0, 0]], ...tw, ['b', [.08, .012, .7], '#fff', [-.6, .015, 0]], ['b', [.08, .012, .7], '#fff', [.6, .015, 0]]]), VC));
    for (const x of [-1, 1]) g.add(mesh(build([['c', [.16, .16, .5, 12], ['', '#d23b2b', '#2f6fb0'][x + 1 ? 2 : 1], [x * 4, .2, -3.9]]]), VC)); const sg = R.sign('けすじ相撲　千秋楽', 0, 2.6, -5, 4.2, '#b0291e', '#fff6e3'); sg.traverse(m => { m.castShadow = false; });
    const o = G.room.o, aud = VILL.filter(k => !o || k !== o[0]); aud.forEach((k, i) => { const n = R.add(k, (i - (aud.length - 1) / 2) * 1.5, -4.7, 0, { nosolid: 1, y: -.42 }); n.aud = 1; }); const h = R.add('hebi', 0, -3.6, 0, { nosolid: 1 }); h.gyo = 1; if (o) { const c = new Chara({ ...NPC[o[0]] }); g.add(c.g); this.cpu = { i: 1, ch: c, x: 0, z: 0, rot: 0, spd: 0, ai: 1, sit: null }; } else this.cpu = null;
    const F = [G.P[0], o ? this.cpu : G.P[1]]; this.s = { F, W: [0, 0], round: 0, on: false, w: 1, lv: o ? o[2] : 0, o, t: 0, lt: G.t }; F.forEach(f => { f.vx = f.vz = 0; f.dmg = 0; f.cd = 0; f.gd = 0; }); R.ani.push(t => { const s = this.s; if (!s) return; const dt = Math.min(.05, t - s.lt); s.lt = t; if (dt > 0) this.tick(dt); });
  },
  reset() { const s = this.s; s.F.forEach((f, i) => { f.x = i ? .95 : -.95; f.z = 0; f.rot = i ? -HALF : HALF; f.vx = f.vz = 0; f.dmg = 0; f.cd = 0; f.gd = 0; f.sit = null; f.goto = null; f.ch.mode = ''; f.ch.g.rotation.set(0, f.rot, 0); f.ch.g.position.set(f.x, 0, f.z); }); s.on = false; s.t = 0; this.hud(); },
  hud() { const s = this.s, e = $('#hosp'); if (!s) { e.hidden = true; return; } const n = i => s.o ? i ? s.o[1] : G.me : i ? G.mate : G.me, d = i => '●'.repeat(s.W[i]) + '○'.repeat(2 - s.W[i]), k = [s.W, ...s.F.map(f => f.dmg | 0)].join(); if (this.hk === k && !e.hidden) return; this.hk = k; e.hidden = false; e.innerHTML = `<small>ふらふら度が高いほど、ふっとぶ</small><span>${esc(n(0))} ${d(0)} <b>${s.F[0].dmg | 0}</b>　対　<b>${s.F[1].dmg | 0}</b> ${d(1)} ${esc(n(1))}</span>`; },
  async ready() { const s = this.s; this.reset(); G.busy++; try { UI.place('はっけよーい……'); Snd.play('bell'); await wait(1300); UI.place('のこった！！'); Snd.play('rare'); } finally { G.busy--; } if (this.s === s) s.on = true; },
  hit(f) {
    const s = this.s; if (!s || !s.on || f.cd > 0 || f.gd > 0) return; const o = s.F[1 - s.F.indexOf(f)]; f.cd = .42; f.ch.play('swing', .22); Snd.play('swing'); const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) || .01, a = (Math.sin(f.rot) * dx + Math.cos(f.rot) * dz) / d; f.vx += Math.sin(f.rot) * 1.6; f.vz += Math.cos(f.rot) * 1.6; if (d > 1.35 || a < .35) return;
    if (o.gd > 0) { f.vx = -dx / d * (5 + f.dmg * .05); f.vz = -dz / d * (5 + f.dmg * .05); f.dmg += 9; f.cd = .8; Snd.play('rock'); Gfx.burst((f.x + o.x) / 2, .8, (f.z + o.z) / 2, '#ffe17a', 10); UI.toast('はねかえした！'); return; } const pw = 3.1 + o.dmg * .055; o.vx += dx / d * pw; o.vz += dz / d * pw; o.dmg += 7 + Math.random() * 4; o.ch.play('shake', .25); Snd.play('hurt'); Gfx.burst((f.x + o.x) / 2, .8, (f.z + o.z) / 2, '#ffffff', 6);
  },
  guard(f) { const s = this.s; if (!s || !s.on || f.cd > 0 || f.gd > 0) return; f.gd = .48; f.cd = .95; f.ch.play('sad', .48); Snd.play('plop'); },
  think(f, dt) {
    const s = this.s, o = s.F[0], L = s.lv, dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) || .01, r = Math.hypot(f.x, f.z); f.th = (f.th || 0) - dt; if (f.th < 0) { f.th = .55 - L * .065 + Math.random() * .4; const p = Math.random(); if (d < 1.3) { if (o.cd > .3 && p < .12 * L || p < .1 + L * .025) this.guard(f); else if (p < .5 + L * .09) this.hit(f); } f.side = Math.random() < .5 ? -1 : 1; }
    let mx = dx / d, mz = dz / d; if (d < 1) { mx = -dz / d * f.side * .5; mz = dx / d * f.side * .5; } if (r > 2) { mx -= f.x / r * (r - 1.6) * (.4 + L * .15); mz -= f.z / r * (r - 1.6) * (.4 + L * .15); } const l = Math.hypot(mx, mz) || 1, v = f.gd > 0 ? 0 : 1.9 + L * .22; f.x += mx / l * v * dt; f.z += mz / l * v * dt; f.rot = G.turn(f.rot, Math.atan2(dx, dz), dt * 9); f.spd = v;
  },
  tick(dt) {
    const s = this.s; if (!G.room || G.room.k !== 'sumo') return; this.hud(); Rooms.npc.forEach((n, i) => { if (s.on && !n.gyo && Math.random() < dt * .5) n.ch.play(rnd(['happy', 'dance', 'talk']), 1); }); const [a, b] = s.F; if (b.ai && !s.on) { b.ch.tick(dt, 0); }
    if (!s.on || G.busy || UI.open) return; s.t += dt; if (b.ai) this.think(b, dt); for (const f of s.F) { f.cd = Math.max(0, f.cd - dt); f.gd = Math.max(0, f.gd - dt); const k = f.gd > 0 ? .35 : 1; f.x += f.vx * dt * k; f.z += f.vz * dt * k; const e = Math.exp(-dt * 4.2); f.vx *= e; f.vz *= e; }
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .01; if (d < .74) { const k = (.74 - d) / 2; a.x -= dx / d * k; a.z -= dz / d * k; b.x += dx / d * k; b.z += dz / d * k; } if (s.t > 25) { for (const f of s.F) f.dmg += dt * 6; } if (b.ai) { b.ch.g.position.set(b.x, 0, b.z); b.ch.g.rotation.y = b.rot; b.ch.tick(dt, b.gd > 0 ? 0 : b.spd); }
    const A = Math.hypot(a.x, a.z), B = Math.hypot(b.x, b.z); if (A > SR || B > SR) this.out(A > B ? 0 : 1);
  },
  out(i) {
    const s = this.s, f = s.F[i], w = s.F[1 - i]; s.on = false; s.W[1 - i]++; return Talk.run(async () => {
      Snd.play('boom'); const dx = f.x, dz = f.z, l = Math.hypot(dx, dz) || 1, X = f.x, Z = f.z; f.ch.play('sad', 0); w.ch.play('happy', 0); for (let k = 0; k < 16; k++) { f.x = X + dx / l * k * .09; f.z = Z + dz / l * k * .09; f.ch.g.position.set(f.x, Math.sin(k / 15 * 3.14) * .9 - (k / 15) * .3, f.z); f.ch.g.rotation.z = k * .1; await wait(28); } f.ch.g.rotation.z = 0; Gfx.burst(f.x, 0, f.z, '#e6cf9a', 14); const nm = q => s.o ? q ? s.o[1] : G.me : q ? G.mate : G.me, kim = rnd(['押し出し', '突き出し', '寄り切り', 'けすじ投げ', 'うっちゃり', 'ヒゲすかし', '顔だけ出し']); this.hud();
      await UI.say(this.gyo, `勝負あり！ 決まり手は、${kim}〜。${kim}で、${nm(1 - i)}の、勝ち〜。`); s.round++; if (Math.max(...s.W) < 2) return 1; return 0;
    }).then(go => go ? this.ready() : this.finish());
  },
  async finish() {
    const s = this.s, win = s.W[0] > s.W[1] ? 0 : 1, r = this.rec(); return Talk.run(async () => {
      if (s.o) { if (!win) { const id = 'sumo' + s.lv, f = !S.gday[id]; S.gday[id] = 1; const m = f ? 400 + s.lv * 300 : 100; Snd.play('rare'); G.pay(m); S.st.sumo = (S.st.sumo || 0) + 1; await UI.say(this.gyo, `${G.me}の、優勝〜！ 懸賞金、${yen(m)}〜！`); if (s.lv > r.lv) { r.lv = s.lv; if (s.lv < RIKI.length) await UI.say(null, `つぎの相手、「${RIKI[s.lv][1]}」と戦えるようになった！`); else { G.give('k_mawashi'); await UI.say(this.gyo, '全力士を、たおされましたな……。横綱の誕生です。これを。'); await UI.say(null, '「横綱のまわし」をもらった！', 'k_mawashi'); } } } else { const n = { ...NPC[s.o[0]], k: s.o[0] }; await UI.say(n, n.mute ? '×♪（四股をふんで、よろこんでいる）' : rnd(['ごっつあんです！', '足もとが、お留守だったぞ。', 'いい勝負だった！ また、とろう！'])); } }
      else { const k = (S.who === 'messi') === !win ? 'messi' : 'kesuji'; r[k]++; S.st.sumo = (S.st.sumo || 0) + 1; Snd.play('rare'); if (!S.gday.sumo2) { S.gday.sumo2 = 1; G.pay(1500); } await UI.say(this.gyo, `優勝は、${win ? G.mate : G.me}〜！\n通算、めっし ${r.messi}勝、けすじー ${r.kesuji}勝〜。`); }
      const i = await UI.ask(null, 'もう一番、とる？', ['とる！', '広場にもどる']); return i === 0;
    }).then(a => { if (a) { s.W = [0, 0]; s.round = 0; return this.ready(); } return this.back(); });
  },
  async back() { G.busy++; try { await UI.fade(() => { G.P.forEach((p, i) => { p.ch.g.rotation.set(0, 0, 0); Gfx.room.remove(p.ch.g); Gfx.out.add(p.ch.g); p.x = G.room.bx + i * .8; p.z = G.room.bz; p.rot = 0; p.ch.mode = ''; p.ch.tool(S.tool[p.i]); }); G.room = null; Gfx.inside(false); document.body.classList.remove('sumo'); this.s = null; this.hk = ''; $('#hosp').hidden = true; G.save(); }); } finally { G.busy--; } }
};
Rooms.r_sumo = function () { Sumo.build(); };
{
  const lv = Rooms.leave, tg = Rooms.target, co = Rooms.collide, us = G.use, vw = Rooms.view, tk = Rooms.tick, bd = Extra.board, on = () => G.room && G.room.k === 'sumo';
  Rooms.leave = async function () { return on() ? 0 : lv.call(this); }; Rooms.collide = function (p) { if (!on()) return co.call(this, p); }; Rooms.target = function (p, x, z) { return on() ? Sumo.s && Sumo.s.on ? { l: '', x: p.x, z: p.z, y: 9, f: () => Sumo.hit(p) } : null : tg.call(this, p, x, z); };
  G.use = function (p) { return on() ? Sumo.guard(p) : us.call(this, p); }; Rooms.view = function () { return on() ? [0, .5, -.4, Gfx.w < Gfx.h ? 19 : 14, .66] : vw.call(this); }; Rooms.tick = function (dt) { tk.call(this, dt); if (on()) { Gfx.rh.intensity = .55; Gfx.rs.intensity = .8; } };
  const op = G.open; G.open = function (...a) { document.body.classList.remove('sumo'); Sumo.s = null; Sumo.hk = ''; Hosp.s = null; $('#hosp').hidden = true; return op.apply(this, a); };
  Sumo.board0 = bd;
  Extra.board = function () { return Talk.run(() => UI.ask(null, '森のけいじばんだ。', ['けすじ相撲をとる', '福笑い・かくれんぼ・大会・おしらせ', 'やめる'])).then(i => i === 0 ? Talk.run(() => Sumo.menu()) : i === 1 ? bd.call(this) : 0); };
}
GOALS.push(['sumo', 'はっけよい', 'けすじ相撲で、1回優勝する', s => s.st.sumo >= 1, 1000], ['sumo5', '森の横綱', '5人の力士を、全員たおす', s => s.sumo && s.sumo.lv >= 5, 8000]);
