// K-CITY INCIDENT REMAKE - プレイヤー（めっし）
// 肩越し操作（カメラ基準の移動・照準点へ射撃）と、旧作のラジコン操作の両方に対応

const WEAPONS = {
  gun: { name: 'ベレッタ M92F', short: 'M92F', cool: 0.17, reload: 1.35, spread: 0.010, kick: 0.018, rg: [0, -0.04, -0.03], rr: [0.18, 0, 0], lg: [0.012, -0.052, -0.012], lr: [0.12, -0.6, 0], muzzle: [0, 0.048, 0.2], aim: [-0.10, 0.03, 0.50], low: [-0.10, -0.25, 0.30] },
  shotgun: { name: 'ショットガン M870', short: 'M870', cool: 0.72, reload: 2.1, spread: 0.020, kick: 0.055, rg: [0, 0.0, -0.08], rr: [0.35, 0, 0], lg: [0, 0.018, 0.23], lr: [-1.15, -0.3, 0], muzzle: [0, 0.05, 0.68], aim: [-0.14, -0.02, 0.3], low: [-0.13, -0.22, 0.24] },
  rocket: { name: 'ロケットランチャー', short: 'ROCKET', cool: 3.8, reload: 0, spread: 0, kick: 0.08, rg: [0, -0.03, 0.0], rr: [0.15, 0, 0], lg: [0, -0.03, 0.24], lr: [0.05, -0.35, 0], muzzle: [0, 0.09, 0.62], aim: [-0.17, -0.05, 0.2], low: [-0.16, -0.2, 0.14] }
};
window.WEAPONS = WEAPONS;

const UPGRADES = {
  power: { name: '威力', desc: '全武器のダメージ +12%', max: 5, cost: [2, 3, 4, 5, 6] },
  mag: { name: '装弾数', desc: 'M92F +4発 / M870 +1発', max: 4, cost: [2, 2, 3, 4] },
  reload: { name: 'リロード速度', desc: 'リロード時間 -14%', max: 3, cost: [2, 3, 4] },
  stable: { name: '安定性', desc: '反動と過熱を軽減', max: 3, cost: [2, 3, 4] },
  body: { name: '最大体力', desc: '最大体力 +20', max: 4, cost: [2, 3, 4, 5] }
};
window.UPGRADES = UPGRADES;

class Player {
  constructor(scene, soundManager) {
    this.scene = scene;
    this.sound = soundManager;
    this.model = null;
    this.mixer = null;
    this.actions = {};
    this.currentAction = null;
    this.tps = true;          // GameApp が設定から切り替える
    this.camera = null;       // CameraDirector
    this.fx = null;

    this.position = new THREE.Vector3(0, 0, 3);
    this.rotationY = 0;       // 上半身（照準）の向き
    this.legYaw = 0;          // 下半身の向き
    this.aimPitch = 0;
    this.velocity = new THREE.Vector3();

    this.walkSpeed = 2.3; this.runSpeed = 4.5; this.aimSpeed = 1.55; this.backSpeed = 1.3; this.turnSpeed = 2.6;
    this.radius = 0.36;

    this.maxHp = 100; this.hp = 100;
    this.isDead = false; this.isDamaged = false; this.damageTimer = 0; this.debugMode = false; this.damageScale = 1;
    this.stamina = 100; this.staminaWait = 0; this.exhausted = false;
    this.dodgeT = 0; this.dodgeDir = new THREE.Vector3(); this.dodgePerfect = false; this.dodgeCool = 0;
    this.meleeT = 0; this.meleeKind = null; this.meleeHit = false;
    this.focus = 0;           // 0..100 集中ゲージ
    this.focusT = 0;
    this.flinch = 0; this.deathT = 0;

    this.currentWeapon = 'gun';
    this.hasGun = true; this.hasShotgun = false; this.hasRocketLauncher = false;
    this.ammo = 15; this.reserveAmmo = 30; this.shotgunAmmo = 7; this.reserveShells = 0;
    this.upgrades = { power: 0, mag: 0, reload: 0, stable: 0, body: 0 };
    this.fireCooldown = 0; this.pumpTimer = 0;
    this.reloadT = 0; this.reloadDur = 0; this.reloadTried = false; this.boost = 0;
    this.ROCKET_COOLDOWN = 3.8;
    this.rockets = [];

    // 過熱・ジャム：高速連射し続けるとジャムる
    this.gunHeat = 0; this.isJammed = false; this.JAM_HEAT_MAX = 11; this.JAM_HEAT_SAFE = 6; this.JAM_HEAT_DECAY = 2.6;
    // ショットガンは近いほど強い
    this.SG_NEAR_DIST = 3.0; this.SG_FAR_DIST = 9.0;

    this.isAiming = false; this.isRunning = false; this.isMoving = false;
    this.aimBlend = 0; this.recoil = 0; this.spread = 0.01;
    this.aimHit = null; this.aimPoint = new THREE.Vector3();
    this.autoAimTarget = null; this.manualPitchTimer = 0;
    this.assist = 0.35;       // 0=なし 1=強（タッチ操作）

    this.bones = {};
    this.bindPose = new Map();
    this.footstepTimer = 0; this.breath = 0;
    this.stats = { shots: 0, hits: 0, heads: 0, kills: 0, damage: 0, deaths: 0, perfect: 0, finish: 0 };
    this._ray = new THREE.Raycaster();
  }

  get maxMag() { return 15 + this.upgrades.mag * 4; }
  get maxShotgunMag() { return 7 + this.upgrades.mag; }
  get power() { return (1 + this.upgrades.power * 0.12) * (this.boost > 0 ? 1.25 : 1); }

