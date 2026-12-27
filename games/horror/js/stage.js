// K-CITY INCIDENT REMAKE - ステージ構築（全13ルーム）
// 部屋の寸法・扉・鍵・アイテムの位置関係は旧版を踏襲し、見た目を全面的に作り直している

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

const ROOM_BUILDERS = {
  lobby: 'buildLobby', clinic: 'buildClinic', lab: 'buildLab', courtyard: 'buildCourtyard', cabin: 'buildCabin',
  trailer: 'buildTrailer', garage: 'buildGarage', warehouse: 'buildWarehouse', b3_corridor: 'buildB3Corridor',
  b3_experiment: 'buildB3Experiment', b3_core: 'buildB3Core', stage4_escape: 'buildStage4', stage5_snake: 'buildStage5'
};

const ROOM_NAMES = {
  lobby: '廃病院・エントランス', clinic: '診察室', lab: '地下研究病棟', courtyard: '裏手の中庭', cabin: '木造の小屋',
  trailer: '研究トレーラー', garage: '廃ガレージ', warehouse: '大型倉庫', b3_corridor: '第1培養回廊',
  b3_experiment: '生体機甲実験室', b3_core: '中央実験炉', stage4_escape: '最終脱出路', stage5_snake: 'K市ハイウェイ'
};

// 空気感（環境光・霧・色調・天候・音楽）
const ROOM_MOODS = {
  hospital: { sky: 0x5f7f8f, ground: 0x2a241c, amb: 0.34, fog: 0x0b1214, dens: 0.034, grade: { tint: [0.98, 1.02, 0.98], exposure: 1.15, saturation: 0.95 } },
  lab: { sky: 0x4f8f86, ground: 0x142420, amb: 0.34, fog: 0x071412, dens: 0.034, grade: { tint: [0.92, 1.05, 1.0], exposure: 1.15 } },
  outdoor: { sky: 0x5570a8, ground: 0x1c1a18, amb: 0.42, fog: 0x0b1220, dens: 0.026, sun: [0x86a8ff, 0.62, -6, 10, 5], weather: 'rain', grade: { tint: [0.95, 0.99, 1.08], exposure: 1.2, saturation: 0.95 } },
  cabin: { sky: 0x8a6238, ground: 0x2c1c10, amb: 0.30, fog: 0x140c06, dens: 0.034, grade: { tint: [1.07, 1.0, 0.9], exposure: 1.1 } },
  industrial: { sky: 0x6c7a88, ground: 0x282420, amb: 0.33, fog: 0x0c0f12, dens: 0.026, grade: { tint: [1.03, 1.0, 0.95], exposure: 1.15 } },
  facility: { sky: 0x5a86a4, ground: 0x182026, amb: 0.36, fog: 0x08121a, dens: 0.026, grade: { tint: [0.93, 1.02, 1.08], exposure: 1.15 } },
  core: { sky: 0x8a5a54, ground: 0x241414, amb: 0.36, fog: 0x160a0a, dens: 0.020, grade: { tint: [1.06, 0.98, 0.96], exposure: 1.15 } },
  highway: { sky: 0x5c74a8, ground: 0x231d18, amb: 0.46, fog: 0x0c1220, dens: 0.017, sun: [0x90acff, 0.55, 5, 10, 6], weather: 'rain', grade: { tint: [1.0, 0.99, 1.05], exposure: 1.2 } }
};

class StageManager {
  constructor(scene, soundManager) {
    this.scene = scene;
    this.sound = soundManager;
    this.currentRoom = null;
    this.roomGroup = new THREE.Group();
    this.scene.add(this.roomGroup);

    this.colliders = [];
    this.items = [];
    this.doors = [];
    this.gimmicks = [];
    this.stations = [];
    this.explosives = [];

    // 部屋移動しても取得済みアイテム・解錠済みドアが復活しない永続管理
    this.collectedItems = new Set();
    this.unlockedDoors = new Set();
    this.drops = {}; // 部屋ごとの敵ドロップ（拾うまで残る）
    this.roomItemIndex = 0;
    this.lights = null; // GameApp が LightPool を渡す
    this.fx = null;
    this.animated = [];
    this.fires = [];
    this.time = 0;
  }

  loadRoom(roomId, player, cam, onEnemySpawn) {
    while (this.roomGroup.children.length) {
      const o = this.roomGroup.children[0];
      this.roomGroup.remove(o);
      o.traverse(c => { if (c.userData.ownGeo && c.geometry) c.geometry.dispose(); });
    }
    this.colliders = []; this.items = []; this.doors = []; this.gimmicks = []; this.stations = []; this.explosives = [];
    this.animated = []; this.fires = [];
    this.stage5ExplosionFx = null;
    this.roomItemIndex = 0;
    this.lights.clear();
    this.fx.clearRoom();
    this.currentRoom = roomId;
    this.k = new Kit(this.lights);
    this.k.seed = roomId.length * 7919 + 13;
    this.k.colliders = this.colliders;
    this.bounds = { W: 10, L: 10, H: 4 };
    this.mood = ROOM_MOODS.hospital;
    this.music = 'calm';
    this.spawnEnemy = onEnemySpawn || (() => {});

    this[ROOM_BUILDERS[roomId]](player, cam);
    this.k.flush(this.roomGroup);
    (this.drops[roomId] || []).forEach(d => this.spawnItem(d.type, V3(d.x, d.y, d.z), d.name, d.id));
  }

  size(W, L, H, mood) { this.bounds = { W, L, H }; this.mood = ROOM_MOODS[mood]; }
  enemy(type, x, z, rotationY = 0, extra = {}) { this.spawnEnemy(Object.assign({ type, position: V3(x, 0, z), rotationY }, extra)); }
  zone(id, x0, x1, z0, z1, cam, look, fov) { return { id, minX: x0, maxX: x1, minZ: z0, maxZ: z1, camPos: V3(...cam), lookAt: V3(...look), followPlayer: true, fov }; }

  // ============================================================
  // STAGE 1
  // ============================================================
  buildLobby(player, cam) {
    const W = 16, L = 18, H = 4.2, k = this.k;
    this.size(W, L, H, 'hospital');
    k.room({ W, L, H, floor: 'tile', wall: 'plaster', low: 'wainscot' });

    // 受付カウンター
    k.at(3.5, 0, 2.0, 0, () => {
      k.box('counterWood', 5.0, 0.98, 0.9, 0, 0.5, -0.1); k.box('darkWood', 5.2, 0.07, 1.25, 0, 1.075, 0, 0, 0.03);
      for (let i = -2; i <= 2; i++) k.box('darkWood', 0.86, 0.68, 0.04, i * 0.97, 0.52, 0.36, 0, 0.012);
      k.box('blackMetal', 5.0, 0.12, 0.92, 0, 0.06, -0.1); k.box('steel', 5.05, 0.02, 0.03, 0, 0.98, 0.37, 0, 0);
      k.monitor(1.5, 1.11, -0.1, Math.PI + 0.3, false); k.papers(-1.4, 0, 7, 0.45, 1.115);
      k.box('paintRed', 0.24, 0.05, 0.3, -2.0, 1.14, 0.1, 0.3); k.cyl('steel', 0.05, 0.06, 0.04, 0.6, 1.13, 0.3);
      k.shade(0, 0, 5.1, 1.2);
    });
    k.col(3.5, 2.0, 5.0, 1.2, 1.1);
    k.sign(['受 付  RECEPTION'], 2.4, 0.42, 3.5, 3.0, 1.4, 0, { bg: '#1d4b40', fg: '#e6efe2' });
    k.box('paintDark', 2.5, 0.5, 0.06, 3.5, 3.0, 1.36); k.rod('blackMetal', [2.5, 3.2, 1.36], [2.5, H, 1.36], 0.012); k.rod('blackMetal', [4.5, 3.2, 1.36], [4.5, H, 1.36], 0.012);
    k.chair(4.4, 0.6, 2.4, true); k.chair(2.4, 0.7, 0.4);
    // 受付裏のカルテ棚
    k.shelf(7.55, -0.8, 3.0, 2.3, 0.45, -Math.PI / 2, 'paintGrey', 'files'); k.col(7.55, -0.8, 0.6, 3.0, 2.3);

    // 柱
    const pillar = (x, z) => { k.box('plaster', 0.7, H, 0.7, x, H / 2, z, 0, 0.03); k.box('wainscot', 0.76, 1.15, 0.76, x, 0.575, z); k.shade(x, z, 0.8, 0.8); k.col(x, z, 0.76, 0.76, H); };
    pillar(-7.3, 1.0);
    pillar(7.3, 5.0);

    // 倒れたストレッチャー・待合椅子
    k.stretcher(-4.0, -3.0, 0.4); k.colliders.push(new THREE.Box3(V3(-4.65, 0, -4.1), V3(-3.35, 0.9, -1.9)));
    k.stain('pool', -3.0, -2.2, 1.9); k.stain('blood', -2.2, -0.6, 1.6);
    k.bench(-4.6, 4.6, 2.8, 0); k.col(-4.6, 4.6, 2.8, 0.6, 0.9);
    k.bench(-7.55, 3.9, 2.2, Math.PI / 2); k.col(-7.5, 3.9, 0.7, 2.2, 0.9);
    k.plant(-7.3, 8.2); k.col(-7.3, 8.2, 0.5, 0.5, 1);
    k.plant(7.3, 8.2, false); k.col(7.3, 8.2, 0.5, 0.5, 1);
    k.papers(0.8, 5.0, 14, 2.0); k.papers(-1, -5, 10, 1.6); k.rubble(5.6, -6.6, 1.1, 22);
    // 車椅子がわりの点滴台、消火器、案内板
    k.iv(-2.6, -4.2); k.extinguisher(1.5, 1.0, -8.85); k.extinguisher(-7.82, 1.0, -3.4);
    k.sign(['← 診察室', '地下病棟 ↑', '受付 →'], 1.3, 0.9, 2.6, 1.95, -8.93, 0, { bg: '#dfe0d2', fg: '#20443a', h: 354 });
    k.sign(['K市 総合病院', '面会時間 13:00-19:00'], 1.5, 0.75, -4.2, 2.0, 8.93, Math.PI, { bg: '#c9ceb9', fg: '#24332b' });
    k.sign(['手洗い・うがい', '忘れずに！'], 0.7, 0.95, -7.93, 1.9, -5.6, Math.PI / 2, { bg: '#d7b95d', fg: '#4a2a14', w: 360 });
    k.exitSign(0, 2.95, -8.9, 0);
    k.splat(-7.92, 1.5, -6.7, 1.7, Math.PI / 2); k.splat(3.8, 1.3, -8.92, 1.2, 0);
    // 塞がれた正面玄関
    k.at(0, 0, 8.86, Math.PI, () => {
      for (const s of [-1, 1]) { k.box('paintDark', 1.35, 2.7, 0.08, s * 0.72, 1.35, 0); k.plane('glass', 0.95, 1.8, s * 0.72, 1.5, 0.05); k.box('steel', 0.04, 0.9, 0.06, s * 0.14, 1.2, 0.08); }
      for (let i = 0; i < 4; i++) k.box('darkWood', 3.1, 0.2, 0.05, 0, 0.55 + i * 0.58, 0.12 + i * 0.012, 0, -1, 0, k.rnd(-0.15, 0.15));
    });
    k.window(-7.94, 2.35, 6.4, 1.6, 1.7, Math.PI / 2, { boards: 2 });
    k.window(7.94, 2.35, 2.6, 1.6, 1.7, -Math.PI / 2, { boards: 1 });
    k.pipes('z', 7.3, 3.85, -L / 2, L / 2); k.duct('x', -6.6, 3.8, -W / 2, W / 2);
    // 天井の崩落と配線
    k.tube('rubber', [[-2, H, 0.4], [-1.8, 3.1, 0.5], [-1.2, 3.5, 0.6], [-1, H, 0.7]], 0.014); k.tube('rubber', [[5.4, H, -6], [5.5, 2.9, -6.3], [5.9, 2.5, -6.2]], 0.014);

    k.tubeLight(0, 3.9, 2.0, { mode: 'flicker', power: 1.7 });
    k.tubeLight(3.5, 3.9, 0.2, { power: 1.3 });
    k.tubeLight(-4.5, 3.9, 5.5, { dead: true }); k.tubeLight(0, 3.9, -4.6, { power: 1.1, mode: 'flicker', ry: 1.57 });
    k.alarm(-7.9, 3.0, -7.0, Math.PI / 2);

    this.spawnItem('ammo', V3(3.5, 1.2, 2.0), 'ハンドガンの弾（9mm） x15');
    this.spawnItem('herb', V3(-6.2, 0.3, 6.5), 'グリーンハーブ');
    this.spawnItem('file', V3(2.1, 1.14, 2.2), '受付の引き継ぎメモ', 'file_reception');
    this.addBench(-6.6, -8.4, 0);

    this.spawnDoor({ position: V3(-7.9, 1.2, -2.0), size: V3(0.2, 2.4, 1.4), targetRoom: 'clinic', spawnPos: V3(3.5, 0, 4.0), spawnRot: -Math.PI / 2, label: '診察室への扉', locked: false });
    this.spawnDoor({ position: V3(0, 1.2, -8.9), size: V3(2.0, 2.4, 0.2), targetRoom: 'lab', spawnPos: V3(0, 0, 9.0), spawnRot: Math.PI, label: '地下研究病棟への重厚な扉', locked: true, reqKey: 'clinic_key', style: 'steel', lockMsg: '頑丈な電子ロックが掛かっている。「診察室の認証キー」が必要だ。' });

    cam.setZones([
      this.zone('lobby_entrance', -8, 8, 2.5, 9, [0, 3.6, 8.2], [0, 1, 2], 54),
      this.zone('lobby_west_door', -8, -0.5, -4, 2.5, [-1.8, 3.6, 3.8], [-5.5, 1.1, -1.5], 56),
      this.zone('lobby_counter', -0.5, 8, -4, 2.5, [-6.2, 3.6, 1.5], [2.5, 1.1, 0], 56),
      this.zone('lobby_back_door', -8, 8, -9, -4, [5.8, 3.5, -3.5], [0, 1.2, -7], 55)
    ]);
  }

