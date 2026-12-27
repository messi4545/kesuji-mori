// けすじーの森：けすガチャ（住民のミニフィギュアを集める。ゲーセンの左の壁ぎわ）
const GACHA = { // 名前, ポーズ（TPOSEの番号）, 出やすさ, ひとこと
  messi: ['めっし', 5, 6, '走っている。たぶん、けすじーを追いかけている。'], kesuji: ['けすじー', 8, 6, '「めっし」と言いながら、来る。'], ichi: ['ケスイチ', 2, 9, '全力の「押忍！」。台座が、すこし、ひび割れている。'], jiro: ['ケスジロ', 4, 9, 'すわっている。おなかが、すいている。'], zabu: ['ケスザブ', 6, 9, '自分で考えた、いちばん美しい角度。'], yon: ['ケスヨン', 0, 9, '「……撮んな」と言いながら、動かなかった。'],
  rin: ['ケスりん', 1, 9, 'リボンの、うしろの結び目まで再現。……だれも、見ないのに。'], momo: ['×口の桃', 2, 9, '×。'], kesmon: ['ケスモン', 3, 9, 'ほのおタイプ。フィギュアなので、燃えない。'], keke: ['けすケケ', 6, 7, '「けとすじ すじけとーす」の、2番のふりつけ。'], hebi: ['蛇けすじー館長', 0, 7, 'ほんとうは、もっと長い。箱に入らなかった。'], kentai: ['検体K', 8, 7, '店番の本人が、いちばんほしがっている。'],
  gold: ['金のけすじー', 2, 2, 'シークレット。重い。まぶしい。顔は、そのまま。'], glas: ['ガラスのめっし', 7, 2, 'シークレット。心まで、すきとおっている。']
};
for (const k in GACHA) special('k_f_' + k, { n: `フィギュア「${GACHA[k][0]}」`, cat: 'furn', w: 1, d: 1, p: k === 'gold' || k === 'glas' ? 3000 : 120, parts: 'fig' });
special('k_gacha', { n: 'けすガチャの機械', cat: 'furn', w: 1, d: 1, p: 5000, parts: 'fig' });
{
  const fm = furnModel; furnModel = function (k, ...a) {
    if (k === 'gacha') {
      const g = new T.Group(); g.add(mesh(model('gacham', [['b', [.86, .72, .7], '#d23b2b', [0, .36, 0]], ['b', [.78, .12, .62], '#8f2b22', [0, .06, 0]], ['b', [.62, .5, .04], '#fff6e3', [0, .4, .35]], ['c', [.13, .13, .06, 18], '#d9d9de', [-.12, .48, .38], [1.57, 0, 0]], ['b', [.2, .05, .05], '#8b8b94', [-.12, .48, .42]], ['b', [.24, .2, .06], '#2b2340', [.15, .27, .36]], ['b', [.9, .1, .74], '#f7c843', [0, .77, 0]], ['b', [.9, .1, .74], '#f7c843', [0, 1.5, 0]], ...[...Array(17)].map((_, i) => ['s', [.105, 12], ['#ff8a7a', '#7fd0ff', '#ffe14a', '#8fdc8a', '#ff9fd0'][i % 5], [-.26 + i % 4 * .175, .92 + (i / 8 | 0) * .17, -.17 + (i % 8 / 4 | 0) * .3]])]), VC));
      g.add(mesh(new T.BoxGeometry(.8, .66, .62), new T.MeshStandardMaterial({ color: '#dff3ff', transparent: true, opacity: .22, roughness: .1, depthWrite: false }), 0, 1.14, 0, false)); const t = Icon.of('gachas', () => ctex(256, 96, c => { c.fillStyle = '#1f3470'; c.fillRect(0, 0, 256, 96); face(c, 44, 48, 82); c.fillStyle = '#ffe14a'; c.font = `34px ${FONT}`; c.textAlign = 'center'; c.fillText('けすガチャ', 164, 60); })); g.add(mesh(new T.PlaneGeometry(.92, .34), new T.MeshStandardMaterial({ map: t, roughness: .7 }), 0, 1.72, .1, false), mesh(model('gachap', [['b', [.96, .38, .06], '#f7c843', [0, 1.72, .06]]]), VC)); return g;
    }
    if (!k.startsWith('f_')) return fm(k, ...a); const id = k.slice(2), g = new T.Group(), P = TPOSE[GACHA[id][1]], sp = id === 'gold' || id === 'glas', h = id === 'gold' ? 'kesuji' : id === 'glas' ? 'messi' : id, c = new Chara(h === 'messi' || h === 'kesuji' ? { head: h, shirt: h === 'messi' ? 'white' : 'suji', pants: '#2f4a78', shoe: h === 'messi' ? '#7a4a2a' : '#f4f4f4' } : { ...NPC[h], scale: 1 });
    c.t = 0; c.tick(0, 0); [c.arm[0], c.arm[1], c.leg[0], c.leg[1]].forEach((q, i) => q.rotation.set(P[1 + i][0], 0, P[1 + i][1])); c.body.rotation.x = P[6] || 0; c.g.rotation.y = Math.abs(P[5]) > 1 ? .5 : P[5]; c.g.children.filter(q => q.geometry && q.geometry.type === 'CircleGeometry').forEach(q => { q.visible = false; });
    if (sp) { const m = new T.MeshStandardMaterial(id === 'gold' ? { color: lin('#f2b82a'), roughness: .3, metalness: .45, emissive: lin('#6b4300'), emissiveIntensity: .5 } : { color: lin('#bfeaff'), roughness: .08, metalness: .1, transparent: true, opacity: .62, emissive: lin('#2a7fae'), emissiveIntensity: .35 }), m2 = m.clone(); c.g.traverse(o => { if (o.isMesh && o.visible && o.geometry.type !== 'CircleGeometry') { if (o.material.map && c.head.getObjectById(o.id)) { const q = o.material.clone(); q.color = m2.color.clone().multiplyScalar(id === 'gold' ? 1.5 : 1); q.roughness = m.roughness; q.metalness = m.metalness; q.transparent = m.transparent; q.opacity = id === 'gold' ? 1 : .8; o.material = q; } else o.material = m; } }); }
    c.g.scale.setScalar(.62); c.g.position.y = id === 'jiro' ? .12 : .1; g.add(c.g, mesh(model('figb' + (sp ? 1 : 0), [['c', [.34, .38, .1, 28], sp ? '#2b2340' : '#fff6e3', [0, .05, 0]], ['t', [.35, .018, 28], sp ? '#f7c843' : '#d23b2b', [0, .09, 0], [1.5708, 0, 0]]]), VC)); return g;
  };
}
const Gacha = {
  rec: () => S.gacha || (S.gacha = { h: {}, d: 0, n: 0 }), P: 300,
  async menu() {
    for (;;) {
      const r = this.rec(), K = Object.keys(GACHA), n = K.filter(k => r.h[k]).length; const v = await UI.win('けすガチャ', (b, close, o) => {
        b.append(el('p', 'note', '一回300スジ。住民のミニフィギュアが、ひとつ出る。おなじものは「だぶり券」に。5枚で、まだないものと交換できる。'), el('h3', 'bsec', `森のなかまコレクション　${n} / ${K.length}`)); const g = el('div', 'gabk'); K.forEach(k => { const h = r.h[k], e = el('div', h ? '' : 'no'); if (h) { const i = new Image(); i.alt = ''; i.src = iconCanvas('k_f_' + k).toDataURL(); e.append(i); } else e.append(el('span', 'q', '？')); e.append(el('b', '', h ? esc(GACHA[k][0]) : k === 'gold' || k === 'glas' ? 'シークレット' : '？？？')); g.append(e); }); b.append(g);
        const f = el('footer'), ex = el('button', '', `だぶり券 ${r.d}枚`), a = el('button', 'main', '300スジで回す'); ex.disabled = r.d < 5 || n >= K.length; if (!ex.disabled) ex.textContent = 'だぶり券で交換'; ex.onclick = () => { Snd.play('ok'); close('ex'); }; a.onclick = () => { if (S.money < this.P) { Snd.play('no'); UI.toast('スジが、足りない……'); return; } Snd.play('ok'); close('go'); }; f.append(ex, a); o.el.append(f); }, 'small');
      if (v === 'go') { S.money -= this.P; await this.pull(this.draw()); } else if (v === 'ex') { r.d -= 5; const L = K.filter(k => !r.h[k]); await this.pull(rnd(L.filter(k => k !== 'gold' && k !== 'glas')) || rnd(L)); } else return;
    }
  },
  draw() { const K = Object.keys(GACHA), t = K.reduce((a, k) => a + GACHA[k][2], 0); let r = Math.random() * t; for (const k of K) if ((r -= GACHA[k][2]) <= 0) return k; return K[0]; },
  // 先に結果をしまってから、演出を見せる（とちゅうで閉じても、なくならない）
  async pull(k) {
    const r = this.rec(), nw = !r.h[k], sp = k === 'gold' || k === 'glas', all = Object.keys(GACHA).length; r.h[k] = (r.h[k] || 0) + 1; r.n++; S.st.gacha = r.n; if (nw) G.give('k_f_' + k); else r.d++; const full = Object.keys(r.h).length >= all && !S.gifts.gacha; if (full) { S.gifts.gacha = 1; G.give('k_gacha'); } G.save();
    await UI.win('ガチャ……', (b, close, o) => {
      const c = sp ? '#f7c843' : ['#ff8a7a', '#7fd0ff', '#8fdc8a', '#ff9fd0'][r.n % 4], d = el('div', 'gaop' + (sp ? ' sp' : ''), `<div class="cap"><i style="background:${c}"></i><i></i></div>`), i = new Image(); i.alt = GACHA[k][0]; const fg = furnModel('f_' + k); i.src = Icon.shoot(fg, .25, .1).toDataURL(); Free.group(fg); d.prepend(i); const t = el('p', 'olw', '　'), m = el('p', 'note', '　'), f = el('footer'), a = el('button', 'main', 'やった！'); a.disabled = true; a.onclick = () => close(1); f.append(a); b.append(d, t, m); o.el.append(f);
      const at = (ms, fn) => setTimeout(() => { if (b.isConnected) fn(); }, ms); Snd.play('coin'); [250, 420, 590].forEach(q => at(q, () => Snd.play('wood'))); at(900, () => { Snd.play('put'); d.classList.add('dr'); }); at(1700, () => { Snd.play(sp ? 'rare' : nw ? 'catch' : 'pop'); d.classList.add('go'); o.head.querySelector('h2').textContent = sp ? 'シークレット！！' : nw ? 'あたらしい！' : 'だぶり……'; t.textContent = GACHA[k][0]; m.innerHTML = esc(GACHA[k][3]) + (nw ? '' : `<br>だぶり券を、1枚もらった（いま${r.d}枚）`) + (full ? '<br>コンプリート！ お礼に「けすガチャの機械」をもらった！' : ''); a.textContent = nw ? 'やった！' : 'つぎこそ！'; a.disabled = false; a.focus(); if (sp) UI.toast('まわりの空気が、かがやいている'); });
    }, 'small nodw');
  }
};
{
  const ar = Rooms.r_arcade; Rooms.r_arcade = function (...a) { const r = ar.apply(this, a); this.prop('gacha', -7.05, -1.1, 1); this.spot(-6, -1.1, .95, 'けすガチャを回す', () => Talk.run(() => Gacha.menu()), 2.1); return r; };
}
GOALS.push(['gacha', 'コンプ勢', 'けすガチャのフィギュアを、14種類ぜんぶ集める', s => s.gacha && Object.keys(s.gacha.h).length >= 14, 5000]);
SCOOP.push(['gacha', 1, () => ['けすガチャ、行列', '「同じ顔だから、だぶりに気づかなかった」と、ケスザブさん。フィギュアの顔は、ほぼ全員、同じ。']]);
STEPS.push([s => s.st.gacha > 0, () => 'ゲーセンの左の壁ぎわ。「けすガチャ」で、フィギュアを集めよう']);
