/**
 * Overlay.js - 液晶の最前面に出す文字・カットイン・ボタン・HUD
 * 見た目は css/lcd.css。ここでは要素の出し入れだけを行う。
 */
export const wait = ms => new Promise(r => setTimeout(r, ms));

const html = (cls, inner = '') => {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = inner;
  return el;
};

/** 縁取りを二重にかけるため、同じ文字を data-t にも持たせる */
export const glyph = (text, cls = '') => `<span class="gl ${cls}" data-t="${text}">${text}</span>`;

/** 文字数に合わせて画面幅(843px)に収まる字の大きさを返す */
export const fitSize = (text, max, room = 740) => {
  const units = [...text].reduce((n, c) => n + (c.charCodeAt(0) < 0x2000 ? 0.66 : 1.02), 0.3);
  return Math.round(Math.min(max, room / units));
};
export const sized = (text, max, room) => `<div style="font-size:${fitSize(text, max, room)}px">${glyph(text)}</div>`;

export class Overlay {
  constructor(host) {
    this.host = host;
    this.persist = new Map();
  }

  /** 一定時間で消える要素。戻り値の Promise は消え終わりで解決 */
  async show(cls, inner, ms) {
    const el = html(cls, inner);
    this.host.appendChild(el);
    await wait(ms);
    el.classList.add('out');
    await wait(260);
    el.remove();
  }

  /** 名前付きで出しっぱなしにする要素 */
  put(name, cls, inner) {
    this.drop(name, true);
    const el = html(cls, inner);
    this.persist.set(name, el);
    this.host.appendChild(el);
    return el;
  }

  drop(name, now = false) {
    const el = this.persist.get(name);
    if (!el) return;
    this.persist.delete(name);
    if (now) el.remove();
    else {
      el.classList.add('out');
      setTimeout(() => el.remove(), 260);
    }
  }

  clear() {
    this.persist.clear();
    this.host.replaceChildren();
  }

  flash(color = '#fff', ms = 320) {
    const el = html('ov-flash');
    el.style.background = color;
    el.style.animationDuration = `${ms}ms`;
    this.host.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  /** リーチタイトル */
  title(main, sub, level = 'white', ms = 1900) {
    return this.show(`ov-title lv-${level}`, `
      <div class="band"></div>
      <div class="sub">${sub}</div>
      <div class="main">${sized(main, 140)}</div>`, ms);
  }

  /** 画面下のセリフ */
  telop(text, level = 'white', ms = 1900) {
    this.drop('telop', true);
    this.put('telop', `ov-telop lv-${level}`, `<p>${text}</p>`);
    clearTimeout(this._telop);
    this._telop = setTimeout(() => this.drop('telop'), ms);
  }

  /** 横長カットイン */
  cutIn(img, text, level = 'red', ms = 1500) {
    return this.show(`ov-cutin lv-${level}`, `
      <div class="strip"><div class="lines"></div><img src="${img}" alt=""><div class="say">${sized(text, 84, 480)}</div></div>`, ms);
  }

  /** 中央に叩きつける大文字 */
  slam(text, level = 'gold', ms = 1200, small = '') {
    return this.show(`ov-slam lv-${level}`, `${small ? `<small>${small}</small>` : ''}${sized(text, 150)}`, ms);
  }

  /** シャッター（役物の鉄扉と同時に液晶側も閉じる） */
  shutter(closed) {
    if (closed) {
      if (!this.persist.has('shutter')) {
        this.put('shutter', 'ov-shutter', `<i></i><i></i><b><img src="assets/img/evo4.webp" alt=""></b>`);
      }
      void this.persist.get('shutter').offsetWidth;
      this.persist.get('shutter').classList.add('shut');
      return wait(300);
    }
    const el = this.persist.get('shutter');
    if (!el) return wait(0);
    el.classList.remove('shut');
    return wait(300).then(() => this.drop('shutter', true));
  }

  /** 暗転。look: dim=薄暗く / charge=溜め / pulse=フリーズ中の鼓動 */
  black(look, name = 'black') {
    this.put(name, `ov-black ${look}`, '');
  }
}
