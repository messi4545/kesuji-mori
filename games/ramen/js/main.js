// 入力、画面、ループ
const $ = i => document.getElementById(i), show = (i, v) => { $(i).hidden = !v; };
const SVG = (b) => `<svg viewBox="0 0 24 24">${b}</svg>`;
const ICON = {
  soup: SVG('<path d="M2 11h20a10 9 0 0 1-20 0z" fill="#d63a22"/><path d="M3 11h18v-1a9 3 0 0 0-18 0z" fill="#c9771f"/>'),
  noodle: SVG('<g fill="none" stroke="#e0ac2f" stroke-width="2.6" stroke-linecap="round"><path d="M4 7c4-4 12 4 16 0M4 12c4-4 12 4 16 0M4 17c4-4 12 4 16 0"/></g>'),
  chashu: SVG('<circle cx="12" cy="12" r="10" fill="#8d4430"/><circle cx="12" cy="12" r="8" fill="#eaa38d"/><path d="M12 12c0-3 5-2 4 1s-7 3-7-1 6-6 9-3" fill="none" stroke="#fff" stroke-width="1.9"/>'),
  negi: SVG('<g fill="#eaf6cf" stroke="#4e9a35" stroke-width="2.4"><circle cx="8" cy="8" r="4.4"/><circle cx="16.5" cy="10" r="4.4"/><circle cx="10" cy="17" r="4.4"/></g>'),
  egg: SVG('<ellipse cx="12" cy="12" rx="8.4" ry="10.4" fill="#fff" stroke="#c99a63" stroke-width="2"/><circle cx="12" cy="13" r="4.8" fill="#f28a1c"/>'),
  star: f => SVG(`<path d="M12 1.6l3.1 6.6 7.2.9-5.3 5 1.4 7.2L12 17.8l-6.4 3.5L7 14.1l-5.3-5 7.2-.9z" fill="${f ? '#f0a51e' : '#dccba0'}"/>`)
};
let save = { stars: [], best: 0 }; try { save = { ...save, ...JSON.parse(localStorage.getItem('kesuji-ramen') || '{}') }; } catch (e) {}
const keep = () => { try { localStorage.setItem('kesuji-ramen', JSON.stringify(save)); } catch (e) {} };
let mode = '2p', isTouch = matchMedia('(pointer:coarse)').matches, dance = 0, ending = false, lastDay = 0;

// ---- 入力 ----
const keys = {}, press = {}, KEY = [{ u: 'KeyW', d: 'KeyS', l: 'KeyA', r: 'KeyD', a: 'KeyF', b: 'KeyG' }, { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight', a: 'KeyK', b: 'KeyL' }];
addEventListener('keydown', e => { if (/^(Arrow|Space)/.test(e.code) && G.state === 'play') e.preventDefault(); if (e.repeat) return; keys[e.code] = 1; press[e.code] = 1; if ((e.code === 'Escape' || e.code === 'KeyP') && (G.state === 'play' || G.state === 'pause')) setPause(G.state === 'play'); });
addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; if (G.state === 'play') setPause(true); });
const tch = { x: 0, z: 0, a: 0, b: 0, bh: 0 }, padOld = [{}, {}];
{ const s = $('stick'), k = s.firstElementChild; let id = null; const mv = e => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } tch.x = l < 0.2 ? 0 : x; tch.z = l < 0.2 ? 0 : y; k.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
  s.onpointerdown = e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }; s.onpointermove = e => { if (e.pointerId === id) mv(e); }; s.onpointerup = s.onpointercancel = () => { id = null; tch.x = tch.z = 0; k.style.transform = ''; };
  $('ta').onpointerdown = e => { e.preventDefault(); tch.a = 1; }; $('tb').onpointerdown = e => { e.preventDefault(); $('tb').setPointerCapture(e.pointerId); tch.b = tch.bh = 1; }; $('tb').onpointerup = $('tb').onpointercancel = () => { tch.bh = 0; }; }
addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !isTouch) { isTouch = true; if (G.state === 'play') show('touch', mode !== '2p'); } }, true);
function readInput() {
  const one = i => { const K = KEY[i]; return { x: (keys[K.r] ? 1 : 0) - (keys[K.l] ? 1 : 0), z: (keys[K.d] ? 1 : 0) - (keys[K.u] ? 1 : 0), a: press[K.a], b: press[K.b], bh: keys[K.b] }; }, mix = (a, b) => ({ x: a.x || b.x, z: a.z || b.z, a: a.a || b.a, b: a.b || b.b, bh: a.bh || b.bh });
  let pads = []; try { pads = [...navigator.getGamepads()].filter(Boolean); } catch (e) {}
  const pad = i => { const g = pads[i]; if (!g) return { x: 0, z: 0 }; const d = n => g.buttons[n] && g.buttons[n].pressed, x = Math.abs(g.axes[0]) > 0.25 ? g.axes[0] : (d(15) ? 1 : 0) - (d(14) ? 1 : 0), z = Math.abs(g.axes[1]) > 0.25 ? g.axes[1] : (d(13) ? 1 : 0) - (d(12) ? 1 : 0), a = d(0), b = d(1) || d(2), o = padOld[i] || (padOld[i] = {}), r = { x, z, a: a && !o.a, b: b && !o.b, bh: b }; o.a = a; o.b = b; return r; };
  let out; if (mode === '2p') out = [mix(one(0), pad(0)), mix(one(1), pad(1))]; else { const s = mix(mix(mix(one(0), one(1)), pad(0)), tch); if (press.Space) s.a = 1; out = mode === '1k' ? [s, {}] : [{}, s]; }
  for (const k in press) delete press[k]; tch.a = tch.b = 0; return out;
}

// ---- 画面切り替え ----
const SCR = ['title', 'days', 'story', 'pause', 'result'];
function go(s) { G.state = s; SCR.forEach(i => show(i, i === s)); const p = s === 'play' || s === 'pause'; show('hud', p); show('combo', false); show('touch', s === 'play' && isTouch && mode !== '2p'); document.querySelectorAll('#world>*').forEach(e => e.remove()); els.clear(); if (s !== 'play') Snd.mode = 0; }
function toTitle() { ending = false; dance = 0; G.start(2, 'demo'); G.mode = 'demo'; go('title'); }
function setPause(v) { if (v) { go('pause'); } else { go('play'); } }
function pickDay() { $('dayList').innerHTML = DAYS.map((d, i) => { const open = i === 0 || save.stars[i - 1] > 0, n = save.stars[i] || 0; return `<button data-d="${i}" ${open ? '' : 'disabled'}><span>${d.endless ? '' : i + 1 + '日目　'}${open ? d.title : '？？？'}</span><span>${d.endless ? (save.best ? yen(save.best) : '') : [1, 2, 3].map(k => ICON.star(n >= k)).join('')}</span></button>`; }).join(''); go('days'); }
const talk = l => l.map(([w, t]) => `<p class="${w === K ? 'k' : w === M ? 'm' : 's'}"><b>${w}</b>${t}</p>`).join('');
const kb = (...k) => k.map(x => `<kbd>${x}</kbd>`).join('');
function story(i) {
  $('story').classList.remove('party');
  lastDay = i; const D = DAYS[i]; $('stTitle').textContent = (D.endless ? '' : `${i + 1}日目　`) + D.title; $('talk').innerHTML = talk(D.talk); $('tip').textContent = D.tip; $('open').textContent = 'のれんを出す';
  const W = '<span>' + kb('W', 'A', 'S', 'D') + '移動 ' + kb('F') + '取る・置く ' + kb('G') + '作業（長押し）・ダッシュ</span>', A = '<span>' + kb('↑', '←', '↓', '→') + '移動 ' + kb('K') + '取る・置く ' + kb('L') + '作業（長押し）・ダッシュ</span>';
  $('how').innerHTML = mode === '2p' ? `<span><b>${K}</b> ${W}</span><span><b>${M}</b> ${A}</span>` : isTouch ? '左のスティックで移動、右のボタンで取る・置くと作業（長押し）' : W + A; go('story');
}
$('modes').onclick = e => { const b = e.target.closest('button'); if (!b) return; Snd.init(); mode = b.dataset.m; pickDay(); };
$('dayList').onclick = e => { const b = e.target.closest('button'); if (b) story(+b.dataset.d); };
$('open').onclick = () => { if (ending) { toTitle(); return; } Snd.init(); G.start(lastDay, mode); go('play'); Snd.voice('game_start'); news(DAYS[lastDay].title + '　開店！', 1); if (mode === '2p' && isTouch) news('ふたりプレイはキーボードかゲームパッドで', 1); };
$('pauseB').onclick = () => setPause(true); $('resume').onclick = () => setPause(false); $('again').onclick = $('retry').onclick = () => story(G.day);
$('mute').onclick = () => { Snd.mute(!Snd.muted); $('mute').textContent = Snd.muted ? '音を出す' : '音を消す'; };
document.querySelectorAll('[data-back]').forEach(b => { b.onclick = toTitle; });
$('next').onclick = () => { if (G.D.boss) { ending = true; $('stTitle').textContent = '閉店後'; $('talk').innerHTML = talk(ENDING); $('how').innerHTML = ''; $('tip').textContent = '「無限営業」ができるようになりました。'; $('open').textContent = 'のれんをしまう'; go('story'); $('story').classList.add('party'); } else story(Math.min(G.day + 1, 5)); };
function result() {
  const n = G.stars(), D = G.D, i = G.day; save.stars[i] = Math.max(save.stars[i] || 0, n); if (D.endless) save.best = Math.max(save.best, G.money); keep(); dance = n > 0 || D.endless ? 1 : 0;
  $('rTitle').textContent = D.endless ? '本日はここまで' : D.boss ? (G.full ? '蛇けすじー、満腹！' : '蛇けすじーが暴れだした…') : n ? '本日の営業、終了！' : '赤字です…'; $('rStars').innerHTML = [1, 2, 3].map(k => ICON.star(n >= k)).join(''); $('rMoney').textContent = yen(G.money);
  const nx = D.goals[n]; $('rList').innerHTML = [['出した杯数', G.served + '杯'], ['最大コンボ', G.best], ['怒らせた客', G.lost + '人'], ...(nx && !(D.boss && !n) ? [['次の星まで', yen(nx - G.money)]] : []), ...(D.endless ? [['最高記録', yen(save.best)]] : [])].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  go('result'); $('result').classList.toggle('party', !!dance); show('next', n > 0 && !D.endless); $('next').textContent = D.boss ? '閉店後の店内へ' : '次の日へ'; Snd.play(n ? 'win' : 'lose');
}

