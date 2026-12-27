// けすじーの森：森の評判（森づくりの、★5つ）
special('k_bronz', { n: '二人の銅像', cat: 'furn', w: 2, d: 1, p: 30000, parts: 'diy:bronz' });
{ const fm = furnModel; furnModel = function (k, ...a) { if (k !== 'bronz') return fm(k, ...a); const g = new T.Group(), B = '#9c6428'; g.add(mesh(model('bronzb', [['b', [1.8, .3, .86], '#4a4744', [0, .15, 0]], ['b', [1.64, .16, .7], '#6a6661', [0, .37, 0]], ['b', [.8, .12, .02], '#e6b34a', [0, .17, .44]], ...[-.42, .42].flatMap(x => [['c', [.13, .22, .46, 16], B, [x, .66, 0]], ['c', [.05, .06, .42, 10], B, [x * 1.62, .84, 0], [0, 0, x < 0 ? .75 : -.75]], ['s', [.075, 10], B, [x * 1.98, 1.0, 0]]]), ['c', [.05, .06, .5, 10], B, [0, .72, 0], [0, 0, 1.57]]]), VC)); [['messi', -.42], ['kesuji', .42]].forEach(([n, x]) => { const h = Heads.mesh(n, '#ad7030', { flat: 1 }); h.scale.setScalar(.84); h.position.set(x, .86, 0); g.add(h); }); return g; }; }
const Rate = {
  parts() {
    const O = World.objs, n = t => O.filter(o => o.t === t).length, c = (v, m) => Math.min(1, v / m), fr = VILL.reduce((a, k) => a + Math.min(6, (S.npc[k] || { f: 0 }).f || 0), 0) / VILL.length;
    return [['fr', '住民との仲', c(fr, 6), 30, 'おしゃべりや、おねがいで、住民ともっと仲良くなりましょう。'], ['fl', '花', c(n('flower'), 60), 15, '花が、すこし足りません。種は、うちの店でも……ふふふ。'], ['de', '外のかざり', c(n('deco'), 15), 15, '森に、家具を置いてみましょう。ポケットから「ここにかざる」です。'], ['pa', '道', c(Object.keys(S.path || {}).length, 50), 10, '道があると、歩きやすい。「道ブラシ」、うちで売っています。'], ['tr', '木', c(n('tree'), 90), 10, '木が、すくないようです。苗を植えましょう。'], ['cl', 'きれいさ', clamp((26 - n('weed')) / 20, 0, 1), 10, '草が、のびほうだいです。ぬいて、すっきりさせましょう。'], ['mu', '博物館', c(Object.keys(S.mus || {}).filter(k => S.mus[k]).length, 20), 10, '博物館が、さみしいそうです。魚や虫や化石を、寄贈しましょう。']];
  },
  star(P = this.parts()) { const s = P.reduce((a, p) => a + p[2] * p[3], 0); return [Math.round(s), 1 + [35, 52, 70, 88].filter(v => s >= v).length]; },
  async show() {
    const P = this.parts(), [s, st] = this.star(P), low = P.slice().sort((a, b) => (1 - b[2]) * b[3] - (1 - a[2]) * a[3])[0];
    await UI.win('森の評判', b => { b.append(el('div', 'rstar', `<b aria-label="星${st}つ">${'★'.repeat(st)}<i>${'★'.repeat(5 - st)}</i></b><span>${s}点</span>`)); const l = el('ul', 'rbar'); P.forEach(p => l.append(el('li', '', `<b>${p[1]}</b><i><u style="width:${Math.round(p[2] * 100)}%"></u></i><span>${Math.round(p[2] * p[3])} / ${p[3]}</span>`))); b.append(l, el('p', 'info', s >= 98 ? '文句なし！ 日本一の、けすじーの森です。' : `けすきちのひとこと：${low[4]}`)); }, 'small');
    const o = S.rate || 1; if (st <= o) return; S.rate = st; const K = { ...NPC.kichi, k: 'kichi' };
    if (st === 2) { G.pay(1500); Snd.play('stamp'); await UI.say(K, '評判が、★2つになりました！ 森づくりの助成金、1,500スジです。……わたしの懐からでは、ありません。'); }
    if (o < 3 && st >= 3) await this.gala(K); if (o < 4 && st >= 4) { G.give('k_starl'); G.pay(6000); Snd.play('stamp'); await UI.say(K, '★4つ！ 森の外からも、引っ越しの問い合わせが来ています。……みなさん、同じ顔です。'); await UI.say(null, '6,000スジと、「流れ星のランプ」をもらった！', 'k_starl'); }
    if (st === 5) { G.give('k_bronz'); G.pay(20000); Snd.play('rare'); await UI.say(K, '……★5つ。満点の森です。わたし、商売ぬきで、泣いています。'); await UI.say(K, 'これは、森のみんなで、つくりました。……台座の文字は、「ふたりで、つくった森」です。'); await UI.say(null, '「二人の銅像」と、20,000スジをもらった！', 'k_bronz'); }
  },
  // ★3のお祝い：ケスターの野外ライブ
  async gala(K) {
    await UI.say(K, '★3つ！ 森のうわさを聞いて、あの人が、来てくれるそうです。……今夜は、野外ライブです！'); const k = G.keke, old = [k.on, k.x, k.z, G.fh], hid = Deco.plaza(); Deco.fesOff();
    await UI.fade(() => { hid(false); G.fh = 20; k.on = true; k.go = k.talk = null; k.x = k.tx = PLAZA.x; k.z = k.tz = PLAZA.z + 2.9; k.rot = 0; k.ch.g.visible = true; k.pt = 90; G.N.filter(n => VILL.includes(n.k)).forEach((n, i) => { if (n.seat) Deco.up(n); n.vis = null; n.on = true; n.pt = 90; n.go = null; const a = (i - 3) * .38; n.x = n.tx = PLAZA.x + Math.sin(a) * 3.6; n.z = n.tz = PLAZA.z + 3.4 + Math.cos(a) * 2.6; n.w = 60; n.talk = { x: k.x, z: k.z }; n.ch.g.visible = true; }); G.P.forEach((p, i) => { G.endFish(p); p.goto = null; p.sit = null; p.ch.mode = ''; p.ch.tool(null); p.x = PLAZA.x - .5 * (G.P.length - 1) + i; p.z = PLAZA.z + 7; p.rot = Math.PI; }); }, '夜になった……');
    G.zoom = { x: PLAZA.x, z: PLAZA.z + 4.4, y: .5, far: Gfx.w < Gfx.h ? 15 : 11, p: .42 }; const q = { ...NPC.keke, k: 'keke' }; await UI.say(q, '……や。いい森だね。だれがつくったの。……ああ、きみたちか。'); await UI.say(q, '今夜は、アンコールあり。……曲は、同じだけど。'); G.fw = 16; await Talk.live(k, 15); G.zoom = { x: PLAZA.x, z: PLAZA.z + 4.4, y: .5, far: Gfx.w < Gfx.h ? 15 : 11, p: .42 }; await UI.say(q, 'ありがとう。……森は、つくる人に、にてくるんだ。だから、ここは、けすじーだらけなんだね。'); G.give('k_mirror'); await UI.say(null, '「ミラーボール」をもらった！\n外にかざると、いつでも「野外フェス」がひらける。', 'k_mirror');
    await UI.fade(() => { hid(true); G.fh = old[3]; G.fw = 0; k.on = old[0]; k.x = k.tx = old[1]; k.z = k.tz = old[2]; G.N.forEach(n => { n.talk = null; n.pt = 0; n.w = 1; n.ch.mode = ''; }); G.P.forEach(p => { p.ch.mode = ''; p.ch.tool(S.tool[p.i]); }); G.zoom = null; });
  }
};
GOALS.push(['rate3', 'うわさの森', '森の評判を、★3つにする', s => s.rate >= 3, 3000], ['rate5', '日本一の、けすじーの森', '森の評判を、★5つにする', s => s.rate >= 5, 20000]);
STEPS.push([s => s.rate >= 2, () => 'けいじばんで「森の評判」を見てみよう。★をふやそう']);
