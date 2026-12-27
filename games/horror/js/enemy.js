// K-CITY INCIDENT REMAKE - Enemy Controller (Zombie Kesuji & Collage Creatures)
// - Original 3D Model Kesuji Head + Low-Poly Retro-Horror Collage Bodies:
//   * 'cerberus': 3-Headed Kesuji Dog (犬型のけすじーの顔が3つくっついたクリーチャー)
//   * 'crow': Kesuji-Faced Crow (顔がけすじーのカラス)
//   * 'spider_boss': Giant Kesuji-Faced Spider Boss (顔がけすじーの巨大クモのボス)
// - Ball-and-Stick Parasite Tentacles on top of the head
// - Custom Voice Triggers (Damage, Death, Spot Player, Idle every 10s)
// - A* Pathfinding & Multi-Ray Obstacle Avoidance

// 旧版のローポリ形状を、同じ寸法のまま滑らかで有機的な形状へ置き換える
const Geo = {
  lump(g, amt) {
    const P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      const k = 7 / Math.max(0.2, amt * 14);
      v.addScaledVector(n, amt * (Math.sin(v.x * k + 1.3) * Math.sin(v.y * k * 1.2) + 0.6 * Math.sin(v.z * k * 1.7 + v.x * k)));
      P.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  },
  uv(g, k, kv = k) { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * k, U.getY(i) * kv); return g; },
  // 有機的な円柱：中央がふくらみ、端が丸く落ちる
  cyl(a, b, h, seg, hs, open) {
    const g = new THREE.CylinderGeometry(a, b, h, 22, 10, !!open), P = g.attributes.position, R = Math.max(a, b);
    for (let i = 0; i < P.count; i++) { const t = P.getY(i) / h * 2, k = 1.06 - 0.36 * Math.pow(Math.abs(t), 6); P.setXYZ(i, P.getX(i) * k, P.getY(i), P.getZ(i) * k); }
    g.computeVertexNormals();
    Geo.uv(g, Math.max(1, Math.round(R * 6.28 / 0.7)), Math.max(0.25, h / 0.7));
    return R > 0.15 ? Geo.lump(g, R * 0.05) : g;
  },
  hcyl(a, b, h, seg, hs, open) { return Geo.uv(new THREE.CylinderGeometry(a, b, h, 24, 1, !!open), 2, 1); },
  cone(r, h) { return Geo.uv(new THREE.CylinderGeometry(r * 0.04, r, h, 14, 4), 1); },
  sph(r) { const g = Geo.uv(new THREE.SphereGeometry(r, 26, 18), Math.max(1, Math.round(r * 5))); return g; },
  ico(r) { return Geo.uv(Geo.lump(new THREE.SphereGeometry(r, 28, 20), r * 0.10), 2); },
  box(w, h, d) { return Kit.boxGeo(w, h, d, Math.min(w, h, d) * 0.2, 1.5); }
};

class ZombieKesuji {
  constructor(scene, soundManager, options = {}) {
    this.scene = scene;
    this.sound = soundManager;
    this.type = options.type || 'normal'; // 'first', 'normal', 'clone', 'chimera', 'cerberus', 'crow', 'spider_boss'
    this.position = options.position ? options.position.clone() : new THREE.Vector3(0, 0, -4);
    this.rotationY = options.rotationY || 0;

    this.mesh = null;
    this.mixer = null;
    this.actions = {};
    this.currentAction = null;

    // ズボンと癒着している元の腕・上半身ボーンを固定するためのバインドポーズ記録
    this.lockedBones = [];

    // 頭頂部の「丸と棒」の多関節触手リグ
    this.tentacleCrown = null;
    this.tentacles = [];

    // コラージュクリーチャー用パーツ参照（ステージ2〜5全対応）
    this.isCollageCreature = (
      this.type === 'cerberus' ||
      this.type === 'crow' ||
      this.type === 'spider_boss' ||
      this.type === 'slime_cluster' ||
      this.type === 'beam_walker' ||
      this.type === 'mecha_boss' ||
      this.type === 'snake_boss'
    );
    this.collageHeads = [];
    this.dogLegs = [];
    this.dogTail = null;
    this.leftWing = null;
    this.rightWing = null;
    this.flyHeight = 1.25;
    this.spiderLegs = [];
    this.spiderFangs = [];
    this.spiderAbdomen = null;
    this.webTraps = [];
    this.webScatterTimer = 2.6;

    // 巨大クモ：HPが30%減るごとに無敵化 → 壁を登って視界外へ消え → 天井から降ってくる（影で予兆）
    this.isInvulnerable = false;
    this.ascendThresholds = [0.70, 0.40, 0.10]; // 最大HPの30%を削るごとに発動
    this.ascendIdx = 0;
    this.spTimer = 0;
    this.spWallAngle = 0;
    this.spRunRemain = 0;
    this.spShadow = null;
    this.spShadowPos = new THREE.Vector3();
    this.SP_HIDE_TIME = 1.9;
    this.SP_TRACK_TIME = 1.3;  // 影がプレイヤーを追尾する時間
    this.SP_LOCK_TIME = 1.0;   // 影が固定され点滅する（回避猶予）時間
    this.SP_FALL_TIME = 0.55;
    this.SP_IMPACT_RADIUS = 2.6;
    this.SP_STUN_TIME = 2.8;

    // ステージ3新クリーチャー用パーツ参照
    this.slimeMassGroup = null;
    this.slimeLobes = [];
    this.slimeTargetOffset = new THREE.Vector3(0, 0.85, 0);
    this.tinyLegs = [];
    this.eyeTentacles = [];
    this.beamGroup = null;
    this.beamChargePlayed = false;
    this.beamFirePlayed = false;
    this.mechaArms = [];
    this.mechaClaws = [];
    this.mechaWheels = [];
    this.mechaTreads = [];
    this.mechaSlamPlayed = false;

    // ステージ5最終ボス：ゾンビけすじーが縦に複数体連結した「蛇けすじー (snake_boss)」用パーツ・状態
    this.snakeSegments = [];
    this.snakeJaw = null;
    this.snakeAuraMesh = null;
    this.swallowWarningGroup = null;
    this.swallowWarningMat = null;
    this.venomProjectiles = [];
    this.snakeCycleTimer = 0;
    this.snakeWaitTimer = 0;
    this.snakeSwallowTimer = 0;
    this.snakeSwallowDir = new THREE.Vector3(0, 0, 1);
    this.snakeRpgTriggered = false;
    this.snakeNextAttack = 'venom';
    this.SNAKE_WAIT_DURATION = 4.2; // 無敵待機行動（ロケットランチャー撃ち込みチャンス＆丸呑み予告）の秒数

    // スペック（敵タイプ別デフォルト値）
    this.isDead = false;
    let defaultHp = 80;
    let defaultSpeed = 1.35;
    let defaultRange = 1.22;
    let defaultPower = 18;
    let defaultRadius = 0.40;

    if (this.type === 'first') {
      defaultSpeed = 1.15;
    } else if (this.type === 'chimera') {
      defaultHp = 160;
      defaultSpeed = 2.25;
      defaultPower = 28;
    } else if (this.type === 'cerberus') {
      defaultHp = 70;
      defaultSpeed = 2.75;
      defaultRange = 1.38;
      defaultPower = 16;
      defaultRadius = 0.44;
    } else if (this.type === 'crow') {
      defaultHp = 30;
      defaultSpeed = 3.15;
      defaultRange = 1.25;
      defaultPower = 12;
      defaultRadius = 0.34;
    } else if (this.type === 'spider_boss') {
      defaultHp = 320;
      defaultSpeed = 1.95;
      defaultRange = 2.15;
      defaultPower = 26;
      defaultRadius = 0.82;
    } else if (this.type === 'slime_cluster') {
      defaultHp = 110;
      defaultSpeed = 1.65;
      defaultRange = 1.55;
      defaultPower = 18;
      defaultRadius = 0.48;
    } else if (this.type === 'beam_walker') {
      defaultHp = 125;
      defaultSpeed = 1.85;
      defaultRange = 7.60;
      defaultPower = 20;
      defaultRadius = 0.48;
    } else if (this.type === 'mecha_boss') {
      defaultHp = 480;
      defaultSpeed = 2.05;
      defaultRange = 2.45;
      defaultPower = 32;
      defaultRadius = 0.92;
    } else if (this.type === 'snake_boss') {
      defaultHp = 520;
      defaultSpeed = 2.15;
      defaultRange = 3.80;
      defaultPower = 24;
      defaultRadius = 1.05;
    }

    this.maxHp = options.hp || defaultHp;
    this.hp = this.maxHp;
    this.baseSpeed = options.speed || defaultSpeed;
    this.speed = this.baseSpeed;
    this.attackRange = defaultRange;
    this.attackPower = defaultPower;
    this.radius = defaultRadius;

    // 体幹：削り切ると大きくひるみ、体術の好機になる
    this.maxPoise = { first: 44, normal: 50, clone: 54, chimera: 115, cerberus: 44, crow: 12, slime_cluster: 95, beam_walker: 80, spider_boss: 150, mecha_boss: 200 }[this.type] || 9999;
    this.poise = this.maxPoise;
    this.staggerT = 0;
    this.slowT = 0;
    this.flashT = -2;

    // 状態・モーション管理
    this.state = options.initialState || 'idle'; // 'eating', 'cutscene', 'waking', 'idle', 'chase', 'attack', 'hurt', 'frenzy', 'dead'
    this.isCrawler = false;
    this.legDamageCount = 0;
    this.frenzyTriggered = false;
    this.hasSpottedPlayer = false;

    // タイマー類
    this.animClock = Math.random() * 10;
    this.wakeTimer = 0;
    this.attackTimer = 0;
    this.attackDealt = false;
    this.attackCooldown = 0;
    this.hurtTimer = 0;
    this.lastHitPart = 'body';
    this.frenzyTimer = 0;
    this.deathProgress = 0;

    // 待機時ボイス（10秒ごと再生）タイマー
    this.idleVoiceTimer = options.initialIdleDelay !== undefined ? options.initialIdleDelay : (4.0 + Math.random() * 6.0);

    // 経路探索（A* Navigation & Context Steering）
    this.path = [];
    this.pathTimer = 0;

    // エフェクト

    // 照準ロックオン・ハイライト・輪郭
    this.hitboxes = [];
    this.hitboxGroup = null;
    this.hitboxHead = null;
    this.hitboxUpperTorso = null;
    this.hitboxLowerTorso = null;
    this.hitboxLegs = null;
    this.isTargeted = false;
    this.targetedHitPart = 'body';
    this.modelMaterials = [];
  }

  get isStaggered() { return !this.isDead && (this.state === 'stagger' || this.state === 'sp_stun'); }
  get isBoss() { return this.type === 'spider_boss' || this.type === 'mecha_boss' || this.type === 'snake_boss'; }

  // マテリアルを被弾フラッシュ対象に登録
  registerMaterial(mat) {
    if (!mat || !mat.emissive || this.modelMaterials.some(m => m.material === mat)) return mat;
    if (!mat.map && !mat.userData.done) { mat.userData.done = true; // 手作りパーツ：色をリニア化し、肉／金属の凹凸を与える
      mat.color.convertSRGBToLinear(); mat.emissive.convertSRGBToLinear();
      const src = Mats.get(mat.metalness > 0.3 ? 'metal' : 'flesh');
      mat.map = src.map; mat.normalMap = src.normalMap; mat.roughnessMap = src.roughnessMap;
      if (mat.metalness > 0.3) mat.color.multiplyScalar(mat.color.r < 0.1 ? 3.2 : 0.9); else mat.color.lerp(new THREE.Color(0.10, 0.035, 0.03), 0.36);
      mat.normalScale = new THREE.Vector2(1.1, 1.1);
      mat.roughness = Math.min(1, mat.roughness * (mat.metalness > 0.3 ? 1.25 : 1.05));
      if (mat.emissive.getHex()) mat.emissiveIntensity *= mat.transparent ? 0.5 : 1.3;
      mat.envMapIntensity = 0.9;
    } else mat.envMapIntensity = 0.5;
    this.modelMaterials.push({ material: mat, base: mat.emissive.clone(), baseI: mat.emissiveIntensity });
    return mat;
  }

