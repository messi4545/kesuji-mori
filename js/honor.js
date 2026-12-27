// けすじーの森：スタンプの節目の表彰（50個で銅像、100個で金の像と、名誉村民）
special('k_domes', { n: 'めっしの銅像', cat: 'furn', w: 1, d: 1, p: 8000, parts: 'head:messi:#9a5a30' });
special('k_dokes', { n: 'けすじーの銅像', cat: 'furn', w: 1, d: 1, p: 8000, parts: 'head:kesuji:#9a5a30' });
special('k_kimes', { n: '黄金のめっし像', cat: 'furn', w: 1, d: 1, p: 50000, parts: 'head:messi:#e0a01c' });
special('k_kikes', { n: '黄金のけすじー像', cat: 'furn', w: 1, d: 1, p: 50000, parts: 'head:kesuji:#e0a01c' });
const Honor = {
  async go(lv) {
    const P = [G.me, G.mate], two = `${P[0]}さん、${P[1]}さん`; S.gifts['hon' + lv] = 1; G.save();
    await Talk.run(async () => {
      Snd.play('rare'); const k = NPC.kichi, h = NPC.hebi || NPC.kichi;
      if (lv === 50) { await UI.say(k, `${two}。スタンプが、50個になりましたね。`); await UI.say(k, '森の全員で、お金を出しあって、銅像を作りました。……いちばん出したのは、ケスザブです。自分の像だと、思っていました。'); G.give('k_domes'); G.give('k_dokes'); Snd.play('catch'); await UI.say(null, '「めっしの銅像」と「けすじーの銅像」をもらった！', 'k_dokes'); G.pay(5000); await UI.say(k, '5,000スジも、どうぞ。100個になったら……つぎは、金です。'); return; }
      G.P.forEach(p => p.ch.play('happy', 4)); G.fw = Math.max(G.fw, 30); await UI.say(null, 'スタンプが、100個になった！！\n森じゅうから、みんなの声が聞こえる。'); for (const [q, t] of [['ichi', '押忍！！ 100個！！ 腕立ての最高記録より、多いっす！！'], ['jiro', '100個……。だんごなら、ぼくも、いけるんだな。'], ['zabu', '美しいね。……ボクの次、じゃない。ボクと、ならんだよ。'], ['yon', '……やるじゃねえか。ひざに、くるぜ。いや、目にだ。……雪だ、雪。'], ['rin', '新曲、「100回めっし、来てよ」に決定っ！ 作詞、泣きながら書くっ！'], ['momo', '×！×！×！（100回、おじぎをしようとして、7回で、めまいを起こしている）'], ['kesmon', 'ガオオオ！！ しっぽ、花火になった！！ 進化じゃない！ うれしいだけ！！']]) await UI.say(NPC[q], t);
      await UI.say(k, `表彰状。${P[0]}さま、${P[1]}さま。`); await UI.say(k, 'あなたがたは、二人で、よく釣り、よくほり、よくけんかし、よく笑い、この森を、つくりました。'); await UI.say(k, 'よって、名誉村民とします。……おふたりは、もともと、村民ですが。'); G.give('k_kimes'); G.give('k_kikes'); Snd.play('catch'); await UI.say(null, '「黄金のめっし像」と「黄金のけすじー像」をもらった！', 'k_kikes'); G.pay(100000); await UI.say(null, `副賞の、${yen(100000)}ももらった！`); await UI.say(k, '……これから、どうするか、ですか。……きょうも、いい天気です。釣りでも、しましょう。');
    });
  }
};
{ const go = G.goals; G.goals = function () { go.call(this); if (this.demo || UI.open || this.busy || this.room || this.mode !== 'play') return; const n = Object.keys(S.done).length; if (n >= 100 && !S.gifts.hon100) { S.gifts.hon50 = S.gifts.hon50 || 0; return void Honor.go(100); } if (n >= 50 && n < 100 && !S.gifts.hon50) Honor.go(50); }; }
// 同じ遊びが、二重に始まらないようにする（始まる前の演出のあいだも）
for (const [o, k] of [[Tv, 'watch'], [Sugo, 'go'], [Nushi, 'fight']]) { const f = o[k]; o[k] = async function (...a) { if (this.ing) return 0; this.ing = 1; try { return await f.apply(this, a); } finally { this.ing = 0; } }; }
