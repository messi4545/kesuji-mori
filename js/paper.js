// けすじーの森：めっし新聞の「きのうの二人」
const SCOOP = [ // [統計, 何以上, 見出し(人, 数)]
  ['oni', 1, () => ['大鬼けすじー、豆に敗れる', `${G.me}さんらの手で、福はうちへ。大鬼は「来年は、甘納豆で」とコメント。`]],
  ['isle', 1, () => ['離島で、同じ顔を見たとの情報', `船長は「どの島にも、いた」と証言。${G.me}さんは無事に帰還した。`]],
  ['snow', 1, () => ['雪とまくら、とびかう', `${G.me}さんのチームが勝利。敗れた側は「顔をねらうと、味方に当たる」と主張。`]],
  ['sumo', 1, () => ['土俵が、ゆれた日', `${G.me}さん、けすじ相撲で白星。行司は「どちらも、けすじーに見えた」と語る。`]],
  ['hide', 1, () => ['かくれんぼ、全員はっけん', '4人とも、顔がはみ出していたという。']],
  ['cup', 1, () => ['大会に、笑顔と、つかれた腕', `${G.me}さん、大会に出場。けすきち氏は、参加賞の請求書を準備中。`]],
  ['guest', 1, () => ['住民、友人宅でくつろぐ', `${G.me}さんの家に、来客。帰りぎわ、くつが片方、見つからず。`]],
  ['fes', 1, () => ['お祭りさわぎ、朝までつづく', '同じ顔が7つならび、「めでたさも7倍」との声。']],
  ['soji', 1, () => ['森、ぴかぴかに', 'ほこりだまが一掃される。ほこりだまの中にも、顔があった模様。']],
  ['ghost', 1, () => ['夜の森に、ひかる検体', `${G.me}さんが、K-07のたましい探しを手つだう。K-07「……めっし」。`]],
  ['muite', 1, () => ['あっちむいて、決着', '首をいためた住民が、1名。氷は、けすきち商店で好評発売中。']],
  ['ramen', 3, n => ['スープを、のみほす', `${G.me}さん、きのうだけで${n}杯。店主は「丼も、かえしてほしい」。`]],
  ['shake', 12, n => ['木々から、苦情', `きのうゆらされた木は、のべ${n}本。「けすの木」は、おびえている。`]],
  ['weed', 8, n => ['ざっそう界に、激震', `${G.me}さんが、${n}本を引っこぬく。草の根の対話が、もとめられる。`]],
  ['live', 1, () => ['ライブ、満員', `けすケケのステージに、${G.me}さんが来場。観客の8割が、身内。`]],
  ['fire', 1, () => ['火のそばで、夜がふける', `${G.me}さん、たき火を囲む。煙のにおいのまま、朝をむかえた。`]], ['deco', 2, n => ['森に、家具', `いすや、テーブルが、野外に${n}こ増える。住民「雨の日は、どうするの」。`]], ['taiko', 1, () => ['広場に、太鼓ひびく', `叩かれた顔の、もとの顔の人「痛くは、ない」。`]], ['kart', 1, () => ['けすじグランプリ、開かれる', `ゴールの写真判定、全員おなじ顔で、もめる。`]],
  ['taiso', 1, () => ['朝の体操に、新顔', `${G.me}さんの、しなやかな動きに、ケスイチ選手が「押忍」。`]], ['ask', 1, n => ['たのまれると、ことわれない', `${G.me}さん、おねがいを${n}つ、かなえる。住民「また、たのむ」。`]],
  ['kuji', 1, () => ['おみくじ、また「すじ吉」か', '神社は「ほかの紙も、入っている」と反論。']], ['photo', 2, n => ['写真、撮りすぎか', `${n}枚を撮影。写っていたのは、ほぼ同じ顔。`]]
];
const Paper = {
  make(d, g) {
    const o = [], w = i => i ? G.mate : G.me; if (g.best && ITEMS[g.best[0]]) { const it = ITEMS[g.best[0]]; if (it.p >= 1500) o.push([`${w(g.best[1])}さん、「${it.n}」をつかまえる！`, `${it.cat === 'fish' ? '釣り場' : '現場'}は騒然。「${rnd(['顔が似ていて、にがそうか迷った', '手がふるえた', 'まぐれではない。まぐれだが', '今夜は、眠れない'])}」と、${w(g.best[1])}さん。`]); }
    if (g.sting) o.push([`${w(g.sting - 1)}さん、ハチに負ける`, `顔が${rnd(['1.4倍', 'まるく', 'けすじーふうに'])}はれ、住民が「どちらさまですか」。`]); const sc = SCOOP.filter(([k, n]) => (d[k] || 0) >= n); while (sc.length) { const [k, , f] = sc.splice(Math.random() * sc.length | 0, 1)[0]; o.push(f(d[k])); } if ((d.fish || 0) + (d.bug || 0) >= 15 && o.length < 2) o.push(['とりすぎに、注意', `きのうの収穫は、魚${d.fish || 0}匹、虫${d.bug || 0}匹。ポケットは悲鳴をあげている。`]);
    if (S.two && o.length < 2) o.push(['二人三脚の森ぐらし', `${G.me}さんと${G.mate}さん、きのうも仲よく活動。「どっちが、どっち？」との問いあわせは、0件。`]); return o.slice(0, 2);
  }
};
{
  const dc = G.dayCheck, ct = G.caught, sg = G.sting, np = UI.newspaper;
  G.dayCheck = function (f) { const d0 = S.day, g = S.gday || {}, r = dc.call(this, f); if (!S.st0) S.st0 = { ...S.st }; if (S.day !== d0) { const d = {}; for (const k in S.st) if (typeof S.st[k] === 'number') d[k] = S.st[k] - (S.st0[k] || 0); try { S.yest = Paper.make(d, g); } catch (e) { S.yest = []; } S.st0 = { ...S.st }; } return r; };
  G.caught = function (p, id, gone) { const b = S.gday.best; if (ITEMS[id] && (!b || ITEMS[id].p > ITEMS[b[0]].p)) S.gday.best = [id, p.i]; return ct.call(this, p, id, gone); };
  G.sting = function (p, ...a) { S.gday.sting = p.i + 1; return sg.call(this, p, ...a); };
  UI.newspaper = function () { const r = np.call(this), y = S.yest, t = document.querySelector('#wins .news .cols'); if (t && y && y.length) { const e = el('section', 'yest', '<h3>きのうの二人</h3>' + y.map(([a, b]) => `<div><b>${esc(a)}</b><p>${esc(b)}</p></div>`).join('')); t.before(e); }
    const v = Kaji.total(), m = v.o.messi, k = v.o.kesuji; if (t && m + k > 0 && G.gdate().getDay() === 0) { const top = v.a.filter(q => q[1] !== q[2]).sort((a, b) => Math.abs(b[1] - b[2]) - Math.abs(a[1] - a[2]))[0], hi = m > k ? 'めっし' : 'けすじー'; t.before(el('section', 'yest', `<h3>日曜スポーツ　二人の対決</h3><div><b>${m === k ? `${m}勝${k}勝で、ならぶ` : `${hi}、${Math.abs(m - k)}勝のリード`}</b><p>通算は、めっし${m}勝、けすじー${k}勝。${top ? `${esc(top[0])}では、${top[1] > top[2] ? 'めっし' : 'けすじー'}が、とくに強い。` : ''}${m === k ? '仲がいいのも、ほどほどに。' : `${hi === 'めっし' ? 'けすじー' : 'めっし'}選手「きょうは、寝不足だった」。`}</p></div>`)); } return r; };
}
