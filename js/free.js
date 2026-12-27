// けすじーの森：使いおわった部屋やキャラの、絵のメモリを片づける（長く遊んでも、重くならないように）
const Free = {
  group(g) {
    if (!g) return; const geo = new Set(Object.values(_geo)), tex = new Set(Object.values(Icon.c)), done = new Set();
    g.traverse(o => { if (o.geometry && o.geometry.dispose && !geo.has(o.geometry) && !o.isSprite && !done.has(o.geometry)) { done.add(o.geometry); if (!o.geometry.userData.keep) o.geometry.dispose(); } for (const m of [].concat(o.material || [])) { const t = m.map; if (t && t.isCanvasTexture && !tex.has(t) && !done.has(t)) { done.add(t); t.dispose(); } } });
  }
};
{
  const fl = Rooms.fill, op = G.open;
  Rooms.fill = function (k) { const a = this.g, r = fl.call(this, k); if (a && a !== this.g) Free.group(a); return r; };
  G.open = function (...a) { const l = [...this.N, ...this.P].map(p => p.ch.g), r = op.apply(this, a); l.forEach(g => Free.group(g)); return r; };
}

// タッチのボタンの名前を、遊びに合わせてかえる
{
  const N = { kart: ['アイテム', 'ぷっぷー'], sumo: ['つっぱり', 'ふんばる'], snow: ['投げる', 'にぎる'], ride: ['おりる', '火をふく'] }, op = UI.hudShow; let last = '';
  UI.hudShow = function (...a) { const r = op.apply(this, a), k = G.room ? G.room.k : Pet.ride.includes(G.P[0]) ? 'ride' : ''; if (k !== last) { last = k; const n = k === 'snow' && !Snow.win ? ['投げる', 'ひろう'] : N[k] || ['決定', '道具']; $('#ta').textContent = n[0]; $('#tb').textContent = n[1]; $('#pad').classList.toggle('ev', !!N[k]); } return r; };
}
