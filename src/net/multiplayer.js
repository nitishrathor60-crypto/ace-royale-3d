// WebSocket multiplayer client for authoritative online rooms & quick matchmaking
export class MultiplayerClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.connected = false;
    this.roomCode = null;
    this.mySide = 0;
    this.lastSend = 0;
  }

  connect(idToken) {
    return new Promise((resolve, reject) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        resolve();
        return;
      }
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${location.host}/ws`;
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.send({ type: 'auth', idToken });
        resolve();
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'room_created' || msg.type === 'room_joined') {
            this.roomCode = msg.code;
            this.mySide = msg.side;
          }
          this.handlers.onMessage?.(msg);
        } catch (err) {
          console.error('WS parse error', err);
        }
      };
      ws.onclose = () => {
        this.connected = false;
        this.handlers.onClose?.();
      };
      ws.onerror = (err) => {
        this.handlers.onError?.(err);
        if (!this.connected) reject(err);
      };
    });
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  createRoom({ courtId, formatId, timeOfDay, loadout }) {
    this.send({ type: 'create_room', courtId, formatId, timeOfDay, loadout });
  }

  joinRoom(code, loadout) {
    this.send({ type: 'join_room', code: code.trim().toUpperCase(), loadout });
  }

  quickMatch({ courtId, formatId, loadout }) {
    this.send({ type: 'quick_match', courtId, formatId, loadout });
  }

  cancelMatch() {
    this.send({ type: 'leave_room' });
    this.roomCode = null;
  }

  sendInput(moveX, moveZ) {
    const now = performance.now();
    if (now - this.lastSend < 38) return; // ~26Hz clean input updates
    this.lastSend = now;
    this.send({ type: 'input', x: Number(moveX.toFixed(2)), z: Number(moveZ.toFixed(2)) });
  }

  sendShot(shotType, aimX, aimZ) {
    this.send({ type: 'shot', shotType, aimX: Number(aimX.toFixed(2)), aimZ: Number(aimZ.toFixed(2)) });
  }

  sendServe(quality, aimOffset) {
    this.send({ type: 'serve', quality: Number(quality.toFixed(2)), aimOffset: Number(aimOffset.toFixed(2)) });
  }

  sendEmote(text) {
    this.send({ type: 'emote', text });
  }

  sendRematch() {
    this.send({ type: 'rematch' });
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.roomCode = null;
  }
}