  load(onLoaded) {
    new THREE.GLTFLoader().load('assets/models/messi_v2.glb', (gltf) => {
      this.model = gltf.scene;
      this.model.rotation.order = 'YXZ';
      this.model.traverse((c) => {
        c.frustumCulled = false;
        if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; c.material.envMapIntensity = 0.5; c.material.color.multiplyScalar(0.8); }
        if (c.isBone) { this.bindPose.set(c, { quat: c.quaternion.clone(), pos: c.position.clone() }); this.bones[c.name] = c; }
      });
      this.mixer = new THREE.AnimationMixer(this.model);
      gltf.animations.forEach((clip) => { this.actions[clip.name] = this.mixer.clipAction(clip); });
      this.playAction('Armature|clip0|baselayer', 0);
      this.setupGuns();
      this.setupLaser();
      this.scene.add(this.model);
      if (onLoaded) onLoaded(this);
    }, undefined, (err) => console.error('Failed to load messi_v2.glb', err));
  }

  setupGuns() {
    this.gun = new THREE.Group();
    this.scene.add(this.gun);
    this.guns = {};
    const mk = (name, fn) => { const k = new Kit(); fn(k); const g = k.flush(); g.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); this.guns[name] = g; this.gun.add(g); g.visible = false; return g; };
    mk('gun', k => Weapons.pistol(k));
    const sg = mk('shotgun', k => Weapons.shotgun(k));
    const kp = new Kit(); Weapons.pump(kp); this.pump = kp.flush(); sg.add(this.pump);
    const rk = mk('rocket', k => Weapons.rocket(k));
    const kw = new Kit(); Weapons.warhead(kw); this.warhead = kw.flush(); rk.add(this.warhead);
    const fist = sd => { const k = new Kit(); Weapons.fist(k, sd); const g = k.flush(); g.traverse(o => { o.frustumCulled = false; }); this.scene.add(g); return g; };
    this.fistR = fist(-1); this.fistL = fist(1);
    const kn = new Kit(); Weapons.knife(kn); this.knife = kn.flush(); this.knife.visible = false; this.scene.add(this.knife);
    this.equipWeapon('gun');
  }

  setupLaser() {
    this.laserPointer = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.15, 0.12), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.laserPointer.frustumCulled = false; this.laserPointer.visible = false; this.scene.add(this.laserPointer);
    this.laserDot = new THREE.Sprite(new THREE.SpriteMaterial({ map: Mats.decal('soft'), color: new THREE.Color(6, 0.4, 0.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.laserDot.scale.setScalar(0.09); this.laserDot.visible = false; this.scene.add(this.laserDot);
  }

  hideRig(hidden) { // カットシーン用
    if (this.gun) this.gun.visible = this.fistR.visible = this.fistL.visible = !hidden;
    if (hidden) { this.laserPointer.visible = this.laserDot.visible = false; }
  }

  equipWeapon(id) {
    if (id === 'shotgun' && !this.hasShotgun) return false;
    if (id === 'rocket' && !this.hasRocketLauncher) return false;
    if (id !== this.currentWeapon) this.cancelReload();
    this.currentWeapon = id;
    if (this.guns) for (const k in this.guns) this.guns[k].visible = k === id;
    this.aimBlend *= 0.4;
    return true;
  }

  toggleWeapon() {
    const order = ['gun']; if (this.hasShotgun) order.push('shotgun'); if (this.hasRocketLauncher) order.push('rocket');
    if (order.length <= 1) return false;
    this.equipWeapon(order[(order.indexOf(this.currentWeapon) + 1) % order.length]);
    if (this.sound.ctx) this.sound.playClick(this.sound.ctx.currentTime, 720, 0.06, 0.35);
    return true;
  }

  getCurrentAmmo() { return this.currentWeapon === 'rocket' ? '∞' : this.currentWeapon === 'shotgun' ? this.shotgunAmmo : this.ammo; }
  getCurrentReserveAmmo() { return this.currentWeapon === 'rocket' ? '∞' : this.currentWeapon === 'shotgun' ? this.reserveShells : this.reserveAmmo; }
  getShotgunPowerRatio(d) { return 1 - Math.max(0, Math.min(1, (d - this.SG_NEAR_DIST) / (this.SG_FAR_DIST - this.SG_NEAR_DIST))); }

  playAction(name, fade = 0.2, timeScale = 1) {
    const next = this.actions[name];
    if (!next) return;
    next.timeScale = timeScale;
    if (this.currentAction !== next) {
      if (this.currentAction) this.currentAction.fadeOut(fade);
      next.reset().fadeIn(fade).play();
      this.currentAction = next;
    }
  }

  // 視点操作（マウス／スワイプ共通）
  adjustAimByMouse(mx, my) {
    if (this.isDead) return;
    if (this.tps) {
      const slow = this.isAiming ? (this.aimHit && this.aimHit.enemy ? 0.62 - this.assist * 0.15 : 0.7) : 1;
      this.camera.look(mx * slow, my * slow);
      if (Math.abs(mx) + Math.abs(my) > 0.004) this.manualPitchTimer = 0.35;
    } else if (this.isAiming) {
      this.rotationY -= mx;
      this.aimPitch = Math.max(-0.8, Math.min(0.65, this.aimPitch - my));
      if (Math.abs(my) > 0.005) this.manualPitchTimer = 0.85;
    }
  }

  // ============================================================
  // 毎フレーム：移動
  // ============================================================
  update(dt, input, colliders, enemies) {
    if (!this.model) return;
    this.currentColliders = colliders;
    if (this.isDead) { this.deathT += dt; this.animate(0); return; }
    this.unstick(colliders);

    if (this.isDamaged && (this.damageTimer -= dt) <= 0) this.isDamaged = false;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.pumpTimer = Math.max(0, this.pumpTimer - dt);
    this.dodgeCool = Math.max(0, this.dodgeCool - dt);
    this.gunHeat = Math.max(0, this.gunHeat - this.JAM_HEAT_DECAY * (1 + this.upgrades.stable * 0.25) * dt);
    this.recoil = Math.max(0, this.recoil - dt * 5.5);
    this.flinch = Math.max(0, this.flinch - dt * 3);
    this.updateRockets(dt, enemies, colliders);
    this.updateReload(dt);
    this.staminaWait = Math.max(0, this.staminaWait - dt);
    if (this.staminaWait <= 0) this.stamina = Math.min(100, this.stamina + dt * 34);
    if (this.exhausted && this.stamina > 30) this.exhausted = false;

    if (input.dodge) { input.dodge = false; this.tryDodge(input); }
    if (input.quickTurn) { input.quickTurn = false; if (this.tps) this.camera.yaw += Math.PI; else this.rotationY += Math.PI; }
    if (this.meleeT > 0) this.updateMelee(dt, enemies);

    const aimWas = this.isAiming;
    this.isAiming = !!input.aim && this.dodgeT <= 0 && this.meleeT <= 0;
    this.justStartedAiming = this.isAiming && !aimWas;

    let mx = input.moveX || 0, my = input.moveY || 0;
    if (input.left) mx -= 1; if (input.right) mx += 1; if (input.forward) my += 1; if (input.backward) my -= 1;
    const mag = Math.min(1, Math.hypot(mx, my));

    if (this.dodgeT > 0) {
      this.dodgeT -= dt;
      const k = Math.max(0, this.dodgeT / 0.42);
      this.move(this.dodgeDir, (2.2 + 7.2 * k) * dt, colliders);
      this.isRunning = false; this.isMoving = true;
      this.playAction('Running', 0.08, 1.7);
    } else if (this.tps) this.moveTPS(dt, mx, my, mag, input, colliders);
    else this.moveTank(dt, mx, my, input, colliders, enemies);

    if (this.tps && this.isAiming && this.assist > 0.05) this.assistAim(dt, enemies, colliders);
    this.animate(dt);
  }

  // 手付けの回転を毎フレーム元に戻してからアニメーションを進める（静止クリップは書き戻されないため）
  animate(dt) {
    if (this.animPose) this.animPose.forEach((q, b) => b.quaternion.copy(q));
    this.mixer.update(dt);
    if (!this.animPose) this.animPose = new Map();
    this.bindPose.forEach((_, b) => { const q = this.animPose.get(b); if (q) q.copy(b.quaternion); else this.animPose.set(b, b.quaternion.clone()); });
  }

  slowFactor() { return (this.hp <= this.maxHp * 0.3 ? 0.82 : 1) * (this.meleeT > 0 ? 0.25 : 1) * (this.reloadT > 0 ? 0.85 : 1); }

  moveTPS(dt, mx, my, mag, input, colliders) {
    const yaw = this.camera.yaw;
    this.isMoving = mag > 0.12;
    const wantRun = input.run && this.isMoving && !this.isAiming && !this.exhausted && this.reloadT <= 0;
    this.isRunning = wantRun;
    if (wantRun) this.spend(dt * 15, 0.5);
    let dirYaw = yaw;
    if (this.isMoving) {
      const l = Math.hypot(mx, my), nx = mx / l, ny = my / l;
      const v = new THREE.Vector3(Math.sin(yaw) * ny - Math.cos(yaw) * nx, 0, Math.cos(yaw) * ny + Math.sin(yaw) * nx);
      dirYaw = Math.atan2(v.x, v.z);
      const speed = (this.isAiming ? this.aimSpeed : wantRun ? this.runSpeed : this.walkSpeed * Math.max(0.55, mag)) * this.slowFactor();
      this.move(v, speed * dt, colliders);
      this.step(dt * speed);
    }
    if (this.isAiming || this.meleeT > 0 || this.fireCooldown > 0.05) {
      this.rotationY = this.turn(this.rotationY, yaw, dt * 16);
      let off = this.wrap(dirYaw - yaw), back = false;
      if (this.isMoving && Math.abs(off) > 1.75) { off = this.wrap(off + Math.PI); back = true; }
      const leg = this.isMoving ? yaw + Math.max(-1.1, Math.min(1.1, off)) : yaw - 0.32;
      this.legYaw = this.turn(this.legYaw, leg, dt * 9);
      if (this.isMoving) this.playAction('Walking', 0.18, back ? -1.05 : 1.05); else this.idle();
    } else {
      if (this.isMoving) this.legYaw = this.turn(this.legYaw, dirYaw, dt * (wantRun ? 9 : 11));
      this.rotationY = this.legYaw;
      if (!this.isMoving) this.idle(); else this.playAction(wantRun ? 'Running' : 'Walking', 0.2, wantRun ? 1.15 : 1.25);
    }
    this.aimPitch = this.camera.pitch;
  }

  moveTank(dt, mx, my, input, colliders, enemies) {
    const turn = Math.abs(mx) > 0.3 ? -Math.sign(mx) : 0, go = Math.abs(my) > 0.3 ? Math.sign(my) : 0;
    if (this.isAiming) this.updateAutoAim(dt, turn, input, enemies, colliders); else this.aimPitch *= Math.pow(0.15, dt);
    this.rotationY += turn * this.turnSpeed * (this.isAiming ? 0.9 : 1) * dt;
    if (this.isAiming) {
      if (input.pitchUp) this.aimPitch = Math.min(0.65, this.aimPitch + 1.6 * dt);
      if (input.pitchDown) this.aimPitch = Math.max(-0.8, this.aimPitch - 1.6 * dt);
    }
    this.isMoving = go !== 0 && !(this.isAiming && (input.pitchUp || input.pitchDown));
    this.isRunning = this.isMoving && go > 0 && input.run && !this.isAiming && !this.exhausted;
    if (this.isRunning) this.spend(dt * 12, 0.5);
    if (this.isMoving) {
      const speed = (go > 0 ? (this.isRunning ? this.runSpeed : this.walkSpeed) : this.backSpeed) * (this.isAiming ? 0.65 : 1) * this.slowFactor();
      this.move(new THREE.Vector3(Math.sin(this.rotationY) * go, 0, Math.cos(this.rotationY) * go), speed * dt, colliders);
      this.step(dt * speed);
      this.playAction(this.isRunning ? 'Running' : 'Walking', 0.18, go < 0 ? -1 : 1);
    } else this.idle();
    this.legYaw = this.rotationY;
  }

  idle() { this.playAction('Armature|clip0|baselayer', 0.25); this.footstepTimer = 0.5; }
  step(d) { this.footstepTimer += d; if (this.footstepTimer > (this.isRunning ? 1.5 : 1.05)) { this.footstepTimer = 0; this.sound.playFootstep(); } }
  wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  turn(a, b, k) { return a + this.wrap(b - a) * (1 - Math.exp(-k)); }
  spend(n, wait) { this.stamina = Math.max(0, this.stamina - n); this.staminaWait = Math.max(this.staminaWait, wait); if (this.stamina <= 0) this.exhausted = true; }

  move(dir, dist, colliders) {
    const n = Math.max(1, Math.ceil(dist / 0.12)), sx = dir.x * dist / n, sz = dir.z * dist / n, t = this.position.clone();
    for (let i = 0; i < n; i++) {
      t.set(this.position.x + sx, 0, this.position.z); if (!this.checkCollision(t, colliders)) this.position.x = t.x;
      t.set(this.position.x, 0, this.position.z + sz); if (!this.checkCollision(t, colliders)) this.position.z = t.z;
    }
  }

  unstick(colliders) {
    if (!this.checkCollision(this.position, colliders)) return;
    for (const d of [0.08, 0.18, 0.32, 0.55, 0.9, 1.4]) for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, p = new THREE.Vector3(this.position.x + Math.sin(a) * d, 0, this.position.z + Math.cos(a) * d);
      if (!this.checkCollision(p, colliders)) { this.position.copy(p); return; }
    }
  }

  checkCollision(p, colliders) {
    if (!colliders) return false;
    const r = this.radius;
    for (const b of colliders) if (b.min.y < 1.7 && p.x + r > b.min.x && p.x - r < b.max.x && p.z + r > b.min.z && p.z - r < b.max.z) return true;
    return false;
  }

  // ============================================================
  // 回避・近接・集中
  // ============================================================
  tryDodge(input) {
    if (this.dodgeT > 0 || this.dodgeCool > 0 || this.stamina < 14 || this.exhausted) return false;
    this.spend(26, 0.7);
    this.cancelReload(); this.meleeT = 0;
    let mx = input.moveX || 0, my = input.moveY || 0;
    if (input.left) mx -= 1; if (input.right) mx += 1; if (input.forward) my += 1; if (input.backward) my -= 1;
    const yaw = this.tps ? this.camera.yaw : this.rotationY;
    if (Math.hypot(mx, my) < 0.2) my = -1; // 入力なしはバックステップ
    const l = Math.hypot(mx, my); mx /= l; my /= l;
    this.dodgeDir.set(Math.sin(yaw) * my - Math.cos(yaw) * mx, 0, Math.cos(yaw) * my + Math.sin(yaw) * mx);
    this.dodgeSide = mx; this.dodgeFwd = my;
    this.dodgeT = 0.42; this.dodgeCool = 0.62; this.dodgePerfect = false;
    this.rotationY = yaw;
    this.legYaw = my < -0.5 ? yaw : Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    this.sound.playDodge();
    return true;
  }

  activateFocus() {
    if (this.focus < 100 || this.focusT > 0) return false;
    this.focus = 0; this.focusT = 4;
    this.sound.playFocus();
    return true;
  }

  gainFocus(n) { if (this.focusT <= 0) this.focus = Math.min(100, this.focus + n); }

  // ひるんだ敵が目の前にいれば体術、いなければナイフ
  findFinisher(enemies) {
    const yaw = this.tps ? this.camera.yaw : this.rotationY;
    let best = null, bd = 2.3;
    for (const e of enemies) {
      if (!e || e.isDead || e.isInvulnerable || !e.isStaggered || !e.mesh) continue;
      const dx = e.position.x - this.position.x, dz = e.position.z - this.position.z, d = Math.hypot(dx, dz) - (e.radius || 0.4) + 0.4;
      if (d < bd && Math.abs(this.wrap(Math.atan2(dx, dz) - yaw)) < 1.25) { bd = d; best = e; }
    }
    return best;
  }

  melee(enemies) {
    if (this.meleeT > 0 || this.dodgeT > 0 || this.isDead || this.stamina < 8) return false;
    const fin = this.findFinisher(enemies);
    this.cancelReload();
    this.meleeKind = fin ? 'kick' : 'slash';
    this.meleeTarget = fin; this.meleeHit = false;
    this.meleeDur = this.meleeT = fin ? 0.62 : 0.46;
    this.spend(fin ? 0 : 13, 0.5);
    if (fin) { this.rotationY = this.legYaw = Math.atan2(fin.position.x - this.position.x, fin.position.z - this.position.z); }
    this.sound.playSwing(!!fin);
    return true;
  }

  updateMelee(dt, enemies) {
    this.meleeT = Math.max(0, this.meleeT - dt);
    const t = 1 - this.meleeT / this.meleeDur;
    const fwd = new THREE.Vector3(Math.sin(this.rotationY), 0, Math.cos(this.rotationY));
    if (t < 0.45) this.move(fwd, dt * (this.meleeKind === 'kick' ? 2.4 : 1.2), this.currentColliders);
    if (this.meleeHit || t < 0.36) return;
    this.meleeHit = true;
    const kick = this.meleeKind === 'kick';
    let any = false;
    for (const e of enemies) {
      if (!e || e.isDead || !e.mesh || e.isInvulnerable) continue;
      const to = new THREE.Vector3(e.position.x - this.position.x, 0, e.position.z - this.position.z), d = to.length() - (e.radius || 0.4);
      if (d > (kick ? 2.0 : 1.45) || !this.checkLineOfSight(this.chest(), this.getEnemyTorsoPos(e), this.currentColliders)) continue;
      to.normalize();
      if (to.dot(fwd) < (kick ? 0.1 : 0.35)) continue;
      any = true;
      const p = this.getEnemyTorsoPos(e).addScaledVector(to, -0.25);
      e.takeDamage(Math.round((kick ? 48 : 13) * (1 + this.upgrades.power * 0.08)), to, kick ? 'kick' : 'melee', p);
      if (window.gameApp) window.gameApp.onZombieHit(e, kick ? 'kick' : 'melee');
      if (kick) this.stats.finish++;
    }
    if (any) {
      this.sound.playMeleeHit(kick);
      if (this.fx) this.fx.shake = Math.max(this.fx.shake, kick ? 0.55 : 0.28);
      if (window.gameApp) window.gameApp.hitStop(kick ? 0.09 : 0.045);
      this.gainFocus(kick ? 14 : 5);
    }
  }

  // ============================================================
  // 照準
  // ============================================================
  chest() { return new THREE.Vector3(this.position.x, 1.35, this.position.z); }

  getEnemyTorsoPos(e) {
    if (e.type === 'crow') return new THREE.Vector3(e.position.x, e.mesh && e.mesh.position.y > 0.3 ? e.mesh.position.y : e.flyHeight || 1.25, e.position.z);
    if (e.type === 'slime_cluster' && e.slimeTargetOffset) {
      const c = Math.cos(e.rotationY), s = Math.sin(e.rotationY), o = e.slimeTargetOffset;
      return new THREE.Vector3(e.position.x + o.x * c + o.z * s, e.position.y + o.y, e.position.z - o.x * s + o.z * c);
    }
    const y = { cerberus: 0.58, spider_boss: 1.02, beam_walker: 0.86, mecha_boss: 1.65, snake_boss: 1.65, chimera: 1.35 }[e.type];
    return new THREE.Vector3(e.position.x, e.position.y + (e.isCrawler ? 0.5 : y || 1.05), e.position.z);
  }

  checkLineOfSight(a, b, colliders) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    if (len < 0.1) return true;
    d.divideScalar(len);
    const ray = new THREE.Ray(a, d), h = new THREE.Vector3();
    for (const box of colliders || []) if (ray.intersectBox(box, h) && a.distanceTo(h) < len - 0.25) return false;
    return true;
  }

  candidates(enemies) { return (enemies || []).filter(e => e && !e.isDead && e.mesh && (!e.isInvulnerable || e.type === 'snake_boss')); }

  // 肩越し視点の照準補助：構えた瞬間に近い敵へ寄せ、その後は弱く追従
  assistAim(dt, enemies, colliders) {
    const cam = this.camera, from = cam.camera.position, dir = cam.dir();
    let best = null, bs = this.justStartedAiming ? 0.25 + this.assist * 0.75 : 0.04 + this.assist * 0.28;
    for (const e of this.candidates(enemies)) {
      const p = this.getEnemyTorsoPos(e), to = p.clone().sub(from), d = to.length();
      if (d > 22) continue;
      const ang = dir.angleTo(to.normalize());
      if (ang < bs && this.checkLineOfSight(from, p, colliders)) { bs = ang; best = { e, to }; }
    }
    this.autoAimTarget = best && best.e;
    this.manualPitchTimer = Math.max(0, this.manualPitchTimer - dt);
    if (!best) return;
    const yaw = Math.atan2(best.to.x, best.to.z), pitch = Math.asin(best.to.y);
    const snap = this.justStartedAiming ? 0.25 + this.assist * 0.7 : (this.manualPitchTimer > 0 ? 0 : Math.min(1, dt * this.assist * 6));
    cam.yaw += this.wrap(yaw - cam.yaw) * snap;
    cam.pitch += (pitch - cam.pitch) * snap;
  }

  // 固定カメラ用：最寄りの敵の胴体へ自動照準
  updateAutoAim(dt, manual, input, enemies, colliders) {
    const from = this.chest(); let best = null, bd = 24;
    for (const e of this.candidates(enemies)) {
      const p = this.getEnemyTorsoPos(e), d = from.distanceTo(p);
      if (d < bd && (d < 4 || this.checkLineOfSight(from, p, colliders))) { bd = d; best = p; this.autoAimTarget = e; }
    }
    if (!best) { this.autoAimTarget = null; return; }
    const m = this.muzzle(), dx = best.x - m.x, dz = best.z - m.z;
    const rate = Math.min(1, dt * (this.justStartedAiming ? 36 : this.autoAimTarget.type === 'slime_cluster' ? 6.5 : 18));
    if (!manual) this.rotationY += this.wrap(Math.atan2(best.x - this.position.x, best.z - this.position.z) - this.rotationY) * rate;
    if (input.pitchUp || input.pitchDown) this.manualPitchTimer = 0.85;
    else if (this.manualPitchTimer > 0) this.manualPitchTimer -= dt;
    else this.aimPitch += (Math.atan2(best.y - m.y, Math.max(0.1, Math.hypot(dx, dz))) - this.aimPitch) * rate;
  }

  getAimDirection() {
    if (this.tps) return this.camera.dir();
    const p = this.aimPitch + this.recoil * 0.05, c = Math.cos(p);
    return new THREE.Vector3(Math.sin(this.rotationY) * c, Math.sin(p), Math.cos(this.rotationY) * c);
  }

  muzzle() {
    this.gun.updateMatrixWorld(true);
    return this.gun.localToWorld(new THREE.Vector3(...WEAPONS[this.currentWeapon].muzzle));
  }

  // 1本のレイの着弾先（敵の当たり判定・箱コライダー・床天井・ギミック）
  cast(origin, dir, start, range, enemies, colliders) {
    let dist = range, res = { enemy: null, part: null, gimmick: null, barrel: null };
    if (dir.y < -0.001) dist = Math.min(dist, Math.max(start, (0.01 - origin.y) / dir.y));
    if (dir.y > 0.001 && this.ceilingH) dist = Math.min(dist, (this.ceilingH - origin.y) / dir.y);
    const ray = new THREE.Ray(origin, dir), h = new THREE.Vector3();
    for (const b of colliders || []) {
      if (b.containsPoint(origin)) continue;
      if (ray.intersectBox(b, h)) { const d = origin.distanceTo(h); if (d > start && d < dist) dist = d; }
    }
    this._ray.set(origin, dir); this._ray.near = start; this._ray.far = dist;
    const objs = []; for (const e of this.candidates(enemies)) for (const hb of e.hitboxes) objs.push(hb);
    const hit = this._ray.intersectObjects(objs, false)[0];
    if (hit) { dist = hit.distance; res.enemy = hit.object.userData.enemy; res.part = hit.object.userData.hitPart; }
    const sm = window.gameApp && window.gameApp.stageManager;
    if (sm) {
      const s = new THREE.Sphere();
      for (const g of sm.gimmicks) { if (g.activated) continue; s.set(g.pos, g.hitR || 0.55); if (ray.intersectSphere(s, h)) { const d = origin.distanceTo(h); if (d > start && d < dist + 0.6) { dist = Math.min(dist, d); res = { enemy: null, part: null, gimmick: g, barrel: null }; } } }
      for (const b of sm.explosives) { if (b.done) continue; s.set(b.pos, 0.42); if (ray.intersectSphere(s, h)) { const d = origin.distanceTo(h); if (d > start && d < dist + 0.3) { dist = Math.min(dist, d); res = { enemy: null, part: null, gimmick: null, barrel: b }; } } }
    }
    res.dist = dist; res.point = origin.clone().addScaledVector(dir, dist);
    return res;
  }

  // 照準点を求める。肩越しはカメラ中心、固定カメラは銃口から
  resolveAim(enemies, colliders, yawOff = 0, pitchOff = 0) {
    let dir = this.getAimDirection();
    if (yawOff || pitchOff) {
      const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize().negate(), up = new THREE.Vector3().crossVectors(right, dir).normalize();
      dir = dir.addScaledVector(right, yawOff).addScaledVector(up, pitchOff).normalize();
    }
    const m = this.muzzle();
    if (!this.tps) return this.cast(m, dir, 0.05, 26, enemies, colliders);
    const o = this.camera.camera.position, start = Math.max(0.3, new THREE.Vector3().subVectors(this.position, o).setY(0).length() * 0.9);
    const a = this.cast(o, dir, start, 45, enemies, colliders);
    // 銃口と照準点の間に遮蔽物があればそちらに着弾
    const chest = this.chest(), d2 = a.point.clone().sub(chest), len = d2.length();
    if (len > 0.6) { const b = this.cast(chest, d2.divideScalar(len), 0.1, len + 0.3, enemies, colliders); if (b.dist < len - 0.35) return b; }
    return a;
  }

  // ============================================================
  // 射撃
  // ============================================================
  shoot(enemies, colliders, onHit) {
    if (!this.isAiming || this.isDead || this.fireCooldown > 0) return false;
    const w = this.currentWeapon, W = WEAPONS[w];
    if (this.reloadT > 0) { if (w === 'shotgun' && this.shotgunAmmo > 0) this.cancelReload(); else return false; }
    if (w === 'gun' && this.isJammed) { this.sound.playDryFire(); this.fireCooldown = 0.25; this.pendingMessage = 'ジャムしている！ [R / リロード] で排除しろ'; return false; }
    if (w !== 'rocket' && this.getCurrentAmmo() <= 0) {
      this.sound.playDryFire(); this.fireCooldown = 0.3;
      if (this.getCurrentReserveAmmo() > 0) this.reload(); else this.pendingMessage = '弾切れだ！ 武器を切り替えるかナイフで切り抜けろ';
      return false;
    }
    this.fireCooldown = W.cool;
    this.stats.shots++;
    const from = this.muzzle();
    const sp = this.spread;
    this.fx.muzzleFlash(from, w === 'gun' ? 1 : 1.9);
    this.recoil = Math.min(1.4, this.recoil + (w === 'gun' ? 0.55 : 1.1));
    const stab = 1 - this.upgrades.stable * 0.2;
    if (this.tps) { this.camera.kick += W.kick * stab; this.camera.look((Math.random() - 0.5) * W.kick * 0.5 * stab, -W.kick * 0.35 * stab); }
    const right = new THREE.Vector3(-Math.cos(this.rotationY), 0, Math.sin(this.rotationY));

    if (w === 'rocket') {
      const a = this.resolveAim(enemies, colliders);
      this.sound.playRocketLaunch();
      this.fx.shake = Math.max(this.fx.shake, 0.5);
      this.launchRocket(from, a.point, a.enemy, onHit);
      return true;
    }
    if (w === 'shotgun') {
      this.shotgunAmmo--; this.pumpTimer = 0.55; this.sound.playShotgun(); this.fx.shake = Math.max(this.fx.shake, 0.42);
      setTimeout(() => this.fx.casing(this.gunPoint(0, 0.04, 0.06), right, true), 330);
      const hits = new Map(); let env = 0;
      for (let i = 0; i < 11; i++) {
        const r = i === 0 ? 0 : 0.022 + 0.05 * Math.sqrt(Math.random()), a = i * 2.4;
        const h = this.resolveAim(enemies, colliders, Math.cos(a) * r, Math.sin(a) * r);
        if (i % 3 === 0) this.fx.tracer(from, h.point);
        if (h.enemy) { const o = hits.get(h.enemy) || { n: 0, head: 0, p: h.point }; o.n++; if (h.part === 'head') o.head++; hits.set(h.enemy, o); } else if (!this.hitProp(h) && env++ < 5) this.impact(h);
      }
      hits.forEach((o, e) => {
        const pr = this.getShotgunPowerRatio(this.position.distanceTo(e.position)), head = o.head >= Math.max(2, o.n * 0.35);
        const dmg = (16 + 80 * pr) * Math.min(1, 0.35 + o.n / 8) * (head ? 1.35 : 1);
        this.applyHit(e, dmg, head ? 'head' : 'body', o.p, onHit);
      });
    } else {
      this.ammo--; this.sound.playGunshot(); this.fx.shake = Math.max(this.fx.shake, 0.16);
      this.fx.casing(this.gunPoint(-0.02, 0.06, 0.02), right, false);
      this.gunHeat = Math.min(this.JAM_HEAT_MAX, this.gunHeat + 1);
      if (this.gunHeat >= this.JAM_HEAT_MAX || (this.gunHeat > this.JAM_HEAT_SAFE && Math.random() < (this.gunHeat - this.JAM_HEAT_SAFE) / (this.JAM_HEAT_MAX - this.JAM_HEAT_SAFE) * 0.3)) {
        this.isJammed = true; this.pendingMessage = '連射しすぎてジャムった！ [R / リロード] で排除しろ'; setTimeout(() => this.sound.playJamClick(), 120);
      }
      const r = sp * Math.sqrt(Math.random()), a = Math.random() * 6.28;
      const h = this.resolveAim(enemies, colliders, Math.cos(a) * r, Math.sin(a) * r);
      this.fx.tracer(from, h.point);
      if (h.enemy) this.applyHit(h.enemy, h.part === 'head' ? 27 : h.part === 'leg' ? 8 : 10, h.part || 'body', h.point, onHit);
      else if (!this.hitProp(h)) this.impact(h);
    }
    if (this.boost > 0) this.boost--;
    return true;
  }

  gunPoint(x, y, z) { this.gun.updateMatrixWorld(true); return this.gun.localToWorld(new THREE.Vector3(x, y, z)); }

  applyHit(e, dmg, part, p, onHit) {
    this.stats.hits++;
    if (part === 'head') { this.stats.heads++; this.sound.playHeadshotHit(); this.gainFocus(9); } else { this.sound.playFleshHit(); this.gainFocus(3); }
    const dir = new THREE.Vector3(e.position.x - this.position.x, 0, e.position.z - this.position.z).normalize();
    e.takeDamage(Math.max(1, Math.round(dmg * this.power)), dir, part, p);
    if (onHit) onHit(e, part);
  }

  hitProp(h) {
    const app = window.gameApp;
    if (h.barrel) { app.stageManager.detonate(h.barrel, app); return true; }
    if (h.gimmick) { if (!h.gimmick.activated) { h.gimmick.activated = true; h.gimmick.onActivate(app); } return true; }
    return false;
  }

  impact(h) {
    const back = this.muzzle().sub(h.point).normalize();
    const p = h.point.clone().addScaledVector(back, 0.03);
    this.fx.sparks(p, 5, back); this.fx.smoke(p, 1, 0.16, 0.25, 0.3);
    if (h.point.y < 0.06) this.fx.decal('hole', h.point, 0.09, [0.01, 0.01, 0.01], 0.9);
  }

  launchRocket(from, to, enemy, onHit) {
    const k = new Kit(); Weapons.warhead(k); const m = k.flush();
    m.children.forEach(c => { c.position.set(0, -0.09, -0.6); });
    m.position.copy(from); m.lookAt(to); this.scene.add(m);
    this.rockets.push({ m, to: to.clone(), enemy, onHit, dir: to.clone().sub(from).normalize(), left: from.distanceTo(to) });
  }

  updateRockets(dt, enemies, colliders) {
    if (this.warhead) this.warhead.visible = this.fireCooldown <= 0.15;
    this.rockets = this.rockets.filter(r => {
      const s = Math.min(r.left, 34 * dt);
      r.m.position.addScaledVector(r.dir, s); r.left -= s;
      this.fx.smoke(r.m.position, 2, 0.25, 0.3, 0.1); this.fx.fire(r.m.position, 2, 0.16);
      if (r.left > 0.01) return true;
      this.scene.remove(r.m);
      this.fx.explosion(r.to, 1.25); this.sound.playExplosion();
      const hit = new Set();
      if (r.enemy && !r.enemy.isDead) hit.add(r.enemy);
      for (const e of enemies) if (e && !e.isDead && Math.hypot(e.position.x - r.to.x, e.position.z - r.to.z) < 4.2) hit.add(e);
      hit.forEach(e => { this.stats.hits++; e.takeDamage(999, r.dir, 'rocket', this.getEnemyTorsoPos(e)); if (r.onHit) r.onHit(e, 'rocket'); });
      const app = window.gameApp;
      for (const b of app.stageManager.explosives) if (!b.done && b.pos.distanceTo(r.to) < 3) app.stageManager.detonate(b, app);
      return false;
    });
  }

  // ============================================================
  // リロード（ゲージ中の白い帯でもう一度押すと即完了＋威力上昇）
  // ============================================================
  reload() {
    if (this.isDead) return;
    if (this.reloadT > 0) return this.activeReload();
    const w = this.currentWeapon;
    if (w === 'rocket') { this.pendingMessage = 'ロケットランチャーは弾数無限・リロード不要だ'; return; }
    if (w === 'gun' && this.isJammed) this.reloadKind = 'jam';
    else if (w === 'gun' ? (this.ammo >= this.maxMag || this.reserveAmmo <= 0) : (this.shotgunAmmo >= this.maxShotgunMag || this.reserveShells <= 0)) return;
    else this.reloadKind = w;
    this.reloadDur = this.reloadT = (this.reloadKind === 'jam' ? 0.9 : WEAPONS[w].reload) * (1 - this.upgrades.reload * 0.14);
    this.reloadTried = false;
    this.sound.playReload();
  }

  get reloadRatio() { return this.reloadT > 0 ? 1 - this.reloadT / this.reloadDur : 0; }

  activeReload() {
    if (this.reloadTried || this.reloadKind === 'jam') return;
    const k = this.reloadRatio;
    if (k < 0.1) return;
    this.reloadTried = true;
    if (k > 0.5 && k < 0.68) {
      this.finishReload(); this.boost = this.currentWeapon === 'gun' ? 8 : 4;
      this.sound.playItemGet(); this.pendingFlash = 'JUST RELOAD!  威力上昇';
    } else { this.sound.playJamClick(); this.reloadT += this.reloadDur * 0.25; this.reloadDur *= 1.25; }
  }

  updateReload(dt) { if (this.reloadT > 0 && (this.reloadT -= dt) <= 0) this.finishReload(); }
  cancelReload() { this.reloadT = 0; }

  finishReload() {
    this.reloadT = 0;
    if (this.reloadKind === 'jam') { this.isJammed = false; this.gunHeat = 0; this.pendingMessage = 'ジャムを排除した！'; }
    else if (this.reloadKind === 'gun') { const n = Math.min(this.maxMag - this.ammo, this.reserveAmmo); this.ammo += n; this.reserveAmmo -= n; this.gunHeat = 0; }
    else { const n = Math.min(this.maxShotgunMag - this.shotgunAmmo, this.reserveShells); this.shotgunAmmo += n; this.reserveShells -= n; this.pumpTimer = 0.55; }
    this.ammoDirty = true;
  }

  // ============================================================
  // カメラ確定後：照準点・姿勢・銃
  // ============================================================
  lateUpdate(dt, enemies, colliders) {
    if (!this.model) return;
    const W = WEAPONS[this.currentWeapon];
    this.aimBlend += ((this.isAiming ? 1 : 0) - this.aimBlend) * (1 - Math.exp(-14 * dt));
    const target = (W.spread + (this.isMoving ? 0.016 : 0) + this.recoil * 0.018 + (1 - this.aimBlend) * 0.03) * (1 - this.upgrades.stable * 0.12);
    this.spread += (target - this.spread) * (1 - Math.exp(-12 * dt));

    // 体の基本姿勢
    this.model.position.copy(this.position);
    let tiltX = 0, tiltZ = 0, dip = 0;
    if (this.dodgeT > 0) { const s = Math.sin(this.dodgeT / 0.42 * Math.PI); dip = 0.10 * s; tiltX = 0.34 * s * (this.dodgeFwd < -0.5 ? -0.7 : 1); }
    if (this.isRunning) tiltX += 0.07;
    if (this.isDead) { const k = Math.min(1, this.deathT / 0.9), e = k * k * (3 - 2 * k); tiltX = -1.45 * e; dip = -0.12 * e; }
    this.model.rotation.set(tiltX, this.legYaw, tiltZ);
    this.model.position.y -= dip;
    this.poseBody(dt);

    this.aimHit = this.isAiming && !this.isDead ? this.resolveAim(enemies, colliders) : null;
    this.poseGun(dt, W);

    const show = this.isAiming && this.aimBlend > 0.6 && !this.isDead && this.model.visible;
    this.laserPointer.visible = this.laserDot.visible = show && this.currentWeapon !== 'rocket';
    if (show && this.aimHit) {
      const m = this.gunPoint(0, 0.012, 0.14), d = m.distanceTo(this.aimHit.point);
      this.laserPointer.position.copy(m); this.laserPointer.lookAt(this.aimHit.point); this.laserPointer.scale.set(1, 1, d);
      this.laserDot.position.copy(this.aimHit.point).addScaledVector(this.laserPointer.getWorldDirection(new THREE.Vector3()), -0.05);
      this.laserDot.scale.setScalar(0.05 + d * 0.006);
    }
  }

  rotWorld(bone, q) { // ワールド空間の回転を骨に加える
    const pw = new THREE.Quaternion(); bone.parent.getWorldQuaternion(pw);
    const inv = pw.clone().invert();
    bone.quaternion.premultiply(inv.multiply(q).multiply(pw));
    bone.updateMatrixWorld(true);
  }

  poseBody(dt) {
    const B = this.bones, q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    this.breath += dt * (this.isRunning ? 5 : 1.7);
    this.model.updateMatrixWorld(true);
    if (this.isDead) return;
    const twist = this.wrap(this.rotationY - this.legYaw);
    const right = new THREE.Vector3(-Math.cos(this.rotationY), 0, Math.sin(this.rotationY));
    const lean = -this.aimPitch * this.aimBlend * 0.42 - this.recoil * 0.05 + this.flinch * 0.28 + Math.sin(this.breath) * 0.012 + this.aimBlend * 0.09;
    let mt = 0; // 近接の体のひねり
    if (this.meleeT > 0) { const t = 1 - this.meleeT / this.meleeDur; mt = this.meleeKind === 'kick' ? -0.3 * Math.sin(t * Math.PI) : (t < 0.3 ? -0.7 * t / 0.3 : -0.7 + 1.5 * Math.min(1, (t - 0.3) / 0.3)) * (t > 0.8 ? (1 - t) / 0.2 : 1); }
    for (const n of ['Spine02', 'Spine01', 'Spine']) {
      if (!B[n]) continue;
      if (Math.abs(twist + mt) > 0.002) this.rotWorld(B[n], q.setFromAxisAngle(Y, (twist + mt) / 3));
      // right は体の右。前傾は「左」軸まわりの正回転
      this.rotWorld(B[n], q.setFromAxisAngle(right, -lean / 3));
    }
    if (B.Head) { // 顔は照準方向へ
      const hy = this.tps ? this.wrap(this.camera.yaw - this.rotationY) : 0;
      this.rotWorld(B.Head, q.setFromAxisAngle(Y, Math.max(-0.8, Math.min(0.8, hy)) * 0.6));
      this.rotWorld(B.Head, q.setFromAxisAngle(right, this.aimPitch * 0.45 + lean * 0.4));
    }
    if (!this.isMoving && this.dodgeT <= 0) { // 棒立ちにならないよう足を開く
      const f = new THREE.Vector3(Math.sin(this.legYaw), 0, Math.cos(this.legYaw)), r = new THREE.Vector3(-f.z, 0, f.x);
      if (B.RightUpLeg) { this.rotWorld(B.RightUpLeg, q.setFromAxisAngle(f, -0.09)); this.rotWorld(B.RightUpLeg, q.setFromAxisAngle(r, -0.10)); }
      if (B.LeftUpLeg) { this.rotWorld(B.LeftUpLeg, q.setFromAxisAngle(f, 0.09)); this.rotWorld(B.LeftUpLeg, q.setFromAxisAngle(r, 0.12)); }
    }
    if (this.meleeT > 0 && this.meleeKind === 'kick' && B.RightUpLeg) {
      const t = 1 - this.meleeT / this.meleeDur, s = Math.sin(Math.min(1, t * 1.25) * Math.PI), r = new THREE.Vector3(-Math.cos(this.legYaw), 0, Math.sin(this.legYaw));
      this.rotWorld(B.RightUpLeg, q.setFromAxisAngle(r, 1.55 * s));
      if (t < 0.3 && B.RightLeg) this.rotWorld(B.RightLeg, q.setFromAxisAngle(r, -1.3 * Math.sin(t / 0.3 * Math.PI)));
    }
  }

  poseGun(dt, W) {
    const B = this.bones; if (!B.RightArm) return;
    const chest = B.Spine.getWorldPosition(new THREE.Vector3());
    const yaw = this.rotationY, f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), l = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), up = new THREE.Vector3(0, 1, 0);
    const a = this.aimBlend, dir = this.getAimDirection();
    if (this.aimHit && this.aimHit.point.distanceTo(chest) > 1.4) dir.copy(this.aimHit.point).sub(chest).normalize();
    // 構え位置は胸を中心に照準方向へ回す
    const aimUp = new THREE.Vector3().crossVectors(l, dir).negate().normalize(); if (aimUp.y < 0) aimUp.negate();
    const pA = chest.clone().addScaledVector(l, W.aim[0]).addScaledVector(aimUp, W.aim[1] + 0.12).addScaledVector(dir, W.aim[2] - this.recoil * 0.05);
    const sway = Math.sin(this.breath) * (this.isRunning ? 0.03 : 0.006);
    const pL = chest.clone().addScaledVector(l, W.low[0] + (this.isRunning ? sway : 0)).addScaledVector(up, W.low[1] + sway).addScaledVector(f, W.low[2]);
    const dL = f.clone().addScaledVector(l, 0.55).addScaledVector(up, this.currentWeapon === 'gun' ? -0.75 : -0.45).normalize();
    let rl = 0;
    if (this.reloadT > 0) { rl = Math.sin(Math.min(1, this.reloadRatio) * Math.PI); }
    const pos = pL.lerp(pA, a), d = dL.lerp(dir, a).normalize();
    d.y += this.recoil * 0.16 + rl * 0.35; pos.y -= rl * 0.09; d.addScaledVector(l, rl * 0.35).normalize();
    this.gun.position.copy(pos); this.gun.up.set(0, 1, 0); this.gun.lookAt(pos.clone().add(d)); this.gun.rotateZ(rl * 0.5);
    this.gun.updateMatrixWorld(true);
    this.pump.position.z = this.pumpTimer > 0 ? -Math.sin(this.pumpTimer / 0.55 * Math.PI) * 0.09 : 0;

    const slash = this.meleeT > 0 && this.meleeKind === 'slash';
    this.gun.visible = this.model.visible && !this.isDead;
    this.knife.visible = slash && this.model.visible;
    // 握り位置と手首の向きから手首の目標を決める
    const gq = this.gun.getWorldQuaternion(new THREE.Quaternion()), G = Weapons.GRIP, pz = this.currentWeapon === 'shotgun' ? this.pump.position.z : 0;
    const hold = (g, r, dz) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ')); return { q: gq.clone().multiply(q), p: this.gunPoint(g[0], g[1], g[2] + dz).sub(new THREE.Vector3(...G).applyQuaternion(gq.clone().multiply(q))) }; };
    const R = hold(W.rg, W.rr, 0), L = hold(W.lg, W.lr, pz);
    let rt = R.p, lt = L.p;
    if (rl > 0) lt.lerp(chest.clone().addScaledVector(up, -0.32).addScaledVector(l, 0.16).addScaledVector(f, 0.16), Math.min(1, Math.sin(this.reloadRatio * Math.PI * 2) ** 2 * 1.1));
    if (slash) {
      const t = 1 - this.meleeT / this.meleeDur, k = t < 0.3 ? 0 : Math.min(1, (t - 0.3) / 0.28), ang = -1.5 + k * 2.7;
      const dd = f.clone().multiplyScalar(Math.cos(ang)).addScaledVector(l, Math.sin(ang));
      rt = chest.clone().addScaledVector(dd, 0.52).addScaledVector(up, 0.16 - k * 0.22);
      const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, dd).normalize(), up, dd); R.q.setFromRotationMatrix(m);
      this.knife.position.copy(rt).add(new THREE.Vector3(...G).applyQuaternion(R.q)); this.knife.lookAt(this.knife.position.clone().addScaledVector(l, 1).addScaledVector(dd, 0.75).addScaledVector(up, 0.25));
      this.gun.visible = false;
      if (k > 0 && k < 1) this.fx.emit('spark', this.knife.position.clone().addScaledVector(dd, 0.2), new THREE.Vector3(), { life: 0.12, s0: 0.05, s1: 0.01, c: [1.6, 1.8, 2.2], a: 0.7 });
    }
    this.fistR.visible = this.fistL.visible = this.model.visible;
    if (this.isDead) { this.fistR.visible = this.fistL.visible = false; for (const h of ['RightHand', 'LeftHand']) this.bones[h].scale.setScalar(1); return; }
    this.ik('Right', rt, l.clone().multiplyScalar(-0.55).addScaledVector(up, -1));
    this.ik('Left', lt, l.clone().multiplyScalar(0.55).addScaledVector(up, -1));
    // 指のない元モデルの手は隠し、握った手に差し替える
    for (const [h, f, o] of [['RightHand', this.fistR, R], ['LeftHand', this.fistL, L]]) { this.bones[h].getWorldPosition(f.position); f.quaternion.copy(o.q); this.bones[h].scale.setScalar(0.001); this.bones[h].updateMatrixWorld(true); }
    if (slash) this.knife.position.copy(this.fistR.position).add(new THREE.Vector3(...G).applyQuaternion(R.q));
  }

  // 2ボーンIK。バインドポーズから求めるので毎フレーム安定する
  ik(side, target, pole) {
    const A = this.bones[side + 'Arm'], F = this.bones[side + 'ForeArm'], H = this.bones[side + 'Hand'], S = this.bones[side + 'Shoulder'];
    for (const b of [S, A, F, H]) if (b) b.quaternion.copy(this.bindPose.get(b).quat);
    S.updateMatrixWorld(true);
    const v = () => new THREE.Vector3(), a = A.getWorldPosition(v()), e = F.getWorldPosition(v()), h = H.getWorldPosition(v());
    const l1 = a.distanceTo(e), l2 = e.distanceTo(h), to = target.clone().sub(a);
    const d = Math.max(0.12, Math.min(to.length(), (l1 + l2) * 0.995)); to.normalize();
    const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), s = Math.sqrt(Math.max(0, 1 - c * c));
    const side3 = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
    const elbow = a.clone().addScaledVector(to, l1 * c).addScaledVector(side3, l1 * s), hand = a.clone().addScaledVector(to, d);
    const q = new THREE.Quaternion();
    this.rotWorld(A, q.setFromUnitVectors(e.clone().sub(a).normalize(), elbow.clone().sub(a).normalize()));
    F.getWorldPosition(e); H.getWorldPosition(h);
    const fd = hand.sub(e).normalize();
    this.rotWorld(F, q.setFromUnitVectors(h.clone().sub(e).normalize(), fd));
    const roll = side === 'Right' ? 0.75 : -0.75; // 手のひらを内側へ
    this.rotWorld(F, q.setFromAxisAngle(fd, roll * 0.5)); this.rotWorld(H, q.setFromAxisAngle(fd, roll));
  }

  // ============================================================
  // 被弾・回復
  // ============================================================
  takeDamage(amount, fromPos = null, colliders = null, attacker = null) {
    if (this.isDead) return;
    if (this.dodgeT > 0.04) { // 見切り
      if (!this.dodgePerfect) {
        this.dodgePerfect = true; this.stats.perfect++;
        this.gainFocus(30); this.stamina = Math.min(100, this.stamina + 26);
        if (window.gameApp) window.gameApp.onPerfectDodge(attacker);
      }
      return;
    }
    if (this.isDamaged) return;
    amount = Math.max(1, Math.round(amount * this.damageScale));
    this.hp = Math.max(0, this.hp - amount);
    this.stats.damage += amount;
    this.isDamaged = true; this.damageTimer = 1.1; this.flinch = 1;
    this.cancelReload(); this.meleeT = 0;
    this.sound.playBite();
    if (this.fx) { this.fx.shake = Math.max(this.fx.shake, 0.7); this.fx.blood(this.chest(), null, 8); }
    if (window.gameApp) window.gameApp.onPlayerHurt(fromPos);
    if (fromPos) {
      const d = new THREE.Vector3(this.position.x - fromPos.x, 0, this.position.z - fromPos.z);
      if (d.lengthSq() > 0.001) this.move(d.normalize(), 0.7, colliders || this.currentColliders);
    }
    if (this.hp <= 0) {
      if (this.debugMode) { this.hp = this.maxHp; this.sound.playItemGet(); window.gameApp.showSubtitle('【DEBUG】体力が0になったため全回復しました', 2000); return; }
      this.isDead = true; this.deathT = 0; this.stats.deaths++;
    }
  }

  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); this.sound.playItemGet(); }

  revive() {
    this.hp = this.maxHp; this.isDead = false; this.isDamaged = false; this.damageTimer = 0; this.deathT = 0; this.flinch = 0;
    this.isAiming = false; this.isJammed = false; this.gunHeat = 0; this.reloadT = 0; this.meleeT = 0; this.dodgeT = 0; this.stamina = 100; this.exhausted = false; this.focusT = 0; this.recoil = 0;
    if (this.model) this.model.visible = true;
  }

  getStatus() { const r = this.hp / this.maxHp; return r >= 0.7 ? 'FINE' : r >= 0.3 ? 'CAUTION' : 'DANGER'; }
}
window.Player = Player;
