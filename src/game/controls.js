// Responsive keyboard + mobile touch joystick & shot buttons controller
export class InputController {
  constructor() {
    this.keys = new Set();
    this.touchMove = { x: 0, z: 0 };
    this.pendingShot = null; // { type, time }
    this.p2Keys = new Set();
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

    // P1 shot triggers
    if (code === 'Space' || code === 'KeyJ') this.queueShot('flat');
    else if (code === 'KeyK') this.queueShot('topspin');
    else if (code === 'KeyL') this.queueShot('slice');
    else if (code === 'KeyU') this.queueShot('lob');
    else if (code === 'KeyI') this.queueShot('drop');

    // P2 local shot triggers
    if (code === 'Enter' || code === 'Numpad0' || code === 'Slash') this.queueP2Shot('flat');
    else if (code === 'Period') this.queueP2Shot('topspin');
    else if (code === 'Comma') this.queueP2Shot('slice');
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  queueShot(type) {
    this.pendingShot = { type, time: performance.now() };
  }

  queueP2Shot(type) {
    this.p2PendingShot = { type, time: performance.now() };
  }

  consumeShot() {
    if (!this.pendingShot) return null;
    if (performance.now() - this.pendingShot.time > 260) {
      this.pendingShot = null;
      return null;
    }
    const s = this.pendingShot.type;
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

  bindTouchJoystick(baseEl, knobEl) {
    if (!baseEl || !knobEl) return;
    let activeId = null;
    const maxR = 38;

    const updateFromClient = (cx, cy) => {
      const r = baseEl.getBoundingClientRect();
      const dx = cx - (r.left + r.width / 2);
      const dy = cy - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxR, dist);
      const angle = Math.atan2(dy, dx);
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;
      knobEl.style.transform = `translate(${kx}px, ${ky}px)`;
      this.touchMove.x = kx / maxR;
      this.touchMove.z = ky / maxR;
    };

    baseEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activeId = e.pointerId;
      baseEl.setPointerCapture(e.pointerId);
      updateFromClient(e.clientX, e.clientY);
    });
    baseEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      updateFromClient(e.clientX, e.clientY);
    });
    const end = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knobEl.style.transform = 'translate(0px, 0px)';
      this.touchMove.x = 0;
      this.touchMove.z = 0;
    };
    baseEl.addEventListener('pointerup', end);
    baseEl.addEventListener('pointercancel', end);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
  }
}
