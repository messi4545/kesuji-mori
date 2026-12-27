// 麺処けすじー：ルール本体。描画なしの step(dt) だけでも動く
const BOIL = 6, READY = 7, PERFECT = 2.6, CHOP = 1.5, WASH = 1.1, R = 0.4;
const rnd = a => a[Math.random() * a.length | 0], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), yen = n => '¥' + Math.round(n).toLocaleString('ja-JP');
const G = { state: 'title', t: 0, st: [], pl: [], cs: [], raids: [], pools: [], ev: [], id: 1 };

G.build = () => {
  const S = (type, x, z, w = 1.4, d = 1.3) => { const s = { id: G.st.length, type, x, z, w, d, item: null }; G.st.push(s); return s; };
  for (let i = 0; i < 7; i++) S('seat', -5.4 + i * 1.8, -3.2, 1.8, 1).seat = i;
  S('soup', -6.7, -1.9); S('boil', -6.7, -0.45); S('boil', -6.7, 1.0); S('boil', -6.7, 2.4);
  S('noodle', -4.65, 3.75); S('bowls', -3.1, 3.75); S('egg', -1.55, 3.75); S('table', 0, 3.75); S('meat', 1.55, 3.75); S('negiRaw', 3.1, 3.75); S('trash', 4.65, 3.75);
  S('board', -2.2, 0.65); S('table', -0.75, 0.65); S('table', 0.75, 0.65); S('board', 2.2, 0.65);
  S('sink', 6.7, 0.35); S('table', 6.7, 1.8);
  G.st.forEach(s => Gfx.station(s));
  // AI用の通路グリッド
  G.nx = 41; G.nz = 23; G.gx = i => -6 + i * 0.3; G.gz = j => -2.9 + j * 0.3; G.block = [];
  for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) { const x = G.gx(i), z = G.gz(j); G.block.push(G.st.some(s => Math.abs(x - s.x) < s.w / 2 + R - 0.02 && Math.abs(z - s.z) < s.d / 2 + R - 0.02) || z > 2.9 || z < -2.5); }
};
const of = t => G.st.filter(s => s.type === t);
const has = (b, k) => b.has.includes(k);
const same = (b, need) => b.k === 'bowl' && has(b, 'soup') && has(b, 'noodle') && b.has.length === need.length + 2 && need.every(n => has(b, n));
const fits = (b, need) => b.k === 'bowl' && b.has.every(k => k === 'soup' || k === 'noodle' || need.includes(k));
const waiting = () => G.cs.filter(c => c.state === 'wait');
const boilSt = s => !s.item ? 'none' : s.item.t < BOIL ? 'cook' : s.item.t < BOIL + READY ? 'ready' : 'over';
const EDIBLE = ['noodle', 'chashu', 'negi', 'egg'];
const emit = (k, d) => { G.ev.push({ k, ...d }); if (G.ev.length > 60) G.ev.shift(); };
function addTo(b, it) { b.has.push(it.k); if (it.k === 'noodle' && it.perfect) b.perfect = 1; }

