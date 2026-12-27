// けすじーの森：会話とイベント
const yen = n => n.toLocaleString() + 'スジ';
const Talk = {
  // 会話のあいだは、ほかの操作を止める
  async run(f) { G.busy++; try { return await f(); } catch (e) { console.error(e); } finally { G.busy = Math.max(0, G.busy - 1); G.zoom = null; G.save(); } },
  lines: async (n, l) => { for (const t of l) await UI.say(n, t); },
  rec: k => S.npc[k] || (S.npc[k] = { f: 0, asked: 0 }),

  start(n, p) {
    return this.run(async () => {
      n.talk = p; G.zoom = G.room ? null : n; if (!n.asleep) n.ch.play('talk', 0); const done = () => { n.talk = null; if (!n.asleep) n.ch.mode = ''; };
      try {
        if (n.k === 'mate') return await this.mate(n); if (n.asleep) { await UI.say(null, rnd([`${n.n}は、ぐっすり眠っている。`, `${n.n}「……めっし……もう、食べられない……」`, `${n.n}の寝顔だ。知っている顔だ。`])); return; } if (n.k === 'keke') return await this.keke(n);
        const first = !S.npc[n.k], r = this.rec(n.k); if (first) { await this.lines(n, NPC[n.k].first); if (Object.keys(S.npc).length === 1) await UI.say(null, '森の住民と知りあいになった！ 毎日話すと、なかよくなれる。'); }
        if (r.day !== S.day) { r.day = S.day; r.f++; r.chat = 0; }
        // 届けもの
        const d = S.deliver; if (d && d.to === n.k) { await UI.say(null, `${NPC[d.from].n}からの包みをわたした。`); await UI.say(n, VO[n.k] ? VO[n.k].del : '×！！（中身は、ひみつらしい）'); d.ok = 1; S.deliver = null; const q = S.npc[d.from]; if (q && q.ask) q.ask.ok = 1; r.f++; }
        if (!first) await UI.say(n, rnd(n.hi)); let loop = 0;
        while (loop++ < 9) {
          const opt = ['おしゃべり'], act = ['chat']; if (r.ask) { if (this.askOk(r.ask)) { opt.unshift(r.ask.id && r.ask.t !== 'game' && r.ask.t !== 'deliver' ? `${ITEMS[r.ask.id].n}をわたす` : 'おねがいの報告をする'); act.unshift('done'); } else { opt.push('おねがいは何だっけ？'); act.push('re'); } } else if (r.asked !== S.day && r.f >= 1) { opt.push('こまっていること、ある？'); act.push('ask'); } if (r.gift !== S.day && S.pocket.length) { opt.push('プレゼントをあげる'); act.push('gift'); } if (n.k === 'ichi' && !G.room) { opt.push('スジ体操をする'); act.push('taiso'); } opt.push('またね'); act.push('bye');
          const i = await UI.ask(n, VO[n.k] ? loop === 1 ? VO[n.k].hi2 : VO[n.k].more : loop === 1 ? '×？' : '×〜？', opt), a = act[i] || 'bye';
          if (a === 'bye') { if (NPC[n.k].mute) await UI.say(n, '×！（手をふっている）'); return; } if (a === 'taiso') { await Extra.taiso(n); return; } if (a === 'chat') { S.st.talk++; await this.chat(n, r); if (r.chat >= 3) return; } if (a === 'ask') await this.newAsk(n, r); if (a === 're') await UI.say(n, r.ask.txt); if (a === 'done') await this.doneAsk(n, r); if (a === 'gift') await this.gift(n, r);
        }
      } finally { done(); }
    });
  },
  async chat(n, r) { r.chat = (r.chat || 0) + 1; const c = G.ctx(); if (r.chat > 3) return UI.say(n, VO[n.k] ? VO[n.k].end : '×……。（ねむそうだ）'); if (EXT[n.k] && Math.random() < .42) { let l = Object.keys(EXT[n.k]).filter(e => WHEN[e](c) && r.ex !== e); const old = r.exs || (r.exs = []), nw = l.filter(e => !old.includes(e)); if (nw.length) l = nw; else r.exs = []; if (l.length) { const e = r.ex = rnd(l); r.exs.push(e); return UI.say(n, EXT[n.k][e].replace('{negi}', c.negi)); } } if (r.f >= 6 && !r.bff) { r.bff = 1; return this.bff(n, r); } r.used = (r.used || []).filter(i => i < n.talk0.length); let l = n.talk0.map((_, i) => i).filter(i => !r.used.includes(i)); if (!l.length) { r.used = []; l = n.talk0.map((_, i) => i); } const i = rnd(l); r.used.push(i); await UI.say(n, n.talk0[i]); },
  async bff(n, r) { const T2 = { ichi: ['{P}さん、いつもありがとうっす。自分、培養槽の中では、話し相手がいなかったっす。', 'これ、受けとってほしいっす。森でいちばん、いい石でつくったっす！'], jiro: ['{P}といると、おなかがすくんだな。……それって、たのしいってことなんだな。', 'これ、ぼくの宝物なんだな。半分こは、できないんだな。だから全部あげるんだな。'], zabu: ['{P}。ボクはね、ひとりのときは、ポーズをとらないんだ。', '……見てくれる友がいるから、ポーズなのさ。これを、キミに。'], yon: ['……おまえが来ねえと、花がうるせえんだよ。', 'ほら、やるよ。……礼は言うな。照れるだろうが。'], rin: ['{P}ちゃん、ファンクラブ会員、7人目になってくれる？', '同じ顔じゃない会員は、はじめてなの！ これ、会員証のかわりっ！'], momo: ['×。（真剣な顔で、こちらを見ている）', '（紙に「ともだち　だと　おもっても　いいですか」と書いてある）'], kesmon: ['{P}！ オレ、レベルが上がった！ 友だちができると、経験値がすごいんだ！', 'これ、進化したオレの未来の姿！ 飾ってくれ！'] }[n.k], id = { ichi: 'k_statk', jiro: 'k_donburi', zabu: 'k_mirror', yon: 'k_haniwa', rin: 'h_ribbon', momo: 'k_peachc', kesmon: 'k_evo2' }[n.k]; await this.lines(n, T2); G.give(id); n.ch.play('happy', 0); Snd.play('rare'); await UI.say(null, `「${ITEMS[id].n}」をもらった！\n${n.n}と、親友になった！`, id); },
  askOk(a) { if (a.t === 'deliver') return a.ok; if (a.t === 'game') return (S.games[a.g] || 0) > a.n; if (a.t === 'flower') return S.pocket.some(i => ITEMS[i].cat === 'flower'); return G.has(a.id); },
  async newAsk(n, r) {
    r.asked = S.day; const k = n.k, ty = rnd([n.like === 'fossil' ? 'game' : n.like, n.like === 'fossil' ? 'fish' : n.like, 'game', S.deliver ? 'fruit' : 'deliver', rnd(['fish', 'bug', 'shell'])]); const a = { t: ty, keep: 1 }, M = ASKV[k] || ASK_MUTE; let nm = '';
    if (ty === 'game') { a.g = rnd(Object.keys(GAMES)); a.n = S.games[a.g] || 0; nm = GAMES[a.g][0]; } else if (ty === 'deliver') { a.to = rnd(VILL.filter(v => v !== k)); S.deliver = { from: k, to: a.to }; } else if (ty !== 'flower') { const l = ty === 'fish' || ty === 'bug' ? G.avail(ty, i => !i.junk && i.rar >= 4 && i.mv !== 'rock' && i.id !== 'b_mino') : ty === 'fruit' ? [ITEMS[S.fruit]] : byCat('shell').filter(i => i.p > 30); if (!l.length) { a.t = 'fruit'; a.id = S.fruit; } else a.id = rnd(l).id; nm = ITEMS[a.id].n; }
    a.txt = M[a.t][0].replace(/\{I\}/g, nm).replace('{N}', a.to ? NPC[a.to].n : ''); a.nm = nm; r.ask = a; await UI.say(n, a.txt); await UI.say(null, a.t === 'deliver' ? `小さな包みをあずかった。${NPC[a.to].n}に話しかけて、わたそう。` : `おねがいを引きうけた！${a.t === 'game' ? 'ゲーセンで遊んでから、報告しよう。' : ''}`);
  },
  async doneAsk(n, r) { const a = r.ask, M = ASKV[n.k] || ASK_MUTE; if (a.t === 'flower') G.take(S.pocket.find(i => ITEMS[i].cat === 'flower')); else if (a.id) G.take(a.id); r.ask = null; r.f += 2; S.st.ask++; n.ch.play('happy', 1.6); Snd.play('stamp'); await UI.say(n, M[a.t][1].replace(/\{I\}/g, a.nm)); if (Math.random() < .5) { const l = [...byCat('furn').filter(f => !f.rare && f.buy < 5000), ...byCat('wear').filter(w => w.buy < 2500), ...byCat('hat').filter(w => w.buy < 2000)], id = rnd(l).id; G.give(id); await UI.say(null, `お礼に「${ITEMS[id].n}」をもらった！`, id); } else { const m = 600 + Math.min(12, r.f) * 100; G.pay(m); await UI.say(null, `お礼に${yen(m)}もらった！`); } },
  async gift(n, r) {
    const id = await UI.pick(`${n.n}に、何をあげる？`, S.pocket.filter(i => i !== 'coin')); if (!id) return; const it = ITEMS[id], like = it.cat === n.like || (n.like === 'flower' && it.cat === 'flower'), bad = ['weed', 'badnegi'].includes(id) || it.junk; G.take(id); r.gift = S.day; r.f += like ? 3 : bad ? 0 : 1; n.ch.play(bad ? 'sad' : 'happy', 1.5); Snd.play(bad ? 'miss' : 'catch');
    await UI.say(n, VO[n.k] ? VO[n.k][bad ? 'bad' : like ? 'like' : 'ok'].replace('{I}', it.n) : bad ? '×……。（しょんぼりしている）' : like ? '×！！！（ぐるぐる回って、よろこんでいる）' : '×！（だいじそうに、しまった）');
    if (!bad && (like || Math.random() < .3)) { const b = rnd([...byCat('furn').filter(f => !f.rare && f.buy < 3500), ...byCat('wear').filter(w => w.buy < 1500)]).id; G.give(b); await UI.say(null, `お返しに「${ITEMS[b].n}」をもらった！`, b); }
  },
  async mate(n) {
    if (S.two) return UI.say(n, 'K-06、ケスロクです。お二人が森にいるあいだ、店番してます。……ゆ、湯気って、こわくないですよね？'); await UI.say(n, rnd(PARTNER[n.k === 'mate' && S.who === 'messi' ? 'kesuji' : 'messi'].home)); const g = G.key(); if (S.gifts['m' + g]) return; S.gifts['m' + g] = 1; if (Math.random() < .5) { G.give('r_mikan'); await UI.say(null, `${G.mate}から、ミカンをもらった！`, 'r_mikan'); }
  },
  async keke(n) {
    const i = await UI.ask(n, rnd(['……や。今夜も、いい顔ぶれだね。ぜんぶ同じ顔だけど。', 'やあ。1曲、いく？ 1曲しか、ないけど。']), ['歌を聴かせて', '曲の意味は？', 'またね']); if (i === 1) { await this.lines(n, ['「けとすじ、すじけとーす」……意味はね、ないよ。', '意味がないのに、忘れられない。そういうものが、いちばん長く残るんだ。']); return; } if (i !== 0) return;
    await UI.say(n, 'じゃ、聴いて。「けとすじ すじけとーす」'); await this.live(n); S.st.live++; if (S.gifts.song !== 1) { S.gifts.song = 1; G.give('k_stereo'); await UI.say(n, 'これ、録音したやつ。部屋で流してよ。家具の曲をかえると、5曲めに入ってる。'); await UI.say(null, '「ステレオ」をもらった！', 'k_stereo'); }
  },
  async live(n, sec = 12) { G.singing = true; G.zoom = n; n.ch.play('sing', 0); G.N.forEach(v => v !== n && v.on && Math.hypot(v.x - n.x, v.z - n.z) < 9 && v.ch.play('dance', sec)); G.P.forEach(p => p.ch.play('dance', sec)); UI.lyric('♪ けとすじ　すじけとーす　すじけとす　けとすじ　すじけとーす ♪'); for (let i = 0; i < sec * 2; i++) { await wait(500); Gfx.puff(n.x, 1.7, n.z, { c: rnd([RED, YL, TQ, PK]), k: .25, up: 1.1, life: 1.2, a: .9 }); } UI.lyric(''); G.singing = false; n.ch.mode = ''; },

  // ---- お店 ----
  kichi(n) {
    return this.run(async () => {
      n.ch.play('talk', 0); try {
        for (let c = 0; c < 20; c++) {
          const debt = S.debt > 0, i = await UI.ask(n, c ? '他にも、ご用はありますか？' : rnd(['いらっしゃいませ、{P}さん。棚の品物も、どうぞ見ていってください。', 'いらっしゃいませ！ 今日も同じ顔でお待ちしていました。', 'おや、{P}さん。……ローンの話ですか？ ちがいますか。そうですか。']), ['道具・なえ・花を買う', '売る', 'ネギ株', debt ? `ローンを返す（のこり${yen(S.debt)}）` : S.lv < 4 ? '家を大きくする' : '家の話', 'おしゃべり', 'またね']);
          if (i === 0) await this.goods(n); else if (i === 1) await this.sell(n); else if (i === 2) await this.negi(n); else if (i === 3) await this.loan(n); else if (i === 4) await UI.say(n, rnd(['わたしは、検体Kとは関係ありません。……顔？ 他人の空似です。', '頭の葉っぱですか？ これは、ローンの葉っぱです。', '商売のこつは、笑顔と、利子です。……あ、うちは無利子です。', 'ご存じですか。ネギは「麺処けすじー」に、そのまま運んでいるんですよ。', '夜中に、棚の像が動くんです。……いえ、わたしでした。', '黄金のけすじー像を買った人は、まだいません。わたしも、買えません。', 'めずらしい虫と魚は、夜に多いですよ。夜ふかしは、高く売れます。'])); else return;
        }
      } finally { n.ch.mode = ''; }
    });
  },
  async goods(n) {
    const R = seeded('fl' + G.key()), fl = [0, 1, 2].map(() => `l_${Object.keys(FLOWER)[R() * 4 | 0]}_${'rwy'[R() * 3 | 0]}`), l = [...TOOL_ORDER.map(t => ({ id: 'T' + t, tool: t, n: TOOLS[t][0], p: TOOLS[t][1], sold: S.tools.includes(t), note: TOOLS[t][2] })), { id: 'seedtree', p: 400 }, ...[...new Set(fl)].map(f => ({ id: f, p: 80 })), ...Farm.seeds()];
    await UI.buy('道具・種・花', l, x => { if (S.money < x.p) { Snd.play('no'); return 'スジが足りません'; } S.money -= x.p; Snd.play('coin'); if (x.tool) { S.tools.push(x.tool); if (!S.tool[0]) G.setTool(G.P[0], x.tool); return `${x.n}を買った！ ${document.body.classList.contains('touch') ? '「もちかえ」' : 'Qキー'}で持ちかえできます`; } G.give(x.id); return `${ITEMS[x.id].n}を買った！`; });
  },
  async sell(n) { if (!S.pocket.some(i => i !== 'coin')) return UI.say(n, 'ポケットが、からっぽですね。魚や虫、貝がら、くだものは、何でも買いとりますよ。'); const r = await UI.sell(); if (!r.length) return; let sum = 0, neg = 0; for (const id of r) { const p = id === 'negi' ? G.negiPrice() * 10 : G.priceSell(id); if (id === 'negi') neg += p - (S.negiCost || 100) * 10; G.take(id); sum += p; } S.st.sold += r.length; if (neg > 0) S.st.negi += neg; G.pay(sum); await UI.say(n, `${r.length}点で、${yen(sum)}です！ ${sum > 9999 ? 'すごい！ ローンも、よろこんでいます！' : 'まいどありがとうございます。'}`); },
  async negi(n) {
    const sun = G.gdate().getDay() === 0, buy = G.negiBuy(), sell = G.negiPrice(); if (!S.seen.negi) { S.seen.negi = 1; await this.lines(n, ['ネギ株は、10本1束で売り買いします。買い値は毎日ほぼ100スジ前後。', '売り値は、午前と午後で変わります。高いときに売れば、もうかります。', 'ただし、7日たつと、くさります。……ネギですから。']); }
    const i = await UI.ask(n, `本日の${G.h >= 12 || G.h < 5 ? '午後' : '午前'}、買いとりは1本${sell}スジ。お売りする値は、1本${buy}スジです。`, [`1束買う（${yen(buy * 10)}）`, `5束買う（${yen(buy * 50)}）`, 'やめておく']); if (i > 1 || i < 0) return; const c = i ? 5 : 1; if (S.money < buy * 10 * c) return UI.say(n, 'スジが足りないようです。ネギは、ツケでは売れません。'); if (20 - S.pocket.length < c) return UI.say(n, 'ポケットに入りきりませんね。'); S.money -= buy * 10 * c; for (let q = 0; q < c; q++) S.pocket.push('negi'); S.negiDay = S.day; S.negiCost = buy; Snd.play('coin'); await UI.say(n, 'おあずかりします。……値動きは、わたしのせいではありませんよ。');
  },
  async loan(n) {
    if (S.debt > 0) {
      const o = [1000, 5000, 20000].filter(v => v < S.debt && v <= S.money).map(v => [yen(v), v]); if (S.money >= S.debt) o.push([`全部返す（${yen(S.debt)}）`, S.debt]); else if (S.money > 0) o.push([`あるだけ返す（${yen(S.money)}）`, S.money]); if (!o.length) return UI.say(n, 'お財布が、からっぽですね……。だいじょうぶ、無利子です。無期限です。無表情です。'); const i = await UI.ask(n, `のこりは、${yen(S.debt)}です。いくら返しますか？`, [...o.map(x => x[0]), 'やめておく']); if (!o[i]) return; S.money -= o[i][1]; S.debt -= o[i][1]; Snd.play('coin'); if (S.debt > 0) return UI.say(n, `たしかに。のこり、${yen(S.debt)}です。`); Snd.play('stamp'); await UI.say(n, 'なんと、完済です！ おめでとうございます！');
      if (!S.paid) { S.paid = 1; } S.lv++; World.homeG(S.lv); S.house.items.forEach(() => 0); await UI.say(n, S.lv === 1 ? 'では、テントを、ちゃんとした家に建てかえておきました。もう、できています。早いでしょう。' : S.lv === 4 ? '家を、いちばん大きく増築しました！ 二階つきです。もう、返すローンはありません。……さみしいです。' : '家を増築しておきました。広くなりましたよ！'); if (S.lv < 4) { S.debt = 0; await UI.say(n, 'もっと広くしたくなったら、いつでも声をかけてください。いい顔で、お待ちしています。'); } else { G.give('k_statm'); G.give('k_statk'); await UI.say(null, '完済のお祝いに、「けすじーのせきぞう」と「めっしのせきぞう」をもらった！', 'k_statk'); } return;
    }
    if (S.lv >= 4) return UI.say(n, '完済された方は、森でもあなただけです。伝説です。……記念に、もう一軒いかがですか？ 冗談です。'); const p = LOANS[S.lv + 1]; const i = await UI.ask(n, `つぎの増築は、${yen(p)}です。工事はすぐ終わらせますが、お支払いはあとからで結構。……いわゆる、ローンです。`, ['おねがいする', '考えておく']); if (i === 0) { S.debt = p; await UI.say(n, 'ありがとうございます！ 返しおわったら、すぐ工事します。そういうローンです。'); }
  },
  buyOne(id, m) { return this.run(async () => { const it = ITEMS[id], n = Rooms.npc[0], own = { wear: S.closet.includes(id), hat: S.hats.includes(it.k), wall: S.walls.includes(it.k), floor: S.floors.includes(it.k) }[it.cat]; if (own) return UI.say(n, NPC[n.k].head === 'spider' ? '（糸で「もう　もってる」と書いた）' : '……それは、もうお持ちですよ。'); const i = await UI.ask(null, `「${it.n}」 ${yen(it.buy)}\n${it.cat === 'furn' && it.use === 'game' ? '家で遊べるゲーム筐体。' : ''}買いますか？`, it.cat === 'wear' || it.cat === 'hat' ? ['買って着る', '買う', 'やめる'] : ['買う', 'やめる'], id); const wearIt = (it.cat === 'wear' || it.cat === 'hat') && i === 0; if (i < 0 || (it.cat === 'wear' || it.cat === 'hat' ? i > 1 : i > 0)) return; if (S.money < it.buy) { Snd.play('no'); return UI.say(null, `スジが足りない……。（あと${yen(it.buy - S.money)}）`); } S.money -= it.buy; Snd.play('coin'); G.give(id); if (it.cat !== 'wear' && it.cat !== 'hat') S.bought.push(id); if (wearIt) this.wear(it); await UI.say(null, `「${it.n}」を買った！${it.cat === 'furn' ? '\n家の押し入れの「もようがえ」で置ける。' : ''}`, id); if (m) { m.visible = false; Rooms.hot = Rooms.hot.filter(h => !h.l.startsWith(it.n)); } }); },
  wear(it) { const c = G.P[0].ch; if (it.cat === 'wear') { S.shirt = it.k; c.setShirt(it.k); } else { S.hat = it.k; c.setHat(it.k); } Snd.play('ok'); Gfx.burst(G.P[0].x, 1, G.P[0].z, ['#fff', YL], 8); },
  tailor(n) { return this.run(async () => { n.ch.play('talk', 0); const i = await UI.ask(n, '（糸で、空中に字を書いている……）\n「いらっしゃい　きがえも　できるよ」', ['着がえる', 'マイデザインを描く', '毛づくろいしてあげる', 'またね']); if (i === 0) await UI.closetWin(); else if (i === 1) await Extra.design(); else if (i === 2) { n.ch.play('happy', 1.6); Snd.play('stamp'); await UI.say(n, S.gday.brush ? '「きょうは　もう　つやつや」' : '（うっとりしている）「きみ　いいひと　これ　おまけ」'); if (!S.gday.brush) { S.gday.brush = 1; G.pay(300); await UI.say(null, '300スジもらった！'); } } n.ch.mode = ''; }); },
  hebi(n) {
    return this.run(async () => {
      n.ch.play('talk', 0); try {
        for (let c = 0; c < 9; c++) {
          const fs = S.pocket.filter(i => i === 'fossil').length, can = [...new Set(S.pocket.filter(i => ['fish', 'bug', 'fossil'].includes(ITEMS[i].cat) && !S.mus[i] && !ITEMS[i].junk))]; const o = [], a = []; if (fs) { o.push(`化石を調べてもらう（${fs}個）`); a.push('f'); } if (can.length) { o.push(`寄贈する（${can.length}種類）`); a.push('d'); } if (S.pocket.some(i => ITEMS[i].art)) { o.push('絵画を見てもらう'); a.push('a'); } o.push('おしゃべり', 'またね'); a.push('c', 'b'); const i = await UI.ask(n, c ? 'ほかに、ご用は？' : rnd(['シャー……ようこそ。', 'むにゃ……はっ。起きています。館長ですから。', 'お静かに。……わたしが、寝ているので。']), o), k = a[i] || 'b';
          if (k === 'b') return; if (k === 'a') { await More.judge(n); continue; } if (k === 'c') await UI.say(n, rnd(['頭が三つのころは、めがねが三つ要りました。いまは、経済的です。', '虫の展示室には、目をつぶって入ります。だから、よく木にぶつかります。', '「紅蓮の左耳の化石」……光に透かすと、赤く見えるそうです。ロマンですね。', '連結していたころの仲間は、いま、商店と、ラーメン屋の常連です。', 'わたしの下半身？ ……服の中です。お気になさらず。', `いま、寄贈は${Object.keys(S.mus).length}種類。ぜんぶで${byCat('fish').filter(f => !f.junk).length + byCat('bug').length + byCat('fossil').length}種類です。先は、長い。わたしのように。`]));
          if (k === 'f') { const got = []; while (G.take('fossil')) { const l = byCat('fossil'), miss = l.filter(z => !S.mus[z.id] && !S.got[z.id]), z = rnd(miss.length && Math.random() < .75 ? miss : l); S.pocket.push(z.id); S.got[z.id] = (S.got[z.id] || 0) + 1; got.push(z); } Snd.play('stamp'); await UI.say(n, `ふむふむ……。これは「${[...new Set(got.map(z => z.n))].join('」「')}」ですね！`); const nw = got.filter(z => !S.mus[z.id]); if (nw.length) await UI.say(n, 'まだ、館にないものがあります。寄贈していただけると、うれしいのですが……。'); }
          if (k === 'd') { const r = await UI.pickMany('寄贈するものを選ぼう', can); if (!r.length) continue; for (const id of r) { G.take(id); S.mus[id] = S.day; } Snd.play('stamp'); const bugs = r.some(i => ITEMS[i].cat === 'bug'); await UI.say(n, bugs ? 'ひっ……！ む、虫ですね。目をつぶって、いただきます。……ありがとうございます！' : 'すばらしい！ たいせつに展示します。ありがとうございます！'); if (r.length === 1 && ITEMS[r[0]].p > 1000) await UI.say(n, `「${ITEMS[r[0]].n}」……。売れば${yen(ITEMS[r[0]].p)}なのに。あなたは、いい人ですね。`); const p = G.P.map(q => [q.x, q.z]); Rooms.rebuild(); n = Rooms.npc[0]; n.ch.play('talk', 0); }
        }
      } finally { Rooms.npc[0] && (Rooms.npc[0].ch.mode = ''); }
    });
  },
  kentai(n) { return this.run(async () => { const i = await UI.ask(n, 'い、いらっしゃいませ。どうかしましたか？', ['おすすめは？', '景品の話', '廃病院の肝だめし', 'またね']); if (i === 2) return Hosp.intro(n); if (i === 0) { const k = rnd(Object.keys(GAMES)); await UI.say(n, `きょうの気分は……「${GAMES[k][0]}」です。${GAMES[k][2]}。`); } if (i === 1) await UI.say(n, `1分以上遊ぶと、1,000スジです。きょうは、あと${Object.keys(GAMES).filter(k => !S.gday[k]).length}台ぶん、のこっています。筐体は、たまに商店か、風船で手に入ります。`); }); },
  ramen(n) {
    return this.run(async () => {
      const m = !S.two, k = S.who === 'messi' ? 'kesuji' : 'messi'; n.ch.play('talk', 0); try {
        const i = await UI.ask(n, m ? rnd(PARTNER[k].ramen) : 'い、いらっしゃいませ。K-06のケスロクです。お二人が森にいるあいだ、店番してます……。', [...RAMEN.map(r => `${r[1]}（${yen(r[2])}）`), '厨房を手伝う（ゲーム）', 'ラーメンを考案する', ...(S.mr ? [`「${S.mr.n}」を食べる（自分のは無料）`] : []), 'またね']); if (i === 3) { n.ch.mode = ''; return await this.game('ramen'); } if (i === 4) { n.ch.mode = ''; return await Noodle.make(); } const r = i === 5 && S.mr ? ['mr', S.mr.n, 0, S.mr.sc >= 78 ? '足が速くなって、めずらしい生き物も寄ってくる' : '足が速くなる', 40 + S.mr.sc * 2] : RAMEN[i]; if (!r) return; if (S.money < r[2]) return UI.say(n, m && k === 'messi' ? '金ないのかよ。……釣ってこい。待っててやるから。' : 'お代が足りないみたい。……だいじょうぶ、スープは逃げないよ。');
        S.money -= r[2]; Snd.play('coin'); n.ch.mode = ''; G.P.forEach(p => p.ch.play('eat', 2.4)); for (let q = 0; q < 6; q++) { G.P.forEach(p => Gfx.puff(p.x, 1.1, p.z - .5, { up: .8, k: .4, a: .5 })); Snd.noise(.16, 900, { to: 2600, v: .12 }); await wait(380); } S.st.ramen++; G.boost = r[4]; if (i === 2 || i === 5 && S.mr.sc >= 78) G.luck = r[4]; await UI.say(null, `${r[1]}を食べた！ ${r[3]}！`);
      } finally { n.ch.mode = ''; }
    });
  },
  play(k) { return this.run(async () => { const i = await UI.ask(null, `「${GAMES[k][0]}」\n${GAMES[k][2]}。\n操作：${GAMES[k][3]}`, ['遊ぶ', 'やめる']); if (i === 0) await this.game(k); }); },
  async game(k) { G.save(); const t = await UI.game(k); if (t < 3) return; S.games[k] = (S.games[k] || 0) + 1; if (t >= 60 && !S.gday[k]) { S.gday[k] = 1; G.pay(1000); await UI.say(null, `「${GAMES[k][0]}」を遊んだ！ 景品の1,000スジをもらった！`); } else await UI.say(null, S.gday[k] ? 'たのしかった！（この台の景品は、また明日）' : 'たのしかった！（1分遊ぶと、景品がもらえる）'); },

  // ---- ねる ----
  sleep(p) {
    return this.run(async () => {
      const i = await UI.ask(null, 'ベッドだ。どうする？', ['朝まで寝る', '廃病院の夢を見る（ホラーゲーム）', 'まだ起きている']); if (i === 1) { await UI.say(null, '目をとじると、遠くから声がする……「タスケテ……めっし……」'); return this.game('horror'); } if (i !== 0) return; S.st.sleep++; p.ch.play('sleep', 0); Snd.play('grow');
      await UI.fade(async () => { const d = G.now(), n = new Date(d); n.setHours(6, 0, 0, 0); if (n <= d) n.setDate(n.getDate() + 1); S.off += n - d; G.dayCheck(); G.weather(); World.objs.forEach(() => 0); p.ch.mode = ''; Rooms.rebuild(); G.N.forEach(q => G.place(q, true)); await wait(700); }, `${S.day + 1}日め`); if (World.season !== G.season) { await UI.say(null, '季節が変わったようだ……。'); G.reopen = 1; }
      await UI.say(null, rnd(['ふわぁ……。朝だ！ 外に、めっし新聞が届いている。', 'よく寝た！ 夢に、同じ顔が6人出てきた気がする。', 'おはよう！ 窓の外で、だれかが「押忍！」と言っている。', '朝だ！ 枕もとに、だれかのヒゲが落ちている。']));
    });
  },
  cook() { return this.run(async () => { const fish = S.pocket.filter(i => ITEMS[i].cat === 'fish' && !ITEMS[i].junk), id = await UI.pick('何を料理する？（食べると足が速くなる）', [...fish, ...S.pocket.filter(i => ITEMS[i].cat === 'fruit' || i === 'negi' || i === 'weed')]); if (!id) return; G.take(id); const it = ITEMS[id]; Snd.noise(.8, 3000, { v: .1 }); G.P[0].ch.play('eat', 1.5); await wait(900); G.boost = Math.max(G.boost, id === 'weed' ? 10 : 60 + Math.min(180, it.p / 20)); if (it.p >= 2000) G.luck = 180; await UI.say(null, id === 'weed' ? 'ざっそう炒めができた。……草だ。' : id === 'negi' ? 'ネギラーメンができた！ 株が、おいしい。' : it.cat === 'fish' ? `「${it.n}ラーメン」ができた！ スープの温度は、ばっちりだ！` : it.veg ? `「${it.n}の、ごちそう煮」ができた！ 畑の味がする！` : `「${it.n}のシャーベット」ができた！ つめたくて、あまい！`); }); },

  // ---- 外のもの ----
  tree() { return this.run(async () => { const n = Object.keys(S.done).length, need = [4, 9, 14, 19, 24][S.stage]; const i = await UI.ask(null, `広場の「けすの木」。${['まだ、小さな苗だ。', 'すこし、のびてきた。', '木らしくなってきた。', 'りっぱな若木だ。', 'もうすぐ、実がなりそうだ。', '顔の実が、たわわに実っている。……みんな、こっちを見ている。'][S.stage]}${need ? `\n手帳のスタンプがあと${need - n}個で、大きくなる。` : ''}`, S.stage >= 5 ? ['ゆらす', '手帳を見る', '思い出を、ふりかえる', 'やめる'] : ['手帳を見る', 'やめる']); if (S.stage >= 5 && i === 2) { await UI.fade(() => { G.fh = 20.5; G.fw = 30; G.zoom = { x: PLAZA.x, z: PLAZA.z + 1, far: 17, y: 2, p: .3 }; }, 'あの夜の、つづき'); G.singing = true; try { await UI.credits(); } finally { G.singing = false; await UI.fade(() => { G.fh = null; G.zoom = null; }); } return; } if (S.stage >= 5 && i === 0) { if (S.gday.kesu) return UI.say(null, '「きょうは、もうやめて〜」と、実が言っている。'); S.gday.kesu = 1; Snd.play('shake'); for (let q = 0; q < 3; q++) G.drop(PLAZA.x + (q - 1) * 1.6, PLAZA.z + 3, 'r_kesu'); await UI.say(null, '「うわっ」「おっと」「めっし〜」……けすの実が、3つ落ちてきた！'); } else if (i === (S.stage >= 5 ? 1 : 0)) await UI.book('goal'); }); },
  news() { return this.run(async () => { if (S.mail.length) { const n = Extra.unread(), i = await UI.ask(null, n ? `ポストに、手紙が${n}通とどいている！` : 'ポストだ。', ['めっし新聞を読む', n ? `手紙を読む（新着${n}通）` : '手紙を読みかえす', 'やめる']); if (i === 1) return Extra.letters(); if (i !== 0) return; } S.read = G.key(); await UI.newspaper(); }); }, board() { return Extra.board(); },
  sman(o) { return this.run(async () => UI.say({ n: 'すじだるま', head: 'kesuji', v: 1.2 }, rnd(o.good ? ['今日も完璧だ。……右から見てもいいよ。', '春が来たら、僕は川になる。そしたら、釣りにおいで。', 'バランス。それが、すべてだ。'] : ['ちょっと、かたむいてない？ ……気のせい？ そう。', 'となりに、もう一人つくってくれない？ さみしいから。']))); },

  // ---- はじまりとおわり ----
  async intro() {
    await this.run(async () => {
      const n = G.N.find(v => v.k === 'zabu'), k = { ...NPC.kichi, k: 'kichi' }; const ch = new Chara(k); Gfx.out.add(ch.g); const v = { ...k, ch, x: PLAZA.x - 1.9, z: PLAZA.z + 3.6, rot: 0, talk: G.P[0] }; ch.g.position.set(v.x, 0, v.z); const p = G.P[0]; p.x = PLAZA.x; p.z = PLAZA.z + 4.2; p.rot = -HALF; ch.g.rotation.y = HALF * .8; G.extra = v; ch.play('happy', 0); G.zoom = v;
      await this.lines(v, ['ようこそ、「けすじーの森」へ！ わたしは、けすきち商店の、けすきちです。', S.who === 'messi' ? 'めっしさんですね。お待ちしていました。……住民の顔に、見覚えが？ 気のせいです。' : 'けすじーさんですね。……ええ、住民はだいたい、あなたの顔です。気のせいです。', 'ここは、廃病院から逃げてきた「けすじーたち」が、しずかに暮らす森です。釣りも、虫とりも、昼寝も、ぜんぶ自由。']); ch.play('talk', 0);
      await this.lines(v, ['あなたの家も、ご用意しました。橋をわたって西、テントです。代金は、4,800スジ。', 'お支払いは、いつでも結構。無利子です。……ふふふ。', 'かわりに、つりざおと、あみをさしあげます。魚や虫は、うちの店で買いとりますよ。']); S.tools = ['net', 'rod']; G.setTool(p, 'net'); Snd.play('catch'); await UI.say(null, '「つりざお」と「あみ」をもらった！');
      await this.lines(v, ['それから、この「森の手帳」。やりたいことに迷ったら、見てください。', 'スタンプがたまると、うしろの「けすの木」が育ちます。大きくなったら……何かが、なるそうです。', `それでは、{P}さん。よい森ぐらしを！ ${G.mate}さんは、東のラーメン屋にいますよ。`]);
      await UI.fade(() => { Gfx.out.remove(ch.g); G.extra = null; G.zoom = null; }); S.seen.intro = 1; UI.help(true);
    });
  },
  grow() { return this.run(async () => { G.grow = 0; await UI.fade(() => { G.zoom = { x: PLAZA.x, z: PLAZA.z + 1, far: 11 + S.stage * 1.5, y: .8 + S.stage * .3, p: .34 }; const p = G.P[0]; if (!G.room) G.P.forEach((q, i) => { q.x = PLAZA.x + 3 + i; q.z = PLAZA.z + 3; q.rot = Math.PI * 1.2; }); }); Snd.play('grow'); for (let i = 0; i < 22; i++) Gfx.puff(PLAZA.x, .5 + Math.random() * 2.4, PLAZA.z, { c: rnd(['#fff3a8', '#c8ff9a', '#ffffff']), j: 3, up: 1.2, life: 1.4, k: .5 }); World.ani.length = 0; World.bigTree(S.stage); await wait(900); await UI.say(null, ['', '「けすの木」が、すこし大きくなった！', '「けすの木」が、また大きくなった！ 枝がのびてきた。', '「けすの木」が、りっぱになった！ 葉のかげで、だれかが笑った気がする。', '「けすの木」が、見上げるほどになった！ つぼみが……顔に似ている。', '「けすの木」に、実がなった！！ ……ぜんぶ、けすじーだ！'][S.stage]); if (S.stage >= 5 && !S.end) await this.finale(); G.zoom = null; }); },
  async finale() {
    S.end = 1; const K = G.N.find(n => n.k === 'keke'); await UI.fade(() => { G.fh = 20.5; G.fw = 60; G.N.forEach(n => { n.on = true; n.ch.g.visible = true; const a = G.areaOf(n.k === 'keke' ? n : n); }); G.fest = true; G.N.forEach((n, i) => { if (n.k === 'keke') { n.x = PLAZA.x; n.z = PLAZA.z + 2.9; n.rot = 0; } else { const a = G.areaOf(n); n.x = a[0]; n.z = a[1]; n.tx = n.x; n.tz = n.z; n.w = 99; n.rot = Math.PI; } }); G.P.forEach((p, i) => { p.x = PLAZA.x - 1 + i * 2; p.z = PLAZA.z + 7; p.rot = Math.PI; }); G.zoom = { x: PLAZA.x, z: PLAZA.z + 3.6, far: 15 }; }, 'その夜');
    await this.lines(K, ['みんな、集まってくれてありがとう。……同じ顔が、こんなに。', '廃病院の培養槽で、ぼくらは番号だった。K-01、K-02、K-03……。', 'でも、この森で、名前をもらった。友だちもできた。', '今夜の歌は、{P}と、{X}に。']); await this.live(K, 16);
    const C = async (k, t) => UI.say(G.N.find(n => n.k === k), t); await C('ichi', '{P}さん！ 最高の夜っす！！'); await C('yon', '……悪くねえな。こういうのも。'); await C('momo', '×！！（はじめて、口の×がすこしだけ、笑って見えた）');
    await UI.credits(); G.give('k_goldk'); G.fh = null; await UI.fade(() => { G.fest = false; G.N.forEach(n => { n.w = 1; G.place(n, true); }); }); await UI.say(null, '「黄金のけすじー像」をもらった！\n森ぐらしは、まだまだ続く。', 'k_goldk'); G.save();
  }
};
const wait = ms => new Promise(r => setTimeout(r, Talk.fast ? Math.min(ms, 20) : ms));