  buildClinic(player, cam) {
    const W = 11, L = 13, H = 3.8, k = this.k;
    this.size(W, L, H, 'hospital');
    k.room({ W, L, H, floor: 'tile', wall: 'plaster', low: 'wainscot' });

    k.desk(-2.5, 0, 2.4, 1.2, 0.85, 0, 'darkWood', { lamp: true }); k.col(-2.5, 0, 2.4, 1.2, 0.85);
    k.chair(-2.7, -1.15, 0.6); k.chair(-1.2, 1.4, 2.7);
    k.shelf(2.0, -L / 2 + 0.4, 2.8, 2.4, 0.5, 0, 'paintGrey', 'bottles'); k.col(2.0, -L / 2 + 0.4, 2.8, 0.6, 2.4);
    k.curtain(-0.5, -3.8, 3.0, Math.PI / 2, true); k.col(-0.5, -3.8, 0.2, 3.0, 1.4);
    // 診察台・洗面台・ロッカー
    k.stretcher(-4.9, -4.6, 0, true); k.col(-4.9, -4.6, 0.8, 2.0, 0.9);
    k.iv(-4.1, -5.6);
    k.at(5.2, 0, 0.4, -Math.PI / 2, () => { k.box('paintWhite', 1.6, 0.8, 0.5, 0, 0.4, 0); k.box('steel', 1.62, 0.05, 0.54, 0, 0.82, 0); k.cyl('plasticWhite', 0.2, 0.14, 0.12, 0, 0.84, 0.02, { open: true }); k.tube('steel', [[0, 0.84, -0.2], [0, 1.1, -0.2], [0, 1.1, -0.02], [0, 1.02, 0]], 0.014, 10); k.box('steel', 0.9, 0.7, 0.02, 0, 1.65, -0.23); k.plane('glass', 0.84, 0.64, 0, 1.65, -0.21); k.shade(0, 0, 1.6, 0.5); });
    k.col(5.2, 0.4, 0.6, 1.6, 0.85);
    k.lockers(-5.2, 3.6, 4, Math.PI / 2); k.col(-5.2, 3.6, 0.55, 1.9, 1.9);
    k.plant(-5.0, 5.9, true); k.papers(-2.2, 1.6, 12, 1.4); k.papers(1.4, -1.6, 9, 1.5); k.rubble(4.6, -5.4, 0.7, 12, 'glass');
    k.stain('pool', -2.7, -3.1, 2.7); k.stain('blood', -1.7, -2.0, 1.9); k.stain('blood', 0.8, 0.2, 1.7); k.stain('blood', 2.2, 2.2, 1.3);
    k.splat(-3.4, 1.4, -6.42, 1.9, 0); k.splat(-5.43, 1.2, -2.6, 1.4, Math.PI / 2);
    // レントゲン投光器
    k.at(-3.2, 1.75, -6.44, 0, () => { k.box('paintGrey', 1.5, 0.75, 0.08, 0, 0, 0); this.xray(-0.36, 0, 0.05); this.xray(0.36, 0, 0.05); k.light(0xbfe6ff, 0.9, 5, 0, 0, 0.7); });
    k.sign(['視力検査', 'C O C', 'O C O C'], 0.6, 0.9, 3.9, 1.8, 6.43, Math.PI, { bg: '#e2e0d2', h: 700, w: 420 });
    k.sign(['人体解剖図'], 0.9, 0.24, 0.6, 2.35, 6.43, Math.PI, { bg: '#cbbf9f' });
    k.window(-5.44, 2.2, 0.6, 1.5, 1.4, Math.PI / 2, { boards: 2 });
    k.pipes('x', -6.1, 3.45, -W / 2, W / 2, [[0, 0.05], [0.14, 0.035]]);
    k.tubeLight(-1.0, 3.55, 1.0, { power: 1.35 }); k.tubeLight(2.8, 3.55, -2.6, { mode: 'flicker', power: 1.4, ry: 1.57 }); k.tubeLight(-3.0, 3.55, -4.2, { dead: true });

    this.spawnItem('file', V3(-3.3, 0.88, 0.25), '診察カルテ No.0404', 'file_chart');
    this.spawnItem('ammo', V3(5.05, 0.95, 0.9), 'ハンドガンの弾（9mm） x15');

    this.spawnDoor({ position: V3(W / 2 - 0.1, 1.2, 4.0), size: V3(0.2, 2.4, 1.4), targetRoom: 'lobby', spawnPos: V3(-6.5, 0, -2.0), spawnRot: Math.PI / 2, label: 'ロビーへの扉', locked: false });
    this.enemy('first', -2.6, -3.2, Math.PI * 0.85, { initialState: 'eating', hp: 80 });

    cam.setZones([
      this.zone('clinic_door', -1.5, W / 2, 0.5, L / 2, [4.5, 3.3, 5.5], [0, 1.1, 1], 55),
      this.zone('clinic_desk', -W / 2, -1.5, 0.5, L / 2, [1.5, 3.4, 5.2], [-2.5, 1, 0], 56),
      this.zone('clinic_encounter_east', -0.8, W / 2, -L / 2, 0.5, [4.2, 3.3, -0.5], [0, 1, -3], 56),
      this.zone('clinic_encounter_west', -W / 2, -0.8, -L / 2, 0.5, [2.8, 3.4, -1.2], [-2.5, 0.9, -3], 58)
    ]);
  }

