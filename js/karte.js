// けすじーの森：院長の日誌（1日1枚、森のどこかに落ちている紙きれ。7枚そろうと……）
const NISSI = [
  ['院長の日誌　1日め', '複製は、成功。水槽は、7つ。顔は、全員おなじ。\n性格は、なぜか、全員ちがう。……予定外だが、かわいい。'],
  ['院長の日誌　12日め', '記憶の移植は、ぜんぶ失敗。名前も、家も、おぼえていない。\nただ、全員が、おなじ言葉をしゃべる。「めっし」と。'],
  ['院長の日誌　20日め', '「めっし」を、調べる。辞書には、ない。ラーメンの具でも、なかった。\nあの子たちは、「めっし」と言ったあと、いつも、となりの席を、ひとつ空ける。'],
  ['院長の日誌　31日め', '停電で、K-07の水槽が、とまった。最後まで、となりの水槽を、心配していた。\n……きょうは、もう、書かない。'],
  ['院長の日誌　40日め', '上から、命令がきた。残りを、「片づけろ」と。\nわたしは、忘れっぽい。今夜は、裏口のカギを、かけ忘れると思う。'],
  ['院長の日誌　41日め', '全員、いない。よかった。\nくもったガラスに、指で書いてあった。「めっし　と　くらす」'],
  ['院長の日誌　最後のページ', '「めっし」が、わかった。人の、名前だった。K-00――本人が、いちばん強く、おぼえていたもの。\n病気でも、呪いでも、なかった。これは、ともだちの、記憶だ。']
];
special('k_shugo', { n: 'みんなの集合写真', cat: 'furn', w: 2, d: 1, p: 12000, parts: 'diy:shugo' });
{ const fm = furnModel; furnModel = function (k, ...a) {
  if (k !== 'shugo') return fm(k, ...a); const g = new T.Group(), tx = Icon.of('shugotx', () => ctex(512, 320, c => {
    const s = c.createLinearGradient(0, 0, 0, 320); s.addColorStop(0, '#ffcf9a'); s.addColorStop(.6, '#ffeccb'); s.addColorStop(.61, '#8cc26a'); s.addColorStop(1, '#6aa84e'); c.fillStyle = s; c.fillRect(0, 0, 512, 320); ell(c, 420, 62, 30, 30, '#fff3c4'); const B = (x, y, w, n, col) => { ell(c, x, y + w * .72, w * .36, w * .42, col); face(c, x, y, w, n); };
    [[70, '#b8292b'], [150, '#f08a1c'], [362, '#2c2c44'], [442, '#4a5a3a']].forEach(([x, col]) => B(x, 118, 82, 'kesuji', col)); B(256, 96, 74, 'kesuji', '#ffc2d8'); B(200, 176, 104, 'messi', '#fff'); B(312, 176, 104, 'kesuji', '#fff'); B(96, 214, 82, 'kesuji', '#d9853a'); ell(c, 424, 216, 40, 38, '#ff9aa8'); c.lineCap = 'round'; c.strokeStyle = '#ffe14a'; c.lineWidth = 8; c.beginPath(); c.moveTo(414, 220); c.lineTo(434, 236); c.moveTo(434, 220); c.lineTo(414, 236); c.stroke(); ell(c, 410, 206, 4, 5, '#2b1c10'); ell(c, 438, 206, 4, 5, '#2b1c10');
    c.fillStyle = 'rgba(43,28,16,.78)'; c.fillRect(0, 284, 512, 36); c.fillStyle = '#fff'; c.font = `22px ${FONT}`; c.textAlign = 'center'; c.fillText('めっし と くらす', 256, 310); }));
  g.add(mesh(model('shugob', [['b', [1.7, 1.12, .07], '#8a5a36', [0, 1.05, 0], [-.12, 0, 0]], ...[-.55, .55].map(x => ['c', [.035, .045, 1.5, 8], '#5b3a22', [x, .72, -.1], [-.14, 0, 0]]), ['c', [.035, .04, 1.3, 8], '#5b3a22', [0, .6, -.36], [.32, 0, 0]], ['b', [1.5, .06, .16], '#5b3a22', [0, .46, .06]]]), VC)); const p = mesh(new T.PlaneGeometry(1.56, .98), new T.MeshStandardMaterial({ map: tx, roughness: .8 }), 0, 1.055, .042, false); p.rotation.x = -.12; g.add(p); return g; }; }
