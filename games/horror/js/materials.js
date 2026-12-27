// K-CITY INCIDENT REMAKE - 手続き生成PBRマテリアル
// 画像ファイルなしで、色・法線・粗さマップを起動時に生成する

const Mats = (() => {
  const S = 512;
  const lib = {};
  let N = null; // タイル可能なfBmノイズ（0..1）

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;

  // 決定論的乱数（毎回同じ見た目にする）
  let seed = 1337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed & 0xfffffff) / 0x10000000; };

  function buildNoise() {
    const out = new Float32Array(S * S);
    let amp = 0.5;
    let total = 0;
    for (let cells = 8; cells <= 128; cells *= 2) {
      const g = new Float32Array(cells * cells);
      for (let i = 0; i < g.length; i++) g[i] = rnd();
      const step = cells / S;
      for (let y = 0; y < S; y++) {
        const fy = y * step, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
        const r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < S; x++) {
          const fx = x * step, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
          const x1 = (x0 + 1) % cells;
          const a = g[r0 + x0] + (g[r0 + x1] - g[r0 + x0]) * sx;
          const b = g[r1 + x0] + (g[r1 + x1] - g[r1 + x0]) * sx;
          out[y * S + x] += (a + (b - a) * sy) * amp;
        }
      }
      total += amp;
      amp *= 0.55;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    N = out;
  }

  // ノイズ参照（倍率は整数にするとタイルが保たれる）
  const n = (x, y, m = 1, ox = 0, oy = 0) => N[(((y * m + oy) | 0) & (S - 1)) * S + (((x * m + ox) | 0) & (S - 1))];
  // 亀裂ライン（ノイズの等高線）
  const crack = (x, y, m, ox, oy, w) => 1 - smooth(0, w, Math.abs(n(x, y, m, ox, oy) - 0.5));

  function toTexture(data, srgb) {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d');
    const img = new ImageData(data, S, S);
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    return t;
  }

  // fn(x, y, o) が o.r/g/b(0..1), o.h(高さ), o.rough を書き込む
  function bake(name, fn, opts = {}) {
    const col = new Uint8ClampedArray(S * S * 4);
    const nor = new Uint8ClampedArray(S * S * 4);
    const rgh = new Uint8ClampedArray(S * S * 4);
    const H = new Float32Array(S * S);
    const o = { r: 0, g: 0, b: 0, h: 0, rough: 0.8, metal: 0 };
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        o.metal = 0;
        fn(x, y, o);
        const i = y * S + x, j = i * 4;
        col[j] = o.r * 255; col[j + 1] = o.g * 255; col[j + 2] = o.b * 255; col[j + 3] = 255;
        rgh[j] = 255; rgh[j + 1] = o.rough * 255; rgh[j + 2] = o.metal * 255; rgh[j + 3] = 255;
        H[i] = o.h;
      }
    }
    const k = opts.bump || 3;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const l = H[y * S + ((x - 1) & (S - 1))], r = H[y * S + ((x + 1) & (S - 1))];
        const u = H[((y - 1) & (S - 1)) * S + x], d = H[((y + 1) & (S - 1)) * S + x];
        const nx = (l - r) * k, ny = (d - u) * k;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        const j = (y * S + x) * 4;
        nor[j] = (nx * inv * 0.5 + 0.5) * 255;
        nor[j + 1] = (ny * inv * 0.5 + 0.5) * 255;
        nor[j + 2] = (inv * 0.5 + 0.5) * 255;
        nor[j + 3] = 255;
      }
    }
    const rt = toTexture(rgh, false);
    const m = new THREE.MeshStandardMaterial({
      map: toTexture(col, true),
      normalMap: toTexture(nor, false),
      roughnessMap: rt,
      metalnessMap: opts.metal ? rt : null,
      roughness: 1,
      metalness: opts.metal ? 1 : 0,
      envMapIntensity: opts.env !== undefined ? opts.env : 0.6
    });
    m.name = name;
    // uvScale: 1mあたり何タイルか（Kitがワールド寸法UVに掛ける）
    m.userData.uvScale = opts.uv || 0.5;
    if (opts.color) m.color.setHex(opts.color).convertSRGBToLinear();
    lib[name] = m;
    return m;
  }

  // 既存テクスチャの色違い
  function tint(name, base, hex, extra = {}) {
    const m = lib[base].clone();
    m.name = name;
    m.userData.uvScale = extra.uv || lib[base].userData.uvScale;
    m.color.setHex(hex).convertSRGBToLinear();
    delete extra.uv;
    Object.assign(m, extra);
    lib[name] = m;
    return m;
  }

  function flat(name, hex, rough = 0.6, metal = 0, extra = {}) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: rough, metalness: metal, envMapIntensity: 0.7 }, extra));
    m.color.setHex(hex).convertSRGBToLinear();
    m.name = name;
    m.userData.uvScale = 1;
    lib[name] = m;
    return m;
  }

  function glow(name, hex, power = 2) {
    const m = new THREE.MeshBasicMaterial({ fog: true });
    m.color.setHex(hex).convertSRGBToLinear().multiplyScalar(power);
    m.name = name;
    m.userData.uvScale = 1;
    m.userData.noShadow = true;
    lib[name] = m;
    return m;
  }

  function build() {
    if (N) return lib;
    buildNoise();

    // --- 病院の床タイル（市松・欠け・黒ずみ・乾いた血） ---
    bake('tile', (x, y, o) => {
      const T = 128, gx = x % T, gy = y % T, ix = (x / T) | 0, iy = (y / T) | 0;
      const e = Math.min(gx, gy, T - gx, T - gy);
      const grout = 1 - smooth(1.5, 4, e);
      const id = n(ix * 97 + 11, iy * 61 + 7, 1);
      const base = (ix + iy) % 2 ? 0.62 : 0.40;
      const g1 = n(x, y, 1, 40, 9), g2 = n(x, y, 3, 77, 13);
      const dirt = smooth(0.42, 0.72, g1) * 0.55 + g2 * 0.14;
      const cr = crack(x, y, 1, 200, 91, 0.012) * (id > 0.52 ? 1 : 0);
      let v = base * (0.86 + id * 0.22) * (1 - dirt) * (1 - cr * 0.6);
      v = mix(v, 0.11, grout);
      const blood = smooth(0.70, 0.78, n(x, y, 1, 300, 333)) * 0.7;
      o.r = mix(v * 0.98, 0.19, blood); o.g = mix(v * 1.02, 0.035, blood); o.b = mix(v * 0.95, 0.03, blood);
      o.h = (1 - grout) * (0.8 + id * 0.2) - cr * 0.6 + g2 * 0.08;
      o.rough = clamp01(0.30 + dirt * 0.75 + grout * 0.5 - blood * 0.1);
    }, { uv: 0.42, bump: 2.6, env: 0.9 });

    // --- 病院の壁（剥がれた漆喰。腰壁はKit側で別マテリアル） ---
    bake('plaster', (x, y, o) => {
      const a = n(x, y, 1, 5, 80), b = n(x, y, 2, 140, 20), f = n(x, y, 6, 9, 99);
      const peel = smooth(0.60, 0.635, a * 0.75 + b * 0.25);
      const streak = smooth(0.5, 0.85, n(x, y >> 4, 2, 60, 0)) * 0.32;
      const v = (0.60 + f * 0.10) * (1 - streak) * (0.80 + b * 0.32);
      o.r = mix(v * 0.94, 0.30 + f * 0.1, peel);
      o.g = mix(v * 0.98, 0.265 + f * 0.09, peel);
      o.b = mix(v * 0.88, 0.22 + f * 0.08, peel);
      o.h = (1 - peel) * 0.8 + f * 0.22 - crack(x, y, 1, 311, 47, 0.008) * 0.35;
      o.rough = 0.82 + peel * 0.12;
    }, { uv: 0.3, bump: 3.2, env: 0.35 });

    // --- 腰壁の光沢タイル（緑） ---
    bake('wainscot', (x, y, o) => {
      const W = 64, HH = 64, gx = x % W, gy = y % HH;
      const e = Math.min(gx, gy, W - gx, HH - gy), grout = 1 - smooth(1, 3, e);
      const id = n(((x / W) | 0) * 83 + 5, ((y / HH) | 0) * 59 + 3, 1);
      const d = smooth(0.40, 0.75, n(x, y, 1, 90, 210));
      const miss = id > 0.67 ? 1 : 0;
      const v = (0.30 + id * 0.14) * (1 - d * 0.6);
      o.r = mix(mix(v * 0.62, 0.20, miss), 0.10, grout);
      o.g = mix(mix(v * 1.05, 0.19, miss), 0.10, grout);
      o.b = mix(mix(v * 0.86, 0.17, miss), 0.09, grout);
      o.h = (1 - grout) * (miss ? 0.25 : 1);
      o.rough = clamp01(0.22 + d * 0.5 + grout * 0.5 + miss * 0.5);
    }, { uv: 0.8, bump: 2.2, env: 0.9 });

    // --- コンクリート ---
    bake('concrete', (x, y, o) => {
      const a = n(x, y, 1, 12, 34), b = n(x, y, 4, 56, 78), c = crack(x, y, 1, 170, 8, 0.009);
      const wet = smooth(0.54, 0.66, n(x, y, 1, 256, 128));
      const v = (0.36 + a * 0.16 + b * 0.07) * (1 - c * 0.55) * (1 - wet * 0.42);
      o.r = v; o.g = v * 1.0; o.b = v * 0.98;
      o.h = (a * 0.5 + b * 0.35) * (1 - wet * 0.8) - c * 0.6;
      o.rough = mix(0.86, 0.16, wet);
    }, { uv: 0.25, bump: 3, env: 1.0 });

    // --- 濡れたアスファルト ---
    bake('asphalt', (x, y, o) => {
      const g = n(x, y, 8, 3, 1), a = n(x, y, 1, 77, 5), c = crack(x, y, 1, 33, 280, 0.007);
      const wet = smooth(0.50, 0.60, n(x, y, 1, 128, 380));
      const v = (0.17 + g * 0.16 + a * 0.06) * (1 - wet * 0.5) * (1 - c * 0.6);
      o.r = v; o.g = v * 1.01; o.b = v * 1.04;
      o.h = g * 0.7 * (1 - wet) - c * 0.8;
      o.rough = mix(0.84, 0.08, wet);
    }, { uv: 0.22, bump: 3.4, env: 1.3 });

    // --- 泥と枯草 ---
    bake('dirt', (x, y, o) => {
      const a = n(x, y, 1, 22, 44), b = n(x, y, 5, 8, 6), wet = smooth(0.54, 0.64, n(x, y, 1, 199, 301));
      const grass = smooth(0.48, 0.62, n(x, y, 2, 91, 12)) * smooth(0.45, 0.6, b);
      const v = (0.20 + a * 0.13 + b * 0.10) * (1 - wet * 0.5);
      o.r = mix(v * 1.12, 0.20, grass); o.g = mix(v * 0.95, 0.23, grass); o.b = mix(v * 0.72, 0.12, grass);
      o.h = (a * 0.7 + b * 0.7) * (1 - wet) + grass * 0.3;
      o.rough = mix(0.95, 0.12, wet);
    }, { uv: 0.2, bump: 4.5, env: 1.1 });

    // --- 木の板 ---
    bake('wood', (x, y, o) => {
      const P = 64, ix = (x / P) | 0, gx = x % P;
      const gap = 1 - smooth(1, 3.5, Math.min(gx, P - gx));
      const id = n(ix * 71 + 9, 5, 1);
      const grain = n(x * 1.0 + ix * 37, (y >> 3), 4, 10, 0), a = n(x, y, 1, 61, 19);
      const v = (0.26 + grain * 0.22 + id * 0.12) * (0.7 + a * 0.5) * (1 - gap * 0.85);
      o.r = v * 1.12; o.g = v * 0.80; o.b = v * 0.55;
      o.h = (1 - gap) + grain * 0.35;
      o.rough = 0.62 + a * 0.3;
    }, { uv: 0.6, bump: 2.6, env: 0.5 });

    // --- 研究所の金属パネル ---
    bake('panel', (x, y, o) => {
      const W = 256, gx = x % W, gy = y % W;
      const e = Math.min(gx, gy, W - gx, W - gy);
      const seam = 1 - smooth(1.5, 5, e), bevel = smooth(5, 11, e);
      const bx = Math.min(Math.abs(gx - 20), Math.abs(gx - 236)), by = Math.min(Math.abs(gy - 20), Math.abs(gy - 236));
      const bolt = 1 - smooth(4, 6.5, Math.hypot(bx, by));
      const a = n(x, y, 1, 20, 120), s = n(x >> 3, y, 4, 0, 60);
      const rust = smooth(0.60, 0.72, n(x, y, 1, 330, 70) + seam * 0.12);
      const v = (0.42 + s * 0.08) * (0.75 + a * 0.4) * (1 - seam * 0.8);
      o.r = mix(v * 0.92, 0.26, rust); o.g = mix(v * 1.0, 0.13, rust); o.b = mix(v * 1.04, 0.07, rust);
      o.h = bevel * 0.8 + bolt * 0.7 - seam * 0.4;
      o.rough = clamp01(0.34 + a * 0.25 + rust * 0.4);
      o.metal = 0.75 * (1 - rust);
    }, { uv: 0.33, bump: 2.4, metal: true, env: 1.0 });

    // --- 縞鋼板の床 ---
    bake('plate', (x, y, o) => {
      const T = 32, ix = (x / T) | 0, iy = (y / T) | 0, dx = (x % T) - 16, dy = (y % T) - 16;
      const f = (ix + iy) % 2 ? 1 : -1, u = (dx + f * dy) * 0.707, w = (dx - f * dy) * 0.707;
      const lug = 1 - smooth(0.8, 1.15, Math.hypot(u / 11, w / 3.4));
      const a = n(x, y, 1, 60, 60), wet = smooth(0.52, 0.64, n(x, y, 1, 180, 20));
      const v = (0.27 + a * 0.16 + lug * 0.14) * (1 - wet * 0.35);
      o.r = v * 0.95; o.g = v; o.b = v * 1.03;
      o.h = lug; o.rough = mix(0.46 + a * 0.2, 0.15, wet); o.metal = 0.6;
    }, { uv: 0.55, bump: 1.8, metal: true, env: 1.0 });

    // --- 錆びた塗装金属 ---
    bake('metal', (x, y, o) => {
      const a = n(x, y, 1, 150, 9), b = n(x, y, 5, 4, 14);
      const rust = smooth(0.56, 0.66, a * 0.7 + b * 0.3);
      const v = 0.72 * (0.82 + b * 0.24);
      o.r = mix(v, 0.36 + b * 0.18, rust); o.g = mix(v, 0.18 + b * 0.08, rust); o.b = mix(v, 0.09, rust);
      o.h = (1 - rust) * 0.6 + b * 0.3 * rust;
      o.rough = mix(0.40, 0.92, rust); o.metal = 0.35 * (1 - rust);
    }, { uv: 0.5, bump: 2.4, metal: true, env: 0.8 });

    // --- 波板 ---
    bake('corrugated', (x, y, o) => {
      const w = Math.sin((x / S) * Math.PI * 2 * 8) * 0.5 + 0.5;
      const a = n(x, y, 1, 9, 222), rust = smooth(0.52, 0.68, a + (y / S) * 0.0);
      const st = n(x, y >> 4, 3, 45, 0), v = (0.50 + w * 0.12) * (0.75 + st * 0.35);
      o.r = mix(v * 0.95, 0.34, rust); o.g = mix(v, 0.17, rust); o.b = mix(v * 1.02, 0.09, rust);
      o.h = w * 6; o.rough = mix(0.45, 0.9, rust); o.metal = 0.4 * (1 - rust);
    }, { uv: 0.5, bump: 1.0, metal: true, env: 0.8 });

    // --- レンガ ---
    bake('brick', (x, y, o) => {
      const BH = 32, BW = 85.333, row = (y / BH) | 0, sx = (x + (row % 2) * BW / 2) % S, gx = sx % BW, gy = y % BH;
      const e = Math.min(gx, gy, BW - gx, BH - gy), mort = 1 - smooth(1.5, 4, e);
      const id = n(((sx / BW) | 0) * 91 + 3, row * 47 + 1, 1), a = n(x, y, 3, 31, 7), g = n(x, y, 1, 400, 10);
      const v = (0.26 + id * 0.2 + a * 0.12) * (0.65 + g * 0.55);
      o.r = mix(v * 1.15, 0.2, mort); o.g = mix(v * 0.72, 0.19, mort); o.b = mix(v * 0.6, 0.17, mort);
      o.h = (1 - mort) * (0.7 + id * 0.3) + a * 0.25; o.rough = 0.88;
    }, { uv: 0.6, bump: 2.8, env: 0.3 });

    // --- 濡れた肉（クリーチャー用。色は個別マテリアル側） ---
    bake('flesh', (x, y, o) => {
      const a = n(x, y, 1, 60, 200), b = n(x, y, 3, 17, 71), v1 = crack(x, y, 2, 88, 140, 0.035);
      const v = 0.62 + a * 0.35 + b * 0.18 - v1 * 0.34;
      o.r = clamp01(v + v1 * 0.12); o.g = clamp01(v * 0.92); o.b = clamp01(v * 0.92);
      o.h = a * 1.2 + b * 0.7 + v1 * 0.55;
      o.rough = clamp01(0.34 + b * 0.35);
    }, { uv: 1, bump: 4, env: 0.9 });

    // 色違い・単色
    tint('labWall', 'panel', 0xb8c8cc);
    tint('darkPanel', 'panel', 0x6d7880);
    tint('ceiling', 'concrete', 0x8a8f8a);
    tint('paintGreen', 'metal', 0x5b7a62);
    tint('paintBlue', 'metal', 0x4c6b86);
    tint('paintRed', 'metal', 0x9c3a30);
    tint('paintYellow', 'metal', 0xc99a2e);
    tint('paintWhite', 'metal', 0xc9ccc4);
    tint('paintGrey', 'metal', 0x737c80);
    tint('paintDark', 'metal', 0x363c40);
    tint('counterWood', 'wood', 0xb89a80);
    tint('darkWood', 'wood', 0x7d6656);
    tint('bark', 'flesh', 0x4a3d31, { roughness: 1.6 });
    tint('skinRed', 'flesh', 0x7d2026);
    flat('steel', 0x8d959b, 0.28, 0.9, { envMapIntensity: 1.1 });
    flat('blackMetal', 0x24282c, 0.42, 0.7);
    flat('rubber', 0x141516, 0.9, 0);
    flat('plasticWhite', 0xb9bbb2, 0.55, 0);
    flat('plasticDark', 0x23272b, 0.5, 0.1);
    flat('cloth', 0x7f8a80, 0.95, 0);
    flat('clothBlood', 0x5a1d1a, 0.7, 0);
    flat('paper', 0xb5ab90, 0.95, 0);
    flat('leather', 0x3c211c, 0.55, 0);
    flat('grassBlade', 0x46522a, 0.9, 0, { side: THREE.DoubleSide });
    flat('leaf', 0x3f8a3c, 0.6, 0, { side: THREE.DoubleSide });
    flat('voidBlack', 0x020303, 1, 0);
    flat('glass', 0x8fb0b8, 0.06, 0.1, { transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 1.8, side: THREE.DoubleSide });
    lib.glass.userData.noShadow = true;
    flat('tank', 0x4dffb0, 0.08, 0, { transparent: true, opacity: 0.30, depthWrite: false, envMapIntensity: 1.6 });
    lib.tank.emissive.setHex(0x0b7a48).convertSRGBToLinear();
    lib.tank.emissiveIntensity = 1.4;
    lib.tank.userData.noShadow = true;
    glow('glowWhite', 0xdcebff, 3.2);
    glow('glowWarm', 0xffc27a, 3.4);
    glow('glowRed', 0xff2a1a, 3.2);
    glow('glowGreen', 0x35ff8c, 2.4);
    glow('glowCyan', 0x4fd8ff, 2.6);
    glow('glowDim', 0x5b6a70, 0.5);
    glow('monitor', 0x4fd0b0, 1.3);
    flat('silhouette', 0x0b0f18, 1, 0, { envMapIntensity: 0.1 });
    flat('waterDark', 0x0a1418, 0.03, 0.2, { envMapIntensity: 2 });
    flat('webSilk', 0xb9c2c4, 0.8, 0, { transparent: true, opacity: 0.7 });
    flat('laneYellow2', 0xa8842c, 0.7, 0);
    flat('lanePaint', 0x8c8f8c, 0.7, 0);
    flat('brass', 0xb98a34, 0.3, 0.9);
    flat('gunmetal', 0x2c3036, 0.34, 0.85, { envMapIntensity: 1.2 });
    flat('skin', 0xb88468, 0.62, 0);
    flat('gunGrip', 0x3a241a, 0.7, 0);
    flat('tankHot', 0xff8a4a, 0.08, 0, { transparent: true, opacity: 0.22, depthWrite: false });
    lib.tankHot.userData.noShadow = true;
    glow('glowHot', 0xff7a30, 3.0);
    glow('glowRedDim', 0xff2a1a, 0.7);
    glow('glowViolet', 0xb060ff, 2.6);
    return lib;
  }

  // 血だまり・しみのデカールテクスチャ
  const decalCache = {};
  function decal(kind) {
    if (decalCache[kind]) return decalCache[kind];
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    if (kind === 'blood' || kind === 'pool') {
      const blobs = kind === 'pool' ? 34 : 60;
      g.fillStyle = '#fff';
      for (let i = 0; i < blobs; i++) {
        const a = rnd() * Math.PI * 2, d = kind === 'pool' ? rnd() * 58 : Math.pow(rnd(), 1.6) * 112;
        const r = kind === 'pool' ? 22 + rnd() * 26 : 2 + rnd() * 16 * (1 - d / 130);
        g.beginPath();
        g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r * (kind === 'pool' ? 1 : 1.7), r, a, 0, 7);
        g.fill();
      }
    } else if (kind === 'soft') {
      const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    } else if (kind === 'smoke') {
      const id = g.createImageData(256, 256);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const d = Math.hypot(x - 128, y - 128) / 128;
        const a = clamp01(1 - d) * smooth(0.25, 0.75, n(x, y, 1, 80, 31)) * (1 - d * d);
        const j = (y * 256 + x) * 4;
        id.data[j] = id.data[j + 1] = id.data[j + 2] = 255; id.data[j + 3] = clamp01(a * 1.5) * 255;
      }
      g.putImageData(id, 0, 0);
    } else if (kind === 'flash') {
      const gr = g.createRadialGradient(128, 128, 0, 128, 128, 120);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,240,190,.9)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
      g.fillStyle = gr;
      g.beginPath();
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2, r = i % 2 ? 26 + rnd() * 16 : 70 + rnd() * 54;
        g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      }
      g.closePath(); g.fill();
    } else if (kind === 'hole') {
      const gr = g.createRadialGradient(128, 128, 4, 128, 128, 90);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.95)'); gr.addColorStop(0.45, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    } else if (kind === 'edge') { // 壁際の疑似AO
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,.85)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    } else if (kind === 'cone') { // 光の筋（縦方向に減衰）
      const id = g.createImageData(256, 256);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const v = 1 - y / 255, j = (y * 256 + x) * 4;
        id.data[j] = id.data[j + 1] = id.data[j + 2] = 255;
        id.data[j + 3] = v * v * 255 * (0.75 + 0.25 * n(x * 2, y, 1, 5, 5));
      }
      g.putImageData(id, 0, 0);
    }
    const t = new THREE.CanvasTexture(c);
    decalCache[kind] = t;
    return t;
  }

  // 看板・張り紙・ポスター（文字入り）
  function sign(lines, { w = 512, h = 160, bg = '#d8d6c6', fg = '#1c2320', font = 'bold 64px "Hiragino Sans","Yu Gothic",sans-serif', worn = 0.5, emissive = 0 } = {}) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, w / 2, h * (i + 0.5) / lines.length + 4, w * 0.92));
    for (let i = 0; i < 260 * worn; i++) {
      g.fillStyle = `rgba(${40 + rnd() * 30},${28 + rnd() * 20},18,${rnd() * 0.22})`;
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, rnd() * 26, rnd() * 9, rnd() * 3, 0, 7); g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    if (emissive) {
      const m = new THREE.MeshBasicMaterial({ map: t });
      m.color.setScalar(emissive);
      return m;
    }
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, envMapIntensity: 0.4 });
  }

  return { build, get: (k) => lib[k], lib, decal, sign, noise: n, C: (hex) => new THREE.Color(hex).convertSRGBToLinear() };
})();
window.Mats = Mats;
