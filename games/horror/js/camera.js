// K-CITY INCIDENT REMAKE - カメラ
// 'tps'   : 肩越し視点（既定）
// 'fixed' : 旧作と同じ固定監視カメラ／ステージ4は縦スクロール

class CameraDirector {
  constructor(camera) {
    this.camera = camera;
    this.currentZoneId = null;
    this.currentZone = null;
    this.zones = [];
    this.scrollMode = false; // ステージ4：縦スクロール追従カメラモード
    this.currentLookAt = new THREE.Vector3(0, 1.0, 0);
    this.mode = 'tps';
    this.yaw = Math.PI;
    this.pitch = -0.06;
    this.aimT = 0;
    this.runT = 0;
    this.dist = 2.4;
    this.side = 0.5;
    this.camY = null;
    this.shake = 0;
    this.kick = 0;
    this.playerDist = 3;
    this._v = new THREE.Vector3();
    this.defaultCam = {
      pos: new THREE.Vector3(0, 3.5, 6.0),
      lookAt: new THREE.Vector3(0, 1.0, 0),
      fov: 55
    };
  }

  // ゾーンを登録
  setZones(zones) {
    this.zones = zones || [];
    this.currentZoneId = null;
    this.currentZone = null;
    this.scrollMode = false;
  }

  // ステージ4用：縦スクロール（画面奥＝北へ逃げる）カメラモードを有効化
  setVerticalScrollMode(enabled = true) {
    this.scrollMode = enabled;
    if (enabled) {
      this.zones = [];
      this.currentZoneId = 'vertical_scroll';
      this.currentZone = null;
    }
  }

