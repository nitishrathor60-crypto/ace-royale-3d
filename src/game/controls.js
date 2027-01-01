// Keyboard (desktop) + Pure Swipe / Slide Touch Controls (mobile, zero clunky buttons!)
export class InputController {
  constructor() {
    this.keys = new Set();
    this.touchMove = { x: 0, z: 0 };
    this.pendingShot = null; // { type, aimX, aimZ, time }
    this.p2PendingShot = null;
    this.onKeyDownBound = (e) => this._onKeyDown(e);
    this.onKeyUpBound = (e) => this._onKeyUp(e);
    window.addEventListener('keydown', this.onKeyDownBound, { passive: false });
    window.addEventListener('keyup', this.onKeyUpBound);
  }

  _onKeyDown(e) {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (code === 'Space' || code === 'KeyJ') this.queueShot('flat');
    else if (code === 'KeyK') this.queueShot('topspin');
    else if (code === 'KeyL') this.queueShot('slice');
    else if (code === 'KeyU') this.queueShot('lob');
    else if (code === 'KeyI') this.queueShot('drop');

    if (code === 'Enter' || code === 'Numpad0' || code === 'Slash') this.queueP2Shot('flat');
    else if (code === 'Period') this.queueP2Shot('topspin');
    else if (code === 'Comma') this.queueP2Shot('slice');
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  queueShot(type, aimX = null, aimZ = null) {
    this.pendingShot = { type, aimX, aimZ, time: performance.now() };
  }

  queueP2Shot(type) {
    this.p2PendingShot = { type, time: performance.now() };
  }

  consumeShot() {
    if (!this.pendingShot) return null;
    if (performance.now() - this.pendingShot.time > 340) {
      this.pendingShot = null;
      return null;
    }
    const s = this.pendingShot;
    this.pendingShot = null;
    return s;
  }

  consumeP2Shot() {
    if (!this.p2PendingShot) return null;
    if (performance.now() - this.p2PendingShot.time > 260) {
      this.p2PendingShot = null;
      return null;
    }
    const s = this.p2PendingShot.type;
    this.p2PendingShot = null;
    return s;
  }

  getMoveP1(isLocal2P = false) {
    let x = this.touchMove.x;
    let z = this.touchMove.z;
    if (this.keys.has('KeyA') || (!isLocal2P && this.keys.has('ArrowLeft'))) x -= 1;
    if (this.keys.has('KeyD') || (!isLocal2P && this.keys.has('ArrowRight'))) x += 1;
    if (this.keys.has('KeyW') || (!isLocal2P && this.keys.has('ArrowUp'))) z -= 1;
    if (this.keys.has('KeyS') || (!isLocal2P && this.keys.has('ArrowDown'))) z += 1;
    const mag = Math.hypot(x, z);
    if (mag > 1) { x /= mag; z /= mag; }
    return { x, z };
  }

  getMoveP2() {
    let x = 0;
    let z = 0;
    if (this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('ArrowDown')) z += 1;
    const mag = Math.hypot(x, z);
    if (mag > 1) { x /= mag; z /= mag; }
    return { x, z };
  }

  /**
   * Pure Slide/Swipe Touch Controls (no ugly on-screen buttons!):
   * - Drag smoothly on the lower half OR left side to slide/move your player
   * - Swipe upward/diagonally anywhere on the court to hit & aim (fast=FLAT, curve/up=TOPSPIN, side=SLICE, short down=DROP, very long slow up=LOB)
   * - Renders a sleek golden swipe ribbon on `trailCanvas`
   */
  bindSwipeSurface(surfaceEl, trailCanvas, onSwipeCallout) {
    if (!surfaceEl) return;
    const ctx = trailCanvas ? trailCanvas.getContext('2d') : null;
    const resizeTrail = () => {
      if (!trailCanvas) return;
      trailCanvas.width = window.innerWidth;
      trailCanvas.height = window.innerHeight;
    };
    resizeTrail();
    window.addEventListener('resize', resizeTrail);

    let active = new Map(); // pointerId -> { sx, sy, lx, ly, t0, mode: 'move'|'swipe', pts: [] }
    let fadeTimer = null;

    const drawTrail = (pts, color = '#f4c95d') => {
      if (!ctx || !trailCanvas) return;
      ctx.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
      if (pts.length < 2) return;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < pts.length; i++) {
        const alpha = i / pts.length;
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha * 0.85;
        ctx.lineWidth = 2 + alpha * 10;
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const clearTrailSoon = () => {
      clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => {
        if (ctx && trailCanvas) ctx.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
      }, 220);
    };

    surfaceEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a, input, select, .modal-panel, .overlay')) return;
      const isMoveZone = e.clientX < window.innerWidth * 0.34 && e.clientY > window.innerHeight * 0.42;
      active.set(e.pointerId, {
        sx: e.clientX,
        sy: e.clientY,
        lx: e.clientX,
        ly: e.clientY,
        t0: performance.now(),
        mode: isMoveZone ? 'move' : 'swipe',
        pts: [{ x: e.clientX, y: e.clientY }],
      });
    }, { passive: true });

    surfaceEl.addEventListener('pointermove', (e) => {
      const tr = active.get(e.pointerId);
      if (!tr) return;
      const dx = e.clientX - tr.sx;
      const dy = e.clientY - tr.sy;
      tr.lx = e.clientX;
      tr.ly = e.clientY;
      tr.pts.push({ x: e.clientX, y: e.clientY });
      if (tr.pts.length > 16) tr.pts.shift();

      if (tr.mode === 'move') {
        const maxDrag = 68;
        this.touchMove.x = Math.max(-1, Math.min(1, dx / maxDrag));
        this.touchMove.z = Math.max(-1, Math.min(1, dy / maxDrag));
      } else {
        drawTrail(tr.pts, dy < -20 ? '#f4c95d' : '#38bdf8');
      }
    }, { passive: true });

    const finish = (e) => {
      const tr = active.get(e.pointerId);
      if (!tr) return;
      active.delete(e.pointerId);

      if (tr.mode === 'move') {
        this.touchMove.x = 0;
        this.touchMove.z = 0;
        return;
      }

      const dx = e.clientX - tr.sx;
      const dy = e.clientY - tr.sy;
      const dist = Math.hypot(dx, dy);
      const dt = Math.max(40, performance.now() - tr.t0);
      const speed = dist / dt; // px per ms

      if (dist < 22) {
        // Quick tap on court = balanced Flat/Serve hit!
        this.queueShot('flat', 0, 0);
        clearTrailSoon();
        return;
      }

      // Aim horizontally based on swipe direction
      const aimX = Math.max(-1, Math.min(1, dx / 135));
      let shotType = 'topspin';
      let color = '#ff7b4a';

      if (dy > 38) {
        shotType = 'drop';
        color = '#c084fc';
      } else if (Math.abs(dx) > Math.abs(dy) * 1.45 && dist > 55) {
        shotType = 'slice';
        color = '#38bdf8';
      } else if (dy < -145 && speed < 0.85) {
        shotType = 'lob';
        color = '#4ade80';
      } else if (speed >= 0.85) {
        shotType = 'flat';
        color = '#f4c95d';
      } else {
        shotType = 'topspin';
        color = '#ff7b4a';
      }

      drawTrail(tr.pts, color);
      clearTrailSoon();
      this.queueShot(shotType, aimX, dy < -95 ? 0.5 : -0.15);
      onSwipeCallout?.(shotType.toUpperCase());
    };

    surfaceEl.addEventListener('pointerup', finish, { passive: true });
    surfaceEl.addEventListener('pointercancel', finish, { passive: true });
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
  }
}
