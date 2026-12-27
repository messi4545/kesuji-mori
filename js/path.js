// けすじーの森：道ブラシ（歩いた所に、道をぬる）
const MICHI = ['石だたみ', 'レンガ', '木の板', 'じゃり', '花びら', 'けすじータイル', '✕タイル', 'マイデザイン'];
TOOLS.brush = ['道ブラシ', 900, 'B：歩いた所に、道をぬる']; TOOL_ORDER.push('brush');
TOOLM.brush = [['c', [.028, .028, 1, 8], '#c79a5a', [0, .5, 0]], ['b', [.34, .14, .12], '#3d6fd8', [0, 1.03, 0]], ['b', [.32, .16, .09], '#fff3dc', [0, 1.17, 0]], ['b', [.32, .05, .092], '#ff9a5a', [0, 1.25, 0]]];
const Path = {
  MAX: 700, mesh: null, key: (x, z) => `${Math.floor(x)},${Math.floor(z)}`, all: () => S.path || (S.path = {}), at(x, z) { return S && S.path ? S.path[this.key(x, z)] : undefined; },
  ok(x, z) { return waterD(x, z) < -.45 && !onBridge(x, z, .3) && !bldHit(x, z, .15) && Math.abs(x) < B0.x - .3 && z > B0.n + .5 && z < seaZ(x) - .5 && Math.hypot(x - PLAZA.x, z - PLAZA.z) > 2.3; },
  // 1枚ぶんの絵（128×128）
  tile(k) {
    return canvas(128, 128, g => {
      const R = seeded('pt' + k), rr = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }; if (k === 0) { g.fillStyle = '#9d9a90'; g.fillRect(0, 0, 128, 128); [[2, 2, 58, 40], [64, 2, 62, 58], [2, 46, 58, 44], [64, 64, 28, 62], [96, 64, 30, 62], [2, 94, 58, 32]].forEach(([x, y, w, h]) => rr(x, y, w, h, 12, ['#c9c5b8', '#bdb8aa', '#d3cfc3'][R() * 3 | 0])); }
      else if (k === 1) { g.fillStyle = '#d9c3a5'; g.fillRect(0, 0, 128, 128); for (let r = 0; r < 4; r++) for (let c = -1; c < 2; c++) rr(c * 64 + (r % 2 ? 32 : 0) + 2, r * 32 + 2, 60, 28, 4, ['#c8674a', '#b95a40', '#d27a59'][(r * 2 + (c + 2) % 2 + 1) % 3]); }
      else if (k === 2) { for (let r = 0; r < 4; r++) { g.fillStyle = ['#b98a5a', '#ad7d4f', '#c29566', '#b48453'][r]; g.fillRect(0, r * 32, 128, 32); g.fillStyle = '#7d5735'; g.fillRect(0, r * 32, 128, 3); g.fillStyle = '#8a6240'; for (const x of [10, 116]) { g.beginPath(); g.arc(x, r * 32 + 17, 3, 0, 7); g.fill(); } } }
      else if (k === 3) { for (let i = 0; i < 150; i++) { g.fillStyle = ['#d6d0c2', '#bdb6a6', '#e8e3d8', '#a8a294'][R() * 4 | 0]; g.beginPath(); g.ellipse(6 + R() * 116, 6 + R() * 116, 4 + R() * 5, 3 + R() * 4, R() * 3, 0, 7); g.fill(); } }
      else if (k === 4) { for (let i = 0; i < 26; i++) { const x = 10 + R() * 108, y = 10 + R() * 108, c = ['#ffb3cf', '#ff8fb5', '#fff', '#ffd6e4'][R() * 4 | 0]; g.save(); g.translate(x, y); g.rotate(R() * 6); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, 8, 5, 0, 0, 7); g.fill(); g.restore(); } }
      else if (k === 5) { g.fillStyle = '#23407d'; g.fillRect(0, 0, 128, 128); rr(5, 5, 118, 118, 14, '#fff3dc'); face(g, 64, 64, 96); }
      else if (k === 6) { g.fillStyle = '#ff9aa0'; g.fillRect(0, 0, 128, 128); rr(5, 5, 118, 118, 14, '#ffc4c8'); g.lineCap = 'round'; for (const [c, w] of [['#1c0410', 24], ['#ffe14a', 13]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(38, 38); g.lineTo(90, 90); g.moveTo(90, 38); g.lineTo(38, 90); g.stroke(); } }
      else { g.imageSmoothingEnabled = false; g.drawImage(designCanvas(), 0, 0, 128, 128); }
    });
  },
  tex() { const c = canvas(1024, 128, g => MICHI.forEach((_, i) => { try { g.drawImage(this.tile(i), i * 128, 0); } catch (e) { console.warn(e); } })), t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; },
  draw(fresh) {
    if (!World.group) return; if (this.mesh) { World.group.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; } if (fresh && this.mat) { this.mat.map.dispose(); this.mat.map = this.tex(); } const E = Object.entries(this.all()); if (!E.length) return; if (!this.mat) this.mat = new T.MeshStandardMaterial({ map: this.tex(), transparent: true, alphaTest: .35, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const P = [], U = [], N = [], I = []; E.forEach(([q, k], i) => { const [x, z] = q.split(',').map(Number), u = k / 8, e = .004; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { P.push(x + a, Math.max(groundH(x + a, z + b), -.2) + .022, z + b); U.push(u + e / 8 + a * (1 - 2 * e) / 8, 1 - b * .992 - .004); N.push(0, 1, 0); } const j = i * 4; I.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); const m = this.mesh = new T.Mesh(g, this.mat); m.receiveShadow = true; m.frustumCulled = false; World.group.add(m);
  },
  async pick(p) {
    const n = Object.keys(this.all()).length, k = await UI.win('道ブラシ', (b, close) => { b.append(el('p', 'note', `歩いた所が、道になる。もう一度「道具」でおわり。　${n} / ${this.MAX}`)); UI.grid(b, [...MICHI.map((t, i) => ({ k: i, n: t, s: i === 7 && !S.design ? '仕立て屋で' : '', off: i === 7 && !S.design, img: this.img(i), on: p.pk === i })), { k: -1, n: '道を消す', s: '', img: this.img(-1), on: p.pk === -1 }], q => close(q)); }); if (!k) return; p.pk = k.k; p.pnt = { k: k.k, l: '' }; Snd.play('ok'); UI.toast(k.k < 0 ? '歩いた所の道を、消すよ' : `歩いた所が「${MICHI[k.k]}」になるよ`);
  },
  img(k) { return Icon.of('path' + k + (k === 7 ? S.design || '' : ''), () => k < 0 ? canvas(128, 128, g => { g.strokeStyle = '#c33b2e'; g.lineWidth = 12; g.lineCap = 'round'; g.setLineDash([18, 22]); g.strokeRect(20, 20, 88, 88); }).toDataURL() : this.tile(k).toDataURL()); },
  stop(p, q) { if (!p.pnt) return; p.pnt = null; if (!q) { Snd.play('back'); UI.toast('道ぬり、おわり'); } G.save(); },
  tick(p) {
    const q = p.pnt; if (!q) return; if (S.tool[p.i] !== 'brush' || G.room || p.fish || G.cup || p.sit) return this.stop(p, 1); const x = p.x, z = p.z, key = this.key(x, z); if (key === q.l) return; q.l = key; const A = this.all(); if (q.k < 0) { if (A[key] === undefined) return; delete A[key]; Snd.play('sand'); this.draw(); return; } if (A[key] === q.k || !this.ok(Math.floor(x) + .5, Math.floor(z) + .5)) return; if (A[key] === undefined && Object.keys(A).length >= this.MAX) { this.stop(p, 1); return UI.toast(`道は、${this.MAX}まいまで`); }
    A[key] = q.k; S.st.path = Math.max(S.st.path || 0, Object.keys(A).length); Snd.play('put'); Gfx.puff(x, .1, z, { c: '#fff', up: .3, k: .2, a: .6, life: .5 }); this.draw(); for (const o of World.objs.slice()) if (o.t === 'weed' && this.key(o.x, o.z) === key) World.del(o);
  }
};
{
  const us = G.use, st = G.step, op = G.open, nd = G.nextDay, rd = Extra.redesign, sw = G.setTool;
  G.use = function (p) { if (S.tool[p.i] === 'brush' && !this.room && !p.fish) { if (p.pnt) return Path.stop(p); if (p.act > 0 || (p.sit && p.sit.a)) return; return Talk.run(() => Path.pick(p)); } return us.call(this, p); };
  G.step = function (dt, i) { st.call(this, dt, i); if (this.mode === 'play' && !this.demo) this.P.forEach(p => Path.tick(p)); };
  G.setTool = function (p, k) { if (k !== 'brush') Path.stop(p, 1); return sw.call(this, p, k); };
  G.open = function (...a) { const r = op.apply(this, a); this.P.forEach(p => { p.pnt = null; }); Path.draw(); return r; };
  G.nextDay = function (...a) { const r = nd.apply(this, a); World.objs.slice().forEach(o => { if (o.t === 'weed' && Path.at(o.x, o.z) !== undefined) World.del(o); }); return r; };
  Extra.redesign = function (...a) { const r = rd.apply(this, a); Path.draw(true); return r; };
}
GOALS.push(['path', '道は、つくるもの', '道ブラシで、道を30まいぬる', s => s.st.path >= 30, 1500], ['path200', '森の都市計画', '道を200まいぬる', s => s.st.path >= 200, 5000]);
SCOOP.push(['path', 20, () => ['森に、新しい道', `${G.me}さんの歩いたあとが、道になる。住民「まよわなくなった」「あえて、まよっている」。`]]);
