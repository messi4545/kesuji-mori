// K-CITY INCIDENT REMAKE - ステージ用パーツキット
// 部品はマテリアルごとに1メッシュへ結合し、小物を大量に置いても描画回数が増えないようにする

class Kit {
  constructor(lights = null) {
    this.buckets = new Map();
    this.stack = [new THREE.Matrix4()];
    this.lights = lights;
    this.extra = [];      // 結合しない個別オブジェクト
    this.colliders = [];
    this.seed = 7;
  }

  rnd(a = 0, b = 1) { this.seed = (this.seed * 16807) % 2147483647; return a + (this.seed % 100000) / 100000 * (b - a); }
  get m() { return this.stack[this.stack.length - 1]; }

  // ローカル座標系を積んで fn の中の部品をまとめて配置
  at(x, y, z, ry, fn, rx = 0, rz = 0) {
    const l = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    this.stack.push(this.m.clone().multiply(l));
    fn();
    this.stack.pop();
    return this;
  }

  put(matName, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mx = this.m.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
    let b = this.buckets.get(matName);
    if (!b) this.buckets.set(matName, b = { p: [], n: [], u: [], i: [], c: 0 });
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mx);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(mx); b.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); b.n.push(v.x, v.y, v.z);
      b.u.push(U.getX(i), U.getY(i));
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) b.i.push(geo.index.getX(i) + b.c);
    else for (let i = 0; i < P.count; i++) b.i.push(i + b.c);
    b.c += P.count;
    geo.dispose();
    return this;
  }

  uvs(matName) { const m = Mats.get(matName); return m ? m.userData.uvScale || 1 : 1; }

  // 角を丸めた箱（ハイライトが乗って立体的に見える）。bevel=0で通常の箱
  box(mat, w, h, d, x = 0, y = 0, z = 0, ry = 0, bevel = -1, rx = 0, rz = 0) {
    const b = bevel < 0 ? Math.min(0.03, Math.min(w, h, d) * 0.22) : bevel;
    return this.put(mat, Kit.boxGeo(w, h, d, b, this.uvs(mat), this.rnd(0, 4), this.rnd(0, 4)), x, y, z, rx, ry, rz);
  }

  static boxGeo(w, h, d, b, k = 1, ox = 0, oy = 0) {
    const s = b > 0.004 ? 3 : 1;
    const g = new THREE.BoxGeometry(w, h, d, s, s, s);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const p = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      if (s === 3) {
        const snap = (v, H) => (Math.abs(v) > H * 0.6 ? Math.sign(v) * H : Math.sign(v) * (H - b));
        p.set(snap(p.x, hw), snap(p.y, hh), snap(p.z, hd));
        q.set(Math.max(-hw + b, Math.min(hw - b, p.x)), Math.max(-hh + b, Math.min(hh - b, p.y)), Math.max(-hd + b, Math.min(hd - b, p.z)));
        const face = n.clone();
        n.subVectors(p, q).normalize();
        p.copy(q).addScaledVector(n, b);
        P.setXYZ(i, p.x, p.y, p.z); N.setXYZ(i, n.x, n.y, n.z);
        n.copy(face);
      }
      if (Math.abs(n.y) > 0.5) U.setXY(i, p.x * k + ox, p.z * k + oy);
      else if (Math.abs(n.x) > 0.5) U.setXY(i, p.z * k + ox, p.y * k + oy);
      else U.setXY(i, p.x * k + ox, p.y * k + oy);
    }
    return g;
  }

  cyl(mat, r1, r2, h, x = 0, y = 0, z = 0, { seg = 16, rx = 0, ry = 0, rz = 0, open = false } = {}) {
    const g = new THREE.CylinderGeometry(r1, r2, h, seg, 1, open);
    const U = g.attributes.uv, k = this.uvs(mat), c = Math.max(1, Math.round(Math.PI * 2 * Math.max(r1, r2) * k));
    for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * c, U.getY(i) * h * k);
    return this.put(mat, g, x, y, z, rx, ry, rz);
  }

  sph(mat, r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)); g.scale(sx, sy, sz); g.computeVertexNormals();
    return this.put(mat, g, x, y, z);
  }

  tor(mat, R, r, x, y, z, rx = 0, ry = 0, rz = 0) { return this.put(mat, new THREE.TorusGeometry(R, r, 8, 22), x, y, z, rx, ry, rz); }

  // 2点を結ぶ棒（パイプ・枝・ケーブル）
  rod(mat, a, b, r = 0.03, r2 = r, seg = 8) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const g = new THREE.CylinderGeometry(r2, r, len, seg, 1);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())));
    const mid = A.add(B).multiplyScalar(0.5);
    return this.put(mat, g, mid.x, mid.y, mid.z);
  }

  tube(mat, pts, r = 0.03, seg = 24) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    return this.put(mat, new THREE.TubeGeometry(c, seg, r, 7, false));
  }

  plane(mat, w, h, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    const U = g.attributes.uv, k = this.uvs(mat);
    for (let i = 0; i < U.count; i++) U.setXY(i, (U.getX(i) - 0.5) * w * k, (U.getY(i) - 0.5) * h * k);
    return this.put(mat, g, x, y, z, rx, ry, rz);
  }

  mesh(m) { m.applyMatrix4(this.m); this.extra.push(m); return m; }

  // 看板・張り紙
  sign(lines, w, h, x, y, z, ry = 0, opts = {}) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), Mats.sign(lines, Object.assign({ w: 512, h: Math.max(64, Math.round(512 * h / w)) }, opts)));
    m.position.set(x, y, z); m.rotation.y = ry;
    m.updateMatrix(); m.matrixAutoUpdate = true;
    return this.mesh(m);
  }

  // 接地影（置いた物が浮いて見えるのを防ぐ）
  shade(x, z, w, d, a = 0.85) {
    this.shades = this.shades || [];
    const v = new THREE.Vector3(x, 0, z).applyMatrix4(this.m);
    const ry = Math.atan2(this.m.elements[8], this.m.elements[0]);
    this.shades.push([v.x, v.z, w * 1.55, d * 1.55, a, ry]);
    return this;
  }

  // 床の染み・血だまり
  stain(kind, x, z, size, color = [0.05, 0.003, 0.004], a = 0.9) {
    const mat = new THREE.MeshStandardMaterial({ map: Mats.decal(kind), transparent: true, opacity: a, depthWrite: false, roughness: 0.15, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 1.2 });
    mat.color.setRGB(...color);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat);
    m.position.set(x, 0.006 + this.rnd(0, 0.004), z); m.rotation.y = this.rnd(0, 6);
    m.receiveShadow = true;
    m.userData.ownGeo = true;
    return this.mesh(m);
  }

  // 壁の血しぶき
  splat(x, y, z, size, ry, a = 0.85) {
    const mat = new THREE.MeshStandardMaterial({ map: Mats.decal('blood'), transparent: true, opacity: a, depthWrite: false, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -3 });
    mat.color.setRGB(0.07, 0.003, 0.004);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    m.position.set(x, y, z); m.rotation.y = ry; m.rotation.z = this.rnd(0, 6);
    return this.mesh(m);
  }

  // 当たり判定（ワールド座標・中心指定）
  col(x, z, w, d, h = 2, y0 = 0) {
    const b = new THREE.Box3(new THREE.Vector3(x - w / 2, y0, z - d / 2), new THREE.Vector3(x + w / 2, y0 + h, z + d / 2));
    this.colliders.push(b);
    return b;
  }

  light(hex, power, dist, x, y, z, mode = 'steady') {
    if (!this.lights) return null;
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.m);
    return this.lights.add(hex, power, dist, v.x, v.y, v.z, mode);
  }

  // 光の筋（板ポリの疑似ボリューム）
  shaft(hex, x, yTop, z, r0, r1, h, a, src) {
    const g = new THREE.CylinderGeometry(r0, r1, h, 20, 1, true);
    const mat = new THREE.MeshBasicMaterial({ map: Mats.decal('cone'), color: Mats.C(hex), transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, yTop - h / 2, z);
    m.renderOrder = 4;
    if (src) { src.glow = mat; src.glowBase = a; }
    return this.mesh(m);
  }

  flush(group = new THREE.Group()) {
    this.buckets.forEach((b, name) => {
      const mat = Mats.get(name);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      g.setIndex(b.i);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = !mat.userData.noShadow; m.receiveShadow = !mat.userData.noShadow;
      m.userData.ownGeo = true;
      group.add(m);
    });
    if (this.shades && this.shades.length) {
      const mat = new THREE.MeshBasicMaterial({ map: Mats.decal('soft'), color: 0x000000, transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -1, fog: false });
      const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, this.shades.length);
      this.shades.forEach(([x, z, w, d, , ry], i) => {
        im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 0.004, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(w, 1, d)));
      });
      im.frustumCulled = false;
      group.add(im);
    }
    this.extra.forEach(o => group.add(o));
    this.buckets.clear(); this.extra = [];
    return group;
  }

  // ======================= 部屋の外殻 =======================
  room({ W, L, H, floor = 'tile', wall = 'plaster', low = null, lowH = 1.15, ceil = 'ceiling', trim = 'paintDark', beams = 0, rib = 0 }) {
    this.plane(floor, W, L, 0, 0, 0, -Math.PI / 2);
    if (ceil) this.plane(ceil, W, L, 0, H, 0, Math.PI / 2);
    const side = (w, x, z, ry) => this.at(x, 0, z, ry, () => {
      const y0 = low ? lowH : 0;
      this.plane(wall, w, H - y0, 0, y0 + (H - y0) / 2, 0);
      if (low) {
        this.plane(low, w, lowH, 0, lowH / 2, 0.012);
        this.box(trim, w, 0.07, 0.05, 0, lowH, 0.02);
      }
      this.box(trim, w, 0.14, 0.05, 0, 0.07, 0.02);
      if (ceil) this.box(trim, w, 0.1, 0.08, 0, H - 0.05, 0.03);
      if (rib) for (let i = -w / 2 + rib / 2; i < w / 2; i += rib) this.box(trim, 0.14, H, 0.12, i, H / 2, 0.05);
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.9), Kit.aoMat());
      ao.position.set(0, 0.45, 0.03); this.mesh(this.local(ao));
      const ao2 = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.1).rotateX(-Math.PI / 2), Kit.aoMat());
      ao2.position.set(0, 0.008, 0.55); ao2.scale.z = -1; this.mesh(this.local(ao2));
      if (ceil) {
        const ao3 = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.9), Kit.aoMat());
        ao3.position.set(0, H - 0.45, 0.03); ao3.rotation.z = Math.PI; this.mesh(this.local(ao3));
      }
    });
    side(W, 0, -L / 2, 0); side(W, 0, L / 2, Math.PI);
    side(L, -W / 2, 0, Math.PI / 2); side(L, W / 2, 0, -Math.PI / 2);
    if (beams) for (let z = -L / 2 + beams / 2; z < L / 2; z += beams) this.box(trim, W, 0.22, 0.2, 0, H - 0.11, z);
    this.shell(W, L, H);
    return this;
  }

  local(m) { m.updateMatrix(); return m; }

  static aoMat() {
    if (!Kit._ao) Kit._ao = new THREE.MeshBasicMaterial({ map: Mats.decal('edge'), color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -1 });
    return Kit._ao;
  }

  shell(W, L, H, pad = 0.1) {
    const b = (x0, z0, x1, z1) => this.colliders.push(new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, H, z1)));
    b(-W / 2 - 0.5, -L / 2 - 0.5, W / 2 + 0.5, -L / 2 + pad);
    b(-W / 2 - 0.5, L / 2 - pad, W / 2 + 0.5, L / 2 + 0.5);
    b(-W / 2 - 0.5, -L / 2, -W / 2 + pad, L / 2);
    b(W / 2 - pad, -L / 2, W / 2 + 0.5, L / 2);
  }

  // ======================= 照明器具 =======================
  tubeLight(x, y, z, { hex = 0xcfe4ff, power = 1.6, dist = 11, mode = 'steady', ry = 0, dead = false, shaft = 0.05 } = {}) {
    this.at(x, y, z, ry, () => {
      this.box('paintWhite', 1.5, 0.08, 0.34, 0, -0.04, 0);
      this.rod('blackMetal', [-0.5, 0, 0], [-0.5, 0.3, 0], 0.01); this.rod('blackMetal', [0.5, 0, 0], [0.5, 0.3, 0], 0.01);
      if (dead) { this.cyl('glowDim', 0.025, 0.025, 1.3, 0, -0.1, 0.07, { rz: Math.PI / 2, seg: 8 }); return; }
      const src = this.light(hex, power, dist, 0, -0.35, 0, mode);
      const mat = new THREE.MeshBasicMaterial({ color: Mats.C(hex).multiplyScalar(3), transparent: true });
      if (src) { src.tube = mat; src.glow = mat; src.glowBase = 1; }
      const t = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.04, 0.2), mat);
      t.position.set(0, -0.1, 0); this.mesh(this.local(t));
      if (shaft) this.shaft(hex, 0, -0.12, 0, 0.35, 1.7, y - 0.3, shaft);
    });
    return this;
  }

  pendant(x, y, z, { hex = 0xffc27a, power = 1.8, dist = 10, mode = 'steady', drop = 0.8 } = {}) {
    this.rod('blackMetal', [x, y, z], [x, y - drop, z], 0.012);
    this.cyl('paintDark', 0.05, 0.24, 0.2, x, y - drop - 0.06, z, { open: true });
    this.sph('glowWarm', 0.06, x, y - drop - 0.12, z);
    const s = this.light(hex, power, dist, x, y - drop - 0.3, z, mode);
    this.shaft(hex, x, y - drop - 0.12, z, 0.2, 1.8, y - drop - 0.4, 0.06, s);
    return this;
  }

  alarm(x, y, z, ry = 0) {
    this.at(x, y, z, ry, () => {
      this.box('blackMetal', 0.24, 0.3, 0.1, 0, 0, 0.05);
      this.sph('glowRed', 0.08, 0, 0, 0.14);
      this.light(0xff2a18, 2.0, 13, 0, 0, 0.6, 'pulse');
    });
    return this;
  }

  exitSign(x, y, z, ry = 0) { return this.sign(['非常口  EXIT'], 0.9, 0.3, x, y, z, ry, { bg: '#0b5c36', fg: '#eafff2', emissive: 1.1, worn: 0.4, font: 'bold 62px sans-serif' }); }

  // ======================= 家具・小物 =======================
  papers(x, z, n = 8, r = 1.2, y = 0.006) {
    for (let i = 0; i < n; i++) {
      const a = this.rnd(0, 6.28), d = Math.sqrt(this.rnd()) * r;
      this.box('paper', 0.21, 0.002, 0.29, x + Math.cos(a) * d, y + i * 0.0012, z + Math.sin(a) * d, this.rnd(0, 3), 0);
    }
    return this;
  }

  rubble(x, z, r = 0.8, n = 14, mat = 'concrete') {
    for (let i = 0; i < n; i++) {
      const a = this.rnd(0, 6.28), d = Math.sqrt(this.rnd()) * r, s = this.rnd(0.04, 0.2) * (1.2 - d / r * 0.6);
      this.box(mat, s * this.rnd(0.8, 1.8), s, s * this.rnd(0.8, 1.6), x + Math.cos(a) * d, s * 0.4, z + Math.sin(a) * d, this.rnd(0, 3), 0, this.rnd(-0.4, 0.4), this.rnd(-0.4, 0.4));
    }
    return this.shade(x, z, r, r);
  }

  pipes(axis, c, y, a, b, list = [[0, 0.06], [0.17, 0.045], [0.3, 0.03]], mat = 'paintGrey') {
    list.forEach(([o, r], i) => {
      const m = i === 1 ? 'paintRed' : mat;
      if (axis === 'z') this.cyl(m, r, r, b - a, c + o, y, (a + b) / 2, { rx: Math.PI / 2, seg: 10 });
      else this.cyl(m, r, r, b - a, (a + b) / 2, y, c + o, { rz: Math.PI / 2, seg: 10 });
      for (let t = a + 0.8; t < b; t += 2.4) {
        if (axis === 'z') this.cyl('blackMetal', r * 1.35, r * 1.35, 0.06, c + o, y, t, { rx: Math.PI / 2, seg: 10 });
        else this.cyl('blackMetal', r * 1.35, r * 1.35, 0.06, t, y, c + o, { rz: Math.PI / 2, seg: 10 });
      }
    });
    return this;
  }

  duct(axis, c, y, a, b, s = 0.45) {
    if (axis === 'z') this.box('metal', s, s * 0.75, b - a, c, y, (a + b) / 2); else this.box('metal', b - a, s * 0.75, s, (a + b) / 2, y, c);
    for (let t = a + 0.6; t < b; t += 1.4) {
      if (axis === 'z') this.box('paintGrey', s + 0.05, s * 0.75 + 0.05, 0.05, c, y, t, 0, 0); else this.box('paintGrey', 0.05, s * 0.75 + 0.05, s + 0.05, t, y, c, 0, 0);
    }
    return this;
  }

  monitor(x, y, z, ry = 0, on = true) {
    return this.at(x, y, z, ry, () => {
      this.box('plasticDark', 0.52, 0.34, 0.05, 0, 0.32, 0);
      this.box('plasticDark', 0.06, 0.16, 0.05, 0, 0.1, -0.02); this.box('plasticDark', 0.24, 0.02, 0.17, 0, 0.01, 0);
      this.plane(on ? 'monitor' : 'voidBlack', 0.47, 0.28, 0, 0.32, 0.027);
      if (on) { this.light(0x58e0c0, 0.55, 3.4, 0, 0.35, 0.5, 'flicker'); }
    });
  }

  chair(x, z, ry = 0, fallen = false) {
    return this.at(x, fallen ? 0.24 : 0, z, ry, () => {
      this.box('leather', 0.46, 0.07, 0.46, 0, 0.46, 0); this.box('leather', 0.44, 0.44, 0.06, 0, 0.8, -0.22, 0, -1, -0.12);
      this.cyl('steel', 0.03, 0.03, 0.4, 0, 0.25, 0, { seg: 8 });
      for (let i = 0; i < 5; i++) { const a = i * 1.2566; this.rod('blackMetal', [0, 0.08, 0], [Math.cos(a) * 0.28, 0.05, Math.sin(a) * 0.28], 0.02); this.sph('rubber', 0.035, Math.cos(a) * 0.28, 0.035, Math.sin(a) * 0.28, 1, 1, 1, 8); }
    }, fallen ? 1.45 : 0).shade(x, z, 0.5, 0.5);
  }

  desk(x, z, w, d, h, ry = 0, mat = 'darkWood', opts = {}) {
    this.at(x, 0, z, ry, () => {
      this.box(mat, w, 0.05, d, 0, h - 0.025, 0);
      this.box('paintGrey', 0.46, h - 0.09, d * 0.86, -w / 2 + 0.29, (h - 0.05) / 2, 0); this.box('paintGrey', 0.46, h - 0.09, d * 0.86, w / 2 - 0.29, (h - 0.05) / 2, 0);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { this.box('paintDark', 0.4, 0.2, 0.012, s * (w / 2 - 0.29), 0.17 + i * 0.24, d * 0.43 + 0.006, 0, 0.004); this.box('steel', 0.12, 0.018, 0.03, s * (w / 2 - 0.29), 0.2 + i * 0.24, d * 0.43 + 0.02, 0, 0); }
      this.box('paintGrey', w - 0.9, h * 0.55, 0.03, 0, h * 0.62, -d * 0.4, 0, 0);
      if (opts.pc !== false) { this.monitor(w * 0.18, h, -d * 0.18, -0.15, opts.on !== false); this.box('plasticWhite', 0.42, 0.02, 0.14, w * 0.18, h + 0.01, d * 0.2, 0.08); this.box('plasticDark', 0.06, 0.025, 0.1, w * 0.18 + 0.32, h + 0.012, d * 0.2); }
      for (let i = 0; i < 7; i++) this.box('paper', 0.21, 0.003, 0.29, this.rnd(-w * 0.4, 0), h + 0.004 + i * 0.002, this.rnd(-d * 0.25, d * 0.3), this.rnd(0, 3), 0);
      this.box('paintBlue', 0.24, 0.05, 0.31, -w * 0.32, h + 0.03, -d * 0.2, 0.3); this.box('paintRed', 0.24, 0.04, 0.31, -w * 0.32, h + 0.075, -d * 0.2, 0.1);
      this.cyl('plasticWhite', 0.04, 0.035, 0.09, -w * 0.08, h + 0.045, -d * 0.25);
      if (opts.lamp) { this.cyl('blackMetal', 0.08, 0.09, 0.02, -w * 0.42, h + 0.01, d * 0.05); this.rod('blackMetal', [-w * 0.42, h, d * 0.05], [-w * 0.38, h + 0.42, -d * 0.05], 0.012); this.cyl('paintGreen', 0.03, 0.1, 0.12, -w * 0.36, h + 0.42, 0, { rz: -0.5, open: true }); this.sph('glowWarm', 0.035, -w * 0.355, h + 0.4, 0); this.light(0xffb868, 0.9, 4.5, -w * 0.34, h + 0.3, 0.2); }
      this.shade(0, 0, w, d);
    });
    return this;
  }

  shelf(x, z, w, h, d, ry = 0, mat = 'paintGrey', fill = 'bottles') {
    return this.at(x, 0, z, ry, () => {
      this.box(mat, 0.05, h, d, -w / 2 + 0.025, h / 2, 0); this.box(mat, 0.05, h, d, w / 2 - 0.025, h / 2, 0);
      this.box(mat, w, h, 0.03, 0, h / 2, -d / 2 + 0.015, 0, 0);
      const n = Math.max(3, Math.round(h / 0.5));
      for (let i = 0; i <= n; i++) {
        const y = 0.06 + (h - 0.08) * i / n; this.box(mat, w - 0.08, 0.035, d, 0, y, 0, 0, 0);
        if (i === n) break;
        for (let px = -w / 2 + 0.14; px < w / 2 - 0.12;) {
          if (this.rnd() < 0.28) { px += this.rnd(0.1, 0.3); continue; }
          if (fill === 'bottles') { const r = this.rnd(0.028, 0.055), hh = this.rnd(0.09, 0.24); const c = ['plasticWhite', 'paintGreen', 'leather', 'paintBlue', 'glass'][Math.floor(this.rnd(0, 5))]; this.cyl(c, r, r, hh, px, y + 0.02 + hh / 2, this.rnd(-0.1, d * 0.3), { seg: 10 }); this.cyl('plasticDark', r * 0.55, r * 0.55, 0.03, px, y + 0.035 + hh, 0, { seg: 8 }); px += r * 2 + this.rnd(0.01, 0.09); }
          else if (fill === 'files') { const ww = this.rnd(0.03, 0.08); this.box(['paintBlue', 'paper', 'paintRed', 'paintGreen', 'plasticDark'][Math.floor(this.rnd(0, 5))], ww, this.rnd(0.24, 0.34), 0.22, px, y + 0.17, 0, 0, 0.004, 0, this.rnd(-0.06, 0.06)); px += ww + 0.006; }
          else { const ww = this.rnd(0.18, 0.4); this.box(['counterWood', 'paper', 'metal', 'paintGreen'][Math.floor(this.rnd(0, 4))], ww, this.rnd(0.14, 0.32), d * 0.7, px + ww / 2, y + 0.14, 0, this.rnd(-0.1, 0.1)); px += ww + 0.06; }
        }
      }
      this.shade(0, 0, w, d);
    });
  }

  lockers(x, z, n, ry = 0, mat = 'paintGreen') {
    return this.at(x, 0, z, ry, () => {
      for (let i = 0; i < n; i++) {
        const px = (i - (n - 1) / 2) * 0.46, open = this.rnd() < 0.3;
        this.box(mat, 0.45, 1.9, 0.5, px, 0.97, 0);
        this.at(px - 0.21, 0.97, 0.255, open ? -0.9 : 0, () => { this.box(mat, 0.42, 1.84, 0.02, 0.21, 0, 0.01, 0, 0.004); for (let j = 0; j < 4; j++) this.box('voidBlack', 0.2, 0.014, 0.004, 0.21, 0.72 - j * 0.045, 0.022, 0, 0); this.box('steel', 0.025, 0.12, 0.03, 0.36, 0, 0.03, 0, 0); });
        if (open) this.box('voidBlack', 0.4, 1.8, 0.01, px, 0.97, 0.246, 0, 0);
      }
      this.shade(0, 0, n * 0.46, 0.5);
    });
  }

  stretcher(x, z, ry = 0, bloody = true) {
    return this.at(x, 0, z, ry, () => {
      const f = 'steel';
      for (const sx of [-0.33, 0.33]) { this.rod(f, [sx, 0.62, -0.95], [sx, 0.62, 0.95], 0.02); this.rod(f, [sx, 0.24, -0.8], [sx, 0.24, 0.8], 0.018); this.rod(f, [sx, 0.24, -0.7], [sx, 0.62, 0.3], 0.015); this.rod(f, [sx, 0.24, 0.7], [sx, 0.62, -0.3], 0.015); this.rod(f, [sx * 1.15, 0.86, -0.5], [sx * 1.15, 0.86, 0.5], 0.015); this.rod(f, [sx * 1.15, 0.62, -0.5], [sx * 1.15, 0.86, -0.5], 0.012); this.rod(f, [sx * 1.15, 0.62, 0.5], [sx * 1.15, 0.86, 0.5], 0.012); for (const wz of [-0.75, 0.75]) this.cyl('rubber', 0.09, 0.09, 0.05, sx, 0.09, wz, { rz: Math.PI / 2, seg: 14 }); }
      this.box('cloth', 0.64, 0.1, 1.86, 0, 0.7, 0, 0, 0.04); this.box('plasticWhite', 0.44, 0.09, 0.3, 0, 0.78, -0.72, 0.1, 0.04);
      if (bloody) { this.box('clothBlood', 0.5, 0.012, 0.8, 0.02, 0.757, 0.1, 0.15, 0); this.box('clothBlood', 0.02, 0.4, 0.5, 0.335, 0.55, 0.2, 0, 0); } else this.box('cloth', 0.68, 0.03, 0.9, 0, 0.765, 0.45);
      this.shade(0, 0, 0.8, 1.9);
    });
  }

  iv(x, z) {
    this.rod('steel', [x, 0.06, z], [x, 1.85, z], 0.014); this.rod('steel', [x - 0.16, 1.82, z], [x + 0.16, 1.82, z], 0.01);
    for (let i = 0; i < 4; i++) { const a = i * 1.57; this.rod('steel', [x, 0.08, z], [x + Math.cos(a) * 0.26, 0.04, z + Math.sin(a) * 0.26], 0.014); }
    this.box('glass', 0.12, 0.2, 0.04, x + 0.14, 1.68, z); this.box('clothBlood', 0.1, 0.1, 0.03, x + 0.14, 1.63, z);
    this.tube('plasticWhite', [[x + 0.14, 1.56, z], [x + 0.2, 1.2, z + 0.08], [x + 0.05, 0.8, z + 0.12], [x + 0.2, 0.4, z + 0.2]], 0.005, 14);
    return this.shade(x, z, 0.4, 0.4);
  }

  curtain(x, z, w, ry = 0, bloody = false) {
    return this.at(x, 0, z, ry, () => {
      this.rod('steel', [-w / 2, 1.4, 0], [w / 2, 1.4, 0], 0.018); this.rod('steel', [-w / 2, 0, 0], [-w / 2, 1.4, 0], 0.02); this.rod('steel', [w / 2, 0, 0], [w / 2, 1.4, 0], 0.02);
      this.box('blackMetal', 0.06, 0.05, 0.5, -w / 2, 0.03, 0); this.box('blackMetal', 0.06, 0.05, 0.5, w / 2, 0.03, 0);
      const n = Math.round(w / 0.16);
      for (let i = 0; i < n; i++) this.cyl(bloody && i > n * 0.4 && i < n * 0.7 ? 'clothBlood' : 'cloth', 0.055, 0.075, 1.2, -w / 2 + (i + 0.5) * w / n, 0.79, (i % 2 ? 0.02 : -0.02), { seg: 8 });
      this.shade(0, 0, w, 0.3);
    });
  }

  bench(x, z, w, ry = 0) {
    return this.at(x, 0, z, ry, () => {
      const n = Math.round(w / 0.55);
      for (let i = 0; i < n; i++) { const px = (i - (n - 1) / 2) * 0.55; this.box('paintGreen', 0.5, 0.06, 0.46, px, 0.43, 0.02, 0, 0.025); this.box('paintGreen', 0.5, 0.42, 0.05, px, 0.72, -0.24, 0, 0.02, -0.18); }
      this.box('steel', w, 0.05, 0.06, 0, 0.36, 0); for (const s of [-1, 1]) { this.box('steel', 0.05, 0.36, 0.05, s * w * 0.4, 0.18, 0); this.box('steel', 0.06, 0.04, 0.5, s * w * 0.4, 0.02, 0); }
      this.shade(0, 0, w, 0.5);
    });
  }

  plant(x, z, dead = true) {
    this.cyl('leather', 0.2, 0.15, 0.36, x, 0.18, z); this.cyl('dirt', 0.18, 0.18, 0.02, x, 0.36, z);
    for (let i = 0; i < 8; i++) { const a = i * 0.8, r = this.rnd(0.2, 0.45), y = this.rnd(0.6, 1.1); this.tube(dead ? 'bark' : 'leaf', [[x, 0.36, z], [x + Math.cos(a) * r * 0.4, y, z + Math.sin(a) * r * 0.4], [x + Math.cos(a) * r, y - 0.15, z + Math.sin(a) * r]], 0.012, 8); }
    return this.shade(x, z, 0.45, 0.45);
  }

  extinguisher(x, y, z) { this.cyl('paintRed', 0.075, 0.075, 0.42, x, y, z); this.sph('paintRed', 0.075, x, y + 0.21, z, 1, 0.6, 1); this.box('blackMetal', 0.05, 0.06, 0.12, x, y + 0.28, z); this.tube('rubber', [[x, y + 0.26, z + 0.05], [x + 0.1, y + 0.1, z + 0.07], [x + 0.08, y - 0.12, z + 0.05]], 0.012, 8); return this; }

  pod(x, z, { r = 0.8, h = 2.8, broken = false, hex = 0x35ff9c, body = true } = {}) {
    this.cyl('darkPanel', r * 1.12, r * 1.25, 0.42, x, 0.21, z, { seg: 24 }); this.cyl('steel', r * 1.06, r * 1.06, 0.06, x, 0.44, z, { seg: 24 });
    this.cyl('darkPanel', r * 1.2, r * 1.08, 0.4, x, h + 0.42, z, { seg: 24 }); this.cyl('steel', r * 1.05, r * 1.05, 0.05, x, h + 0.2, z, { seg: 24 });
    for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; this.rod('blackMetal', [x + Math.cos(a) * r * 1.07, 0.4, z + Math.sin(a) * r * 1.07], [x + Math.cos(a) * r * 1.07, h + 0.3, z + Math.sin(a) * r * 1.07], 0.028); }
    this.cyl('paintGrey', 0.1, 0.1, 1.2, x, h + 1.1, z, { seg: 10 });
    this.box('plasticDark', 0.34, 0.26, 0.1, x, 0.75, z + Math.sign(-z || 1) * r * 1.12, 0); this.shade(x, z, r * 2.4, r * 2.4);
    if (broken) {
      for (let i = 0; i < 9; i++) { const a = i * 0.7; this.put('glass', new THREE.ConeGeometry(0.14, this.rnd(0.3, 0.9), 3), x + Math.cos(a) * r * 0.96, 0.6, z + Math.sin(a) * r * 0.96, 0, -a, 0); }
      this.stain('pool', x + (x > 0 ? -1 : 1), z + 0.3, 2.6, [0.01, 0.10, 0.05], 0.7); this.light(hex, 0.5, 4, x, 0.9, z, 'flicker');
      return this;
    }
    this.cyl('tank', r * 0.97, r * 0.97, h - 0.25, x, h / 2 + 0.33, z, { seg: 28, open: true });
    this.cyl('glowGreen', r * 0.8, r * 0.8, 0.02, x, 0.48, z, { seg: 20 });
    if (body) { // 培養中の人影
      const y = h * 0.52; this.sph('bark', 0.17, x, y + 0.72, z, 1, 1.15, 1); this.sph('bark', 0.25, x, y + 0.25, z, 1, 1.4, 0.75);
      for (const s of [-1, 1]) { this.tube('bark', [[x + s * 0.2, y + 0.45, z], [x + s * 0.34, y + 0.1, z + 0.08], [x + s * 0.2, y - 0.12, z + 0.2]], 0.055, 10); this.tube('bark', [[x + s * 0.1, y - 0.05, z], [x + s * 0.16, y - 0.4, z + 0.14], [x + s * 0.1, y - 0.8, z - 0.05]], 0.075, 10); }
      this.tube('rubber', [[x, y + 0.85, z], [x + 0.12, y + 1.05, z], [x, h + 0.2, z]], 0.025, 10);
    }
    this.light(hex, 1.15, 6.5, x + (x > 0 ? -0.95 : 0.95), 1.5, z, 'steady');
    return this;
  }

  crate(x, y, z, s = 1, ry = 0) {
    return this.at(x, y, z, ry, () => {
      this.box('counterWood', s * 0.94, s * 0.94, s * 0.94, 0, s / 2, 0, 0, 0);
      const t = s * 0.1, e = s / 2 - t / 2;
      for (const a of [-1, 1]) for (const b of [-1, 1]) { this.box('darkWood', t, s, t, a * e, s / 2, b * e); this.box('darkWood', s, t, t, 0, s / 2 + a * e, b * e); this.box('darkWood', t, t, s, b * e, s / 2 + a * e, 0); }
      for (const b of [-1, 1]) this.box('darkWood', s * 1.18, t * 0.8, 0.03, 0, s / 2, b * (s / 2 - 0.02), 0, 0, 0, 0.785);
      if (y < 0.05) this.shade(0, 0, s, s);
    });
  }

  drum(x, z, mat = 'paintRed', y = 0, tip = false) {
    return this.at(x, y + (tip ? 0.3 : 0), z, this.rnd(0, 3), () => {
      this.cyl(mat, 0.3, 0.3, 0.88, 0, 0.44, 0, { seg: 22 }); for (const yy of [0.02, 0.3, 0.58, 0.87]) this.tor(mat, 0.3, 0.014, 0, yy, 0, Math.PI / 2);
      this.cyl('blackMetal', 0.035, 0.035, 0.02, 0.16, 0.89, 0, { seg: 10 }); this.shade(0, 0, 0.6, 0.6);
    }, tip ? Math.PI / 2 : 0);
  }

  tires(x, z, n = 4) { for (let i = 0; i < n; i++) this.tor('rubber', 0.25, 0.1, x + this.rnd(-0.04, 0.04), 0.1 + i * 0.19, z + this.rnd(-0.04, 0.04), Math.PI / 2); return this.shade(x, z, 0.7, 0.7); }

  container(x, z, w, h, d, mat = 'paintBlue', ry = 0) {
    return this.at(x, 0, z, ry, () => {
      this.box(mat, w - 0.08, h - 0.1, d - 0.08, 0, h / 2, 0, 0, 0);
      for (let i = -d / 2 + 0.2; i < d / 2 - 0.1; i += 0.24) for (const s of [-1, 1]) this.box(mat, 0.05, h - 0.3, 0.12, s * (w / 2 - 0.02), h / 2, i, 0, 0.012);
      for (let i = -w / 2 + 0.2; i < w / 2 - 0.1; i += 0.24) this.box(mat, 0.12, h - 0.3, 0.05, i, h / 2, -d / 2 + 0.02, 0, 0.012);
      for (const a of [-1, 1]) for (const b of [-1, 1]) { this.box('paintDark', 0.12, h, 0.12, a * (w / 2 - 0.05), h / 2, b * (d / 2 - 0.05)); this.box('paintDark', w, 0.12, 0.1, 0, h / 2 + a * (h / 2 - 0.06), b * (d / 2 - 0.05)); this.box('paintDark', 0.1, 0.12, d, b * (w / 2 - 0.05), h / 2 + a * (h / 2 - 0.06), 0); }
      for (const px of [-0.5, -0.2, 0.2, 0.5]) this.rod('steel', [px * w * 0.7, 0.2, d / 2 + 0.03], [px * w * 0.7, h - 0.2, d / 2 + 0.03], 0.018);
      this.box('steel', 0.3, 0.05, 0.04, 0.15, h * 0.42, d / 2 + 0.06); this.shade(0, 0, w, d);
    });
  }

  tree(x, z, h = 4.2, s = 1) {
    const grow = (p, dir, len, r, depth) => {
      const q = p.clone().addScaledVector(dir, len);
      this.rod('bark', p.toArray(), q.toArray(), r, r * 0.62, depth > 2 ? 9 : 5);
      if (!depth) return;
      const n = depth > 2 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const d = dir.clone().add(new THREE.Vector3(this.rnd(-1, 1) * 0.85, this.rnd(-0.25, 0.6), this.rnd(-1, 1) * 0.85)).normalize();
        grow(q, d, len * this.rnd(0.55, 0.8), r * 0.58, depth - 1);
      }
    };
    grow(new THREE.Vector3(x, 0, z), new THREE.Vector3(this.rnd(-0.12, 0.12), 1, this.rnd(-0.12, 0.12)).normalize(), h * 0.42, 0.2 * s, 4);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; this.rod('bark', [x, 0.3, z], [x + Math.cos(a) * 0.55 * s, -0.05, z + Math.sin(a) * 0.55 * s], 0.12 * s, 0.03, 6); }
    return this.shade(x, z, 1.4, 1.4);
  }

  grass(x, z, r, n = 40) {
    const g = [], up = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = this.rnd(0, 6.28), d = Math.sqrt(this.rnd()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = this.rnd(0.14, 0.42), w = 0.014, t = this.rnd(0, 3.14);
      const dx = Math.cos(t) * w, dz = Math.sin(t) * w, lx = this.rnd(-0.12, 0.12), lz = this.rnd(-0.12, 0.12);
      g.push(px - dx, 0, pz - dz, px + dx, 0, pz + dz, px + lx, h, pz + lz);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(g.length / 3 * 2).fill(0.5), 2));
    return this.put('grassBlade', geo);
  }

  lampPost(x, z, { h = 4.2, arm = 0.9, dir = 1, hex = 0xffb46a, power = 2.4, dist = 15, mode = 'steady' } = {}) {
    this.cyl('paintDark', 0.05, 0.085, h, x, h / 2, z, { seg: 10 }); this.cyl('paintDark', 0.13, 0.16, 0.3, x, 0.15, z);
    this.tube('paintDark', [[x, h - 0.05, z], [x + dir * arm * 0.4, h + 0.2, z], [x + dir * arm, h + 0.12, z]], 0.035, 10);
    this.box('paintDark', 0.5, 0.09, 0.22, x + dir * (arm + 0.1), h + 0.1, z);
    if (mode === 'dead') return this.shade(x, z, 0.4, 0.4);
    this.box('glowWarm', 0.4, 0.02, 0.16, x + dir * (arm + 0.1), h + 0.05, z, 0, 0);
    const s = this.light(hex, power, dist, x + dir * (arm + 0.1), h - 0.4, z, mode);
    this.shaft(hex, x + dir * (arm + 0.1), h + 0.04, z, 0.15, 1.9, h, 0.075, s);
    return this.shade(x, z, 0.4, 0.4);
  }

  // 車両。wreck=true で廃車
  car({ mat = 'paintGreen', wreck = false, jeep = true, lights = true } = {}) {
    const W = jeep ? 1.75 : 1.65, base = 0.52;
    this.box(mat, W, 0.5, 4.3, 0, base + 0.3, 0, 0, 0.09);
    this.box(mat, W * 0.94, 0.26, 1.35, 0, base + 0.62, 1.4, 0, 0.1);
    if (jeep) {
      this.box(mat, W * 0.95, 0.09, 2.2, 0, base + 1.42, -0.55, 0, 0.04);
      for (const s of [-1, 1]) { this.rod(mat, [s * W * 0.43, base + 0.6, 0.72], [s * W * 0.43, base + 1.42, 0.45], 0.05); this.box(mat, 0.07, 0.85, 0.09, s * W * 0.44, base + 0.98, -0.5); this.box(mat, 0.07, 0.85, 0.12, s * W * 0.44, base + 0.98, -1.6); }
      this.tor('rubber', 0.32, 0.12, 0, base + 0.62, -2.28); this.cyl('steel', 0.2, 0.2, 0.08, 0, base + 0.62, -2.28, { rx: Math.PI / 2 });
      for (const s of [-0.4, 0, 0.4]) this.rod('blackMetal', [s, base + 1.5, -1.6], [s, base + 1.5, 0.4], 0.018);
    } else {
      this.box(mat, W * 0.86, 0.5, 2.0, 0, base + 0.82, -0.35, 0, 0.16);
      this.box(mat, W * 0.94, 0.2, 0.8, 0, base + 0.6, -1.75, 0, 0.08);
    }
    this.at(0, base + 1.0, 0.62, 0, () => this.plane(wreck ? 'voidBlack' : 'glass', W * 0.84, 0.74, 0, 0, 0.02), jeep ? -0.32 : -0.6);
    for (const s of [-1, 1]) {
      this.plane(wreck ? 'voidBlack' : 'glass', 1.05, jeep ? 0.62 : 0.34, s * (jeep ? W * 0.465 : W * 0.436), base + (jeep ? 1.04 : 0.88), jeep ? 0.02 : 0.15, 0, s * Math.PI / 2);
      this.plane(wreck ? 'voidBlack' : 'glass', 0.9, jeep ? 0.62 : 0.34, s * (jeep ? W * 0.465 : W * 0.436), base + (jeep ? 1.04 : 0.88), jeep ? -1.05 : -0.85, 0, s * Math.PI / 2);
      this.box('blackMetal', 0.02, 0.015, 1.05, s * (W / 2 + 0.005), base + 0.5, -0.1, 0, 0); this.box('steel', 0.03, 0.035, 0.16, s * (W / 2 + 0.01), base + 0.38, -0.35);
      this.box('plasticDark', 0.1, 0.13, 0.17, s * (W / 2 + 0.12), base + 0.72, 0.75);
      for (const wz of [1.4, -1.35]) {
        this.box('rubber', 0.12, 0.12, 1.02, s * (W / 2 + 0.01), base + 0.42, wz);
        const flat = wreck && this.rnd() < 0.5;
        this.at(s * (W / 2 - 0.1), flat ? 0.3 : 0.38, wz, 0, () => { this.tor('rubber', 0.27, 0.115, 0, 0, 0, 0, Math.PI / 2); this.cyl('rubber', 0.3, 0.3, 0.2, 0, 0, 0, { rz: Math.PI / 2 }); this.cyl('steel', 0.18, 0.18, 0.22, 0, 0, 0, { rz: Math.PI / 2, seg: 8 }); });
      }
      this.cyl('steel', 0.13, 0.13, 0.06, s * W * 0.36, base + 0.4, 2.15, { rx: Math.PI / 2 });
      if (lights && !wreck) this.cyl('glowWarm', 0.105, 0.105, 0.03, s * W * 0.36, base + 0.4, 2.18, { rx: Math.PI / 2 });
      this.box(wreck ? 'paintDark' : 'glowRed', 0.2, 0.1, 0.03, s * W * 0.38, base + 0.42, -2.16, 0, 0);
    }
    for (let i = -3; i <= 3; i++) this.box('blackMetal', 0.04, 0.26, 0.03, i * 0.1, base + 0.4, 2.16, 0, 0);
    this.box('blackMetal', W + 0.05, 0.16, 0.16, 0, base + 0.08, 2.24); this.box('blackMetal', W + 0.05, 0.16, 0.14, 0, base + 0.08, -2.2);
    this.box('blackMetal', W * 0.8, 0.2, 3.6, 0, base - 0.05, 0);
    if (wreck) { this.box('voidBlack', W * 0.6, 0.02, 0.8, 0.05, base + 0.76, 1.4, 0.1, 0); this.rubble(W * 0.6, 1.9, 0.6, 10, 'glass'); }
    return this.shade(0, 0, W + 0.3, 4.5);
  }

  jersey(x, z, len = 2, ry = 0) { return this.at(x, 0, z, ry, () => { this.box('concrete', len, 0.34, 0.55, 0, 0.17, 0); this.box('concrete', len, 0.52, 0.26, 0, 0.58, 0); this.box('paintYellow', len * 0.3, 0.12, 0.27, -len * 0.25, 0.66, 0, 0, 0); this.shade(0, 0, len, 0.6); }); }

  tools(x, y, z, w, ry = 0) {
    return this.at(x, y, z, ry, () => {
      this.box('darkWood', w, 0.95, 0.04, 0, 0, 0, 0, 0);
      for (let i = 0; i < w / 0.22; i++) { const px = -w / 2 + 0.14 + i * 0.22, t = Math.floor(this.rnd(0, 4)), y0 = this.rnd(-0.1, 0.25); if (t === 0) { this.box('steel', 0.03, 0.3, 0.015, px, y0, 0.04); this.tor('steel', 0.03, 0.01, px, y0 + 0.16, 0.04); } else if (t === 1) { this.box('counterWood', 0.028, 0.3, 0.028, px, y0 - 0.05, 0.05); this.box('steel', 0.13, 0.05, 0.05, px, y0 + 0.12, 0.05); } else if (t === 2) { this.box('paintRed', 0.03, 0.12, 0.03, px, y0 + 0.1, 0.05); this.rod('steel', [px, y0 + 0.05, 0.05], [px, y0 - 0.14, 0.05], 0.006); } else { this.box('steel', 0.09, 0.28, 0.005, px, y0, 0.03, 0, 0); this.box('counterWood', 0.1, 0.08, 0.025, px, y0 + 0.18, 0.035); } }
    });
  }

  window(x, y, z, w, h, ry = 0, { moon = true, boards = 2 } = {}) {
    return this.at(x, y, z, ry, () => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), Kit.nightMat()); m.position.z = 0.015; this.mesh(this.local(m));
      this.box('paintDark', w + 0.16, 0.08, 0.1, 0, h / 2, 0.04); this.box('paintDark', w + 0.16, 0.1, 0.18, 0, -h / 2, 0.07); this.box('paintDark', 0.08, h, 0.1, -w / 2, 0, 0.04); this.box('paintDark', 0.08, h, 0.1, w / 2, 0, 0.04); this.box('paintDark', 0.04, h, 0.05, 0, 0, 0.04); this.box('paintDark', w, 0.04, 0.05, 0, h * 0.12, 0.04);
      for (let i = 0; i < boards; i++) this.box('darkWood', w + 0.4, 0.17, 0.035, 0, -h * 0.28 + i * h * 0.36, 0.11 + i * 0.01, 0, -1, 0, this.rnd(-0.16, 0.16));
      if (moon) this.light(0x7fa8e8, 1.0, 7.5, 0, 0, 1.2);
    });
  }

  static nightMat() {
    if (!Kit._night) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#20345a'); gr.addColorStop(0.6, '#5a7fb8'); gr.addColorStop(1, '#1a2438'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
      g.strokeStyle = '#060a12'; for (let i = 0; i < 9; i++) { g.lineWidth = 1 + Math.random() * 3; g.beginPath(); g.moveTo(Math.random() * 64, 128); g.lineTo(Math.random() * 64, 30 + Math.random() * 60); g.lineTo(Math.random() * 64, Math.random() * 60); g.stroke(); }
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
      Kit._night = new THREE.MeshBasicMaterial({ map: t }); Kit._night.color.setScalar(1.3);
    }
    return Kit._night;
  }
}
window.Kit = Kit;