// Aボタン：取る／置く／入れる。使えないときは null か {l, no}
function optA(p, s) {
  const h = p.hold, bowl = h && h.k === 'bowl', can = (l, f) => ({ l, f });
  switch (s.type) {
    case 'noodle': return !h ? can('麺を取る', () => { p.hold = { k: 'raw' }; }) : h.k === 'raw' ? can('戻す', () => { p.hold = null; }) : null;
    case 'boil': { const q = boilSt(s), pf = q === 'ready' && s.item.t < BOIL + PERFECT;
      if (q === 'none') return h && h.k === 'raw' ? can('ゆでる', () => { s.item = { t: 0 }; p.hold = null; emit('drop', { s }); }) : null;
      if (q === 'ready') { const drain = () => { s.item = null; emit('drain', { s, perfect: pf, p }); }; if (bowl && !has(h, 'noodle')) return can('湯切りして丼へ', () => { drain(); addTo(h, { k: 'noodle', perfect: pf }); }); if (!h) return can('湯切りする', () => { drain(); p.hold = pf ? { k: 'noodle', perfect: 1 } : { k: 'noodle' }; }); }
      if (q === 'over' && !h) return can('のびた麺を出す', () => { s.item = null; p.hold = { k: 'over' }; }); return null; }
    case 'bowls': return !h ? (G.clean > 0 ? can('丼を取る', () => { G.clean--; p.hold = { k: 'bowl', has: [] }; }) : { l: '丼がない！洗おう', no: 1 }) : bowl && !h.has.length ? can('戻す', () => { p.hold = null; G.clean++; }) : null;
    case 'soup': return bowl && !has(h, 'soup') ? can('スープを注ぐ', () => { addTo(h, { k: 'soup' }); emit('soup', { s }); }) : null;
    case 'egg': return !h ? can('味玉を取る', () => { p.hold = { k: 'egg' }; }) : bowl && !has(h, 'egg') ? can('味玉をのせる', () => addTo(h, { k: 'egg' })) : h.k === 'egg' ? can('戻す', () => { p.hold = null; }) : null;
    case 'meat': case 'negiRaw': return !h ? can(s.type === 'meat' ? '肉を取る' : 'ネギを取る', () => { p.hold = { k: s.type }; }) : h.k === s.type ? can('戻す', () => { p.hold = null; }) : null;
    case 'board': { const it = s.item; if (!it) return h && (h.k === 'meat' || h.k === 'negiRaw') ? can('まな板に置く', () => { s.item = { k: h.k, p: 0 }; p.hold = null; }) : null;
      if (it.n) { const take = () => { if (!--it.n) s.item = null; }; if (bowl && !has(h, it.k)) return can(ING[it.k].name + 'をのせる', () => { addTo(h, it); take(); }); if (!h) return can(ING[it.k].name + 'を取る', () => { p.hold = { k: it.k }; take(); }); } return null; }
    case 'table': { const it = s.item; if (!h) return it ? can('取る', () => { p.hold = it; s.item = null; }) : null; if (!it) return can('置く', () => { s.item = h; p.hold = null; });
      if (bowl && EDIBLE.includes(it.k) && !has(h, it.k)) return can('丼に入れる', () => { addTo(h, it); s.item = null; }); if (it.k === 'bowl' && EDIBLE.includes(h.k) && !has(it, h.k)) return can('丼に入れる', () => { addTo(it, h); p.hold = null; }); return null; }
    case 'seat': { const c = s.c; if (c && c.state === 'wait' && bowl) return same(h, MENU[c.order].need) ? can('お待たせしました', () => serve(p, s, c)) : { l: '注文とちがう', no: 1 };
      if (s.dirty && (!h || h.k === 'dirty' && h.n < 4)) return can('丼を下げる', () => { s.dirty = 0; p.hold = { k: 'dirty', n: (h ? h.n : 0) + 1 }; }); return null; }
    case 'sink': return h && h.k === 'dirty' ? can('流しに入れる', () => { s.dirty = (s.dirty || 0) + h.n; p.hold = null; emit('drop', { s }); }) : null;
    case 'trash': return h && h.k !== 'dirty' && !(bowl && !h.has.length) ? can(bowl ? '中身を捨てる' : '捨てる', () => { p.hold = bowl ? { k: 'bowl', has: [] } : null; }) : null;
  }
}
// Bボタン長押し
const optB = (p, s) => s.type === 'board' && s.item && !s.item.n ? { l: '切る' } : s.type === 'sink' && s.dirty && !p.hold ? { l: '洗う' } : null;

function serve(p, s, c) {
  const f = c.pat / c.max, base = MENU[c.order].price, g = GUESTS[c.type]; G.combo++; G.best = Math.max(G.best, G.combo); G.served++;
  let tip = base * 0.5 * f * g.tip; if (p.hold.perfect) tip += 150; tip += Math.min(G.combo - 1, 8) * 40; const got = Math.round((base + tip) / 10) * 10; G.money += got; c.state = 'eat'; c.t = g.eat; s.bowl = p.hold; p.hold = null;
  emit('serve', { s, got, perfect: s.bowl.perfect, combo: G.combo }); if (Math.random() < 0.7) emit('say', { c, l: rnd(g.yum) });
}

