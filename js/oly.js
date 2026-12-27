// けすじーの森：けすじリンピック（二人の対戦を、つづけて遊ぶ大会）
special('k_oly', { n: 'けすじリンピックの聖火台', cat: 'furn', w: 1, d: 1, p: 6000, use: 'lamp', parts: [['c', [.34, .42, .16, 20], '#e8e0cf', [0, .08, 0]], ['c', [.1, .14, .9, 14], '#f3ecdc', [0, .6, 0]], ['o', [.42, .5, 20], '#d9a62e', [0, 1.2, 0], [3.1416, 0, 0]], ['t', [.4, .045, 24], '#f7c843', [0, 1.43, 0], [1.5708, 0, 0]], ['o', [.24, .6, 10], '#ff8a2a', [0, 1.72, 0]], ['o', [.14, .4, 10], '#ffe14a', [0, 1.68, .08]]] });
const OLY = [ // [印, 種目, ひとこと, はじめる, 通算の表での名前]
  ['kart', 'けすじグランプリ', '4台で、3周。二人のうち、先にゴールしたほうの勝ち', () => Kart.go(Math.random() * COURSE.length | 0), 'けすじグランプリ'],
  ['sumo', 'けすじ相撲', '2本先取。つっぱりと、ふんばり', () => Sumo.go(null), 'けすじ相撲'],
  ['snow', '', '3対3。相手チームを、ぜんぶアウトにしたら勝ち', () => Snow.go(1, 1), ''],
  ['taiko', '太鼓のけすじー', '点数の高いほうの勝ち', () => Taiko.go(Math.random() * TSONG.length | 0, 1), '太鼓のけすじー'],
  ['tower', 'けすじータワーバトル', 'だれかを、落としたほうの負け', () => Tower.lib().then(() => Tower.go('vs')), 'タワーバトル'],
  ['sugo', 'けすじーの森すごろく', '二人のうち、前にいるほうの勝ち', () => Sugo.go(), 'すごろく']
];
const Oly = {
  s: null, rec: () => S.oly || (S.oly = { messi: 0, kesuji: 0 }), nm: i => i ? G.mate : G.me, kk: i => (S.who === 'messi') === !i ? 'messi' : 'kesuji',
  wins(o) { const n = o[4] || Snow.ttl, r = Kaji.total().a.find(a => a[0] === n) || [n, 0, 0]; return S.who === 'messi' ? [r[1], r[2]] : [r[2], r[1]]; },
  async menu() {
    if (this.s) return UI.say(null, 'いまは、大会のまっさいちゅうだ！'); if (!S.two) return UI.say(null, '「けすじリンピック」は、ふたりプレイ専用の大会だ。\n設定で「ふたり」にしてから、また来よう。'); if (Hide.s || G.cup || Oni.s) return UI.say(null, 'いまは、ほかの遊びのまっさいちゅうだ！'); const r = this.rec();
    const v = await UI.win('けすじリンピック', (b, close, o) => { b.append(el('p', 'note', 'カートに相撲、タワーに、すごろく……。いろいろな勝負を、つづけて戦う大会。種目は、くじ引きで決まる。')); const g = el('ul', 'hrule'); g.innerHTML = '<li><b>点数</b>ひとつ勝つと、金メダル1こ。</li><li><b>最終種目</b>なぜか、金メダル2こ。さいごまで、わからない。</li><li><b>引き分け</b>両方に、1こずつ。平和だから。</li>'; b.append(g); if (r.messi + r.kesuji) b.append(el('p', 'note', `これまでの優勝　めっし ${r.messi}回、けすじー ${r.kesuji}回`)); const f = el('footer'); [[3, '3種目'], [5, '5種目']].forEach(([n, t], i) => { const a = el('button', i ? '' : 'main', t); a.onclick = () => { Snd.play('ok'); close(n); }; f.append(a); if (!i) setTimeout(() => a.focus(), 50); }); o.el.append(f); }, 'small'); if (v === 3 || v === 5) setTimeout(() => this.run(v), 60);
  },
  score(s, t, b, x) { const t0 = performance.now(); return UI.win(t, (e, close, o) => { e.append(el('div', 'olsc', [0, 1].map(i => `<div class="t${i}"><canvas width="96" height="96"></canvas><b>${esc(this.nm(i))}</b><span>${'<i></i>'.repeat(Math.min(7, s.p[i])) || '<small>まだ、ない</small>'}</span></div>`).join(''))); e.querySelectorAll('canvas').forEach((c, i) => face(c.getContext('2d'), 48, 48, 92, this.kk(i))); if (s.log.length) e.append(el('p', 'note', s.log.map(([n, w]) => `${esc(n)}……<b>${w < 0 ? '引き分け' : esc(this.nm(w))}</b>`).join('<br>'))); e.append(el('div', 'olnx', b)); const f = el('footer'); x.forEach(([k, n], i) => { const a = el('button', i ? '' : 'main', n); a.onclick = () => { if (performance.now() - t0 < 450) return; Snd.play('ok'); close(k); }; f.append(a); if (!i) setTimeout(() => a.focus(), 0); }); o.el.append(f); }, 'small nodw'); },
  ok(s) { return this.s === s && G.mode === 'play' && S === s.S && S.two && !!G.P[1]; },
  async run(n) {
    const s = this.s = { p: [0, 0], log: [], S, L: OLY.slice().sort(() => Math.random() - .5).slice(0, n) }; let redo = 0; try {
      for (let i = 0; i < n; i++) {
        const o = s.L[i], t = o[1] || Snow.ttl, last = i === n - 1; let v = 0; if (!redo) Snd.play(last ? 'rare' : 'stamp'); redo = 0;
        await Talk.run(async () => { v = await this.score(s, last ? '最終種目！' : `第${i + 1}種目`, `<small>${last ? 'なぜか、金メダル2こ！' : `${n}種目中`}</small><b>${esc(t)}</b><span>${esc(o[2])}</span>`, [[1, 'はじめる'], [2, '種目変更'], [3, 'やめる']]); }); if (!this.ok(s)) return;
        if (v === 2) { const q = OLY.filter(a => !s.L.includes(a)); if (q.length) s.L[i] = rnd(q); redo = 1; i--; continue; } if (v !== 1) { let y = 0; await Talk.run(async () => { y = await UI.ask(null, '大会を、ここでやめる？', ['つづける', 'やめる']); }); if (y === 1 || !this.ok(s)) return; redo = 1; i--; continue; }
        const w0 = this.wins(o); s.in = 1; await Talk.run(o[3]); while (this.ok(s) && (G.room || G.busy)) await wait(120); s.in = 0; if (!this.ok(s)) return; await wait(250); const w1 = this.wins(o), d = [w1[0] - w0[0], w1[1] - w0[1]], g = last ? 2 : 1; let w = d[0] > d[1] ? 0 : d[1] > d[0] ? 1 : -1;
        if (w < 0) { let y = 0; await Talk.run(async () => { y = await UI.ask(null, `「${t}」は、決着がつかなかった。`, ['引き分けにする', 'もう一度、やる']); }); if (!this.ok(s)) return; if (y === 1) { redo = 1; i--; continue; } }
        if (w < 0) { s.p[0] += g; s.p[1] += g; } else s.p[w] += g; s.log.push([t, w]);
      }
      await Talk.run(() => this.end(s));
    } finally { if (this.s === s) this.s = null; }
  },
  async end(s) {
    const r = this.rec(), w = s.p[0] === s.p[1] ? -1 : s.p[0] > s.p[1] ? 0 : 1; if (w >= 0) r[this.kk(w)]++; else { r.messi++; r.kesuji++; } S.st.oly = (S.st.oly || 0) + 1; const m = S.gday.oly ? 500 : 3000; S.gday.oly = 1; G.pay(m); const nw = !S.gifts.oly; if (nw) { S.gifts.oly = 1; G.give('k_oly'); } G.save(); Snd.play('rare'); G.P.forEach((p, i) => { Gfx.burst(p.x, 1.6, p.z, ['#ffe14a', '#ff8a7a', '#8fd0ff', '#fff'], 18); p.ch.play(w < 0 || i === w ? 'happy' : 'sad', 4); });
    await UI.win('表彰式', (b, close, o) => {
      const c = canvas(720, 400, g => { const q = g.createLinearGradient(0, 0, 0, 400); q.addColorStop(0, '#8fd0f2'); q.addColorStop(1, '#fdf1d0'); g.fillStyle = q; g.fillRect(0, 0, 720, 400); for (let i = 0; i < 60; i++) { g.save(); g.translate(i * 97 % 720, i * 53 % 330); g.rotate(i); g.fillStyle = ['#d23b2b', '#f7c843', '#2f62a8', '#3f8a42', '#fff'][i % 5]; g.fillRect(-7, -4, 14, 8); g.restore(); } const medal = (x, y, k, t) => { g.strokeStyle = '#2f62a8'; g.lineWidth = 9; g.beginPath(); g.moveTo(x - 34, y - 62); g.lineTo(x, y); g.lineTo(x + 34, y - 62); g.stroke(); ell(g, x, y + 10, 27, 27, k ? '#f7c843' : '#c4ccd2'); g.fillStyle = k ? '#8a5a10' : '#566'; g.font = `25px ${FONT}`; g.textAlign = 'center'; g.fillText(t, x, y + 19); }; const put = (i, x, y, h, k) => { g.fillStyle = k ? '#f7c843' : '#dfe5e8'; g.beginPath(); rr(g, x - 120, y, 240, h + 40, 14); g.fill(); g.fillStyle = '#1f3470'; g.font = `44px ${FONT}`; g.textAlign = 'center'; g.fillText(k ? '1' : '2', x, y + 86); ell(g, x, y - 16, 72, 50, this.kk(i) === 'messi' ? '#fff' : '#e8f1ff'); g.fillStyle = k ? '#f7c843' : '#dfe5e8'; g.fillRect(x - 80, y, 160, 14); face(g, x, y - 116, 176, this.kk(i)); medal(x, y - 14, k, k ? '金' : '銀'); }; if (w < 0) { put(0, 220, 256, 150, 1); put(1, 500, 256, 150, 1); } else { put(w, 240, 232, 170, 1); put(1 - w, 500, 290, 110, 0); } }); c.className = 'olpic'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', w < 0 ? '二人とも、1位の台に立っている' : `1位の台に${this.nm(w)}、2位の台に${this.nm(1 - w)}`); b.append(c);
      b.append(el('p', 'olw', w < 0 ? '同点！ 二人とも、優勝！' : `優勝は、${esc(this.nm(w))}！`), el('p', 'note', `${s.p[0]} 対 ${s.p[1]}　　${esc(w < 0 ? '二人「……もう1種目、やる？」' : rnd([`${this.nm(1 - w)}「……最終種目の2こは、おかしい」`, `${this.nm(1 - w)}「参加することに、意義がある」`, `${this.nm(w)}「この金メダルは、冷蔵庫にはっておきます」`]))}`), el('p', 'note', `賞金 ${yen(m)}${nw ? '　　「けすじリンピックの聖火台」をもらった！' : ''}<br>これまでの優勝　めっし ${r.messi}回、けすじー ${r.kesuji}回`)); const f = el('footer'), k = el('button', 'main', 'おつかれさま！'); const t0 = performance.now(); k.onclick = () => { if (performance.now() - t0 > 700) close(1); }; f.append(k); o.el.append(f); setTimeout(() => k.focus(), 0);
    }, 'small nodw');
  }
};
{ const ak = UI.ask; UI.ask = function (n, t, L, ...a) { if (Oly.s && Oly.s.in && Array.isArray(L)) { const i = L.indexOf('広場にもどる'); if (i >= 0) return Promise.resolve(i); } return ak.call(this, n, t, L, ...a); }; const op = G.open; G.open = function (...a) { Oly.s = null; return op.apply(this, a); }; }
GOALS.push(['oly', '聖火、ともる', '「けすじリンピック」を、さいごまで戦う', s => s.st.oly >= 1, 3000]);
SCOOP.push(['oly', 1, () => ['けすじリンピック、閉幕', `通算の優勝は、めっしさん${Oly.rec().messi}回、けすじーさん${Oly.rec().kesuji}回。聖火で、サンマを焼いた者がいる模様。`]]);