  xray(x, y, z) {
    if (!this._xray) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#7fb4cc'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#1b3240'; g.fillRect(8, 6, 112, 116); g.strokeStyle = 'rgba(200,235,250,.85)'; g.lineWidth = 5;
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { g.beginPath(); g.ellipse(64 + s * 20, 34 + i * 13, 22, 9, s * 0.3, 0, 7); g.stroke(); }
      g.lineWidth = 9; g.beginPath(); g.moveTo(64, 10); g.lineTo(64, 118); g.stroke();
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; this._xray = new THREE.MeshBasicMaterial({ map: t }); this._xray.color.setScalar(1.8);
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), this._xray); m.position.set(x, y, z); this.k.mesh(m);
  }

  buildLab(player, cam) {
    const W = 12, L = 26, H = 4.2, k = this.k;
    this.size(W, L, H, 'lab');
    k.room({ W, L, H, floor: 'tile', wall: 'labWall', low: 'darkPanel', lowH: 0.9, rib: 3.25 });
    [-4, 4].forEach((x, a) => [6, 0, -6].forEach((z, b) => { k.pod(x, z, { broken: a === 0 && b === 1 }); k.col(x, z, 1.7, 1.7, 3); }));
    // 培養槽どうしをつなぐ配管と制御卓
    for (const s of [-1, 1]) { k.pipes('z', s * 5.5, 0.3, -9, 9, [[0, 0.09], [-s * 0.22, 0.05]]); k.pipes('z', s * 4.6, 3.95, -L / 2, L / 2, [[0, 0.08], [s * 0.22, 0.05], [s * 0.4, 0.05]]); }
    [[-5.3, 3.0, 1.57], [5.3, -3.0, -1.57], [5.3, 9.6, -1.57]].forEach(([x, z, r]) => { k.at(x, 0, z, r, () => { k.box('paintGrey', 1.6, 0.9, 0.6, 0, 0.45, 0); k.box('plasticDark', 1.5, 0.05, 0.5, 0, 0.95, 0.02, 0, 0.01, 0.2); for (let i = 0; i < 9; i++) k.box(i % 3 ? 'glowGreen' : 'glowRed', 0.04, 0.02, 0.04, -0.6 + i * 0.15, 0.99, 0.12, 0, 0); k.monitor(0.3, 0.95, -0.15); k.shade(0, 0, 1.6, 0.6); }); k.col(x, z, 0.7, 1.6, 0.95); });
    // ヒューズの載った実験台
    k.at(0, 0, -2.0, 0, () => { k.box('steel', 1.4, 0.05, 0.8, 0, 0.66, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) k.rod('steel', [a * 0.62, 0, b * 0.32], [a * 0.62, 0.64, b * 0.32], 0.022); k.box('steel', 1.3, 0.03, 0.7, 0, 0.2, 0); k.box('paintGrey', 0.36, 0.2, 0.3, -0.4, 0.31, 0); k.shade(0, 0, 1.4, 0.8); });
    k.col(0, -2.0, 1.4, 0.8, 0.7);
    // 配電盤・排水溝・ストレッチャー
    k.at(2.5, 1.4, -L / 2 + 0.2, 0, () => { k.box('paintYellow', 0.7, 1.2, 0.26, 0, 0, 0); k.box('blackMetal', 0.5, 0.6, 0.03, 0, 0.1, 0.14); for (let i = 0; i < 6; i++) k.box(i < 2 ? 'glowRed' : 'paintGrey', 0.1, 0.06, 0.03, -0.15 + (i % 3) * 0.15, 0.2 - Math.floor(i / 3) * 0.2, 0.17); k.tube('rubber', [[0, 0.6, 0], [0.1, 1.6, 0], [-0.4, 2.6, 0]], 0.04); });
    k.col(2.5, -L / 2 + 0.2, 0.7, 0.4, 2);
    k.box('plate', 0.6, 0.02, L - 2, 0, 0.012, 0, 0, 0);
    k.stretcher(-2.6, 10.6, 1.2); k.col(-2.6, 10.6, 1.9, 1.1, 0.9);
    k.iv(4.9, 11.4); k.papers(1, 7, 10, 1.6); k.papers(-1, -5, 8, 1.4); k.rubble(-2.6, 0.4, 0.8, 16, 'glass'); k.rubble(5.2, -11.8, 0.8, 16);
    k.stain('blood', 1.0, 3.5, 2.1); k.stain('pool', 0.4, -9.6, 3.0); k.stain('blood', -1.4, -7.0, 2.0);
    k.splat(-5.92, 1.6, -9.5, 2.0, Math.PI / 2); k.splat(5.92, 1.3, 3.3, 1.5, -Math.PI / 2);
    k.sign(['B1 検体培養区画', '関係者以外立入禁止'], 2.0, 0.7, -5.9, 2.4, 9.8, Math.PI / 2, { bg: '#c7a62c', fg: '#151515' });
    k.sign(['緊急時はヒューズを', '配電盤にセットせよ'], 1.2, 0.5, 4.2, 1.9, -12.92, 0, { bg: '#e3e0d2' });
    k.exitSign(0, 3.3, -12.9, 0);
    k.tubeLight(0, 3.9, 9.5, { hex: 0xbfffe6, power: 1.3 }); k.tubeLight(0, 3.9, 2.6, { hex: 0xbfffe6, mode: 'flicker', power: 1.4 }); k.tubeLight(0, 3.9, -5.4, { dead: true });
    k.alarm(-1.9, 3.6, -12.9, 0);

    this.spawnItem('spray', V3(-4.0, 0.3, 2.0), '救急スプレー（全回復）');
    this.spawnItem('fuse', V3(0, 0.8, -2.0), '非常用メインヒューズ');
    this.spawnItem('file', V3(5.2, 1.0, 9.9), '検体K 観察記録', 'file_subject_k');
    this.spawnDoor({ position: V3(0, 1.2, L / 2 - 0.15), size: V3(2.0, 2.4, 0.2), targetRoom: 'lobby', spawnPos: V3(0, 0, -7.4), spawnRot: 0, label: 'エントランスへ戻る扉', locked: false, style: 'steel' });
    this.spawnDoor({ position: V3(0, 1.4, -L / 2 + 0.2), size: V3(3.0, 2.8, 0.4), targetRoom: 'courtyard', spawnPos: V3(0, 0, 10.5), spawnRot: Math.PI, label: '地上・中庭への非常脱出シャッター', locked: true, reqKey: 'fuse', style: 'shutter', lockMsg: '電源が遮断されている！「非常用メインヒューズ」をセットすれば開くはずだ！' });

    this.enemy('clone', -1.5, 3.0, Math.PI, { hp: 80, speed: 1.2 });
    this.enemy('clone', 2.0, -4.0, Math.PI, { hp: 80, speed: 1.2 });
    this.enemy('chimera', 0, -9.5, 0, { hp: 160, speed: 2.2 });
    cam.setZones([
      this.zone('lab_entrance', -W / 2, W / 2, 5, L / 2, [0, 3.6, 12], [0, 1.2, 5], 54),
      this.zone('lab_middle', -W / 2, W / 2, -4, 5, [-4.8, 3.6, 2.4], [0, 1.1, -1], 56),
      this.zone('lab_deep', -W / 2, W / 2, -L / 2, -4, [4.8, 3.2, -4.6], [0, 1.2, -11], 52)
    ]);
  }

  // ============================================================
  // 屋外の空と遠景
  // ============================================================
  addSky(moon = [-40, 34, -60]) {
    if (!this._skyTex) {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#0a1020'); gr.addColorStop(0.36, '#182440'); gr.addColorStop(0.5, '#3a4866'); gr.addColorStop(0.52, '#141a26'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
      const im = g.getImageData(0, 0, 1024, 512);
      for (let y = 0; y < 262; y++) for (let x = 0; x < 1024; x++) { const v = Mats.noise(x / 2, y, 1, 30, 60) * 0.7 + Mats.noise(x / 2, y * 2, 2, 0, 0) * 0.3, j = (y * 1024 + x) * 4, f = 0.55 + v * 0.95; im.data[j] *= f; im.data[j + 1] *= f; im.data[j + 2] *= f; }
      g.putImageData(im, 0, 0);
      this._skyTex = new THREE.CanvasTexture(c); this._skyTex.encoding = THREE.sRGBEncoding;
    }
    const sky = new THREE.Mesh(new THREE.SphereGeometry(92, 32, 16), new THREE.MeshBasicMaterial({ map: this._skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -10; this.k.mesh(sky);
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: Mats.decal('soft'), color: Mats.C(0xbfd4ff).multiplyScalar(2.4), fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }));
    m.position.set(...moon); m.scale.setScalar(10); this.k.mesh(m);
  }

  skyline(list) {
    const k = this.k;
    list.forEach(([x, z, w, h, d]) => {
      k.box('silhouette', w, h, d, x, h / 2, z, 0, 0);
      for (let i = 0; i < 4; i++) if (k.rnd() < 0.35) k.plane('glowDim', 0.7, 0.9, x + k.rnd(-w * 0.4, w * 0.4), k.rnd(h * 0.4, h * 0.9), z + (z < 0 ? d / 2 + 0.05 : -d / 2 - 0.05), 0, z < 0 ? 0 : Math.PI);
    });
  }

  // ============================================================
  // STAGE 2
  // ============================================================
  buildCourtyard(player, cam) {
    const W = 24, L = 26, H = 9, k = this.k;
    this.size(W, L, H, 'outdoor');
    this.addSky();
    k.plane('dirt', W + 8, L + 8, 0, -0.005, 0, -Math.PI / 2);
    // 石畳の小道
    for (let z = -11.4; z < 11.6; z += 0.82) for (let i = -1; i <= 1; i++) if (k.rnd() < 0.86) k.box('concrete', k.rnd(0.6, 0.78), 0.07, k.rnd(0.6, 0.76), i * 0.82 + k.rnd(-0.05, 0.05), 0.012, z, k.rnd(-0.08, 0.08), 0.03);
    for (const [s, z] of [[1, 4], [-1, 4], [-1, -6.5]]) for (let x = 1.7; x < 9.8; x += 0.85) k.box('concrete', 0.72, 0.06, 1.3, s * x, 0.01, z + k.rnd(-0.1, 0.1), k.rnd(-0.1, 0.1), 0.03);
    // 外周のレンガ塀と有刺鉄線
    const fh = 3.4;
    const wall = (w, x, z, ry) => k.at(x, 0, z, ry, () => {
      k.box('brick', w, fh, 0.3, 0, fh / 2, -0.14, 0, 0); k.box('concrete', w + 0.1, 0.12, 0.46, 0, fh + 0.05, -0.14);
      for (let i = -w / 2; i <= w / 2; i += 3.4) { k.box('brick', 0.5, fh + 0.25, 0.44, i, (fh + 0.25) / 2, -0.06, 0, 0); k.rod('blackMetal', [i, fh, -0.14], [i, fh + 0.7, 0.12], 0.02); }
      for (let j = 0; j < 3; j++) k.rod('blackMetal', [-w / 2, fh + 0.28 + j * 0.18, -0.03 + j * 0.06], [w / 2, fh + 0.28 + j * 0.18, -0.03 + j * 0.06], 0.007);
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.4).rotateX(-Math.PI / 2), Kit.aoMat()); ao.position.set(0, 0.02, 0.7); ao.scale.z = -1; k.mesh(ao);
    });
    wall(W, 0, -L / 2, 0); wall(W, 0, L / 2, Math.PI); wall(L, -W / 2, 0, Math.PI / 2); wall(L, W / 2, 0, -Math.PI / 2);
    k.shell(W, L, H, 0.15);
    // 病院本館（南）と遠景
    k.at(0, 0, L / 2 + 2.2, Math.PI, () => { k.box('plaster', 26, 13, 3.6, 0, 6.5, 0, 0, 0); for (let y = 4.6; y < 12; y += 3) for (let x = -10.5; x <= 10.5; x += 3) { k.box('paintDark', 1.6, 1.7, 0.1, x, y, 1.82, 0, 0); k.plane(k.rnd() < 0.12 ? 'glowDim' : 'voidBlack', 1.4, 1.5, x, y, 1.88); } });
    this.skyline([[-26, -34, 14, 16, 8], [-8, -40, 12, 22, 8], [10, -36, 16, 12, 8], [30, -30, 12, 18, 10], [38, 4, 8, 14, 20], [-38, 2, 8, 17, 22]]);
    // 小屋（東）
    k.at(W / 2 - 0.5, 0, 4.0, -Math.PI / 2, () => {
      k.box('darkWood', 5.2, 3.0, 1.2, 0, 1.5, 0, 0, 0.01); for (let y = 0.2; y < 3; y += 0.24) k.box('wood', 5.24, 0.2, 0.05, 0, y, 0.61, 0, 0.008, -0.1);
      k.box('corrugated', 5.8, 0.06, 2.2, 0, 3.35, 0.2, 0, 0, 0.32); k.box('darkWood', 0.16, 3.0, 0.16, -2.5, 1.5, 0.9); k.box('darkWood', 0.16, 3.0, 0.16, 2.5, 1.5, 0.9);
      k.box('darkWood', 1.0, 0.9, 0.08, -1.7, 1.6, 0.64); k.plane('glowWarm', 0.8, 0.7, -1.7, 1.6, 0.69); k.box('darkWood', 0.05, 0.75, 0.04, -1.7, 1.6, 0.71); k.box('darkWood', 0.85, 0.05, 0.04, -1.7, 1.6, 0.71);
      k.light(0xffa850, 1.7, 8, -1.2, 1.9, 1.6); k.crate(1.7, 0, 1.0, 0.7, 0.2);
    });
    k.col(W / 2 - 0.55, 4.0, 1.2, 5.2, 3.2);
    // トレーラー（西）
    k.at(-W / 2 + 0.6, 0, 4.0, Math.PI / 2, () => {
      k.box('paintWhite', 6.4, 2.5, 1.4, 0, 1.75, 0, 0, 0.14); k.box('paintBlue', 6.42, 0.3, 1.42, 0, 1.15, 0, 0, 0.1); k.box('paintDark', 6.2, 0.2, 1.3, 0, 0.44, 0);
      for (const x of [-2.4, 2.2]) { k.box('paintDark', 0.95, 0.7, 0.06, x, 2.1, 0.7); k.plane('monitor', 0.85, 0.6, x, 2.1, 0.735); }
      for (const x of [-2.0, -1.2, 2.2]) k.tor('rubber', 0.3, 0.11, x, 0.38, 0.6); k.box('steel', 1.4, 0.05, 0.5, 0, 0.12, 0.95); k.duct('x', 0, 3.15, -1.5, 1.5, 0.5);
      k.light(0x6fd8c8, 1.2, 7, 1.4, 2.2, 1.6, 'flicker'); k.sign(['K-BIO 移動研究室'], 1.9, 0.34, 0.0, 2.75, 0.715, 0, { bg: '#dfe6e8', fg: '#1c3a54' });
    });
    k.col(-W / 2 + 0.6, 4.0, 1.4, 6.4, 3);
    // ガレージ（西北）
    k.at(-W / 2 + 0.6, 0, -6.5, Math.PI / 2, () => {
      k.box('brick', 5.8, 3.7, 1.4, 0, 1.85, 0, 0, 0); k.box('corrugated', 6.2, 0.1, 2.0, 0, 3.8, 0.1, 0, 0, 0.12); k.box('concrete', 5.9, 0.3, 1.5, 0, 0.15, 0);
      k.sign(['K市 車輌整備工場'], 3.0, 0.5, 0, 3.2, 0.72, 0, { bg: '#7d2f24', fg: '#ecdcc0' }); k.tires(-2.2, 1.1, 4); k.tires(2.3, 1.05, 3);
      k.light(0xffc890, 1.4, 8, 1.6, 3.0, 1.8, 'flicker'); k.cyl('paintDark', 0.05, 0.2, 0.16, 1.6, 3.1, 1.1, { open: true });
    });
    k.col(-W / 2 + 0.6, -6.5, 1.4, 5.8, 3.8);
    // 倉庫の搬入口（北）
    k.at(0, 0, -L / 2 + 0.12, 0, () => { k.box('corrugated', 9, 5.4, 0.3, 0, 2.7, -0.2, 0, 0); k.box('paintDark', 4.0, 0.3, 0.3, 0, 3.2, 0.1); for (const s of [-1, 1]) k.box('paintYellow', 0.3, 3.2, 0.34, s * 1.9, 1.6, 0.1); k.sign(['第2倉庫  WAREHOUSE'], 3.4, 0.5, 0, 3.8, -0.03, 0, { bg: '#26323c', fg: '#e9c95a' }); k.light(0xffb36a, 1.8, 10, 0, 3.6, 1.8); k.cyl('paintDark', 0.05, 0.22, 0.16, 0, 4.25, 0.4, { open: true }); });

    [[-4.8, 5.5, 4.6], [5.2, -2.5, 4.2], [-4.5, -6.0, 5.0]].forEach(([x, z, h]) => { k.tree(x, z, h); k.col(x, z, 0.76, 0.76, 3.5); });
    k.tree(9.6, -9.8, 4.4, 0.9); k.col(9.6, -9.8, 0.7, 0.7, 3.5);
    k.drum(3.5, 6.5, 'paintBlue'); k.drum(4.3, 5.8, 'paintGrey'); k.col(3.5, 6.5, 0.6, 0.6, 0.9); k.col(4.3, 5.8, 0.6, 0.6, 0.9); k.drum(4.9, 7.0, 'paintBlue', 0, true);
    // 枯れた噴水
    k.at(6.4, 0, -7.0, 0, () => { k.cyl('concrete', 1.5, 1.6, 0.5, 0, 0.25, 0, { seg: 26 }); k.cyl('waterDark', 1.28, 1.28, 0.02, 0, 0.47, 0, { seg: 26 }); k.cyl('concrete', 0.18, 0.28, 1.2, 0, 0.8, 0); k.cyl('concrete', 0.6, 0.22, 0.2, 0, 1.4, 0, { seg: 20 }); k.shade(0, 0, 3.4, 3.4); });
    k.col(6.4, -7.0, 2.9, 2.9, 0.6);
    // 墓標のような柵・草むら
    for (let i = 0; i < 20; i++) { const x = k.rnd(-11, 11), z = k.rnd(-12, 12); if (Math.abs(x) < 1.8) continue; k.grass(x, z, 1.3, 46); }
    k.grass(-9, 10.6, 2.2, 160); k.grass(9.5, 11, 2.2, 160); k.grass(9.8, -4, 2, 150);
    k.at(-8.2, 0, 10.2, 0.6, () => k.car({ mat: 'paintRed', wreck: true, jeep: false })); k.col(-8.2, 10.2, 3.6, 4.2, 1.3);
    k.stain('pool', 0.6, -7.5, 2.6); k.stain('blood', -1.6, -5.0, 2.0);
    k.lampPost(2.3, 7.4, { dir: -1, mode: 'flicker', h: 4.0 }); k.col(2.3, 7.4, 0.3, 0.3, 4); k.lampPost(-2.6, -3.4, { dir: 1, h: 4.0, power: 2.0 }); k.col(-2.6, -3.4, 0.3, 0.3, 4);

    this.spawnItem('herb', V3(5.2, 0.3, 8.5), 'グリーンハーブ');
    this.spawnItem('ammo', V3(-5.8, 0.3, -1.5), 'ハンドガンの弾（9mm） x15');
    this.spawnItem('file', V3(5.0, 0.62, -6.2), '泥だらけの手帳', 'file_notebook');
    this.spawnDoor({ position: V3(0, 1.2, L / 2 - 0.2), size: V3(2.2, 2.4, 0.3), targetRoom: 'lab', spawnPos: V3(0, 0, -10.5), spawnRot: 0, label: '地下研究病棟への非常扉', style: 'steel', locked: false });
    this.spawnDoor({ position: V3(W / 2 - 1.15, 1.2, 4.0), size: V3(0.3, 2.4, 1.5), targetRoom: 'cabin', spawnPos: V3(-3.4, 0, 0), spawnRot: Math.PI / 2, label: '木造の小屋（用具室）の扉', style: 'plank', locked: false });
    this.spawnDoor({ position: V3(-W / 2 + 1.35, 1.2, 4.0), size: V3(0.3, 2.4, 1.5), targetRoom: 'trailer', spawnPos: V3(2.4, 0, 5.5), spawnRot: -Math.PI / 2, label: '放置された移動トレーラーの扉', style: 'steel', locked: false });
    this.spawnDoor({ position: V3(-W / 2 + 1.35, 1.2, -6.5), size: V3(0.3, 2.4, 1.8), targetRoom: 'garage', spawnPos: V3(5.0, 0, 0), spawnRot: -Math.PI / 2, label: '廃ガレージのシャッター扉', style: 'shutter', locked: true, reqKey: 'garage_key', lockMsg: '頑丈な南京錠が掛かっている。トレーラー内にある「ガレージの鍵」が必要だ。' });
    this.spawnDoor({ position: V3(0, 1.4, -L / 2 + 0.25), size: V3(3.2, 2.8, 0.4), targetRoom: 'warehouse', spawnPos: V3(0, 0, 9.5), spawnRot: Math.PI, label: '大型倉庫への搬入ゲート', style: 'shutter', locked: true, reqKey: 'warehouse_key', lockMsg: '重厚なチェーンロックが掛かっている。ガレージにある「倉庫のマスターキー」が必要だ。' });

    this.enemy('crow', -2.5, 2.5); this.enemy('crow', 3.5, -1.5, -0.5); this.enemy('cerberus', 0.5, -7.5);
    cam.setZones([
      this.zone('cy_south', -W / 2, W / 2, 3, L / 2, [0, 4.8, 12.2], [0, 1.2, 4], 56),
      this.zone('cy_east_cabin', 0, W / 2, -4.5, 3, [-2.5, 4.5, 3.5], [8, 1.2, 2], 56),
      this.zone('cy_west_trailer', -W / 2, 0, -4.5, 3, [2.5, 4.5, 3.5], [-8, 1.2, 2], 56),
      this.zone('cy_north_warehouse', -W / 2, W / 2, -L / 2, -4.5, [5.5, 4.6, -2.5], [0, 1.2, -9.5], 56)
    ]);
  }

  buildCabin(player, cam) {
    const W = 10, L = 12, H = 3.6, k = this.k;
    this.size(W, L, H, 'cabin');
    k.room({ W, L, H, floor: 'wood', wall: 'wood', ceil: 'darkWood', trim: 'darkWood', beams: 2.4, rib: 2.5 });
    // 作業台（ショットガン）
    k.at(1.8, 0, -3.6, 0, () => { k.box('counterWood', 2.6, 0.1, 1.1, 0, 0.8, 0, 0, 0.02); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('darkWood', 0.12, 0.76, 0.12, a * 1.18, 0.38, b * 0.44); k.box('darkWood', 2.3, 0.05, 0.9, 0, 0.22, 0); k.box('cloth', 1.0, 0.01, 0.5, 0, 0.855, 0, 0.05, 0); k.box('paintRed', 0.5, 0.24, 0.26, -0.8, 0.36, 0); k.shade(0, 0, 2.6, 1.1); });
    k.col(1.8, -3.6, 2.6, 1.1, 0.85);
    k.tools(1.8, 1.9, -5.93, 3.0);
    k.crate(-2.5, 0, -3.5, 1.15, 0.1); k.crate(-2.45, 1.15, -3.55, 0.7, 0.5); k.col(-2.5, -3.5, 1.2, 1.2, 1.9);
    // 暖炉
    k.at(-4.55, 0, 3.0, Math.PI / 2, () => { k.box('brick', 2.2, 1.5, 0.8, 0, 0.75, 0, 0, 0.02); k.box('voidBlack', 1.1, 0.8, 0.1, 0, 0.55, 0.37); k.box('darkWood', 2.4, 0.12, 1.0, 0, 1.55, 0); k.box('brick', 1.3, 2.1, 0.6, 0, 2.6, -0.1, 0, 0.02); for (let i = 0; i < 3; i++) k.cyl('bark', 0.06, 0.07, 0.8, k.rnd(-0.1, 0.1), 0.24 + i * 0.09, 0.42, { rz: Math.PI / 2 + k.rnd(-0.3, 0.3), ry: k.rnd(-0.3, 0.3) }); k.cyl('glass', 0.06, 0.06, 0.2, -0.8, 1.7, 0); k.shade(0, 0, 2.2, 0.9); });
    k.light(0xff7a28, 2.2, 8, -3.6, 0.7, 3.0, 'fire'); this.fires.push({ p: V3(-4.05, 0.4, 3.0), s: 0.28, rate: 0.6 });
    k.col(-4.5, 3.0, 0.95, 2.2, 3);
    // ベッド・棚・ロッキングチェア風の椅子
    k.at(3.9, 0, 3.8, 0, () => { k.box('darkWood', 1.3, 0.3, 2.2, 0, 0.25, 0); k.box('cloth', 1.2, 0.2, 2.1, 0, 0.48, 0, 0, 0.07); k.box('leather', 1.26, 0.08, 1.3, 0, 0.58, 0.4, 0.04, 0.03); k.box('plasticWhite', 0.8, 0.14, 0.4, 0, 0.62, -0.8, 0.08, 0.06); k.box('darkWood', 1.4, 0.9, 0.08, 0, 0.5, -1.12); k.shade(0, 0, 1.3, 2.2); }); k.col(3.9, 3.8, 1.4, 2.3, 0.7);
    k.shelf(4.7, -0.6, 2.0, 2.1, 0.4, -Math.PI / 2, 'darkWood', 'boxes'); k.col(4.7, -0.6, 0.5, 2.0, 2.1);
    k.at(-4.2, 0, -5.3, 0.4, () => { for (let i = 0; i < 9; i++) k.cyl('bark', 0.09, 0.09, 0.7, (i % 3) * 0.19 - 0.19, 0.1 + Math.floor(i / 3) * 0.17, 0, { rx: Math.PI / 2, seg: 9 }); });
    k.box('leather', 2.6, 0.02, 1.8, 0.2, 0.012, 0.8, 0.1, 0); k.box('clothBlood', 2.2, 0.021, 1.4, 0.2, 0.013, 0.8, 0.1, 0);
    // 壁の鹿角
    k.at(0, 2.3, -5.9, 0, () => { k.box('darkWood', 0.34, 0.44, 0.05, -2.4, 0, 0); for (const s of [-1, 1]) { k.tube('plasticWhite', [[-2.4 + s * 0.05, 0.05, 0.05], [-2.4 + s * 0.3, 0.2, 0.15], [-2.4 + s * 0.36, 0.55, 0.1]], 0.018, 10); k.rod('plasticWhite', [-2.4 + s * 0.3, 0.22, 0.15], [-2.4 + s * 0.45, 0.42, 0.22], 0.014, 0.006); } });
    k.window(-1.2, 1.9, 5.94, 1.4, 1.2, Math.PI, { boards: 1 }); k.window(4.94, 1.9, 1.4, 1.2, 1.1, -Math.PI / 2, { boards: 2, moon: false });
    k.stain('blood', 1.0, 2.0, 1.8); k.papers(2.0, -1.6, 6, 0.9); k.splat(-3.6, 1.4, -5.92, 1.2, 0);
    k.pendant(0.6, H, -1.6, { power: 2.0, drop: 0.9 });

    this.spawnItem('shotgun', V3(1.8, 0.96, -3.6), 'レミントン M870 ショットガン');
    this.spawnItem('shells', V3(2.7, 0.90, -3.4), 'ショットガンシェル x8');
    this.spawnItem('herb', V3(-3.2, 0.3, 4.9), 'グリーンハーブ');
    this.spawnItem('file', V3(3.9, 0.68, 3.4), '猟師の書き置き', 'file_hunter');
    this.spawnDoor({ position: V3(-W / 2 + 0.15, 1.2, 0), size: V3(0.25, 2.4, 1.5), targetRoom: 'courtyard', spawnPos: V3(9.4, 0, 4.0), spawnRot: -Math.PI / 2, label: '中庭への扉', style: 'plank', locked: false });
    this.enemy('normal', 2.2, 2.0, -Math.PI / 2, { hp: 80 }); this.enemy('crow', 0.5, -2.0);
    cam.setZones([this.zone('cabin_main', -W / 2, W / 2, -L / 2, L / 2, [-3.0, 3.1, 4.8], [1, 1, -1.5], 60)]);
  }

  buildTrailer(player, cam) {
    const W = 8, L = 16, H = 3.2, k = this.k;
    this.size(W, L, H, 'lab');
    k.room({ W, L, H, floor: 'plate', wall: 'labWall', low: 'darkPanel', lowH: 0.8, rib: 2 });
    k.desk(0, -6.2, 3.2, 1.1, 0.85, 0, 'steel', {}); k.col(0, -6.2, 3.2, 1.1, 0.85); k.monitor(-0.9, 0.85, -6.45, 0.25); k.chair(0.8, -5.1, 2.9);
    // サーバーラック
    [[-3.6, 1.4], [-3.6, 2.5], [-3.6, 3.6]].forEach(([x, z]) => { k.at(x, 0, z, Math.PI / 2, () => { k.box('blackMetal', 0.95, 2.1, 0.7, 0, 1.05, 0); for (let i = 0; i < 12; i++) { k.box('plasticDark', 0.82, 0.11, 0.03, 0, 0.2 + i * 0.155, 0.36, 0, 0.004); k.box(['glowGreen', 'glowCyan', 'glowRed'][Math.floor(k.rnd(0, 2.4))], 0.025, 0.02, 0.01, -0.3 + k.rnd(0, 0.15), 0.2 + i * 0.155, 0.38, 0, 0); } k.shade(0, 0, 0.95, 0.7); }); k.col(x, z, 0.75, 1.0, 2.1); });
    k.light(0x4fd8ff, 0.9, 4.5, -2.7, 1.2, 2.5, 'flicker');
    k.shelf(-3.72, -3.4, 2.4, 2.2, 0.4, Math.PI / 2, 'paintGrey', 'bottles'); k.col(-3.72, -3.4, 0.5, 2.4, 2.2);
    k.lockers(3.65, -2.6, 4, -Math.PI / 2, 'paintBlue'); k.col(3.65, -2.6, 0.6, 1.9, 1.9);
    k.pod(-2.9, 6.3, { r: 0.6, h: 2.0 }); k.col(-2.9, 6.3, 1.4, 1.4, 2.8);
    k.crate(3.2, 0, 7.2, 0.9, 0.2); k.col(3.2, 7.2, 1, 1, 0.95);
    // 薬品冷蔵庫
    k.at(3.6, 0, -5.9, -Math.PI / 2, () => { k.box('paintWhite', 1.0, 1.9, 0.6, 0, 0.95, 0); k.plane('glass', 0.8, 1.5, 0, 1.05, 0.31); k.plane('glowDim', 0.78, 1.48, 0, 1.05, 0.305); for (let i = 0; i < 12; i++) k.cyl('clothBlood', 0.035, 0.035, 0.14, -0.3 + (i % 4) * 0.2, 0.5 + Math.floor(i / 4) * 0.45, 0.33, { seg: 8 }); k.shade(0, 0, 1, 0.6); }); k.col(3.6, -5.9, 0.7, 1.0, 1.9); k.light(0x9fe8ff, 0.7, 4, 2.8, 1.2, -5.9);
    k.papers(0, -3.4, 14, 1.6); k.papers(1, 3, 8, 1.4); k.stain('blood', 0.4, -1.4, 2.0); k.stain('pool', -1.2, -4.4, 1.8); k.splat(3.92, 1.5, 1.2, 1.4, -Math.PI / 2);
    k.duct('z', 2.9, 2.95, -L / 2, L / 2, 0.4); k.pipes('z', -3.5, 2.95, -L / 2, L / 2, [[0, 0.05], [0.13, 0.035]]);
    k.sign(['BIO-SAFETY LEVEL 4'], 1.9, 0.36, 0, 2.35, -7.92, 0, { bg: '#c98d1e', fg: '#141414' });
    k.tubeLight(0, 2.95, -2.6, { hex: 0xbdf5ff, power: 1.4, ry: 1.57 }); k.tubeLight(0, 2.95, 3.4, { hex: 0xbdf5ff, mode: 'flicker', power: 1.4, ry: 1.57 });

    this.spawnItem('garage_key', V3(0, 0.95, -6.0), 'ガレージの鍵');
    this.spawnItem('shells', V3(-2.6, 0.3, -1.0), 'ショットガンシェル x8');
    this.spawnItem('ammo', V3(2.6, 0.3, 2.0), 'ハンドガンの弾（9mm） x15');
    this.spawnItem('file', V3(1.1, 0.88, -5.95), '研究員のメール', 'file_mail');
    this.addBench(-3.45, -0.6, Math.PI / 2);
    this.spawnDoor({ position: V3(W / 2 - 0.15, 1.2, 5.5), size: V3(0.25, 2.3, 1.4), targetRoom: 'courtyard', spawnPos: V3(-9.2, 0, 4.0), spawnRot: Math.PI / 2, label: '中庭への扉', style: 'steel', locked: false });
    this.enemy('cerberus', 0, -2.2); this.enemy('clone', -1.2, -4.4, 0, { hp: 80 });
    cam.setZones([
      this.zone('trailer_south', -W / 2, W / 2, -0.5, L / 2, [0, 2.75, 7.4], [0, 1, 0], 60),
      this.zone('trailer_north', -W / 2, W / 2, -L / 2, -0.5, [2.4, 2.7, 0.5], [0, 1, -5.5], 60)
    ]);
  }

  buildGarage(player, cam) {
    const W = 14, L = 16, H = 4.4, k = this.k;
    this.size(W, L, H, 'industrial');
    k.room({ W, L, H, floor: 'concrete', wall: 'brick', ceil: 'corrugated', trim: 'paintDark', beams: 3.2, rib: 3.5 });
    // 廃トラック
    k.at(-1.2, 0, 0.5, 0, () => {
      k.box('paintGreen', 2.1, 0.14, 4.2, 0, 0.95, -0.4); for (const s of [-1, 1]) { k.box('paintGreen', 0.07, 0.62, 4.1, s * 1.03, 1.3, -0.4); for (let i = -2; i < 2; i++) k.box('paintDark', 0.05, 0.6, 0.09, s * 1.08, 1.3, i * 0.95); }
      k.box('paintGreen', 2.1, 0.62, 0.07, 0, 1.3, -2.45); k.box('paintGreen', 2.05, 0.72, 1.25, 0, 1.15, 2.15, 0, 0.1); k.box('paintGreen', 1.95, 0.75, 1.05, 0, 1.85, 1.95, 0, 0.12);
      k.plane('voidBlack', 1.65, 0.55, 0, 1.88, 2.485); for (const s of [-1, 1]) { k.plane('voidBlack', 0.7, 0.45, s * 0.985, 1.88, 1.95, 0, s * Math.PI / 2); k.cyl('glass', 0.13, 0.13, 0.06, s * 0.75, 1.05, 2.79, { rx: Math.PI / 2 }); for (const z of [1.95, -1.1, -1.9]) k.at(s * 0.86, 0.44, z, 0, () => { k.tor('rubber', 0.32, 0.13, 0, 0, 0, 0, Math.PI / 2); k.cyl('steel', 0.2, 0.2, 0.2, 0, 0, 0, { rz: Math.PI / 2, seg: 8 }); }); }
      for (let i = -4; i <= 4; i++) k.box('blackMetal', 0.05, 0.4, 0.04, i * 0.12, 1.08, 2.79, 0, 0); k.box('blackMetal', 2.2, 0.2, 0.2, 0, 0.72, 2.85); k.box('blackMetal', 0.8, 0.2, 4.8, 0, 0.75, 0);
      k.crate(0.3, 1.02, -1.4, 0.75, 0.3); k.crate(-0.5, 1.02, -0.3, 0.6, 0.1); k.drum(0.5, 0.2, 'paintGrey', 1.02); k.shade(0, 0.2, 2.3, 5);
    });
    k.colliders.push(new THREE.Box3(V3(-2.4, 0, -2.0), V3(0, 2.2, 3.4)));
    // 工具台
    k.at(0, 0, -6.8, 0, () => { k.box('paintRed', 3.4, 0.7, 0.9, 0, 0.42, 0); k.box('steel', 3.5, 0.06, 1.05, 0, 0.88, 0.02); for (let i = -2; i <= 2; i++) for (let j = 0; j < 2; j++) { k.box('paintDark', 0.6, 0.28, 0.02, i * 0.66, 0.25 + j * 0.32, 0.46, 0, 0.005); k.box('steel', 0.24, 0.025, 0.04, i * 0.66, 0.33 + j * 0.32, 0.48); } k.box('blackMetal', 0.24, 0.2, 0.32, 1.3, 1.0, 0.2); k.cyl('steel', 0.02, 0.02, 0.4, 1.3, 1.0, 0.42, { rz: Math.PI / 2, seg: 8 }); k.shade(0, 0, 3.4, 1); });
    k.col(0, -6.8, 3.4, 1.0, 0.9); k.tools(0, 1.95, -7.92, 3.6);
    // 整備中の廃車、タイヤ、棚
    k.at(-5.0, 0, -5.6, 0.35, () => k.car({ mat: 'paintBlue', wreck: true, jeep: false })); k.col(-5.1, -5.6, 2.6, 4.2, 1.3);
    k.tires(6.2, 5.8, 5); k.tires(5.5, 6.5, 3); k.tires(6.3, 6.9, 4); k.col(6.0, 6.4, 1.5, 1.8, 1);
    k.shelf(6.6, -4.9, 2.4, 2.4, 0.5, -Math.PI / 2, 'paintGrey', 'boxes'); k.col(6.6, -4.9, 0.6, 2.4, 2.4);
    k.lockers(-6.6, 2.2, 4, Math.PI / 2, 'paintGrey'); k.col(-6.6, 2.2, 0.6, 1.9, 1.9);
    k.crate(-6.2, 0, 6.9, 1.0, 0.2); k.col(-6.2, 6.9, 1.1, 1.1, 1.0);
    // 天井クレーンとチェーン
    k.box('paintYellow', W, 0.26, 0.2, 0, 3.85, -2.2, 0, 0.02); k.box('paintYellow', 0.6, 0.35, 0.5, 2.6, 3.6, -2.2); for (let i = 0; i < 14; i++) k.tor('steel', 0.035, 0.01, 2.6, 3.4 - i * 0.075, -2.2, 0, i % 2 ? 1.57 : 0); k.tor('steel', 0.09, 0.022, 2.6, 2.28, -2.2);
    k.stain('pool', 3.4, 2.8, 2.6, [0.006, 0.006, 0.008], 0.9); k.stain('pool', -4.4, 3.4, 1.8, [0.006, 0.006, 0.008], 0.9); k.stain('blood', 2.6, -3.6, 2.2); k.rubble(3.4, 6.8, 0.8, 14); k.papers(3.5, -6.5, 6, 0.8);
    k.pipes('x', 7.6, 3.6, -W / 2, W / 2); k.sign(['安全第一'], 2.2, 0.6, -3.6, 3.1, -7.9, 0, { bg: '#e6e6da', fg: '#1d6b3a' }); k.splat(-6.93, 1.4, -1.5, 1.8, Math.PI / 2);
    k.pendant(2.6, H, 1.5, { hex: 0xffe0b0, power: 2.3, dist: 12, drop: 0.9 }); k.pendant(-4.4, H, 4.2, { hex: 0xffe0b0, power: 1.8, mode: 'flicker', drop: 0.9 }); k.tubeLight(0, 3.5, -5.8, { hex: 0xdfeaff, power: 1.4 });

    this.spawnItem('warehouse_key', V3(0, 1.02, -6.6), '倉庫のマスターキー');
    this.spawnItem('shells', V3(4.8, 0.3, -3.5), 'ショットガンシェル x8');
    this.spawnItem('spray', V3(-5.2, 0.3, 5.2), '救急スプレー（全回復）');
    this.addExplosive(4.4, 3.6); this.addExplosive(-4.2, 0.2);
    this.spawnDoor({ position: V3(W / 2 - 0.15, 1.2, 0), size: V3(0.25, 2.4, 1.8), targetRoom: 'courtyard', spawnPos: V3(-9.2, 0, -6.5), spawnRot: Math.PI / 2, label: '中庭へのシャッター扉', style: 'shutter', locked: false });
    this.spawnDoor({ position: V3(4.2, 1.3, -L / 2 + 0.2), size: V3(2.2, 2.6, 0.3), targetRoom: 'warehouse', spawnPos: V3(-4.5, 0, 9.5), spawnRot: Math.PI, label: '大型倉庫への連絡通路扉', style: 'steel', locked: true, reqKey: 'warehouse_key', lockMsg: 'ロックされている。奥の作業台にある「倉庫のマスターキー」が必要だ。' });
    this.enemy('cerberus', 2.5, -3.8); this.enemy('cerberus', -4.0, -2.4, 0.5); this.enemy('crow', 1.5, 4.0, Math.PI);
    cam.setZones([
      this.zone('garage_east', -0.5, W / 2, -L / 2, L / 2, [6.2, 3.4, 6.2], [1, 1, -2], 58),
      this.zone('garage_west', -W / 2, -0.5, -L / 2, L / 2, [-5.8, 3.4, 6.2], [-1.5, 1, -3], 58)
    ]);
  }

  buildWarehouse(player, cam) {
    const W = 18, L = 24, H = 5.8, k = this.k;
    this.size(W, L, H, 'industrial'); this.music = 'boss';
    k.room({ W, L, H, floor: 'concrete', wall: 'corrugated', low: 'concrete', lowH: 1.2, ceil: 'corrugated', trim: 'paintDark', beams: 4, rib: 4 });
    [[-6.8, 2.0, 'paintBlue'], [6.8, 2.0, 'paintRed'], [-6.8, -5.5, 'paintGreen'], [6.8, -5.5, 'paintBlue']].forEach(([x, z, m]) => { k.container(x, z, 2.2, 2.2, 2.8, m); k.col(x, z, 2.2, 2.8, 2.2); });
    k.crate(-6.7, 2.2, 1.6, 1.0, 0.2); k.crate(6.9, 2.2, -5.2, 0.9, 0.5);
    k.crate(-7.6, 0, 8.6, 1.2, 0.1); k.crate(-6.3, 0, 9.4, 1.0, 0.4); k.crate(-7.5, 1.2, 8.7, 0.8, 0.5); k.col(-7.1, 9.0, 2.4, 2.0, 2); k.crate(7.6, 0, 9.2, 1.2, 0.2); k.col(7.6, 9.2, 1.3, 1.3, 1.2); k.crate(7.4, 0, -10.6, 1.3, 0.3); k.col(7.4, -10.6, 1.5, 1.5, 1.3);
    k.shelf(-8.6, -10.0, 3.0, 3.2, 0.7, Math.PI / 2, 'paintYellow', 'boxes'); k.col(-8.55, -10.0, 0.8, 3.0, 3.2);
    // クモの巣と繭
    this.web(V3(-8.8, 5.4, -11.8), V3(-3, 2.6, -11.8), 2.6); this.web(V3(8.8, 5.4, -11.8), V3(3.4, 3.0, -11.7), 2.8); this.web(V3(-8.8, 5.5, -1.8), V3(-8.6, 2.6, -4), 2.2, 1.2); this.web(V3(8.8, 5.5, -1.6), V3(8.6, 2.6, 0), 2.2, -1.2);
    for (let i = 0; i < 14; i++) k.tube('webSilk', [[k.rnd(-8, 8), H, k.rnd(-11, 0)], [k.rnd(-5, 5), k.rnd(3.8, 5), k.rnd(-10, 0)], [k.rnd(-8, 8), H, k.rnd(-11, 0)]], 0.008, 10);
    [[-3.4, -9.6], [3.0, -10.2], [5.4, -7.8], [-5.0, -7.6]].forEach(([x, z]) => { k.rod('webSilk', [x, H, z], [x, 3.6, z], 0.02); k.sph('webSilk', 0.34, x, 3.0, z, 1, 1.9, 1); k.sph('webSilk', 0.2, x, 3.68, z, 1, 1.3, 1); });
    [[-7.8, -8, 0.3], [8.0, -8.4, 0.35], [8.2, -7.6, 0.24], [-7.9, 5.2, 0.26]].forEach(([x, z, r]) => { k.sph('webSilk', r, x, r * 0.8, z, 1.1, 1, 1); k.sph('webSilk', r * 0.7, x + 0.3, r * 0.5, z + 0.2); });
    k.stain('pool', 0, -5, 3.6); k.stain('blood', -2.6, -2.2, 2.4); k.stain('blood', 3, 0.8, 2); k.papers(1, 8, 8, 1.6); k.rubble(-2.8, 10.8, 0.7, 12);
    for (let i = -8; i <= 8; i += 2) k.box('laneYellow2', 0.12, 0.012, 1.4, -4.9, 0.008, i, 0, 0), k.box('laneYellow2', 0.12, 0.012, 1.4, 4.9, 0.008, i, 0, 0);
    k.duct('z', -8.2, 5.2, -L / 2, L / 2, 0.6); k.pipes('z', 8.1, 5.0, -L / 2, L / 2);
    k.pendant(-3, H, 6, { hex: 0xdfe8ff, power: 2.4, dist: 14, drop: 1.0 }); k.pendant(3, H, 1, { hex: 0xdfe8ff, power: 2.2, dist: 14, mode: 'flicker', drop: 1.0 }); k.pendant(-3, H, -5, { hex: 0xdfe8ff, power: 2.0, dist: 13, drop: 1.0 });
    k.alarm(2.8, 3.9, -11.9, 0); k.alarm(-2.8, 3.9, -11.9, 0);

    this.spawnItem('shells', V3(-4.5, 0.3, 6.5), 'ショットガンシェル x8'); this.spawnItem('shells', V3(4.5, 0.3, -1.5), 'ショットガンシェル x8');
    this.spawnItem('herb', V3(-4.5, 0.3, -8.5), 'グリーンハーブ'); this.spawnItem('spray', V3(4.5, 0.3, 6.5), '救急スプレー（全回復）');
    this.addExplosive(-5.0, -2.0); this.addExplosive(5.2, 4.6); this.addExplosive(5.0, -8.6);
    this.spawnDoor({ position: V3(0, 1.4, L / 2 - 0.2), size: V3(3.0, 2.8, 0.4), targetRoom: 'courtyard', spawnPos: V3(0, 0, -10.2), spawnRot: 0, label: '中庭への搬入ゲート', style: 'shutter', locked: false });
    this.spawnDoor({ position: V3(0, 1.5, -L / 2 + 0.25), size: V3(3.6, 3.0, 0.4), targetRoom: 'b3_corridor', spawnPos: V3(0, 0, 8.8), spawnRot: Math.PI, label: '地下研究所への機密隔壁扉', style: 'vault', locked: true, reqKey: 'boss_defeated', lockMsg: '顔がけすじーの巨大クモが立ち塞がっている！ ボスを倒さなければ先へ進めない！' });
    this.enemy('spider_boss', 0, -5.0, 0, { hp: 320, speed: 1.95 }); this.enemy('crow', -4.2, -2.5, 0.3); this.enemy('crow', 4.2, -3.5, -0.3);
    cam.setZones([
      this.zone('wh_south', -W / 2, W / 2, 1, L / 2, [0, 4.4, 11.2], [0, 1.2, 2], 56),
      this.zone('wh_north_boss', -W / 2, W / 2, -L / 2, 1, [5.2, 4.3, 2.5], [0, 1.2, -6], 58)
    ]);
  }

  // 放射状のクモの巣
  web(a, b, r, ry = 0) {
    const k = this.k, c = a.clone().lerp(b, 0.45), n = 11, pts = [];
    k.at(c.x, c.y, c.z, ry, () => {
      for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, R = r * k.rnd(0.8, 1.15); pts.push([Math.cos(t) * R, Math.sin(t) * R * 0.75, k.rnd(-0.1, 0.25)]); k.rod('webSilk', [0, 0, 0.1], pts[i], 0.007, 0.005, 4); }
      for (let q = 0.18; q < 1; q += 0.16) for (let i = 0; i < n; i++) { const p = pts[i], s = pts[(i + 1) % n]; k.rod('webSilk', [p[0] * q, p[1] * q, p[2] * q + 0.1], [s[0] * q, s[1] * q - 0.02, s[2] * q + 0.1], 0.004, 0.004, 3); }
    });
  }

  // ============================================================
  // STAGE 3
  // ============================================================
  buildB3Corridor(player, cam) {
    const W = 14, L = 22, H = 4.4, k = this.k;
    this.size(W, L, H, 'facility');
    k.room({ W, L, H, floor: 'panel', wall: 'labWall', low: 'darkPanel', lowH: 0.7, ceil: 'darkPanel', rib: 2.75 });
    [-5.4, 5.4].forEach((x, a) => [-5.5, 0, 5.5].forEach((z, b) => { k.pod(x, z, { r: 0.85, broken: a === 1 && b === 2, hex: 0x4dffd0 }); k.col(x, z, 2, 2, 3.6); }));
    // 中央の床ライトと配管溝
    for (const s of [-1, 1]) { k.box('glowCyan', 0.05, 0.015, L - 1, s * 2.4, 0.01, 0, 0, 0); k.box('plate', 1.1, 0.02, L - 1, s * 1.5, 0.008, 0, 0, 0); k.pipes('z', s * 3.9, 4.05, -L / 2, L / 2, [[0, 0.1], [s * 0.26, 0.06], [s * 0.44, 0.06]]); }
    k.light(0x4fd8ff, 0.8, 7, 0, 0.5, 7.5); k.light(0x4fd8ff, 0.8, 7, 0, 0.5, -8);
    for (let z = -8; z <= 8; z += 4) { k.box('darkPanel', W, 0.3, 0.5, 0, H - 0.15, z); k.box('glowCyan', 3.0, 0.02, 0.1, 0, H - 0.31, z, 0, 0); }
    [[-6.6, 2.75, 1.57], [-6.6, -2.75, 1.57], [6.6, 2.75, -1.57]].forEach(([x, z, r]) => { k.at(x, 0, z, r, () => { k.box('darkPanel', 1.8, 1.0, 0.55, 0, 0.5, 0); k.box('plasticDark', 1.7, 0.04, 0.5, 0, 1.03, 0.04, 0, 0.01, 0.25); k.monitor(-0.4, 1.02, -0.1); k.monitor(0.35, 1.02, -0.1, -0.1); for (let i = 0; i < 10; i++) k.box(i % 4 ? 'glowCyan' : 'glowRed', 0.03, 0.02, 0.03, -0.7 + i * 0.15, 1.05, 0.2, 0, 0); k.shade(0, 0, 1.8, 0.6); }); k.col(x, z, 0.65, 1.8, 1.05); });
    k.sign(['LEVEL B3', 'BIO-CULTURE CORRIDOR'], 2.6, 0.7, 0, 3.55, -10.93, 0, { bg: '#0f2a38', fg: '#7fe4ff', emissive: 0.9 });
    k.stain('pool', 4.0, 5.2, 2.6, [0.01, 0.1, 0.06], 0.7); k.stain('blood', -1, -3, 2.2); k.stain('blood', 1.4, 3.4, 1.8); k.rubble(3.6, 5.4, 0.9, 14, 'glass'); k.papers(0, 1, 7, 1.6); k.splat(6.92, 1.6, -5.2, 1.6, -Math.PI / 2);
    k.tubeLight(0, 4.05, 6, { hex: 0xbfeaff, power: 1.5 }); k.tubeLight(0, 4.05, 0, { hex: 0xbfeaff, power: 1.5, mode: 'flicker' }); k.tubeLight(0, 4.05, -6, { hex: 0xbfeaff, power: 1.5 }); k.alarm(2.6, 3.4, -10.9, 0);

    this.spawnItem('shells', V3(-3.2, 0.3, 4.5), 'ショットガンシェル x8'); this.spawnItem('ammo', V3(3.2, 0.3, -2.5), '9mm弾薬 x15'); this.spawnItem('herb', V3(-3.2, 0.3, -7.5), 'グリーンハーブ');
    this.spawnItem('file', V3(-6.45, 1.08, 2.4), '計画書「連結体」', 'file_plan');
    this.addBench(-4.2, 10.3, Math.PI);
    this.spawnDoor({ position: V3(0, 1.4, L / 2 - 0.2), size: V3(2.4, 2.8, 0.35), targetRoom: 'warehouse', spawnPos: V3(0, 0, -9.8), spawnRot: 0, label: '大倉庫への連絡エレベーター', style: 'steel', locked: false });
    this.spawnDoor({ position: V3(W / 2 - 0.2, 1.4, -2.5), size: V3(0.35, 2.6, 2.2), targetRoom: 'b3_experiment', spawnPos: V3(-5.8, 0, 0), spawnRot: Math.PI / 2, label: '生体機甲実験室', style: 'steel', locked: false });
    this.spawnDoor({ position: V3(0, 1.5, -L / 2 + 0.25), size: V3(3.4, 3.0, 0.4), targetRoom: 'b3_core', spawnPos: V3(0, 0, 10.2), spawnRot: Math.PI, label: '中央実験炉（最深部ボスフロア）', style: 'vault', locked: true, reqKey: 'core_key', lockMsg: '厳重なバイオハザード隔壁で閉ざされている。【中央実験炉の認証キー】が必要だ。' });
    this.enemy('slime_cluster', -1.4, 1.5, 0.2); this.enemy('beam_walker', 1.6, -4.2, -0.2); this.enemy('slime_cluster', -1.2, -7.2, 0.1);
    cam.setZones([
      this.zone('b3_corr_south', -W / 2, W / 2, 0, L / 2, [3.6, 3.6, 10.2], [0, 1.1, 2], 54),
      this.zone('b3_corr_north', -W / 2, W / 2, -L / 2, 0, [-3.6, 3.6, 0.5], [0, 1.1, -6.5], 55)
    ]);
  }

  buildB3Experiment(player, cam) {
    const W = 16, L = 14, H = 4.2, k = this.k;
    this.size(W, L, H, 'facility');
    k.room({ W, L, H, floor: 'tile', wall: 'labWall', low: 'wainscot', lowH: 1.2, ceil: 'darkPanel', rib: 4 });
    [[4.5, -4.8], [4.5, 4.8]].forEach(([x, z], i) => {
      k.at(x, 0, z, 0, () => { k.box('steel', 3.2, 0.08, 1.2, 0, 0.96, 0); k.box('paintGrey', 1.4, 0.9, 0.7, 0, 0.46, 0); k.box('steel', 3.0, 0.05, 1.0, 0, 0.12, 0); k.stain('blood', 0, 0, 0.01); k.box('clothBlood', 1.5, 0.012, 0.7, -0.3, 1.006, 0, 0.1, 0); for (let j = 0; j < 6; j++) k.rod('steel', [0.95 + j * 0.07, 1.01, -0.2], [0.95 + j * 0.07, 1.01, 0.05], 0.006); k.shade(0, 0, 3.2, 1.2); });
      k.col(x, z, 3.2, 1.2, 1.0);
      // 手術灯
      k.rod('steel', [x, H, z], [x, 3.0, z], 0.03); k.rod('steel', [x, 3.0, z], [x - 0.5, 2.7, z], 0.025); k.cyl('paintWhite', 0.12, 0.42, 0.16, x - 0.5, 2.6, z, { seg: 22 }); k.cyl('glowWhite', 0.34, 0.34, 0.02, x - 0.5, 2.52, z, { seg: 20 });
      const s = k.light(0xe8f4ff, 2.2, 8, x - 0.5, 2.2, z, i ? 'flicker' : 'steady'); k.shaft(0xe8f4ff, x - 0.5, 2.5, z, 0.35, 1.2, 1.6, 0.1, s);
    });
    // 改造途中の機械腕
    k.at(7.0, 0, 0, -Math.PI / 2, () => { k.box('paintYellow', 1.8, 0.5, 1.0, 0, 0.25, 0); k.cyl('paintDark', 0.3, 0.4, 0.5, 0, 0.75, 0); k.rod('paintYellow', [0, 0.9, 0], [0.2, 2.1, 0.5], 0.16, 0.13, 12); k.sph('steel', 0.2, 0.2, 2.1, 0.5); k.rod('paintYellow', [0.2, 2.1, 0.5], [0, 1.6, 1.5], 0.12, 0.1, 12); for (const a of [-1, 1]) k.rod('steel', [0, 1.6, 1.5], [a * 0.14, 1.25, 1.8], 0.05, 0.015); k.shade(0, 0, 1.8, 1); }); k.col(7.0, 0, 1.2, 1.9, 2);
    k.shelf(-1.0, -6.75, 3.2, 2.4, 0.4, 0, 'paintGrey', 'bottles'); k.col(-1.0, -6.75, 3.2, 0.5, 2.4); k.shelf(-6.0, 6.75, 2.4, 2.4, 0.4, Math.PI, 'paintGrey', 'files'); k.col(-6.0, 6.75, 2.4, 0.5, 2.4);
    k.pod(-6.8, -5.6, { r: 0.7, h: 2.4 }); k.col(-6.8, -5.6, 1.7, 1.7, 3); k.curtain(1.2, 5.6, 2.2, Math.PI / 2, true); k.col(1.2, 5.6, 0.2, 2.2, 1.4);
    k.iv(2.4, -5.6); k.iv(6.6, 4.0); k.stain('pool', 4.4, -3.6, 2.4); k.stain('blood', 1.6, 0.4, 2.4); k.stain('blood', 4.0, 3.3, 2.0); k.papers(-3, 2, 9, 1.5); k.splat(7.92, 1.6, 3.6, 1.8, -Math.PI / 2); k.splat(4.6, 1.8, -6.92, 1.9, 0);
    k.at(0.6, 2.1, 6.93, Math.PI, () => { k.box('paintGrey', 1.5, 0.75, 0.08, 0, 0, 0); this.xray(-0.36, 0, 0.05); this.xray(0.36, 0, 0.05); });
    k.tubeLight(-4, 3.9, 0, { hex: 0xcfe8ff, power: 1.4, ry: 1.57 }); k.alarm(-7.9, 3.4, -2.2, Math.PI / 2); k.light(0xff5a90, 0.9, 9, 1.5, 3.2, 0); k.duct('x', -5.8, 3.85, -W / 2, W / 2, 0.45); k.pipes('x', 6.3, 3.85, -W / 2, W / 2);

    this.spawnItem('core_key', V3(4.5, 1.15, -4.8), '中央実験炉の認証キー'); this.spawnItem('shells', V3(4.5, 1.15, 4.8), 'ショットガンシェル x8'); this.spawnItem('ammo', V3(-2.5, 0.3, -4.8), '9mm弾薬 x15'); this.spawnItem('spray', V3(-2.5, 0.3, 4.8), '救急スプレー（全回復）');
    this.spawnItem('file', V3(5.6, 1.05, -4.6), '手術記録「機甲化」', 'file_surgery');
    this.spawnDoor({ position: V3(-W / 2 + 0.2, 1.4, 0), size: V3(0.35, 2.6, 2.2), targetRoom: 'b3_corridor', spawnPos: V3(4.8, 0, -2.5), spawnRot: -Math.PI / 2, label: '第1培養回廊へ戻る', style: 'steel', locked: false });
    this.enemy('beam_walker', 2.2, -2.0, -1.4); this.enemy('beam_walker', 2.6, 2.4, -1.6); this.enemy('slime_cluster', -0.5, 0.4, -1.2);
    cam.setZones([this.zone('b3_exp_main', -W / 2, W / 2, -L / 2, L / 2, [-6.8, 3.6, 5.2], [1.5, 1, 0], 58)]);
  }

  buildB3Core(player, cam) {
    const W = 20, L = 26, H = 6.2, k = this.k;
    this.size(W, L, H, 'core'); this.music = 'boss';
    k.room({ W, L, H, floor: 'plate', wall: 'darkPanel', low: 'concrete', lowH: 1.0, ceil: 'darkPanel', beams: 4.3, rib: 4 });
    [[-7.6, 4], [7.6, 4], [-7.6, -5], [7.6, -5]].forEach(([x, z]) => {
      k.cyl('darkPanel', 1.1, 1.25, 1.0, x, 0.5, z, { seg: 24 }); k.cyl('darkPanel', 1.2, 1.0, 0.9, x, 5.6, z, { seg: 24 }); k.cyl('tankHot', 0.72, 0.72, 4.2, x, 3.1, z, { seg: 22, open: true }); k.cyl('glowHot', 0.2, 0.2, 4.2, x, 3.1, z, { seg: 12 });
      for (let i = 0; i < 6; i++) { const a = i * 1.047; k.rod('paintDark', [x + Math.cos(a) * 0.95, 0.9, z + Math.sin(a) * 0.95], [x + Math.cos(a) * 0.95, 5.3, z + Math.sin(a) * 0.95], 0.06); } for (const y of [1.9, 3.1, 4.3]) k.tor('paintYellow', 0.96, 0.05, x, y, z, Math.PI / 2);
      k.shade(x, z, 2.8, 2.8); k.light(0xff7a3a, 1.7, 9, x + (x > 0 ? -1.4 : 1.4), 2.2, z, 'pulse'); k.col(x, z, 2.3, 2.3, 5);
    });
    // 中央リアクターの床リングと警告線
    for (const r of [2.6, 4.2, 5.8]) k.put('laneYellow2', new THREE.RingGeometry(r, r + 0.14, 48), 0, 0.012, -1, -Math.PI / 2); k.put('glowRedDim', new THREE.RingGeometry(3.3, 3.42, 48), 0, 0.012, -1, -Math.PI / 2);
    k.cyl('darkPanel', 2.4, 2.8, 0.9, 0, H - 0.45, -1, { seg: 32 }); k.cyl('glowHot', 1.4, 1.4, 0.06, 0, H - 0.93, -1, { seg: 28 }); k.light(0xff9a5a, 2.2, 14, 0, H - 1.6, -1); k.shaft(0xff8a4a, 0, H - 0.95, -1, 1.3, 2.7, H - 1, 0.07);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.tube('rubber', [[s * 1.8, H - 0.5, -1 + (i - 1.5) * 0.4], [s * 4.5, H - 1.3 - i * 0.1, 0 + i * 0.4], [s * 7.6, 5.7, i < 2 ? -5 : 4]], 0.07, 24);
    // 2階キャットウォーク
    for (const s of [-1, 1]) { k.box('plate', 1.4, 0.08, L - 1, s * 9.2, 3.5, 0, 0, 0); for (const y of [3.95, 4.4]) k.rod('paintYellow', [s * 8.52, y, -L / 2 + 0.6], [s * 8.52, y, L / 2 - 0.6], 0.025); for (let z = -12; z <= 12; z += 2) k.rod('paintYellow', [s * 8.52, 3.5, z], [s * 8.52, 4.4, z], 0.025); for (let z = -10; z <= 10; z += 5) k.rod('paintDark', [s * 9.9, 2.4, z], [s * 8.6, 3.45, z], 0.05); }
    [[-9.4, 9.4, 1.57], [9.4, 9.4, -1.57], [-9.4, -10.4, 1.57], [9.4, -10.4, -1.57]].forEach(([x, z, r]) => { k.at(x, 0, z, r, () => { k.box('darkPanel', 2.4, 1.1, 0.8, 0, 0.55, 0); k.monitor(-0.6, 1.1, 0); k.monitor(0.1, 1.1, 0); k.box('plasticDark', 2.2, 0.04, 0.4, 0, 1.12, 0.2, 0, 0.01, 0.2); k.shade(0, 0, 2.4, 0.8); }); k.col(x, z, 0.9, 2.4, 1.1); });
    k.crate(-9.0, 0, 0, 1.1, 0.2); k.col(-9.0, 0, 1.2, 1.2, 1.1); k.crate(9.0, 0, -0.4, 1.1, 0.4); k.col(9.0, -0.4, 1.2, 1.2, 1.1);
    k.stain('pool', 0, -5.5, 4); k.stain('blood', -3, 1, 2.6); k.stain('blood', 3.6, -4, 2.4); k.rubble(-5.4, -10.6, 1.0, 18, 'metal'); k.rubble(6, 10.6, 0.9, 16, 'metal');
    k.sign(['CENTRAL REACTOR'], 4.0, 0.6, 0, 4.2, -12.9, 0, { bg: '#3a0f0c', fg: '#ff9a70', emissive: 1.0 }); k.alarm(-3.4, 4.0, -12.9); k.alarm(3.4, 4.0, -12.9);
    k.tubeLight(0, 5.6, 7.5, { hex: 0xcfe4ff, power: 1.8, dist: 14 });

    this.spawnItem('shells', V3(-5, 0.3, 8), 'ショットガンシェル x8'); this.spawnItem('shells', V3(5, 0.3, -1.5), 'ショットガンシェル x8'); this.spawnItem('ammo', V3(-5, 0.3, -8.5), '9mm弾薬 x15'); this.spawnItem('herb', V3(5, 0.3, -8.5), 'グリーンハーブ'); this.spawnItem('spray', V3(5, 0.3, 8), '救急スプレー（全回復）');
    this.addExplosive(-5.4, 0.4); this.addExplosive(5.4, 2.4); this.addExplosive(-5.2, -4.8); this.addExplosive(4.8, -6.6);
    this.spawnDoor({ position: V3(0, 1.4, L / 2 - 0.2), size: V3(3.0, 2.8, 0.4), targetRoom: 'b3_corridor', spawnPos: V3(0, 0, -9.2), spawnRot: 0, label: '第1培養回廊へ戻る', style: 'steel', locked: false });
    this.spawnDoor({ position: V3(0, 1.5, -L / 2 + 0.25), size: V3(3.8, 3.0, 0.4), targetRoom: 'stage4_escape', spawnPos: V3(0, 0, 38), spawnRot: Math.PI, label: '地上脱出路へのエレベーター', style: 'vault', locked: true, reqKey: 'mecha_boss_defeated', lockMsg: '機甲キャタピラ巨大けすじーが立ち塞がっている！ 撃破しなければ地上へ出られない！' });
    this.enemy('mecha_boss', 0, -5.5, 0, { hp: 480, speed: 2.05 }); this.enemy('slime_cluster', -4.5, -2.5, 0.3); this.enemy('beam_walker', 4.5, -3.5, -0.3);
    cam.setZones([
      this.zone('b3_core_south', -W / 2, W / 2, 1, L / 2, [0, 4.7, 12.2], [0, 1.4, 2], 58),
      this.zone('b3_core_north', -W / 2, W / 2, -L / 2, 1, [5.8, 4.6, 2.8], [0, 1.5, -6.5], 60)
    ]);
  }

  // ============================================================
  // STAGE 4：縦に走り抜ける脱出路
  // ============================================================
  buildStage4(player, cam) {
    const W = 14, L = 90, H = 9, k = this.k;
    this.size(W, L, H, 'highway'); this.music = 'chase';
    this.addSky([-30, 30, -70]);
    k.plane('asphalt', W + 0.4, L + 4, 0, 0, 0, -Math.PI / 2); k.plane('dirt', 70, L + 60, 0, -0.06, 0, -Math.PI / 2);
    for (let z = -38; z <= 42; z += 5.5) k.box('laneYellow2', 0.2, 0.01, 2.8, 0, 0.006, z, k.rnd(-0.02, 0.02), 0);
    for (const s of [-1, 1]) {
      k.box('lanePaint', 0.14, 0.01, L, s * 5.7, 0.006, 0, 0, 0); k.box('concrete', 0.5, 0.2, L, s * 6.75, 0.08, 0, 0, 0.03);
      for (let z = -44; z <= 44; z += 2) k.box('steel', 0.09, 0.95, 0.12, s * 6.85, 0.45, z); k.box('metal', 0.06, 0.3, L, s * 6.78, 0.75, 0, 0, 0.02); k.box('metal', 0.09, 0.07, L, s * 6.76, 0.75, 0, 0, 0.02);
      for (let z = -43; z <= 44; z += 5) { k.box('paintDark', 0.12, 3.2, 0.12, s * 7.3, 1.6, z); if (k.rnd() < 0.75) k.box('corrugated', 0.05, 2.6, 4.9, s * 7.32, 1.4, z + 2.5, 0, 0); }
      for (let z = -42; z < 44; z += 6) k.tree(s * k.rnd(9, 14), z + k.rnd(-2, 2), k.rnd(5, 8), 1.2);
    }
    k.shell(W, L, 3.6);
    this.skyline([[-22, -62, 14, 18, 8], [0, -70, 16, 26, 8], [20, -60, 14, 15, 8], [-20, 58, 16, 20, 8], [6, 56, 26, 15, 8], [28, 60, 12, 22, 8]]);
    // 病院のゲート（スタート地点）
    k.at(0, 0, 44.6, Math.PI, () => { k.box('concrete', 14, 4.4, 0.6, 0, 2.2, 0, 0, 0); k.box('voidBlack', 4, 3, 0.1, 0, 1.5, 0.32); k.sign(['K市 総合病院'], 4.2, 0.7, 0, 3.6, 0.32, 0, { bg: '#d6d6c8', fg: '#21463c' }); k.light(0xff4a30, 1.6, 9, 0, 3, 1.4, 'pulse'); });
    for (let z = 34, i = 0; z >= -36; z -= 11.6, i++) k.lampPost(i % 2 ? 6.4 : -6.4, z, { dir: i % 2 ? -1 : 1, h: 5, arm: 1.5, dist: 17, power: 2.6, mode: i % 3 === 1 ? 'flicker' : 'steady' });
    [[-3.6, 29.0, 2.1, 3.8, 'paintRed', 0], [3.5, 8.5, 2.2, 3.6, 'paintWhite', 0], [-3.4, -13.5, 2.2, 3.6, 'paintBlue', Math.PI]].forEach(([x, z, w, d, m, r]) => { k.at(x, 0, z, r, () => k.car({ mat: m, wreck: true, jeep: false })); k.col(x, z, w, d + 0.6, 1.5); });
    this.fires.push({ p: V3(-3.6, 1.2, 30.4), s: 0.5, rate: 1 }, { p: V3(-3.4, 1.2, -14.9), s: 0.5, rate: 1 }); k.light(0xff7a28, 2.2, 9, -3.2, 1.9, 30.8, 'fire'); k.light(0xff7a28, 2.2, 9, -3.0, 1.9, -15.4, 'fire');
    k.jersey(4.6, 35.4, 2, 0.3); k.col(4.6, 35.4, 2, 0.9, 0.85); k.jersey(-4.6, 5.8, 2, -0.2); k.col(-4.6, 5.8, 2, 0.8, 0.85); k.jersey(4.4, -11, 2, 0.2); k.col(4.4, -11, 2, 0.8, 0.85); k.jersey(4.8, -29.4, 2, 0); k.col(4.8, -29.4, 2, 0.6, 0.85);
    for (const [x, z] of [[1, 37], [-1.8, 24], [1.6, 10], [-1, -8], [1.8, -20], [-1.6, -30]]) { k.stain('blood', x, z, 2.6); k.papers(x + 1, z + 2, 4, 1.2); }
    k.rubble(-5.6, 14, 0.8, 16); k.rubble(5.6, 26, 0.8, 16); k.rubble(5.4, -17, 0.8, 16);

    this.spawnItem('ammo', V3(2.8, 0.3, 33), '9mm弾薬 x15'); this.spawnItem('shells', V3(-2.8, 0.3, 22), 'ショットガンシェル x8'); this.spawnItem('herb', V3(3, 0.3, 14), 'グリーンハーブ'); this.spawnItem('shells', V3(-3, 0.3, 1), 'ショットガンシェル x8'); this.spawnItem('herb', V3(3.2, 0.3, -9), 'グリーンハーブ'); this.spawnItem('ammo', V3(-2.8, 0.3, -19), '9mm弾薬 x15'); this.spawnItem('spray', V3(3.2, 0.3, -31), '救急スプレー（全回復）');
    this.addExplosive(5.2, 28.5); this.addExplosive(-5.0, 10.5); this.addExplosive(5.0, -18.5);

    const drop = (box) => { const i = this.colliders.indexOf(box); if (i !== -1) this.colliders.splice(i, 1); };
    const beacon = (x, y, z, hex, r = 0.13) => {
      const mat = new THREE.MeshBasicMaterial({ color: Mats.C(hex).multiplyScalar(2.6) }); const m = new THREE.Mesh(new THREE.OctahedronGeometry(r, 1), mat); m.position.set(x, y, z);
      const g = this.glow(hex, 1.5); g.position.set(x, y, z); this.roomGroup.add(m, g); const l = this.lights.add(hex, 1.6, 7, x, y + 0.2, z + 0.4, 'pulse');
      return { m, off: (h2) => { mat.color.copy(Mats.C(h2)); g.material.color.copy(Mats.C(h2)); l.color.copy(Mats.C(h2)); l.mode = 'steady'; l.power = 0.7; } };
    };

    // 第1ゲート：レバーで開くシャッター
    const k1 = new Kit(); const g1Z = 18;
    for (let y = 0.15; y < 2.8; y += 0.3) k1.box('paintRed', W - 1.4, 0.27, 0.14, 0, y, 0, 0, 0.03); for (let x = -5; x <= 5; x += 2.5) k1.box('paintYellow', 0.9, 0.5, 0.17, x, 1.4, 0, 0, 0.01, 0, 0.6);
    const gate1 = k1.flush(); gate1.position.z = g1Z; this.roomGroup.add(gate1);
    k.box('paintDark', W - 0.6, 0.5, 0.7, 0, 3.1, g1Z); for (const s of [-1, 1]) k.box('paintDark', 0.6, 3.3, 0.7, s * 6.5, 1.65, g1Z); k.sign(['第1封鎖ゲート'], 2.6, 0.4, 0, 3.1, g1Z + 0.37, 0, { bg: '#1a1a1a', fg: '#ffc94a', emissive: 1 });
    const col1 = new THREE.Box3(V3(-W / 2, 0, g1Z - 0.35), V3(W / 2, 3.0, g1Z + 0.35)); this.colliders.push(col1);
    k.box('paintYellow', 0.7, 1.2, 0.5, 4.4, 0.6, g1Z + 2.2); k.box('plasticDark', 0.55, 0.4, 0.05, 4.4, 1.0, g1Z + 2.47); k.rod('steel', [4.4, 1.2, g1Z + 2.2], [4.4, 1.55, g1Z + 2.35], 0.03); k.sph('glowRed', 0.06, 4.4, 1.58, g1Z + 2.36); k.shade(4.4, g1Z + 2.2, 0.8, 0.6);
    const b1 = beacon(4.4, 2.0, g1Z + 2.2, 0x30ffd0);
    this.gimmicks.push({ id: 'gate1_lever', pos: V3(4.4, 1.2, g1Z + 2.2), beacon: b1.m, activated: false, promptText: '第1ゲートの緊急解除レバーを引く', objective: '緊急解除レバーで第1ゲートを開けろ', onActivate: (app) => {
      drop(col1); this.animated.push({ t: 0, f: (o, dt) => { gate1.position.y = Math.min(3.0, gate1.position.y + dt * 3.2); return gate1.position.y < 3.0; } });
      b1.off(0x20ff60); this.sound.playDoor(); if (app) app.showSubtitle('第1ゲート開放！ そのまま北へ走れ！', 3000);
    } });

    // 第2ゲート：燃料ドラム缶を爆破
    const g2Z = -4, k2 = new Kit(); k2.seed = 77;
    for (let i = 0; i < 16; i++) k2.box(['counterWood', 'metal', 'concrete', 'paintGrey'][i % 4], k2.rnd(1.2, 3), k2.rnd(0.16, 0.5), k2.rnd(0.2, 0.6), k2.rnd(-5.4, 5.4), k2.rnd(0.2, 1.7), k2.rnd(-0.25, 0.25), k2.rnd(-0.5, 0.5), 0.02, k2.rnd(-0.2, 0.2), k2.rnd(-0.5, 0.5));
    for (const x of [-5, -2.6, 2.4, 5]) k2.crate(x, 0, 0, 1.3, k2.rnd(-0.2, 0.2)); for (const x of [-3.9, 0.2, 3.7]) k2.jersey(x, 0.1, 2.0, k2.rnd(-0.1, 0.1)); for (const x of [-1.4, 0, 1.4]) k2.drum(x, 0.95, 'paintRed');
    for (let x = -6; x <= 6; x += 1.2) k2.tor('steel', 0.36, 0.012, x, 2.0, 0, 0.3, 1.2); const gate2 = k2.flush(); gate2.position.z = g2Z; this.roomGroup.add(gate2);
    const col2 = new THREE.Box3(V3(-W / 2, 0, g2Z - 0.6), V3(W / 2, 3.0, g2Z + 1.3)); this.colliders.push(col2);
    const b2 = beacon(0, 1.5, g2Z + 0.95, 0xff5520);
    this.gimmicks.push({ id: 'gate2_barrel', pos: V3(0, 0.6, g2Z + 0.95), hitR: 1.9, beacon: b2.m, activated: false, promptText: '燃料ドラム缶に着火する（撃っても起爆）', objective: '赤い燃料ドラム缶を撃ってバリケードを吹き飛ばせ', onActivate: (app) => {
      drop(col2); gate2.visible = false; b2.m.visible = false; b2.off(0x000000);
      this.explode(V3(0, 0.8, g2Z + 0.5), 5.5, 140, app, 1.8, true); if (app) app.showSubtitle('燃料ドラム缶を爆破して第2バリケードを突破した！', 3000);
      this.fires.push({ p: V3(-5, 0.1, g2Z), s: 0.6, rate: 1 }, { p: V3(5, 0.1, g2Z), s: 0.6, rate: 1 });
    } });

    // 第3ゲート：左右の動力ノードを止める
    const g3Z = -24; for (const s of [-1, 1]) { k.box('darkPanel', 0.8, 3.6, 0.9, s * 6.5, 1.8, g3Z); k.box('glowRed', 0.1, 3.0, 0.1, s * 6.05, 1.6, g3Z, 0, 0); } k.box('darkPanel', W - 0.6, 0.6, 0.9, 0, 3.6, g3Z); k.sign(['高圧レーザー隔壁'], 2.8, 0.42, 0, 3.6, g3Z + 0.47, 0, { bg: '#1a1a1a', fg: '#ff6a5a', emissive: 1 });
    const beams = new THREE.Group(); const bm = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.35, 0.5), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let y = 0.25; y < 3.2; y += 0.32) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, W - 1.6, 6).rotateZ(Math.PI / 2), bm); b.position.set(0, y, 0); beams.add(b); } beams.position.z = g3Z; this.roomGroup.add(beams); const l3 = this.lights.add(0xff2a50, 2, 9, 0, 1.6, g3Z + 1, 'pulse');
    this.animated.push({ t: 0, f: (o) => { bm.opacity = 0.65 + Math.sin(o.t * 40) * 0.2; return beams.visible; } });
    const col3 = new THREE.Box3(V3(-W / 2, 0, g3Z - 0.35), V3(W / 2, 3.2, g3Z + 0.35)); this.colliders.push(col3); let broken = 0;
    [['gate3_nodeL', -4.5, '左の動力ノード'], ['gate3_nodeR', 4.5, '右の動力ノード']].forEach(([id, x, label]) => {
      const z = g3Z + 2; k.cyl('darkPanel', 0.34, 0.44, 1.3, x, 0.65, z, { seg: 14 }); k.tor('paintYellow', 0.36, 0.03, x, 1.1, z, Math.PI / 2); for (let i = 0; i < 3; i++) k.rod('steel', [x + Math.cos(i * 2.09) * 0.28, 1.28, z + Math.sin(i * 2.09) * 0.28], [x + Math.cos(i * 2.09) * 0.2, 2.0, z + Math.sin(i * 2.09) * 0.2], 0.025); k.tube('rubber', [[x, 0.1, z - 0.3], [x * 1.1, 0.05, z - 1], [x * 1.35, 0.1, g3Z]], 0.05); k.shade(x, z, 0.9, 0.9);
      const b = beacon(x, 1.62, z, 0x40d8ff, 0.24);
      this.gimmicks.push({ id, pos: V3(x, 1.5, z), beacon: b.m, activated: false, promptText: `${label}を停止する（撃っても破壊可）`, objective: '左右の動力ノードを破壊してレーザーを止めろ', onActivate: (app) => {
        b.off(0x203038); this.fx.sparks(V3(x, 1.6, z), 40, null, [1.2, 4, 6]); this.fx.flash(V3(x, 1.8, z), 0x60d8ff, 6, 10, 0.4); broken++;
        if (broken >= 2) { drop(col3); beams.visible = false; l3.power = 0; this.sound.playItemGet(); if (app) app.showSubtitle('最終隔壁が開いた！ 目の前の脱出用4WD車両に乗り込め！', 4200); } else { this.sound.playJamClick(); if (app) app.showSubtitle('動力ノード(1/2)を破壊！ 反対側のもう1基も止めろ！', 2800); }
      } });
    });

    // ゴール：脱出用4WD
    const carZ = -40.5; k.at(0, 0, carZ, 0, () => k.car({ mat: 'paintGreen' })); k.col(0, carZ, 2.0, 4.5, 1.9); k.light(0xfff0c8, 3.0, 20, 0, 1.5, carZ + 4); for (const s of [-1, 1]) { const g = this.glow(0xfff0c8, 2.4); g.position.set(s * 0.63, 0.92, carZ + 2.4); this.roomGroup.add(g); }
    this.spawnDoor({ position: V3(0, 1.0, carZ + 2.75), size: V3(2.2, 1.4, 0.3), targetRoom: 'stage5_snake', spawnPos: V3(0, 0, 7.5), spawnRot: Math.PI, label: '脱出用4WD車両に乗り込んで発進', style: 'none', locked: false });

    this.enemy('mecha_boss', 0, 44, Math.PI, { hp: 420, speed: 1.95 });
    this.enemy('normal', -2.6, 32 - 6, 0, { speed: 1.55 }); this.enemy('cerberus', 2.8, 26.5, -0.2); this.enemy('crow', -1.8, 22.5);
    this.enemy('slime_cluster', -2.4, 12); this.enemy('beam_walker', 2.6, 4.5); this.enemy('clone', -1.5, 1.2, 0, { speed: 1.65 });
    this.enemy('chimera', 2.2, -11.5 + 2.6, 0, { hp: 150, speed: 1.85 }); this.enemy('cerberus', -2.0, -18.5, 0.2); this.enemy('beam_walker', 0, -20.5);
    this.enemy('cerberus', -2.6, -31); this.enemy('slime_cluster', 2.4, -33.5);
    cam.setVerticalScrollMode(true);
  }

  // ============================================================
  // STAGE 5：ハイウェイ最終決戦
  // ============================================================
  buildStage5(player, cam) {
    const W = 18, L = 34, H = 9, k = this.k;
    this.size(W, L, H, 'highway'); this.music = 'boss'; this.stage5CarExploded = false;
    this.addSky([30, 36, -60]);
    k.plane('asphalt', W + 2, L + 90, 0, 0, 0, -Math.PI / 2); k.shell(W, L, 3.8);
    for (let z = -56; z <= 56; z += 4.5) k.box('laneYellow2', 0.2, 0.01, 2.4, 0, 0.006, z, 0, 0);
    for (const s of [-1, 1]) {
      k.box('lanePaint', 0.14, 0.01, L + 80, s * 7.6, 0.006, 0, 0, 0); k.box('concrete', 0.7, 1.0, L + 80, s * 9.1, 0.5, 0, 0, 0.05); k.box('concrete', 0.35, 0.4, L + 80, s * 9.1, 1.15, 0, 0, 0.04);
      for (let z = -56; z <= 56; z += 2.8) { k.box('paintDark', 0.14, 3.0, 0.14, s * 9.2, 2.6, z); k.plane('glass', 2.6, 2.2, s * 9.2, 2.6, z + 1.4, 0, Math.PI / 2); }
      for (let z = -36; z <= 24; z += 12) k.lampPost(s * 8.7, z, { dir: -s, h: 5.4, arm: 1.7, hex: s > 0 ? 0xffb46a : 0xa8c8ff, dist: 18, power: 2.4, mode: (z + 36) % 36 === 24 ? 'flicker' : 'steady' });
    }
    this.skyline([[-30, -56, 12, 24, 8], [-16, -66, 14, 34, 8], [2, -72, 12, 22, 8], [18, -64, 14, 40, 8], [34, -52, 12, 26, 8], [-32, -10, 8, 26, 16], [34, 0, 8, 30, 16], [-20, 52, 14, 22, 8], [18, 54, 14, 30, 8]]);
    // 崩落で塞がれた前後
    const kr = new Kit(); kr.seed = 5;
    for (const [z, sd, q] of [[-17.2, 1, k], [17.4, -1, kr]]) for (let i = 0; i < 26; i++) q.box(i % 5 ? 'concrete' : 'asphalt', k.rnd(0.8, 2.6), k.rnd(0.4, 1.4), k.rnd(0.6, 1.8), k.rnd(-8.6, 8.6), k.rnd(0.1, 1.3), z - sd * k.rnd(0, 2.2), k.rnd(0, 3), 0.05, k.rnd(-0.6, 0.6), k.rnd(-0.6, 0.6));
    this.stage5Rubble = kr.flush(); this.roomGroup.add(this.stage5Rubble);
    k.at(-3, 0, -17.4, 0, () => { k.box('paintDark', 0.3, 6, 0.3, -5, 3, 0); k.box('paintDark', 0.3, 6, 0.3, 11, 3, 0); k.box('paintDark', 16.4, 0.4, 0.3, 3, 5.8, 0); k.sign(['K市中心部  2km', '福岡 方面  ↑'], 5.0, 1.7, 3, 4.9, 0.2, 0, { bg: '#0c5a3a', fg: '#f2fff6', emissive: 0.6, worn: 0.8 }); });
    [[-5.6, 13.2, 0.9, 'paintWhite'], [6.0, -12.6, -0.7, 'paintRed']].forEach(([x, z, r, m]) => { k.at(x, 0, z, r, () => k.car({ mat: m, wreck: true, jeep: false })); k.col(x, z, 3.6, 3.8, 1.3); });
    this.fires.push({ p: V3(6.0, 1.1, -13.2), s: 0.5, rate: 1 }); k.light(0xff7a28, 2.4, 10, 5.4, 2.0, -11.6, 'fire');
    for (const [x, z] of [[-3, -8], [3.4, 2], [-4, 5]]) k.stain('pool', x, z, 3.0, [0.02, 0.025, 0.035], 0.6); k.stain('blood', 0, -4, 3.4); k.rubble(-7, -6, 0.9, 16); k.rubble(7.2, 9, 0.9, 16);

    // 乗ってきた4WD（ダメージ進行で爆発しロケットランチャーが出る）
    const kc = new Kit(); kc.at(0, 0, 0, Math.PI, () => kc.car({ mat: 'paintGreen' })); const car = kc.flush(); car.position.set(0, 0, 11.2); this.roomGroup.add(car); this.stage5CarGroup = car;
    this.stage5CarHeadlight = this.lights.add(0xfff0c8, 0.9, 16, 0, 1.4, 6.8); this.stage5CarCol = new THREE.Box3(V3(-1.1, 0, 8.9), V3(1.1, 1.9, 13.5)); this.colliders.push(this.stage5CarCol);

    this.spawnItem('ammo', V3(-6.2, 0.3, 6.5), '9mm弾薬 x15'); this.spawnItem('shells', V3(6.2, 0.3, 6.5), 'ショットガンシェル x8'); this.spawnItem('herb', V3(-6.2, 0.3, -1.5), 'グリーンハーブ'); this.spawnItem('shells', V3(6.2, 0.3, -1.5), 'ショットガンシェル x8'); this.spawnItem('spray', V3(-6.2, 0.3, -9.5), '救急スプレー（全回復）'); this.spawnItem('ammo', V3(6.2, 0.3, -8.6), '9mm弾薬 x15');
    this.enemy('snake_boss', 0, -5.5, 0, { hp: 520, speed: 2.15 });
    cam.setZones([this.zone('stage5_highway_main', -W / 2, W / 2, -L / 2, L / 2, [0, 7.2, 15.6], [0, 1.5, -1.5], 60)]);
  }

  triggerCarExplosionForRPG(app) {
    if (this.stage5CarExploded) return;
    this.stage5CarExploded = true;
    this.sound.playExplosion();
    this.fx.explosion(V3(0, 1.0, 10.8), 1.7);
    if (this.stage5CarGroup) {
      const burnt = Mats.get('voidBlack').clone(); burnt.color.setRGB(0.012, 0.01, 0.009); burnt.roughness = 0.85;
      this.stage5CarGroup.rotation.set(-0.06, 0, 0.13);
      this.stage5CarGroup.traverse(m => { if (m.isMesh && !m.isInstancedMesh) m.material = burnt; });
    }
    if (this.stage5CarHeadlight) { this.stage5CarHeadlight.color.copy(Mats.C(0xff6a20)); this.stage5CarHeadlight.mode = 'fire'; this.stage5CarHeadlight.pos.set(0, 2.2, 10.4); }
    for (const [x, z, s] of [[0, 10, 0.9], [0.4, 12, 0.7], [-0.5, 11, 0.8]]) this.fires.push({ p: V3(x, 1.0, z), s, rate: 1.4 });
    this.spawnItem('rocket_launcher', V3(0, 0.38, 6.8), 'ロケットランチャー（弾数無限）', 'stage5_rpg_drop');
    if (app) app.showSubtitle('脱出車両が大爆発し、中からロケットランチャーが飛び出した！ 拾って【無敵待機中】の蛇けすじーに撃ち込め！', 6200);
  }

  // ============================================================
  // 共通：爆発・ドラム缶・強化台・アイテム・ドア
  // ============================================================
  explode(p, radius, damage, app, scale = 1, sparePlayer = false) {
    this.fx.explosion(p, scale);
    this.sound.playExplosion();
    if (!app) return;
    for (const e of app.enemies) {
      if (!e || e.isDead) continue;
      const d = Math.hypot(e.position.x - p.x, e.position.z - p.z);
      if (d < radius) {
        e.takeDamage(Math.round(damage * (1 - d / radius * 0.5)), new THREE.Vector3(e.position.x - p.x, 0, e.position.z - p.z).normalize(), 'explosion', e.position.clone().setY(1));
        app.onZombieHit(e, 'explosion');
      }
    }
    if (!sparePlayer) {
      const d = Math.hypot(app.player.position.x - p.x, app.player.position.z - p.z);
      if (d < radius * 0.6) app.player.takeDamage(Math.round(28 * (1 - d / radius)), p, this.colliders, null);
    }
    for (const b of this.explosives) if (!b.done && b.pos.distanceTo(p) < radius) setTimeout(() => this.detonate(b, app), 180);
  }

  addExplosive(x, z) {
    const kb = new Kit(); kb.seed = Math.abs(x * 97 + z * 31) | 1;
    kb.drum(0, 0, 'paintRed'); kb.cyl('paintYellow', 0.304, 0.304, 0.16, 0, 0.44, 0, { seg: 22, open: true });
    const g = kb.flush(); g.position.set(x, 0, z); this.roomGroup.add(g);
    const col = new THREE.Box3(V3(x - 0.3, 0, z - 0.3), V3(x + 0.3, 0.9, z + 0.3)); this.colliders.push(col);
    this.explosives.push({ pos: V3(x, 0.45, z), g, col, done: false });
  }

  detonate(b, app) {
    if (b.done || !b.g.parent) return;
    b.done = true; b.g.visible = false;
    const i = this.colliders.indexOf(b.col); if (i !== -1) this.colliders.splice(i, 1);
    this.explode(b.pos.clone(), 4.2, 95, app, 1);
  }

  // 武器強化台
  addBench(x, z, ry) {
    const k = this.k;
    k.at(x, 0, z, ry, () => {
      k.box('paintDark', 1.5, 0.82, 0.6, 0, 0.42, 0); k.box('counterWood', 1.6, 0.07, 0.72, 0, 0.87, 0.02); k.box('paintDark', 1.5, 0.8, 0.05, 0, 1.4, -0.28); k.box('blackMetal', 0.2, 0.17, 0.26, 0.5, 0.98, 0.1); k.box('steel', 0.4, 0.03, 0.08, -0.35, 0.92, 0.12, 0.3); k.box('paintRed', 0.32, 0.16, 0.2, -0.5, 0.98, -0.1);
      k.sign(['武器強化台'], 1.1, 0.28, 0, 1.55, -0.245, 0, { bg: '#0c2a2c', fg: '#6ff5e0', emissive: 1.2, worn: 0.2 });
      k.light(0x5ff0dc, 1.0, 4.5, 0, 1.6, 0.7); k.shade(0, 0, 1.6, 0.8);
    });
    const sw = Math.abs(Math.sin(ry)) > 0.5; k.col(x, z, sw ? 0.75 : 1.6, sw ? 1.6 : 0.75, 0.95);
    this.stations.push({ type: 'bench', pos: V3(x, 0.9, z), label: '武器を強化する' });
  }

  glow(hex, size) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: Mats.decal('soft'), color: Mats.C(hex), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(size); return s;
  }

  itemMesh(type) {
    const k = new Kit(); let hex = 0xfff0b0;
    if (type === 'ammo' || type === 'shells') {
      const red = type === 'shells'; hex = red ? 0xff8a60 : 0x9adcff;
      k.box(red ? 'paintRed' : 'paintGreen', 0.26, 0.13, 0.17, 0, 0.065, 0, 0, 0.012); k.box('paper', 0.262, 0.05, 0.172, 0, 0.06, 0, 0, 0.004);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) k.cyl(red ? 'paintRed' : 'brass', red ? 0.017 : 0.011, red ? 0.017 : 0.011, 0.05, -0.09 + i * 0.045, 0.145, -0.05 + j * 0.05, { seg: 8 });
      k.box(red ? 'paintRed' : 'paintGreen', 0.26, 0.01, 0.17, 0, 0.2, -0.13, 0, 0.004, 1.0);
    } else if (type === 'herb') {
      hex = 0x7dff8a; k.cyl('leather', 0.12, 0.09, 0.15, 0, 0.075, 0, { seg: 18 }); k.tor('leather', 0.12, 0.016, 0, 0.15, 0, Math.PI / 2); k.cyl('dirt', 0.11, 0.11, 0.01, 0, 0.145, 0);
      for (let i = 0; i < 13; i++) { const a = i * 2.4, r = 0.07 + (i % 4) * 0.03, y = 0.22 + (i % 5) * 0.05; k.rod('leaf', [0, 0.14, 0], [Math.cos(a) * r, y, Math.sin(a) * r], 0.006, 0.004, 5); k.at(Math.cos(a) * r, y, Math.sin(a) * r, -a, () => { const g = new THREE.SphereGeometry(0.07, 8, 5); g.scale(1.1, 0.12, 0.55); g.computeVertexNormals(); k.put('leaf', g, 0.05, 0.02, 0, 0, 0, 0.35); }); }
    } else if (type === 'spray') {
      hex = 0xb8ffe0; k.cyl('plasticWhite', 0.07, 0.07, 0.24, 0, 0.12, 0, { seg: 20 }); k.cyl('paintGreen', 0.071, 0.071, 0.08, 0, 0.13, 0, { seg: 20, open: true }); k.cyl('steel', 0.05, 0.07, 0.03, 0, 0.255, 0, { seg: 20 }); k.cyl('paintRed', 0.025, 0.025, 0.05, 0, 0.29, 0, { seg: 12 });
    } else if (type === 'shotgun') {
      hex = 0xffc27a; Weapons.shotgun(k); 
    } else if (type === 'rocket_launcher') {
      hex = 0xffa030; Weapons.rocket(k);
    } else if (type === 'fuse') {
      hex = 0x60c8ff; k.cyl('glass', 0.06, 0.06, 0.2, 0, 0.14, 0, { seg: 16 }); k.cyl('glowCyan', 0.012, 0.012, 0.2, 0, 0.14, 0); k.cyl('brass', 0.068, 0.068, 0.06, 0, 0.04, 0); k.cyl('brass', 0.068, 0.068, 0.06, 0, 0.25, 0);
    } else if (type === 'clinic_key' || type === 'core_key') {
      hex = type === 'core_key' ? 0xff7a90 : 0x80d8ff; k.box(type === 'core_key' ? 'paintRed' : 'paintBlue', 0.24, 0.01, 0.15, 0, 0.1, 0, 0, 0.003, 0.9); k.box('plasticWhite', 0.2, 0.011, 0.04, 0, 0.115, 0.016, 0, 0.002, 0.9); k.box('brass', 0.04, 0.012, 0.035, -0.07, 0.075, -0.02, 0, 0.002, 0.9);
    } else if (type.endsWith('_key')) {
      hex = 0xffd060; k.tor('brass', 0.045, 0.012, 0, 0.2, 0); k.cyl('brass', 0.011, 0.011, 0.17, 0, 0.075, 0, { seg: 10 }); k.box('brass', 0.045, 0.02, 0.01, 0.025, 0.02, 0, 0, 0.002); k.box('brass', 0.035, 0.02, 0.01, 0.02, 0.055, 0, 0, 0.002); k.box('paintRed', 0.06, 0.09, 0.008, 0.02, 0.29, 0.01, 0, 0.002);
    } else if (type === 'file') {
      hex = 0xffffff; k.box('paper', 0.24, 0.012, 0.32, 0, 0.012, 0, 0, 0.002); k.box('leather', 0.26, 0.008, 0.34, 0, 0.004, 0, 0, 0.002); k.box('paper', 0.22, 0.004, 0.3, 0.02, 0.021, 0.01, 0.12, 0);
    } else if (type === 'dna') {
      hex = 0xc080ff; k.cyl('glass', 0.035, 0.035, 0.16, 0, 0.1, 0); k.cyl('glowViolet', 0.026, 0.026, 0.1, 0, 0.08, 0); k.cyl('blackMetal', 0.038, 0.038, 0.03, 0, 0.185, 0);
    } else k.box('steel', 0.18, 0.18, 0.18, 0, 0.09, 0);
    return { mesh: k.flush(), hex };
  }

  spawnItem(type, pos, name, customId = null) {
    const id = customId || `${this.currentRoom}_item_${this.roomItemIndex++}_${type}`;
    if (this.collectedItems.has(id) || this.items.some(i => i.id === id)) return null;
    const { mesh, hex } = this.itemMesh(type), group = new THREE.Group();
    const y = pos.y <= 0.45 ? 0.02 : pos.y - 0.06; // 床置きは床に、机上は天板に接地させる
    if (type === 'shotgun' || type === 'rocket_launcher') { mesh.rotation.set(0, Math.PI / 2 - 0.15, 0); mesh.position.y = type === 'shotgun' ? 0.05 : 0.12; } else mesh.rotation.y = (pos.x * 7 + pos.z * 3) % 6;
    mesh.traverse(o => { if (o.isMesh) o.castShadow = false; });
    group.add(mesh);
    const g = this.glow(hex, type === 'rocket_launcher' ? 1.9 : 0.8); g.position.y = 0.14; group.add(g);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.09, 0.9, 10, 1, true), new THREE.MeshBasicMaterial({ map: Mats.decal('cone'), color: Mats.C(hex), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.rotation.x = Math.PI; beam.position.y = 0.5; group.add(beam);
    group.position.set(pos.x, y, pos.z); this.roomGroup.add(group);
    const item = { id, type, name, pos: pos.clone(), group, glow: g, beam, collected: false, hex };
    this.items.push(item);
    return item;
  }

  // 敵が落としたアイテム（部屋を出ても残る）
  dropItem(type, x, z, name) {
    const id = `drop_${this.currentRoom}_${type}_${Math.random().toString(36).slice(2, 8)}`;
    (this.drops[this.currentRoom] = this.drops[this.currentRoom] || []).push({ type, x, y: 0.3, z, name, id });
    return this.spawnItem(type, V3(x, 0.3, z), name, id);
  }

  spawnDoor(d) {
    d.doorId = `${this.currentRoom}_door_${d.targetRoom}`;
    if (this.unlockedDoors.has(d.doorId)) d.locked = false;
    const xDir = d.size.x < d.size.z, w = xDir ? d.size.z : d.size.x, h = d.size.y, k = new Kit();
    const inward = xDir ? (d.position.x > 0 ? -Math.PI / 2 : Math.PI / 2) : (d.position.z > 0 ? Math.PI : 0);
    const st = d.style || 'wood';
    if (st !== 'none') {
      const fr = st === 'plank' ? 'darkWood' : 'paintDark';
      k.box(fr, 0.14, h + 0.12, 0.3, -w / 2 - 0.05, 0, 0); k.box(fr, 0.14, h + 0.12, 0.3, w / 2 + 0.05, 0, 0); k.box(fr, w + 0.24, 0.14, 0.3, 0, h / 2 + 0.05, 0);
      if (st === 'wood') {
        const n = w > 1.7 ? 2 : 1, pw = w / n;
        for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * pw; k.box('counterWood', pw - 0.03, h - 0.04, 0.08, x, 0, 0, 0, 0.008); k.box('darkWood', pw * 0.66, h * 0.32, 0.02, x, -h * 0.24, 0.045); k.box('paintDark', pw * 0.5, h * 0.26, 0.03, x, h * 0.2, 0.04); k.plane('glass', pw * 0.44, h * 0.23, x, h * 0.2, 0.06); k.plane('voidBlack', pw * 0.44, h * 0.23, x, h * 0.2, 0.057); const hx = x + (n === 2 ? (i ? -1 : 1) : 1) * pw * 0.4; k.box('steel', 0.05, 0.2, 0.02, hx, -0.1, 0.05); k.cyl('steel', 0.014, 0.014, 0.12, hx - 0.04, -0.06, 0.09, { rz: Math.PI / 2, seg: 8 }); }
        k.box('steel', w * 0.9, 0.18, 0.012, 0, -h / 2 + 0.14, 0.05, 0, 0);
      } else if (st === 'plank') {
        for (let i = 0; i < 6; i++) k.box('wood', w / 6 - 0.012, h - 0.04, 0.06, -w / 2 + (i + 0.5) * w / 6, 0, 0); k.box('darkWood', w * 0.94, 0.14, 0.04, 0, h * 0.3, 0.05); k.box('darkWood', w * 0.94, 0.14, 0.04, 0, -h * 0.3, 0.05); k.box('darkWood', w * 1.1, 0.13, 0.035, 0, 0, 0.05, 0, -1, 0, 0.85); k.tor('blackMetal', 0.06, 0.012, w * 0.36, -0.05, 0.1);
      } else if (st === 'shutter') {
        for (let y = -h / 2 + 0.09; y < h / 2; y += 0.18) k.box('metal', w - 0.04, 0.165, 0.07, 0, y, 0, 0, 0.03); k.box('paintYellow', w - 0.04, 0.1, 0.09, 0, -h / 2 + 0.07, 0); k.box('steel', 0.3, 0.04, 0.06, 0, -h * 0.28, 0.07);
      } else {
        const v = st === 'vault'; for (const s of [-1, 1]) { k.box(v ? 'darkPanel' : 'panel', w / 2 - 0.02, h - 0.04, v ? 0.2 : 0.1, s * w / 4, 0, 0, 0, 0.02); k.box('paintYellow', 0.12, h - 0.1, v ? 0.21 : 0.11, s * 0.1, 0, 0, 0, 0.01); for (let j = -1; j <= 1; j++) k.box('paintDark', w / 2 - 0.4, h * 0.2, 0.03, s * (w / 4 + 0.06), j * h * 0.29, v ? 0.11 : 0.06, 0, 0.01); }
        if (v) { k.cyl('steel', 0.42, 0.42, 0.1, 0, 0, 0.13, { rx: Math.PI / 2, seg: 24 }); k.tor('paintRed', 0.34, 0.04, 0, 0, 0.22); for (let i = 0; i < 3; i++) k.box('paintRed', 0.68, 0.05, 0.05, 0, 0, 0.22, 0, 0.01, 0, i * 1.047); }
      }
    }
    const g = k.flush(); g.position.copy(d.position); g.rotation.y = inward; this.roomGroup.add(g); d.group = g;
    if (st !== 'none') {
      const mat = new THREE.MeshBasicMaterial(); const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.06), mat); lamp.position.set(0, h / 2 + 0.2, 0.14); g.add(lamp);
      const halo = this.glow(0xffffff, 1.1); halo.position.set(0, h / 2 + 0.2, 0.2); g.add(halo); d.lampMat = mat; d.halo = halo; this.setLamp(d);
      const t = xDir ? 0.3 : 0.3; this.colliders.push(new THREE.Box3(V3(d.position.x - (xDir ? t / 2 : w / 2), 0, d.position.z - (xDir ? w / 2 : t / 2)), V3(d.position.x + (xDir ? t / 2 : w / 2), h, d.position.z + (xDir ? w / 2 : t / 2))));
    }
    this.doors.push(d);
    return d;
  }

  setLamp(d) {
    if (!d.lampMat) return;
    const c = Mats.C(d.locked ? 0xff2a20 : 0x30ff80);
    d.lampMat.color.copy(c).multiplyScalar(2.8); d.halo.material.color.copy(c);
  }

  unlockDoor(d) { d.locked = false; this.unlockedDoors.add(d.doorId); this.setLamp(d); }

  update(dt, camera) {
    this.time += dt;
    const t = this.time;
    for (const i of this.items) if (!i.collected) {
      const p = 0.5 + 0.5 * Math.sin(t * 2.6 + i.pos.x);
      i.glow.material.opacity = 0.28 + p * 0.3; i.beam.material.opacity = 0.18 + p * 0.2;
    }
    for (const g of this.gimmicks) if (!g.activated && g.beacon) { g.beacon.rotation.y += dt * 3; g.beacon.scale.setScalar(1 + Math.sin(t * 7) * 0.14); }
    this.animated = this.animated.filter(a => { a.t += dt; return a.f(a, dt); });
    for (const f of this.fires) if (Math.random() < f.rate * dt * 40 && (!camera || camera.position.distanceTo(f.p) < 30)) { this.fx.fire(f.p, 1, f.s); if (Math.random() < 0.06) this.fx.smoke(f.p.clone().setY(f.p.y + 0.8), 1, f.s * 1.6, 0.06, 1.3); if (Math.random() < 0.05) this.fx.emit('spark', f.p, V3(Math.random() - 0.5, 1.6 + Math.random(), Math.random() - 0.5), { life: 1.2, s0: 0.025, s1: 0.01, c: [5, 2, 0.5], grav: -0.6 }); }
  }
}

