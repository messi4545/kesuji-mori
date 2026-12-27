// K-CITY INCIDENT REMAKE - メインゲーム進行

const DIFF = {
  easy: { name: 'EASY', dmg: 0.6, hp: 0.9, speed: 0.95, drop: 0.7 },
  normal: { name: 'NORMAL', dmg: 1, hp: 1.2, speed: 1, drop: 0.5 },
  hard: { name: 'HARD', dmg: 1.45, hp: 1.6, speed: 1.12, drop: 0.36 }
};
const SAVE_KEY = 'ksg_remake_save', SET_KEY = 'ksg_remake_settings';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存不可の環境では無視 */ } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* 同上 */ } } };

const ENTRY_LINES = { // 初めて入った部屋の台詞
  clinic: ['firstVisit', 'めっし「けすじー…！？ おい、何をしてるんだ…！？」', 3500],
  courtyard: ['stage2Started', 'めっし「なんでけすじーの顔をした化け物がたくさんいるんだ？ここは一体・・・」', 5500],
  warehouse: ['warehouseEntered', 'めっし「な、なんだあの顔がけすじーの巨大クモは……！？ 撃ち抜くしかない！」', 4500],
  b3_corridor: ['stage3Started', 'めっし「倉庫の奥にこんな巨大な地下研究所が……！ 伸縮するけすじーの肉塊や目玉触手の化け物がうごめいてるぞ！」', 5200],
  b3_core: ['coreEntered', 'めっし「な、なんだあれは！？ 巨大けすじーにキャタピラと機械の巨腕が改造接続されてる……！！」', 5200],
  stage4_escape: ['stage4Started', 'めっし「地上へ出たぞ！ 後ろから今までの化け物たちが追ってくる！ 封鎖ゲートを開けながら脱出車両まで走れ！！」', 5800]
};
const HEALS = { herb: 40, mix: 999, spray: 999 };

class GameApp {
  constructor() {
    window.gameApp = this;
    this.sound = window.soundManager;
    this.canvas = document.getElementById('canvas3d');
    this.isTouchMode = window.TouchControls ? TouchControls.isTouchDevice() : false;
    this.settings = Object.assign({ view: 'tps', quality: this.isTouchMode ? 'low' : 'high', sens: 1, assist: this.isTouchMode ? 0.8 : 0.35, marker: true, invert: false, shake: 1, master: 0.8, music: 0.7, voice: 0.9 }, store.get(SET_KEY) || {});
    this.state = 'loading';
    this.difficulty = 'normal';
    this.time = 0; this.playTime = 0; this.hitStopT = 0; this.slowT = 0; this.autoAim = 0; this.fireBuf = 0; this.heartT = 0; this.musicT = 0;
    this.input = { forward: false, backward: false, left: false, right: false, run: false, aim: false, quickTurn: false, dodge: false, pitchUp: false, pitchDown: false, moveX: 0, moveY: 0, fireHeld: false };
    this.inventory = [{ id: 'gun', count: 1 }]; this.files = [];
    this.storyFlags = {}; this.enemies = []; this.defeatedEnemies = new Set();
    this.cutscene = { active: false };
    this.guideOn = true;
  }

  get isPlaying() { return this.state === 'play'; }
  has(id) { return this.count(id) > 0; }
  count(id) { const i = this.inventory.find(x => x.id === id); return i ? i.count : 0; }
  give(id, n = 1) { const i = this.inventory.find(x => x.id === id); if (i) i.count += n; else this.inventory.push({ id, count: n }); }
  take(id, n = 1) { const i = this.inventory.find(x => x.id === id); if (!i || i.count < n) return false; i.count -= n; if (i.count <= 0) this.inventory.splice(this.inventory.indexOf(i), 1); return true; }

