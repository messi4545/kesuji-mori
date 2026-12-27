// K-CITY INCIDENT REMAKE - タッチ操作
// - 左：スティック（移動、端まで倒すとダッシュ）
// - 右：スワイプで視点、ボタンで構え・射撃・回避・近接など

class TouchControls {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('touch-controls');
    this.stickBase = document.getElementById('touch-stick');
    this.stickKnob = document.getElementById('touch-stick-knob');
    this.aimBtn = document.getElementById('tbtn-aim');

    this.stickTouchId = null;
    this.stickCenter = { x: 0, y: 0 };
    this.stickRadius = 55;

    this.lookTouchId = null;
    this.lookLast = { x: 0, y: 0 };

    this.setupStick();
    this.setupButtons();
    this.setupLookSwipe();
    this.visibilityLoop();
  }

  static isTouchDevice() {
    return ('ontouchstart' in window) ||
      (navigator.maxTouchPoints > 0) ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  // ---------- バーチャルスティック ----------
  setupStick() {
    const zone = document.getElementById('touch-stick-zone');

    zone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.stickTouchId !== null) return;
      const t = e.changedTouches[0];
      this.stickTouchId = t.identifier;

      // タッチした位置にスティックを出現させる（フローティングスティック）
      const zr = zone.getBoundingClientRect();
      const r = this.stickBase.offsetWidth / 2;
      const cx = Math.min(Math.max(t.clientX, zr.left + r), zr.right - r);
      const cy = Math.min(Math.max(t.clientY, zr.top + r), zr.bottom - r);
      this.stickBase.style.left = `${cx - zr.left - r}px`;
      this.stickBase.style.top = `${cy - zr.top - r}px`;
      this.stickBase.classList.add('active');
      this.stickCenter = { x: cx, y: cy };
      this.stickRadius = r * 0.85;
      this.updateStick(t.clientX, t.clientY);
    }, { passive: false });

    const onMove = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stickTouchId) {
          e.preventDefault();
          this.updateStick(t.clientX, t.clientY);
        }
      }
    };
    const onEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stickTouchId) {
          this.stickTouchId = null;
          this.resetStick();
        }
      }
    };
    zone.addEventListener('touchmove', onMove, { passive: false });
    zone.addEventListener('touchend', onEnd);
    zone.addEventListener('touchcancel', onEnd);
  }

  updateStick(x, y) {
    let dx = x - this.stickCenter.x;
    let dy = y - this.stickCenter.y;
    const dist = Math.hypot(dx, dy);
    const max = this.stickRadius;
    if (dist > max) {
      dx = dx / dist * max;
      dy = dy / dist * max;
    }
    this.stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

    const nx = dx / max;
    const ny = dy / max;
    const mag = Math.min(1, dist / max);
    const input = this.app.input, dead = 0.16;
    input.moveX = mag > dead ? nx : 0;
    input.moveY = mag > dead ? -ny : 0;
    input.run = mag > 0.92 && (this.app.settings.view === 'tps' ? true : ny < -0.5);
  }

  resetStick() {
    this.stickKnob.style.transform = 'translate(-50%, -50%)';
    this.stickBase.classList.remove('active');
    const input = this.app.input;
    input.moveX = input.moveY = 0; input.run = false;
  }

  // ---------- アクションボタン ----------
  setupButtons() {
    const app = this.app;
    const bind = (id, onDown, onUp) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.add('pressed');
        if (onDown) onDown();
      }, { passive: false });
      const end = (e) => {
        e.preventDefault();
        el.classList.remove('pressed');
        if (onUp) onUp();
      };
      el.addEventListener('touchend', end, { passive: false });
      el.addEventListener('touchcancel', end, { passive: false });
    };

    const act = fn => () => { if (app.isPlaying) fn(); };
    bind('tbtn-aim', act(() => { app.input.aim = !app.input.aim; }));
    bind('tbtn-fire', act(() => { app.input.fireHeld = true; app.fire(); }), () => { app.input.fireHeld = false; });
    bind('tbtn-dodge', act(() => { app.input.dodge = true; }));
    bind('tbtn-melee', act(() => app.player.melee(app.enemies)));
    bind('tbtn-reload', act(() => app.player.reload()));
    bind('tbtn-action', act(() => app.interact()));
    bind('tbtn-focus', act(() => app.useFocus()));
    bind('tbtn-turn', act(() => { app.input.quickTurn = true; }));
    bind('tbtn-inv', act(() => app.openMenu('inv')));
    bind('tbtn-pause', act(() => app.pause()));
  }

  // ---------- スワイプで視点操作 ----------
  setupLookSwipe() {
    const canvas = document.getElementById('canvas3d');
    canvas.addEventListener('touchstart', (e) => {
      if (this.lookTouchId !== null) return;
      const t = e.changedTouches[0];
      this.lookTouchId = t.identifier;
      this.lookLast = { x: t.clientX, y: t.clientY };
    }, { passive: true });

    canvas.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== this.lookTouchId) continue;
        e.preventDefault();
        const dx = t.clientX - this.lookLast.x;
        const dy = t.clientY - this.lookLast.y;
        this.lookLast = { x: t.clientX, y: t.clientY };
        if (this.app.isPlaying) this.app.look(dx * 0.0052, dy * 0.0052);
      }
    }, { passive: false });

    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.lookTouchId) this.lookTouchId = null;
      }
    };
    canvas.addEventListener('touchend', end);
    canvas.addEventListener('touchcancel', end);
  }

  // ゲーム状態に応じてボタンの表示・構えボタンの点灯を切り替え
  visibilityLoop() {
    const app = this.app;
    const show = app.isPlaying;
    this.root.style.display = show ? 'block' : 'none';
    if (!show && this.stickTouchId !== null) {
      this.stickTouchId = null;
      this.resetStick();
    }
    document.getElementById('tbtn-focus').classList.toggle('ready', app.player.focus >= 100);
    if (this.aimBtn) this.aimBtn.classList.toggle('active', !!app.input.aim);
    requestAnimationFrame(() => this.visibilityLoop());
  }

  // スタート時：フルスクリーン＆横画面ロックを試みる（非対応端末では無視）
  static async enterImmersive() {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen && !document.fullscreenElement) {
        await el.requestFullscreen({ navigationUI: 'hide' });
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    } catch (e) { /* ignore */ }
    try {
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
      }
    } catch (e) { /* ignore */ }
  }
}

window.TouchControls = TouchControls;