// 武器モデル（床のアイテムと手持ちで共用。前方=+Z、原点=グリップ付近）
const Weapons = {
  pistol(k) {
    k.box('gunmetal', 0.03, 0.034, 0.2, 0, 0.045, 0.045, 0, 0.006); k.box('steel', 0.022, 0.012, 0.11, 0, 0.066, 0.075, 0, 0.004); k.box('gunmetal', 0.027, 0.026, 0.17, 0, 0.018, 0.045, 0, 0.005);
    k.cyl('steel', 0.0075, 0.0075, 0.05, 0, 0.048, 0.155, { rx: Math.PI / 2, seg: 12 }); k.box('gunGrip', 0.032, 0.105, 0.048, 0, -0.035, -0.028, 0, 0.009, 0.24); k.tor('gunmetal', 0.019, 0.004, 0, 0.0, 0.022, 0, Math.PI / 2); k.box('gunmetal', 0.006, 0.02, 0.006, 0, 0.0, 0.018);
    for (let i = 0; i < 5; i++) k.box('blackMetal', 0.032, 0.026, 0.003, 0, 0.048, -0.045 + i * 0.008, 0, 0); k.box('blackMetal', 0.004, 0.009, 0.006, 0, 0.069, 0.135, 0, 0); k.box('blackMetal', 0.018, 0.009, 0.008, 0, 0.069, -0.045, 0, 0); k.box('blackMetal', 0.02, 0.018, 0.05, 0, -0.002, 0.09, 0, 0.004);
  },
  shotgun(k) {
    k.box('gunmetal', 0.036, 0.062, 0.2, 0, 0.03, 0.04, 0, 0.008); k.cyl('gunmetal', 0.0125, 0.0135, 0.52, 0, 0.05, 0.4, { rx: Math.PI / 2, seg: 14 }); k.cyl('gunmetal', 0.0115, 0.0115, 0.44, 0, 0.02, 0.35, { rx: Math.PI / 2, seg: 14 }); k.tor('gunmetal', 0.016, 0.005, 0, 0.05, 0.55);
    k.box('counterWood', 0.032, 0.058, 0.12, 0, 0.005, -0.1, 0, 0.012, -0.32); k.box('counterWood', 0.034, 0.088, 0.12, 0, -0.024, -0.19, 0, 0.014, -0.14); k.box('rubber', 0.035, 0.092, 0.018, 0, -0.032, -0.255, 0, 0.006, -0.14); k.tor('gunmetal', 0.024, 0.004, 0, -0.008, 0.0, 0, Math.PI / 2); k.sph('brass', 0.004, 0, 0.066, 0.65); k.box('steel', 0.004, 0.024, 0.07, 0.019, 0.036, 0.06, 0, 0);
  },
  pump(k) { k.cyl('counterWood', 0.024, 0.024, 0.16, 0, 0.018, 0.24, { rx: Math.PI / 2, seg: 14 }); for (let i = 0; i < 6; i++) k.tor('darkWood', 0.0235, 0.003, 0, 0.018, 0.18 + i * 0.024); },
  rocket(k) {
    k.cyl('paintGreen', 0.062, 0.062, 0.95, 0, 0.09, 0.1, { rx: Math.PI / 2, seg: 22 }); k.cyl('blackMetal', 0.072, 0.072, 0.07, 0, 0.09, 0.56, { rx: Math.PI / 2, seg: 22 }); k.cyl('blackMetal', 0.066, 0.09, 0.16, 0, 0.09, -0.44, { rx: Math.PI / 2, seg: 22 }); k.box('blackMetal', 0.03, 0.11, 0.045, 0, -0.02, 0.0, 0, 0.008, 0.2); k.box('blackMetal', 0.03, 0.1, 0.04, 0, -0.02, 0.24, 0, 0.008); k.box('blackMetal', 0.05, 0.08, 0.13, -0.075, 0.14, 0.12, 0, 0.012); k.cyl('glass', 0.025, 0.025, 0.02, -0.075, 0.14, 0.19, { rx: Math.PI / 2 }); k.box('paintYellow', 0.126, 0.02, 0.1, 0, 0.09, 0.4, 0, 0.004);
  },
  warhead(k) { k.cyl('paintRed', 0.0, 0.05, 0.18, 0, 0.09, 0.68, { rx: Math.PI / 2, seg: 18 }); k.cyl('steel', 0.05, 0.05, 0.05, 0, 0.09, 0.57, { rx: Math.PI / 2, seg: 18 }); },
  // 握りこぶし。手首が原点、握る棒はローカルY軸方向で GRIP の位置
  fist(k, s) {
    const m = 'skin';
    k.cyl(m, 0.026, 0.029, 0.06, 0, -0.004, -0.006, { rx: Math.PI / 2 - 0.12, seg: 14 });
    k.box(m, 0.034, 0.082, 0.062, s * 0.012, 0.008, 0.048, 0, 0.013);
    for (let i = 0; i < 4; i++) { const y = 0.041 - i * 0.021, r = i === 3 ? 0.0092 : 0.0106; k.tube(m, [[s * 0.024, y, 0.055], [s * 0.031, y, 0.082], [s * 0.012, y - 0.001, 0.106], [-s * 0.014, y - 0.002, 0.1], [-s * 0.022, y - 0.003, 0.08]], r, 12); k.sph(m, r, -s * 0.022, y - 0.003, 0.08); }
    k.tube(m, [[s * 0.004, 0.034, 0.03], [-s * 0.018, 0.05, 0.05], [-s * 0.021, 0.055, 0.082]], 0.0115, 10); k.sph(m, 0.0115, -s * 0.021, 0.055, 0.082);
  },
  knife(k) { k.box('steel', 0.004, 0.032, 0.17, 0, 0, 0.13, 0, 0.001); k.box('blackMetal', 0.02, 0.028, 0.11, 0, 0, 0, 0, 0.006); k.box('steel', 0.02, 0.05, 0.012, 0, 0, 0.055, 0, 0.003); }
};

Weapons.GRIP = [0, 0.008, 0.083];

window.Weapons = Weapons;
window.ROOM_NAMES = ROOM_NAMES;
window.StageManager = StageManager;