G.start = (day, mode) => {
  G.day = day; G.mode = mode || G.mode || 'demo'; const D = G.D = DAYS[day]; Object.assign(G, { time: D.time, el: 0, money: 0, combo: 0, best: 0, served: 0, lost: 0, clean: D.bowls, spawnT: 1.2, raidT: D.raid ? D.raid * 0.7 : 1e9, closing: 0, over: 0, seenOver: 0 });
  G.cs.forEach(c => Gfx.scene.remove(c.g)); G.raids.forEach(r => Gfx.scene.remove(r.rig.g)); G.pools.forEach(q => Gfx.scene.remove(q.m)); G.cs = []; G.raids = []; G.pools = []; G.ev = [];
  G.st.forEach(s => { s.item = s.c = s.bowl = null; s.dirty = 0; s.prog = 0; s.on = s.type !== 'seat' || D.seats.includes(s.seat); });
  G.pl.forEach((p, i) => { Object.assign(p, { x: i ? 2.4 : -2.4, z: -1.2, rot: 0, hold: null, vx: 0, vz: 0, spd: 0, work: 0, swing: 0, dash: 0, cd: 0, task: null, path: null, think: 0, tgt: null }); p.ai = G.mode === 'demo' ? (i ? 'hall' : 'cook') : G.mode === '2p' ? null : G.mode === (i ? '1m' : '1k') ? null : 'hall'; });
  if (D.boss) D.seats.forEach((i, n) => { const c = addGuest('snake', G.st[i]); c.left = 3; c.t = 1 + n * 1.2; c.rise = 0; });
};
const pickMenu = () => { const m = rnd(G.D.menu); return m; };
function addGuest(type, s) {
  const c = { id: G.id++, type, s, state: 'in', x: -7.6, z: -6.1, order: pickMenu(), t: 0, rise: 1, g: Gfx ? Guest.make(type, G.D.endless ? Math.random() * 4 | 0 : G.day) : null }; c.name = type === 'kesumon' ? KESUMON_NAMES[Math.min(3, G.day)] : GUESTS[type].name;
  if (type === 'snake') { c.x = s.x; c.z = -4.95; } c.g.position.set(c.x, 0, c.z); Gfx.scene.add(c.g); s.c = c; G.cs.push(c); emit('door', { c }); return c;
}
const setPat = c => { const ease = G.D.endless ? Math.max(0.55, 1 - G.el / 700) : 1; c.max = c.pat = G.D.pat * GUESTS[c.type].patience * ease * (0.9 + MENU[c.order].need.length * 0.08); c.state = 'wait'; emit('order', { c }); };

