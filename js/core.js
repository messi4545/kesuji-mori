// けすじーの森：描画の土台（three.js r128）
const T = THREE, V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const FONT = '"Mochiy Pop One","Hiragino Maru Gothic ProN","Noto Sans JP",sans-serif';
const rnd = a => a[Math.random() * a.length | 0], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const seeded = s => { let a = 0; for (const c of String(s)) a = Math.imul(a ^ c.charCodeAt(0), 2654435761) + 7 | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

// 地面が奥へ丸まって見える効果。外のカメラ(near=1)だけに効き、部屋(near=.3)と影には効かない
const BEND = { k: 0.0085, d: 19 };
const bendGL = `if (projectionMatrix[2][3] < -0.5 && projectionMatrix[3][2] < -1.5) { float bd = -mvPosition.z - ${BEND.d.toFixed(1)}; mvPosition.xyz -= (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * bd * bd * ${BEND.k.toFixed(4)}; }\n`;
T.ShaderChunk.project_vertex = T.ShaderChunk.project_vertex.replace('gl_Position = projectionMatrix * mvPosition;', bendGL + 'gl_Position = projectionMatrix * mvPosition;');
T.ShaderLib.sprite.vertexShader = T.ShaderLib.sprite.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', bendGL + 'gl_Position = projectionMatrix * mvPosition;');

const lin = c => new T.Color(c).convertSRGBToLinear();
function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; }
function ctex(w, h, fn) { const t = new T.CanvasTexture(typeof w === 'number' ? canvas(w, h, fn) : w); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
const _m = {}; const mat = (c, o) => { const k = c + JSON.stringify(o || 0); if (_m[k]) return _m[k]; const q = { roughness: 0.85, ...o, color: lin(c) }; if (q.emissive) q.emissive = lin(q.emissive); return _m[k] = new T.MeshStandardMaterial(q); };
const VC = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const VCS = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.15 });
function mesh(g, m, x = 0, y = 0, z = 0, shadow = true) { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o; }

// 部品の配列から、頂点カラー付きの1メッシュを作る。[形, 寸法, 色, 位置, 回転, 拡大]
const SHAPE = {
  b: a => new T.BoxGeometry(...a), c: a => new T.CylinderGeometry(a[0], a[1], a[2], a[3] || 14), s: a => new T.SphereGeometry(a[0], a[1] || 14, Math.ceil((a[1] || 14) * 0.7)),
  o: a => new T.ConeGeometry(a[0], a[1], a[2] || 12), t: a => new T.TorusGeometry(a[0], a[1], 7, a[2] || 18, a[3] || Math.PI * 2), i: a => new T.IcosahedronGeometry(a[0], a[1] ?? 1), h: a => new T.SphereGeometry(a[0], 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
};
const _geo = {};
function build(parts) {
  const P = [], N = [], C = [], m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
  for (const [s, a, col, p = [0, 0, 0], r = [0, 0, 0], k = [1, 1, 1]] of parts) {
    let g = SHAPE[s](a); if (g.index) g = g.toNonIndexed(); q.setFromEuler(e.set(...r)); m.compose(V3(...p), q, V3(...k)); g.applyMatrix4(m); if (s === 'i') g.computeVertexNormals(); const c = lin(col), n = g.attributes.position.count;
    P.push(g.attributes.position.array); N.push(g.attributes.normal.array); const cc = new Float32Array(n * 3); for (let i = 0; i < n; i++) { cc[i * 3] = c.r; cc[i * 3 + 1] = c.g; cc[i * 3 + 2] = c.b; } C.push(cc); g.dispose();
  }
  const cat = l => { const o = new Float32Array(l.reduce((s, a) => s + a.length, 0)); let i = 0; for (const a of l) { o.set(a, i); i += a.length; } return o; };
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(cat(P), 3)); G.setAttribute('normal', new T.BufferAttribute(cat(N), 3)); G.setAttribute('color', new T.BufferAttribute(cat(C), 3)); return G;
}
const model = (key, parts) => _geo[key] || (_geo[key] = build(typeof parts === 'function' ? parts() : parts));

