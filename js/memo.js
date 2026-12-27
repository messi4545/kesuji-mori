// けすじーの森：二人のポスト（あとで森に来た相手が読める、本物の手紙）
const Memo = {
  l: () => S.memo || (S.memo = []), nm: k => k === 'messi' ? 'めっし' : 'けすじー', foe: k => k === 'messi' ? 'kesuji' : 'messi', unread: () => (S.memo || []).filter(m => !m.r),
  day() { const d = new Date(); return `${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}時${String(d.getMinutes()).padStart(2, '0')}分`; },
  sealed: m => canvas(300, 190, g => { g.fillStyle = 'rgba(60,40,20,.18)'; g.fillRect(12, 16, 284, 170); g.fillStyle = '#fff8e8'; g.fillRect(6, 8, 284, 170); g.strokeStyle = '#d8c49a'; g.lineWidth = 3; g.strokeRect(6, 8, 284, 170); g.beginPath(); g.moveTo(6, 8); g.lineTo(148, 108); g.lineTo(290, 8); g.stroke(); ell(g, 148, 100, 34, 34, '#d23b2b'); face(g, 148, 100, 44, m.from); g.fillStyle = '#3a2616'; g.font = `22px ${FONT}`; g.textAlign = 'center'; g.fillText(`${Memo.nm(m.from === 'messi' ? 'kesuji' : 'messi')}へ`, 148, 162); }),
  // ポストの一覧
  async menu() {
    for (;;) {
      const l = this.l(), k = await UI.win('二人のポスト', (b, close, o) => {
        b.append(el('p', 'note', '同じ画面で、べつべつの時間に遊ぶ二人のためのポスト。手紙とおくりものを入れておくと、あとで森に来た相手が、受けとれる。')); const w = el('button', 'main', '手紙を書く'); w.onclick = () => { Snd.play('ok'); close('w'); };
        const f = el('footer'); f.append(w); o.el.append(f); setTimeout(() => { if (!l.length) w.focus(); }, 50); const g = el('div', 'mails memo'); [...l].reverse().forEach(m => { const c = el('button', m.r ? 'r' : '', `<b>${this.nm(m.from)}から、${this.nm(this.foe(m.from))}へ</b><small>${esc(m.d)}${m.gift && !m.r ? '　おくりもの入り' : ''}</small>${m.r ? `<p>${esc(m.t)}</p>` : '<p>まだ、開けられていない。</p>'}`); c.onclick = () => { if (m.r) return; Snd.play('ok'); close(m); }; g.append(c); }); if (!l.length) g.append(el('p', 'empty', 'まだ、手紙はない。最初の1通を、書いてみよう。')); b.append(g);
      }); if (k === 'w') { await this.write(); continue; } if (k && k.from) { await this.open(k); continue; } return;
    }
  },
  async write() {
    if (this.unread().length >= 6) return UI.say(null, 'ポストが、いっぱいだ。相手に、先に読んでもらおう。'); const i = await UI.ask(null, 'いま、手紙を書いているのは？', ['めっし', 'けすじー', 'やめる']); if (i !== 0 && i !== 1) return; const from = i ? 'kesuji' : 'messi', to = this.foe(from);
    const t = await UI.win(`${this.nm(to)}への手紙`, (b, close, o) => { const e = el('textarea', 'letter'); e.maxLength = 120; e.rows = 5; e.setAttribute('aria-label', '手紙の文'); e.placeholder = from === 'messi' ? '冷蔵庫のプリン、食べていいぞ。' : 'おかえり。ネギ、うっといたよ。'; const n = el('p', 'note', 'あと120文字'); e.oninput = () => { n.textContent = `あと${120 - e.value.length}文字`; }; b.append(e, n); const f = el('footer'), ok = el('button', 'main', '封をする'); ok.onclick = () => { const v = e.value.trim(); if (!v) { Snd.play('no'); e.focus(); return; } close(v); }; f.append(ok); o.el.append(f); setTimeout(() => e.focus(), 50); }, 'small'); if (typeof t !== 'string') return;
    let gift = null; const L = S.pocket.filter(id => id !== 'coin'); if (L.length && await UI.ask(null, 'おくりものを、いっしょに入れる？', ['入れる', '手紙だけ']) === 0) { const id = await UI.pick('なにを入れる？', L); if (typeof id === 'string' && G.take(id)) gift = id; }
    this.l().push({ from, t, gift, d: this.day(), r: 0 }); while (this.l().length > 20) this.l().splice(Math.max(0, this.l().findIndex(m => m.r)), 1); S.st.memo = (S.st.memo || 0) + 1; G.save(); Snd.play('stamp'); await UI.say(null, `${this.nm(to)}への手紙を、ポストに入れた。${gift ? `${ITEMS[gift].n}も、いっしょだ。` : ''}つぎに森に来たとき、受けとれる。`);
  },
  async open(m) {
    const to = this.foe(m.from), i = await UI.ask(null, `${this.nm(m.from)}から、${this.nm(to)}への手紙だ。`, [`${this.nm(to)}です。開ける`, 'そっと、もどす']); if (i !== 0) return false; m.r = 1; Snd.play('catch');
    const again = await UI.win(`${this.nm(m.from)}からの手紙`, (b, close, o) => { const p = el('div', 'mletter'), t = el('p'); t.textContent = m.t; const c = canvas(90, 90, g => face(g, 45, 45, 88, m.from)); c.setAttribute('aria-hidden', 'true'); p.append(el('small', '', `${esc(m.d)}　${this.nm(to)}へ`), t, c, el('b', '', `${this.nm(m.from)}より`)); b.append(p); const f = el('footer'), a = el('button', '', '返事を書く'), k = el('button', 'main', 'とっておく'); a.onclick = () => close(1); k.onclick = () => close(0); f.append(a, k); o.el.append(f); setTimeout(() => k.focus(), 50); }, 'small');
    if (m.gift) { const id = m.gift; m.gift = null; G.give(id); await UI.say(null, `${ITEMS[id].n}が、いっしょに入っていた！`, id); } S.st.memor = (S.st.memor || 0) + 1; G.save(); if (again === 1) await this.write(); return true;
  },
  // 森に来たとき、未開封の手紙があれば知らせる
  async greet() {
    const l = this.unread(); if (!l.length) return; await UI.win('手紙が、とどいている', (b, close, o) => { const g = el('div', 'seals'); l.forEach(m => { const c = el('button', ''); c.setAttribute('aria-label', `${this.nm(m.from)}から、${this.nm(this.foe(m.from))}への手紙を開ける`); c.append(this.sealed(m)); c.onclick = () => { Snd.play('ok'); close(m); }; g.append(c); }); b.append(el('p', 'note', '封筒をえらぶと、開けられる。'), g); const f = el('footer'), n = el('button', '', 'あとで読む'); n.onclick = () => close(); f.append(n); o.el.append(f); setTimeout(() => { const q = g.querySelector('button'); if (q) q.focus(); }, 50); }, 'small').then(async m => { if (m && m.from && await this.open(m) && this.unread().length) await this.greet(); });
  }
};
GOALS.push(['memo', '手紙のある暮らし', '「二人のポスト」で、相手に手紙を書く', s => s.st.memo >= 1, 1000], ['memor', '開封の儀', '相手からの手紙を、開ける', s => s.st.memor >= 1, 1500]);
STEPS.push([s => s.st.memo > 0, s => `けいじばんの「二人のポスト」で、${s.who === 'messi' ? 'けすじー' : 'めっし'}に手紙を書こう`]);