const Karte = {
  n: () => (S.karte || 0), out: () => World.objs.find(o => o.t === 'karte'),
  drop() { if (!S.seen.intro || G.demo || S.day < 2 || this.n() >= 7 || S.gday.kar || this.out()) return; const s = World.spot(Math.random, (x, z) => Math.abs(x) < 25 && z > -20 && z < 14 && Math.hypot(x - PLAZA.x, z - PLAZA.z) > 7); if (s) { S.gday.kar = 1; World.add({ t: 'karte', x: s[0], z: s[1] }); } },
  draw(o) { const g = new T.Group(), m = mesh(model('kartem', [['b', [.42, .015, .54], '#f4ecd6', [0, .03, 0], [0, .5, .05]], ['b', [.4, .015, .5], '#fffaf0', [.04, .05, .02], [0, .8, -.06]], ...[0, 1, 2, 3].map(i => ['b', [.26, .006, .025], i ? '#9a8f80' : '#c33b2e', [.04 + (i - 1.5) * .06, .064, .02 + (i - 1.5) * .06], [0, .8, -.06]])]), VC), s = new T.Sprite(new T.SpriteMaterial({ map: Gfx.soft, color: lin('#fff0b0'), transparent: true, opacity: .5, depthWrite: false })); s.position.y = .25; s.scale.setScalar(1.1); g.add(m, s); m.scale.setScalar(1.25); o.ani = t => { s.material.opacity = .32 + Math.sin(t * 3) * .18; if (Math.random() < .02) Gfx.puff(o.x, .3, o.z, { c: '#fff3a8', up: .7, k: .1, life: 1.2, j: .4 }); }; g.position.set(o.x, Math.max(groundH(o.x, o.z), 0), o.z); o.m = g; World.group.add(g); },
  async take(o) {
    World.del(o); Snd.play('pick'); const i = this.n(); S.karte = i + 1; await UI.say(null, i ? '日誌の、つづきのページを見つけた。' : '……古い日誌の、1ページだ。廃病院の院長が、書いたものらしい。'); await this.read(i); G.save(); if (i === 0) await UI.say(null, 'つづきが、ありそうだ。1日に1枚、風にのって、飛んでくるらしい。\n（手帳の「日誌」で、読みかえせる）'); if (i === 6) await UI.say(null, '……これで、ぜんぶだ。\n「蛇けすじー博物館」の館長に、見せよう。');
  },
  read(i) { return UI.win('古い日誌', b => { const d = el('div', 'karte', `<h3>${NISSI[i][0]}</h3>${NISSI[i][1].split('\n').map(t => `<p>${esc(t)}</p>`).join('')}<small>${i + 1} / 7</small>`); b.append(d); }, 'small'); },
  book(b) { b.append(el('p', 'note', `見つけたページ ${this.n()} / 7${this.n() < 7 ? '　　1日に1枚、森のどこかに落ちている。' : ''}`)); UI.grid(b, NISSI.map((k, i) => i < this.n() ? { i, n: k[0].replace('院長の日誌　', ''), s: '読む', img: this.img(), on: 1 } : { n: '？？？', s: '', i: -1 }), q => { if (q.i >= 0) { Snd.play('pick'); this.read(q.i); } }); if (S.gifts.karte) { const e = el('button', 'row', '<b>めっし と くらす</b><span>もう一度</span><small>あの夕方を、思い出す</small>'); e.onclick = () => { if (G.room || G.cup || G.busy || Hide.s || Oni.s || G.fest) return UI.toast('森で、手があいているときに'); while (UI.stack.length) UI.stack[0].close(); Talk.run(() => this.scene(true)); }; b.append(e); } },
  img: () => Icon.of('karteic', () => canvas(128, 128, g => { g.save(); g.translate(64, 64); g.rotate(-.12); g.fillStyle = '#d9ccb0'; g.fillRect(-36, -46, 76, 98); g.fillStyle = '#fffaf0'; g.fillRect(-40, -50, 76, 98); g.fillStyle = '#c33b2e'; g.fillRect(-30, -38, 40, 7); g.fillStyle = '#9a8f80'; for (let i = 0; i < 6; i++) g.fillRect(-30, -20 + i * 10, i % 3 === 2 ? 34 : 56, 4); g.restore(); }).toDataURL()),
  async museum(n) {
    await UI.say(n, 'シャー……。これは、廃病院の、院長の日誌。……ぜんぶ、読んだのですね。'); await UI.say(n, '……みなさんを、広場に呼びましょう。これは、みなさんのものです。'); await this.scene(false);
  },
  async scene(again) {
    if (G.room) { const lv = Rooms.leave.bind(Rooms); await lv(); } const V = G.N.filter(n => VILL.includes(n.k)), old = G.fh; let q = G.P[1], tmp = null; if (!q) { q = tmp = G.player(1); tmp.ch.tool(null); G.extra = { ch: q.ch }; } const me = S.who === 'messi' ? G.P[0] : q, ke = S.who === 'messi' ? q : G.P[0]; Deco.fesOff();
    const cam = { x: PLAZA.x, z: PLAZA.z + 4.6, y: .5, far: Gfx.w < Gfx.h ? 15.5 : 11.5, p: .42 }, say = async (k, t, m = 'talk') => { const c = k === 'm' ? me : k === 'k' ? ke : V.find(n => n.k === k); if (c) c.ch.play(m, 1.6); await UI.say(k === 'm' ? { n: 'めっし', k: 'mate', head: 'messi' } : k === 'k' ? { n: 'けすじー', k: 'mate', head: 'kesuji' } : { ...NPC[k], k }, t); };
    const turn = a => [me, ke].forEach((p, i) => { p.rot = i ? -a : a; p.ch.g.rotation.y = p.rot; });
    G.P.forEach(p => G.endFish(p)); const hid = Deco.plaza();
    await UI.fade(() => { hid(false); G.fh = 17.2; V.forEach((n, i) => { if (n.seat) Deco.up(n); n.vis = n.go = null; n.on = true; n.pt = 200; n.w = 200; const a = (i - 3) * .42; n.x = n.tx = PLAZA.x + Math.sin(a) * 3.7; n.z = n.tz = PLAZA.z + 7.2 - Math.cos(a) * 3.6; n.ch.mode = ''; n.ch.g.visible = true; n.talk = { x: PLAZA.x, z: PLAZA.z + 7 }; }); [me, ke].forEach((p, i) => { p.x = PLAZA.x - .55 + i * 1.1; p.z = PLAZA.z + 6.6; p.rot = Math.PI; p.sit = p.goto = null; p.ch.mode = ''; p.ch.tool(null); p.ch.g.position.set(p.x, 0, p.z); p.ch.g.rotation.y = p.rot; }); G.zoom = cam; }, 'その日の、夕方');
    try {
      await say('ichi', '自分たち、ずっと、気になってたっす。……「めっし」って、なんなのか。'); await say('zabu', 'ボクらが最初におぼえた、たったひとつの言葉。……人の、名前だったのか。'); await say('jiro', 'となりの席を空けちゃうのも、それなんだな。……おべんとうを、半分残すのも……それは、したことないんだな。'); await say('rin', '「めっし、来るなよ」って歌……。ほんとは、「来て」って歌だったのっ。'); await say('yon', '……けっ。……なんだよ。目に、日誌が入ったじゃねえか。', 'sad');
      turn(.55); G.zoom = { ...cam, z: PLAZA.z + 6.6, far: cam.far - 3 }; await say('k', '……はずかしいな。ぼくの、いちばん奥の記憶が、森じゅうに、ばれてる。'); await say('m', '……顔も、名前も、家も忘れて、なんで、それだけ残すんだよ。'); await say('k', 'さあ。……いちばん、よく使う言葉だったからじゃない？'); await say('m', '……来るなって言われても、来るからな。何回でも。'); turn(Math.PI); G.zoom = cam; await say('momo', '×！（紙に「わたしは　もも　です」と書いて、まざっている）', 'happy'); await say('kesmon', 'せーの、で呼ぼう！ オレたちの、最初のことば！ せーのっ！', 'happy');
      V.forEach(n => n.ch.play('happy', 3)); Snd.play('rare'); UI.place('めっしーーーー！！！'); G.fw = 14; Gfx.burst(PLAZA.x, 2, PLAZA.z + 6, ['#ffd84f', '#ff8fb5', '#8fd0ff'], 26); await wait(3200); await say('m', '……声、でかいな。全員、おなじ声だし。', 'happy'); if (!again) { S.gifts.karte = 1; G.give('k_shugo'); await UI.say(null, 'みんなで、写真をとった。\n「みんなの集合写真」をもらった！', 'k_shugo'); }
      await UI.fade(() => 0, 'そのころ、けすきち商店では'); await UI.say({ ...NPC.kichi, k: 'kichi' }, '……おや。裏口のカギが、開いている。……わたしは、昔から、忘れっぽくて。ふふふ。');
    } finally { await UI.fade(() => { hid(true); G.fh = old; G.fw = 0; G.zoom = null; if (tmp) { Gfx.out.remove(tmp.ch.g); G.extra = null; } V.forEach(n => { n.talk = null; n.pt = 0; n.w = 1; n.ch.mode = ''; }); G.P.forEach(p => { p.ch.mode = ''; p.ch.tool(S.tool[p.i]); }); }); }
  }
};
{
  const dr = World.draw, tg = G.target, st = G.step, hb = Talk.hebi;
  World.draw = function (o) { return o.t === 'karte' ? Karte.draw(o) : dr.call(this, o); };
  G.target = function (p) { const r = tg.call(this, p); if (this.room || p.fish || Oni.s || r && (r.l === 'はなす' || r.l === '立つ')) return r; const [x, z] = this.front(p, .7), o = World.near(x, z, 1.1, q => q.t === 'karte'); return o ? { l: '紙きれを拾う', x: o.x, z: o.z, y: .8, f: () => Talk.run(() => Karte.take(o)) } : r; };
  G.step = function (dt, i) { st.call(this, dt, i); if (this.mode === 'play' && !this.room && (this.krT = (this.krT || 3) - dt) < 0) { this.krT = 5; Karte.drop(); } };
  Talk.hebi = function (n) { return Karte.n() >= 7 && !S.gifts.karte && !Hide.s && !G.cup && !Oni.s && !G.fest ? this.run(() => Karte.museum(n)) : hb.call(this, n); };
}
GOALS.push(['karte', 'めっし と くらす', '院長の日誌を7枚集めて、館長に見せる', s => s.gifts.karte, 8000]);
{
  const way = o => { const x = o.x - PLAZA.x, z = o.z - PLAZA.z, a = Math.round(Math.atan2(x, -z) / (Math.PI / 4)); return '広場の' + ['北', '北東', '東', '南東', '南', '南西', '西', '北西'][(a + 8) % 8]; }, hint = () => `${way(Karte.out())}に、古い紙きれが落ちている`;
  STEPS.unshift([() => !Karte.out() || Karte.n() > 0, hint]); STEPS.push([() => !Karte.out(), hint], [s => Karte.n() < 7 || s.gifts.karte, () => '日誌が、ぜんぶそろった。北の博物館の館長に見せよう']);
}