  // ---------- 肩越し視点 ----------
  reset(yaw, playerPos) {
    this.yaw = yaw; this.pitch = -0.06; this.aimT = 0; this.dist = 1.2; this.camY = playerPos ? playerPos.y : 0;
    this.currentZoneId = this.scrollMode ? 'vertical_scroll' : null;
    if (this.mode === 'fixed' && playerPos) this.currentLookAt.set(playerPos.x, 1, playerPos.z);
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.05, Math.min(0.85, this.pitch - dy));
  }

  dir(out = new THREE.Vector3()) {
    const p = this.pitch + this.kick, c = Math.cos(p);
    return out.set(Math.sin(this.yaw) * c, Math.sin(p), Math.cos(this.yaw) * c);
  }

  // 線分 a→a+d*len を箱に当てて、進める距離を返す（pad ぶん手前で止める）
  sweep(a, d, len, colliders, pad) {
    let best = len;
    for (const b of colliders) {
      let t0 = 0, t1 = best, hit = true;
      for (const k of ['x', 'y', 'z']) {
        const lo = b.min[k] - pad, hi = b.max[k] + pad;
        if (Math.abs(d[k]) < 1e-6) { if (a[k] < lo || a[k] > hi) { hit = false; break; } continue; }
        let n = (lo - a[k]) / d[k], f = (hi - a[k]) / d[k];
        if (n > f) { const q = n; n = f; f = q; }
        t0 = Math.max(t0, n); t1 = Math.min(t1, f);
        if (t0 > t1) { hit = false; break; }
      }
      if (hit && t0 > 0.0001) best = Math.min(best, t0);
    }
    return best;
  }

  updateTPS(player, dt, colliders, ceilingH) {
    const ease = r => 1 - Math.exp(-r * dt);
    this.aimT += ((player.isAiming ? 1 : 0) - this.aimT) * ease(13);
    this.runT += ((player.isRunning ? 1 : 0) - this.runT) * ease(5);
    this.kick *= Math.exp(-9 * dt);
    if (this.camY === null) this.camY = player.position.y;
    this.camY += (player.position.y - this.camY) * ease(10);
    const d = this.dir(), a = this.aimT;
    const head = new THREE.Vector3(player.position.x, this.camY + 1.52, player.position.z);
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const wantSide = 0.46 + a * 0.06;
    const side = this.sweep(head, right, wantSide, colliders, 0.14);
    this.side += (side - this.side) * ease(side < this.side ? 30 : 8);
    const pivot = head.clone().addScaledVector(right, Math.min(this.side, side));
    pivot.y += 0.06 - a * 0.02;
    const want = (2.35 + this.runT * 0.35) * (1 - a) + 1.18 * a;
    const back = d.clone().negate();
    const free = Math.max(0.25, this.sweep(pivot, back, want, colliders, 0.16));
    this.dist += (free - this.dist) * ease(free < this.dist ? 34 : 7);
    this.dist = Math.min(this.dist, free);
    const p = pivot.addScaledVector(back, this.dist);
    p.y = Math.max(0.22, Math.min(ceilingH - 0.22, p.y));
    this.camera.position.copy(p);
    const fov = 63 - a * 14 + this.runT * 6;
    if (Math.abs(fov - this.camera.fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.camera.lookAt(p.clone().add(d));
    this.playerDist = p.distanceTo(new THREE.Vector3(player.position.x, this.camY + 1.3, player.position.z));
    this.applyShake(dt);
  }

  applyShake(dt) {
    if (this.shake <= 0.001) return;
    const s = this.shake * this.shake * 0.06, t = performance.now() * 0.03;
    this.camera.rotateX(Math.sin(t * 1.3) * s); this.camera.rotateY(Math.sin(t * 1.7 + 1) * s); this.camera.rotateZ(Math.sin(t * 1.1 + 2) * s * 0.6);
  }

  // プレイヤー位置が含まれる最適なゾーンを選択（ヒステリシス付き）
  findBestZone(playerPos) {
    if (!this.zones || this.zones.length === 0) return null;

    // 1. 現在アクティブなゾーンがあるなら、少し広げたマージン（0.35m）内にいる限り維持してチラつき防止
    if (this.currentZone) {
      const margin = 0.35;
      const z = this.currentZone;
      if (
        playerPos.x >= z.minX - margin && playerPos.x <= z.maxX + margin &&
        playerPos.z >= z.minZ - margin && playerPos.z <= z.maxZ + margin
      ) {
        // ただし優先度が高いゾーンに完全に入った場合はそちらを優先チェック
        for (const candidate of this.zones) {
          if (candidate.priority && candidate.priority > (z.priority || 0)) {
            if (
              playerPos.x >= candidate.minX && playerPos.x <= candidate.maxX &&
              playerPos.z >= candidate.minZ && playerPos.z <= candidate.maxZ
            ) {
              return candidate;
            }
          }
        }
        return z;
      }
    }

    // 2. 範囲内に含まれるゾーンを検索
    for (const z of this.zones) {
      if (
        playerPos.x >= z.minX && playerPos.x <= z.maxX &&
        playerPos.z >= z.minZ && playerPos.z <= z.maxZ
      ) {
        return z;
      }
    }

    // 3. 万が一どのゾーン矩形にも入っていない場合、ゾーン中心との距離が最も近いゾーンを選択
    let closestZone = this.zones[0];
    let minDistSq = Infinity;
    for (const z of this.zones) {
      const cx = Math.max(z.minX, Math.min(playerPos.x, z.maxX));
      const cz = Math.max(z.minZ, Math.min(playerPos.z, z.maxZ));
      const dx = playerPos.x - cx;
      const dz = playerPos.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        closestZone = z;
      }
    }
    return closestZone;
  }

  update(playerPos, delta = 0.016) {
    // ステージ4：縦スクロール追従カメラ（後方上空から進行方向の北＝画面上を見下ろす）
    if (this.scrollMode) {
      const desiredCamPos = new THREE.Vector3(
        playerPos.x * 0.45,
        8.6,
        playerPos.z + 7.4
      );
      const desiredLookAt = new THREE.Vector3(
        playerPos.x * 0.35,
        0.9,
        playerPos.z - 3.2
      );
      const lerpFactor = 1.0 - Math.exp(-8.5 * delta);
      this.camera.position.lerp(desiredCamPos, lerpFactor);
      this.currentLookAt.lerp(desiredLookAt, lerpFactor);
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    if (!this.zones || this.zones.length === 0) {
      this.camera.position.copy(this.defaultCam.pos);
      this.camera.lookAt(playerPos.x, playerPos.y + 1.1, playerPos.z);
      return;
    }

    const targetZone = this.findBestZone(playerPos);
    if (!targetZone) return;

    const playerCenter = new THREE.Vector3(playerPos.x, playerPos.y + 1.1, playerPos.z);
    let zoneChanged = false;

    if (targetZone.id !== this.currentZoneId) {
      this.currentZoneId = targetZone.id;
      this.currentZone = targetZone;
      zoneChanged = true;

      // カメラ位置の即時切り替え（初代バイオのカット演出）
      this.camera.position.copy(targetZone.camPos);
      this.camera.fov = targetZone.fov || 55;
      this.camera.updateProjectionMatrix();
    }

    // カメラとプレイヤーの水平距離をチェック（近すぎる場合はFOVを滑らかに広げて見切れ防止）
    const distToCam = this.camera.position.distanceTo(playerCenter);
    const baseFov = this.currentZone.fov || 55;
    const targetFov = distToCam < 3.0 ? Math.min(72, baseFov + (3.0 - distToCam) * 8.0) : baseFov;

    if (zoneChanged) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    } else if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      // 離散ステップ（0.5度刻み）ではなく指数減衰補間で滑らかにズーム
      const fovLerp = 1.0 - Math.exp(-8.0 * delta);
      this.camera.fov += (targetFov - this.camera.fov) * fovLerp;
      this.camera.updateProjectionMatrix();
    }

    // 目標注視点の算出
    // followPlayer: true（通常）の場合はプレイヤーの上半身中心をスムーズ追従
    // followPlayer: false（定点）の場合でも画面端（|NDC| > 0.75）に近づいたら事前ブレンド
    let desiredLookAt;
    if (this.currentZone.followPlayer !== false) {
      desiredLookAt = playerCenter.clone();
    } else {
      desiredLookAt = this.currentZone.lookAt ? this.currentZone.lookAt.clone() : playerCenter.clone();
      const ndc = playerCenter.clone().project(this.camera);
      const maxNdc = Math.max(Math.abs(ndc.x), Math.abs(ndc.y));
      if (maxNdc > 0.75) {
        const blend = Math.min(1.0, (maxNdc - 0.75) / 0.20);
        desiredLookAt.lerp(playerCenter, blend * 0.85);
      }
    }

    if (zoneChanged) {
      // カメラ切り替え瞬間は即座に注視点を設定
      this.currentLookAt.copy(desiredLookAt);
    } else {
      // フレームレート独立の指数減衰（exp）による超滑らかなパン（ガタつき・振動ゼロ）
      const lookLerp = 1.0 - Math.exp(-10.0 * delta);
      this.currentLookAt.lerp(desiredLookAt, lookLerp);
    }

    this.camera.lookAt(this.currentLookAt);
  }
}

window.CameraDirector = CameraDirector;
