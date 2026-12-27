// 大みそかと、お正月にやること（場所の案内）
Year.TIP = {
  ysoba: '東のラーメン屋に入って、店主に話しかけよう。年越しラーメンを、ごちそうしてくれる。',
  ybell: '森のいちばん北の「けすじ神社」へ行こう。除夜の鐘を、みんなで108回つく。',
  ycount: '夜の11時59分30秒ごろから、森にいよう。0時に、花火があがって、お年玉が降ってくる。',
  yhino: '1月1日の、朝6時から8時のあいだに、外にいよう。初日の出が、見られる。',
  ybag: '「けすきち商店」の店長に話しかけよう。福袋は、一日三つまで。',
  yoto: '森の住民に、話しかけよう。1月3日まで、ひとりずつ、お年玉をくれる。'
};
Year.rows = function () {
  const d = G.gdate(), y = d.getFullYear(), g = S.gifts, r = [];
  if (this.eve(d)) r.push(['ysoba', '年越しラーメン', 'ラーメン屋で、一年のしめくくり', g['soba' + y] ? '食べた！' : 'きょうだけ'], ['ybell', '除夜の鐘', 'けすじ神社で、みんなで108回', S.bellY === y && g.bell ? 'つきおわった' : S.bellY === y ? `いま${S.bell || 0}回` : 'きょうだけ'], ['ycount', '年越しカウントダウン', '0時ちょうどに、森で新年をむかえる', g['cd' + (y + 1)] ? 'おめでとう！' : '夜0時']);
  const ny = d.getMonth() === 0 && d.getDate() === 1; if (this.eve(d) || ny && !g['hino' + y] && G.h < 8) r.push(['yhino', '初日の出', '元日の朝、外で日の出を見る', '朝6時']);
  if (Fest.ny(d)) { const L = Object.keys(OTOSHI), n = L.filter(k => g[`oto${y}${k}`]).length; r.push(['ybag', '福袋の初売り', 'けすきち商店の、新春名物', `あと${Math.max(0, 3 - (S.gday.bag || 0))}つ`], ['yoto', 'お年玉めぐり', '住民に話しかけて、お年玉をもらう', `${n} / ${L.length}人`]); }
  return r;
};
// けすじーの森：けいじばん（森の遊びを、一枚にまとめる）
Extra.board = function () {
  return Talk.run(async () => {
    const T3 = k => S.tools.includes(k), day = k => S.gday[k], n = Year.end(), f = Matsuri.find(), L = [
      f && f.k !== 'setsu' && ['fes', f.n, f.s, S.gday.mt === 1 ? 'きょうは済' : '開催中！'],
      ...Year.rows(),
      n && ['soji', '年末 森の大そうじ', 'ほこりだまを、ぜんぶ拾う', S.gday.soji === 2 ? 'きれい！' : S.gday.soji === 1 ? 'とちゅう' : '2,000スジ'],
      ['oly', 'けすじリンピック', '二人の対戦を、つづけて戦う大会。種目は、くじ引き', S.two ? '賞金あり' : 'ふたり専用'],
      ['kart', 'けすじグランプリ', S.two ? 'カートレース。二人いっしょに、走れる' : 'カートレース。4台で、3周勝負', 'すぐ遊べる'],
      ['sumo', 'けすじ相撲', S.two ? `${G.me} 対 ${G.mate}。2本先取` : `住民と対戦。いまの番付 ${Math.min(5, (S.sumo ? S.sumo.lv : 0) + 1)} / 5`, 'すぐ遊べる'],
      ['snow', Snow.ttl, S.two ? '3対3。味方でも、敵でも' : '3対3。かべに、かくれて投げる', 'すぐ遊べる'],
      ['taiko', '太鼓のけすじー', S.two ? 'リズムゲーム。ふたりで、ならんで叩く' : 'リズムゲーム。二人の電波ソングほか、3曲', 'すぐ遊べる'],
      ['haori', '二人羽織の早食い', S.two ? 'ひとりが箸、ひとりが口。とちゅうで交代' : '箸の係と、顔の係。相棒といっしょに', 'すぐ遊べる'],
      ['nushi', '海のヌシ釣り', S.two ? 'ふたりで息をあわせて、大けすゴイを釣る' : '相棒といっしょに、大けすゴイを釣る', day('nushi') ? 'すぐ遊べる' : '賞金あり'],
      ['kohaku', 'けすじー紅白歌合戦', S.two ? '紅組と白組に分かれて、ペンライトで応援対決' : '歌に合わせて、ペンライトをふって応援', Kohaku.live() ? '年末年始は3倍' : 'すぐ遊べる'],
      ['dive', '素もぐり', S.two ? '画面をわけて、同時にもぐる。高いものをとったほうの勝ち' : '相棒ともぐって、おかしな海の生きものをとる', day('dive') ? 'すぐ遊べる' : '高く売れる'],
      ['demae', 'ラーメンの出前', '頭にのせて、スープをこぼさず届けるバイト', day('demae') ? 'すぐ遊べる' : 'バイト代あり'],
      ['memo', '二人のポスト', 'あとで森に来る相手に、手紙とおくりものを残す', (n => n ? `未開封 ${n}通` : '書く')(Memo.unread().length)],
      ['sugo', 'けすじーの森すごろく', S.two ? 'ふたりと、住民2人で、先にゴールした人の勝ち' : '相棒と、住民2人と、4人で勝負', day('sugo') ? 'すぐ遊べる' : '賞金あり'],
      ['tower', 'けすじータワーバトル', S.two ? 'みんなの体を、順番に積む。落としたら負け' : 'みんなの体を、積みあげる。相棒との対戦も', 'すぐ遊べる'],
      ['kbat', 'ケスモンバトル', S.two ? '同時に、こっそり技をえらぶ。読みあい対決' : '技をえらんで戦う、読みあい', 'すぐ遊べる'],
      ['ishin', '以心伝心テスト', 'こっそり選んで、二人の答えは、そろう？', S.ishin && S.ishin.n ? `最高${S.ishin.b}%` : 'すぐ遊べる'],
      ['kaji', '家事決定戦', '皿洗いは、どっち？ 負けたほうが、ほんとうにやる', '二人で'],
      ['oni', f && f.k === 'setsu' ? '節分の鬼たいじ' : '鬼たいじ', '豆を投げて、鬼けすじーを追いはらう', day('oni') ? '賞金ずみ' : '賞金あり'],
      ['hide', 'かくれんぼ', '3分で、4人の住民をさがす', day('hide') ? '賞金ずみ' : '賞金あり'],
      ['fish', '釣り大会', '3分で、大きい魚をたくさん釣る', !T3('rod') ? 'つりざおがいる' : day('cupfish') ? '賞金ずみ' : '賞金あり'],
      ['bug', '虫とり大会', '3分で、めずらしい虫をとる', !T3('net') ? 'あみがいる' : day('cupbug') ? '賞金ずみ' : '賞金あり'],
      ['fuku', Fest.season() ? 'お正月の福笑い' : '福笑い', '目かくしで、顔をつくる', day('fuku') ? '賞金ずみ' : '賞金あり'],
      ['trip', '行事タイムマシン', 'お花見、七夕、ハロウィン……。季節をとびこえる', S.tmb !== undefined && Math.abs(S.off - S.tmb) > 6e4 ? '旅のとちゅう' : '9つの行事'],
      ['mel', '森のメロディ', '16の音で、森の曲を作る。毎時0分に流れる', S.mel ? '作りなおす' : 'まだない'],
      ['rate', '森の評判', '森づくりの点数。★5つをめざそう', (n => '★'.repeat(n) + '☆'.repeat(5 - n))(Rate.star()[1])],
      ['news', 'おしらせ', '森のようすと、ネギの値段', '読む']
    ].filter(Boolean);
    const k = await UI.win('森のけいじばん', (b, close) => { b.append(el('p', 'note', `森ぐらし${S.day}日め。きょうは、なにをして遊ぶ？`)); const R = {}, ob = el('button', 'omk', 'まよったら、おまかせルーレット'); let sp = 0; ob.onclick = async () => { if (sp) return; sp = 1; ob.disabled = true; const c = [...SEC[1][1], ...SEC[2][1]].filter(i => R[i] && !(i === 'oly' && !S.two) && !(i === 'fish' && !T3('rod')) && !(i === 'bug' && !T3('net'))); let p = null, n = 14 + (Math.random() * c.length | 0); const s0 = Math.random() * c.length | 0; for (let j = 0; j <= n; j++) { if (!b.isConnected) return; if (p) p.classList.remove('rl'); p = R[c[(s0 + j) % c.length]]; p.classList.add('rl'); p.scrollIntoView({ block: 'center' }); Snd.play('move'); await wait(j > n - 5 ? 130 + (5 - n + j) * 70 : 80); } Snd.play('catch'); await wait(900); if (b.isConnected) close(c[(s0 + n) % c.length]); }; b.append(ob); const SEC = [['きょうの行事', ['fes', 'ysoba', 'ybell', 'ycount', ...(Kohaku.live() ? ['kohaku'] : []), 'yhino', 'ybag', 'yoto', 'soji']], ['ふたりで勝負・ふたりで協力', ['oly', 'kbat', 'kart', 'sumo', 'snow', 'taiko', 'haori', ...(Kohaku.live() ? [] : ['kohaku']), 'nushi', 'dive', 'tower', 'sugo', 'ishin', 'kaji']], ['森で、あそぶ', ['demae', 'hide', 'oni', 'fish', 'bug', 'fuku']], ['森のくらし', ['memo', 'mel', 'trip', 'rate', 'news']]]; for (const [h, ids] of SEC) { const g = ids.map(i => L.find(q => q[0] === i)).filter(Boolean); if (g.length) b.append(el('h3', 'bsec', h)); for (const [id, t, s, r] of g) { const e = R[id] = el('button', 'row', `<b>${esc(t)}</b><span>${r}</span><small>${esc(s)}</small>`); e.onclick = () => { Snd.play('ok'); close(id); }; b.append(e); } } }, 'small');
    if (Year.TIP[k]) return UI.say(null, Year.TIP[k]);
    if (k === 'rate') return Rate.show(); if (k === 'kaji') return Kaji.menu(); if (k === 'memo') return Memo.menu(); if (k === 'haori') return Haori.menu(); if (k === 'demae') return Demae.start(); if (k === 'nushi') return Nushi.start(); if (k === 'sugo') return Sugo.menu(); if (k === 'tower') return Tower.menu(); if (k === 'oly') return Oly.menu(); if (k === 'dive') return Dive.menu(); if (k === 'kohaku') return Kohaku.menu(); if (k === 'mel') return MEL.edit(); if (k === 'ishin') return Ishin.menu(); if (k === 'kbat') return Kbat.menu(); if (k === 'soji') return Year.clean(); if (k === 'taiko') return Taiko.menu(); if (k === 'kart') return Kart.menu(); if (k === 'sumo') return Sumo.menu(); if (k === 'snow') return Snow.menu(); if (k === 'hide') return Hide.start(); if (k === 'fuku') return Fest.fuku(); if (k === 'fes') return Matsuri.act(); if (k === 'oni') return Oni.start(); if (k === 'trip') { if (G.cup || Hide.s) return UI.say(null, 'いまは、ほかの遊びのまっさいちゅうだ！'); return Matsuri.trip(); } if (k === 'news') return UI.board();
    if (k === 'fish' || k === 'bug') { const t = k === 'fish' ? 'rod' : 'net'; if (G.cup) return UI.say(null, 'いまは、大会のまっさいちゅうだ！'); if (!T3(t)) return UI.say(null, `「${TOOLS[t][0]}」がないと、出られない。けすきち商店で買おう。`); return Extra.contest(k); }
  });
};
