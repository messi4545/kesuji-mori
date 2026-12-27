// K-CITY INCIDENT REMAKE - HUD・メニュー

const $ = id => document.getElementById(id);
const show = (id, on) => $(id).classList.toggle('hidden', !on);
const setBar = (id, k) => { $(id).style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`; };

class GameUI {
  constructor(app) {
    this.app = app;
    this.icons = {};
    this.ecg = $('ecg-canvas').getContext('2d');
    this.ecgT = 0; this.ecgPts = new Array(110).fill(0);
    this.map = $('minimap').getContext('2d');
    this.mapT = 0; this.objT = 0;
    this.objective = null;
    this.bind();
  }

  // ---------- 3Dモデルからアイテム画像を作る ----------
  buildIcons(renderer, sm, env) {
    const S = 320, rt = new THREE.WebGLRenderTarget(S, S), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.01, 20);
    scene.environment = env;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(1, 2, 2); scene.add(key);
    const rim = new THREE.DirectionalLight(0xa8c8ff, 1.6); rim.position.set(-2, 1, -1.5); scene.add(rim);
    const buf = new Uint8Array(S * S * 4);
    const old = renderer.getClearAlpha(), oldC = renderer.getClearColor(new THREE.Color()).clone();
    renderer.setClearColor(0x000000, 0);
    const snap = (name, obj, yaw, pitch) => {
      const g = new THREE.Group(); g.add(obj); g.rotation.set(pitch, yaw, 0, 'XYZ'); scene.add(g); g.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3());
      cam.position.set(c.x, c.y, c.z + Math.max(r.x, r.y) * 0.56 / Math.tan(12 * Math.PI / 180) + r.z / 2); cam.lookAt(c);
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf); renderer.setRenderTarget(null);
      const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), im = x.createImageData(S, S);
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const s = ((S - 1 - j) * S + i) * 4, d = (j * S + i) * 4; for (let q = 0; q < 3; q++) im.data[d + q] = 255 * Math.pow(buf[s + q] / 255, 1 / 2.2); im.data[d + 3] = buf[s + 3]; }
      x.putImageData(im, 0, 0);
      this.icons[name] = cv.toDataURL();
      scene.remove(g);
    };
    for (const t of ['ammo', 'shells', 'herb', 'spray', 'fuse', 'clinic_key', 'core_key', 'garage_key', 'warehouse_key', 'dna', 'file']) snap(t, sm.itemMesh(t).mesh, -0.6, t.endsWith('card') ? 0 : 0.35);
    const w = fn => { const k = new Kit(); fn(k); return k.flush(); };
    snap('gun', w(k => Weapons.pistol(k)), Math.PI / 2 + 0.25, 0.1);
    snap('shotgun', w(k => { Weapons.shotgun(k); Weapons.pump(k); }), Math.PI / 2 + 0.25, 0.1);
    snap('rocket', w(k => { Weapons.rocket(k); Weapons.warhead(k); }), Math.PI / 2 + 0.25, 0.1);
    this.icons.rocket_launcher = this.icons.rocket; this.icons.mix = this.icons.herb;
    renderer.setClearColor(oldC, old); rt.dispose();
  }

  bind() {
    const a = this.app, on = (id, fn) => $(id).addEventListener('click', e => { e.stopPropagation(); if (a.sound.ctx) a.sound.playUI(); fn(e); });
    on('continue-btn', () => a.continueGame());
    on('start-btn', () => { show('title-menu', false); show('difficulty-menu', true); });
    on('diff-back', () => { show('title-menu', true); show('difficulty-menu', false); });
    document.querySelectorAll('[data-diff]').forEach(b => b.addEventListener('click', () => { show('title-menu', true); show('difficulty-menu', false); a.prologue(b.dataset.diff); }));
    on('debug-start-btn', () => a.start(true));
    on('title-settings-btn', () => this.openPause(true));
    on('prologue-btn', () => a.start(false));
    on('resume-btn', () => this.closePause());
    on('quit-btn', () => location.reload());
    on('inv-close-btn', () => a.closeMenu());
    on('bench-close-btn', () => a.closeMenu());
    on('item-get-ok-btn', () => a.closeMenu());
    on('file-ok-btn', () => a.closeMenu());
    on('retry-room-btn', () => a.retryRoom());
    on('retry-btn', () => a.retryCurrentChapter());
    on('ed-skip-btn', () => a.finishEdMovie());
    on('replay-ed-btn', () => a.gameClear());
    on('again-btn', () => location.reload());
    document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.sel = null; this.renderInventory(); }));
    const tap = (id, fn) => { $(id).addEventListener('mousedown', e => e.stopPropagation()); $(id).addEventListener('click', fn); $(id).addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false }); };
    tap('vitals', () => a.quickHeal());
    tap('weapon-box', () => a.switchWeapon());
    $('cutscene-overlay').addEventListener('click', () => a.skipCutscene());
  }

  // ---------- 毎フレーム ----------
  update(dt) {
    const a = this.app, p = a.player, st = p.getStatus();
    const s = $('status-text'); s.textContent = st; s.className = st.toLowerCase();
    setBar('hp-fill', p.hp / p.maxHp); setBar('hp-ghost', p.hp / p.maxHp); setBar('st-fill', p.stamina / 100);
    $('st-fill').style.background = p.exhausted ? 'var(--blood-hi)' : '';
    setBar('fc-fill', p.focusT > 0 ? p.focusT / 4 : p.focus / 100);
    const ready = p.focus >= 100 && p.focusT <= 0;
    this.text('focus-label', p.focusT > 0 ? '集中中' : ready ? (a.isTouchMode ? '集中 OK' : '集中 [X]') : '集中'); $('focus-label').classList.toggle('ready', ready || p.focusT > 0);
    const n = id => a.count(id);
    this.text('heal-count', `回復 ${n('herb') + n('mix') + n('spray')}${a.isTouchMode ? '' : ' [H]'}`);
    this.updateWeapon(p); this.updateCross(p); this.updateBoss(); this.updatePrompt(); this.updateECG(dt, st);
    if ((this.objT -= dt) <= 0) { this.objT = 0.25; this.updateObjective(); }
    this.updateMarker();
    if ((this.mapT -= dt) <= 0) { this.mapT = 0.05; this.drawMap(); }
    if (p.pendingMessage) { this.subtitle(p.pendingMessage, 2200); p.pendingMessage = null; }
    if (p.pendingFlash) { this.banner(p.pendingFlash, 'gold'); p.pendingFlash = null; }
  }

  text(id, t) { const e = $(id); if (e._t !== t) { e._t = t; e.textContent = t; } }

  updateWeapon(p) {
    const w = p.currentWeapon;
    if (this.wIcon !== w && this.icons[w]) { this.wIcon = w; $('weapon-img').src = this.icons[w]; }
    this.text('weapon-name', WEAPONS[w].name); this.text('ammo-cur', String(p.getCurrentAmmo())); this.text('ammo-res', String(p.getCurrentReserveAmmo()));
    $('ammo-cur').classList.toggle('low', w !== 'rocket' && p.getCurrentAmmo() <= 3);
    let k = 0, sub = '', jam = false;
    if (w === 'gun') {
      k = p.gunHeat / p.JAM_HEAT_MAX; jam = p.isJammed;
      sub = jam ? 'ジャム！ リロードで排除' : p.gunHeat > p.JAM_HEAT_SAFE ? '過熱：連射を止めろ' : ''; if (jam) k = 1;
    } else if (w === 'shotgun') {
      const e = p.aimHit && p.aimHit.enemy; k = e ? p.getShotgunPowerRatio(p.position.distanceTo(e.position)) : 0; sub = e ? `距離威力 ${Math.round(20 + k * 80)}%` : '近距離ほど高威力';
    } else { k = 1 - p.fireCooldown / p.ROCKET_COOLDOWN; sub = p.fireCooldown > 0 ? '次弾装填中' : '発射可能'; }
    if (p.reloadT > 0) sub = 'リロード中'; else if (p.boost > 0 && !jam) sub = `威力上昇 残り${p.boost}発`;
    setBar('gun-fill', k); this.text('gun-sub', sub); $('weapon-box').classList.toggle('jam', jam);
  }

  updateCross(p) {
    const c = $('crosshair'), tps = p.tps, on = tps && p.isAiming && !p.isDead;
    c.classList.toggle('on', on || p.reloadT > 0);
    c.style.setProperty('--s', `${Math.max(4, p.spread * window.innerHeight / 2 / Math.tan(this.app.camera.fov * Math.PI / 360))}px`);
    const h = p.aimHit;
    c.classList.toggle('enemy', !!(h && (h.enemy || h.barrel || h.gimmick) && h.part !== 'head')); c.classList.toggle('head', !!(h && h.part === 'head'));
    const r = $('reload-ring'); r.style.display = p.reloadT > 0 ? 'block' : 'none';
    if (p.reloadT > 0) { r.querySelector('.fg').style.strokeDashoffset = 263.9 * (1 - p.reloadRatio); r.querySelector('.sweet').style.display = p.reloadTried || p.reloadKind === 'jam' ? 'none' : ''; }
  }

  updateBoss() {
    const e = this.app.enemies.find(x => x.isBoss && !x.isDead && x.hasSpottedPlayer);
    show('boss-bar', !!e);
    if (!e) return;
    this.text('boss-name', BOSS_NAMES[e.type]);
    setBar('boss-fill', e.type === 'snake_boss' ? (e.hp - 80) / (e.maxHp - 80) * 0.9 + 0.1 : e.hp / e.maxHp);
    this.text('boss-note', e.isStaggered ? '体勢が崩れた！ 今が攻撃の好機' : e.state === 'snake_coil_wait' ? (this.app.player.hasRocketLauncher ? '力を溜めている：ロケットを撃ち込め！' : '丸呑みが来る：赤い帯から離れろ') : e.isInvulnerable ? '攻撃が届かない' : '');
  }

  updatePrompt() {
    const a = this.app, el = $('interaction-prompt'), t = a.isTouchMode, p = a.player;
    const fin = !p.meleeT && p.findFinisher(a.enemies);
    let html = '', cls = '';
    const key = (k, b, s) => `<kbd>${t ? b : k}</kbd>${s}`;
    if (fin) { html = key('V', '近接', '体術でとどめ'); cls = 'fin'; } else {
      const i = a.findInteract();
      if (i) { const l = { gimmick: x => x.promptText, station: x => x.label, item: x => `${x.name} を拾う`, door: x => x.locked && !a.has(x.reqKey) ? `${x.label}（施錠中）` : x.locked ? `${x.label}（鍵を使う）` : x.label }[i.kind](i.o); html = key('E', '調べる', l); if (i.kind === 'door' && i.o.locked && !a.has(i.o.reqKey)) cls = 'locked'; }
    }
    if (el._h !== html) { el._h = html; el.innerHTML = html; el.className = cls; el.style.display = html ? 'block' : 'none'; }
  }

  updateECG(dt, st) {
    const g = this.ecg, w = 220, h = 56;
    this.ecgT += dt * (st === 'DANGER' ? 2.0 : st === 'CAUTION' ? 1.45 : 1.05);
    const f = this.ecgT % 1, b = (c, s, a) => a * Math.exp(-((f - c) ** 2) / (2 * s * s));
    this.ecgPts.shift(); this.ecgPts.push(b(0.2, 0.025, 0.14) - b(0.29, 0.01, 0.16) + b(0.32, 0.012, 1) - b(0.355, 0.012, 0.3) + b(0.55, 0.04, 0.24));
    g.clearRect(0, 0, w, h); g.strokeStyle = st === 'FINE' ? '#7fb58a' : st === 'CAUTION' ? '#d9a441' : '#df4a3a'; g.lineWidth = 2.4; g.lineJoin = 'round'; g.beginPath();
    this.ecgPts.forEach((y, i) => { const X = i * 2, Y = h * 0.72 - y * h * 0.62; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke();
  }

  updateObjective() {
    const a = this.app, sm = a.stageManager, o = currentObjective(a), key = o.text;
    this.text('obj-room', ROOM_NAMES[sm.currentRoom] || ''); this.text('obj-text', o.text);
    if (this.lastObj && this.lastObj !== key) this.toast('目的が更新された');
    this.lastObj = key;
    let pos = o.pos || null;
    if (!pos && o.item) { const i = sm.items.find(x => x.type === o.item && !x.collected); if (i) pos = i.pos; }
    if (!pos && o.room && o.room !== sm.currentRoom) { const n = this.route(sm.currentRoom, o.room), d = sm.doors.find(x => x.targetRoom === n); if (d) pos = d.position; }
    this.objective = pos;
  }

  route(from, to) { // 次に通る部屋
    const q = [[from]], seen = new Set([from]);
    while (q.length) { const p = q.shift(), l = p[p.length - 1]; if (l === to) return p[1]; for (const n of ROOM_LINKS[l] || []) if (!seen.has(n)) { seen.add(n); q.push([...p, n]); } }
    return null;
  }

  updateMarker() {
    const a = this.app, m = $('marker'), o = this.objective;
    if (!o || !a.settings.marker || a.player.isAiming) { m.style.display = 'none'; return; }
    const d = a.player.position.distanceTo(new THREE.Vector3(o.x, 0, o.z));
    if (d < 2.4) { m.style.display = 'none'; return; }
    const v = new THREE.Vector3(o.x, Math.max(o.y, 1.4), o.z).project(a.camera), back = v.z > 1;
    let x = back ? -v.x : v.x, y = back ? -1 : v.y; const k = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.72, 1); x /= k; y /= k;
    if (back && Math.abs(x) < 0.05) y = -0.72;
    m.style.display = ''; m.style.transform = `translate(${(x + 1) / 2 * innerWidth}px,${(1 - y) / 2 * innerHeight}px)`; this.text2(m.firstElementChild, `${Math.round(d)}m`);
  }
  text2(e, t) { if (e._t !== t) { e._t = t; e.textContent = t; } }

  drawMap() {
    const a = this.app, g = this.map, S = 300, R = S / 2, sc = R / 11.5, p = a.player.position, sm = a.stageManager;
    const yaw = a.settings.view === 'tps' ? a.cameraDirector.yaw : Math.PI, c = Math.cos(yaw), s = Math.sin(yaw);
    // 前方(sin,cos)を上に、右(-cos,sin)を右に
    const pt = (x, z) => { const dx = x - p.x, dz = z - p.z; return [R + (-c * dx + s * dz) * sc, R - (s * dx + c * dz) * sc]; };
    const poly = b => { g.beginPath(); [[b[0], b[2]], [b[1], b[2]], [b[1], b[3]], [b[0], b[3]]].forEach(([x, z], i) => { const q = pt(x, z); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); };
    g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(R, R, R - 3, 0, 7); g.clip(); g.fillStyle = 'rgba(6,8,9,.62)'; g.fillRect(0, 0, S, S);
    const B = sm.bounds; poly([-B.W / 2, B.W / 2, -B.L / 2, B.L / 2]); g.fillStyle = 'rgba(150,160,158,.20)'; g.fill(); g.strokeStyle = 'rgba(228,223,210,.75)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = 'rgba(160,166,160,.42)'; for (const b of sm.colliders) { if (b.max.x - b.min.x > B.W * 0.9 && b.max.z - b.min.z > B.L * 0.9) continue; poly([b.min.x, b.max.x, b.min.z, b.max.z]); g.fill(); }
    const dot = (x, z, r, col) => { const q = pt(x, z); g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fillStyle = col; g.fill(); };
    for (const d of sm.doors) dot(d.position.x, d.position.z, 7, d.locked ? '#df4a3a' : '#7fb58a');
    for (const i of sm.items) if (!i.collected) dot(i.pos.x, i.pos.z, 4.5, '#d9a441');
    for (const st of sm.stations) dot(st.pos.x, st.pos.z, 6, '#7cc4d8');
    for (const e of a.enemies) if (!e.isDead && e.hasSpottedPlayer && e.mesh && e.mesh.visible) dot(e.position.x, e.position.z, e.isBoss ? 11 : 7, '#ff3b2c');
    if (this.objective) { const q = pt(this.objective.x, this.objective.z), dx = q[0] - R, dy = q[1] - R, l = Math.max(1, Math.hypot(dx, dy) / (R - 16)); g.save(); g.translate(R + dx / l, R + dy / l); g.rotate(Math.PI / 4); g.strokeStyle = '#d9a441'; g.lineWidth = 4; g.strokeRect(-8, -8, 16, 16); g.restore(); }
    g.translate(R, R); g.rotate(yaw - a.player.rotationY); g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.restore();
  }

  // ---------- 通知 ----------
  subtitle(t, ms = 2500) { const e = $('subtitle-box'); e.textContent = t; e.style.display = 'block'; clearTimeout(this.subTimer); this.subTimer = setTimeout(() => { e.style.display = 'none'; }, ms); }
  banner(t, cls = '') { const e = $('banner'); e.className = ''; void e.offsetWidth; e.textContent = t; e.className = `show ${cls}`; }
  toast(t, icon) { const d = document.createElement('div'); d.className = 'toast'; if (icon && this.icons[icon]) { const i = new Image(); i.src = this.icons[icon]; d.append(i); } else d.style.paddingLeft = '14px'; d.append(t); const l = $('toast-list'); l.append(d); while (l.children.length > 4) l.firstChild.remove(); setTimeout(() => d.remove(), 3000); }
  hit(crit) { const h = $('hit-marker'); h.className = crit ? 'show critical' : 'show'; clearTimeout(this.hitT); this.hitT = setTimeout(() => { h.className = ''; }, 90); }
  hurt(from) {
    if (!from) return;
    const a = this.app, dx = from.x - a.player.position.x, dz = from.z - a.player.position.z, yaw = a.settings.view === 'tps' ? a.cameraDirector.yaw : Math.PI, e = $('hurt-dir');
    e.style.transform = `rotate(${yaw - Math.atan2(dx, dz)}rad)`; e.classList.add('show'); clearTimeout(this.hurtT); this.hurtT = setTimeout(() => e.classList.remove('show'), 260);
  }

  guide(on) {
    const tps = this.app.settings.view === 'tps', k = this.keys(tps).slice(0, 9);
    $('control-guide').style.display = on && !this.app.isTouchMode ? 'block' : 'none';
    $('control-guide').innerHTML = k.map(([a, b]) => `<div><kbd>${a}</kbd>${b}</div>`).join('');
  }
  keys(tps) {
    return tps ? [['WASD', '移動'], ['Shift', '走る'], ['右クリック', '構え'], ['左クリック', '射撃'], ['R', 'リロード（白い帯でもう一度）'], ['Space', '回避'], ['V', '近接・体術'], ['E', '調べる'], ['H', '回復'], ['X', '集中（満タン時）'], ['C / 1 2 3', '武器切替'], ['Tab', '持ち物'], ['Q', '振り向き'], ['G', '操作表示'], ['Esc', '一時停止']]
      : [['↑↓ / W S', '前進・後退'], ['←→ / A D', '旋回'], ['Shift', '走る'], ['Space', '構え（自動照準）'], ['Enter', '射撃'], ['R', 'リロード'], ['B', '回避'], ['V', '近接・体術'], ['E', '調べる'], ['H', '回復'], ['X', '集中（満タン時）'], ['C / 1 2 3', '武器切替'], ['Tab', '持ち物'], ['Q', '振り向き'], ['G', '操作表示'], ['Esc', '一時停止']];
  }

  // ---------- 設定／一時停止 ----------
  openPause(fromTitle) {
    this.fromTitle = !!fromTitle; $('pause-title').textContent = fromTitle ? '設定' : '一時停止'; $('resume-btn').textContent = fromTitle ? '戻る' : 'ゲームに戻る'; show('quit-btn', !fromTitle); show('pause-screen', true);
    this.renderSettings();
  }
  closePause() { show('pause-screen', false); if (!this.fromTitle) this.app.closeMenu(); }

  renderSettings() {
    const a = this.app, s = a.settings, box = $('settings-body'); box.innerHTML = '';
    const row = (label, el) => { const r = document.createElement('div'); r.className = 'set-row'; const l = document.createElement('span'); l.textContent = label; r.append(l, el); box.append(r); };
    const seg = (label, key, opts) => { const d = document.createElement('div'); d.className = 'seg'; opts.forEach(([v, t]) => { const b = document.createElement('button'); b.textContent = t; b.className = s[key] === v ? 'on' : ''; b.onclick = () => { a.setSetting(key, v); this.renderSettings(); }; d.append(b); }); row(label, d); };
    const rng = (label, key, min, max) => { const i = document.createElement('input'); i.type = 'range'; i.min = min; i.max = max; i.step = 0.05; i.value = s[key]; i.setAttribute('aria-label', label); i.oninput = () => a.setSetting(key, +i.value); row(label, i); };
    seg('カメラ・操作', 'view', [['tps', '肩越し視点（新）'], ['fixed', '固定カメラ（旧作風）']]);
    seg('画質', 'quality', [['low', '軽い'], ['medium', '標準'], ['high', '高い']]);
    seg('照準補助', 'assist', [[0, 'なし'], [0.35, '弱'], [0.8, '強']]);
    seg('目的マーカー', 'marker', [[true, '表示'], [false, '非表示']]);
    seg('上下反転', 'invert', [[false, 'なし'], [true, 'あり']]);
    seg('画面の揺れ', 'shake', [[1, 'あり'], [0.35, '弱'], [0, 'なし']]);
    rng('視点感度', 'sens', 0.3, 2.5); rng('全体の音量', 'master', 0, 1); rng('音楽', 'music', 0, 1); rng('ボイス', 'voice', 0, 1);
    $('pause-keys').innerHTML = a.isTouchMode ? '' : this.keys(s.view === 'tps').map(([k, t]) => `<kbd>${k}</kbd>${t}`).join('');
  }

  // ---------- 持ち物 ----------
  openInventory() { this.tab = 'items'; this.sel = this.sel || 'gun'; show('inventory-modal', true); this.renderInventory(); }

  renderInventory() {
    const a = this.app, p = a.player, g = $('inv-grid'), d = $('inv-detail'); g.innerHTML = ''; d.innerHTML = '';
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === this.tab));
    if (this.tab === 'files') {
      if (!a.files.length) g.innerHTML = '<p style="grid-column:1/-1;color:var(--dim)">まだ何も見つけていない。</p>';
      a.files.forEach(id => { const b = document.createElement('button'); b.className = 'file-row'; b.textContent = FILES[id].title; b.onclick = () => this.openFile(id, true); g.append(b); });
      d.innerHTML = `<p>見つけたファイル：${a.files.length} / ${Object.keys(FILES).length}</p>`; return;
    }
    const list = a.inventory.filter(i => i.count > 0).map(i => ({ id: i.id, n: i.count }));
    list.push({ id: 'ammo', n: p.reserveAmmo }); if (p.hasShotgun || p.reserveShells) list.push({ id: 'shells', n: p.reserveShells });
    if (!list.some(i => i.id === this.sel)) this.sel = 'gun';
    for (const it of list) {
      const inf = ITEM_INFO[it.id], b = document.createElement('button'); b.className = `slot${it.id === this.sel ? ' on' : ''}${p.currentWeapon === it.id ? ' eq' : ''}`;
      const im = new Image(); im.src = this.icons[inf.icon || it.id] || ''; b.append(im, inf.name); if (!WEAPONS[it.id] && !/key|fuse/.test(it.id)) { const e = document.createElement('em'); e.textContent = it.n; b.append(e); }
      b.onclick = () => { this.sel = it.id; this.renderInventory(); }; b.ondblclick = () => this.use(it.id); g.append(b);
    }
    const inf = ITEM_INFO[this.sel]; const im = new Image(); im.src = this.icons[inf.icon || this.sel]; const h = document.createElement('h3'); h.textContent = inf.name; const t = document.createElement('p'); t.textContent = inf.desc; d.append(im, h, t);
    const btn = (l, fn, off) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = l; b.disabled = !!off; b.onclick = fn; d.append(b); };
    if (WEAPONS[this.sel]) btn('装備する', () => this.use(this.sel), p.currentWeapon === this.sel);
    if (['herb', 'mix', 'spray'].includes(this.sel)) btn('使う', () => this.use(this.sel), p.hp >= p.maxHp);
    if (this.sel === 'herb') btn('2つ調合する', () => { a.mixHerbs(); this.renderInventory(); }, a.count('herb') < 2);
  }
  use(id) { const a = this.app; if (WEAPONS[id]) a.player.equipWeapon(id); else a.useHeal(id); this.renderInventory(); }

  openFile(id, nested) { this.nested = nested; $('file-title').textContent = FILES[id].title; $('file-body').textContent = FILES[id].body; show('file-modal', true); $('file-modal').firstElementChild.scrollTop = 0; }
  openGet(id) { const i = ITEM_INFO[id]; $('item-get-name').textContent = i.name; $('item-get-desc').textContent = i.desc; $('item-get-img').src = this.icons[i.icon || id] || ''; show('item-get-modal', true); }

  // ---------- 強化台 ----------
  openBench() { show('bench-screen', true); this.renderBench(); }
  renderBench() {
    const a = this.app, p = a.player, l = $('bench-list'); l.innerHTML = ''; $('bench-dna').textContent = `DNAサンプル　${a.count('dna')}`;
    for (const k in UPGRADES) {
      const u = UPGRADES[k], lv = p.upgrades[k], c = u.cost[lv], r = document.createElement('div'); r.className = 'up-row';
      r.innerHTML = `<b>${u.name}</b><p>${u.desc}</p><div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div>`;
      const b = document.createElement('button'); b.className = 'btn'; b.textContent = lv >= u.max ? '最大' : `強化（${c}）`; b.disabled = lv >= u.max || a.count('dna') < c; b.onclick = () => { a.upgrade(k); this.renderBench(); }; r.append(b); l.append(r);
    }
  }
}
window.GameUI = GameUI;