function stepGuests(dt) {
  const D = G.D, open = D.endless ? G.lost < 5 : G.time > 0;
  if (!D.boss && open) { G.spawnT -= dt; if (G.spawnT <= 0) { const f = G.st.filter(s => s.seat != null && s.on && !s.c && !s.dirty); if (f.length) { addGuest(rnd(D.guests), rnd(f)); const sp = D.endless ? Math.max(0.5, 1 - G.el / 500) : 1; G.spawnT = D.gap * sp * (0.8 + Math.random() * 0.4) * (waiting().length < 1 ? 0.55 : 1); } else G.spawnT = 1; } }
  for (const c of G.cs) {
    if (c.state === 'in') {
      if (c.type === 'snake') { c.t -= dt; if (c.t < 0) { c.rise = Math.min(1, c.rise + dt * 0.8); if (c.rise === 1) setPat(c); } }
      else { const tx = c.s.x, tz = -4.75, q = Math.abs(c.x - tx) > 0.08; if (q) c.x += Math.sign(tx - c.x) * Math.min(3.6 * dt, Math.abs(tx - c.x)); else { c.z = Math.min(tz, c.z + 2.4 * dt); if (c.z >= tz) setPat(c); } }
    } else if (c.state === 'wait') {
      c.pat -= dt; if (c.pat <= 0) { G.combo = 0; G.lost++; G.money = Math.max(0, G.money - 200); emit('angry', { c }); if (c.type === 'snake') { spit(c); setPat(c); c.pat = c.max *= 0.75; } else { c.state = 'out'; c.mad = 1; c.s.c = null; } }
    } else if (c.state === 'eat') { c.t -= dt; if (c.t <= 0) { c.s.bowl = null; c.s.dirty = 1; if (c.type === 'snake' && --c.left > 0) { c.order = pickMenu(); setPat(c); } else { c.state = 'out'; c.s.c = null; } } }
    else { if (c.type === 'snake') { c.rise -= dt * 0.7; if (c.rise < -0.3) c.gone = 1; } else if (c.z > -6.1) c.z -= 2.6 * dt; else { c.x -= 4 * dt; if (c.x < -8.6) c.gone = 1; } }
  }
  G.cs = G.cs.filter(c => { if (c.gone) Gfx.scene.remove(c.g); return !c.gone; });
}
function spit(c) { for (let i = 0; i < 2; i++) { const q = { x: clamp(c.s.x + (Math.random() - 0.5) * 6, -5.4, 5.4), z: -2 + Math.random() * 1.6, r: 1, t: 16 }; q.m = mesh(new T.CircleGeometry(1, 24), new T.MeshStandardMaterial({ color: lin('#7bd13a'), emissive: lin('#3f8a12'), emissiveIntensity: 0.5, transparent: true, opacity: 0.8, roughness: 0.1 }), q.x, 0.03, q.z, false); q.m.rotation.x = -Math.PI / 2; Gfx.scene.add(q.m); G.pools.push(q); } emit('poison', {}); }

// ---- 移動と当たり ----
function collide(o, r) {
  for (const s of G.st) { const hx = s.w / 2 + r, hz = s.d / 2 + r, dx = o.x - s.x, dz = o.z - s.z; if (Math.abs(dx) < hx && Math.abs(dz) < hz) { const px = hx - Math.abs(dx), pz = hz - Math.abs(dz); if (px < pz) o.x += Math.sign(dx || 1) * px; else o.z += Math.sign(dz || 1) * pz; } }
  o.x = clamp(o.x, -6, 6); o.z = clamp(o.z, -2.4, 2.8);
}
const edge = (p, s) => { const dx = Math.max(0, Math.abs(p.x - s.x) - s.w / 2), dz = Math.max(0, Math.abs(p.z - s.z) - s.d / 2); return Math.hypot(dx, dz); };
function target(p) { // 向いている方向で一番近い台
  const fx = Math.sin(p.rot), fz = Math.cos(p.rot); let b = null, bs = 1e9;
  for (const s of G.st) { if (!s.on || edge(p, s) > 0.95) continue; const cx = clamp(p.x, s.x - s.w / 2 + 0.1, s.x + s.w / 2 - 0.1), cz = clamp(p.z, s.z - s.d / 2 + 0.1, s.z + s.d / 2 - 0.1), dx = cx - p.x, dz = cz - p.z, l = Math.hypot(dx, dz) || 1, face = (dx * fx + dz * fz) / l; if (face < 0.25) continue; let v = l - face * 0.9 + Math.hypot(s.x - p.x - fx * 0.9, s.z - p.z - fz * 0.9) * 0.4; const a = optA(p, s); if (!(a && a.f) && !optB(p, s)) v += 0.35; if (v < bs) { bs = v; b = s; } } return b;
}
function useA(p) { if (!p.tgt) return; const a = optA(p, p.tgt); if (a && a.f) { const h = p.hold; a.f(); emit(p.hold && !h ? 'pick' : 'put', { p }); } else if (a) emit('no', { l: a.l, p }); }
function doWork(p, s, dt) {
  p.work = 0.12; if (s.type === 'board') { const a = s.item, o = a.p; a.p += dt / CHOP; if ((o * 6 | 0) !== (a.p * 6 | 0)) emit('chop', { s }); if (a.p >= 1) { s.item = { k: a.k === 'meat' ? 'chashu' : 'negi', n: 3 }; emit('done', { s }); } }
  else { const o = s.prog; s.prog += dt / WASH; if ((o * 4 | 0) !== (s.prog * 4 | 0)) emit('wash', { s }); if (s.prog >= 1) { s.prog = 0; s.dirty--; G.clean++; emit('done', { s }); } }
}
function swing(p) { if (p.swing > 0) return false; const r = G.raids.find(r => r.state !== 'down' && Math.hypot(r.x - p.x, r.z - p.z) < 1.7); if (!r) return false; p.swing = 1; p.rot = Math.atan2(r.x - p.x, r.z - p.z); hitRaid(r, p); return true; }
function hitRaid(r, p) { r.hp--; r.stun = 0.45; emit('bonk', { r }); const l = Math.hypot(r.x - p.x, r.z - p.z) || 1; r.x += (r.x - p.x) / l * 0.5; r.z += (r.z - p.z) / l * 0.5; if (r.x < 6) collide(r, 0.35); if (r.hp <= 0) { r.state = 'down'; r.t = 1.1; r.cling = null; G.money += 200; if (r.hold) { if (!p.hold) p.hold = r.hold; else { const t = of('table').find(t => !t.item); if (t) t.item = r.hold; else backBowl(r.hold); } r.hold = null; } emit('ko', { r }); } }
const backBowl = h => { if (h && h.k === 'bowl') of('sink')[0].dirty = (of('sink')[0].dirty || 0) + 1; if (h && h.k === 'dirty') of('sink')[0].dirty = (of('sink')[0].dirty || 0) + h.n; };

