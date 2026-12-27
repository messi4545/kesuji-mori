// K-CITY INCIDENT REMAKE - パーティクル・デカール・動的ライト
// ライト数は常に一定（増減するとシェーダー再コンパイルでカクつくため、使い回す）

class LightPool {
  constructor(scene, count) {
    this.slots = [];
    this.sources = [];
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 10, 2);
      l.position.set(0, -50, 0);
      scene.add(l);
      this.slots.push({ light: l, src: null });
    }
    this.timer = 0;
  }

  clear() {
    this.sources = [];
    this.slots.forEach(s => { s.src = null; s.light.intensity = 0; });
    this.timer = 0;
  }

  // 返り値の src を書き換えれば位置・色・強さを後から変えられる
  add(hex, power, dist, x, y, z, mode = 'steady') {
    const src = { color: Mats.C(hex), power, dist, pos: new THREE.Vector3(x, y, z), mode, phase: Math.random() * 10, k: 1, off: 0 };
    this.sources.push(src);
    return src;
  }

  update(dt, time, focus) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.2;
      for (const s of this.sources) s.score = s.power * s.dist / (4 + s.pos.distanceToSquared(focus));
      const best = this.sources.slice().sort((a, b) => b.score - a.score).slice(0, this.slots.length);
      for (const slot of this.slots) if (slot.src && !best.includes(slot.src)) slot.out = true;
      for (const b of best) {
        if (this.slots.some(s => s.src === b)) { this.slots.find(s => s.src === b).out = false; continue; }
        const free = this.slots.find(s => !s.src) || this.slots.find(s => s.out && s.light.intensity < 0.05);
        if (free) { free.src = b; free.out = false; free.fade = 0; }
      }
    }
    for (const s of this.sources) {
      const t = time + s.phase;
      if (s.mode === 'flicker') {
        s.off = Math.max(0, s.off - dt);
        if (s.off <= 0 && Math.random() < dt * 1.3) s.off = 0.05 + Math.random() * 0.25;
        s.k = s.off > 0 ? (Math.random() < 0.5 ? 0.12 : 0.6) : 1;
      } else if (s.mode === 'pulse') s.k = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.4), 2);
      else if (s.mode === 'fire') s.k = 0.8 + 0.2 * Math.sin(t * 13) * Math.sin(t * 7.3) + 0.1 * Math.sin(t * 29);
      else s.k = 1;
      if (s.glow) s.glow.opacity = s.glowBase * s.k;
    }
    for (const slot of this.slots) {
      const s = slot.src;
      if (!s) { slot.light.intensity = 0; continue; }
      slot.fade = Math.max(0, Math.min(1, (slot.fade || 0) + (slot.out ? -dt : dt) * 5));
      slot.light.position.copy(s.pos);
      slot.light.color.copy(s.color);
      slot.light.distance = s.dist;
      slot.light.intensity = s.power * s.k * slot.fade;
      if (slot.out && slot.fade <= 0) { slot.src = null; slot.out = false; }
    }
  }
}