const Gfx = {
  low: false, puffs: [],
  init(cv) {
    const r = this.r = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    this.out = new T.Scene(); this.room = new T.Scene(); this.cam = new T.PerspectiveCamera(32, 1, 1, 110);
    this.hemi = new T.HemisphereLight('#ffffff', '#8fae7a', 0.8); this.sun = new T.DirectionalLight('#ffffff', 1.5); const s = this.sun.shadow; this.sun.castShadow = true; s.mapSize.set(2048, 2048); s.bias = -0.0006; s.normalBias = 0.035; Object.assign(s.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 });
    this.out.add(this.hemi, this.sun, this.sun.target); this.out.fog = new T.Fog('#bfe3f5', 34, 62);
    this.rh = new T.HemisphereLight('#fff4e2', '#a08a78', 0.75); this.rs = new T.DirectionalLight('#fff0d8', 0.9); this.rs.castShadow = true; this.rs.shadow.mapSize.set(1024, 1024); this.rs.shadow.bias = -0.0008; this.rs.shadow.normalBias = 0.03; Object.assign(this.rs.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 }); this.rs.position.set(4, 14, 7); this.room.add(this.rh, this.rs); this.room.background = new T.Color('#2b1f19');
    this.soft = ctex(64, 64, g => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 30); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
    this.scene = this.out;
  },
  size(w, h) { this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.low ? 1 : 1.75)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); },
  inside(v) { this.scene = v ? this.room : this.out; this.cam.near = v ? 0.3 : 1; this.cam.updateProjectionMatrix(); },
  look(x, y, z, dist, pitch) { const c = this.cam, k = this.w < this.h ? 1.25 : 1; dist *= k; c.position.set(x, y + Math.sin(pitch) * dist, z + Math.cos(pitch) * dist); c.lookAt(x, y, z); c.updateMatrixWorld(); },
  proj(x, y, z) { const v = V3(x, y, z).applyMatrix4(this.cam.matrixWorldInverse); if (this.scene === this.out) { const d = -v.z - BEND.d, u = V3(0, 1, 0).transformDirection(this.cam.matrixWorldInverse); v.addScaledVector(u, -d * d * BEND.k); } const z0 = v.z; v.applyMatrix4(this.cam.projectionMatrix); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h, z0 < 0]; },
  puff(x, y, z, o = {}) { if (this.puffs.length > 90) return; const m = new T.SpriteMaterial({ map: o.map || this.soft, color: lin(o.c || '#ffffff'), transparent: true, opacity: 0, depthWrite: false }), s = new T.Sprite(m), j = o.j ?? 0.4; s.position.set(x + (Math.random() - 0.5) * j, y, z + (Math.random() - 0.5) * j); this.scene.add(s); this.puffs.push({ s, sc: this.scene, t: 0, life: o.life || 0.9, v: V3((Math.random() - 0.5) * (o.sp ?? 0.8), o.up ?? 0.8, (Math.random() - 0.5) * (o.sp ?? 0.8)), g: o.g || 0, a: o.a || 0.6, k: o.k || 0.5 }); },
  burst(x, y, z, c, n = 8, o = {}) { for (let i = 0; i < n; i++) this.puff(x, y, z, { c: Array.isArray(c) ? rnd(c) : c, sp: 3, up: 2.2, g: 6, k: 0.22, a: 1, life: 0.7, ...o }); },
  tick(dt) { this.puffs = this.puffs.filter(p => { p.t += dt; const k = p.t / p.life; if (k >= 1) { p.sc.remove(p.s); p.s.material.dispose(); return false; } p.v.y -= p.g * dt; p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.k * (0.6 + k * 0.7)); p.s.material.opacity = p.a * Math.min(1, (1 - k) * 2.5); return true; }); }
};

// 持ち物の絵を3Dモデルから作る、小さな別レンダラー
const Icon = {
  c: {}, init() { const r = this.r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(112, 112); r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; this.s = new T.Scene(); this.s.add(new T.HemisphereLight('#fff', '#a99', 1)); const d = new T.DirectionalLight('#fff', 1.6); d.position.set(3, 6, 5); this.s.add(d); this.cam = new T.PerspectiveCamera(24, 1, 0.3, 60); },
  shoot(obj, yaw = -0.5, pitch = 0.4) { const b = new T.Box3().setFromObject(obj), c = b.getCenter(V3()), r = b.getSize(V3()).length() / 2 || 1, d = r / Math.sin(T.MathUtils.degToRad(12)) * 0.92; this.cam.position.set(c.x + Math.sin(-yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d); this.cam.lookAt(c); this.s.add(obj); this.r.render(this.s, this.cam); this.s.remove(obj); return canvas(112, 112, g => g.drawImage(this.r.domElement, 0, 0)); },
  of(key, f) { return this.c[key] || (this.c[key] = f()); }
};
