// three.js r128：店、道具、キャラクターの見た目
const T = THREE, V3 = (x, y, z) => new T.Vector3(x, y, z);
const FONT = '"Dela Gothic One","Hiragino Kaku Gothic StdN","Noto Sans JP",sans-serif';
function ctex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
const _m = {}; const lin = c => new T.Color(c).convertSRGBToLinear(); // r128は色を自動でリニアにしない
const mat = (c, o) => { const k = c + JSON.stringify(o || 0); if (_m[k]) return _m[k]; const q = { roughness: 0.75, ...o, color: lin(c) }; if (q.emissive) q.emissive = lin(q.emissive); return _m[k] = new T.MeshStandardMaterial(q); };
const _g = {}; const geo = (k, f) => _g[k] || (_g[k] = f());
const box = (w, h, d) => geo('b' + [w, h, d], () => new T.BoxGeometry(w, h, d));
const cyl = (a, b, h, s = 20) => geo('c' + [a, b, h, s], () => new T.CylinderGeometry(a, b, h, s));
const sph = (r, s = 16) => geo('s' + [r, s], () => new T.SphereGeometry(r, s, Math.ceil(s * 0.7)));
const tor = (r, t, a = 20) => geo('t' + [r, t, a], () => new T.TorusGeometry(r, t, 6, a));
function mesh(g, m, x = 0, y = 0, z = 0, shadow = true) { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o; }