// ---- 3D上のラベル ----
const els = new Map();
function el(id, cls, x, y, z, html) { let e = els.get(id); if (!e) { e = { d: document.createElement('div') }; $('world').appendChild(e.d); els.set(id, e); } e.live = 1; if (e.c !== cls) e.d.className = e.c = cls; if (html !== undefined && e.h !== html) e.d.innerHTML = e.h = html; let [a, b] = Gfx.proj(x, y, z); if (cls.startsWith('tk')) b = Math.max(b, innerWidth > 760 && innerHeight > 480 ? 142 : 116); e.d.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px)`; return e.d; }
const floats = [];
const float = (x, y, z, h, cls = 'fl', life = 1.3) => floats.push({ id: 'f' + G.id++, x, y, z, h, cls, t: 0, life });
function news(t, calm) { const p = document.createElement('p'); p.textContent = t; if (calm) p.className = 'calm'; $('news').appendChild(p); while ($('news').children.length > 2) $('news').firstChild.remove(); setTimeout(() => p.remove(), 2400); }

function events() {
  const live = G.state === 'play', P = n => live && Snd.play(n);
  for (const e of G.ev.splice(0)) switch (e.k) {
    case 'pick': P('pick'); break; case 'put': if (!e.q) P('put'); break; case 'no': P('no'); break; case 'soup': P('soup'); break; case 'drop': P('drop'); Gfx.puff(e.s.x, 1.4, e.s.z, { a: 0.5 }); break;
    case 'drain': P('drain'); if (live && e.perfect) float(e.s.x + 0.6, 2.2, e.s.z, '完璧な湯切り！'); for (let i = 0; i < 4; i++) Gfx.puff(e.s.x, 1.5, e.s.z, { a: 0.5 }); break;
    case 'chop': P('chop'); break; case 'wash': P('wash'); Gfx.puff(e.s.x, 1.2, e.s.z, { c: '#bfe9ff', k: 0.3, a: 0.6 }); break; case 'done': P('done'); break; case 'ready': P('ready'); break; case 'overcook': if (live && !G.seenOver) { G.seenOver = 1; news('麺がのびた！ 出してゴミ箱へ'); } break;
    case 'door': P('door'); if (live && e.c.type === 'kesumon' && !G['m' + G.day]) { G['m' + G.day] = 1; news(e.c.name + ' ご来店', 1); } break;
    case 'serve': P('coin'); if (live) float(e.s.x, 2.6, -3.6, `+${yen(e.got)}${e.combo > 1 ? `<small>${e.combo}コンボ</small>` : ''}`); break;
    case 'say': if (live) float(e.c.x, e.c.g.userData.top + 0.2, e.c.z, e.l, 'sa' + (e.c.type === 'snake' ? ' g' : ''), 2.2); break;
    case 'angry': P('angry'); if (live) float(e.c.x, 2.6, e.c.z, 'もういい！<small>-¥200</small>'); break;
    case 'raid': P('raid'); if (live) news('裏口からクローンけすじー！'); break; case 'steal': if (live) { P('no'); news('丼を持っていかれる！ おたまで止めて！'); } break; case 'lost': if (live) news('持っていかれた…', 1); break;
    case 'cling': if (live) { float(e.r.x, 2.6, e.r.z, 'めっし……', 'sa g', 2.4); news(mode === '1k' ? 'めっしに抱きついた！ おたまで助けて！' : 'めっしに抱きついた！'); } break;
    case 'bonk': P('bonk'); if (live) { Snd.voice('kesuji_damage', 0.7); float(e.r.x, 2.3, e.r.z, 'ポコッ'); } break; case 'ko': if (live) float(e.r.x, 2.9, e.r.z, '+¥200<small>迷惑料</small>'); break; case 'poison': P('poison'); if (live) news('蛇けすじーが毒を吐いた！ 踏むと遅くなる'); break;
    case 'dash': P('dash'); Gfx.puff(e.p.x, 0.2, e.p.z, { k: 0.4, up: 0.2 }); break;
    case 'close': if (live) { news('閉店！', 1); setTimeout(() => { if (G.state === 'play') result(); }, 1300); } else if (G.state === 'title') G.start(1 + Math.random() * 3 | 0, 'demo'); break;
  }
}

function overlay(dt) {
  for (const e of els.values()) e.live = 0;
  if (G.state === 'play') {
    for (const c of G.cs) if (c.state === 'wait') { const m = MENU[c.order], f = clamp(c.pat / c.max, 0, 1), e = el('c' + c.id, 'tk' + (f < 0.25 ? ' hot' : ''), c.x, c.type === 'snake' ? 1.2 : c.g.userData.top, c.type === 'snake' ? -3.4 : c.z, `<b>${m.name.replace('けすじー', '')}</b><div>${m.need.map(k => ICON[k]).join('') || '具なし'}</div>${c.left ? `<b>あと${c.left}杯</b>` : ''}<u><i></i></u>`), i = e.querySelector('i'); i.style.transform = `scaleX(${f})`; i.style.background = f > 0.5 ? '#4aa84a' : f > 0.25 ? '#e79a1e' : '#d63a22'; }
    for (const s of G.st) { let v = null, k = ''; if (s.type === 'boil' && s.item) { const q = boilSt(s), t = s.item.t; v = q === 'cook' ? t / BOIL : q === 'ready' ? 1 - (t - BOIL) / READY : 1; k = q === 'cook' ? '' : q === 'over' ? ' bad' : t < BOIL + PERFECT ? ' ok pf' : ' ok'; } else if (s.type === 'board' && s.item && s.item.p > 0) v = s.item.p; else if (s.type === 'sink' && s.dirty) v = s.prog; if (v !== null) el('g' + s.id, 'ga' + k, s.x, 1.95, s.z, '<i></i>').firstChild.style.transform = `scaleX(${clamp(v, 0, 1)})`; }
    const sk = of('sink')[0]; if (sk.dirty) el('sk', 'pr', sk.x, 2.5, sk.z, `洗い物 ${sk.dirty}`); const bw = of('bowls')[0]; if (!G.clean) el('bw', 'pr no', bw.x, 1.7, bw.z, '丼切れ');
    G.pl.forEach((p, i) => {
      el('n' + i, 'nm p' + i, p.x, 2.75, p.z, (i ? M : K) + (p.hold && p.hold.k === 'bowl' && p.hold.has.length ? `<span>${p.hold.has.map(k => ICON[k]).join('')}</span>` : '')); if (p.ai || !p.tgt) return; const a = optA(p, p.tgt), b = optB(p, p.tgt), l = b && !(a && a.f) ? b : a; if (!l) return; const kc = isTouch && mode !== '2p' ? '' : `<kbd>${b && !(a && a.f) ? KEY[mode === '2p' ? i : 0].b.slice(3) : KEY[mode === '2p' ? i : 0].a.slice(3)}</kbd>`; el('p' + i, `pr p${i}${l.no ? ' no' : ''}`, p.tgt.x, 1.35, p.tgt.z + (p.tgt.type === 'seat' ? 0.7 : 0.2), (l.no ? '' : kc) + l.l);
    });
    $('money').textContent = yen(G.money); const g = G.D.goals, mx = g[2] * 1.05; $('goal').firstElementChild.style.width = Math.min(100, G.money / mx * 100) + '%'; [...$('goal').querySelectorAll('s')].forEach((s, i) => { s.style.left = g[i] / mx * 100 + '%'; s.style.background = G.money >= g[i] ? '#ffcf5a' : '#fff'; });
    const t = Math.ceil(G.time), hot = G.D.endless ? G.lost > 2 : t <= 30; $('clock').textContent = G.D.endless ? `怒 ${G.lost}/5` : t ? `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}` : '閉店'; $('clock').className = hot ? 'hot' : ''; $('day').textContent = (G.D.endless ? '' : G.day + 1 + '日目　') + G.D.title; show('combo', G.combo > 1); $('combo').textContent = G.combo + 'コンボ'; Snd.mode = G.over ? 0 : G.D.boss ? 3 : hot ? 2 : 1;
  }
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; if (f.t > f.life || G.state !== 'play') { floats.splice(i, 1); continue; } el(f.id, f.cls, f.x, f.y + (f.cls === 'fl' ? f.t * 0.6 : 0), f.z, f.h).style.opacity = Math.min(1, (f.life - f.t) * 3); }
  for (const [k, e] of els) if (!e.live) { e.d.remove(); els.delete(k); }
}

function draw(dt) {
  const t = G.t, res = G.state === 'result' || ending, party = res && dance, wide = innerWidth > innerHeight * 1.3, wz = G.state === 'title' ? -2.6 : party ? -1.4 : -0.75, wx = party && wide ? 1.7 : 0, wk = party ? 0.5 : 1, ck = Math.min(1, dt * 5); if (Math.abs(Gfx.lz - wz) + Math.abs(Gfx.lx - wx) + Math.abs(Gfx.lk - wk) > 0.004) Gfx.aimCam(Gfx.lz + (wz - Gfx.lz) * ck, Gfx.lx + (wx - Gfx.lx) * ck, Gfx.lk + (wk - Gfx.lk) * ck);
  G.pl.forEach((p, i) => { if (res && dance) { p.x += ((i ? 0.75 : -0.95) - p.x) * Math.min(1, dt * 4); p.z += (-1.3 - p.z) * Math.min(1, dt * 4); p.rot += (0 - p.rot) * Math.min(1, dt * 6); } p.rig.g.position.set(p.x, 0, p.z); p.rig.g.rotation.y = p.rot; const still = G.state === 'pause'; Rig.tick(p.rig, still ? 0 : dt, { speed: res || still ? 0 : p.spd, carry: !!p.hold && !res, work: p.work > 0, swing: p.swing, dance: res && dance }); Gfx.hold(p.rig.hand, res ? null : p.hold); if (p.ring) p.ring.visible = !p.ai && G.state === 'play'; });
  for (const r of G.raids) { r.rig.g.position.set(r.x, 0, r.z); r.rig.g.rotation.set(r.state === 'down' ? -1.5 * Math.min(1, (1.1 - r.t) * 3.5) : 0, r.rot, r.stun > 0 ? Math.sin(t * 50) * 0.12 : 0, 'YXZ'); Rig.tick(r.rig, dt, { speed: r.spd, carry: !!r.hold, reach: !r.hold }); Gfx.hold(r.rig.hand, r.hold); }
  for (const c of G.cs) { c.g.position.x = c.x; c.g.position.z = c.z; Guest.tick(c, t, dt); }
  for (const s of G.st) {
    if (s.type === 'boil') { const q = boilSt(s); s.nest.visible = q !== 'none'; s.water.material = q === 'over' ? mat('#8d8a6d') : mat('#9fd3e0', { roughness: 0.15 }); if (q !== 'none') { s.nest.rotation.y = t * 1.5; s.nest.position.y = 1.27 + Math.sin(t * 9) * 0.015; if (Math.random() < dt * 5) Gfx.puff(s.x, 1.35, s.z); } }
    else if (s.type === 'soup') { if (Math.random() < dt * 4) Gfx.puff(s.x, 1.6, s.z); } else if (s.type === 'bowls') s.stack.forEach((b, i) => { b.visible = i < G.clean; });
    else if (s.type === 'seat') { Gfx.hold(s.anchor, s.bowl || (s.dirty ? { k: 'dirty', n: 1 } : null)); s.g.children[2].visible = s.g.children[3].visible = s.on && !G.D.boss; } else if (s.type === 'sink') Gfx.hold(s.anchor, s.dirty ? { k: 'dirty', n: Math.min(4, s.dirty) } : null);
    else if (s.type === 'board') { Gfx.hold(s.anchor, s.item ? { k: s.item.k, n: s.item.n } : null); const w = G.pl.some(p => p.work > 0 && edge(p, s) < 0.95); s.knife.position.y = w ? 1.2 + Math.abs(Math.sin(t * 16)) * 0.16 : 1.06; s.knife.position.x = w ? -0.15 + (s.item && s.item.p || 0) * 0.35 : 0.25; s.knife.position.z = w ? 0 : 0.3; s.knife.rotation.y = w ? Math.PI / 2 : 0; }
    else if (s.type === 'table') Gfx.hold(s.anchor, s.item);
  }
  G.pl.forEach((p, i) => { const m = p.mark, on = G.state === 'play' && !p.ai && p.tgt; m.visible = !!on; if (on) { m.position.set(p.tgt.x, p.tgt.top + 0.03, p.tgt.z); m.scale.set(p.tgt.w, 1, p.tgt.d); } });
  Gfx.tickFx(dt, t); Gfx.r.render(Gfx.scene, Gfx.cam);
}

let last = 0, slow = 0, frames = 0;
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = Math.min(0.05, raw); if (window.__hold) return;
  if (G.state === 'play') G.step(dt, readInput()); else if (G.state === 'title') G.step(dt, [{}, {}]); else if (G.state !== 'pause') G.t += dt;
  if (G.state !== 'play') { for (const k in press) delete press[k]; } events(); overlay(dt); draw(dt); Snd.music();
  if (raw < 0.5 && ++frames > 60) { slow = slow * 0.97 + raw * 0.03; if (slow > 0.03 && !Gfx.low) { Gfx.low = 1; Gfx.r.shadowMap.autoUpdate = true; Gfx.size(innerWidth, innerHeight); } }
}
(async () => {
  try {
    if (document.fonts) await Promise.race([Promise.all([document.fonts.load('40px "Dela Gothic One"', '麺処けすじー中華そばネギ味玉入り全部のせ円肉丼ゴミ'), document.fonts.load('800 14px "M PLUS Rounded 1c"', '取置')]), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
    Gfx.init($('c')); Gfx.size(innerWidth, innerHeight); addEventListener('resize', () => Gfx.size(innerWidth, innerHeight)); Gfx.wallThings(); Gfx.posters(); Gfx.hang(); await Rig.load(() => { $('loading').textContent = 'スープを温めています…'; });
    ['kesuji', 'messi'].forEach((n, i) => { const rig = Rig.make(n), c = i ? '#36c5e8' : '#ff6a4a', mk = new T.Group(), mm = new T.MeshBasicMaterial({ color: lin(c) }); for (const [x, z, w, d] of [[0, -0.48, 1, 0.05], [0, 0.48, 1, 0.05], [-0.48, 0, 0.05, 1], [0.48, 0, 0.05, 1]]) mk.add(mesh(box(w, 0.03, d), mm, x, 0, z, false)); const ring = mesh(new T.RingGeometry(0.42, 0.52, 32), new T.MeshBasicMaterial({ color: lin(c), transparent: true, opacity: 0.9 }), 0, 0.02, 0, false); ring.rotation.x = -Math.PI / 2; rig.g.add(ring); Gfx.scene.add(rig.g, mk); G.pl.push({ i, rig, mark: mk, ring }); });
    G.build(); show('loading', false); show('modes', true); toTitle(); requestAnimationFrame(loop);
  } catch (e) { $('loading').textContent = '店を開けられませんでした。WebGLが使えるブラウザで開き直してください。'; console.error(e); }
})();