function move(p, mx, mz, dt) {
  const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } let v = p.ai ? 4.3 : 5; if (G.pools.some(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r)) v *= 0.45; if (G.raids.some(r => r.cling === p)) v *= 0.45; if (p.dash > 0) { v *= 2.3; if (l < 0.1) { mx = Math.sin(p.rot); mz = Math.cos(p.rot); } }
  const ox = p.x, oz = p.z; p.x += mx * v * dt; p.z += mz * v * dt; if (l > 0.15) { const a = Math.atan2(mx, mz); let d = (a - p.rot + Math.PI * 3) % (Math.PI * 2) - Math.PI; p.rot += d * Math.min(1, dt * 16); }
  const o = G.pl.find(q => q !== p), dx = p.x - o.x, dz = p.z - o.z, dd = Math.hypot(dx, dz); if (dd < 0.62 && dd > 0.001) { const k = (0.62 - dd) * (p.ai ? 0.25 : 0.5); p.x += dx / dd * k; p.z += dz / dd * k; }
  collide(p, R); p.spd = Math.hypot(p.x - ox, p.z - oz) / dt;
}

// ---- 経路 ----
function pathTo(p, ok) {
  const N = G.nx, near = (x, z) => { let b = 0, bd = 1e9; for (let k = 0; k < G.block.length; k++) if (!G.block[k]) { const d = (G.gx(k % N) - x) ** 2 + (G.gz(k / N | 0) - z) ** 2; if (d < bd) { bd = d; b = k; } } return b; };
  const s = near(p.x, p.z), prev = new Int32Array(G.block.length).fill(-2), q = [s]; prev[s] = -1; for (let h = 0; h < q.length; h++) { const k = q[h], i = k % N, j = k / N | 0; if (ok(G.gx(i), G.gz(j))) { const out = []; for (let c = k; c !== -1; c = prev[c]) out.push([G.gx(c % N), G.gz(c / N | 0)]); return out.reverse(); }
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = i + a, y = j + b, n = y * N + x; if (x < 0 || y < 0 || x >= N || y >= G.nz || G.block[n] || prev[n] !== -2) continue; if (a && b && (G.block[j * N + x] || G.block[y * N + i])) continue; prev[n] = k; q.push(n); } } return null;
}
const standAt = (s, m = 0) => { const lx = s.w / 2 - 0.25 + m / 2, lz = s.d / 2 - 0.25 + m / 2; return (x, z) => { const dx = Math.abs(x - s.x), dz = Math.abs(z - s.z); return dx <= lx && dz < s.d / 2 + 0.72 + m || dz <= lz && dx < s.w / 2 + 0.72 + m; }; };
function follow(o, dt, v) { while (o.path && o.path.length && Math.hypot(o.path[0][0] - o.x, o.path[0][1] - o.z) < (o.path.length > 1 ? 0.2 : 0.1)) o.path.shift(); if (!o.path || !o.path.length) return null; const [x, z] = o.path[0], l = Math.hypot(x - o.x, z - o.z); return [(x - o.x) / l, (z - o.z) / l]; }