  // ============================================================
  // 起動
  // ============================================================
  async init() {
    const bar = k => { $('load-fill').style.transform = `scaleX(${k})`; };
    const tick = () => new Promise(r => setTimeout(r, 0));
    document.body.classList.toggle('is-touch', this.isTouchMode);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0a0c0b, 0.03);
    this.scene.background = new THREE.Color(0, 0, 0);
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 160);
    this.clock = new THREE.Clock();
    bar(0.05); await tick();
    Mats.build(); bar(0.35); await tick();
    this.post = new PostFX(this.renderer);
    this.fx = new FX(this.scene);
    this.setupLights();
    this.stageManager = new StageManager(this.scene, this.sound);
    this.stageManager.lights = new LightPool(this.scene, this.settings.quality === 'low' ? 5 : 8);
    this.stageManager.fx = this.fx;
    this.cameraDirector = new CameraDirector(this.camera);
    this.player = new Player(this.scene, this.sound);
    this.player.camera = this.cameraDirector; this.player.fx = this.fx;
    this.ui = new GameUI(this);
    this.ui.buildIcons(this.renderer, this.stageManager, this.scene.environment);
    this.applySettings(); bar(0.5);
    const load = url => new Promise((res, rej) => new THREE.GLTFLoader().load(url, res, undefined, rej));
    try {
      this.zombieTemplateGltf = await load('assets/models/kesuji_v2.glb'); bar(0.75);
      await new Promise(r => this.player.load(r)); bar(0.95);
    } catch (e) {
      console.error(e); $('start-btn').textContent = '読み込みに失敗しました。再読み込みしてください'; return;
    }
    this.titleScene();
    this.setupEvents();
    if (this.isTouchMode) this.touch = new TouchControls(this);
    bar(1); $('start-btn').textContent = 'はじめから'; $('start-btn').disabled = $('debug-start-btn').disabled = false;
    const s = store.get(SAVE_KEY);
    if (s && ROOM_NAMES[s.room]) { show('continue-btn', true); $('continue-info').textContent = `${ROOM_NAMES[s.room]}　${DIFF[s.difficulty].name}`; }
    setTimeout(() => { document.querySelector('.load-bar').style.display = 'none'; }, 500);
    this.state = 'title';
    this.loop();
  }

  setupLights() {
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.3); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 0); this.sun.shadow.mapSize.set(1536, 1536); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.03;
    Object.assign(this.sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 60 }); this.scene.add(this.sun, this.sun.target);
    this.flashlight = new THREE.SpotLight(0xfff1dc, 6.5, 21, 0.47, 0.75, 1.5); this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(1024, 1024); this.flashlight.shadow.camera.near = 0.12; this.flashlight.shadow.bias = -0.0006; this.flashlight.shadow.normalBias = 0.02;
    this.scene.add(this.flashlight, this.flashlight.target);
    this.fill = new THREE.PointLight(0xa8c4d8, 0.34, 5.5, 1.6); this.scene.add(this.fill);
    this.cutsceneLight = new THREE.PointLight(0xffeedd, 0, 9, 1.6); this.scene.add(this.cutsceneLight);
    this.lightDir = new THREE.Vector3(0, 0, 1);
    // 反射用の簡易環境
    const s = new THREE.Scene(), box = (c, i, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
    s.add(new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.018, 0.022, 0.025), side: THREE.BackSide })));
    box(0xcfe6ff, 5, 5, 0.1, 0.5, -3, 5.6, -2); box(0xffe2b8, 4, 0.5, 0.1, 4, 4, 5.6, 3); box(0x8fb8d8, 1.5, 0.1, 4, 2, -9.5, 1, 4); box(0x40352a, 0.6, 20, 0.1, 20, 0, -5.8, 0);
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(s, 0.04).texture; pm.dispose();
  }

  setSetting(k, v) { this.settings[k] = v; store.set(SET_KEY, this.settings); this.applySettings(k); }

  applySettings(k) {
    const s = this.settings;
    this.sound.setVolume({ master: s.master, music: s.music, voice: s.voice });
    this.player.assist = s.assist;
    if (!k || k === 'view') { this.player.tps = s.view === 'tps'; this.cameraDirector.mode = s.view; if (k) { this.cameraDirector.reset(this.player.rotationY, this.player.position); this.ui.guide(this.guideOn); } }
    if (!k || k === 'quality') {
      this.ratioCap = { low: 0.85, medium: 1.15, high: 1.6 }[s.quality]; this.ratio = Math.min(devicePixelRatio || 1, this.ratioCap);
      this.post.setQuality(s.quality); this.resize(); if (this.stageManager.mood) this.applyMood();
    }
  }

  resize() {
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.post.setSize();
  }

  applyMood() {
    const m = this.stageManager.mood;
    this.hemi.color.copy(Mats.C(m.sky)); this.hemi.groundColor.copy(Mats.C(m.ground)); this.hemi.intensity = m.amb * 1.45;
    this.scene.fog.color.copy(Mats.C(m.fog)); this.scene.fog.density = m.dens; this.scene.background.copy(this.scene.fog.color);
    const on = !!m.sun; this.sun.intensity = on ? m.sun[1] * 1.5 : 0; if (on) this.sun.color.copy(Mats.C(m.sun[0]));
    this.sun.castShadow = on && this.settings.quality !== 'low';
    this.fx.setWeather(m.weather || 'none'); this.post.grade(m.grade);
  }

  titleScene() {
    this.loadRoom('lobby', new THREE.Vector3(0, 0, 6), Math.PI, true);
    this.player.model.visible = false; this.player.gun.visible = false;
    const z = new ZombieKesuji(this.scene, this.sound, { type: 'normal', position: new THREE.Vector3(1.0, 0, 1.6), rotationY: -0.35 });
    z.load(this.zombieTemplateGltf); z.state = 'cutscene'; z.hasSpottedPlayer = true; this.enemies.push(z); this.titleEnemy = z;
  }

  // ============================================================
  // 入力
  // ============================================================
  setupEvents() {
    addEventListener('resize', () => this.resize());
    addEventListener('keydown', e => this.onKey(e, true));
    addEventListener('keyup', e => this.onKey(e, false));
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('blur', () => { this.clearInput(); if (this.state === 'play') this.pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(); });
    document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === this.canvas; if (!l && this.locked && this.state === 'play') this.pause(); this.locked = l; });
    addEventListener('mousedown', e => {
      if (this.isTouchMode || this.state !== 'play') return;
      if (!this.locked) this.lock();
      if (e.button === 2) this.input.aim = true;
      if (e.button === 0 && (this.input.aim || this.settings.view === 'tps')) this.fire();
    });
    addEventListener('mouseup', e => { if (e.button === 2) this.input.aim = false; });
    addEventListener('mousemove', e => {
      if (this.state !== 'play' || this.isTouchMode || (!this.locked && this.settings.view === 'tps')) return;
      this.look((e.movementX || 0) * 0.0022, (e.movementY || 0) * 0.0022);
    });
    addEventListener('wheel', e => { if (this.state === 'play' && Math.abs(e.deltaY) > 8) this.switchWeapon(); }, { passive: true });
  }

  look(dx, dy) { const s = this.settings; this.player.adjustAimByMouse(dx * s.sens, dy * s.sens * (s.invert ? -1 : 1)); }
  lock() { if (this.isTouchMode || !this.canvas.requestPointerLock) return; try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* クリック時に再試行 */ } }
  unlock() { this.locked = false; if (document.pointerLockElement) document.exitPointerLock(); }
  clearInput() { const i = this.input; for (const k in i) i[k] = typeof i[k] === 'number' ? 0 : false; this.fireBuf = 0; this.autoAim = 0; }
  fire() { this.fireBuf = 0.28; if (!this.input.aim) this.autoAim = 0.75; }

  onKey(e, down) {
    const c = e.code, i = this.input;
    if (down && ['Tab', 'Space', 'F1', 'ArrowUp', 'ArrowDown'].includes(c) && this.state !== 'title') e.preventDefault();
    const tps = this.settings.view === 'tps';
    const hold = { KeyW: 'forward', KeyS: 'backward', KeyA: 'left', KeyD: 'right', ArrowUp: 'forward', ArrowDown: 'backward', ArrowLeft: 'left', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run' }[c];
    if (hold) { if (!down || this.state === 'play') i[hold] = down; if (!tps) { if (c === 'ArrowUp') i.pitchUp = down; if (c === 'ArrowDown') i.pitchDown = down; } return; }
    if (c === 'KeyZ' || (!tps && c === 'Space')) { i.aim = down && this.state === 'play'; return; }
    if (!down || e.repeat) return;
    if (this.state === 'cutscene') { if (['Space', 'Enter', 'Escape'].includes(c)) this.skipCutscene(); return; }
    if (this.state === 'ending') { if (['Space', 'Enter', 'Escape'].includes(c)) this.finishEdMovie(); return; }
    if (this.state === 'prologue') { if (['Space', 'Enter'].includes(c)) this.start(false); return; }
    if (this.state === 'menu') {
      if (c === 'Escape' || (this.menu === 'inv' && (c === 'Tab' || c === 'KeyI')) || (['get', 'file', 'bench'].includes(this.menu) && ['KeyE', 'KeyF', 'Space', 'Enter'].includes(c) && (this.menu !== 'bench' || c === 'KeyE'))) { e.preventDefault(); this.closeMenu(); }
      return;
    }
    if (this.state !== 'play') return;
    switch (c) {
      case 'Space': case 'KeyB': i.dodge = true; break;
      case 'Enter': this.fire(); break;
      case 'KeyR': this.player.reload(); break;
      case 'KeyE': case 'KeyF': this.interact(); break;
      case 'KeyV': this.player.melee(this.enemies); break;
      case 'KeyQ': i.quickTurn = true; break;
      case 'KeyH': this.quickHeal(); break;
      case 'KeyX': this.useFocus(); break;
      case 'KeyC': this.switchWeapon(); break;
      case 'Digit1': this.player.equipWeapon('gun'); break;
      case 'Digit2': this.player.equipWeapon('shotgun'); break;
      case 'Digit3': this.player.equipWeapon('rocket'); break;
      case 'KeyI': case 'Tab': this.openMenu('inv'); break;
      case 'KeyG': case 'F1': this.guideOn = !this.guideOn; this.ui.guide(this.guideOn); break;
      case 'Escape': case 'KeyP': this.pause(); break;
    }
  }

  switchWeapon() { if (this.isPlaying && this.player.toggleWeapon()) this.ui.toast(WEAPONS[this.player.currentWeapon].name, this.player.currentWeapon); }
  useFocus() { if (this.player.activateFocus()) this.ui.banner('集中', 'blue'); }

  // ---------- メニュー ----------
  openMenu(name, arg) {
    this.menu = name; this.state = 'menu'; this.clearInput(); this.unlock();
    if (name === 'inv') this.ui.openInventory(); if (name === 'bench') this.ui.openBench(); if (name === 'pause') this.ui.openPause(); if (name === 'get') this.ui.openGet(arg); if (name === 'file') this.ui.openFile(arg);
  }
  pause() { this.openMenu('pause'); }
  closeMenu() {
    if (this.menu === 'inv' && !$('file-modal').classList.contains('hidden')) { show('file-modal', false); return; }
    for (const id of ['inventory-modal', 'bench-screen', 'pause-screen', 'item-get-modal', 'file-modal']) show(id, false);
    if (this.state !== 'menu') return;
    this.menu = null; this.state = 'play'; this.lock();
  }
  toggleInventory(open) { if (open) this.openMenu('inv'); else this.closeMenu(); }

  // ============================================================
  // 開始・保存
  // ============================================================
  prologue(diff) { this.difficulty = diff; this.state = 'prologue'; show('title-screen', false); show('prologue', true); this.wakeAudio(); }
  wakeAudio() { this.sound.init(); this.sound.resume(); this.sound.startAmbientDrone(); }

  begin() {
    this.wakeAudio(); this.titleEnemy = null;
    if (this.isTouchMode) TouchControls.enterImmersive();
    show('title-screen', false); show('prologue', false); show('hud', true);
    this.player.damageScale = DIFF[this.difficulty].dmg; this.player.model.visible = true;
    this.state = 'play'; this.ui.guide(this.guideOn); this.lock();
    clearTimeout(this.guideTimer); this.guideTimer = setTimeout(() => { if (this.guideOn) { this.guideOn = false; this.ui.guide(false); } }, 40000);
  }

  start(debug = false) {
    this.player.debugMode = !!debug; this.begin();
    this.loadRoom('lobby', new THREE.Vector3(0, 0, 6), Math.PI);
    this.sound.playFile('assets/audio/game_start.mp3', 0.9);
    this.showSubtitle(debug ? '【DEBUG MODE】体力0で自動全回復が有効です' : 'めっし「けすじー、どこだ……。まずはこの病院を調べよう」', 4200);
  }

  continueGame() { const s = store.get(SAVE_KEY); if (!s) return; this.difficulty = s.difficulty; this.begin(); this.restore(s); }

  snapshot(room, pos, rot) {
    const p = this.player, sm = this.stageManager;
    return JSON.parse(JSON.stringify({
      room, pos: [pos.x, pos.z], rot, difficulty: this.difficulty, playTime: this.playTime, debug: p.debugMode, inventory: this.inventory, files: this.files, flags: this.storyFlags,
      defeated: [...this.defeatedEnemies], collected: [...sm.collectedItems], unlocked: [...sm.unlockedDoors], drops: sm.drops,
      p: { hp: p.hp, maxHp: p.maxHp, ammo: p.ammo, reserveAmmo: p.reserveAmmo, shotgunAmmo: p.shotgunAmmo, reserveShells: p.reserveShells, hasShotgun: p.hasShotgun, hasRocketLauncher: p.hasRocketLauncher, currentWeapon: p.currentWeapon, upgrades: p.upgrades, focus: p.focus }, stats: p.stats
    }));
  }

  restore(s, keepStats) {
    const p = this.player, sm = this.stageManager, st = p.stats; s = JSON.parse(JSON.stringify(s));
    this.difficulty = s.difficulty; if (!keepStats) this.playTime = s.playTime; this.inventory = s.inventory; this.files = s.files; this.storyFlags = s.flags;
    this.defeatedEnemies = new Set(s.defeated); sm.collectedItems = new Set(s.collected); sm.unlockedDoors = new Set(s.unlocked); sm.drops = s.drops;
    const w = s.p.currentWeapon; Object.assign(p, s.p); p.stats = keepStats ? st : s.stats; p.debugMode = s.debug; p.damageScale = DIFF[s.difficulty].dmg;
    const hp = p.hp; p.revive(); p.hp = Math.max(hp, Math.round(p.maxHp * 0.6));
    p.currentWeapon = 'gun'; p.equipWeapon(w);
    this.loadRoom(s.room, new THREE.Vector3(s.pos[0], 0, s.pos[1]), s.rot);
  }

  // ============================================================
  // 部屋
  // ============================================================
  loadRoom(roomId, spawnPos, spawnRot, noSave) {
    this.enemies.forEach(e => e.destroy()); this.enemies = [];
    const p = this.player, sm = this.stageManager, pos = spawnPos ? spawnPos.clone() : new THREE.Vector3(0, 0, 6), rot = spawnRot === undefined ? Math.PI : spawnRot;
    let idx = 0; const D = DIFF[this.difficulty];
    sm.loadRoom(roomId, p, this.cameraDirector, data => {
      const id = `${roomId}_enemy_${idx++}_${data.type || 'normal'}`;
      if (this.defeatedEnemies.has(id)) return;
      const z = new ZombieKesuji(this.scene, this.sound, data); z.enemyId = id; z.load(this.zombieTemplateGltf);
      if (z.type !== 'snake_boss') { z.hp = Math.round(z.hp * D.hp); z.maxHp = Math.round(z.maxHp * D.hp); } z.speed *= D.speed;
      this.enemies.push(z);
    });
    if (roomId === 'clinic' && this.storyFlags.firstEncounterDone) sm.spawnItem('clinic_key', new THREE.Vector3(-1.1, 0.2, -3.5), '診察室の認証キー', 'clinic_key_drop');
    p.position.copy(pos); p.rotationY = p.legYaw = rot; p.ceilingH = sm.bounds.H; p.aimPitch = 0; p.rockets.forEach(r => this.scene.remove(r.m)); p.rockets = [];
    p.unstick(sm.colliders); this.cameraDirector.reset(rot, p.position);
    this.applyMood(); this.renderer.shadowMap.needsUpdate = true;
    this.slowT = this.hitStopT = 0;
    if (!noSave) {
      this.storyFlags[`seen_${roomId}`] = true; if (roomId === 'cabin') sm.unlockedDoors.add('seen_cabin');
      this.roomSnap = this.snapshot(roomId, p.position, rot);
      if (!p.debugMode) store.set(SAVE_KEY, this.roomSnap);
      this.ui.lastObj = null; this.ui.objT = 0;
    }
  }

  transitionThroughDoor(door) {
    if (this.state !== 'play') return;
    if (door.locked) {
      if (!door.reqKey || !this.has(door.reqKey)) {
        if (performance.now() - (this.lockedAt || 0) < 450) return;
        this.lockedAt = performance.now(); this.sound.playDryFire(); this.showSubtitle(door.lockMsg || '鍵が掛かっている。'); return;
      }
      this.stageManager.unlockDoor(door); this.sound.playJamClick(); this.state = 'door'; this.clearInput();
      this.showSubtitle(`【${ITEM_INFO[door.reqKey].name}】を使ってロックを解除した！`, 1500);
      setTimeout(() => this.executeDoorTransition(door), 900); return;
    }
    this.executeDoorTransition(door);
  }

  executeDoorTransition(door) {
    this.state = 'door'; this.clearInput(); this.sound.playDoor();
    const el = $('door-transition'); el.style.display = 'block'; el.innerHTML = el.innerHTML; // アニメーションを頭から
    setTimeout(() => {
      this.loadRoom(door.targetRoom, door.spawnPos, door.spawnRot);
      this.renderFrame(0.016);
      setTimeout(() => {
        el.style.display = 'none'; this.state = 'play';
        const r = door.targetRoom, l = ENTRY_LINES[r];
        if (r === 'stage5_snake' && !this.storyFlags.stage5CutscenePlayed) { const s = this.enemies.find(e => e.type === 'snake_boss'); if (s) this.startStage5CarCutscene(s); return; }
        if (l && !this.storyFlags[l[0]]) { this.storyFlags[l[0]] = true; this.showSubtitle(l[1], l[2]); }
      }, 160);
    }, 1350);
  }

  // ============================================================
  // 調べる・アイテム
  // ============================================================
  findInteract() {
    const p = this.player.position, sm = this.stageManager, yaw = this.settings.view === 'tps' ? this.cameraDirector.yaw : this.player.rotationY, f = [Math.sin(yaw), Math.cos(yaw)];
    let best = null, bs = 9;
    const test = (kind, o, q, r, bias) => { const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > r) return; const s = d + bias - (d > 0.2 ? (dx * f[0] + dz * f[1]) / d : 1) * 0.7; if (s < bs) { bs = s; best = { kind, o }; } };
    for (const o of sm.gimmicks) if (!o.activated) test('gimmick', o, o.pos, 2.8, -1);
    for (const o of sm.items) if (!o.collected) test('item', o, o.pos, 2.1, 0);
    for (const o of sm.doors) test('door', o, o.position, 2.2, 0);
    for (const o of sm.stations) test('station', o, o.pos, 1.9, 0.1);
    return best;
  }

  interact() {
    const i = this.findInteract(); if (!i) return;
    if (i.kind === 'gimmick') { i.o.activated = true; i.o.onActivate(this); }
    if (i.kind === 'door') this.transitionThroughDoor(i.o);
    if (i.kind === 'station') this.openMenu('bench');
    if (i.kind === 'item') this.pickup(i.o);
  }

  pickup(it) {
    const p = this.player, sm = this.stageManager, t = it.type; let n = 1, id = t;
    it.collected = true; sm.collectedItems.add(it.id); sm.roomGroup.remove(it.group);
    const dr = sm.drops[sm.currentRoom]; if (dr) sm.drops[sm.currentRoom] = dr.filter(d => d.id !== it.id);
    this.sound.playItemGet();
    if (t === 'file') { if (!this.files.includes(it.id)) this.files.push(it.id); this.openMenu('file', it.id); return; }
    if (t === 'ammo') { n = it.amount || 15; p.reserveAmmo += n; }
    else if (t === 'shells') { n = 8; p.reserveShells += n; }
    else if (t === 'shotgun') { p.hasShotgun = true; p.shotgunAmmo = p.maxShotgunMag; p.reserveShells += 7; this.give('shotgun'); p.equipWeapon('shotgun'); }
    else if (t === 'rocket_launcher') {
      id = 'rocket'; p.hasRocketLauncher = true; p.fireCooldown = 0; if (!this.has('rocket')) this.give('rocket'); p.equipWeapon('rocket');
      const s = this.enemies.find(e => e.type === 'snake_boss' && !e.isDead); if (s) s.snakeCycleTimer = Math.max(s.snakeCycleTimer || 0, 99);
    } else if (/key|fuse/.test(t)) { if (!this.has(t)) this.give(t); }
    else { n = t === 'dna' ? it.amount || 1 : 1; this.give(t, n); }
    if (/key|fuse|shotgun|rocket/.test(t)) this.openMenu('get', id); else this.ui.toast(`${ITEM_INFO[t].name}${n > 1 ? ` ×${n}` : ''}`, t);
  }

  quickHeal() {
    if (!this.isPlaying) return; const p = this.player;
    if (p.hp >= p.maxHp) { this.showSubtitle('体力は満タンだ。', 1200); return; }
    const need = p.maxHp - p.hp, order = need > 65 ? ['mix', 'spray', 'herb'] : ['herb', 'mix', 'spray'], id = order.find(i => this.has(i));
    if (id) this.useHeal(id); else this.showSubtitle('回復アイテムを持っていない。', 1500);
  }
  useHeal(id) { const p = this.player; if (p.hp >= p.maxHp || !this.take(id)) return; p.heal(HEALS[id]); if (id === 'mix') p.gainFocus(50); this.ui.toast(`${ITEM_INFO[id].name}を使った`, id); }
  mixHerbs() { if (this.take('herb', 2)) { this.give('mix'); this.sound.playItemGet(); } }
  upgrade(k) {
    const p = this.player, u = UPGRADES[k], lv = p.upgrades[k]; if (lv >= u.max || !this.take('dna', u.cost[lv])) return;
    p.upgrades[k]++; if (k === 'body') { p.maxHp += 20; p.hp += 20; } this.sound.playUpgrade();
  }

  // ============================================================
  // 戦闘イベント
  // ============================================================
  hitStop(t) { this.hitStopT = Math.max(this.hitStopT, t); }
  onZombieHit(e, part) {
    this.ui.hit(part === 'head' || part === 'kick' || e.isDead);
    if (e.type === 'first' && !this.storyFlags.firstCutscenePlayed && !e.isDead) this.startFirstEncounterCutscene(e);
    else if (part === 'leg' && e.isCrawler && !e.isDead && !e.legNoted) { e.legNoted = true; this.showSubtitle('脚部を破壊！ 敵の機動力を奪った！', 2200); }
    if (part === 'head' && e.isDead) this.ui.banner('HEADSHOT', 'gold');
  }
  onEnemyStagger(e) { this.ui.banner(this.isTouchMode ? 'ひるんだ！ 近接で体術' : 'ひるんだ！ [V] 体術'); this.hitStop(0.06); }
  onPerfectDodge(e) { this.slowT = 1.0; this.sound.playPerfect(); this.ui.banner('見切り', 'blue'); if (e && e.poise) e.poise -= 24; }
  onPlayerHurt(from) { this.ui.hurt(from); this.post.params.damage = 1; }

  onEnemyKilled(e) {
    if (e.enemyId) this.defeatedEnemies.add(e.enemyId);
    const p = this.player, sm = this.stageManager, f = this.storyFlags; p.stats.kills++; p.gainFocus(8);
    if (e.type === 'first' && !f.firstEncounterDone) {
      f.firstEncounterDone = true;
      setTimeout(() => { this.showSubtitle('めっし「うそだろ…けすじーが…ゾンビに…！？ 一体ここで何が…」', 4000); sm.spawnItem('clinic_key', new THREE.Vector3(e.position.x + 0.4, 0.2, e.position.z), '診察室の認証キー', 'clinic_key_drop'); }, 1000);
      return;
    }
    const open = (target, msg, n) => {
      sm.doors.filter(d => d.targetRoom === target).forEach(d => sm.unlockDoor(d)); this.slowT = 1.6;
      for (let i = 0; i < n; i++) this.drop('dna', e, i, n);
      setTimeout(() => { this.sound.playItemGet(); this.showSubtitle(msg, 5000); }, 900);
    };
    if (e.type === 'spider_boss' && !f.spiderBossDefeated) { f.spiderBossDefeated = true; open('b3_corridor', '巨大クモけすじーを撃破した！ 奥の【地下研究所への機密隔壁扉】のロックが解除された！', 4); return; }
    if (e.type === 'mecha_boss' && sm.currentRoom === 'b3_core' && !f.mechaBossDefeated) { f.mechaBossDefeated = true; open('stage4_escape', '機甲けすじーを撃破した！ 奥の【地上脱出路へのエレベーター】のロックが解除された！', 4); return; }
    if (e.type === 'snake_boss' && !f.snakeBossDefeated) {
      f.snakeBossDefeated = true; this.fx.explosion(new THREE.Vector3(e.position.x, 2.2, e.position.z), 2.4); this.sound.playExplosion(); this.slowT = 2.2; this.showSubtitle('ロケットランチャー直撃！！ 蛇けすじーを木っ端微塵に撃破した！！', 4000);
      setTimeout(() => this.gameClear(), 4200); return;
    }
    // ドロップ：弾が少ないほど弾薬が出やすい
    const dna = { chimera: 2, slime_cluster: 1, beam_walker: 1, clone: 0.6, cerberus: 0.5, normal: 0.4, crow: 0.25 }[e.type] || 0;
    if (Math.random() < dna) this.drop('dna', e, 0, 2);
    const total = p.ammo + p.reserveAmmo, low = total < 25 ? 0.35 : 0;
    if (Math.random() < DIFF[this.difficulty].drop + low) this.drop(p.hp < p.maxHp * 0.4 && !this.has('herb') && Math.random() < 0.5 ? 'herb' : p.hasShotgun && total > 25 && Math.random() < 0.5 ? 'shells' : 'ammo', e, 1, 2);
  }

  drop(type, e, i, n) {
    const B = this.stageManager.bounds, a = i / n * 6.28 + 0.6, c = (v, m) => Math.max(-m / 2 + 0.7, Math.min(m / 2 - 0.7, v));
    let x = c(e.position.x + Math.cos(a) * 0.6, B.W), z = c(e.position.z + Math.sin(a) * 0.6, B.L); const q = new THREE.Vector3(x, 0, z);
    if (this.player.checkCollision(q, this.stageManager.colliders)) { x = e.position.x; z = e.position.z; }
    this.stageManager.dropItem(type, x, z, ITEM_INFO[type].name);
  }

  onSnakeDamageThresholdReached() { this.stageManager.triggerCarExplosionForRPG(this); this.fx.shake = 1; }
  triggerSnakeSwallowGameOver() { this.swallowedDeath = true; this.player.stats.deaths++; this.sound.playBite(); }

  // ============================================================
  // カットシーン
  // ============================================================
  beginCutscene(mode, enemy, caption) {
    this.cutscene = { active: true, mode, enemy, timer: 0, voicePlayed: false };
    this.state = 'cutscene'; this.clearInput(); this.player.hideRig(true); this.player.isAiming = false;
    enemy.state = 'cutscene'; enemy.hasSpottedPlayer = true; enemy.mesh.traverse(c => { c.frustumCulled = false; });
    $('cutscene-overlay').style.display = 'block'; $('cutscene-caption').textContent = caption; show('hud', false); $('subtitle-box').style.display = 'none';
  }
  startFirstEncounterCutscene(e) { this.storyFlags.firstCutscenePlayed = true; this.beginCutscene('first', e, 'めっし「けすじー……！？ おい、お前なのか……！？」'); e.playAction('Armature|clip0|baselayer', 0.1); }
  startStage5CarCutscene(e) {
    this.storyFlags.stage5CutscenePlayed = true; this.beginCutscene('stage5_car', e, 'めっし「よし、4WD車両で廃病院から脱出したぞ！ このまま一気にK市ハイウェイを抜ける……！」');
    this.player.model.visible = false; e.position.set(0, 0, -6); this.stageManager.stage5Rubble.visible = false;
  }
  skipCutscene() { const c = this.cutscene; if (c.active && c.timer > 0.4) c.timer = 99; }

  updateCutscene(dt) {
    const cs = this.cutscene, e = cs.enemy, cam = this.camera, L = this.cutsceneLight, sm = this.stageManager, t = (cs.timer += dt);
    const shot = (pos, fov, look) => { cam.position.copy(pos); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(look); };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    if (cs.mode === 'stage5_car') {
      const car = sm.stage5CarGroup;
      if (t < 2.6) {
        const p = t / 2.6, z = 30 - 18.8 * (1 - (1 - p) * (1 - p) * 0.55 - (1 - p) * 0.45);
        car.position.set(Math.sin(t * 28) * 0.02, Math.abs(Math.sin(t * 22)) * 0.025, z); sm.stage5CarHeadlight.pos.set(0, 1.3, z - 4.4);
        shot(V(2.9, 1.2, z - 5.2), 52, V(0, 1.05, z - 0.4)); L.position.set(2.4, 2.4, z - 4); L.intensity = 2.0; e.mesh.position.set(0, -6, -6);
      } else if (t < 6) {
        if (!cs.voicePlayed) { cs.voicePlayed = true; sm.stage5Rubble.visible = true; this.sound.playExplosion(); this.sound.playKesujiSpot(); this.fx.explosion(V(0, 0.4, -6), 1.6); this.fx.shake = 1; $('cutscene-caption').textContent = '最終変異体　蛇けすじー'; }
        car.position.set(0, 0, 11.2); car.rotation.x = Math.sin(Math.min(1, (t - 2.6) / 0.6) * Math.PI) * 0.05; sm.stage5CarHeadlight.pos.set(0, 1.4, 6.8);
        const r = Math.min(1, (t - 2.6) / 1.3), ease = 1 - Math.pow(1 - r, 3), p = Math.min(1, (t - 2.6) / 3), s = p * p * (3 - 2 * p);
        e.position.set(0, 0, -6); e.rotationY = 0; e.state = 'cutscene'; e.update(dt, this.player.position, this.player, sm.colliders, this.enemies); e.mesh.position.y = -4.8 * (1 - ease);
        if (r < 1 && Math.random() < 0.5) this.fx.smoke(V((Math.random() - 0.5) * 2.4, 0.2, -5.6), 2, 0.9, 0.2, 1);
        shot(V(Math.sin(s * 1.9) * 2.4, 0.7 + s * 1.7, 1.6 - s * 1.2), 50 - s * 6, V(0, 1.4 + s * 2.0, -6)); cam.rotateZ(Math.sin(t * 40) * this.fx.shake * 0.01); L.position.set(2.2, 3.4, -1.8); L.intensity = 3.0;
      } else {
        car.position.set(0, 0, 11.2); car.rotation.x = 0; sm.stage5Rubble.visible = true; sm.stage5CarHeadlight.pos.set(0, 1.4, 6.8); this.player.model.visible = true;
        this.player.position.set(-2.2, 0, 6.6); this.player.rotationY = this.player.legYaw = Math.PI; e.position.set(0, 0, -6); e.mesh.position.set(0, 0, -6); e.snakeActionTimer = 1.6;
        this.endCutscene(e, Math.PI); this.showSubtitle('けすじーが縦に連結した【蛇けすじー】だ！ まずは銃撃でダメージを与えろ！', 4800);
      }
      return;
    }
    e.update(dt, this.player.position, this.player, sm.colliders, this.enemies);
    const rot = 0.35, f = V(Math.sin(rot), 0, Math.cos(rot)), P = e.position;
    if (t < 1.2) {
      const p = t / 1.2, s = p * p * (3 - 2 * p), r0 = Math.PI * 0.85; e.rotationY = r0 + (rot - r0) * s; e.mesh.rotation.y = e.rotationY;
      const d = 1.9 - 0.45 * s, c = V(P.x + f.x * d + 0.3 * (1 - s), 1.4, P.z + f.z * d); shot(c, 48 - 4 * s, V(P.x, 1.45, P.z)); L.position.copy(c).add(V(0.7, 0.35, 0)); L.intensity = 1.1;
    } else if (t < 4) {
      if (!cs.voicePlayed) { cs.voicePlayed = true; this.sound.playKesujiSpot(); $('cutscene-caption').textContent = '寄生変異体　けすじー'; }
      e.rotationY = rot; e.mesh.rotation.y = rot; const k = 1 - Math.pow(1 - Math.min(1, (t - 1.2) / 1.9), 3), d = 1.45 - 0.45 * k, c = V(P.x + f.x * d, 1.43 + 0.05 * k, P.z + f.z * d);
      shot(c, 44 - 4 * k, V(P.x, 1.5, P.z)); L.position.copy(c).add(V(0.6, 0.3, 0)); L.intensity = 1.2;
    } else {
      e.playAction(e.getMoveAnimName(), 0.2);
      this.endCutscene(e, Math.atan2(P.x - this.player.position.x, P.z - this.player.position.z));
      this.showSubtitle(this.isTouchMode ? '頭を狙え！ 近づかれたら【回避】' : '頭を狙え！ 攻撃の直前に頭が赤く光る。そこで [回避] すれば見切れる', 5200);
    }
  }

  endCutscene(e, yaw) {
    this.cutscene.active = false; this.cutsceneLight.intensity = 0; $('cutscene-overlay').style.display = 'none'; show('hud', true); this.player.hideRig(false);
    e.state = 'chase'; e.attackCooldown = 0.8; this.player.rotationY = this.player.legYaw = yaw; this.cameraDirector.reset(yaw, this.player.position); this.state = 'play'; this.lock();
  }

  showSubtitle(t, ms) { this.ui.subtitle(t, ms); }

  // ============================================================
  // メインループ
  // ============================================================
  loop() {
    requestAnimationFrame(() => this.loop());
    const real = Math.min(this.clock.getDelta(), 0.1);
    this.time += real;
    if (this.state === 'play') this.updatePlay(real);
    else if (this.state === 'cutscene') { this.updateCutscene(real); this.stageManager.update(real, this.camera); }
    else if (this.state === 'dead') this.updateDead(real);
    else if (this.state === 'title' || this.state === 'prologue') this.updateTitle(real);
    else if (this.state === 'menu' || this.state === 'ending' || this.state === 'result') { if ((this.idleT = (this.idleT || 0) + real) < 0.2) return; this.idleT = 0; if (this.state !== 'menu') return; }
    this.renderFrame(real);
  }

  updateTitle(dt) {
    const t = this.time * 0.18, e = this.titleEnemy; if (!e) return;
    e.update(dt, new THREE.Vector3(0, 0, 60), this.player, this.stageManager.colliders, []); e.mesh.rotation.y = -0.35 + Math.sin(t * 2) * 0.08;
    this.camera.position.set(-0.75 + Math.sin(t) * 0.12, 1.42 + Math.sin(t * 1.3) * 0.03, 4.1 + Math.cos(t * 0.8) * 0.12); this.camera.fov = 42; this.camera.updateProjectionMatrix(); this.camera.lookAt(0.0, 1.32, 1.2);
    this.cutsceneLight.position.set(2.7, 2.6, 0.6); this.cutsceneLight.intensity = 1.9 + (Math.sin(this.time * 9) * Math.sin(this.time * 2.3) > 0.72 ? -1.4 : 0); this.stageManager.update(dt, this.camera);
  }

  updatePlay(real) {
    const p = this.player, sm = this.stageManager, cam = this.cameraDirector;
    if (this.cutsceneLight.intensity) this.cutsceneLight.intensity = 0;
    this.playTime += real;
    this.hitStopT = Math.max(0, this.hitStopT - real); this.slowT = Math.max(0, this.slowT - real); p.focusT = Math.max(0, p.focusT - real);
    const stop = this.hitStopT > 0 ? 0.05 : 1, slow = this.slowT > 0 ? 0.32 : p.focusT > 0 ? 0.35 : 1;
    const pdt = real * stop * (slow < 1 ? 0.75 : 1), edt = real * stop * slow;

    this.autoAim = Math.max(0, this.autoAim - real); this.fireBuf = Math.max(0, this.fireBuf - real);
    const aim = this.input.aim; if (this.autoAim > 0) this.input.aim = true;
    if (this.input.fireHeld) this.fire();
    p.update(pdt, this.input, sm.colliders, this.enemies);
    if (this.fireBuf > 0 && p.isAiming && p.aimBlend > 0.7 && p.fireCooldown <= 0) { if (p.shoot(this.enemies, sm.colliders, (e, h) => this.onZombieHit(e, h))) this.fireBuf = 0; else if (p.reloadT <= 0) this.fireBuf = 0; }
    this.input.aim = aim;
    if (this.state !== 'play') return;

    for (const e of this.enemies) {
      e.update(edt, p.position, p, sm.colliders, this.enemies);
      if (this.state !== 'play') return;
      if (e.type === 'first' && !this.storyFlags.firstCutscenePlayed && !e.isDead && p.position.distanceTo(e.position) < 4.6) { this.startFirstEncounterCutscene(e); return; }
    }
    cam.shake = this.fx.shake * this.settings.shake;
    if (this.settings.view === 'tps') { cam.updateTPS(p, pdt, sm.colliders, sm.bounds.H); p.model.visible = cam.playerDist > 0.62; } else { p.model.visible = true; cam.update(p.position, real); cam.applyShake(real); }
    p.lateUpdate(pdt, this.enemies, sm.colliders);
    sm.update(edt, this.camera);

    // 緊張度
    if ((this.musicT -= real) <= 0) {
      this.musicT = 0.3; const act = this.enemies.filter(e => !e.isDead && e.hasSpottedPlayer), boss = sm.music !== 'calm' && this.enemies.some(e => e.isBoss && !e.isDead);
      this.sound.setMusic(boss && act.length ? sm.music : 'calm', act.length ? 1 : 0.02, sm.mood.weather === 'rain');
    }
    if (p.getStatus() === 'DANGER' && (this.heartT -= real) <= 0) { this.heartT = 0.85; this.sound.playHeartbeat(); }
    this.ui.update(real);
    this.adapt(real);
    if (p.isDead) this.gameOver();
  }

  updateDead(dt) {
    const p = this.player; p.deathT += dt * 0.8; p.isAiming = false; p.lateUpdate(dt * 0.5, this.enemies, this.stageManager.colliders);
    if (this.settings.view === 'tps') { const y = this.cameraDirector.yaw + dt * 0.12; this.cameraDirector.yaw = y; this.cameraDirector.pitch += (-0.35 - this.cameraDirector.pitch) * dt; this.cameraDirector.updateTPS(p, dt, this.stageManager.colliders, this.stageManager.bounds.H); }
    for (const e of this.enemies) if (!e.isDead) { if (e.currentAction) e.currentAction.timeScale = 0.3; e.updateFlash(dt); }
    this.stageManager.update(dt, this.camera);
  }

  // 重い端末では自動で解像度を下げる
  adapt(dt) {
    this.fA = (this.fA || 0.016) * 0.97 + dt * 0.03; this.adT = (this.adT || 0) + dt;
    if (this.adT < 2.5) return; this.adT = 0;
    if (this.fA > 0.026 && this.ratio > 0.55) { this.ratio = Math.max(0.55, this.ratio * 0.85); this.resize(); }
    else if (this.fA < 0.0135 && this.ratio < Math.min(devicePixelRatio || 1, this.ratioCap) - 0.01) { this.ratio = Math.min(devicePixelRatio || 1, this.ratioCap, this.ratio * 1.1); this.resize(); }
  }

  renderFrame(dt) {
    const p = this.player, S = this.stageManager, title = this.state === 'title' || this.state === 'prologue', cut = this.cutscene.active || title;
    // 懐中電灯
    const dir = p.isAiming || this.settings.view === 'tps' ? p.getAimDirection() : new THREE.Vector3(Math.sin(p.rotationY), -0.06, Math.cos(p.rotationY));
    if (this.settings.view === 'tps' && !p.isAiming) dir.y -= 0.05;
    this.lightDir.lerp(dir, Math.min(1, dt * 14)).normalize();
    const y = p.rotationY, F = this.flashlight, o = p.isAiming && p.gun ? p.gunPoint(0, 0.02, 0.25) : new THREE.Vector3(p.position.x + Math.sin(y) * 0.34 + Math.cos(y) * 0.12, 1.32, p.position.z + Math.cos(y) * 0.34 - Math.sin(y) * 0.12);
    F.position.lerp(o, Math.min(1, dt * 25)); if (F.position.distanceTo(o) > 1) F.position.copy(o);
    F.target.position.copy(F.position).addScaledVector(this.lightDir, 5); F.intensity = cut ? 0 : 6.5;
    this.fill.position.copy(this.camera.position).setY(Math.min(S.bounds.H - 0.3, this.camera.position.y + 0.5)); this.fill.intensity = cut ? 0 : 0.34;
    if (this.sun.intensity) { const m = S.mood.sun, c = cut ? this.camera.position : p.position; this.sun.target.position.set(Math.round(c.x), 0, Math.round(c.z)); this.sun.position.copy(this.sun.target.position).add(new THREE.Vector3(m[2], m[3], m[4]).multiplyScalar(2)); }
    S.lights.update(dt, this.time, cut ? this.camera.position : p.position);
    this.fx.update(this.state === 'play' && (this.slowT > 0 || p.focusT > 0) ? dt * 0.4 : dt, this.time, this.camera, F.position, this.lightDir, !cut);
    const q = this.post.params; q.damage = Math.max(0, q.damage - dt * 1.6); q.danger = !cut && p.getStatus() === 'DANGER' ? 1 : 0;
    const fo = this.state === 'play' && (this.slowT > 0 || p.focusT > 0) ? 1 : 0; q.focus += (fo - q.focus) * Math.min(1, dt * 9); q.aberration = Math.max(q.damage * 0.8, q.focus * 0.4);
    this.post.render(this.scene, this.camera, this.time);
  }

  // ============================================================
  // ゲームオーバー・エンディング
  // ============================================================
  gameOver() {
    this.state = 'dead'; this.unlock(); this.clearInput(); show('hud', false); this.sound.setMusic('calm', 0, false);
    const c = CHAPTERS[chapterOf(this.stageManager.currentRoom)];
    $('game-over-chapter-msg').textContent = this.swallowedDeath ? '蛇けすじーに丸呑みにされてしまった……。赤い帯が伸びたら、横へ走るか回避でかわそう。' : 'めっしの意識は暗闇へと沈んでいった……'; this.swallowedDeath = false;
    $('retry-btn').textContent = `${c.title} の最初からやり直す`;
    setTimeout(() => { if (this.state === 'dead') show('game-over-screen', true); }, 1500);
  }

  resume() {
    const p = this.player, st = p.stats; show('game-over-screen', false); show('hud', true); this.ui.guide(this.guideOn);
    p.reserveAmmo = Math.max(p.reserveAmmo, 30); p.ammo = p.maxMag; if (p.hasShotgun) { p.shotgunAmmo = p.maxShotgunMag; p.reserveShells = Math.max(p.reserveShells, 8); }
    if (!p.hasRocketLauncher) this.stageManager.collectedItems.delete('stage5_rpg_drop');
    p.stats = st; this.post.params.damage = 0; this.state = 'play'; this.lock();
  }
  retryRoom() { this.restore(this.roomSnap, true); this.resume(); }
  retryCurrentChapter() { // キーアイテム・武器は引き継ぐ
    const c = CHAPTERS[chapterOf(this.stageManager.currentRoom)]; this.player.revive(); this.loadRoom(c.room, new THREE.Vector3(c.pos[0], 0, c.pos[1]), c.rot); this.resume();
    this.showSubtitle(`${c.title} の最初から再開（持ち物は引き継ぎ）`, 3800);
  }

  gameClear() {
    this.state = 'ending'; this.unlock(); this.sound.stopMusic(); show('hud', false); show('clear-screen', false); $('subtitle-box').style.display = 'none'; if (!this.player.debugMode) store.del(SAVE_KEY);
    show('ed-movie-overlay', true); const v = $('ed-video'); v.currentTime = 0; v.volume = this.settings.master; v.onended = () => this.finishEdMovie(); v.onerror = () => this.finishEdMovie();
    const pr = v.play(); if (pr) pr.catch(err => console.warn('ED movie:', err.message));
  }
  finishEdMovie() { if (this.state !== 'ending') return; $('ed-video').pause(); show('ed-movie-overlay', false); this.showResultScreen(); }

  showResultScreen() {
    this.state = 'result'; const s = this.player.stats, acc = s.shots ? s.hits / s.shots : 0, m = Math.floor(this.playTime / 60);
    let pt = 100 - s.deaths * 10 - Math.min(24, s.damage / 25) - Math.max(0, Math.min(20, (m - 25) * 0.8)) - Math.max(0, (0.75 - acc) * 30) + Math.min(10, s.finish * 0.6) + Math.min(6, s.perfect) + (this.difficulty === 'hard' ? 8 : this.difficulty === 'easy' ? -8 : 0);
    const rank = this.player.debugMode ? '-' : pt >= 98 ? 'S+' : pt >= 88 ? 'S' : pt >= 74 ? 'A' : pt >= 58 ? 'B' : 'C';
    const row = (a, b) => `<div><span>${a}</span><span>${b}</span></div>`;
    $('result-box').innerHTML = `<div class="rank">RANK <b>${rank}</b></div>` + row('難易度', this.player.debugMode ? 'DEBUG' : DIFF[this.difficulty].name) + row('クリア時間', `${m}分${String(Math.floor(this.playTime % 60)).padStart(2, '0')}秒`) + row('撃破数', s.kills) + row('命中率', `${Math.round(Math.min(1, acc) * 100)}%`) + row('ヘッドショット', s.heads) + row('体術 / 見切り', `${s.finish} / ${s.perfect}`) + row('受けたダメージ', s.damage) + row('死亡回数', s.deaths) + row('ファイル', `${this.files.length} / ${Object.keys(FILES).length}`);
    show('clear-screen', true); this.sound.playFile('assets/audio/voice_message.ogg', 0.9);
  }
}
window.GameApp = GameApp;