  // 首から下の服に血と泥の汚れを足す（顔には乗せない）
  static stain(mat, neckY, amount) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.neckY = { value: neckY }; sh.uniforms.stainA = { value: amount };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vBind; uniform float neckY, stainA;
float sh1(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
float sn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(sh1(i), sh1(i+vec3(1,0,0)), f.x), mix(sh1(i+vec3(0,1,0)), sh1(i+vec3(1,1,0)), f.x), f.y), mix(mix(sh1(i+vec3(0,0,1)), sh1(i+vec3(1,0,1)), f.x), mix(sh1(i+vec3(0,1,1)), sh1(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
{ float below = smoothstep(neckY + .01, neckY - .07, vBind.y);
  vec3 q = vBind * vec3(9., 6., 9.); float n = sn(q) * .55 + sn(q * 2.7) * .3 + sn(q * 7.) * .15;
  float drip = sn(vec3(vBind.x * 26., vBind.y * 3., vBind.z * 26.));
  float blood = smoothstep(.70 - stainA * .16, .76 - stainA * .13, n * .8 + drip * .22 + .1 * smoothstep(neckY - .5, neckY - .1, vBind.y)) * below;
  float dirt = smoothstep(.35, .8, sn(vBind * 14.) * .6 + sn(vBind * 40.) * .4) * below;
  diffuseColor.rgb *= 1. - dirt * .38; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .004, .004) * (.6 + n * .6), blood * .92); }`);
    };
    mat.needsUpdate = true;
  }

  // 元の3Dモデル（kesuji.glb）から「けすじーの頭部・顔」の3Dメッシュとテクスチャを抽出・キャッシュ
  static getKesujiHeadTemplate(gltfTemplate) {
    if (ZombieKesuji._cachedHeadData) {
      return ZombieKesuji._cachedHeadData;
    }

    let srcMesh = null;
    gltfTemplate.scene.traverse(child => {
      if (child.isMesh && child.geometry && !srcMesh) {
        srcMesh = child;
      }
    });

    if (!srcMesh) return null;

    const srcGeo = srcMesh.geometry;
    const posAttr = srcGeo.attributes.position;
    const normAttr = srcGeo.attributes.normal;
    const uvAttr = srcGeo.attributes.uv;
    const indexAttr = srcGeo.index;

    const positions = [];
    const normals = [];
    const uvs = [];
    const newIndices = [];
    const vertexMap = new Map();

    const addVertex = (oldIdx) => {
      if (vertexMap.has(oldIdx)) return vertexMap.get(oldIdx);
      const newIdx = positions.length / 3;
      vertexMap.set(oldIdx, newIdx);

      // 頭の中心（Y=1.525m）をローカル原点(0,0,0)にセンタリング
      positions.push(
        posAttr.getX(oldIdx),
        posAttr.getY(oldIdx) - 1.525,
        posAttr.getZ(oldIdx)
      );
      if (normAttr) {
        normals.push(normAttr.getX(oldIdx), normAttr.getY(oldIdx), normAttr.getZ(oldIdx));
      }
      if (uvAttr) {
        uvs.push(uvAttr.getX(oldIdx), uvAttr.getY(oldIdx));
      }
      return newIdx;
    };

    // 首〜頭頂部（Y >= 1.38m かつ |X| <= 0.145m）のポリゴンを抽出
    const yCut = 1.38;
    const xMax = 0.145;

    if (indexAttr) {
      const count = indexAttr.count;
      for (let i = 0; i < count; i += 3) {
        const i0 = indexAttr.getX(i);
        const i1 = indexAttr.getX(i + 1);
        const i2 = indexAttr.getX(i + 2);

        const y0 = posAttr.getY(i0), y1 = posAttr.getY(i1), y2 = posAttr.getY(i2);
        if (y0 >= yCut && y1 >= yCut && y2 >= yCut) {
          const x0 = Math.abs(posAttr.getX(i0));
          const x1 = Math.abs(posAttr.getX(i1));
          const x2 = Math.abs(posAttr.getX(i2));
          if (x0 <= xMax && x1 <= xMax && x2 <= xMax) {
            newIndices.push(addVertex(i0), addVertex(i1), addVertex(i2));
          }
        }
      }
    }

    const headGeo = new THREE.BufferGeometry();
    headGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (normals.length > 0) {
      headGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    }
    if (uvs.length > 0) {
      headGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    }
    headGeo.setIndex(newIndices);
    headGeo.computeBoundingSphere();

    ZombieKesuji._cachedHeadData = {
      geometry: headGeo,
      material: srcMesh.material
    };
    return ZombieKesuji._cachedHeadData;
  }

  // レトロホラー＆コラージュ風「けすじー3D生首ユニット」を生成
  createKesujiHeadNode(gltfTemplate, scale = 1.0, addCollar = true) {
    const group = new THREE.Group();
    const headData = ZombieKesuji.getKesujiHeadTemplate(gltfTemplate);

    if (headData) {
      const headMat = this.registerMaterial(headData.material.clone());
      const headMesh = new THREE.Mesh(headData.geometry, headMat);
      headMesh.castShadow = true;
      headMesh.receiveShadow = true;
      headMesh.frustumCulled = false;
      group.add(headMesh);
    } else {
      // フォールバック球体
      const fallbackMat = this.registerMaterial(new THREE.MeshStandardMaterial({ color: 0xcca890 }));
      group.add(new THREE.Mesh(Geo.sph(0.12, 8, 8), fallbackMat));
    }

    if (addCollar) {
      // ローポリの赤黒い肉塊・縫合リング（コラージュ接合部）
      const seamMat = this.registerMaterial(new THREE.MeshStandardMaterial({
        color: 0x661118,
        roughness: 0.75
      }));
      const collar = new THREE.Mesh(Geo.cyl(0.075, 0.105, 0.065, 7), seamMat);
      collar.position.set(0, -0.125, -0.01);
      group.add(collar);

      // 接合部の金属ボルト（フランケン・コラージュ感）
      const boltMat = this.registerMaterial(new THREE.MeshStandardMaterial({
        color: 0x88929a,
        metalness: 0.85,
        roughness: 0.3
      }));
      for (let a = 0; a < 4; a++) {
        const ang = (a * Math.PI) / 2 + 0.4;
        const bolt = new THREE.Mesh(Geo.box(0.025, 0.025, 0.045), boltMat);
        bolt.position.set(Math.sin(ang) * 0.09, -0.125, Math.cos(ang) * 0.09);
        bolt.rotation.y = ang;
        group.add(bolt);
      }
    }

    group.scale.set(scale, scale, scale);
    return group;
  }

  // 元の3Dモデル（kesuji.glb）から「腕と脚をなくした上半身＋頭部」を抽出（ステージ3キャタピラ機甲ボス用）
  static getKesujiUpperBodyTemplate(gltfTemplate) {
    if (ZombieKesuji._cachedUpperBodyData) {
      return ZombieKesuji._cachedUpperBodyData;
    }

    let srcMesh = null;
    gltfTemplate.scene.traverse(child => {
      if (child.isMesh && child.geometry && !srcMesh) {
        srcMesh = child;
      }
    });
    if (!srcMesh) return null;

    const srcGeo = srcMesh.geometry;
    const posAttr = srcGeo.attributes.position;
    const normAttr = srcGeo.attributes.normal;
    const uvAttr = srcGeo.attributes.uv;
    const indexAttr = srcGeo.index;

    const positions = [];
    const normals = [];
    const uvs = [];
    const newIndices = [];
    const vertexMap = new Map();

    // 腰（Y=0.78m）をローカル原点(0,0,0)に配置
    const yCut = 0.78;
    const xMax = 0.195; // 両腕（|X| > 0.195m）を切り落として胴体と頭部のみ抽出

    const addVertex = (oldIdx) => {
      if (vertexMap.has(oldIdx)) return vertexMap.get(oldIdx);
      const newIdx = positions.length / 3;
      vertexMap.set(oldIdx, newIdx);
      positions.push(
        posAttr.getX(oldIdx),
        posAttr.getY(oldIdx) - yCut,
        posAttr.getZ(oldIdx)
      );
      if (normAttr) {
        normals.push(normAttr.getX(oldIdx), normAttr.getY(oldIdx), normAttr.getZ(oldIdx));
      }
      if (uvAttr) {
        uvs.push(uvAttr.getX(oldIdx), uvAttr.getY(oldIdx));
      }
      return newIdx;
    };

    if (indexAttr) {
      const count = indexAttr.count;
      for (let i = 0; i < count; i += 3) {
        const i0 = indexAttr.getX(i);
        const i1 = indexAttr.getX(i + 1);
        const i2 = indexAttr.getX(i + 2);

        const y0 = posAttr.getY(i0), y1 = posAttr.getY(i1), y2 = posAttr.getY(i2);
        if (y0 >= yCut && y1 >= yCut && y2 >= yCut) {
          const x0 = Math.abs(posAttr.getX(i0));
          const x1 = Math.abs(posAttr.getX(i1));
          const x2 = Math.abs(posAttr.getX(i2));
          if (x0 <= xMax && x1 <= xMax && x2 <= xMax) {
            newIndices.push(addVertex(i0), addVertex(i1), addVertex(i2));
          }
        }
      }
    }

    const bodyGeo = new THREE.BufferGeometry();
    bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (normals.length > 0) {
      bodyGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    }
    if (uvs.length > 0) {
      bodyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    }
    bodyGeo.setIndex(newIndices);
    bodyGeo.computeBoundingSphere();

    ZombieKesuji._cachedUpperBodyData = {
      geometry: bodyGeo,
      material: srcMesh.material
    };
    return ZombieKesuji._cachedUpperBodyData;
  }

  load(gltfTemplate) {
    this.modelMaterials = [];

    // ステージ2＆ステージ3のコラージュクリーチャー（元の3Dモデルの顔＋ローポリ3Dボディのコラージュ）
    if (this.isCollageCreature) {
      if (this.type === 'cerberus') {
        this.buildCerberusModel(gltfTemplate);
      } else if (this.type === 'crow') {
        this.buildCrowModel(gltfTemplate);
      } else if (this.type === 'spider_boss') {
        this.buildSpiderBossModel(gltfTemplate);
      } else if (this.type === 'slime_cluster') {
        this.buildSlimeClusterModel(gltfTemplate);
      } else if (this.type === 'beam_walker') {
        this.buildBeamWalkerModel(gltfTemplate);
      } else if (this.type === 'mecha_boss') {
        this.buildMechaBossModel(gltfTemplate);
      } else if (this.type === 'snake_boss') {
        this.buildSnakeBossModel(gltfTemplate);
      }

      this.mesh.position.copy(this.position);
      if (this.type === 'crow') {
        this.mesh.position.y = this.flyHeight;
      }
      this.mesh.rotation.set(0, this.rotationY, 0);

      this.setupHitboxes();
      this.scene.add(this.mesh);
      return;
    }

    const cloneScene = THREE.SkeletonUtils
      ? THREE.SkeletonUtils.clone(gltfTemplate.scene)
      : gltfTemplate.scene.clone();
    this.mesh = cloneScene;
    this.mesh.position.copy(this.position);
    this.mesh.rotation.set(0, this.rotationY, 0);

    // マテリアルの個別クローン化＆発光状態の追跡（照準ハイライト・被弾フラッシュ用）
    this.mesh.traverse(child => {
      if (child.isMesh && child.material) {
        child.material = child.material.clone();
        this.registerMaterial(child.material);
      }
    });

    // 個体タイプ別の外見変化
    if (this.type === 'chimera') {
      this.mesh.scale.set(1.32, 1.35, 1.32);
      this.mesh.traverse(child => {
        if (child.isMesh && child.material) {
          child.material = child.material.clone();
          child.material.color.copy(Mats.C(0xb83232)).lerp(new THREE.Color(1, 1, 1), 0.25); // 禍々しい赤黒いキメラ
          child.material.roughness = 0.85;
          this.registerMaterial(child.material);
        }
      });
    } else if (this.type === 'clone') {
      this.mesh.traverse(child => {
        if (child.isMesh && child.material) {
          child.material = child.material.clone();
          child.material.color.copy(Mats.C(0x7a9aa8)).lerp(new THREE.Color(1, 1, 1), 0.25); // 培養クローンの青白い肌
          this.registerMaterial(child.material);
        }
      });
    }

    // 影の設定 ＆ フラスタムカリング無効化（Armatureの0.01スケールによるドアップ時のモデル消失を完全防止！）
    // ＆ ズボンと癒着している元の腕・肩ボーンの初期バインドポーズを記録
    this.hipsBone = null;
    this.hipsBindPos = null;
    this.mesh.traverse(child => {
      child.frustumCulled = false;
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        ZombieKesuji.stain(child.material, 1.38, { first: 0.75, chimera: 0.9, clone: 0.15 }[this.type] || 0.55);
      }
      if (child.isBone) {
        const n = child.name.toLowerCase();
        if (n === 'hips') {
          this.hipsBone = child;
          this.hipsBindPos = child.position.clone();
        }
        if (
          n.includes('arm') ||
          n.includes('shoulder') ||
          n.includes('hand') ||
          n.includes('spine')
        ) {
          this.lockedBones.push({
            bone: child,
            bindQuat: child.quaternion.clone(),
            bindPos: child.position.clone()
          });
        }
      }
    });

    // 頭の頂点（頭頂部）に「簡素な丸と棒」の多関節触手を装着！
    this.setupHeadTentacles();

    // 胴体・頭部・脚部の高精度ヒットボックスを作成（SkinnedMeshのRaycastすり抜けを完全解決！）
    this.setupHitboxes();


    // アニメーションミキサー
    this.mixer = new THREE.AnimationMixer(this.mesh);
    gltfTemplate.animations.forEach(clip => {
      this.actions[clip.name] = this.mixer.clipAction(clip);
    });

    // 初期アクション再生
    if (this.state === 'eating' || this.state === 'idle') {
      this.playAction('Armature|clip0|baselayer', 0.1);
    } else {
      this.playAction(this.getMoveAnimName(), 0.1);
    }

    this.scene.add(this.mesh);
  }

  // =========================================================
  // 新クリーチャー①：犬型のけすじーの顔が3つくっついたクリーチャー (cerberus)
  // =========================================================
  buildCerberusModel(gltfTemplate) {
    this.mesh = new THREE.Group();
    this.creatureBody = new THREE.Group();
    this.mesh.add(this.creatureBody);

    // レトロホラー・ローポリ質感（カクカクしたフラットシェーディング）
    const houndMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x381c19,
      roughness: 0.82
    }));
    const fleshMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x7d1922,
      roughness: 0.65
    }));
    const boneMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xc2b299,
      roughness: 0.5
    }));

    // 1. 犬型ローポリ胴体（胸郭＋腰部＋背骨の突起）
    const chestGeo = Geo.cyl(0.22, 0.28, 0.62, 6);
    chestGeo.rotateX(Math.PI / 2);
    const chest = new THREE.Mesh(chestGeo, houndMat);
    chest.position.set(0, 0.52, 0.16);
    chest.castShadow = true;
    this.creatureBody.add(chest);

    const waistGeo = Geo.cyl(0.16, 0.22, 0.52, 6);
    waistGeo.rotateX(Math.PI / 2);
    const waist = new THREE.Mesh(waistGeo, fleshMat);
    waist.position.set(0, 0.48, -0.32);
    waist.castShadow = true;
    this.creatureBody.add(waist);

    // 背中のローポリ骨棘（レトロポリゴン感）
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(Geo.cone(0.05, 0.16, 4), boneMat);
      spike.position.set(0, 0.74 - i * 0.02, 0.30 - i * 0.20);
      spike.rotation.x = -0.3;
      this.creatureBody.add(spike);
    }

    // 尻尾
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.52, -0.56);
    this.creatureBody.add(tailPivot);
    const tailMesh = new THREE.Mesh(Geo.cone(0.045, 0.38, 5), houndMat);
    tailMesh.rotation.x = -Math.PI * 0.65;
    tailMesh.position.set(0, 0.08, -0.16);
    tailPivot.add(tailMesh);
    this.dogTail = tailPivot;

    // 2. 四肢（前脚2本・後脚2本のローポリ多関節脚）
    const legConfigs = [
      { x: 0.21, z: 0.34, phase: 0 },
      { x: -0.21, z: 0.34, phase: Math.PI },
      { x: 0.19, z: -0.38, phase: Math.PI * 0.85 },
      { x: -0.19, z: -0.38, phase: Math.PI * 1.85 }
    ];
    this.dogLegs = legConfigs.map(cfg => {
      const legRoot = new THREE.Group();
      legRoot.position.set(cfg.x, 0.46, cfg.z);
      this.creatureBody.add(legRoot);

      const upper = new THREE.Mesh(Geo.cyl(0.068, 0.050, 0.26, 5), houndMat);
      upper.position.set(0, -0.12, 0);
      upper.castShadow = true;
      legRoot.add(upper);

      const lower = new THREE.Mesh(Geo.cyl(0.048, 0.035, 0.26, 5), fleshMat);
      lower.position.set(0, -0.32, 0.02);
      lower.castShadow = true;
      legRoot.add(lower);

      const paw = new THREE.Mesh(Geo.box(0.09, 0.06, 0.14), houndMat);
      paw.position.set(0, -0.44, 0.05);
      legRoot.add(paw);

      return { root: legRoot, phase: cfg.phase };
    });

    // 3. けすじーの3D顔が3つくっついた不気味な三つ首コラージュ！
    const neckCluster = new THREE.Mesh(Geo.cyl(0.24, 0.20, 0.22, 6), fleshMat);
    neckCluster.rotation.x = Math.PI / 3;
    neckCluster.position.set(0, 0.60, 0.44);
    this.creatureBody.add(neckCluster);

    const headDefs = [
      // 中央のけすじー顔（正面・やや高め）
      { pos: new THREE.Vector3(0, 0.78, 0.56), baseYaw: 0, basePitch: 0.08, baseRoll: 0, scale: 1.08, phase: 0 },
      // 左のけすじー顔（斜め左へ突き出し、首が傾いている）
      { pos: new THREE.Vector3(0.23, 0.64, 0.48), baseYaw: 0.46, basePitch: 0.15, baseRoll: -0.28, scale: 0.94, phase: 2.1 },
      // 右のけすじー顔（斜め右へ突き出し、逆方向に首が傾いている）
      { pos: new THREE.Vector3(-0.23, 0.64, 0.48), baseYaw: -0.46, basePitch: 0.15, baseRoll: 0.28, scale: 0.94, phase: 4.2 }
    ];

    this.collageHeads = headDefs.map(def => {
      const node = this.createKesujiHeadNode(gltfTemplate, def.scale, true);
      node.position.copy(def.pos);
      node.rotation.set(def.basePitch, def.baseYaw, def.baseRoll);
      this.creatureBody.add(node);
      return { node, def };
    });

    // 中央の頭頂部にもミニ触手を装着
    this.setupHeadTentacles(new THREE.Vector3(0, 0.95, 0.56), 0.72);
  }

  // =========================================================
  // 新クリーチャー②：顔がけすじーのカラス (crow)
  // =========================================================
  buildCrowModel(gltfTemplate) {
    this.mesh = new THREE.Group();
    this.creatureBody = new THREE.Group();
    this.mesh.add(this.creatureBody);

    const featherMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x15151c,
      roughness: 0.6,
      metalness: 0.25
    }));
    const wingMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x221a2e,
      roughness: 0.7,
      side: THREE.DoubleSide
    }));
    const clawMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x881111,
      roughness: 0.5
    }));

    // 1. ローポリの黒いカラス胴体
    const bodyGeo = Geo.lump(Geo.sph(0.19), 0.012);
    bodyGeo.scale(0.95, 0.9, 1.75);
    const bodyMesh = new THREE.Mesh(bodyGeo, featherMat);
    bodyMesh.position.set(0, 0, -0.05);
    bodyMesh.castShadow = true;
    this.creatureBody.add(bodyMesh);

    // 尾羽（ローポリ扇状プレート）
    const tailGeo = Geo.box(0.32, 0.03, 0.26);
    const tailMesh = new THREE.Mesh(tailGeo, wingMat);
    tailMesh.position.set(0, -0.02, -0.34);
    tailMesh.rotation.x = 0.2;
    this.creatureBody.add(tailMesh);

    // 鉤爪（下部に垂れ下がる赤い鳥足）
    [-0.08, 0.08].forEach(x => {
      const claw = new THREE.Mesh(Geo.cone(0.035, 0.16, 4), clawMat);
      claw.position.set(x, -0.18, -0.04);
      claw.rotation.x = 0.35;
      this.creatureBody.add(claw);
    });

    // 2. 左右の羽ばたくローポリ翼（三角形ポリゴン翼）
    const createWing = (isLeft) => {
      const sign = isLeft ? 1 : -1;
      const pivot = new THREE.Group();
      pivot.position.set(sign * 0.14, 0.04, 0.02);
      this.creatureBody.add(pivot);

      const innerWing = new THREE.Mesh(Geo.box(0.38, 0.025, 0.26), wingMat);
      innerWing.position.set(sign * 0.18, 0, 0);
      innerWing.rotation.y = sign * -0.15;
      innerWing.castShadow = true;
      pivot.add(innerWing);

      const outerTip = new THREE.Mesh(Geo.cone(0.14, 0.34, 4), featherMat);
      outerTip.scale.set(0.2, 1, 1.05);
      outerTip.rotation.z = sign * -Math.PI / 2;
      outerTip.position.set(sign * 0.48, 0, -0.04);
      pivot.add(outerTip);

      return pivot;
    };

    this.leftWing = createWing(true);
    this.rightWing = createWing(false);

    // 3. カラスの頭部に「けすじーの3D顔」をコラージュ接合！（鳥の体に人間の生首の強烈な違和感）
    const kesujiHead = this.createKesujiHeadNode(gltfTemplate, 0.96, true);
    kesujiHead.position.set(0, 0.09, 0.24);
    kesujiHead.rotation.x = 0.12;
    this.creatureBody.add(kesujiHead);
    this.collageHeads = [{ node: kesujiHead, def: { baseYaw: 0, basePitch: 0.12, baseRoll: 0, phase: 0 } }];
  }

  // =========================================================
  // 新クリーチャー③：顔がけすじーの巨大クモのボス (spider_boss)
  // =========================================================
  buildSpiderBossModel(gltfTemplate) {
    this.mesh = new THREE.Group();
    this.creatureBody = new THREE.Group();
    this.mesh.add(this.creatureBody);

    const chitinMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x261715,
      roughness: 0.72,
      metalness: 0.2
    }));
    const abdomenMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x3b1216,
      roughness: 0.78
    }));
    const legMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x1e1110,
      roughness: 0.65,
      metalness: 0.25
    }));
    const pustuleMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xff3300,
      emissive: 0xcc1100,
      emissiveIntensity: 0.65,
      roughness: 0.3
    }));

    // 1. 頭胸部（巨大ローポリ甲殻）
    const thoraxGeo = Geo.cyl(0.62, 0.76, 0.64, 7);
    const thorax = new THREE.Mesh(thoraxGeo, chitinMat);
    thorax.position.set(0, 0.78, 0.12);
    thorax.castShadow = true;
    this.creatureBody.add(thorax);

    // 2. 巨大腹部（後方の膨れ上がったローポリ毒袋＋発光する赤い肉瘤）
    const abdGroup = new THREE.Group();
    abdGroup.position.set(0, 0.96, -0.92);
    this.creatureBody.add(abdGroup);
    this.spiderAbdomen = abdGroup;

    const abdGeo = Geo.lump(Geo.sph(0.82), 0.035);
    abdGeo.scale(1.05, 0.85, 1.32);
    const abdMesh = new THREE.Mesh(abdGeo, abdomenMat);
    abdMesh.castShadow = true;
    abdGroup.add(abdMesh);

    // 背中の不気味な発光腫瘍コア
    const pustuleOffsets = [
      [0, 0.66, 0.1], [0.42, 0.50, -0.15], [-0.42, 0.50, -0.15],
      [0.28, 0.56, 0.45], [-0.28, 0.56, 0.45], [0, 0.48, -0.65]
    ];
    pustuleOffsets.forEach(([px, py, pz]) => {
      const p = new THREE.Mesh(Geo.sph(0.15, 6, 5), pustuleMat);
      p.position.set(px, py, pz);
      abdGroup.add(p);
    });

    // 3. 8本の巨大なローポリ多関節クモ脚（左右4本ずつ蠢く！）
    this.spiderLegs = [];
    const zOffsets = [0.48, 0.18, -0.14, -0.46];
    const yawAngles = [0.52, 0.18, -0.20, -0.58];

    [-1, 1].forEach(side => {
      zOffsets.forEach((zOff, idx) => {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.58, 0.72, zOff);
        legPivot.rotation.y = side * yawAngles[idx];
        this.creatureBody.add(legPivot);

        // 第1節：斜め上外측へ大きく張り出す大腿節
        const femurGeo = Geo.cyl(0.085, 0.065, 0.95, 5);
        femurGeo.translate(0, 0.475, 0);
        const femur = new THREE.Mesh(femurGeo, legMat);
        femur.rotation.z = -side * 1.05;
        femur.castShadow = true;
        legPivot.add(femur);

        // 関節の赤い節球
        const knee = new THREE.Mesh(Geo.sph(0.09, 6, 5), abdomenMat);
        knee.position.set(side * 0.82, 0.46, 0);
        legPivot.add(knee);

        // 第2節：膝から地面へ鋭く突き刺さる脛節・跗節
        const tibiaGeo = Geo.cone(0.075, 1.32, 5);
        tibiaGeo.rotateX(Math.PI);
        tibiaGeo.translate(0, -0.66, 0);
        const tibia = new THREE.Mesh(tibiaGeo, legMat);
        tibia.position.set(side * 0.82, 0.46, 0);
        tibia.rotation.z = side * 0.28;
        tibia.castShadow = true;
        legPivot.add(tibia);

        const phase = (idx % 2 === 0 ? 0 : Math.PI) + (side > 0 ? 0 : Math.PI * 0.5);
        this.spiderLegs.push({
          pivot: legPivot,
          side,
          baseYaw: side * yawAngles[idx],
          phase
        });
      });
    });

    // 4. 左右の巨大な鋏角（キバ）
    [-0.38, 0.38].forEach((x, i) => {
      const fangPivot = new THREE.Group();
      fangPivot.position.set(x, 0.68, 0.72);
      this.creatureBody.add(fangPivot);

      const fang = new THREE.Mesh(Geo.cone(0.11, 0.46, 5), chitinMat);
      fang.rotation.x = Math.PI * 0.62;
      fang.rotation.z = (i === 0 ? -0.25 : 0.25);
      fang.position.set(0, -0.06, 0.18);
      fangPivot.add(fang);
      this.spiderFangs.push({ pivot: fangPivot, side: i === 0 ? -1 : 1 });
    });

    // 5. クモの正面に「超巨大けすじー3D顔（2.45倍スケール！）」をド迫力コラージュ接合！
    const giantHead = this.createKesujiHeadNode(gltfTemplate, 2.45, true);
    giantHead.position.set(0, 1.12, 0.78);
    giantHead.rotation.x = 0.08;
    this.creatureBody.add(giantHead);
    this.collageHeads = [{ node: giantHead, def: { baseYaw: 0, basePitch: 0.08, baseRoll: 0, phase: 0 } }];

    // 巨大けすじー頭の頂点に巨大な多関節触手クラウンを装着！
    this.setupHeadTentacles(new THREE.Vector3(0, 1.54, 0.80), 1.45);
  }

  // =========================================================
  // 新クリーチャー④（ステージ3）：
  // けすじーの小さい頭部を何個も合体させた不定形で照準が定めにくい伸縮スライムモンスター (slime_cluster)
  // =========================================================
  buildSlimeClusterModel(gltfTemplate) {
    this.mesh = new THREE.Group();
    this.creatureBody = new THREE.Group();
    this.mesh.add(this.creatureBody);

    this.slimeMassGroup = new THREE.Group();
    this.slimeMassGroup.position.set(0, 0.72, 0);
    this.creatureBody.add(this.slimeMassGroup);

    // 不気味な半透明バイオ粘液マテリアル（ローポリ・フラットシェーディング）
    const slimeGreenMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x269955,
      emissive: 0x0b3d1e,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.82
    }));
    const slimeFleshMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x7a1c42,
      emissive: 0x33081a,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      transparent: true,
      opacity: 0.86
    }));

    // 1. 不定形に伸縮・拍動する7個のローポリ粘液塊（ローブ）
    const lobeDefs = [
      { pos: new THREE.Vector3(0, 0.0, 0), r: 0.38, mat: slimeGreenMat, phase: 0 },
      { pos: new THREE.Vector3(0.24, 0.18, 0.14), r: 0.28, mat: slimeFleshMat, phase: 1.1 },
      { pos: new THREE.Vector3(-0.26, 0.12, 0.16), r: 0.27, mat: slimeGreenMat, phase: 2.2 },
      { pos: new THREE.Vector3(0.16, -0.22, 0.20), r: 0.29, mat: slimeGreenMat, phase: 3.3 },
      { pos: new THREE.Vector3(-0.18, -0.25, -0.14), r: 0.30, mat: slimeFleshMat, phase: 4.4 },
      { pos: new THREE.Vector3(0, 0.34, -0.06), r: 0.26, mat: slimeGreenMat, phase: 5.5 },
      { pos: new THREE.Vector3(0, -0.34, 0.08), r: 0.34, mat: slimeFleshMat, phase: 6.2 }
    ];

    this.slimeLobes = lobeDefs.map(def => {
      const geo = Geo.ico(def.r, 1);
      const lobe = new THREE.Mesh(geo, def.mat);
      lobe.position.copy(def.pos);
      lobe.castShadow = true;
      this.slimeMassGroup.add(lobe);
      return { mesh: lobe, basePos: def.pos.clone(), phase: def.phase };
    });

    // 2. 小さいけすじーの3D頭部を8個も不規則に合体接合！
    const miniHeadDefs = [
      { pos: new THREE.Vector3(0.0, 0.38, 0.22), yaw: 0.0, pitch: 0.05, roll: 0.08, scale: 0.72, phase: 0.0 },
      { pos: new THREE.Vector3(0.28, 0.22, 0.26), yaw: 0.42, pitch: -0.12, roll: -0.32, scale: 0.62, phase: 0.9 },
      { pos: new THREE.Vector3(-0.28, 0.18, 0.25), yaw: -0.45, pitch: 0.18, roll: 0.36, scale: 0.64, phase: 1.8 },
      { pos: new THREE.Vector3(0.18, -0.14, 0.32), yaw: 0.25, pitch: 0.28, roll: 0.22, scale: 0.56, phase: 2.7 },
      { pos: new THREE.Vector3(-0.20, -0.18, 0.30), yaw: -0.28, pitch: 0.24, roll: -0.25, scale: 0.58, phase: 3.6 },
      { pos: new THREE.Vector3(0.34, -0.04, -0.05), yaw: 1.15, pitch: 0.08, roll: -0.40, scale: 0.54, phase: 4.5 },
      { pos: new THREE.Vector3(-0.34, 0.02, -0.06), yaw: -1.15, pitch: -0.10, roll: 0.38, scale: 0.55, phase: 5.4 },
      { pos: new THREE.Vector3(0.0, 0.06, 0.35), yaw: 0.05, pitch: -0.15, roll: -0.12, scale: 0.76, phase: 6.1 }
    ];

    this.collageHeads = miniHeadDefs.map(def => {
      const node = this.createKesujiHeadNode(gltfTemplate, def.scale, true);
      node.position.copy(def.pos);
      node.rotation.set(def.pitch, def.yaw, def.roll);
      this.slimeMassGroup.add(node);
      return {
        node,
        basePos: def.pos.clone(),
        def: { baseYaw: def.yaw, basePitch: def.pitch, baseRoll: def.roll, phase: def.phase }
      };
    });
  }

  // =========================================================
  // 新クリーチャー⑤（ステージ3）：
  // 巨大なけすじーの顔に小さなローポリの足がついていて、目から触手が出てビームを照射してくる敵 (beam_walker)
  // =========================================================
  buildBeamWalkerModel(gltfTemplate) {
    this.mesh = new THREE.Group();
    this.creatureBody = new THREE.Group();
    this.mesh.add(this.creatureBody);

    const legMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x3b2328,
      roughness: 0.7
    }));
    const shoeMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x1a1c20,
      metalness: 0.4,
      roughness: 0.6
    }));
    const tentacleMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xaa1844,
      emissive: 0x440518,
      emissiveIntensity: 0.4,
      roughness: 0.4
    }));
    const emitterMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xff1166,
      emissive: 0xff0044,
      emissiveIntensity: 0.9,
      roughness: 0.2
    }));

    // 1. 胴体なし！ 巨大なけすじーの3D顔（2.75倍スケール）がそのまま本体！
    const giantFace = this.createKesujiHeadNode(gltfTemplate, 2.75, true);
    giantFace.position.set(0, 0.86, 0.04);
    this.creatureBody.add(giantFace);
    this.collageHeads = [{
      node: giantFace,
      basePos: new THREE.Vector3(0, 0.86, 0.04),
      def: { baseYaw: 0, basePitch: 0, baseRoll: 0, phase: 0 }
    }];

    // 2. 巨大な顎の下にちょこんと生えた「小さなローポリの二足」（シュール＆不気味な高速トコトコ歩行）
    this.tinyLegs = [-0.21, 0.21].map((x, idx) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(x, 0.44, 0.02);
      this.creatureBody.add(legPivot);

      const thigh = new THREE.Mesh(Geo.cyl(0.06, 0.048, 0.22, 5), legMat);
      thigh.position.set(0, -0.11, 0);
      thigh.castShadow = true;
      legPivot.add(thigh);

      const shin = new THREE.Mesh(Geo.cyl(0.045, 0.036, 0.20, 5), legMat);
      shin.position.set(0, -0.28, 0.02);
      shin.castShadow = true;
      legPivot.add(shin);

      const shoe = new THREE.Mesh(Geo.box(0.11, 0.07, 0.18), shoeMat);
      shoe.position.set(0, -0.40, 0.05);
      legPivot.add(shoe);

      return { root: legPivot, phase: idx === 0 ? 0 : Math.PI };
    });

    // 3. 両目（左右の眼窩）から前方へウネウネと飛び出す「目玉触手」× 2本！
    // 巨大けすじー顔の両目の座標（Y=0.92m, X=±0.17m, Z=0.33m）
    this.eyeTentacles = [-0.17, 0.17].map((eyeX, idx) => {
      const eyeRoot = new THREE.Group();
      eyeRoot.position.set(eyeX, 0.92, 0.33);
      this.creatureBody.add(eyeRoot);

      // 眼窩の肉塊ベース
      const socketBall = new THREE.Mesh(Geo.sph(0.065, 6, 6), tentacleMat);
      eyeRoot.add(socketBall);

      // 第1節（前方＋Zへ伸びる棒）
      const seg1 = new THREE.Group();
      eyeRoot.add(seg1);
      const bar1Geo = Geo.cyl(0.032, 0.045, 0.26, 6);
      bar1Geo.rotateX(Math.PI / 2);
      const bar1 = new THREE.Mesh(bar1Geo, tentacleMat);
      bar1.position.set(0, 0, 0.13);
      seg1.add(bar1);

      // 第2節
      const seg2 = new THREE.Group();
      seg2.position.set(0, 0, 0.26);
      seg1.add(seg2);
      const joint2 = new THREE.Mesh(Geo.sph(0.038, 6, 6), tentacleMat);
      seg2.add(joint2);
      const bar2Geo = Geo.cyl(0.024, 0.032, 0.24, 6);
      bar2Geo.rotateX(Math.PI / 2);
      const bar2 = new THREE.Mesh(bar2Geo, tentacleMat);
      bar2.position.set(0, 0, 0.12);
      seg2.add(bar2);

      // 第3節（先端の怪光線レンズ球）
      const seg3 = new THREE.Group();
      seg3.position.set(0, 0, 0.24);
      seg2.add(seg3);
      const emitterOrb = new THREE.Mesh(Geo.sph(0.058, 7, 7), emitterMat);
      seg3.add(emitterOrb);

      return {
        eyeRoot,
        seg1,
        seg2,
        seg3,
        emitterOrb,
        side: idx === 0 ? -1 : 1,
        phase: idx * 1.8
      };
    });

    // 4. 目玉触手の先端から照射される2条の怪光線レーザービーム！
    this.beamGroup = new THREE.Group();
    this.beamGroup.visible = false;
    this.creatureBody.add(this.beamGroup);

    const beamLen = 9.0;
    const coreBeamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(7, 4, 5),
      transparent: true,
      opacity: 0.95
    });
    const outerBeamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.2, 0.05, 0.5),
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    [-0.17, 0.17].forEach(eyeX => {
      const coreGeo = Geo.cyl(0.028, 0.028, beamLen, 6);
      coreGeo.rotateX(Math.PI / 2);
      const coreMesh = new THREE.Mesh(coreGeo, coreBeamMat);
      coreMesh.position.set(eyeX, 0.90, 0.82 + beamLen / 2);
      this.beamGroup.add(coreMesh);

      const outerGeo = Geo.cyl(0.085, 0.11, beamLen, 6);
      outerGeo.rotateX(Math.PI / 2);
      const outerMesh = new THREE.Mesh(outerGeo, outerBeamMat);
      outerMesh.position.set(eyeX, 0.90, 0.82 + beamLen / 2);
      this.beamGroup.add(outerMesh);
    });
  }

  // =========================================================
  // 新クリーチャー⑥（ステージ3最終ボス）：
  // 1面の巨大けすじーにローポリの機械の巨大な腕と、足をなくしキャタピラをつけたボス (mecha_boss)
  // =========================================================
  buildMechaBossModel(gltfTemplate) {
    this.mesh = new THREE.Group();
    this.creatureBody = new THREE.Group();
    this.mesh.add(this.creatureBody);

    const armorMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x2b333a,
      metalness: 0.78,
      roughness: 0.35
    }));
    const darkSteelMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x181c20,
      metalness: 0.85,
      roughness: 0.4
    }));
    const hazardMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xd99b16,
      metalness: 0.45,
      roughness: 0.4
    }));
    const coreGlowMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xff2200,
      emissive: 0xcc1100,
      emissiveIntensity: 0.85,
      roughness: 0.2
    }));
    const fleshSeamMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x7a151b,
      roughness: 0.7
    }));

    // 1. 脚をなくした下半身：重装甲ローポリ・キャタピラ戦車ユニット！
    const chassisGroup = new THREE.Group();
    this.creatureBody.add(chassisGroup);

    // 中央装甲ハル（車体）
    const hullMesh = new THREE.Mesh(Geo.box(1.18, 0.56, 1.55), armorMat);
    hullMesh.position.set(0, 0.52, 0.0);
    hullMesh.castShadow = true;
    chassisGroup.add(hullMesh);

    // 車体正面のドーザーブレード（黄色警戒塗装バンパー）＆赤色動力炉コア
    const bladeMesh = new THREE.Mesh(Geo.box(1.42, 0.28, 0.22), hazardMat);
    bladeMesh.position.set(0, 0.34, 0.84);
    bladeMesh.rotation.x = 0.22;
    chassisGroup.add(bladeMesh);

    const reactorCore = new THREE.Mesh(Geo.hcyl(0.22, 0.22, 0.14, 8), coreGlowMat);
    reactorCore.rotation.x = Math.PI / 2;
    reactorCore.position.set(0, 0.58, 0.76);
    chassisGroup.add(reactorCore);

    // 左右の大型ローポリ・キャタピラ（無限軌道）ユニット
    this.mechaWheels = [];
    this.mechaTreads = [];
    [-0.74, 0.74].forEach(trackX => {
      const trackGroup = new THREE.Group();
      trackGroup.position.set(trackX, 0.42, 0);
      chassisGroup.add(trackGroup);

      // キャタピラ外枠フレーム
      const trackBelt = new THREE.Mesh(Geo.box(0.36, 0.58, 1.86), darkSteelMat);
      trackBelt.castShadow = true;
      trackGroup.add(trackBelt);

      // 側面装甲カバー
      const sideGuard = new THREE.Mesh(Geo.box(0.40, 0.24, 1.68), armorMat);
      sideGuard.position.set(0, 0.12, 0);
      trackGroup.add(sideGuard);

      // 4個の転輪（ホイール）
      [-0.66, -0.22, 0.22, 0.66].forEach(wz => {
        const wheel = new THREE.Mesh(Geo.hcyl(0.24, 0.24, 0.42, 6), hazardMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(0, -0.06, wz);
        trackGroup.add(wheel);
        this.mechaWheels.push(wheel);
      });

      // キャタピラ履帯プレート（回転アニメーション用）
      for (let t = 0; t < 6; t++) {
        const plate = new THREE.Mesh(Geo.box(0.38, 0.08, 0.18), hazardMat);
        const zPos = -0.75 + t * 0.30;
        plate.position.set(0, 0.28, zPos);
        trackGroup.add(plate);
        this.mechaTreads.push({ mesh: plate, baseIdx: t });
      }
    });

    // 生体胴体と機械車体のグロテスクな肉塊＆金属リング接合部
    const bioCollar = new THREE.Mesh(Geo.cyl(0.52, 0.62, 0.26, 8), fleshSeamMat);
    bioCollar.position.set(0, 0.86, 0.02);
    chassisGroup.add(bioCollar);

    // 2. ステージ1の巨大けすじー（腕と脚を切り落とした上半身＋頭部 2.15倍スケール）を接合！
    const upperData = ZombieKesuji.getKesujiUpperBodyTemplate(gltfTemplate);
    this.bossTorsoGroup = new THREE.Group();
    this.bossTorsoGroup.position.set(0, 0.92, 0.02);
    this.creatureBody.add(this.bossTorsoGroup);

    if (upperData) {
      const upperMat = this.registerMaterial(upperData.material.clone());
      // 1面の巨大けすじー（chimera）特有の禍々しい赤黒い変異トーンを帯びさせる
      upperMat.color.copy(Mats.C(0xc85555)).lerp(new THREE.Color(1, 1, 1), 0.25);
      ZombieKesuji.stain(upperMat, 0.60, 0.8);
      const upperMesh = new THREE.Mesh(upperData.geometry, upperMat);
      upperMesh.scale.set(2.15, 2.15, 2.15);
      upperMesh.castShadow = true;
      upperMesh.receiveShadow = true;
      upperMesh.frustumCulled = false;
      this.bossTorsoGroup.add(upperMesh);
    } else {
      const fallback = this.createKesujiHeadNode(gltfTemplate, 2.2, true);
      fallback.position.set(0, 1.2, 0);
      this.bossTorsoGroup.add(fallback);
    }

    // 3. 両肩にボルト接合された「ローポリの機械の巨大な腕」× 2本！
    this.mechaArms = [];
    this.mechaClaws = [];
    [-1, 1].forEach(side => {
      // 肩の重機アーマージョイント
      const shoulderPivot = new THREE.Group();
      shoulderPivot.position.set(side * 0.56, 2.12, 0.04);
      this.creatureBody.add(shoulderPivot);

      const pauldron = new THREE.Mesh(Geo.box(0.52, 0.46, 0.54), armorMat);
      pauldron.position.set(side * 0.16, 0.06, 0);
      pauldron.castShadow = true;
      shoulderPivot.add(pauldron);

      const hazardStripe = new THREE.Mesh(Geo.box(0.54, 0.12, 0.56), hazardMat);
      hazardStripe.position.set(side * 0.16, 0.16, 0);
      shoulderPivot.add(hazardStripe);

      // 上腕（油圧シリンダー付きの鉄骨アーム）
      const upperArm = new THREE.Mesh(Geo.hcyl(0.18, 0.22, 0.82, 6), darkSteelMat);
      upperArm.position.set(side * 0.34, -0.38, 0.12);
      upperArm.rotation.z = -side * 0.28;
      upperArm.rotation.x = 0.35;
      upperArm.castShadow = true;
      shoulderPivot.add(upperArm);

      // 肘関節＆巨大な機械前腕（前方へ突き出す重機クラッシャー）
      const elbowPivot = new THREE.Group();
      elbowPivot.position.set(side * 0.46, -0.72, 0.32);
      shoulderPivot.add(elbowPivot);

      const elbowBall = new THREE.Mesh(Geo.sph(0.22, 6, 6), hazardMat);
      elbowPivot.add(elbowBall);

      const forearmGeo = Geo.box(0.38, 0.42, 0.96);
      const forearm = new THREE.Mesh(forearmGeo, armorMat);
      forearm.position.set(0, -0.06, 0.48);
      forearm.castShadow = true;
      elbowPivot.add(forearm);

      // 油圧ピストンロッド
      const piston = new THREE.Mesh(Geo.hcyl(0.07, 0.07, 0.78, 6), coreGlowMat);
      piston.rotation.x = Math.PI / 2;
      piston.position.set(side * 0.14, 0.16, 0.44);
      elbowPivot.add(piston);

      // 先端の巨大ローポリ鉄爪（上下に開閉するクラッシャークロー）
      const upperClaw = new THREE.Mesh(Geo.cone(0.16, 0.52, 4), hazardMat);
      upperClaw.rotation.x = Math.PI * 0.58;
      upperClaw.position.set(0, 0.12, 1.08);
      elbowPivot.add(upperClaw);

      const lowerClaw = new THREE.Mesh(Geo.cone(0.16, 0.52, 4), darkSteelMat);
      lowerClaw.rotation.x = Math.PI * 0.42;
      lowerClaw.position.set(0, -0.18, 1.08);
      elbowPivot.add(lowerClaw);

      this.mechaArms.push({ shoulderPivot, elbowPivot, side });
      this.mechaClaws.push({ upperClaw, lowerClaw, side });
    });

    // 4. 1面の巨大けすじーの頭頂部に巨大触手クラウンを装着！
    this.setupHeadTentacles(new THREE.Vector3(0, 2.86, 0.04), 1.65);
  }

  // =========================================================
  // 新クリーチャー⑦（ステージ5真最終ボス）：
  // ゾンビけすじーが縦に複数体連結してできた「蛇けすじー (snake_boss)」
  // =========================================================
  buildSnakeBossModel(gltfTemplate) {
    this.mesh = new THREE.Group();
    this.creatureBody = new THREE.Group();
    this.mesh.add(this.creatureBody);

    const spineMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x6b1420,
      roughness: 0.65
    }));
    const scaleFleshMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x3a5828,
      emissive: 0x112208,
      emissiveIntensity: 0.35,
      roughness: 0.55
    }));
    const venomFangMat = this.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xccff44,
      emissive: 0x55aa00,
      emissiveIntensity: 0.7,
      roughness: 0.25
    }));

    const upperData = ZombieKesuji.getKesujiUpperBodyTemplate(gltfTemplate);

    // 縦方向（S字タワー状：第0〜4節）＋ 地を這う大蛇の尻尾（第5〜7節）の計8体のゾンビけすじーを連結！
    const segDefs = [
      // 第0節：最上段・大蛇のメイン頭部となる巨大ゾンビけすじー（丸呑み用の大顎＆毒牙付き）
      { y: 3.15, z: 0.62, scale: 1.75, pitch: 0.28, isHeadApex: true, isTail: false },
      // 第1〜4節：縦に連結されたゾンビけすじーの胴体＆顔タワー
      { y: 2.50, z: 0.38, scale: 1.52, pitch: 0.16, isHeadApex: false, isTail: false },
      { y: 1.85, z: 0.14, scale: 1.42, pitch: 0.06, isHeadApex: false, isTail: false },
      { y: 1.22, z: -0.06, scale: 1.38, pitch: -0.04, isHeadApex: false, isTail: false },
      { y: 0.62, z: -0.25, scale: 1.35, pitch: -0.10, isHeadApex: false, isTail: false },
      // 第5〜7節：後方へ長くうねる連結けすじーの蛇腹＆尻尾
      { y: 0.42, z: -0.95, scale: 1.24, pitch: 0.55, isHeadApex: false, isTail: true },
      { y: 0.36, z: -1.75, scale: 1.10, pitch: 0.72, isHeadApex: false, isTail: true },
      { y: 0.30, z: -2.55, scale: 0.94, pitch: 0.85, isHeadApex: false, isTail: true }
    ];

    this.snakeSegments = [];
    this.collageHeads = [];

    segDefs.forEach((def, idx) => {
      const segPivot = new THREE.Group();
      segPivot.position.set(0, def.y, def.z);
      this.creatureBody.add(segPivot);

      // 連結部のグロテスクな脊椎＆蛇鱗リング
      const ring = new THREE.Mesh(
        Geo.cyl(0.21 * def.scale, 0.25 * def.scale, 0.40 * def.scale, 8),
        idx % 2 === 0 ? spineMat : scaleFleshMat
      );
      ring.position.set(0, -0.02 * def.scale, -0.1 * def.scale);
      ring.castShadow = true;
      segPivot.add(ring);

      // ゾンビけすじーの上半身＋頭部をそのまま各節に連結！
      if (upperData) {
        const uMat = this.registerMaterial(upperData.material.clone());
        // 蛇変異の毒々しい緑褐色の色調をブレンド
        uMat.color.copy(Mats.C(idx === 0 ? 0xb8d890 : (idx % 2 === 0 ? 0x98c282 : 0xc09090)));
        ZombieKesuji.stain(uMat, 0.60, 0.8);
        const uMesh = new THREE.Mesh(upperData.geometry, uMat);
        uMesh.scale.set(def.scale, def.scale, def.scale);
        uMesh.rotation.x = def.pitch + (def.isHeadApex ? 0 : def.isTail ? 0.25 : 0.42);
        if (def.isHeadApex) this.snakeApexMesh = uMesh;
        uMesh.position.z = def.isHeadApex ? 0 : 0.06 * def.scale;
        uMesh.castShadow = true;
        uMesh.frustumCulled = false;
        segPivot.add(uMesh);
      } else {
        const hNode = this.createKesujiHeadNode(gltfTemplate, def.scale * 1.1, true);
        hNode.position.set(0, 0.35 * def.scale, 0.08);
        segPivot.add(hNode);
      }

      // 各節の側面からもがき苦しむように突き出たローポリのゾンビ腕（縦連結の異形感を強調）
      const mkArm = (sd) => {
        const k = def.scale, arm = new THREE.Mesh(Geo.cyl(0.036 * k, 0.05 * k, 0.34 * k), spineMat);
        const elbow = new THREE.Group(); elbow.position.y = 0.16 * k; elbow.rotation.set(1.15, 0, sd * 0.35); arm.add(elbow);
        elbow.add(new THREE.Mesh(Geo.sph(0.04 * k), spineMat));
        const fore = new THREE.Mesh(Geo.cyl(0.022 * k, 0.036 * k, 0.3 * k), spineMat); fore.position.y = 0.15 * k; elbow.add(fore);
        for (let i = -1; i <= 1; i++) { const c = new THREE.Mesh(Geo.cone(0.012 * k, 0.12 * k, 5), scaleFleshMat); c.position.set(i * 0.022 * k, 0.34 * k, 0); c.rotation.set(0.35, 0, -i * 0.3); elbow.add(c); }
        arm.position.set(sd * 0.3 * k, 0.25 * k, 0.12 * k); arm.rotation.set(0.5, 0, -sd * 0.95); arm.traverse(o => { o.castShadow = true; });
        segPivot.add(arm); return arm;
      };
      const armL = mkArm(-1), armR = mkArm(1);

      // 最上段（第0節）：丸呑み＆毒液噴射用の巨大蛇顎・毒牙・二股の蛇舌を追加
      if (def.isHeadApex) {
        const jawGroup = new THREE.Group();
        jawGroup.position.set(0, 0.82, 0.24);
        segPivot.add(jawGroup);

        // 上顎の2本の猛毒牙
        [-0.16, 0.16].forEach(fx => {
          const fang = new THREE.Mesh(Geo.cone(0.065, 0.34, 5), venomFangMat);
          fang.rotation.x = Math.PI * 0.88;
          fang.position.set(fx, 0.12, 0.18);
          jawGroup.add(fang);
        });

        // 開閉する下顎＆二股の赤い蛇舌
        this.snakeJaw = new THREE.Group();
        this.snakeJaw.position.set(0, -0.06, 0.02);
        jawGroup.add(this.snakeJaw);

        const lowerJawMesh = new THREE.Mesh(Geo.box(0.42, 0.12, 0.38), spineMat);
        lowerJawMesh.position.set(0, -0.06, 0.14);
        this.snakeJaw.add(lowerJawMesh);

        const tongue = new THREE.Mesh(
          Geo.box(0.08, 0.025, 0.56),
          new THREE.MeshBasicMaterial({ color: 0xff1144 })
        );
        tongue.position.set(0, -0.01, 0.38);
        this.snakeJaw.add(tongue);
      }

      // 最末端（第7節）：尻尾攻撃で振り回す毒針ラトル（ガラガラヘビ尾）
      if (idx === segDefs.length - 1) {
        const stinger = new THREE.Mesh(Geo.cone(0.24, 0.95, 6), venomFangMat);
        stinger.rotation.x = -Math.PI / 2;
        stinger.position.set(0, 0.12, -0.55);
        segPivot.add(stinger);
      }

      this.snakeSegments.push({
        pivot: segPivot,
        baseX: 0,
        baseY: def.y,
        baseZ: def.z,
        basePitch: def.pitch,
        isTail: def.isTail,
        armL,
        armR,
        idx
      });
    });

    // 最上段けすじー頭頂部に巨大触手クラウンを装着
    this.setupHeadTentacles(new THREE.Vector3(0, 4.55, 0.65), 1.75);
    if (this.snakeApexMesh) {
      // 頭頂の頂点に直接取り付け、頭の動きに追従させる
      const P = this.snakeApexMesh.geometry.attributes.position, top = new THREE.Vector3(0, -1e9, 0);
      for (let i = 0; i < P.count; i++) if (P.getY(i) > top.y) top.fromBufferAttribute(P, i);
      this.snakeApexMesh.add(this.tentacleCrown);
      this.tentacleCrown.position.set(0, top.y - 0.03, top.z);
      this.tentacleCrown.scale.setScalar(1);
    }

    // 無敵待機行動中（snake_coil_wait）に輝く黄金・紫の無敵バリアオーラ
    const auraGeo = Geo.cyl(1.35, 1.55, 4.4, 16, 1, true);
    const auraMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.6, 0.7, 0.08),
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.snakeAuraMesh = new THREE.Mesh(auraGeo, auraMat);
    this.snakeAuraMesh.position.set(0, 2.2, 0.1);
    this.snakeAuraMesh.visible = false;
    this.mesh.add(this.snakeAuraMesh);

    // 丸呑み即死攻撃の直線突進予告ライン（床に伸びる赤い危険地帯帯）
    this.swallowWarningGroup = new THREE.Group();
    this.swallowWarningGroup.visible = false;
    this.scene.add(this.swallowWarningGroup);

    const warnLen = 18.0;
    const warnWidth = 2.9;
    const warnGeo = new THREE.PlaneGeometry(warnWidth, warnLen);
    warnGeo.rotateX(-Math.PI / 2);
    warnGeo.translate(0, 0.04, warnLen / 2);
    this.swallowWarningMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.6, 0.05, 0.02),
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const warnMesh = new THREE.Mesh(warnGeo, this.swallowWarningMat);
    this.swallowWarningGroup.add(warnMesh);
  }

  // 頭の頂点に「丸と棒」の多関節触手（3本）を作成
  setupHeadTentacles(customPos = null, customScale = 1.0) {
    const coreColor = (this.type === 'chimera' || this.type === 'spider_boss') ? 0x991122 : (this.type === 'clone' ? 0x3a6b7c : 0x6b2d4a);
    const stickColor = (this.type === 'chimera' || this.type === 'spider_boss') ? 0xcc2233 : (this.type === 'clone' ? 0x558899 : 0x8a3a5b);
    const tipColor = (this.type === 'chimera' || this.type === 'spider_boss') ? 0xff3300 : (this.type === 'clone' ? 0x00ffcc : 0xcc2244);

    const ballMat = new THREE.MeshStandardMaterial({ color: coreColor, roughness: 0.45, metalness: 0.2 });
    const stickMat = new THREE.MeshStandardMaterial({ color: stickColor, roughness: 0.55 });
    const tipMat = new THREE.MeshStandardMaterial({
      color: tipColor,
      emissive: tipColor,
      emissiveIntensity: 0.35,
      roughness: 0.3
    });

    [ballMat, stickMat, tipMat].forEach(mat => {
      this.registerMaterial(mat);
    });

    // 頭頂部のベース台座
    this.tentacleCrown = new THREE.Group();
    if (customPos) {
      this.tentacleCrown.position.copy(customPos);
    } else {
      this.tentacleCrown.position.set(0, 1.66, 0.01);
    }
    this.tentacleCrown.scale.set(customScale, customScale, customScale);
    this.mesh.add(this.tentacleCrown);

    // 頭頂部のコア（丸）
    const baseCore = new THREE.Mesh(Geo.sph(0.065, 10, 10), ballMat);
    this.tentacleCrown.add(baseCore);

    // 3本の多関節触手（中央メイン＋左＋右）を生成
    const configs = [
      { baseYaw: 0, baseSpread: 0.12, scale: 1.1, phase: 0.0 },       // 中央触手
      { baseYaw: 0.65, baseSpread: 0.32, scale: 0.95, phase: 2.1 },   // 左触手
      { baseYaw: -0.65, baseSpread: -0.32, scale: 0.95, phase: 4.2 }  // 右触手
    ];

    this.tentacles = configs.map((cfg) => {
      const rootPivot = new THREE.Group();
      rootPivot.rotation.y = cfg.baseYaw;
      this.tentacleCrown.add(rootPivot);

      // 第1節（根元の丸＋棒）
      const seg1 = new THREE.Group();
      rootPivot.add(seg1);

      const j1 = new THREE.Mesh(Geo.sph(0.046 * cfg.scale, 8, 8), ballMat);
      seg1.add(j1);

      const len1 = 0.22 * cfg.scale;
      const s1Geo = Geo.cyl(0.028 * cfg.scale, 0.036 * cfg.scale, len1, 8);
      const s1 = new THREE.Mesh(s1Geo, stickMat);
      s1.position.set(0, len1 / 2, 0);
      s1.castShadow = true;
      seg1.add(s1);

      // 第2節（中間の丸＋棒）
      const seg2 = new THREE.Group();
      seg2.position.set(0, len1, 0);
      seg1.add(seg2);

      const j2 = new THREE.Mesh(Geo.sph(0.040 * cfg.scale, 8, 8), ballMat);
      seg2.add(j2);

      const len2 = 0.20 * cfg.scale;
      const s2Geo = Geo.cyl(0.022 * cfg.scale, 0.028 * cfg.scale, len2, 8);
      const s2 = new THREE.Mesh(s2Geo, stickMat);
      s2.position.set(0, len2 / 2, 0);
      s2.castShadow = true;
      seg2.add(s2);

      // 第3節（先端側の丸＋棒＋先端の毒球）
      const seg3 = new THREE.Group();
      seg3.position.set(0, len2, 0);
      seg2.add(seg3);

      const j3 = new THREE.Mesh(Geo.sph(0.034 * cfg.scale, 8, 8), ballMat);
      seg3.add(j3);

      const len3 = 0.18 * cfg.scale;
      const s3Geo = Geo.cyl(0.015 * cfg.scale, 0.022 * cfg.scale, len3, 8);
      const s3 = new THREE.Mesh(s3Geo, stickMat);
      s3.position.set(0, len3 / 2, 0);
      s3.castShadow = true;
      seg3.add(s3);

      // 先端の丸（発光する感覚球）
      const tipBall = new THREE.Mesh(Geo.sph(0.048 * cfg.scale, 10, 10), tipMat);
      tipBall.position.set(0, len3 + 0.02, 0);
      seg3.add(tipBall);

      return { rootPivot, seg1, seg2, seg3, cfg };
    });
  }

  // 元のモデルボーン（ズボンと癒着している腕・背骨）をバインドポーズに固定して伸びを防ぐ
  // 同時にHipsの水平ズレ（ルートモーション）を抑えて触手と頭の位置を完全一致させる
  lockFusedBones() {
    if (this.hipsBone && this.hipsBindPos) {
      this.hipsBone.position.x = this.hipsBindPos.x;
      this.hipsBone.position.z = this.hipsBindPos.z;
    }
    for (const item of this.lockedBones) {
      item.bone.quaternion.copy(item.bindQuat);
    }
  }

  getMoveAnimName() {
    if (this.type === 'chimera' && this.actions['Running']) return 'Running';
    return this.actions['Walking'] ? 'Walking' : 'Armature|clip0|baselayer';
  }

  playAction(name, duration = 0.2, timeScale = 1.0) {
    if (!this.actions[name]) return;
    const next = this.actions[name];
    next.timeScale = timeScale;
    if (this.currentAction !== next) {
      if (this.currentAction) this.currentAction.fadeOut(duration);
      next.reset().fadeIn(duration).play();
      this.currentAction = next;
    }
  }

  update(delta, playerPos, player, stageColliders, allEnemies = []) {
    if (!this.mesh) return;
    this.stageColliders = stageColliders;
    this.animClock += delta;

    // 障害物へのめり込み緊急脱出（壁やオブジェクトの中に埋まるのを防止）
    if (stageColliders && this.checkCollision(this.position, stageColliders, this.radius + 0.02)) {
      const pushAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5, Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
      for (const dist of [0.08, 0.18, 0.32, 0.55]) {
        let freed = false;
        for (const ang of pushAngles) {
          const testPos = new THREE.Vector3(
            this.position.x + Math.sin(ang) * dist,
            this.position.y,
            this.position.z + Math.cos(ang) * dist
          );
          if (!this.checkCollision(testPos, stageColliders, this.radius + 0.02)) {
            this.position.copy(testPos);
            this.mesh.position.x = this.position.x;
            this.mesh.position.z = this.position.z;
            freed = true;
            break;
          }
        }
        if (freed) break;
      }
    }

    // 血飛沫パーティクルの更新
    this.updateFlash(delta);

    // 死亡後の崩れ落ちアニメーション
    if (this.isDead) {
      if (this.beamGroup) this.beamGroup.visible = false;
      if (this.deathProgress < 1.0) {
        this.deathProgress = Math.min(1.0, this.deathProgress + delta * 2.4);
        const ease = 1 - Math.pow(1 - this.deathProgress, 3);
        if (this.type === 'crow') {
          this.mesh.position.y = this.flyHeight * (1 - ease) + 0.14 * ease;
          this.mesh.rotation.z = Math.PI * 0.65 * ease;
          this.mesh.rotation.x = Math.PI * 0.25 * ease;
        } else if (this.type === 'cerberus') {
          this.mesh.rotation.z = Math.PI * 0.48 * ease;
          this.mesh.position.y = -0.18 * ease;
        } else if (this.type === 'spider_boss') {
          this.mesh.position.y = -0.35 * ease;
          this.mesh.rotation.x = 0.25 * ease;
          for (const leg of this.spiderLegs) {
            leg.pivot.rotation.z = leg.side * 0.65 * ease;
          }
        } else if (this.type === 'slime_cluster') {
          if (this.slimeMassGroup) {
            this.slimeMassGroup.scale.set(1.0 + 0.85 * ease, Math.max(0.18, 1.0 - 0.82 * ease), 1.0 + 0.85 * ease);
            this.slimeMassGroup.position.y = 0.72 * (1 - ease) + 0.14 * ease;
          }
        } else if (this.type === 'beam_walker') {
          this.mesh.rotation.x = -Math.PI * 0.45 * ease;
          this.mesh.position.y = -0.15 * ease;
        } else if (this.type === 'mecha_boss') {
          if (this.bossTorsoGroup) {
            this.bossTorsoGroup.rotation.x = 0.55 * ease;
          }
          for (const arm of this.mechaArms) {
            arm.shoulderPivot.rotation.x = 0.65 * ease;
          }
        } else if (this.type === 'snake_boss') {
          if (this.snakeAuraMesh) this.snakeAuraMesh.visible = false;
          if (this.swallowWarningGroup) this.swallowWarningGroup.visible = false;
          for (const seg of this.snakeSegments) {
            seg.pivot.position.y = seg.baseY * (1 - 0.85 * ease) + 0.20 * ease;
            seg.pivot.rotation.z = (seg.idx % 2 === 0 ? 1 : -1) * 0.75 * ease;
          }
        } else {
          this.mesh.rotation.x = -Math.PI * 0.47 * ease;
          this.mesh.position.y = 0.22 * ease;
        }
      }
      return;
    }

    // 照準ロックオン中の発光＆輪郭エフェクト更新

    // 脚の歩行アニメーション更新後、癒着した腕ボーンをロックしてズボンの伸びを防止
    if (this.mixer) {
      this.mixer.update(delta);
    }
    this.lockFusedBones();

    // コラージュクリーチャー（3つ首犬・カラス・巨大クモ）のプロシージャルモーション更新
    if (this.isCollageCreature) {
      this.updateCollageCreatureAnim(delta);
    }

    // カットシーン中（初回エンカウントムービー中）はAI移動を止め、触手を威嚇アニメーションさせる
    if (this.state === 'cutscene') {
      this.animateTentaclesSpot();
      return;
    }

    this.poise = Math.min(this.maxPoise, this.poise + delta * 5);
    this.slowT = Math.max(0, this.slowT - delta);

    // 攻撃クールダウン
    if (this.attackCooldown > 0) {
      this.attackCooldown -= delta;
    }

    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const distToPlayer = Math.sqrt(dx * dx + dz * dz);

    // 巨大クモ（spider_boss）：定期的に踏むとダメージを受ける毒糸（スパイダーウェブ）をまき散らす！
    if (this.type === 'spider_boss') {
      this.updateWebTraps(delta, playerPos, player, stageColliders);
      if (this.state === 'chase' || this.state === 'attack' || this.state === 'frenzy') {
        this.webScatterTimer -= delta;
        if (this.webScatterTimer <= 0) {
          this.webScatterTimer = 4.4;
          this.scatterSpiderWebs(playerPos, stageColliders);
        }
      }
    }

    // 巨大クモ：無敵の壁登り→天井潜伏→落下攻撃フェーズ中は専用処理（通常AIは停止）
    if (this.type === 'spider_boss' && this.state && this.state.startsWith('sp_')) {
      this.updateSpiderAscendPhase(delta, playerPos, player, stageColliders);
      return;
    }

    // ステージ5最終ボス「蛇けすじー（snake_boss）」：毒液弾更新＆専用AI（毒液・尻尾・無敵待機→丸呑み即死攻撃）
    if (this.type === 'snake_boss') {
      this.updateVenomProjectiles(delta, playerPos, player, stageColliders);
      if (this.state && this.state.startsWith('snake_')) {
        this.updateSnakeBossSpecialState(delta, playerPos, player, stageColliders);
        return;
      }
      if (this.state === 'chase') {
        this.snakeCycleTimer += delta;
        // 一定時間ごと（ロケットランチャー出現後はより高頻度）に「無敵待機行動 → 丸呑み即死攻撃」へ移行！
        const waitInterval = (player && player.hasRocketLauncher) ? 5.6 : 9.2;
        if (this.snakeCycleTimer >= waitInterval) {
          this.snakeCycleTimer = 0;
          this.startSnakeCoilWait(playerPos, player);
          return;
        }
        // 通常攻撃クールダウン完了時：近距離なら尻尾なぎ払い、中遠距離なら毒液噴射攻撃！
        if (this.attackCooldown <= 0) {
          if (distToPlayer <= 4.3 || this.snakeNextAttack === 'tail' && distToPlayer <= 5.2) {
            this.state = 'snake_tail';
            this.attackTimer = 0;
            this.attackDealt = false;
            this.snakeNextAttack = 'venom';
            if (this.sound && this.sound.playDogGrowl) this.sound.playDogGrowl();
            return;
          } else if (distToPlayer <= 16.0) {
            this.state = 'snake_venom';
            this.attackTimer = 0;
            this.attackDealt = false;
            this.snakeNextAttack = 'tail';
            if (this.sound && this.sound.playWebShoot) this.sound.playWebShoot();
            return;
          }
        }
      }
    }

    // ==========================================
    // ステート別挙動と頭頂部「丸と棒の触手」モーション
    // ==========================================

    // 1. 待機時（eating または idle）：10秒ごとに添付4の待機ボイスを再生！
    if (this.state === 'eating' || this.state === 'idle') {
      this.animateTentaclesIdle();

      // 待機時10秒おきに添付4ボイス再生
      this.idleVoiceTimer -= delta;
      if (this.idleVoiceTimer <= 0) {
        this.sound.playKesujiIdle();
        this.idleVoiceTimer = 10.0; // きっちり10秒ごと
      }

      // プレイヤー発見判定（type === 'first' は game.js 側で顔アップムービーを発動させる）
      const spotRange = this.type === 'first' ? 4.8 : 7.5;
      if (this.type !== 'first' && (distToPlayer < 3.2 || this.hp < this.maxHp || (distToPlayer < spotRange && this.hasLineOfSight(this.position, playerPos, stageColliders)))) {
        this.spotPlayer();
      }
      return;
    }

    // 2. 覚醒（プレイヤー発見直後の威嚇）
    if (this.state === 'waking') {
      this.wakeTimer -= delta;
      this.turnTowards(Math.atan2(dx, dz), delta * 5.0);
      this.animateTentaclesSpot();
      if (this.wakeTimer <= 0) {
        this.state = 'chase';
        this.playAction(this.getMoveAnimName(), 0.2);
      }
      return;
    }

    // 体幹崩れ：ふらつく
    if (this.state === 'stagger') {
      this.staggerT -= delta;
      const w = Math.sin(this.animClock * 5.5);
      if (this.currentAction) this.currentAction.timeScale = 0.12;
      this.mesh.rotation.order = 'YXZ';
      this.mesh.rotation.x = (this.isCollageCreature ? 0.10 : 0.22) + w * 0.05;
      this.mesh.rotation.z = w * 0.09;
      if (this.type === 'crow') this.mesh.position.y = Math.max(0.5, this.mesh.position.y - delta * 2.5);
      this.animateTentaclesHurt(0.6 + w * 0.3);
      if (this.staggerT <= 0) {
        this.mesh.rotation.x = this.mesh.rotation.z = 0;
        this.state = 'chase';
        this.attackCooldown = 0.5;
        this.playAction(this.getMoveAnimName(), 0.2);
      }
      return;
    }

    // 3. 被弾怯み
    if (this.state === 'hurt') {
      if (this.beamGroup) this.beamGroup.visible = false;
      this.hurtTimer -= delta;
      const hurtRatio = Math.sin((this.hurtTimer / 0.42) * Math.PI);
      this.animateTentaclesHurt(hurtRatio);

      if (this.hurtTimer <= 0) {
        if (!this.isCrawler && !this.frenzyTriggered && this.hp <= this.maxHp * 0.5) {
          this.frenzyTriggered = true;
          this.state = 'frenzy';
          this.frenzyTimer = 1.0;
        } else {
          this.state = 'chase';
          this.playAction(this.getMoveAnimName(), 0.18, this.isCrawler ? 0.65 : 1.0);
        }
      }
      return;
    }

    // 4. 狂乱モード（頭上の触手が激しく暴れ回る）
    if (this.state === 'frenzy') {
      if (this.beamGroup) this.beamGroup.visible = false;
      this.frenzyTimer -= delta;
      this.turnTowards(Math.atan2(dx, dz), delta * 5.0);
      this.animateTentaclesFrenzy();
      if (this.frenzyTimer <= 0) {
        this.speed = this.baseSpeed * 1.35;
        this.state = 'chase';
        const runAnim = this.actions['Running'] ? 'Running' : 'Walking';
        this.playAction(runAnim, 0.2, 1.25);
      }
      return;
    }

    // 5. 攻撃モーション（犬型飛びかかり・目玉触手レーザー照射・キャタピラ機甲ボス巨腕クラッシュ・通常攻撃）
    if (this.state === 'attack') {
      this.attackTimer += delta;
      const duration = this.type === 'beam_walker' ? 1.28 : (this.type === 'mecha_boss' ? 1.05 : (this.type === 'cerberus' ? 0.92 : 0.85));
      const t = this.attackTimer / duration;

      if (this.type === 'beam_walker') {
        // ★目玉触手けすじー（beam_walker）：両目の触手から怪光線レーザーを照射！
        if (t < 0.40) {
          // フェーズ1：チャージ＆照準追尾
          this.turnTowards(Math.atan2(dx, dz), delta * 6.5);
          if (!this.beamChargePlayed) {
            this.beamChargePlayed = true;
            if (this.sound && this.sound.playBeamCharge) this.sound.playBeamCharge();
          }
          if (this.beamGroup) this.beamGroup.visible = false;
        } else if (t < 0.92) {
          // フェーズ2：2条の怪光線レーザー照射！
          this.turnTowards(Math.atan2(dx, dz), delta * 2.2);
          if (!this.beamFirePlayed) {
            this.beamFirePlayed = true;
            if (this.sound && this.sound.playBeamFire) this.sound.playBeamFire();
          }
          if (this.beamGroup) {
            this.beamGroup.visible = true;
          }
          // ビーム射線上のヒット判定
          if (!this.attackDealt && distToPlayer <= 8.8 && this.hasLineOfSight(this.position, playerPos, stageColliders)) {
            const angleToPlayer = Math.atan2(dx, dz);
            const angleDiff = Math.abs(this.normalizeAngle(angleToPlayer - this.rotationY));
            // プレイヤーまでの横ズレ距離が0.65m以内ならビーム命中！
            const lateralMiss = Math.sin(angleDiff) * distToPlayer;
            if (angleDiff < 0.55 && lateralMiss < 0.65) {
              this.attackDealt = true;
              player.takeDamage(this.attackPower, this.position, stageColliders, this);
            }
          }
        } else if (t >= 1.0) {
          if (this.beamGroup) this.beamGroup.visible = false;
          this.attackCooldown = 2.10;
          this.state = 'chase';
        }
        return;
      }

      if (this.type === 'mecha_boss') {
        // ★ステージ3ボス（キャタピラ機甲巨大けすじー）：キャタピラ猛突進＆巨大機械腕ダブルクラッシュ！
        if (t < 0.25) {
          this.turnTowards(Math.atan2(dx, dz), delta * 7.5);
        } else if (t < 0.80) {
          if (!this.mechaSlamPlayed) {
            this.mechaSlamPlayed = true;
            if (this.sound && this.sound.playMechaSlam) this.sound.playMechaSlam();
          }
          const lungeForward = new THREE.Vector3(Math.sin(this.rotationY), 0, Math.cos(this.rotationY));
          const lungePos = this.position.clone().add(lungeForward.multiplyScalar(delta * 5.2));
          if (!this.checkCollision(lungePos, stageColliders)) {
            this.position.copy(lungePos);
            this.mesh.position.x = this.position.x;
            this.mesh.position.z = this.position.z;
          }
          if (!this.attackDealt && distToPlayer <= 2.55) {
            this.attackDealt = true;
            player.takeDamage(this.attackPower, this.position, stageColliders, this);
          }
        } else if (t >= 1.0) {
          this.attackCooldown = 1.45;
          this.state = 'chase';
        }
        this.animateTentaclesAttack(Math.min(1.0, t));
        return;
      }

      if (this.type === 'cerberus') {
        // ★犬型3つ首けすじー（cerberus）：予備動作から空中へ大ジャンプして飛びかかる！
        if (t < 0.24) {
          // フェーズ1：低く身をかがめて獲物に照準を合わせる（溜め）
          this.turnTowards(Math.atan2(dx, dz), delta * 10.0);
        } else if (t < 0.78) {
          // フェーズ2：前方へ高速ジャンプ飛びかかり！（秒速6.2mの猛突進）
          const lungeForward = new THREE.Vector3(Math.sin(this.rotationY), 0, Math.cos(this.rotationY));
          const lungePos = this.position.clone().add(lungeForward.multiplyScalar(delta * 6.2));
          if (!this.checkCollision(lungePos, stageColliders)) {
            this.position.copy(lungePos);
            this.mesh.position.x = this.position.x;
            this.mesh.position.z = this.position.z;
          }

          if (!this.attackDealt && distToPlayer <= 1.42) {
            this.attackDealt = true;
            player.takeDamage(this.attackPower, this.position, stageColliders, this);
          }
        } else if (t >= 1.0) {
          // フェーズ3：着地後の隙
          if (this.creatureBody) {
            this.creatureBody.position.y = 0;
            this.creatureBody.rotation.x = 0;
          }
          if (this.hitboxHead) this.hitboxHead.position.y = 0.72;
          if (this.hitboxUpperTorso) this.hitboxUpperTorso.position.y = 0.50;
          this.attackCooldown = 1.55;
          this.state = 'chase';
        }
        this.animateTentaclesAttack(Math.min(1.0, t));
        return;
      }

      this.turnTowards(Math.atan2(dx, dz), delta * 5.0);
      this.animateTentaclesAttack(t);

      if (t >= 0.35 && t < 0.65) {
        const lungeForward = new THREE.Vector3(Math.sin(this.rotationY), 0, Math.cos(this.rotationY));
        const lungePos = this.position.clone().add(lungeForward.multiplyScalar(delta * 1.1));
        if (!this.checkCollision(lungePos, stageColliders)) {
          this.position.copy(lungePos);
          this.mesh.position.x = this.position.x;
          this.mesh.position.z = this.position.z;
        }

        if (!this.attackDealt && distToPlayer <= this.attackRange * 1.25) {
          this.attackDealt = true;
          player.takeDamage(this.attackPower, this.position, stageColliders, this);
        }
      } else if (t >= 1.0) {
        this.attackCooldown = 1.35; // 攻撃後は隙ができ、プレイヤーが距離を取りやすい
        this.state = 'chase';
        this.playAction(this.getMoveAnimName(), 0.2);
      }
      return;
    }

    // 6. 追跡（Chase） - 障害物を避けながらプレイヤーを追う！
    if (this.state === 'chase') {
      if (this.beamGroup) this.beamGroup.visible = false;

      // 犬型3つ首けすじーは中距離（3.8m以内）、キャタピラ機甲ボスは（5.2m以内）、目玉触手けすじーは（7.6m以内）で射線が通る時に特殊攻撃発動！
      const canSpecialAttack = (
        (this.type === 'cerberus' && distToPlayer <= 3.85) ||
        (this.type === 'mecha_boss' && distToPlayer <= 5.20) ||
        (this.type === 'beam_walker' && distToPlayer <= 7.60)
      ) && this.attackCooldown <= 0 && this.hasLineOfSight(this.position, playerPos, stageColliders);

      if (canSpecialAttack || (this.type !== 'beam_walker' && distToPlayer <= this.attackRange && this.attackCooldown <= 0)) {
        this.state = 'attack';
        this.attackTimer = 0;
        this.attackDealt = false;
        this.beamChargePlayed = false;
        this.beamFirePlayed = false;
        this.mechaSlamPlayed = false;
        if (window.gameApp && window.gameApp.fx && this.hitboxHead) window.gameApp.fx.emit('spark', this.hitboxHead.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(), { life: 0.38, s0: 0.9, s1: 0.06, c: [5, 0.35, 0.15] });
        if (this.type === 'cerberus' && this.sound && this.sound.playDogGrowl) {
          this.sound.playDogGrowl();
        } else if (this.type === 'slime_cluster' && this.sound && this.sound.playSlimeSquelch) {
          this.sound.playSlimeSquelch();
        }
        return;
      }

      // 障害物回避ナビゲーションで目標移動方向を決定
      const moveAngle = this.computeNavigationAngle(delta, playerPos, stageColliders, allEnemies);

      // 目標方向へ滑らかに旋回
      this.turnTowards(moveAngle, delta * 4.8);

      // 前進移動
      const currentSpeed = (this.isCrawler ? this.speed * 0.6 : this.speed) * (this.slowT > 0 && !this.isBoss ? 0.45 : 1);
      const moveDist = currentSpeed * delta;
      const forward = new THREE.Vector3(Math.sin(this.rotationY), 0, Math.cos(this.rotationY));
      const newPos = this.position.clone().add(forward.multiplyScalar(moveDist));

      // 壁・障害物とのスライディング移動
      if (!this.checkCollision(newPos, stageColliders)) {
        this.position.copy(newPos);
      } else {
        const tryX = new THREE.Vector3(newPos.x, this.position.y, this.position.z);
        const tryZ = new THREE.Vector3(this.position.x, this.position.y, newPos.z);
        let moved = false;
        if (!this.checkCollision(tryX, stageColliders)) {
          this.position.x = tryX.x;
          moved = true;
        }
        if (!this.checkCollision(tryZ, stageColliders)) {
          this.position.z = tryZ.z;
          moved = true;
        }
        if (!moved) {
          const perpLeft = new THREE.Vector3(Math.cos(this.rotationY), 0, -Math.sin(this.rotationY));
          const slideLeft = this.position.clone().add(perpLeft.clone().multiplyScalar(moveDist));
          const slideRight = this.position.clone().add(perpLeft.clone().multiplyScalar(-moveDist));
          if (!this.checkCollision(slideLeft, stageColliders)) {
            this.position.copy(slideLeft);
          } else if (!this.checkCollision(slideRight, stageColliders)) {
            this.position.copy(slideRight);
          }
        }
      }

      this.mesh.position.x = this.position.x;
      this.mesh.position.z = this.position.z;
      if (this.type === 'crow') {
        this.mesh.position.y = this.flyHeight;
      } else {
        this.mesh.position.y = this.isCrawler ? -0.45 : 0;
      }
      this.mesh.rotation.set(0, this.rotationY, 0);

      // 頭頂部の触手をウネウネ動かす
      this.animateTentaclesChase(distToPlayer);
    }
  }

  // ステージ2コラージュクリーチャー（3つ首犬・カラス・巨大クモ）のプロシージャルモーション
  updateCollageCreatureAnim(delta) {
    const isMoving = (
      this.state === 'chase' || this.state === 'attack' || this.state === 'frenzy' ||
      this.state === 'sp_run' || this.state === 'sp_climb' || this.state === 'sp_fall'
    );
    const isAttacking = (this.state === 'attack');
    const isHurt = (this.state === 'hurt');
    const t = this.animClock;

    if (this.type === 'cerberus') {
      // 1. 4本脚のギャロップ走行＆飛びかかりモーション
      const legSpeed = isMoving ? 15.0 : 3.0;
      const legAmp = isMoving ? 0.65 : 0.06;

      if (isAttacking) {
        const atkRatio = Math.min(1.0, this.attackTimer / 0.92);
        if (atkRatio < 0.24) {
          // 飛びかかり前の低い構え（溜め）
          const crouch = atkRatio / 0.24;
          if (this.creatureBody) {
            this.creatureBody.position.y = -0.15 * crouch;
            this.creatureBody.rotation.x = 0.24 * crouch;
          }
          for (let i = 0; i < this.dogLegs.length; i++) {
            this.dogLegs[i].root.rotation.x = (i < 2 ? 0.45 : -0.45) * crouch;
          }
        } else if (atkRatio < 0.78) {
          // 空中大ジャンプ飛びかかり！（前脚を前に突き出し、放物線を描いて跳躍）
          const jumpP = (atkRatio - 0.24) / 0.54;
          const jumpArc = Math.sin(jumpP * Math.PI) * 0.92;
          if (this.creatureBody) {
            this.creatureBody.position.y = jumpArc;
            this.creatureBody.rotation.x = -0.42 * Math.cos(jumpP * Math.PI);
          }
          if (this.hitboxHead) this.hitboxHead.position.y = 0.72 + jumpArc;
          if (this.hitboxUpperTorso) this.hitboxUpperTorso.position.y = 0.50 + jumpArc;
          for (let i = 0; i < this.dogLegs.length; i++) {
            this.dogLegs[i].root.rotation.x = (i < 2) ? -1.05 : 0.95;
          }
        } else {
          // 着地
          const landP = (atkRatio - 0.78) / 0.22;
          if (this.creatureBody) {
            this.creatureBody.position.y = 0;
            this.creatureBody.rotation.x = 0.15 * (1 - landP);
          }
          if (this.hitboxHead) this.hitboxHead.position.y = 0.72;
          if (this.hitboxUpperTorso) this.hitboxUpperTorso.position.y = 0.50;
        }
      } else {
        for (const leg of this.dogLegs) {
          leg.root.rotation.x = Math.sin(t * legSpeed + leg.phase) * legAmp;
        }
        if (this.creatureBody) {
          if (isMoving) {
            this.creatureBody.position.y = Math.abs(Math.sin(t * legSpeed)) * 0.08;
            this.creatureBody.rotation.x = Math.cos(t * legSpeed) * 0.08;
          } else {
            this.creatureBody.position.y = 0;
            this.creatureBody.rotation.x = 0;
          }
        }
      }
      if (this.dogTail) {
        this.dogTail.rotation.y = Math.sin(t * 10.0) * 0.45;
      }
      // 3つのけすじー生首が別々のリズムで不気味にガクガク揺れ・傾く！
      const headSpeed = isHurt ? 28.0 : (isMoving ? 9.5 : 4.2);
      for (const h of this.collageHeads) {
        const p = h.def.phase;
        h.node.rotation.set(
          h.def.basePitch + Math.sin(t * headSpeed + p) * 0.22,
          h.def.baseYaw + Math.cos(t * headSpeed * 0.8 + p) * 0.18,
          h.def.baseRoll + Math.sin(t * headSpeed * 1.1 + p) * 0.25
        );
      }

    } else if (this.type === 'crow') {
      // カラス：高速羽ばたき＆空中ホバリング・急降下モーション
      const flapSpeed = isMoving ? 22.0 : 14.0;
      const flapAngle = Math.sin(t * flapSpeed) * 0.72;
      if (this.leftWing) this.leftWing.rotation.z = flapAngle;
      if (this.rightWing) this.rightWing.rotation.z = -flapAngle;

      if (isAttacking) {
        const swoop = Math.sin((this.attackTimer / 0.85) * Math.PI);
        this.flyHeight = 1.25 - swoop * 0.28;
        if (this.creatureBody) this.creatureBody.rotation.x = 0.35 * swoop;
      } else {
        this.flyHeight = 1.25 + Math.sin(t * 5.0) * 0.15;
        if (this.creatureBody) this.creatureBody.rotation.x = isMoving ? 0.18 : 0.05;
      }
      this.mesh.position.y = this.flyHeight;

      // カラスのけすじー頭部がキョロキョロ不気味に傾く
      for (const h of this.collageHeads) {
        h.node.rotation.set(
          h.def.basePitch + Math.sin(t * 7.0) * 0.15,
          Math.sin(t * 4.5) * 0.25,
          Math.cos(t * 6.0) * 0.22
        );
      }

    } else if (this.type === 'spider_boss') {
      // 巨大クモ：8本脚の多関節ワシャワシャ歩行モーション
      const legSpeed = isMoving ? 12.5 : 3.2;
      const yawAmp = isMoving ? 0.28 : 0.04;
      const liftAmp = isMoving ? 0.24 : 0.03;

      for (const leg of this.spiderLegs) {
        const s = Math.sin(t * legSpeed + leg.phase);
        const c = Math.cos(t * legSpeed + leg.phase);
        leg.pivot.rotation.y = leg.baseYaw + s * yawAmp;
        leg.pivot.rotation.z = leg.side * Math.max(0, c) * liftAmp;
      }

      // 鋏角（キバ）の開閉と腹部の脈動
      const fangSnap = isAttacking ? Math.sin(t * 24.0) * 0.45 : Math.sin(t * 5.0) * 0.18;
      for (const f of this.spiderFangs) {
        f.pivot.rotation.y = f.side * fangSnap;
      }
      if (this.spiderAbdomen) {
        const pulse = 1.0 + Math.sin(t * 6.0) * 0.05;
        this.spiderAbdomen.scale.set(pulse, pulse, pulse);
      }

      // 巨大けすじー顔が威圧的にうねる
      for (const h of this.collageHeads) {
        h.node.rotation.set(
          h.def.basePitch + Math.sin(t * 5.5) * 0.14,
          Math.cos(t * 4.0) * 0.18,
          Math.sin(t * 4.8) * 0.14
        );
      }

    } else if (this.type === 'slime_cluster') {
      // ★スライムけすじー集合体：不定形に激しく伸縮・蛇行し、小さな8個のけすじー頭部が別々に蠢いて照準を狂わせる！
      const morphSpeed = isMoving ? 5.8 : 3.2;
      // 縦にビヨーンと伸びる瞬間と、床にベチャッと潰れる瞬間を周期的に繰り返す
      const stretchWave = Math.sin(t * morphSpeed) * 0.55 + Math.cos(t * morphSpeed * 1.7) * 0.25;
      const scaleY = Math.max(0.42, Math.min(1.75, 1.0 + stretchWave * 0.68));
      const scaleXZ = Math.max(0.62, Math.min(1.65, 1.0 - stretchWave * 0.44));
      // 左右・前後への不規則な揺らぎ（照準を定めにくくする）
      const swayX = Math.sin(t * 4.7) * 0.44 + Math.cos(t * 7.9) * 0.16;
      const swayZ = Math.cos(t * 3.9) * 0.22;
      const centerY = 0.28 + scaleY * 0.52;

      if (this.slimeMassGroup) {
        this.slimeMassGroup.scale.set(scaleXZ, scaleY, scaleXZ);
        this.slimeMassGroup.position.set(swayX, centerY, swayZ);
      }

      // 各粘液ローブの脈動
      for (const lobe of this.slimeLobes) {
        const lp = lobe.phase;
        const ls = 1.0 + Math.sin(t * 7.5 + lp) * 0.24;
        lobe.mesh.scale.set(ls, ls, ls);
        lobe.mesh.position.set(
          lobe.basePos.x + Math.sin(t * 5.2 + lp) * 0.10,
          lobe.basePos.y + Math.cos(t * 6.1 + lp) * 0.12,
          lobe.basePos.z + Math.sin(t * 4.8 + lp) * 0.08
        );
      }

      // 8個の小さなけすじー生首が粘液の中でバラバラに浮き沈み・回転！
      const headSpeed = isHurt ? 25.0 : 8.5;
      for (const h of this.collageHeads) {
        const p = h.def.phase;
        h.node.position.set(
          h.basePos.x + Math.sin(t * 6.4 + p) * 0.14,
          h.basePos.y + Math.cos(t * 7.2 + p) * 0.18,
          h.basePos.z + Math.sin(t * 5.5 + p) * 0.10 + (isAttacking ? 0.25 : 0)
        );
        h.node.rotation.set(
          h.def.basePitch + Math.sin(t * headSpeed + p) * 0.35,
          h.def.baseYaw + Math.cos(t * headSpeed * 0.9 + p) * 0.32,
          h.def.baseRoll + Math.sin(t * headSpeed * 1.2 + p) * 0.38
        );
      }

      // ヒットボックスとオートエイム照準点も伸縮・蛇行に合わせてリアルタイム移動！（狙いにくさの演出）
      this.slimeTargetOffset.set(swayX, centerY, swayZ);
      if (this.hitboxHead) {
        this.hitboxHead.position.set(swayX + Math.sin(t * 8.0) * 0.22, centerY + 0.24 * scaleY, swayZ + 0.18);
      }
      if (this.hitboxUpperTorso) {
        this.hitboxUpperTorso.position.set(swayX, centerY, swayZ);
        this.hitboxUpperTorso.scale.set(scaleXZ * 0.95, scaleY * 0.92, scaleXZ * 0.95);
      }

    } else if (this.type === 'beam_walker') {
      // ★目玉触手けすじー（beam_walker）：小さなローポリ二足の高速チョコチョコ歩行＆目玉触手の蠢き
      const legSpeed = isMoving ? 24.0 : 4.5;
      const legAmp = isMoving ? 0.78 : 0.08;
      for (const leg of this.tinyLegs) {
        leg.root.rotation.x = Math.sin(t * legSpeed + leg.phase) * legAmp;
      }

      if (this.creatureBody) {
        this.creatureBody.position.y = isMoving ? Math.abs(Math.sin(t * legSpeed)) * 0.06 : 0;
        this.creatureBody.rotation.z = isMoving ? Math.sin(t * legSpeed * 0.5) * 0.09 : 0;
      }

      // 両目から飛び出した触手のうねり（ビーム照射時は前方へピシッと収束！）
      for (const et of this.eyeTentacles) {
        if (isAttacking) {
          const pulse = 1.0 + Math.sin(t * 35.0) * 0.35;
          et.emitterOrb.scale.set(pulse, pulse, pulse);
          et.seg1.rotation.set(Math.sin(t * 20.0 + et.phase) * 0.05, 0, 0);
          et.seg2.rotation.set(0, 0, 0);
        } else {
          et.emitterOrb.scale.set(1, 1, 1);
          const wSpeed = isMoving ? 8.0 : 4.2;
          et.seg1.rotation.set(
            Math.sin(t * wSpeed + et.phase) * 0.28,
            et.side * 0.15 + Math.cos(t * wSpeed * 0.8 + et.phase) * 0.22,
            0
          );
          et.seg2.rotation.set(
            Math.cos(t * wSpeed * 1.2 + et.phase) * 0.32,
            Math.sin(t * wSpeed + et.phase) * 0.25,
            0
          );
        }
      }

      // レーザービーム自体の激しい明滅パルス
      if (this.beamGroup && this.beamGroup.visible) {
        const beamPulse = 0.85 + Math.sin(t * 45.0) * 0.25;
        this.beamGroup.scale.set(beamPulse, beamPulse, 1.0);
      }

    } else if (this.type === 'mecha_boss') {
      // ★キャタピラ機甲巨大けすじーボス（mecha_boss）：キャタピラ回転＆巨大機械腕クラッシュモーション！
      const wheelSpeed = isMoving ? 10.0 : 1.5;
      for (const w of this.mechaWheels) {
        w.rotation.x += delta * wheelSpeed;
      }
      // キャタピラ履帯プレートの無限軌道送りアニメーション
      for (const tr of this.mechaTreads) {
        const cycle = ((tr.baseIdx / 6) + (t * (isMoving ? 1.8 : 0.2))) % 1.0;
        tr.mesh.position.z = -0.75 + cycle * 1.50;
      }

      // 両肩の巨大ローポリ機械腕のスイング＆クラッシュ攻撃
      for (let i = 0; i < this.mechaArms.length; i++) {
        const arm = this.mechaArms[i];
        const phase = i === 0 ? 0 : Math.PI;
        if (isAttacking) {
          const atkRatio = Math.min(1.0, this.attackTimer / 1.05);
          if (atkRatio < 0.25) {
            // 両方の巨大機械腕を高く振り上げる（溜め）
            const lift = atkRatio / 0.25;
            arm.shoulderPivot.rotation.x = -0.95 * lift;
            arm.elbowPivot.rotation.x = -0.45 * lift;
          } else if (atkRatio < 0.80) {
            // 前方へ豪快に叩きつけるダブルクラッシュ！
            const slam = Math.min(1.0, (atkRatio - 0.25) / 0.22);
            arm.shoulderPivot.rotation.x = -0.95 + 1.55 * slam;
            arm.elbowPivot.rotation.x = -0.45 + 0.65 * slam;
          } else {
            const rec = (atkRatio - 0.80) / 0.20;
            arm.shoulderPivot.rotation.x = 0.60 * (1 - rec);
            arm.elbowPivot.rotation.x = 0.20 * (1 - rec);
          }
        } else {
          const swingAmp = isMoving ? 0.32 : 0.08;
          arm.shoulderPivot.rotation.x = Math.sin(t * 5.5 + phase) * swingAmp;
          arm.shoulderPivot.rotation.z = arm.side * (0.05 + Math.cos(t * 4.0 + phase) * 0.06);
          arm.elbowPivot.rotation.x = -0.15 + Math.cos(t * 5.5 + phase) * 0.15;
        }
      }

      // 巨大鉄爪（クラッシャークロー）の開閉威嚇
      const clawAngle = isAttacking ? Math.sin(t * 28.0) * 0.35 : Math.sin(t * 6.5) * 0.18;
      for (const c of this.mechaClaws) {
        c.upperClaw.rotation.x = Math.PI * 0.58 - clawAngle;
        c.lowerClaw.rotation.x = Math.PI * 0.42 + clawAngle;
      }

      // 車体の重機振動
      if (this.creatureBody) {
        this.creatureBody.position.y = isMoving ? Math.abs(Math.sin(t * 18.0)) * 0.035 : 0;
      }

    } else if (this.type === 'snake_boss') {
      // ★ステージ5最終ボス「蛇けすじー（snake_boss）」：縦に連結された8体のゾンビけすじーのうねり・尻尾・丸呑みモーション！
      const isTailAtk = (this.state === 'snake_tail');
      const isVenomAtk = (this.state === 'snake_venom');
      const isCoilWait = (this.state === 'snake_coil_wait');
      const isSwallow = (this.state === 'snake_swallow');

      const waveSpeed = isCoilWait ? 12.0 : (isMoving || isSwallow ? 7.5 : 4.2);
      const waveAmp = isCoilWait ? 0.16 : (isMoving ? 0.34 : 0.18);

      for (const seg of this.snakeSegments) {
        const phase = t * waveSpeed - seg.idx * 0.72;
        const swayX = Math.sin(phase) * waveAmp * (seg.isTail ? 1.55 : (1.0 - seg.idx * 0.08));

        if (isTailAtk) {
          // 尻尾なぎ払い攻撃：下半身〜尻尾の連結けすじーが大振りで周囲をなぎ払う
          const atkP = Math.min(1.0, this.attackTimer / 0.92);
          const whip = Math.sin(atkP * Math.PI * 2) * (seg.isTail ? 1.65 : 0.45);
          seg.pivot.position.x = seg.baseX + whip;
          seg.pivot.position.y = seg.baseY;
          seg.pivot.position.z = seg.baseZ;
          seg.pivot.rotation.y = whip * 0.55;
        } else if (isCoilWait) {
          // 無敵待機行動（丸呑みチャージ）：縦連結タワーがグッと低くバネのように縮み、黄金オーラを纏う
          const compress = 0.78 + Math.sin(t * 16.0 + seg.idx) * 0.05;
          seg.pivot.position.x = swayX * 0.6;
          seg.pivot.position.y = seg.baseY * compress;
          seg.pivot.position.z = seg.baseZ - (1 - compress) * 0.4;
          seg.pivot.rotation.x = seg.basePitch + 0.22;
          seg.pivot.rotation.y = Math.sin(phase) * 0.20;
        } else if (isSwallow) {
          // 丸呑み突進攻撃：縦に連結されたけすじーたちが前方へ水平近くまで倒れ込み大口を開けて突撃！
          seg.pivot.position.x = swayX * 0.3;
          seg.pivot.position.y = Math.max(0.35, seg.baseY * 0.62);
          seg.pivot.position.z = seg.baseZ + (4 - seg.idx) * 0.25;
          seg.pivot.rotation.x = seg.basePitch + 0.55;
        } else {
          seg.pivot.position.x = seg.baseX + swayX;
          seg.pivot.position.y = seg.baseY + Math.cos(phase * 1.3) * 0.05;
          seg.pivot.position.z = seg.baseZ;
          seg.pivot.rotation.x = seg.basePitch + (isVenomAtk ? Math.sin(Math.min(1, this.attackTimer / 1.0) * Math.PI) * 0.38 : 0);
          seg.pivot.rotation.y = Math.cos(phase) * 0.24;
          seg.pivot.rotation.z = Math.sin(phase) * 0.16;
        }

        // 各節のゾンビ腕がバタバタともがく
        if (seg.armL && seg.armR) {
          seg.armL.rotation.x = 0.5 + Math.sin(t * 10.0 + seg.idx) * 0.55;
          seg.armR.rotation.x = 0.5 + Math.cos(t * 10.0 + seg.idx) * 0.55;
        }
      }

      // 大蛇の顎の開閉（毒液噴射・無敵待機・丸呑み突進時はガバッと大きく開く！）
      if (this.snakeJaw) {
        if (isSwallow || isVenomAtk) {
          this.snakeJaw.rotation.x = 0.78;
        } else if (isCoilWait) {
          this.snakeJaw.rotation.x = 0.45 + Math.sin(t * 18.0) * 0.22;
        } else {
          this.snakeJaw.rotation.x = 0.12 + Math.abs(Math.sin(t * 4.5)) * 0.18;
        }
      }

      // 無敵オーラの回転・明滅
      if (this.snakeAuraMesh && this.snakeAuraMesh.visible) {
        this.snakeAuraMesh.rotation.y += delta * 3.5;
        this.snakeAuraMesh.material.opacity = 0.30 + Math.sin(t * 16.0) * 0.18;
      }
    }
  }

  // プレイヤーを発見した瞬間の処理（添付3のボイス＋クリーチャー咆哮を再生！）
  spotPlayer(playVoice = true) {
    if (this.hasSpottedPlayer) return;
    this.hasSpottedPlayer = true;
    this.state = 'waking';
    this.wakeTimer = 0.65;
    if (playVoice) {
      this.sound.playKesujiSpot(); // 添付3：「ケツ穴ペロペロペペロンチーノ」
      if (this.type === 'crow' && this.sound.playCrowCaw) {
        this.sound.playCrowCaw();
      } else if ((this.type === 'cerberus' || this.type === 'spider_boss') && this.sound.playDogGrowl) {
        this.sound.playDogGrowl();
      } else if (this.type === 'slime_cluster' && this.sound.playSlimeSquelch) {
        this.sound.playSlimeSquelch();
      } else if (this.type === 'beam_walker' && this.sound.playBeamCharge) {
        this.sound.playBeamCharge();
      } else if (this.type === 'mecha_boss' && this.sound.playMechaSlam) {
        this.sound.playMechaSlam();
      }
    }
  }

  // ==========================================
  // 頭頂部「丸と棒の触手」のアニメーションパターン群
  // ==========================================

  // ① 待機時のうねり（ゆっくり怪しく波打つ）
  animateTentaclesIdle() {
    const t = this.animClock * 2.6;
    for (const tc of this.tentacles) {
      const p = tc.cfg.phase;
      tc.seg1.rotation.set(0.15 + Math.sin(t + p) * 0.22, 0, tc.cfg.baseSpread + Math.cos(t * 0.8 + p) * 0.15);
      tc.seg2.rotation.set(0.20 + Math.sin(t + p - 0.8) * 0.30, 0, Math.cos(t * 0.8 + p - 0.8) * 0.22);
      tc.seg3.rotation.set(0.25 + Math.sin(t + p - 1.6) * 0.38, 0, Math.cos(t * 0.8 + p - 1.6) * 0.28);
    }
  }

  // ② 発見・威嚇時のうねり（触手がブワッと広がって前へ威嚇！）
  animateTentaclesSpot() {
    const t = this.animClock * 7.5;
    for (const tc of this.tentacles) {
      const p = tc.cfg.phase;
      tc.seg1.rotation.set(0.35 + Math.sin(t + p) * 0.25, 0, tc.cfg.baseSpread * 1.6 + Math.cos(t + p) * 0.2);
      tc.seg2.rotation.set(0.45 + Math.sin(t + p - 0.6) * 0.35, 0, Math.cos(t + p - 0.6) * 0.25);
      tc.seg3.rotation.set(0.50 + Math.sin(t + p - 1.2) * 0.45, 0, Math.cos(t + p - 1.2) * 0.3);
    }
  }

  // ③ 追跡時のうねり（獲物に向かって前方へ触手を伸ばしながら波打つ）
  animateTentaclesChase(distToPlayer) {
    const speed = this.frenzyTriggered ? 8.5 : 4.8;
    const t = this.animClock * speed;
    const forwardBend = Math.max(0.25, Math.min(0.65, 0.7 - distToPlayer * 0.08));

    for (const tc of this.tentacles) {
      const p = tc.cfg.phase;
      tc.seg1.rotation.set(forwardBend + Math.sin(t + p) * 0.28, 0, tc.cfg.baseSpread + Math.cos(t * 0.9 + p) * 0.2);
      tc.seg2.rotation.set(forwardBend * 0.8 + Math.sin(t + p - 0.7) * 0.38, 0, Math.cos(t * 0.9 + p - 0.7) * 0.28);
      tc.seg3.rotation.set(forwardBend * 0.7 + Math.sin(t + p - 1.4) * 0.48, 0, Math.cos(t * 0.9 + p - 1.4) * 0.35);
    }
  }

  // ④ 攻撃時のムチしなりモーション（後ろへ大きく反ってから前方へ高速叩きつけ！）
  animateTentaclesAttack(t) {
    for (const tc of this.tentacles) {
      if (t < 0.35) {
        // 後ろへ大きくしなる（タメ）
        const k = t / 0.35;
        tc.seg1.rotation.set(-0.65 * k, 0, tc.cfg.baseSpread * (1 + k * 0.5));
        tc.seg2.rotation.set(-0.75 * k, 0, 0);
        tc.seg3.rotation.set(-0.85 * k, 0, 0);
      } else if (t < 0.65) {
        // 前方へムチのように叩きつける！
        const k = (t - 0.35) / 0.30;
        const bend = -0.7 + 1.65 * k;
        tc.seg1.rotation.set(bend, 0, tc.cfg.baseSpread * (1.5 - k * 1.2));
        tc.seg2.rotation.set(bend * 1.1, 0, 0);
        tc.seg3.rotation.set(bend * 1.2, 0, 0);
      } else {
        // 戻る
        const k = (t - 0.65) / 0.35;
        const bend = 0.95 * (1 - k) + 0.3 * k;
        tc.seg1.rotation.set(bend, 0, tc.cfg.baseSpread);
        tc.seg2.rotation.set(bend * 0.8, 0, 0);
        tc.seg3.rotation.set(bend * 0.7, 0, 0);
      }
    }
  }

  // ⑤ 被弾時の痙攣モーション
  animateTentaclesHurt(hurtRatio) {
    const jitter = Math.sin(this.animClock * 35.0) * 0.35;
    for (const tc of this.tentacles) {
      tc.seg1.rotation.set(-0.6 * hurtRatio + jitter, 0, tc.cfg.baseSpread * 2.0 * hurtRatio);
      tc.seg2.rotation.set(-0.7 * hurtRatio - jitter, 0, jitter);
      tc.seg3.rotation.set(-0.8 * hurtRatio + jitter, 0, -jitter);
    }
  }

  // ⑥ 狂乱時の暴走うねり
  animateTentaclesFrenzy() {
    const t = this.animClock * 15.0;
    for (const tc of this.tentacles) {
      const p = tc.cfg.phase;
      tc.seg1.rotation.set(Math.sin(t + p) * 0.75, 0, Math.cos(t + p) * 0.75);
      tc.seg2.rotation.set(Math.sin(t + p - 0.8) * 0.85, 0, Math.cos(t + p - 0.8) * 0.85);
      tc.seg3.rotation.set(Math.sin(t + p - 1.6) * 0.95, 0, Math.cos(t + p - 1.6) * 0.95);
    }
  }

  // ==========================================
  // 障害物回避AI（A* Pathfinding + Multi-Ray Context Steering）
  // ==========================================
  computeNavigationAngle(delta, playerPos, stageColliders, allEnemies) {
    let targetPoint = playerPos;

    if (this.hasLineOfSight(this.position, playerPos, stageColliders)) {
      this.path = [];
    } else {
      this.pathTimer -= delta;
      if (this.pathTimer <= 0 || this.path.length === 0) {
        this.pathTimer = 0.35;
        this.path = this.findPathAStar(this.position, playerPos, stageColliders);
      }

      while (this.path.length > 0 && this.position.distanceTo(this.path[0]) < 0.65) {
        this.path.shift();
      }
      if (this.path.length > 0) {
        targetPoint = this.path[0];
      }
    }

    const desiredAngle = Math.atan2(targetPoint.x - this.position.x, targetPoint.z - this.position.z);

    const testOffsets = [
      0,
      0.35, -0.35,
      0.70, -0.70,
      1.05, -1.05,
      1.45, -1.45,
      1.90, -1.90
    ];

    let bestAngle = desiredAngle;
    let bestScore = -Infinity;

    for (const offset of testOffsets) {
      const candidateAngle = desiredAngle + offset;
      const dirX = Math.sin(candidateAngle);
      const dirZ = Math.cos(candidateAngle);

      const probeNear = new THREE.Vector3(this.position.x + dirX * 0.6, 0, this.position.z + dirZ * 0.6);
      const probeFar = new THREE.Vector3(this.position.x + dirX * 1.15, 0, this.position.z + dirZ * 1.15);

      const hitNear = this.checkCollision(probeNear, stageColliders, this.radius + 0.08);
      const hitFar = this.checkCollision(probeFar, stageColliders, this.radius + 0.05);

      if (hitNear) continue;

      let crowdPenalty = 0;
      for (const other of allEnemies) {
        if (other === this || other.isDead) continue;
        const d = probeNear.distanceTo(other.position);
        if (d < 0.85) crowdPenalty += (0.85 - d) * 2.5;
      }

      const angleDiffFromCurrent = Math.abs(this.normalizeAngle(candidateAngle - this.rotationY));
      const score = 10.0 - Math.abs(offset) * 3.2 - angleDiffFromCurrent * 0.6 - (hitFar ? 2.5 : 0) - crowdPenalty;

      if (score > bestScore) {
        bestScore = score;
        bestAngle = candidateAngle;
      }
    }

    return bestAngle;
  }

  hasLineOfSight(start, end, colliders) {
    if (!colliders || colliders.length === 0) return true;
    const dist = start.distanceTo(end);
    const steps = Math.ceil(dist / 0.35);
    const stepVec = new THREE.Vector3().subVectors(end, start).divideScalar(Math.max(1, steps));
    const p = start.clone();
    for (let i = 1; i < steps; i++) {
      p.add(stepVec);
      if (this.checkCollision(p, colliders, this.radius + 0.06)) {
        return false;
      }
    }
    return true;
  }

  findPathAStar(start, goal, colliders) {
    const cellSize = 0.6;
    const toGrid = (val) => Math.round(val / cellSize);
    const toWorld = (g) => g * cellSize;

    const sx = toGrid(start.x);
    const sz = toGrid(start.z);
    const gx = toGrid(goal.x);
    const gz = toGrid(goal.z);

    if (sx === gx && sz === gz) return [goal.clone()];

    const key = (x, z) => `${x},${z}`;
    const open = [{ x: sx, z: sz, g: 0, f: Math.hypot(gx - sx, gz - sz), parent: null }];
    const closed = new Set();
    const gMap = new Map();
    gMap.set(key(sx, sz), 0);

    const dirs = [
      { dx: 1, dz: 0, cost: 1 },
      { dx: -1, dz: 0, cost: 1 },
      { dx: 0, dz: 1, cost: 1 },
      { dx: 0, dz: -1, cost: 1 },
      { dx: 1, dz: 1, cost: 1.414 },
      { dx: -1, dz: 1, cost: 1.414 },
      { dx: 1, dz: -1, cost: 1.414 },
      { dx: -1, dz: -1, cost: 1.414 }
    ];

    let iterations = 0;
    const maxIterations = 240;
    let bestNode = open[0];
    let bestH = bestNode.f;

    while (open.length > 0 && iterations < maxIterations) {
      iterations++;
      open.sort((a, b) => a.f - b.f);
      const current = open.shift();
      const cKey = key(current.x, current.z);

      if (current.x === gx && current.z === gz) {
        bestNode = current;
        break;
      }

      closed.add(cKey);

      for (const d of dirs) {
        const nx = current.x + d.dx;
        const nz = current.z + d.dz;
        const nKey = key(nx, nz);
        if (closed.has(nKey)) continue;

        const worldPos = new THREE.Vector3(toWorld(nx), 0, toWorld(nz));
        if (Math.hypot(nx - gx, nz - gz) > 1.2) {
          if (this.checkCollision(worldPos, colliders, this.radius + 0.08)) {
            continue;
          }
        }

        const tentativeG = current.g + d.cost;
        if (!gMap.has(nKey) || tentativeG < gMap.get(nKey)) {
          gMap.set(nKey, tentativeG);
          const h = Math.hypot(gx - nx, gz - nz);
          const node = { x: nx, z: nz, g: tentativeG, f: tentativeG + h, parent: current };
          open.push(node);
          if (h < bestH) {
            bestH = h;
            bestNode = node;
          }
        }
      }
    }

    const result = [];
    let cur = bestNode;
    while (cur && cur.parent) {
      result.unshift(new THREE.Vector3(toWorld(cur.x), 0, toWorld(cur.z)));
      cur = cur.parent;
    }
    result.push(goal.clone());
    return result;
  }

  normalizeAngle(angle) {
    while (angle < -Math.PI) angle += Math.PI * 2;
    while (angle > Math.PI) angle -= Math.PI * 2;
    return angle;
  }

  turnTowards(targetAngle, maxStep) {
    const diff = this.normalizeAngle(targetAngle - this.rotationY);
    if (Math.abs(diff) <= maxStep) {
      this.rotationY = targetAngle;
    } else {
      this.rotationY += Math.sign(diff) * maxStep;
    }
    if (this.mesh) this.mesh.rotation.y = this.rotationY;
  }

  // 被弾処理（ダメージ時ボイス＆撃破時ボイス）
  takeDamage(amount, pushDir, hitPart = 'body', hitPoint = null) {
    if (this.isDead) return;

    // ★ステージ5最終ボス「蛇けすじー（snake_boss）」専用ダメージ＆ロケットランチャー撃破判定
    if (this.type === 'snake_boss') {
      if (hitPart === 'rocket') {
        // ロケットランチャーが着弾！
        if (this.state === 'snake_coil_wait') {
          // 待機行動無敵中にロケットランチャーを撃ち込むと無敵を貫通して一撃で撃破！！
          this.isInvulnerable = false;
          this.hp = 0;
          if (this.snakeAuraMesh) this.snakeAuraMesh.visible = false;
          if (this.swallowWarningGroup) this.swallowWarningGroup.visible = false;
          if (hitPoint) this.spawnBloodSplash(hitPoint, 24);
          this.flashHitMesh();
          this.die();
          return;
        } else {
          // 待機行動以外の時にロケットランチャーを当てた場合：大怯みさせてすぐ待機行動へ誘導！
          this.hp = Math.max(80, this.hp - amount);
          if (hitPoint) this.spawnBloodSplash(hitPoint, 14);
          this.flashHitMesh();
          this.sound.playKesujiDamage();
          this.snakeCycleTimer = 99.0; // 直後に無敵待機行動（チャンス）を発動させる
          this.showSpiderHint('ロケット弾命中！ トドメを刺すには【蛇けすじーが無敵待機行動（丸呑みチャージ）に入った瞬間】にロケットランチャーを撃ち込め！', 4000);
          return;
        }
      }

      // 通常銃器（ハンドガン・ショットガン）で無敵待機中／丸呑み突進中の蛇けすじーを撃った場合
      if (this.isInvulnerable) {
        if (this.sound && this.sound.playClick) {
          this.sound.playClick(this.sound.ctx ? this.sound.ctx.currentTime : 0, 920, 0.05, 0.35);
        }
        if (window.gameApp && window.gameApp.player && window.gameApp.player.hasRocketLauncher) {
          this.showSpiderHint('無敵待機行動中は通常弾が効かない！ 【ロケットランチャー】に切り替えて今すぐ撃ち込め！！', 2800);
        } else {
          this.showSpiderHint('蛇けすじーが無敵待機行動中だ！ 赤い突進ラインから横に走って丸呑み攻撃を避けろ！', 2800);
        }
        return;
      }

      // 通常状態でのダメージ蓄積（通常銃器ではHP80未満にはならず、一定ダメージで車が爆破しロケットランチャーが出現！）
      this.hp = Math.max(80, this.hp - amount);
      if (hitPoint) {
        this.spawnBloodSplash(hitPoint, hitPart === 'head' ? 10 : 6);
      }
      this.flashHitMesh();
      this.sound.playKesujiDamage();

      // 一定ダメージ（最大HPの28%＝約145ダメージ）を与えると車が爆破してロケットランチャーが出現！
      if (!this.snakeRpgTriggered && this.hp <= this.maxHp * 0.72) {
        this.snakeRpgTriggered = true;
        if (window.gameApp && window.gameApp.onSnakeDamageThresholdReached) {
          window.gameApp.onSnakeDamageThresholdReached(this);
        }
      }
      return;
    }

    // 巨大クモの無敵フェーズ（壁登り・天井潜伏・落下中）はダメージ無効
    if (this.isInvulnerable) return;

    // まだプレイヤーに気づいていなかった場合は発見状態へ移行
    if (!this.hasSpottedPlayer && this.type !== 'first') {
      this.hasSpottedPlayer = true;
    }

    this.hp -= amount;
    this.lastHitPart = hitPart;

    if (hitPoint) {
      this.spawnBloodSplash(hitPoint, hitPart === 'head' ? 10 : 6);
    }

    // 脚部への被弾蓄積で膝崩れ状態（通常ゾンビ系のみ）
    if (hitPart === 'leg' && !this.isCrawler && this.type !== 'chimera' && !this.isCollageCreature) {
      this.legDamageCount++;
      if (this.legDamageCount >= 2 && this.hp > 0) {
        this.isCrawler = true;
        this.attackRange = 1.05;
        this.updateHitboxLayout();
      }
    }

    const heavy = hitPart === 'kick' || hitPart === 'explosion' || hitPart === 'rocket' || amount >= 40;
    const wasStaggered = this.isStaggered;
    if (!wasStaggered) this.poise -= amount * ({ head: 1.25, leg: 1.9, melee: 1.5 }[hitPart] || 1);
    this.slowT = 0.3;

    // 被弾フラッシュ（白・赤に一瞬光らせてヒット確認を明確化）
    this.flashHitMesh();

    const knockbackDist = (hitPart === 'kick' ? 1.5 : heavy ? 0.7 : hitPart === 'melee' ? 0.3 : hitPart === 'head' ? 0.18 : 0.08) * (this.isBoss ? 0.2 : 1);
    const horizPush = new THREE.Vector3(pushDir.x, 0, pushDir.z);
    if (horizPush.lengthSq() > 0.001) {
      horizPush.normalize();
      const colliders = this.stageColliders;
      const stepSize = 0.05;
      const steps = Math.floor(knockbackDist / stepSize);
      let actualMove = 0;
      for (let i = 1; i <= steps; i++) {
        const testPos = this.position.clone().addScaledVector(horizPush, i * stepSize);
        if (!this.checkCollision(testPos, colliders, this.radius + 0.04)) {
          actualMove = i * stepSize;
        } else {
          break;
        }
      }
      if (actualMove > 0) {
        this.position.addScaledVector(horizPush, actualMove);
        if (this.mesh) {
          this.mesh.position.x = this.position.x;
          this.mesh.position.z = this.position.z;
        }
      }
    }

    if (this.hp <= 0) {
      // 添付2：倒されたら再生（「イクー」）
      this.die();
    } else if (this.type === 'spider_boss' && this.checkSpiderAscendTrigger()) {
      // HPが30%減少 → 無敵化して壁を登り始める
      this.sound.playKesujiDamage();
      this.startSpiderAscend();
    } else if (this.state === 'sp_stun') {
      // 落下後の隙（スタン）中は、攻撃チャンスの時間を維持
      if (heavy) this.sound.playKesujiDamage();
    } else if (hitPart === 'kick' && this.state === 'stagger') {
      this.staggerT = Math.min(this.staggerT, 0.5);
      this.sound.playKesujiDamage();
    } else if (this.poise <= 0) {
      this.sound.playKesujiDamage();
      this.stagger();
    } else if (heavy && !this.isBoss && this.state !== 'stagger') {
      this.sound.playKesujiDamage();
      this.cancelAttack();
      this.state = 'hurt';
      this.hurtTimer = 0.4;
    } else if (this.state === 'idle' || this.state === 'eating') {
      this.state = 'chase';
      this.playAction(this.getMoveAnimName(), 0.2);
    } else if (Math.random() < 0.3) this.sound.playKesujiDamage();
  }

  cancelAttack() {
    if (this.beamGroup) this.beamGroup.visible = false;
    if (this.creatureBody && this.type === 'cerberus') { this.creatureBody.position.y = 0; this.creatureBody.rotation.x = 0; }
    this.attackTimer = 0; this.attackDealt = false; this.attackCooldown = Math.max(this.attackCooldown, 0.9);
  }

  // 体幹が崩れた状態。[V] の体術で大ダメージを与えられる
  stagger() {
    this.cancelAttack();
    this.state = 'stagger';
    this.staggerT = this.isBoss ? 3.4 : 2.4;
    this.maxPoise *= 1.15; this.poise = this.maxPoise;
    this.sound.playStagger();
    if (window.gameApp) window.gameApp.onEnemyStagger(this);
  }

  // 被弾時の白赤フラッシュエフェクト
  flashHitMesh() { this.flashT = 0.12; }

  updateFlash(delta) {
    if (this.flashT === undefined || this.flashT < -1) return;
    this.flashT -= delta;
    const k = Math.max(0, this.flashT / 0.12);
    for (const m of this.modelMaterials) {
      m.material.emissive.copy(m.base).lerp(ZombieKesuji.HIT, k * 0.55);
      m.material.emissiveIntensity = m.baseI + (1 - m.baseI) * k;
    }
    if (this.flashT <= 0) this.flashT = -2;
  }

  spawnBloodSplash(origin, count = 6) {
    const fx = window.gameApp && window.gameApp.fx;
    if (!fx) return;
    const p = window.gameApp.player.position, d = new THREE.Vector3(origin.x - p.x, 0, origin.z - p.z).normalize();
    fx.blood(origin, d, count * 3, count >= 10);
    if (this.type === 'slime_cluster') fx.goo(origin, [0.05, 0.5, 0.14], 8);
    if (this.type === 'mecha_boss') fx.sparks(origin, 8, d.negate());
  }

  die() {
    this.isDead = true;
    this.state = 'dead';
    this.deathProgress = 0.0;
    this.setTargetHighlight(false);
    this.clearWebTraps();
    this.removeSpiderShadow();
    this.isInvulnerable = false;
    if (this.mesh) this.mesh.visible = true;
    if (this.currentAction) {
      this.currentAction.stop();
    }
    // 添付2：倒された時のボイス再生（「イクー」）
    this.sound.playKesujiDeath();
    this.spawnBloodDecal();
    if (window.gameApp) window.gameApp.onEnemyKilled(this);
  }

  // =========================================================
  // 巨大クモ（spider_boss）：定期的に踏むとダメージがある毒糸トラップ散布
  // =========================================================
  // =========================================================
  // 巨大クモ（spider_boss）：HP30%減少ごとに無敵化 → 壁を登って視界外へ消える
  //  → 天井から落下（床の影が予兆。移動して回避する攻略ギミック）
  // =========================================================

  // 最大HPの30%を削るごとに発動するか判定（70% / 40% / 10%）
  checkSpiderAscendTrigger() {
    if (this.isInvulnerable) return false;
    const ratio = this.hp / this.maxHp;
    let triggered = false;
    while (this.ascendIdx < this.ascendThresholds.length && ratio <= this.ascendThresholds[this.ascendIdx]) {
      this.ascendIdx++;
      triggered = true;
    }
    return triggered;
  }

  showSpiderHint(text, ms = 3200) { if (window.gameApp) window.gameApp.showSubtitle(text, ms); }

  // 無敵化して最寄りの壁へ走り出す
  startSpiderAscend() {
    this.isInvulnerable = true;
    this.state = 'sp_run';
    this.spTimer = 0;
    this.attackTimer = 0;
    this.attackDealt = false;
    this.setTargetHighlight(false);

    // 8方向を探索して最寄りの壁（障害物）を決定
    let bestDist = Infinity;
    let bestAngle = 0;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const dx = Math.sin(ang);
      const dz = Math.cos(ang);
      for (let d = 0.5; d <= 18; d += 0.4) {
        const p = new THREE.Vector3(this.position.x + dx * d, 0, this.position.z + dz * d);
        if (this.checkCollision(p, this.stageColliders, 0.3)) {
          if (d < bestDist) {
            bestDist = d;
            bestAngle = ang;
          }
          break;
        }
      }
    }
    if (bestDist === Infinity) bestDist = 0;
    this.spWallAngle = bestAngle;
    this.spRunRemain = Math.max(0, bestDist - (this.radius + 0.2));

    if (this.sound && this.sound.playDogGrowl) this.sound.playDogGrowl();
    this.showSpiderHint('巨大クモが壁を登って逃げていく…！ 天井から降ってくるぞ！ 床の影から離れろ！', 3600);
  }

  // 落下予兆の影（床に落ちる影＋赤い警告リング）を生成
  createSpiderShadow(pos) {
    this.removeSpiderShadow();
    const group = new THREE.Group();

    const discGeo = new THREE.CircleGeometry(this.SP_IMPACT_RADIUS, 28);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.25,
      depthWrite: false
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    group.add(disc);

    const ringGeo = new THREE.RingGeometry(this.SP_IMPACT_RADIUS - 0.2, this.SP_IMPACT_RADIUS, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2200,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.01;
    group.add(ring);

    group.position.set(pos.x, 0.045, pos.z);
    group.scale.set(0.4, 1, 0.4);
    this.scene.add(group);
    this.spShadow = { group, discMat, ringMat };
  }

  removeSpiderShadow() {
    if (this.spShadow) {
      this.scene.remove(this.spShadow.group);
      this.spShadow = null;
    }
  }

  updateSpiderAscendPhase(delta, playerPos, player, stageColliders) {
    this.spTimer += delta;
    const t = this.spTimer;

    // 壁へ全力ダッシュ
    if (this.state === 'sp_run') {
      this.turnTowards(this.spWallAngle, delta * 9.0);
      const step = Math.min(this.spRunRemain, 5.4 * delta);
      if (step > 0) {
        const next = this.position.clone();
        next.x += Math.sin(this.spWallAngle) * step;
        next.z += Math.cos(this.spWallAngle) * step;
        if (!this.checkCollision(next, stageColliders, this.radius * 0.9)) {
          this.position.copy(next);
          this.spRunRemain -= step;
        } else {
          this.spRunRemain = 0;
        }
      }
      this.mesh.position.set(this.position.x, 0, this.position.z);
      this.animateTentaclesFrenzy();
      if (this.spRunRemain <= 0.02 || t > 3.0) {
        this.state = 'sp_climb';
        this.spTimer = 0;
      }
      return;
    }

    // 壁をよじ登る（腹を壁に向けて頭を上へ）
    if (this.state === 'sp_climb') {
      const tiltP = Math.min(1, t / 0.45);
      const ease = tiltP * tiltP * (3 - 2 * tiltP);
      this.mesh.rotation.order = 'YXZ';
      this.mesh.rotation.set(-Math.PI / 2 * ease, this.spWallAngle, 0);
      const wx = Math.sin(this.spWallAngle);
      const wz = Math.cos(this.spWallAngle);
      const climbY = Math.max(0, (t - 0.45) * 3.6);
      this.mesh.position.set(
        this.position.x + wx * 0.65 * ease,
        climbY,
        this.position.z + wz * 0.65 * ease
      );
      this.animateTentaclesSpot();
      if (climbY >= 7.4) {
        // 視界外（天井裏）へ消える
        this.mesh.visible = false;
        this.state = 'sp_hidden';
        this.spTimer = 0;
        this.setTargetHighlight(false);
      }
      return;
    }

    // 天井裏に潜伏中（姿は見えない。天井から不気味な物音）
    if (this.state === 'sp_hidden') {
      if (t < delta * 1.5 && this.sound && this.sound.playWebShoot) this.sound.playWebShoot();
      if (t >= this.SP_HIDE_TIME) {
        this.state = 'sp_telegraph';
        this.spTimer = 0;
        this.spShadowPos.set(playerPos.x, 0, playerPos.z);
        this.createSpiderShadow(this.spShadowPos);
        if (this.sound && this.sound.playDogGrowl) this.sound.playDogGrowl();
      }
      return;
    }

    // 影が出現してプレイヤーを追尾 → 固定＆点滅（この間に移動して回避！）
    if (this.state === 'sp_telegraph') {
      const total = this.SP_TRACK_TIME + this.SP_LOCK_TIME;
      if (t < this.SP_TRACK_TIME) {
        const dx = playerPos.x - this.spShadowPos.x;
        const dz = playerPos.z - this.spShadowPos.z;
        const dist = Math.hypot(dx, dz);
        const maxStep = 4.4 * delta;
        if (dist > 0.001) {
          const k = Math.min(1, maxStep / dist);
          this.spShadowPos.x += dx * k;
          this.spShadowPos.z += dz * k;
        }
      }
      if (this.spShadow) {
        const prog = Math.min(1, t / total);
        const s = 0.4 + 0.6 * prog;
        this.spShadow.group.position.set(this.spShadowPos.x, 0.045, this.spShadowPos.z);
        this.spShadow.group.scale.set(s, 1, s);
        this.spShadow.discMat.opacity = 0.25 + 0.45 * prog;
        if (t >= this.SP_TRACK_TIME) {
          // 固定後は赤いリングが高速点滅（もうすぐ落下！）
          const blink = (Math.sin(t * 28.0) > 0) ? 0.95 : 0.25;
          this.spShadow.ringMat.opacity = blink;
        } else {
          this.spShadow.ringMat.opacity = 0.35;
        }
      }
      if (t >= total) {
        this.state = 'sp_fall';
        this.spTimer = 0;
        this.position.set(this.spShadowPos.x, 0, this.spShadowPos.z);
        this.rotationY = Math.random() * Math.PI * 2;
        this.mesh.visible = true;
        this.mesh.rotation.order = 'YXZ';
        this.mesh.rotation.set(0, this.rotationY, 0);
        this.mesh.position.set(this.position.x, 9.0, this.position.z);
      }
      return;
    }

    // 天井から落下！
    if (this.state === 'sp_fall') {
      const k = Math.min(1, t / this.SP_FALL_TIME);
      this.mesh.position.set(this.position.x, 9.0 * (1 - k * k), this.position.z);
      this.mesh.rotation.set(0, this.rotationY + k * 1.2, 0);
      if (k >= 1) {
        // 着地：衝撃波ダメージ（影の範囲内にいると被弾）＆毒糸散布
        this.mesh.position.set(this.position.x, 0, this.position.z);
        this.isInvulnerable = false;
        this.removeSpiderShadow();
        if (this.sound && this.sound.playMechaSlam) this.sound.playMechaSlam();
        const d = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);
        if (player && d < this.SP_IMPACT_RADIUS) {
          player.takeDamage(34, this.position, stageColliders, this);
          this.showSpiderHint('天井から落下してきた巨大クモに押し潰された！', 2000);
        }
        this.scatterSpiderWebs(playerPos, stageColliders);
        this.state = 'sp_stun';
        this.spTimer = 0;
      }
      return;
    }

    // 着地後の硬直（ここが攻撃チャンス！）
    if (this.state === 'sp_stun') {
      this.animateTentaclesHurt(0.5 + Math.sin(this.animClock * 6.0) * 0.3);
      if (t >= this.SP_STUN_TIME) {
        this.state = 'chase';
        this.attackCooldown = 1.0;
      }
      return;
    }
  }

  scatterSpiderWebs(playerPos, stageColliders) {
    if (this.isDead || !this.scene) return;
    if (this.sound && this.sound.playWebShoot) {
      this.sound.playWebShoot();
    }

    // 最大8個まで維持（古い糸から消去）
    while (this.webTraps.length >= 7) {
      const oldest = this.webTraps.shift();
      if (oldest && oldest.group) this.scene.remove(oldest.group);
    }

    // プレイヤー周辺およびクモとプレイヤーの中間地点に2個の毒糸トラップを散布
    const midX = (this.position.x + playerPos.x) * 0.5;
    const midZ = (this.position.z + playerPos.z) * 0.5;
    const angleToPlayer = Math.atan2(playerPos.x - this.position.x, playerPos.z - this.position.z);
    const sideAngle = angleToPlayer + (Math.random() > 0.5 ? 1 : -1) * 0.55;

    const targetCoords = [
      new THREE.Vector3(
        playerPos.x + Math.sin(sideAngle) * 1.15,
        0.03,
        playerPos.z + Math.cos(sideAngle) * 1.15
      ),
      new THREE.Vector3(
        midX + (Math.random() - 0.5) * 2.2,
        0.03,
        midZ + (Math.random() - 0.5) * 2.2
      )
    ];

    for (const pos of targetCoords) {
      // 壁の中に入らないようチェック
      if (stageColliders && this.checkCollision(pos, stageColliders, 0.5)) continue;

      const webGroup = new THREE.Group();
      webGroup.position.copy(pos);

      // 1. 粘着性の毒糸ベース円盤
      const discGeo = new THREE.CircleGeometry(1.02, 8);
      discGeo.rotateX(-Math.PI / 2);
      const discMat = new THREE.MeshBasicMaterial({
        color: 0xd8b8e8,
        transparent: true,
        opacity: 0.34,
        depthWrite: false
      });
      webGroup.add(new THREE.Mesh(discGeo, discMat));

      // 2. 放射状＆同心八角形のクモの巣ライン（赤紫＆白の発光糸）
      const linePts = [];
      const spokes = 8;
      const rings = [0.35, 0.68, 1.0];
      for (let s = 0; s < spokes; s++) {
        const a1 = (s / spokes) * Math.PI * 2;
        const a2 = ((s + 1) / spokes) * Math.PI * 2;
        linePts.push(new THREE.Vector3(0, 0.01, 0));
        linePts.push(new THREE.Vector3(Math.cos(a1) * 1.02, 0.01, Math.sin(a1) * 1.02));

        for (const r of rings) {
          linePts.push(new THREE.Vector3(Math.cos(a1) * r, 0.01, Math.sin(a1) * r));
          linePts.push(new THREE.Vector3(Math.cos(a2) * r, 0.01, Math.sin(a2) * r));
        }
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xff55aa,
        transparent: true,
        opacity: 0.88
      });
      webGroup.add(new THREE.LineSegments(lineGeo, lineMat));

      // 3. 中央の赤い毒液コア
      const coreMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 6, 5),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.1, 0.3) })
      );
      coreMesh.position.y = 0.04;
      webGroup.add(coreMesh);

      webGroup.scale.set(0.1, 0.1, 0.1);
      this.scene.add(webGroup);

      this.webTraps.push({
        group: webGroup,
        pos: pos.clone(),
        radius: 0.96,
        age: 0,
        maxLife: 14.0,
        discMat,
        lineMat
      });
    }
  }

  updateWebTraps(delta, playerPos, player, stageColliders) {
    if (!this.webTraps || this.webTraps.length === 0) return;

    for (let i = this.webTraps.length - 1; i >= 0; i--) {
      const trap = this.webTraps[i];
      trap.age += delta;

      // 射出直後の展開アニメーション
      if (trap.age < 0.28) {
        const s = Math.min(1.0, trap.age / 0.28);
        trap.group.scale.set(s, s, s);
      } else {
        const pulse = 1.0 + Math.sin((this.animClock + i) * 6.0) * 0.04;
        trap.group.scale.set(pulse, 1.0, pulse);

        // プレイヤーが糸を踏んだか判定（展開完了後）
        if (player && !player.isDead && !player.isDamaged) {
          const dist = Math.hypot(playerPos.x - trap.pos.x, playerPos.z - trap.pos.z);
          if (dist < trap.radius) {
            player.takeDamage(10, trap.pos, stageColliders, null);
            this.showSpiderHint('毒グモの糸を踏んでしまった！', 1600);
          }
        }
      }

      // 消滅フェードアウト
      if (trap.age > trap.maxLife - 2.0) {
        const remain = Math.max(0, (trap.maxLife - trap.age) / 2.0);
        if (trap.discMat) trap.discMat.opacity = 0.34 * remain;
        if (trap.lineMat) trap.lineMat.opacity = 0.88 * remain;
      }

      if (trap.age >= trap.maxLife) {
        this.scene.remove(trap.group);
        this.webTraps.splice(i, 1);
      }
    }
  }

  clearWebTraps() {
    if (!this.webTraps) return;
    for (const trap of this.webTraps) {
      if (trap.group && this.scene) {
        this.scene.remove(trap.group);
      }
    }
    this.webTraps = [];
  }

  // =========================================================
  // ステージ5最終ボス「蛇けすじー（snake_boss）」専用アクション：
  // 1. 毒液攻撃 (snake_venom)
  // 2. 尻尾攻撃 (snake_tail)
  // 3. 一定時間無敵で待機行動 (snake_coil_wait) → 丸呑み即死攻撃 (snake_swallow)
  // =========================================================
  startSnakeCoilWait(playerPos, player) {
    this.state = 'snake_coil_wait';
    this.snakeWaitTimer = 0;
    this.isInvulnerable = true;
    if (this.snakeAuraMesh) this.snakeAuraMesh.visible = true;

    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const ang = Math.atan2(dx, dz);
    this.rotationY = ang;
    this.mesh.rotation.y = ang;
    this.snakeSwallowDir.set(Math.sin(ang), 0, Math.cos(ang));

    if (this.swallowWarningGroup) {
      this.swallowWarningGroup.visible = true;
      this.swallowWarningGroup.position.set(this.position.x, 0.02, this.position.z);
      this.swallowWarningGroup.rotation.set(0, ang, 0);
    }

    if (this.sound && this.sound.playBeamCharge) this.sound.playBeamCharge();

    if (player && player.hasRocketLauncher) {
      this.showSpiderHint('大チャンス！！ 蛇けすじーが無敵待機行動（丸呑みチャージ）に入った！ 今すぐ【ロケットランチャー】を撃ち込め！（赤い突進ラインからは離れろ！）', 4000);
    } else {
      this.showSpiderHint('危険！！ 蛇けすじーが無敵待機行動に入った！ 赤い突進ラインから横へ移動して【丸呑み即死攻撃】を避けろ！！', 4000);
    }
  }

  updateSnakeBossSpecialState(delta, playerPos, player, stageColliders) {
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const distToPlayer = Math.hypot(dx, dz);

    // ① 毒液攻撃（snake_venom）：縦連結けすじーの上顎から3連の猛毒液弾を噴射！
    if (this.state === 'snake_venom') {
      this.attackTimer += delta;
      this.turnTowards(Math.atan2(dx, dz), delta * 6.5);
      this.animateTentaclesAttack(Math.min(1, this.attackTimer / 1.0));

      if (!this.attackDealt && this.attackTimer >= 0.42) {
        this.attackDealt = true;
        this.spawnSnakeVenomVolley(playerPos);
      }
      if (this.attackTimer >= 1.05) {
        this.state = 'chase';
        this.attackCooldown = 1.65;
      }
      return;
    }

    // ② 尻尾攻撃（snake_tail）：連結けすじーの長い大蛇尻尾で周囲360度をなぎ払う！
    if (this.state === 'snake_tail') {
      this.attackTimer += delta;
      this.rotationY += delta * 6.8;
      this.mesh.rotation.y = this.rotationY;

      if (!this.attackDealt && this.attackTimer >= 0.35 && this.attackTimer <= 0.78) {
        if (distToPlayer <= 4.35 && player && !player.isDead) {
          this.attackDealt = true;
          player.takeDamage(25, this.position, stageColliders, this);
          this.showSpiderHint('蛇けすじーの連結尻尾なぎ払い攻撃を食らった！', 2000);
        }
      }
      if (this.attackTimer >= 0.95) {
        this.state = 'chase';
        this.attackCooldown = 1.55;
      }
      return;
    }

    // ③ 一定時間無敵で待機行動（snake_coil_wait）：ここがロケットランチャー撃ち込みの唯一にして最大の好機！
    if (this.state === 'snake_coil_wait') {
      this.snakeWaitTimer += delta;
      this.isInvulnerable = true;

      // 前半2.3秒はプレイヤーの方向へ丸呑み突進ラインを追尾、後半1.9秒は方向ロックして高速点滅（回避猶予）！
      const trackDuration = this.SNAKE_WAIT_DURATION - 1.85;
      if (this.snakeWaitTimer < trackDuration) {
        this.turnTowards(Math.atan2(dx, dz), delta * 3.8);
        this.snakeSwallowDir.set(Math.sin(this.rotationY), 0, Math.cos(this.rotationY));
      }

      if (this.swallowWarningGroup) {
        this.swallowWarningGroup.visible = true;
        this.swallowWarningGroup.position.set(this.position.x, 0.02, this.position.z);
        this.swallowWarningGroup.rotation.set(0, this.rotationY, 0);
        if (this.swallowWarningMat) {
          const blink = this.snakeWaitTimer >= trackDuration
            ? (Math.sin(this.snakeWaitTimer * 32.0) > 0 ? 0.82 : 0.18)
            : (0.32 + Math.sin(this.snakeWaitTimer * 10.0) * 0.12);
          this.swallowWarningMat.opacity = blink;
        }
      }

      this.animateTentaclesSpot();

      // 待機時間終了 → 丸呑み即死突進（snake_swallow）発動！
      if (this.snakeWaitTimer >= this.SNAKE_WAIT_DURATION) {
        this.state = 'snake_swallow';
        this.snakeSwallowTimer = 0;
        if (this.sound && this.sound.playMechaSlam) this.sound.playMechaSlam();
      }
      return;
    }

    // ④ 丸呑み攻撃（snake_swallow）：超高速の直線大口突進！ 避けないと即ゲームオーバー！
    if (this.state === 'snake_swallow') {
      this.snakeSwallowTimer += delta;
      const lungeSpeed = 19.5;
      const stepVec = this.snakeSwallowDir.clone().multiplyScalar(lungeSpeed * delta);
      const nextPos = this.position.clone().add(stepVec);

      if (!this.checkCollision(nextPos, stageColliders, this.radius * 0.85)) {
        this.position.copy(nextPos);
        this.mesh.position.x = this.position.x;
        this.mesh.position.z = this.position.z;
      }

      // 突進経路上でプレイヤーが避けきれず接触したら「丸呑み」で即ゲームオーバー！！
      const hitDist = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);
      if (player && !player.isDead && hitDist < 1.85 && player.dodgeT > 0.02) player.takeDamage(1, this.position, stageColliders, this); // 見切り
      else if (player && !player.isDead && hitDist < 1.85 && player.debugMode) player.takeDamage(999, this.position, stageColliders, this);
      else if (player && !player.isDead && hitDist < 1.85) {
        if (this.swallowWarningGroup) this.swallowWarningGroup.visible = false;
        if (this.snakeAuraMesh) this.snakeAuraMesh.visible = false;
        player.hp = 0;
        player.isDead = true;
        if (window.gameApp && window.gameApp.triggerSnakeSwallowGameOver) {
          window.gameApp.triggerSnakeSwallowGameOver();
        }
        return;
      }

      if (this.snakeSwallowTimer >= 0.92) {
        // 丸呑み突進終了 → 無敵解除して通常追跡へ戻る
        this.isInvulnerable = false;
        if (this.snakeAuraMesh) this.snakeAuraMesh.visible = false;
        if (this.swallowWarningGroup) this.swallowWarningGroup.visible = false;
        this.state = 'chase';
        this.attackCooldown = 1.6;
      }
      return;
    }
  }

  // 蛇けすじーの3方向・猛毒液弾を発射
  spawnSnakeVenomVolley(playerPos) {
    if (!this.scene || this.isDead) return;
    if (this.sound && this.sound.playSlimeSquelch) this.sound.playSlimeSquelch();

    const origin = new THREE.Vector3(
      this.position.x + Math.sin(this.rotationY) * 0.75,
      2.65,
      this.position.z + Math.cos(this.rotationY) * 0.75
    );
    const baseAngle = Math.atan2(playerPos.x - origin.x, playerPos.z - origin.z);
    const dist = Math.max(3.0, Math.min(14.0, Math.hypot(playerPos.x - origin.x, playerPos.z - origin.z)));
    const flightTime = 0.75;

    [-0.22, 0, 0.22].forEach(spread => {
      const ang = baseAngle + spread;
      const targetX = origin.x + Math.sin(ang) * dist;
      const targetZ = origin.z + Math.cos(ang) * dist;

      const globGroup = new THREE.Group();
      globGroup.position.copy(origin);
      const globMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 3.2, 0.2) });
      const globMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), globMat);
      globGroup.add(globMesh);
      this.scene.add(globGroup);

      this.venomProjectiles.push({
        state: 'flying',
        group: globGroup,
        pos: origin.clone(),
        vel: new THREE.Vector3(
          (targetX - origin.x) / flightTime,
          -origin.y / flightTime + 0.5 * 9.8 * flightTime,
          (targetZ - origin.z) / flightTime
        ),
        age: 0,
        maxLife: 5.5
      });
    });
  }

  updateVenomProjectiles(delta, playerPos, player, stageColliders) {
    if (!this.venomProjectiles || this.venomProjectiles.length === 0) return;

    for (let i = this.venomProjectiles.length - 1; i >= 0; i--) {
      const v = this.venomProjectiles[i];
      v.age += delta;

      if (v.state === 'flying') {
        v.vel.y -= 9.8 * delta;
        v.pos.addScaledVector(v.vel, delta);
        v.group.position.copy(v.pos);

        // 空中でプレイヤーに直撃したか判定
        if (player && !player.isDead && Math.hypot(playerPos.x - v.pos.x, playerPos.z - v.pos.z) < 0.85 && v.pos.y < 1.9) {
          player.takeDamage(16, v.pos, stageColliders, this);
          this.showSpiderHint('蛇けすじーの猛毒液弾を浴びた！', 1800);
          this.scene.remove(v.group);
          this.venomProjectiles.splice(i, 1);
          continue;
        }

        // 着弾したら床に広がる猛毒沼（パドル）に変化
        if (v.pos.y <= 0.05) {
          v.state = 'puddle';
          v.pos.y = 0.03;
          v.group.position.copy(v.pos);
          while (v.group.children.length > 0) v.group.remove(v.group.children[0]);
          const puddleGeo = new THREE.PlaneGeometry(2.7, 2.7);
          puddleGeo.rotateX(-Math.PI / 2);
          if (window.gameApp) window.gameApp.fx.goo(v.pos, [0.12, 0.9, 0.08], 14);
          const puddleMat = new THREE.MeshBasicMaterial({
            map: Mats.decal('pool'),
            color: new THREE.Color(0.12, 0.75, 0.04),
            transparent: true,
            opacity: 0.85,
            depthWrite: false
          });
          v.puddleMat = puddleMat;
          v.group.add(new THREE.Mesh(puddleGeo, puddleMat));
        }
      } else if (v.state === 'puddle') {
        if (player && !player.isDead && !player.isDamaged) {
          if (Math.hypot(playerPos.x - v.pos.x, playerPos.z - v.pos.z) < 1.05) {
            player.takeDamage(12, v.pos, stageColliders, this);
            this.showSpiderHint('猛毒液の沼を踏んでしまった！', 1600);
          }
        }
        if (v.age > v.maxLife - 1.5 && v.puddleMat) {
          v.puddleMat.opacity = Math.max(0, 0.85 * ((v.maxLife - v.age) / 1.5));
        }
      }

      if (v.age >= v.maxLife) {
        this.scene.remove(v.group);
        this.venomProjectiles.splice(i, 1);
      }
    }
  }

  clearVenomProjectiles() {
    if (!this.venomProjectiles) return;
    for (const v of this.venomProjectiles) {
      if (v.group && this.scene) this.scene.remove(v.group);
    }
    this.venomProjectiles = [];
  }

  spawnBloodDecal() {
    const fx = window.gameApp && window.gameApp.fx;
    if (fx) fx.decal('pool', this.position, (this.type === 'crow' ? 1.0 : 2.0) * Math.max(1, this.radius * 1.8), [0.045, 0.002, 0.003], 0.94, 2.4);
  }

  // 胴体・頭部・脚部の高精度ヒットボックスを作成（ゾンビ・3つ首犬・カラス・巨大クモ全対応！）
  setupHitboxes() {
    this.hitboxes = [];
    this.hitboxGroup = new THREE.Group();
    this.hitboxGroup.name = 'ZombieHitboxes';
    this.hitboxGroup.visible = false; // 描画せずレイキャストだけに使う

    // 完全透明だがRaycastには確実にヒットするマテリアル
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      wireframe: false
    });

    if (this.type === 'cerberus') {
      // 犬型3つ首クリーチャーのヒットボックス（前方の3つ首＋四足胴体）
      const headsGeo = new THREE.SphereGeometry(0.38, 10, 10);
      this.hitboxHead = new THREE.Mesh(headsGeo, hitMat);
      this.hitboxHead.position.set(0, 0.72, 0.48);
      this.hitboxHead.userData = { isHitbox: true, enemy: this, hitPart: 'head' };
      this.hitboxGroup.add(this.hitboxHead);
      this.hitboxes.push(this.hitboxHead);

      const dogBodyGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.75, 10);
      this.hitboxUpperTorso = new THREE.Mesh(dogBodyGeo, hitMat);
      this.hitboxUpperTorso.position.set(0, 0.50, -0.05);
      this.hitboxUpperTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
      this.hitboxGroup.add(this.hitboxUpperTorso);
      this.hitboxes.push(this.hitboxUpperTorso);

      this.mesh.add(this.hitboxGroup);
      return;
    }

    if (this.type === 'crow') {
      // カラス型けすじーのヒットボックス（this.mesh自体がflyHeightにあるためローカル原点付近に配置）
      const crowHeadGeo = new THREE.SphereGeometry(0.26, 10, 10);
      this.hitboxHead = new THREE.Mesh(crowHeadGeo, hitMat);
      this.hitboxHead.position.set(0, 0.12, 0.24);
      this.hitboxHead.userData = { isHitbox: true, enemy: this, hitPart: 'head' };
      this.hitboxGroup.add(this.hitboxHead);
      this.hitboxes.push(this.hitboxHead);

      const crowBodyGeo = new THREE.SphereGeometry(0.44, 10, 10);
      this.hitboxUpperTorso = new THREE.Mesh(crowBodyGeo, hitMat);
      this.hitboxUpperTorso.position.set(0, 0.0, 0.0);
      this.hitboxUpperTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
      this.hitboxGroup.add(this.hitboxUpperTorso);
      this.hitboxes.push(this.hitboxUpperTorso);

      this.mesh.add(this.hitboxGroup);
      return;
    }

    if (this.type === 'spider_boss') {
      // 巨大クモボスのヒットボックス（正面の超巨大けすじー顔＋巨大なクモ胴体・腹部）
      const bossHeadGeo = new THREE.SphereGeometry(0.55, 12, 12);
      this.hitboxHead = new THREE.Mesh(bossHeadGeo, hitMat);
      this.hitboxHead.position.set(0, 1.15, 0.78);
      this.hitboxHead.userData = { isHitbox: true, enemy: this, hitPart: 'head' };
      this.hitboxGroup.add(this.hitboxHead);
      this.hitboxes.push(this.hitboxHead);

      const bossThoraxGeo = new THREE.CylinderGeometry(0.95, 0.95, 1.35, 12);
      this.hitboxUpperTorso = new THREE.Mesh(bossThoraxGeo, hitMat);
      this.hitboxUpperTorso.position.set(0, 0.85, 0.05);
      this.hitboxUpperTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
      this.hitboxGroup.add(this.hitboxUpperTorso);
      this.hitboxes.push(this.hitboxUpperTorso);

      const bossAbdGeo = new THREE.SphereGeometry(0.95, 10, 10);
      this.hitboxLowerTorso = new THREE.Mesh(bossAbdGeo, hitMat);
      this.hitboxLowerTorso.position.set(0, 0.95, -0.92);
      this.hitboxLowerTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
      this.hitboxGroup.add(this.hitboxLowerTorso);
      this.hitboxes.push(this.hitboxLowerTorso);

      this.mesh.add(this.hitboxGroup);
      return;
    }

    if (this.type === 'slime_cluster') {
      // スライムけすじー集合体のヒットボックス（伸縮・蛇行に合わせて毎フレーム位置が変動する！）
      const slimeHeadGeo = new THREE.SphereGeometry(0.32, 10, 10);
      this.hitboxHead = new THREE.Mesh(slimeHeadGeo, hitMat);
      this.hitboxHead.position.set(0, 1.05, 0.18);
      this.hitboxHead.userData = { isHitbox: true, enemy: this, hitPart: 'head' };
      this.hitboxGroup.add(this.hitboxHead);
      this.hitboxes.push(this.hitboxHead);

      const slimeBodyGeo = new THREE.SphereGeometry(0.48, 10, 10);
      this.hitboxUpperTorso = new THREE.Mesh(slimeBodyGeo, hitMat);
      this.hitboxUpperTorso.position.set(0, 0.72, 0);
      this.hitboxUpperTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
      this.hitboxGroup.add(this.hitboxUpperTorso);
      this.hitboxes.push(this.hitboxUpperTorso);

      this.mesh.add(this.hitboxGroup);
      return;
    }

    if (this.type === 'beam_walker') {
      // 目玉触手けすじー（巨大顔＋小さなローポリ足）のヒットボックス
      const eyeCoreGeo = new THREE.SphereGeometry(0.36, 10, 10);
      this.hitboxHead = new THREE.Mesh(eyeCoreGeo, hitMat);
      this.hitboxHead.position.set(0, 0.94, 0.36);
      this.hitboxHead.userData = { isHitbox: true, enemy: this, hitPart: 'head' };
      this.hitboxGroup.add(this.hitboxHead);
      this.hitboxes.push(this.hitboxHead);

      const giantFaceGeo = new THREE.CylinderGeometry(0.54, 0.48, 0.95, 10);
      this.hitboxUpperTorso = new THREE.Mesh(giantFaceGeo, hitMat);
      this.hitboxUpperTorso.position.set(0, 0.76, 0.02);
      this.hitboxUpperTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
      this.hitboxGroup.add(this.hitboxUpperTorso);
      this.hitboxes.push(this.hitboxUpperTorso);

      this.mesh.add(this.hitboxGroup);
      return;
    }

    if (this.type === 'mecha_boss') {
      // ステージ3最終ボス（キャタピラ機甲巨大けすじー）のヒットボックス
      const mechaHeadGeo = new THREE.SphereGeometry(0.52, 12, 12);
      this.hitboxHead = new THREE.Mesh(mechaHeadGeo, hitMat);
      this.hitboxHead.position.set(0, 2.48, 0.08);
      this.hitboxHead.userData = { isHitbox: true, enemy: this, hitPart: 'head' };
      this.hitboxGroup.add(this.hitboxHead);
      this.hitboxes.push(this.hitboxHead);

      const mechaTorsoGeo = new THREE.CylinderGeometry(0.96, 0.92, 1.45, 12);
      this.hitboxUpperTorso = new THREE.Mesh(mechaTorsoGeo, hitMat);
      this.hitboxUpperTorso.position.set(0, 1.65, 0.05);
      this.hitboxUpperTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
      this.hitboxGroup.add(this.hitboxUpperTorso);
      this.hitboxes.push(this.hitboxUpperTorso);

      const mechaChassisGeo = new THREE.BoxGeometry(1.75, 0.90, 1.85);
      this.hitboxLowerTorso = new THREE.Mesh(mechaChassisGeo, hitMat);
      this.hitboxLowerTorso.position.set(0, 0.50, 0.0);
      this.hitboxLowerTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
      this.hitboxGroup.add(this.hitboxLowerTorso);
      this.hitboxes.push(this.hitboxLowerTorso);

      this.mesh.add(this.hitboxGroup);
      return;
    }

    if (this.type === 'snake_boss') {
      // ステージ5真最終ボス（縦に複数体連結した蛇けすじー）のヒットボックス
      const snakeHeadGeo = new THREE.SphereGeometry(0.75, 12, 12);
      this.hitboxHead = new THREE.Mesh(snakeHeadGeo, hitMat);
      this.hitboxHead.position.set(0, 3.05, 0.45);
      this.hitboxHead.userData = { isHitbox: true, enemy: this, hitPart: 'head' };
      this.hitboxGroup.add(this.hitboxHead);
      this.hitboxes.push(this.hitboxHead);

      const snakeTowerGeo = new THREE.CylinderGeometry(1.15, 1.25, 2.9, 12);
      this.hitboxUpperTorso = new THREE.Mesh(snakeTowerGeo, hitMat);
      this.hitboxUpperTorso.position.set(0, 1.55, 0.05);
      this.hitboxUpperTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
      this.hitboxGroup.add(this.hitboxUpperTorso);
      this.hitboxes.push(this.hitboxUpperTorso);

      const snakeTailGeo = new THREE.BoxGeometry(1.45, 1.10, 2.8);
      this.hitboxLowerTorso = new THREE.Mesh(snakeTailGeo, hitMat);
      this.hitboxLowerTorso.position.set(0, 0.55, -1.45);
      this.hitboxLowerTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
      this.hitboxGroup.add(this.hitboxLowerTorso);
      this.hitboxes.push(this.hitboxLowerTorso);

      this.mesh.add(this.hitboxGroup);
      return;
    }

    // 1. 頭部ヒットボックス（球体：Y = 1.38〜1.74m）
    const headGeo = new THREE.SphereGeometry(0.28, 10, 10);
    this.hitboxHead = new THREE.Mesh(headGeo, hitMat);
    this.hitboxHead.position.set(0, 1.54, 0.02);
    this.hitboxHead.userData = { isHitbox: true, enemy: this, hitPart: 'head' };
    this.hitboxGroup.add(this.hitboxHead);
    this.hitboxes.push(this.hitboxHead);

    // 2. 胸部・上胴体ヒットボックス（円柱：Y = 0.95〜1.40m、半径0.42mで確実に胴打ちヒット）
    const upperTorsoGeo = new THREE.CylinderGeometry(0.42, 0.40, 0.45, 12);
    this.hitboxUpperTorso = new THREE.Mesh(upperTorsoGeo, hitMat);
    this.hitboxUpperTorso.position.set(0, 1.18, 0.0);
    this.hitboxUpperTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
    this.hitboxGroup.add(this.hitboxUpperTorso);
    this.hitboxes.push(this.hitboxUpperTorso);

    // 3. 腹部・腰部ヒットボックス（円柱：Y = 0.65〜0.98m、半径0.40m）
    const lowerTorsoGeo = new THREE.CylinderGeometry(0.40, 0.36, 0.35, 12);
    this.hitboxLowerTorso = new THREE.Mesh(lowerTorsoGeo, hitMat);
    this.hitboxLowerTorso.position.set(0, 0.80, 0.0);
    this.hitboxLowerTorso.userData = { isHitbox: true, enemy: this, hitPart: 'body' };
    this.hitboxGroup.add(this.hitboxLowerTorso);
    this.hitboxes.push(this.hitboxLowerTorso);

    // 4. 脚部ヒットボックス（円柱：Y = 0.05〜0.65m、半径0.34m）
    const legsGeo = new THREE.CylinderGeometry(0.34, 0.30, 0.60, 12);
    this.hitboxLegs = new THREE.Mesh(legsGeo, hitMat);
    this.hitboxLegs.position.set(0, 0.35, 0.0);
    this.hitboxLegs.userData = { isHitbox: true, enemy: this, hitPart: 'leg' };
    this.hitboxGroup.add(this.hitboxLegs);
    this.hitboxes.push(this.hitboxLegs);

    this.mesh.add(this.hitboxGroup);
  }

  // 匍匐（這いずり）状態変化時のヒットボックス位置調整
  updateHitboxLayout() {
    if (!this.hitboxHead || !this.hitboxUpperTorso || !this.hitboxLowerTorso || !this.hitboxLegs) return;
    if (this.isCrawler) {
      this.hitboxHead.position.set(0, 0.70, 0.40);
      this.hitboxUpperTorso.position.set(0, 0.52, 0.12);
      this.hitboxLowerTorso.position.set(0, 0.42, -0.22);
      this.hitboxLegs.position.set(0, 0.28, -0.58);
    } else {
      this.hitboxHead.position.set(0, 1.54, 0.02);
      this.hitboxUpperTorso.position.set(0, 1.18, 0.0);
      this.hitboxLowerTorso.position.set(0, 0.80, 0.0);
      this.hitboxLegs.position.set(0, 0.35, 0.0);
    }
  }

  // 照準の可視化はHUDのクロスヘア側で行う
  setTargetHighlight(on, hitPart = 'body') { this.isTargeted = on && !this.isDead; this.targetedHitPart = hitPart; }

  destroy() {
    this.setTargetHighlight(false);
    this.clearWebTraps();
    this.clearVenomProjectiles();
    this.removeSpiderShadow();
    if (this.swallowWarningGroup) {
      this.scene.remove(this.swallowWarningGroup);
      this.swallowWarningGroup = null;
    }
    if (this.mesh) {
      this.scene.remove(this.mesh);
    }
  }

  checkCollision(targetPos, colliders, customRadius) {
    if (!colliders) return false;
    const r = customRadius !== undefined ? customRadius : this.radius;
    for (const box of colliders) {
      if (
        targetPos.x + r > box.min.x &&
        targetPos.x - r < box.max.x &&
        targetPos.z + r > box.min.z &&
        targetPos.z - r < box.max.z
      ) {
        return true;
      }
    }
    return false;
  }
}

ZombieKesuji.HIT = new THREE.Color(1, 0.08, 0.05);
window.ZombieKesuji = ZombieKesuji;