// ---- 相棒AI。hall:配膳・皿洗い・仕込み、cook:調理もする ----
function plan(p) {
  const h = p.hold, mate = G.pl.find(q => q !== p), busy = s => mate.ai && mate.task && mate.task.s === s, T = (s, b) => s ? { s, b } : null, near = l => l.filter(s => s && !busy(s)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  const W = waiting().sort((a, b) => a.pat - b.pat), sink = of('sink')[0], seats = G.st.filter(s => s.dirty && s.type === 'seat'), free = near(of('table').filter(s => !s.item)), boards = of('board');
  const taken = b => (mate.hold && mate.hold.k === 'bowl' ? 1 : 0);
  if (h && h.k === 'bowl') { const c = W.find(c => same(h, MENU[c.order].need)); if (c) return T(c.s); }
  if (h && h.k === 'dirty') { const m = seats.length && h.n < 4 ? near(seats) : null; return T(m && Math.abs(m.x - p.x) < 4 ? m : sink); }
  if (h && (h.k === 'meat' || h.k === 'negiRaw')) return T(near(boards.filter(s => !s.item)) || free || of('trash')[0]);
  if (h && h.k === 'over') return T(of('trash')[0]);
  const wantIng = k => W.some(c => MENU[c.order].need.includes(k)) || (G.D.menu.some(m => MENU[m].need.includes(k)) && G.el > 4), prepared = k => boards.some(s => s.item && (s.item.k === k || s.item.k === ING[k].box));
  const prep = () => { const cut = near(boards.filter(s => s.item && !s.item.n)); if (cut) return T(cut, 1); for (const k of ['chashu', 'negi']) if (wantIng(k) && !prepared(k) && boards.some(s => !s.item)) return T(of(ING[k].box)[0]); };
  if (p.ai === 'hall') {
    if (h) return T(h.k === 'bowl' && !h.has.length ? of('bowls')[0] : free || of('trash')[0]);
    const tb = near(of('table').filter(s => s.item && s.item.k === 'bowl' && W.some(c => same(s.item, MENU[c.order].need)))); if (tb) return T(tb);
    if (G.clean < 2 && sink.dirty) return T(sink, 1); if (seats.length > 1 || seats.length && G.clean < 4) return T(near(seats)); const q = prep(); if (q) return q; if (seats.length) return T(near(seats)); if (sink.dirty) return T(sink, 1); const dt = near(of('table').filter(s => s.item && s.item.k === 'dirty')); return T(dt);
  }
  const boil = of('boil'), inPot = boil.filter(s => ['cook', 'ready'].includes(boilSt(s))).length;
  if (h && h.k === 'raw') return T(near(boil.filter(s => !s.item)) || free || of('trash')[0]);
  if (h && h.k !== 'bowl') return T(free || of('trash')[0]);
  if (h) { const o = W.filter(c => fits(h, MENU[c.order].need)).sort((a, b) => a.pat - b.pat)[0]; if (!o) return h.has.length > 2 ? T(free || of('trash')[0]) : !has(h, 'soup') ? T(of('soup')[0]) : null; const nd = MENU[o.order].need;
    if (!has(h, 'soup')) return T(of('soup')[0]); if (!has(h, 'noodle')) { const r = near(boil.filter(s => boilSt(s) === 'ready')); if (r) return T(r); return inPot ? null : T(free); }
    for (const k of nd) if (!has(h, k)) { if (k === 'egg') return T(of('egg')[0]); const b = boards.find(s => s.item && s.item.k === k && s.item.n); if (b) return T(b); return prepared(k) && mate.ai ? null : T(free); } return null; }
  const over = near(boil.filter(s => boilSt(s) === 'over')); if (over) return T(over);
  if (inPot < Math.min(3, W.length + 1) && boil.some(s => !s.item)) return T(of('noodle')[0]);
  const tb = of('table').find(s => s.item && s.item.k === 'bowl' && W.some(c => fits(s.item, MENU[c.order].need) && MENU[c.order].need.every(k => has(s.item, k) || k === 'egg' || boards.some(b => b.item && b.item.k === k && b.item.n)))); if (tb) return T(tb);
  if (W.length && inPot && G.clean) return T(of('bowls')[0]); const q = prep(); if (q) return q; if (sink.dirty) return T(sink, 1); return seats.length ? T(near(seats)) : null;
}
function stepAI(p, dt) {
  p.think -= dt; p.wait = Math.max(0, (p.wait || 0) - dt); const cl = G.raids.find(r => r.state !== 'down' && Math.hypot(r.x - p.x, r.z - p.z) < 1.6); if (cl && G.mode === 'demo' && Math.random() < dt * 3) swing(p);
  const old = p.task; if (p.think <= 0) { p.think = 0.22; const n = plan(p); if (!n || !old || n.s !== old.s || n.b !== old.b) { p.task = n; p.path = n ? pathTo(p, standAt(n.s)) : null; } }
  const k = p.task; if (!k) return move(p, 0, 0, dt); if (standAt(k.s, 0.3)(p.x, p.z) && !(p.path && p.path.length > 2)) { p.rot = Math.atan2(k.s.x - p.x, k.s.z - p.z); move(p, 0, 0, dt); if (p.wait > 0) return; if (k.b) { if (optB(p, k.s)) doWork(p, k.s, dt * 0.85); else p.think = 0; return; } const a = optA(p, k.s); if (a && a.f) { a.f(); emit('put', { p, q: 1 }); p.wait = 0.22; } p.task = null; p.think = 0; return; }
  const d = follow(p, dt); if (d) { p.stuck = p.spd < 0.4 ? (p.stuck || 0) + dt : 0; if (p.stuck > 0.5) { p.stuck = 0; p.path = pathTo(p, standAt(k.s)); } move(p, d[0], d[1], dt); } else { p.path = pathTo(p, standAt(k.s)); move(p, 0, 0, dt); }
}

// ---- クローン ----
function stepRaids(dt) {
  if (G.D.raid && (G.D.endless || G.D.boss ? !G.over : G.time > 8)) { G.raidT -= dt; if (G.raidT <= 0) { G.raidT = G.D.raid * (0.8 + Math.random() * 0.4); if (G.raids.length < 2) { const rig = Rig.make('kesuji', '#9fd18a'); rig.head = 1.55; const r = { id: G.id++, x: 8.4, z: -1.7, rot: -1.57, hp: 2, state: 'in', rig, hold: null, t: 0, stun: 0, spd: 0 }; Gfx.scene.add(rig.g); G.raids.push(r); emit('raid', { r }); } } }
  const messi = G.pl[1];
  for (const r of G.raids) {
    r.t -= dt; r.spd = 0; if (r.state === 'down') { if (r.t <= 0) r.gone = 1; continue; } if (r.stun > 0) { r.stun -= dt; continue; }
    const go = (x, z, v) => { const l = Math.hypot(x - r.x, z - r.z); if (l < 0.12) return true; r.x += (x - r.x) / l * v * dt; r.z += (z - r.z) / l * v * dt; r.rot = Math.atan2(x - r.x, z - r.z); r.spd = v; return false; };
    if (r.state === 'in') { if (go(5.7, -1.7, 2.2)) r.state = 'seek'; }
    else if (r.state === 'seek') { const tb = of('table').filter(s => s.item && s.item.k !== 'dirty'); r.re = (r.re || 0) - dt; if (r.re <= 0) { r.re = 0.4; r.goal = tb.sort((a, b) => edge(r, a) - edge(r, b))[0] || null; r.path = pathTo(r, r.goal ? standAt(r.goal) : (x, z) => Math.hypot(x - messi.x, z - messi.z) < 0.6); } if (r.goal && r.goal.item && edge(r, r.goal) < 0.62) { r.hold = r.goal.item; r.goal.item = null; r.state = 'flee'; r.path = pathTo(r, (x, z) => Math.hypot(x - 5.6, z + 1.7) < 0.4); emit('steal', { r }); } else if (!r.goal && Math.hypot(messi.x - r.x, messi.z - r.z) < 0.85) { r.state = 'cling'; r.cling = messi; r.t = 7; emit('cling', { r }); } else { const d = follow(r); if (d) go(r.x + d[0], r.z + d[1], 2.0); } }
    else if (r.state === 'cling') { const a = messi.rot + Math.PI; r.x += (messi.x + Math.sin(a) * 0.5 - r.x) * Math.min(1, dt * 10); r.z += (messi.z + Math.cos(a) * 0.5 - r.z) * Math.min(1, dt * 10); r.rot = messi.rot; r.spd = messi.spd * 0.6; if (r.t <= 0) { r.cling = null; r.state = 'flee'; r.path = pathTo(r, (x, z) => Math.hypot(x - 5.6, z + 1.7) < 0.4); } }
    else { const d = follow(r); if (d) go(r.x + d[0], r.z + d[1], 2.5); else if (go(8.6, -1.7, 2.6)) { r.gone = 1; if (r.hold) { backBowl(r.hold); emit('lost', { r }); } } }
  }
  G.raids = G.raids.filter(r => { if (r.gone) Gfx.scene.remove(r.rig.g); return !r.gone; });
}

G.step = (dt, inp) => {
  G.t += dt; if (G.over) return; const D = G.D; G.el += dt; if (!D.endless) G.time = Math.max(0, G.time - dt);
  for (const s of G.st) if (s.type === 'boil' && s.item) { const a = boilSt(s); s.item.t += dt; const b = boilSt(s); if (a !== b) emit(b === 'ready' ? 'ready' : 'overcook', { s }); }
  G.pl.forEach((p, i) => {
    p.work = Math.max(0, p.work - dt); p.swing = Math.max(0, p.swing - dt * 3.4); p.dash = Math.max(0, p.dash - dt); p.cd = Math.max(0, p.cd - dt); if (p.ai) return stepAI(p, dt); const q = inp[i] || {};
    p.tgt = target(p); if (q.a) useA(p); if (q.b && !swing(p) && !(p.tgt && optB(p, p.tgt)) && p.cd <= 0 && Math.hypot(q.x, q.z) > 0.2) { p.dash = 0.17; p.cd = 0.75; emit('dash', { p }); }
    if (q.bh && p.tgt && optB(p, p.tgt) && Math.hypot(q.x, q.z) < 0.3) doWork(p, p.tgt, dt); move(p, q.x || 0, q.z || 0, dt); p.tgt = target(p);
  });
  stepGuests(dt); stepRaids(dt); G.pools = G.pools.filter(q => { q.t -= dt; q.m.scale.setScalar(Math.min(1, q.t / 2)); if (q.t <= 0) Gfx.scene.remove(q.m); return q.t > 0; });
  if (D.endless ? G.lost >= 5 : D.boss ? !G.cs.length || G.time <= 0 : G.time <= 0 && !G.cs.length) { G.over = 1; if (D.boss) { G.full = !G.cs.length; if (G.full) G.money += Math.round(G.time) * 20; } emit('close', {}); }
};
G.stars = () => { const n = G.D.goals.filter(g => G.money >= g).length; return G.D.boss ? (G.full ? Math.max(1, n) : 0) : n; };
