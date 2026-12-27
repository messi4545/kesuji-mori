// けすじーの森：年末年始（大そうじ、年越しラーメン、カウントダウン、季節の会話）
special('r_dust', { n: 'ほこりだま', cat: 'fruit', c: '#8f8a84', p: 5 }); FRUITM.dust = [['i', [.2, 1], '#a39d95', [0, .18, 0]], ['s', [.12, 8], '#8f8a84', [.12, .13, .06]], ['s', [.1, 8], '#b7b1a8', [-.12, .14, .05]], ['s', [.035, 8], '#26262b', [-.06, .22, .18]], ['s', [.035, 8], '#26262b', [.07, .22, .18]]];
special('k_broom', { n: '大そうじの竹ぼうき', cat: 'furn', w: 1, d: 1, p: 900, parts: [['c', [.03, .03, 1.2, 8], '#b98a4a', [0, 1, 0], [.12, 0, 0]], ['o', [.24, .6, 12], '#9a7434', [0, .3, .06], [.12, 0, 0]], ['t', [.09, .02, 14], '#d23b2b', [0, .55, .04], [1.69, 0, 0]], ['b', [.6, .06, .5], '#6b4327', [0, .03, .05]]] });
const YTALK = {
  end: { ichi: ['年末は、走りおさめっす！ で、元日は、走りはじめっす！ ……休みは、ないっす！', '大そうじ、手伝うっす！ ……棚を持ちあげたら、家ごと持ちあがったっす。'], jiro: ['年越しそばは、12月から練習してるんだな。もう、27杯めなんだな。', 'おせちって、段が3つあるんだな。ぼくのは、9つなんだな。'], zabu: ['今年の漢字を発表しよう。……「顔」。6年連続だ。', '大そうじで鏡をみがいたら、いそがしくてね。……見とれるのに。'], yon: ['……今年も、だれも、いなくならなかったな。……なんでもねえ。', 'よう。……寒いから、ちゃんと、あったかくして寝ろ。命令だ。'], rin: ['年末の歌番組、司会も、出演も、審査員も、ケスりんなのっ！', '来年の抱負は……フォロワー7人っ！'], kesmon: ['来年は、レベル100になる！ いまは……えっと、4！', '寒い日は、オレが暖房だ！ ……ちょっと、こげるけど！'] },
  ny: { ichi: ['あけましておめでとうっす！ 初日の出と、にらめっこして、負けたっす！'], jiro: ['あけましておめでとうなんだな。おもちが、ぼくを呼んでるんだな。'], zabu: ['あけまして、おめでとう。……新しい年の光は、ボクに似あうだろう？'], yon: ['……おう。あけたな。……今年も、よろしく。……聞こえなかったなら、いい。'], rin: ['あけおめーっ！ ことしも、ケスりんを推してねっ！'], kesmon: ['あけまして！ おめで！ とう！ ……火、ふいていいか！？'] }
};
const Year = {
  end(d = G.gdate()) { return d.getMonth() === 11 && d.getDate() >= 28; }, eve(d = G.gdate()) { return d.getMonth() === 11 && d.getDate() === 31; }, left: () => World.objs.filter(o => o.t === 'item' && o.id === 'r_dust').length,
  // 大そうじ：一日一回、ほこりだまを10こ
  async clean() {
    if (S.gday.soji === 2) return UI.say(null, 'きょうの大そうじは、もうおわった。森が、ぴかぴかだ。'); if (S.gday.soji === 1) return UI.say(null, `大そうじの、とちゅうだ。ほこりだまは、あと${this.left()}こ。`); const i = await UI.ask(null, '「年末 森の大そうじ」\n広場のまわりに落ちている「ほこりだま」を、ぜんぶ拾おう！ お礼は、2,000スジ。', ['やる！', 'あとで']); if (i !== 0) return; let n = 0; for (let k = 0; k < 10; k++) { const s = World.spot(Math.random, (x, z) => Math.hypot(x - PLAZA.x, z - PLAZA.z) < 15 && z < 14 && z > -20, .8); if (s) { World.add({ t: 'item', x: s[0], z: s[1], id: 'r_dust' }); n++; } } if (!n) return UI.say(null, '……もう、きれいだった。'); S.gday.soji = 1; Snd.play('bell'); await UI.say(null, `ほこりだまが、${n}こ見つかった。……目が、ついている。`);
  },
  pick(p, o) { World.del(o); Snd.play('pick'); Gfx.burst(o.x, .3, o.z, ['#c9c3b8', '#fff'], 8); const n = this.left(); if (n) return UI.toast(`ほこりだまを拾った！（あと${n}こ）`); if (S.gday.soji !== 1) return; S.gday.soji = 2; Talk.run(async () => { S.st.soji = (S.st.soji || 0) + 1; Snd.play('rare'); G.P.forEach(q => q.ch.play('happy', 2)); G.pay(2000); await UI.say(null, '森が、ぴかぴかになった！ お礼に、2,000スジもらった！'); if (!S.gifts.broom) { S.gifts.broom = 1; G.give('k_broom'); await UI.say(null, '「大そうじの竹ぼうき」をもらった！', 'k_broom'); } }); },
  // 年越しラーメン
  async soba(n) { S.gifts['soba' + G.gdate().getFullYear()] = 1; const k = S.who === 'messi' ? 'kesuji' : 'messi', two = S.two; n.ch.play('talk', 0); await Talk.lines(n, two ? ['お、大みそかですね。……お二人に、これ。店のおごりです。', '二人ぶん、ならべておきますね。……となりどうしで。'] : k === 'kesuji' ? ['いらっしゃい、{P}。大みそかだから、もう、つくっておいたよ。', '年越しけすじー中華そば。スープは、今年いちばんの温度。……ふたりぶん、あるんだ。'] : ['おう、{P}。大みそかだろ。……つくっといたぞ。', '年越しラーメン。俺のぶんも、ある。……のれん、もう下ろしたから。']); n.ch.mode = ''; const L = [...G.P.map(p => p.ch), ...(two ? [] : [n.ch])]; L.forEach(c => c.play('eat', 2.8)); for (let q = 0; q < 7; q++) { G.P.forEach(p => Gfx.puff(p.x, 1.1, p.z - .5, { up: .8, k: .45, a: .5 })); Snd.noise(.16, 900, { to: 2600, v: .12 }); await wait(380); } S.st.ramen++; G.boost = Math.max(G.boost, 300); G.luck = Math.max(G.luck, 300); await UI.say(null, two ? '二人で、ずるずると、すすった。……今年も、いっしょだった。' : '二人で、カウンターにならんで、ずるずると、すすった。'); await UI.say(n, two ? '来年も、ごひいきに。……伸びるのは、麺だけにしましょう。' : k === 'kesuji' ? '麺は伸びるけど、友情は……うん、友情も、ちょっと伸びたね。いい意味で。' : '……来年も、よろしくな。替え玉、いるか？'); },
  // 0時のカウントダウン
  count() {
    const d = G.now(); if (d.getMonth() === 11 && d.getDate() === 31 && d.getHours() === 23 && d.getMinutes() === 59) { const s = 60 - d.getSeconds(); if (s <= 10 && this.cs !== s) { this.cs = s; UI.place(String(s)); Snd.play(s <= 3 ? 'bite' : 'move'); } if (s === 30 && this.cs !== 30) { this.cs = 30; UI.toast('もうすぐ、新しい年！'); } }
    if (d.getMonth() === 0 && d.getDate() === 1 && d.getHours() === 0 && d.getMinutes() < 10 && !UI.playing) { const y = d.getFullYear(), id = 'cd' + y; if (S.gifts[id]) return; S.gifts[id] = 1; UI.place('あけまして おめでとう！！'); Snd.play('rare'); G.fw = Math.max(G.fw, 180); G.pay(y); UI.toast(`${y}スジの、お年玉が降ってきた！`); [...G.P, ...G.N, ...Rooms.npc].forEach(q => { if (q.ch && !q.ch.mode && !q.asleep) q.ch.play('happy', 4); }); for (let i = 0; i < 6; i++) G.P.forEach(p => Gfx.burst(p.x, 1.6, p.z, [RED, YL, TQ, PK, '#fff'], 12)); G.save(); }
  }
};
{
  const pk = G.pick, ch = Talk.chat, bd = Extra.board, sp = G.step, rm = Talk.ramen, sh = Extra.shrine, nd = G.nextDay; G.pick = function (p, o) { return o.id === 'r_dust' ? Year.pick(p, o) : pk.call(this, p, o); };
  Talk.chat = async function (n, r) { const t = Year.end() ? 'end' : Fest.ny() ? 'ny' : 0, l = t && YTALK[t][n.k]; if (l && (r.chat || 0) < 3 && r.yt !== S.day) { r.yt = S.day; r.chat = (r.chat || 0) + 1; return UI.say(n, l[S.day % l.length]); } return ch.call(this, n, r); };
  Extra.board = function () { return !Year.end() ? bd.call(this) : Talk.run(() => UI.ask(null, '森のけいじばんだ。\n「年末 森の大そうじ」の紙が、はってある。', ['大そうじ', 'ほかの遊び・おしらせ', 'やめる'])).then(i => i === 0 ? Talk.run(() => Year.clean()) : i === 1 ? bd.call(this) : 0); };
  Talk.ramen = function (n) { return Year.eve() && !S.gifts['soba' + G.gdate().getFullYear()] ? this.run(() => Year.soba(n)) : rm.call(this, n); };
  Extra.shrine = function () { const y = G.gdate().getFullYear(); if (Year.eve() && S.bellY !== y) { S.bellY = y; if (S.gifts.bell) { S.bell = 0; delete S.gifts.bell; } } return sh.call(this); };
  G.nextDay = function () { World.objs.filter(o => o.t === 'item' && o.id === 'r_dust').forEach(o => World.del(o)); return nd.call(this); };
  G.step = function (dt, i) { sp.call(this, dt, i); if (this.mode !== 'play' || this.demo || (this.cdT = (this.cdT || 0) - dt) > 0) return; this.cdT = .2; Year.count(); };
}
GOALS.push(['soji', '大そうじ', '年末の大そうじを、やりとげる', s => s.st.soji >= 1, 2000]);