class FX {
  constructor(scene) {
    this.scene = scene;
    this.live = [];
    this.decals = [];
    this.groups = {};
    this.shake = 0;

    // 閃光用の固定ライト2灯
    this.flashes = [0, 1].map(() => {
      const l = new THREE.PointLight(0xffffff, 0, 14, 2);
      l.position.set(0, -50, 0);
      scene.add(l);
      return { l, t: 0, dur: 1, power: 0 };
    });

    this.makeGroup('blood', 420, Mats.decal('soft'), THREE.NormalBlending);
    this.makeGroup('smoke', 160, Mats.decal('smoke'), THREE.NormalBlending);
    this.makeGroup('spark', 420, Mats.decal('soft'), THREE.AdditiveBlending);
    this.makeGroup('fire', 160, Mats.decal('smoke'), THREE.AdditiveBlending);

    // 曳光弾
    this.tracers = [];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false; m.frustumCulled = false; scene.add(m);
      this.tracers.push({ m, t: 0 });
    }
    // 薬莢
    this.casings = [];
    const brass = new THREE.MeshStandardMaterial({ metalness: 0.9, roughness: 0.3, color: Mats.C(0xc99a3c) });
    const shell = new THREE.MeshStandardMaterial({ roughness: 0.5, color: Mats.C(0xa02018) });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 6), brass);
      m.visible = false; scene.add(m);
      this.casings.push({ m, v: new THREE.Vector3(), life: 0, brass, shell });
    }
    this.casingIdx = 0;
    // 銃口炎
    this.muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: Mats.decal('flash'), color: new THREE.Color(5, 3.6, 2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.muzzle.visible = false; scene.add(this.muzzle);
    this.muzzleT = 0;

    // 天候・塵
    this.weather = null;
    this.initDust();
    this.initRain();
  }

  makeGroup(name, max, map, blending) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), siz = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('acolor', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(siz, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, scale: { value: 500 } },
      vertexShader: 'attribute vec4 acolor; attribute float size; varying vec4 vC; uniform float scale; void main(){ vC=acolor; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=min(size*scale/max(.05,-mv.z),900.); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC.rgb,vC.a*t.a); }',
      transparent: true, depthWrite: false, blending
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false; pts.renderOrder = 5;
    this.scene.add(pts);
    this.groups[name] = { max, pos, col, siz, geo, mat, items: [], pts };
  }

  emit(group, p, v, o) {
    const g = this.groups[group];
    if (g.items.length >= g.max) g.items.shift();
    g.items.push({
      x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, life: o.life, max: o.life,
      s0: o.s0, s1: o.s1 === undefined ? o.s0 : o.s1, r: o.c[0], g: o.c[1], b: o.c[2], a: o.a === undefined ? 1 : o.a,
      grav: o.grav || 0, drag: o.drag || 0, stain: o.stain || 0
    });
  }

  blood(p, dir, n = 14, big = false) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const s = big ? 4.2 : 2.6;
      v.set((dir ? dir.x * 1.8 : 0) + (Math.random() - 0.5) * s, Math.random() * s * 0.8 + 0.2, (dir ? dir.z * 1.8 : 0) + (Math.random() - 0.5) * s);
      this.emit('blood', p, v, { life: 0.9, s0: 0.03 + Math.random() * 0.05, s1: 0.02, c: [0.16, 0.004, 0.006], grav: 9, stain: i % 4 === 0 ? 1 : 0 });
    }
    v.set(dir ? dir.x * 0.7 : 0, 0.3, dir ? dir.z * 0.7 : 0);
    for (let i = 0; i < (big ? 5 : 2); i++) this.emit('blood', p, v, { life: 0.35, s0: 0.12, s1: big ? 0.9 : 0.5, c: [0.12, 0.004, 0.004], a: 0.55 });
  }

  goo(p, color = [0.1, 0.9, 0.2], n = 12) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3);
      this.emit('blood', p, v, { life: 0.8, s0: 0.06, s1: 0.02, c: color, grav: 9 });
    }
  }

  sparks(p, n = 10, dir, col = [6, 3.2, 1]) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set((dir ? dir.x * 2 : 0) + (Math.random() - 0.5) * 5, Math.random() * 3.5, (dir ? dir.z * 2 : 0) + (Math.random() - 0.5) * 5);
      this.emit('spark', p, v, { life: 0.25 + Math.random() * 0.4, s0: 0.03, s1: 0.005, c: col, grav: 9 });
    }
  }

  smoke(p, n = 4, size = 0.5, grey = 0.12, up = 0.5) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set((Math.random() - 0.5) * 0.7, up * (0.5 + Math.random()), (Math.random() - 0.5) * 0.7);
      this.emit('smoke', p, v, { life: 1 + Math.random() * 1.2, s0: size * 0.4, s1: size * 1.8, c: [grey, grey, grey * 1.05], a: 0.4, drag: 1.2 });
    }
  }

  fire(p, n = 2, size = 0.6) {
    const v = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      q.set(p.x + (Math.random() - 0.5) * size, p.y, p.z + (Math.random() - 0.5) * size);
      v.set((Math.random() - 0.5) * 0.4, 1 + Math.random() * 1.4, (Math.random() - 0.5) * 0.4);
      this.emit('fire', q, v, { life: 0.5 + Math.random() * 0.4, s0: size, s1: size * 0.25, c: [2.6, 0.75, 0.12], a: 0.6 });
    }
  }

  explosion(p, scale = 1) {
    const v = new THREE.Vector3();
    for (let i = 0; i < 26; i++) {
      v.set((Math.random() - 0.5) * 7 * scale, Math.random() * 5 * scale, (Math.random() - 0.5) * 7 * scale);
      this.emit('fire', p, v, { life: 0.35 + Math.random() * 0.5, s0: 0.9 * scale, s1: 2.6 * scale, c: [4.5, 1.5, 0.3], a: 0.85, drag: 3 });
    }
    this.smoke(p, 18, 1.9 * scale, 0.05, 1.8);
    this.sparks(p, 60);
    this.flash(p, 0xff9040, 14 * scale, 22, 0.5);
    this.decal('hole', p, 2.4 * scale, [0.005, 0.005, 0.005], 0.9);
    this.shake = Math.max(this.shake, 0.6);
  }

  flash(p, hex, power, dist, dur) {
    const f = this.flashes.reduce((a, b) => (a.t < b.t ? a : b));
    f.l.position.copy(p); f.l.color.copy(Mats.C(hex)); f.l.distance = dist;
    f.t = f.dur = dur; f.power = power;
  }

  muzzleFlash(p, scale, hex = 0xffb060) {
    this.muzzle.position.copy(p);
    this.muzzle.scale.setScalar(0.42 * scale);
    this.muzzle.material.rotation = Math.random() * 6;
    this.muzzle.visible = true;
    this.muzzleT = 0.045;
    this.flash(p, hex, 5 * scale, 13, 0.09);
    this.smoke(p, 1, 0.22 * scale, 0.2, 0.3);
  }

  tracer(a, b) {
    const t = this.tracers.find(x => x.t <= 0);
    if (!t) return;
    const d = a.distanceTo(b);
    t.m.position.lerpVectors(a, b, 0.5);
    t.m.scale.set(1, 1, d);
    t.m.lookAt(b);
    t.m.visible = true; t.t = 0.05;
  }

  casing(p, right, isShell) {
    const c = this.casings[this.casingIdx++ % this.casings.length];
    c.m.material = isShell ? c.shell : c.brass;
    c.m.scale.setScalar(isShell ? 2 : 1);
    c.m.position.copy(p); c.m.visible = true;
    c.v.copy(right).multiplyScalar(1.4 + Math.random()); c.v.y = 1.8 + Math.random();
    c.life = 6;
  }

  // 床のデカール（血だまり・焦げ）。古いものから消す
  decal(kind, p, size, color = [0.05, 0.002, 0.003], opacity = 0.92, grow = 0) {
    const mat = new THREE.MeshStandardMaterial({
      map: null, alphaMap: null, transparent: true, depthWrite: false, opacity,
      roughness: kind === 'hole' ? 1 : 0.18, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 1.2
    });
    mat.color.setRGB(...color);
    mat.map = Mats.decal(kind);
    const m = new THREE.Mesh(FX.plane || (FX.plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), mat);
    m.position.set(p.x, 0.012 + (this.decals.length % 20) * 0.0006, p.z);
    m.rotation.y = Math.random() * 6;
    m.receiveShadow = true;
    m.scale.setScalar(grow ? size * 0.2 : size);
    this.scene.add(m);
    this.decals.push({ m, size, grow, t: 0 });
    if (this.decals.length > 60) { const o = this.decals.shift(); this.scene.remove(o.m); o.m.material.dispose(); }
    return m;
  }

  clearRoom() {
    this.decals.forEach(o => { this.scene.remove(o.m); o.m.material.dispose(); });
    this.decals = [];
    Object.values(this.groups).forEach(g => { g.items = []; });
    this.casings.forEach(c => { c.m.visible = false; c.life = 0; });
  }

  initDust() {
    const n = 260, pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() }, lp: { value: new THREE.Vector3() }, ld: { value: new THREE.Vector3(0, 0, 1) }, on: { value: 1 }, map: { value: Mats.decal('soft') } },
      vertexShader: `uniform float t,on; uniform vec3 c,lp,ld; varying float a;
        void main(){ vec3 box=vec3(9.,3.6,9.); vec3 p=position*box+vec3(sin(t*.13+position.y*20.),t*.05,cos(t*.11+position.x*20.))*.6;
          p=mod(p-c,box)-box*.5+c; p.y=mod(p.y,3.6);
          vec3 d=p-lp; float dl=length(d); float k=smoothstep(.80,.97,dot(d/dl,ld))*on;
          a=(.05+k*.95)*smoothstep(8.,1.,dl); vec4 mv=viewMatrix*vec4(p,1.); gl_PointSize=min(9./max(.2,-mv.z),7.); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: 'uniform sampler2D map; varying float a; void main(){ gl_FragColor=vec4(vec3(.85,.9,1.),texture2D(map,gl_PointCoord).a*a*.5); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  initRain() {
    const n = 900, pos = new Float32Array(n * 6), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = Math.random(), y = Math.random(), z = Math.random();
      pos.set([x, y, z, x, y, z], i * 6); end.set([0, 1], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('e', new THREE.BufferAttribute(end, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() } },
      vertexShader: `attribute float e; uniform float t; uniform vec3 c; varying float a;
        void main(){ vec3 box=vec3(16.,9.,16.); vec3 p=position*box; p.y-=t*(13.+position.x*4.); p.x+=t*1.2; p=mod(p-c,box)-box*.5+c; p.y=mod(p.y,9.);
          p.y+=e*.42; p.x-=e*.035; a=.20*(1.-e*.7); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(.55,.68,.85,a); }',
      transparent: true, depthWrite: false
    }));
    this.rain.frustumCulled = false; this.rain.visible = false;
    this.scene.add(this.rain);
  }

  setWeather(w) { this.rain.visible = w === 'rain'; this.dust.visible = w !== 'rain'; this.weather = w; }

  update(dt, time, camera, lightPos, lightDir, lightOn) {
    const h = window.innerHeight * 0.5 / Math.tan(camera.fov * Math.PI / 360) * (window.gameApp ? window.gameApp.renderer.getPixelRatio() : 1);
    for (const key in this.groups) {
      const g = this.groups[key];
      g.mat.uniforms.scale.value = h;
      let w = 0;
      for (let i = 0; i < g.items.length; i++) {
        const p = g.items[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        p.vy -= p.grav * dt;
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.grav && p.y < 0.02) {
          if (p.stain) this.decal('blood', p, 0.25 + Math.random() * 0.45, [0.045, 0.002, 0.002], 0.85);
          continue;
        }
        g.items[w++] = p;
      }
      g.items.length = w;
      for (let i = 0; i < w; i++) {
        const p = g.items[i], k = p.life / p.max;
        g.pos[i * 3] = p.x; g.pos[i * 3 + 1] = p.y; g.pos[i * 3 + 2] = p.z;
        g.col[i * 4] = p.r; g.col[i * 4 + 1] = p.g; g.col[i * 4 + 2] = p.b; g.col[i * 4 + 3] = p.a * Math.min(1, k * 2);
        g.siz[i] = p.s1 + (p.s0 - p.s1) * k;
      }
      g.geo.setDrawRange(0, w);
      g.geo.attributes.position.needsUpdate = g.geo.attributes.acolor.needsUpdate = g.geo.attributes.size.needsUpdate = true;
    }
    for (const f of this.flashes) {
      f.t = Math.max(0, f.t - dt);
      f.l.intensity = f.power * (f.t / f.dur);
    }
    if (this.muzzleT > 0 && (this.muzzleT -= dt) <= 0) this.muzzle.visible = false;
    for (const t of this.tracers) if (t.t > 0 && (t.t -= dt) <= 0) t.m.visible = false;
    for (const c of this.casings) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) { c.m.visible = false; continue; }
      if (c.m.position.y > 0.02 || c.v.y > 0) {
        c.v.y -= 9.8 * dt;
        c.m.position.addScaledVector(c.v, dt);
        c.m.rotation.x += dt * 14; c.m.rotation.z += dt * 9;
        if (c.m.position.y < 0.02) { c.m.position.y = 0.02; c.v.set(c.v.x * 0.4, Math.abs(c.v.y) > 1 ? -c.v.y * 0.35 : 0, c.v.z * 0.4); }
      }
    }
    for (const d of this.decals) if (d.grow && d.t < 1) {
      d.t = Math.min(1, d.t + dt / d.grow);
      d.m.scale.setScalar(d.size * (0.2 + 0.8 * Math.sqrt(d.t)));
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const du = this.dust.material.uniforms;
    du.t.value = time; du.c.value.copy(camera.position); du.lp.value.copy(lightPos); du.ld.value.copy(lightDir); du.on.value = lightOn ? 1 : 0;
    this.rain.material.uniforms.t.value = time; this.rain.material.uniforms.c.value.copy(camera.position);
  }
}
window.LightPool = LightPool;
window.FX = FX;