const Gfx = {
  init(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
    const s = this.scene = new T.Scene(); s.background = lin('#141a33');
    this.cam = new T.PerspectiveCamera(36, 1, 0.5, 80);
    s.add(new T.HemisphereLight('#fff0df', '#8d7a94', 0.95));
    const d = this.sun = new T.DirectionalLight('#fff2dc', 1.55); d.position.set(-5, 13, 7); d.castShadow = true; d.shadow.mapSize.set(2048, 2048); d.shadow.bias = -0.0006; d.shadow.normalBias = 0.03;
    Object.assign(d.shadow.camera, { left: -10, right: 10, top: 10, bottom: -9, near: 1, far: 34 }); s.add(d);
    for (const x of [-5, 0, 5]) { const p = new T.PointLight('#ff9a4d', 0.55, 9, 1.6); p.position.set(x, 3.1, -5); s.add(p); }
    this.puffs = []; this.steamTex = ctex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 30); q.addColorStop(0, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
    this.room();
  },
  size(w, h) {
    this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.low ? 1 : 2)); this.r.setSize(w, h, false);
    const c = this.cam; c.aspect = w / h; const need = 15.6 / c.aspect, dist = Math.max(need, 11.3) / 2 / Math.tan(T.MathUtils.degToRad(c.fov / 2));
    this.dist = dist; this.dir = V3(0, 0.75, 0.66).normalize(); c.updateProjectionMatrix(); this.aimCam(this.lz ?? -0.75);
  },
  aimCam(z, x = this.lx || 0, k = this.lk || 1) { this.lz = z; this.lx = x; this.lk = k; const c = this.cam, l = V3(x, 0.5, z); c.position.copy(l).addScaledVector(this.dir, this.dist * k); c.lookAt(l); c.updateMatrixWorld(); },
  proj(x, y, z) { const v = V3(x, y, z).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; },
  room() {
    const s = this.scene;
    const floor = ctex(512, 512, (g) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const l = (i + j) % 2 ? 36 : 30; g.fillStyle = `hsl(${12 + (i * 7 + j * 3) % 5},30%,${l + (i * 5 + j * 11) % 4}%)`; g.fillRect(i * 64, j * 64, 64, 64); g.strokeStyle = 'rgba(30,16,20,.45)'; g.lineWidth = 3; g.strokeRect(i * 64, j * 64, 64, 64); } });
    floor.wrapS = floor.wrapT = T.RepeatWrapping; floor.repeat.set(3.9, 1.5);
    const f = mesh(new T.PlaneGeometry(36, 14), new T.MeshStandardMaterial({ map: floor, roughness: 0.6 }), 0, 0, 2, false); f.rotation.x = -Math.PI / 2; s.add(f);
    const wood = ctex(512, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(24,${38 + i % 3 * 4}%,${27 + (i * 5) % 7}%)`; g.fillRect(i * 64, 0, 64, h); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(i * 64, 0, 3, h); g.strokeStyle = 'rgba(0,0,0,.10)'; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(i * 64 + 8 + k * 11, 0); g.bezierCurveTo(i * 64 + 14 + k * 11, 90, i * 64 + 2 + k * 11, 170, i * 64 + 9 + k * 11, h); g.stroke(); } } });
    wood.wrapS = T.RepeatWrapping; wood.repeat.set(5, 1); this.wood = wood;
    const hall = mesh(new T.PlaneGeometry(36, 5), new T.MeshStandardMaterial({ map: wood, color: lin('#c79f7c'), roughness: 0.8 }), 0, 0.01, -6.2, false); hall.rotation.x = -Math.PI / 2; s.add(hall);
    const wall = mesh(new T.PlaneGeometry(36, 7), new T.MeshStandardMaterial({ map: wood, roughness: 0.9 }), 0, 3.5, -7.6, false); s.add(wall);
    // お品書き
    const slip = (t, p) => ctex(96, 320, (g) => { g.fillStyle = '#fff3d4'; g.fillRect(0, 0, 96, 320); g.strokeStyle = '#c8321e'; g.lineWidth = 6; g.strokeRect(5, 5, 86, 310); g.fillStyle = '#20180f'; g.font = `40px ${FONT}`; g.textAlign = 'center'; [...t].forEach((c, i) => g.fillText(c === 'ー' ? '丨' : c, 48, 52 + i * 40)); g.fillStyle = '#c8321e'; g.font = `24px ${FONT}`; g.fillText(p, 48, 300); });
    this.wallThings = () => {
      [['中華そば', '850円'], ['ネギそば', '800円'], ['味玉入り', '1000円'], ['全部のせ', '1300円']].forEach(([a, b], i) => s.add(mesh(new T.PlaneGeometry(0.52, 1.7), new T.MeshStandardMaterial({ map: slip(a, b) }), 2.6 + i * 0.72, 2.0, -7.55, false)));
      const n = ctex(1024, 256, (g, w, h) => { for (let i = 0; i < 5; i++) { g.fillStyle = '#1f3470'; g.fillRect(i * 204.8 + 4, 0, 197, h); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(i * 204.8 + 4, 0, 18, h); } g.fillStyle = '#fff'; g.font = `132px ${FONT}`; g.textAlign = 'center'; ['麺', 'け', 'す', 'じ', 'ー'].forEach((c, i) => g.fillText(c, i * 204.8 + 104, 178)); });
      const nm = new T.MeshStandardMaterial({ map: n, transparent: true, alphaTest: 0.4, side: T.DoubleSide }); this.noren = mesh(new T.PlaneGeometry(4.6, 1.15, 20, 4), nm, -5.6, 2.45, -7.4, false); s.add(this.noren);
      s.add(mesh(box(4.9, 0.09, 0.09), mat('#5a3a22'), -5.6, 3.05, -7.4));
      const door = mesh(new T.PlaneGeometry(4.2, 2.4), new T.MeshBasicMaterial({ color: lin('#141d3d') }), -5.6, 1.2, -7.57, false); s.add(door);
    };
    // 過去作のポスター
    const poster = (src, x, w, h, title) => { const im = new Image(); im.onload = () => { const t = ctex(300, Math.round(300 * h / w), (g, W, H) => { g.fillStyle = '#0e1430'; g.fillRect(0, 0, W, H); const k = Math.max(W / im.width, H / im.height); g.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) * 0.3, im.width * k, im.height * k); g.fillStyle = 'rgba(200,50,30,.92)'; g.fillRect(0, H - 52, W, 52); g.fillStyle = '#fff'; g.font = `27px ${FONT}`; g.textAlign = 'center'; g.fillText(title, W / 2, H - 16); g.strokeStyle = '#fff3d4'; g.lineWidth = 10; g.strokeRect(0, 0, W, H); }); s.add(mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t }), x, 2.05, -7.55, false)); }; im.src = src; };
    this.posters = () => { poster(IMGS.snake, -1.55, 2.1, 1.5, 'K-CITY INCIDENT'); poster(IMGS.evo2, 0.6, 1.25, 1.6, 'ケスモン'); };
    // 提灯
    const lt = () => ctex(256, 256, (g) => { const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#a81f10'); q.addColorStop(0.5, '#ff5a35'); q.addColorStop(1, '#a81f10'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(60,0,0,.35)'; g.lineWidth = 3; for (let y = 16; y < 256; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); } g.fillStyle = '#fff6df'; g.font = `96px ${FONT}`; g.textAlign = 'center'; for (const x of [64, 192]) g.fillText('麺', x, 162); });
    this.lanterns = []; this.hang = () => { const map = lt(), lm = new T.MeshStandardMaterial({ map, emissive: '#ff6a3a', emissiveMap: map, emissiveIntensity: 0.75 }); for (const x of [-7.6, -3.1, 1.75, 5.75, 8]) { const g = new T.Group(); const b = mesh(sph(0.42, 20), lm, 0, -0.55, 0, false); b.scale.y = 1.2; b.rotation.y = -Math.PI / 2 + 0.75; g.add(b, mesh(cyl(0.2, 0.2, 0.1), mat('#1a1210'), 0, -0.04, 0), mesh(cyl(0.2, 0.2, 0.1), mat('#1a1210'), 0, -1.06, 0)); g.position.set(x, 3.95, -6.6); s.add(g); this.lanterns.push(g); } };
    // 裏口
    const bd = new T.Group(); bd.add(mesh(box(0.16, 2.2, 0.16), mat('#3a4a5e'), 0, 1.1, -0.95), mesh(box(0.16, 2.2, 0.16), mat('#3a4a5e'), 0, 1.1, 0.95), mesh(box(0.2, 0.42, 2.1), mat('#2e8b57', { emissive: '#1c6b3f', emissiveIntensity: 0.6 }), 0, 2.35, 0)); bd.position.set(7.3, 0, -1.7); s.add(bd);
    const mt = mesh(box(1.5, 0.04, 1.6), mat('#39424d'), 7.6, 0.02, -1.7, false); s.add(mt);
  },
  // 調理台
  station(st) {
    const g = st.g = new T.Group(); g.position.set(st.x, 0, st.z); this.scene.add(g); const w = st.w, d = st.d, steel = mat('#b9c3cc', { metalness: 0.45, roughness: 0.35 }), dark = mat('#6d4a33');
    const base = (c, top) => { g.add(mesh(box(w - 0.06, 0.82, d - 0.06), c, 0, 0.41, 0), mesh(box(w, 0.1, d), top, 0, 0.87, 0)); };
    const sign = (t, bg) => { const m = mesh(new T.PlaneGeometry(1.1, 0.46), new T.MeshBasicMaterial({ toneMapped: false, map: ctex(256, 96, (q) => { q.fillStyle = bg; q.fillRect(0, 0, 256, 96); q.fillStyle = '#fff'; q.font = `68px ${FONT}`; q.textAlign = 'center'; q.fillText(t, 128, 73); }) }), 0, 0.6, d / 2 + 0.2, false); m.rotation.x = -0.75; g.add(m); };
    st.top = 0.92;
    switch (st.type) {
      case 'seat': g.add(mesh(box(w, 0.86, d - 0.2), mat('#7a2f1c'), 0, 0.43, 0), mesh(box(w, 0.12, d + 0.1), mat('#d9a066', { roughness: 0.45 }), 0, 0.92, 0)); st.top = 0.98; { const q = mesh(cyl(0.3, 0.3, 0.08), mat('#c8321e'), 0, 0.62, -1.3); g.add(q, mesh(cyl(0.05, 0.05, 0.6), steel, 0, 0.3, -1.3)); } break;
      case 'noodle': base(dark, mat('#e8c98e')); { const b = mesh(box(1.05, 0.26, 0.95), mat('#c79a5b'), 0, 1.02, 0); g.add(b); for (let i = 0; i < 6; i++) { const n = this.noodleNest(); n.position.set(-0.32 + i % 3 * 0.32, 1.19, -0.2 + (i > 2 ? 0.4 : 0)); n.scale.setScalar(0.85); g.add(n); } } sign('麺', '#b77a1e'); break;
      case 'bowls': base(dark, steel); st.stack = []; for (let i = 0; i < 8; i++) { const b = this.bowl(); b.position.set(i < 4 ? -0.27 : 0.27, 0.93 + (i % 4) * 0.13, 0); g.add(b); st.stack.push(b); } sign('丼', '#c8321e'); break;
      case 'soup': base(steel, steel); g.add(mesh(cyl(0.6, 0.6, 0.62, 28), steel, 0, 1.2, 0)); { const q = mesh(cyl(0.55, 0.55, 0.05, 28), mat('#c9771f', { roughness: 0.2 }), 0, 1.5, 0, false); g.add(q); const l = mesh(cyl(0.03, 0.03, 0.9), dark, 0.25, 1.75, 0); l.rotation.z = -0.4; g.add(l); } st.steam = 1.6; break;
      case 'boil': base(steel, mat('#2c3138')); g.add(mesh(cyl(0.52, 0.52, 0.34, 26), steel, 0, 1.08, 0)); { const q = mesh(cyl(0.47, 0.47, 0.04, 26), mat('#9fd3e0', { roughness: 0.15 }), 0, 1.24, 0, false); g.add(q); st.water = q; } st.nest = this.noodleNest(); st.nest.position.set(0, 1.28, 0); st.nest.scale.setScalar(1.5); st.nest.visible = false; g.add(st.nest); { const h = mesh(cyl(0.035, 0.035, 0.7), dark, 0.5, 1.45, 0); h.rotation.z = -1.0; g.add(h); st.handle = h; } break;
      case 'board': base(dark, mat('#a9b3bb')); g.add(mesh(box(1.05, 0.07, 0.8), mat('#e9cf9f'), 0, 0.95, 0)); st.knife = new T.Group(); st.knife.add(mesh(box(0.42, 0.13, 0.02), mat('#eef2f5', { metalness: 0.6, roughness: 0.25 }), 0, 0, 0), mesh(box(0.2, 0.06, 0.05), mat('#30221a'), 0.3, 0.04, 0)); st.knife.position.set(0.25, 1.06, 0.3); g.add(st.knife); st.top = 0.99; break;
      case 'meat': base(mat('#dfe6ea', { metalness: 0.2, roughness: 0.4 }), steel); { const m = this.item({ k: 'meat' }); m.position.set(-0.2, 0.95, 0); const n = this.item({ k: 'meat' }); n.position.set(0.25, 0.95, 0.05); g.add(m, n); } sign('肉', '#b5443a'); break;
      case 'negiRaw': base(dark, mat('#7a5c3a')); for (let i = 0; i < 4; i++) { const n = this.item({ k: 'negiRaw' }); n.position.set(0, 0.96 + (i % 2) * 0.08, -0.24 + i * 0.15); g.add(n); } sign('ネギ', '#3f7f2d'); break;
      case 'egg': base(dark, mat('#efe3c8')); for (let i = 0; i < 6; i++) { const e = this.item({ k: 'egg' }); e.position.set(-0.32 + i % 3 * 0.32, 0.94, i > 2 ? 0.2 : -0.18); g.add(e); } sign('味玉', '#c7741a'); break;
      case 'table': base(mat('#8a6246'), mat('#cfa877', { roughness: 0.5 })); break;
      case 'sink': base(steel, steel); g.add(mesh(box(1.0, 0.06, 0.95), mat('#5fa7c4', { roughness: 0.15 }), 0, 0.93, 0, false)); { const p = mesh(cyl(0.05, 0.05, 0.6), steel, 0.5, 1.2, 0), q = mesh(cyl(0.05, 0.05, 0.4), steel, 0.32, 1.48, 0); q.rotation.z = Math.PI / 2; g.add(p, q); } break;
      case 'trash': g.add(mesh(cyl(0.48, 0.4, 0.8, 18), mat('#4b5a68'), 0, 0.4, 0), mesh(cyl(0.42, 0.42, 0.04, 18), mat('#15191e'), 0, 0.8, 0)); st.top = 0.85; sign('ゴミ', '#3b4650'); g.children[g.children.length - 1].position.z = 0.7; break;
    }
    st.anchor = new T.Group(); st.anchor.position.y = st.top; g.add(st.anchor);
  },
  noodleNest() { const g = new T.Group(), m = mat('#f3cf6b', { roughness: 0.6 }); for (let i = 0; i < 4; i++) { const t = mesh(tor(0.14 - i * 0.03, 0.022), m, (i % 2) * 0.02, i * 0.022, 0); t.rotation.x = Math.PI / 2 + (i % 2 ? 0.15 : -0.1); g.add(t); } return g; },
  bowl(dirty) {
    const g = new T.Group(), out = geo('bowlo', () => new T.LatheGeometry([[0.1, 0], [0.13, 0.03], [0.24, 0.1], [0.32, 0.25], [0.29, 0.25], [0.21, 0.11], [0, 0.06]].map(p => new T.Vector2(p[0], p[1])), 24));
    g.add(mesh(out, mat(dirty ? '#a08e86' : '#d63a22', { side: T.DoubleSide, roughness: 0.35 }))); const rim = mesh(tor(0.305, 0.018, 28), mat(dirty ? '#8a7a70' : '#fff3d4'), 0, 0.25, 0); rim.rotation.x = Math.PI / 2; g.add(rim); return g;
  },
  item(it) {
    const g = new T.Group();
    switch (it.k) {
      case 'bowl': g.add(this.bowl()); {
        const has = k => it.has.includes(k);
        if (has('soup')) g.add(mesh(cyl(0.27, 0.27, 0.02, 24), mat('#b8651a', { roughness: 0.15 }), 0, 0.2, 0, false));
        if (has('noodle')) { const n = this.noodleNest(); n.position.y = has('soup') ? 0.2 : 0.12; n.scale.setScalar(1.45); g.add(n); }
        if (has('chashu')) for (const [x, z] of [[-0.1, -0.08], [0.04, -0.14]]) { const m = this.slice(); m.position.set(x, 0.265, z); m.rotation.z = 0.2; g.add(m); }
        if (has('negi')) for (let i = 0; i < 7; i++) { const t = mesh(tor(0.032, 0.013, 10), mat(i % 2 ? '#7cc142' : '#d8efb0'), 0.1 + Math.cos(i * 2.1) * 0.07, 0.275, 0.09 + Math.sin(i * 2.1) * 0.06); t.rotation.x = Math.PI / 2; g.add(t); }
        if (has('egg')) { const e = this.egg(); e.position.set(-0.12, 0.25, 0.12); g.add(e); }
      } break;
      case 'dirty': for (let i = 0; i < it.n; i++) { const b = this.bowl(true); b.position.y = i * 0.12; g.add(b); } break;
      case 'raw': { const n = this.noodleNest(); n.scale.setScalar(1.5); g.add(n); } break;
      case 'noodle': case 'over': { const n = this.noodleNest(); n.scale.setScalar(1.7); n.position.y = 0.12; if (it.k === 'over') n.traverse(o => { if (o.isMesh) o.material = mat('#a9a58c'); }); const b = mesh(geo('bask', () => new T.CylinderGeometry(0.28, 0.2, 0.2, 18, 1, true)), mat('#c9d2d8', { metalness: 0.5, roughness: 0.3, side: T.DoubleSide }), 0, 0.12, 0); g.add(b, n); } break;
      case 'meat': { const m = mesh(cyl(0.2, 0.2, 0.55, 18), mat('#a8553c'), 0, 0.2, 0); m.rotation.z = Math.PI / 2; g.add(m); for (const x of [-0.16, 0, 0.16]) { const t = mesh(tor(0.2, 0.014), mat('#f4e6d0'), x, 0.2, 0); t.rotation.y = Math.PI / 2; g.add(t); } } break;
      case 'negiRaw': { const a = mesh(cyl(0.05, 0.05, 0.5, 10), mat('#f3f7e4'), -0.22, 0.06, 0), b = mesh(cyl(0.07, 0.05, 0.45, 10), mat('#4e9a35'), 0.24, 0.06, 0); a.rotation.z = b.rotation.z = Math.PI / 2; g.add(a, b); } break;
      case 'chashu': for (let i = 0; i < (it.n || 1); i++) { const m = this.slice(); m.scale.setScalar(1.5); m.position.set(-0.12 + i * 0.16, 0.03 + i * 0.02, 0); g.add(m); } break;
      case 'negi': for (let i = 0; i < 6 * (it.n || 1); i++) { const t = mesh(tor(0.05, 0.02, 10), mat(i % 2 ? '#7cc142' : '#d8efb0'), Math.cos(i * 2.4) * 0.05 * Math.sqrt(i), 0.03 + (i % 3) * 0.02, Math.sin(i * 2.4) * 0.05 * Math.sqrt(i)); t.rotation.x = Math.PI / 2; g.add(t); } break;
      case 'egg': { const e = this.egg(); e.scale.setScalar(1.5); g.add(e); } break;
    }
    return g;
  },
  slice() { const g = new T.Group(); g.add(mesh(cyl(0.12, 0.12, 0.025, 18), mat('#e2a08a'), 0, 0, 0)); const r = mesh(tor(0.112, 0.014, 20), mat('#8d4430'), 0, 0.006, 0), q = mesh(tor(0.055, 0.011, 16), mat('#fbe9dd'), 0.01, 0.014, 0); r.rotation.x = q.rotation.x = Math.PI / 2; g.add(r, q); return g; },
  egg() { const g = new T.Group(), e = mesh(geo('egg', () => new T.SphereGeometry(0.095, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), mat('#f1d9b4'), 0, 0.07, 0); e.scale.set(1, 0.7, 1.25); const c = mesh(cyl(0.094, 0.094, 0.012, 18), mat('#fff8ea'), 0, 0.072, 0); c.scale.z = 1.25; g.add(e, c, mesh(cyl(0.052, 0.052, 0.014, 16), mat('#f28a1c', { roughness: 0.25 }), 0, 0.076, 0.01)); return g; },
  hold(anchor, it) { const k = it ? JSON.stringify(it) : ''; if (anchor.userData.k === k) return; anchor.userData.k = k; while (anchor.children.length) anchor.remove(anchor.children[0]); if (it) anchor.add(this.item(it)); },
  puff(x, y, z, o = {}) {
    if (this.puffs.length > 70) return; const m = new T.SpriteMaterial({ map: this.steamTex, color: o.c || '#ffffff', transparent: true, opacity: 0, depthWrite: false }), s = new T.Sprite(m); s.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
    this.scene.add(s); this.puffs.push({ s, t: 0, life: o.life || 1.4, v: V3((Math.random() - 0.5) * (o.sp || 0.3), o.up ?? 0.8, (Math.random() - 0.5) * (o.sp || 0.3)), a: o.a || 0.35, k: o.k || 0.7 });
  },
  tickFx(dt, t) {
    this.puffs = this.puffs.filter(p => { p.t += dt; const k = p.t / p.life; if (k >= 1) { this.scene.remove(p.s); p.s.material.dispose(); return false; } p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.k * (0.5 + k)); p.s.material.opacity = p.a * Math.sin(Math.PI * k); return true; });
    this.lanterns.forEach((l, i) => { l.rotation.z = Math.sin(t * 1.1 + i * 1.7) * 0.05; });
    if (this.noren) { const a = this.noren.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(t * 1.6 + a.getX(i) * 2.2) * 0.07 * (0.6 - a.getY(i))); a.needsUpdate = true; }
  }
};

// ---- けすじー／めっし（ksg_bio の3Dモデル） ----
const Rig = {
  src: {},
  async load(prog) {
    for (const n of ['kesuji', 'messi']) {
      const s = atob(MODELS[n].glb), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
      const g = await new Promise((ok, ng) => new T.GLTFLoader().parse(b.buffer, '', ok, ng));
      const map = await new Promise((ok, ng) => { const im = new Image(); im.onload = () => { const t = new T.Texture(im); t.flipY = false; t.encoding = T.sRGBEncoding; t.anisotropy = 4; t.needsUpdate = true; ok(t); }; im.onerror = ng; im.src = MODELS[n].tex; });
      this.src[n] = { scene: g.scene, clips: g.animations, map }; prog && prog();
    }
    const d = this.src.kesuji.clips.find(c => /Dance/.test(c.name)); this.src.messi.clips = this.src.messi.clips.concat(d.clone());
    this.head = this.cutHead();
  },
  make(n, tint) {
    const S = this.src[n], root = T.SkeletonUtils.clone(S.scene), g = new T.Group(); g.add(root); const m = new T.MeshStandardMaterial({ map: S.map, roughness: 0.8, skinning: true, color: lin(tint || '#ffffff') });
    const B = {}; root.traverse(o => { if (o.isSkinnedMesh) { o.material = m; o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; } if (o.isBone) B[o.name] = o; });
    const mix = new T.AnimationMixer(root), A = {}; for (const c of S.clips) { const k = /Run/.test(c.name) ? 'run' : /Walk/.test(c.name) ? 'walk' : /Dance/.test(c.name) ? 'dance' : 'idle'; A[k] = mix.clipAction(c); A[k].play(); A[k].setEffectiveWeight(k === 'idle' ? 1 : 0); }
    const hand = new T.Group(); hand.position.set(0, 1.02, 0.52); g.add(hand); g.scale.setScalar(1.3);
    const tool = new T.Group(); tool.add(mesh(cyl(0.02, 0.02, 0.6, 8), mat('#d9dfe4', { metalness: 0.6, roughness: 0.3 }), 0, 0.3, 0), mesh(sph(0.12, 12), mat('#d9dfe4', { metalness: 0.6, roughness: 0.3 }), 0, 0.62, 0)); tool.visible = false; g.add(tool);
    return { g, root, B, mix, A, hand, tool, m, w: { idle: 1, run: 0, walk: 0, dance: 0 }, head: 1.6, t: Math.random() * 9 };
  },
  // 頭だけ切り出す（蛇けすじー用）
  cutHead() {
    let sk; this.src.kesuji.scene.traverse(o => { if (o.isSkinnedMesh) sk = o; }); const G = sk.geometry, J = sk.skeleton.bones.map(b => /Head|head|neck/.test(b.name)), si = G.attributes.skinIndex, sw = G.attributes.skinWeight, P = G.attributes.position;
    const isH = i => { let a = 0; for (const [q, w] of [[si.getX(i), sw.getX(i)], [si.getY(i), sw.getY(i)], [si.getZ(i), sw.getZ(i)], [si.getW(i), sw.getW(i)]]) if (J[q]) a += w; return a > 0.6; };
    const idx = [], I = G.index; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (isH(a) && isH(b) && isH(c)) idx.push(a, b, c); }
    const H = new T.BufferGeometry(); H.setAttribute('position', P.clone()); H.setAttribute('normal', G.attributes.normal.clone()); H.setAttribute('uv', G.attributes.uv.clone()); H.setIndex(idx);
    const bb = new T.Box3(), v = V3(); idx.forEach(i => bb.expandByPoint(v.fromBufferAttribute(P, i))); const c = bb.getCenter(V3()), h = bb.max.y - bb.min.y; H.translate(-c.x, -c.y, -c.z); H.scale(1 / h, 1 / h, 1 / h); return H;
  },
  aim(bone, child, dir) { // boneがdir(ワールド)を向くように回す
    bone.updateWorldMatrix(true, true); const a = bone.getWorldPosition(V3()), b = child.getWorldPosition(V3()).sub(a).normalize(), q = new T.Quaternion().setFromUnitVectors(b, dir.clone().normalize()), w = bone.getWorldQuaternion(new T.Quaternion()), p = bone.parent.getWorldQuaternion(new T.Quaternion()).invert(); bone.quaternion.copy(p.multiply(q.multiply(w)));
  },
  tick(r, dt, st) { // st:{speed,carry,work,dance,swing}
    r.t += dt; const want = st.dance ? 'dance' : st.speed > 3.2 ? 'run' : st.speed > 0.3 ? 'walk' : 'idle';
    for (const k in r.A) { r.w[k] += ((k === want ? 1 : 0) - r.w[k]) * Math.min(1, dt * 12); r.A[k].setEffectiveWeight(r.w[k]); } r.A.run.timeScale = 1.15; r.mix.update(dt);
    r.B.Head.scale.setScalar(r.head); if (r.w.idle > 0.5) r.root.position.y = Math.sin(r.t * 3) * 0.012; else r.root.position.y = 0;
    const f = V3(Math.sin(r.g.rotation.y), 0, Math.cos(r.g.rotation.y)), s = V3(f.z, 0, -f.x), B = r.B; // s:体の左
    if (st.dance) { r.tool.visible = false; return; }
    const arm = (L, side, up, down) => { const A = B[L + 'Arm'], F = B[L + 'ForeArm'], H = B[L + 'Hand']; Rig.aim(A, F, f.clone().multiplyScalar(up[0]).addScaledVector(s, side * up[1]).add(V3(0, up[2], 0))); Rig.aim(F, H, f.clone().multiplyScalar(down[0]).addScaledVector(s, side * down[1]).add(V3(0, down[2], 0))); };
    r.tool.visible = st.swing > 0;
    if (st.swing > 0) { const k = 1 - st.swing; arm('Right', -1, [0.8, 0.25, 0.9 - k * 1.6], [1, 0, 0.8 - k * 1.8]); r.tool.position.set(-0.25, 1.35 - k * 0.35, 0.45); r.tool.rotation.set(-0.4 + k * 2.1, 0, 0); if (st.carry) arm('Left', 1, [0.5, 0.3, -0.8], [1, -0.5, 0.15]); }
    else if (st.carry) { arm('Left', 1, [0.45, 0.35, -0.85], [1, -0.35, 0.18]); arm('Right', -1, [0.45, 0.35, -0.85], [1, -0.35, 0.18]); }
    else if (st.work) { const q = Math.sin(r.t * 22) * 0.35; arm('Right', -1, [0.55, 0.25, -0.7], [1, -0.2, -0.1 + q]); arm('Left', 1, [0.5, 0.3, -0.8], [1, -0.45, -0.25]); }
    else if (want === 'idle') { arm('Left', 1, [0.05, 0.22, -1], [0.18, 0.08, -1]); arm('Right', -1, [0.05, 0.22, -1], [0.18, 0.08, -1]); }
    else if (st.reach) { arm('Left', 1, [1, 0.2, 0.1 + Math.sin(r.t * 7) * 0.1], [1, 0, 0.2]); arm('Right', -1, [1, 0.2, 0.1 - Math.sin(r.t * 7) * 0.1], [1, 0, 0.2]); }
  }
};

// ---- 客 ----
const Guest = {
  make(type, day) {
    const g = new T.Group(); let head = 2.0, face = null;
    if (type === 'salary' || type === 'student') {
      const st = type === 'student', skin = mat(['#f0c6a0', '#e3b089', '#f5d3b3'][Math.random() * 3 | 0]), cl = mat(st ? ['#3f6fb0', '#d06a86', '#3d8f80'][Math.random() * 3 | 0] : ['#39415a', '#54493f', '#2f4a4a'][Math.random() * 3 | 0]), hair = mat(['#221a17', '#4a3022', '#6b6b70'][Math.random() * (st ? 2 : 3) | 0]);
      const b = mesh(sph(0.38), cl, 0, 1.0, 0); b.scale.set(1, 1.15, 0.78); g.add(b, mesh(sph(0.4, 22), skin, 0, 1.62, 0)); const h = mesh(geo('hair', () => new T.SphereGeometry(0.43, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48)), hair, 0, 1.66, -0.05); h.rotation.x = -0.35; g.add(h);
      for (const x of [-0.14, 0.14]) { const e = mesh(sph(0.045, 10), mat('#1a1414'), x, 1.6, 0.375, false); e.scale.y = 1.35; g.add(e, mesh(sph(0.055, 8), mat('#ee9a86'), x * 1.75, 1.5, 0.33, false)); }
      if (!st) { g.add(mesh(box(0.09, 0.32, 0.03), mat('#c8321e'), 0, 1.08, 0.3)); for (const x of [-0.14, 0.14]) g.add(mesh(tor(0.085, 0.014), mat('#20242c'), x, 1.6, 0.4, false)); }
      for (const x of [-0.4, 0.4]) { const a = mesh(sph(0.12), cl, x, 1.0, 0.22); a.scale.set(1, 1, 2); g.add(a, mesh(sph(0.09), skin, x * 0.8, 1.02, 0.48)); }
    } else if (type === 'kesumon') { const n = Math.min(4, day + 1), h = [1.95, 2.3, 1.75, 2.35][n - 1], ar = [542 / 720, 510 / 720, 760 / 470, 760 / 718][n - 1]; g.add(this.board(Guest.tex('evo' + n), h * ar, h, 0.45)); head = h + 0.3; }
    else if (type === 'peach') { g.add(this.board(Guest.peach(), 1.7, 1.9, 0.55)); head = 2.4; }
    else if (type === 'spider') {
      const f = mat('#7a5638', { roughness: 1 }), f2 = mat('#3d2a1d', { roughness: 1 }), body = mesh(sph(0.42), f, 0, 1.15, 0), ab = mesh(sph(0.46), f2, 0, 1.1, -0.6); ab.scale.set(0.95, 0.9, 1.15); g.add(body, ab, mesh(box(0.12, 0.03, 0.7), mat('#f0e2c4'), 0, 1.52, -0.55));
      const eye = (x, y, r) => { g.add(mesh(sph(r, 16), mat('#0c0f14', { roughness: 0.08 }), x, y, 0.36, false), mesh(sph(r * 0.32, 8), mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.5 }), x + r * 0.3, y + r * 0.4, 0.36 + r * 0.85, false)); }; eye(-0.15, 1.22, 0.14); eye(0.15, 1.22, 0.14); eye(-0.35, 1.3, 0.075); eye(0.35, 1.3, 0.075);
      this.legs = 0; g.userData.legs = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const L = new T.Group(); L.position.set(s * 0.32, 1.1, 0.25 - i * 0.24); const a = mesh(cyl(0.05, 0.065, 0.55, 8), f2, s * 0.24, 0.14, 0), b = mesh(cyl(0.03, 0.05, 0.75, 8), f, s * 0.52, -0.18, 0); a.rotation.z = -s * 1.05; b.rotation.z = s * 0.25; L.add(a, b); L.rotation.y = -s * (0.75 - i * 0.45); g.add(L); g.userData.legs.push([L, s, i]); } head = 1.95;
    } else if (type === 'snake') {
      const gm = new T.MeshStandardMaterial({ map: Rig.src.kesuji.map, color: lin('#b5e08f'), roughness: 0.6, side: T.DoubleSide }), H = mesh(Rig.head, gm, 0, 2.3, 0.1); H.scale.setScalar(1.75); g.add(H); g.userData.head = H; g.userData.neck = []; for (let i = 0; i < 9; i++) { const s = mesh(sph(0.5 - i * 0.012, 14), mat(i % 2 ? '#4f7a3c' : '#6c9a4c', { roughness: 0.5 }), 0, 1.4, -0.5); s.scale.y = 0.75; g.add(s); g.userData.neck.push(s); } head = 3.35;
    }
    g.userData.top = head; return g;
  },
  board(tex, w, h, y) { const m = mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: T.DoubleSide, roughness: 0.9, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.18 }), 0, y + h / 2, 0); m.rotation.x = -0.32; return m; },
  _t: {}, tex(k) { if (this._t[k]) return this._t[k]; const im = new Image(), t = new T.Texture(im); t.encoding = T.sRGBEncoding; im.onload = () => { t.needsUpdate = true; }; im.src = IMGS[k]; return this._t[k] = t; },
  peach() { // ケスモンサバイバーの「×口桃型ボス」と同じ描き方
    return this._t.peach || (this._t.peach = ctex(320, 350, (g) => {
      const r = 128; g.translate(160, 190); g.fillStyle = '#5c3818'; g.fillRect(-r * .07, -r * 1.2, r * .14, r * .36);
      for (const s of [-1, 1]) { g.save(); g.translate(s * r * .08, -r * 1.0); g.rotate(s * .48); g.fillStyle = '#5fb04a'; g.strokeStyle = '#143d1b'; g.lineWidth = 4; g.beginPath(); g.ellipse(s * r * .34, -r * .05, r * .36, r * .16, 0, 0, 7); g.fill(); g.stroke(); g.restore(); }
      const q = g.createRadialGradient(-r * .28, -r * .25, r * .08, 0, r * .05, r * 1.15); q.addColorStop(0, '#ffe3dc'); q.addColorStop(.55, '#ff9aa0'); q.addColorStop(1, '#d8496a'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -r * .92); g.bezierCurveTo(r * .55, -r * .88, r * 1.14, -r * .32, r * 1.02, r * .32); g.bezierCurveTo(r * .92, r * .86, r * .35, r * 1.02, 0, r * .88); g.bezierCurveTo(-r * .35, r * 1.02, -r * .92, r * .86, -r * 1.02, r * .32); g.bezierCurveTo(-r * 1.14, -r * .32, -r * .55, -r * .88, 0, -r * .92); g.fill(); g.strokeStyle = '#8a1f3d'; g.lineWidth = 7; g.stroke();
      for (const s of [-1, 1]) { g.fillStyle = '#1a0510'; g.beginPath(); g.ellipse(s * r * .36, -r * .14, r * .17, r * .14, s * .25, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(s * r * .33, -r * .18, r * .05, 0, 7); g.fill(); }
      g.lineCap = 'round'; for (const [c, w] of [['#1c0410', 26], ['#ffe14a', 13]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-30, r * .24); g.lineTo(30, r * .52); g.moveTo(30, r * .24); g.lineTo(-30, r * .52); g.stroke(); }
    }));
  },
  tick(c, t, dt) {
    const g = c.g, u = g.userData, eat = c.state === 'eat', mad = c.state === 'wait' && c.pat / c.max < 0.3; g.position.y = c.state === 'in' || c.state === 'out' ? Math.abs(Math.sin(t * 9)) * 0.09 : eat ? Math.abs(Math.sin(t * 11)) * 0.05 : Math.sin(t * 2 + c.id) * 0.015; if (c.type !== 'snake') g.rotation.z = mad ? Math.sin(t * 26) * 0.045 : 0;
    if (u.legs) for (const [L, s, i] of u.legs) L.rotation.z = s * (Math.sin(t * (c.state === 'wait' ? 3 : 13) + i * 1.3) * 0.14 + (i === 0 && eat ? 0.6 : 0));
    if (u.head) { const k = c.rise, hx = Math.sin(t * 1.3 + c.id * 2) * 0.22, hy = -3 + k * 5.35 + Math.sin(t * 2.1 + c.id) * 0.08 - (eat ? Math.abs(Math.sin(t * 9)) * 0.35 : 0), hz = 0.15 + (eat ? 0.25 : 0); u.head.position.set(hx, hy, hz); u.head.rotation.set(0.12 + (eat ? 0.35 : 0), Math.sin(t * 0.9 + c.id) * 0.2, mad ? Math.sin(t * 25) * 0.07 : Math.sin(t * 1.3 + c.id * 2) * 0.1); u.neck.forEach((s, i) => { const q = (i + 1) / 9; s.position.set(hx * (1 - q) + Math.sin(t * 1.3 + i * 0.7 + c.id) * 0.2 * q, hy - 0.55 - q * 2.6, hz - 0.35 - Math.sin(q * Math.PI) * 0.55); }); }
  }
};
