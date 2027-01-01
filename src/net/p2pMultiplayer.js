import Peer from 'peerjs';
import { getCourt, getFormat } from '../data/catalog.js';
import {
  createMatchState,
  positionPlayersForServe,
  performServe,
  tryHitBall,
  stepMatchPhysics,
  clamp,
} from '../game/physics.js';

const PEER_PREFIX = 'aceroyale3d-';

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export class P2PMultiplayerClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.peer = null;
    this.conn = null;
    this.isHost = false;
    this.roomCode = null;
    this.mySide = 0;
    this.state = null;
    this.timer = null;
    this.lastTick = 0;
    this.lastSend = 0;
    this.hostLoadout = null;
    this.guestLoadout = null;
    this.courtId = 'nyc-night';
    this.timeOfDay = 'night';
    this.formatId = 'fast4';
    this.hostRematch = false;
    this.guestRematch = false;
  }

  _send(data) {
    if (this.conn && this.conn.open) {
      try { this.conn.send(data); } catch {}
    }
  }

  createRoom({ courtId, timeOfDay, formatId, loadout }) {
    this.disconnect();
    const court = getCourt(courtId);
    this.isHost = true;
    this.mySide = 0;
    this.courtId = court.id;
    this.timeOfDay = timeOfDay || court.defaultTime;
    this.formatId = formatId || 'fast4';
    this.hostLoadout = loadout;
    this.roomCode = makeRoomCode();

    const peer = new Peer(`${PEER_PREFIX}${this.roomCode}`);
    this.peer = peer;

    peer.on('open', () => {
      this.handlers.onMessage?.({ type: 'room_created', code: this.roomCode, side: 0, courtId: this.courtId, formatId: this.formatId });
    });

    peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this.conn = conn;
      this._bindConn(conn);
    });

    peer.on('error', (err) => {
      const msg = err?.type === 'unavailable-id' ? 'Room code busy, try again.' : `Connection issue: ${err?.message || err?.type || 'error'}`;
      this.handlers.onMessage?.({ type: 'error', message: msg });
    });
  }

  joinRoom(code, loadout) {
    this.disconnect();
    const clean = String(code || '').trim().toUpperCase();
    if (clean.length < 4) {
      this.handlers.onMessage?.({ type: 'error', message: 'Enter a valid 6-letter room code.' });
      return;
    }
    this.isHost = false;
    this.mySide = 1;
    this.roomCode = clean;
    this.guestLoadout = loadout;

    const peer = new Peer();
    this.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(`${PEER_PREFIX}${clean}`, { reliable: true });
      this.conn = conn;
      this._bindConn(conn);
      conn.on('open', () => {
        this._send({ type: 'hello', loadout });
      });
    });

    peer.on('error', (err) => {
      const msg = err?.type === 'peer-unavailable' ? `Room "${clean}" not found. Check the code!` : `Connection issue: ${err?.message || err?.type || 'error'}`;
      this.handlers.onMessage?.({ type: 'error', message: msg });
    });
  }

  _bindConn(conn) {
    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (this.isHost) this._handleHostMsg(msg);
      else this._handleGuestMsg(msg);
    });
    conn.on('close', () => {
      this._stopLoop();
      this.handlers.onMessage?.({ type: 'opponent_left', message: 'Opponent disconnected.' });
    });
  }

  _handleHostMsg(msg) {
    if (msg.type === 'hello') {
      this.guestLoadout = msg.loadout || { name: 'Friend', racketId: 'carbon-x', outfitId: 'crimson-ace', capId: 'white-visor' };
      this._startHostMatch();
      return;
    }
    if (!this.state) return;

    if (msg.type === 'input') {
      const p = this.state.players[1];
      if (p) {
        p.moveInputX = clamp(Number(msg.x || 0), -1, 1);
        p.moveInputZ = clamp(Number(msg.z || 0), -1, 1);
      }
    } else if (msg.type === 'serve') {
      const res = performServe(this.state, 1, Number(msg.quality ?? 0.8), Number(msg.aimOffset ?? 0));
      if (res) this._emitSfx('hit', { power: 0.96, shotType: res.perfect ? 'smash' : 'flat' });
    } else if (msg.type === 'shot') {
      const hit = tryHitBall(this.state, 1, msg.shotType || 'flat', Number(msg.aimX || 0), Number(msg.aimZ || 0));
      if (hit) this._emitSfx('hit', { power: 0.92, shotType: hit.shotType });
    } else if (msg.type === 'emote') {
      const payload = { type: 'emote', side: 1, text: String(msg.text || '').slice(0, 14), name: this.guestLoadout?.name || 'Friend' };
      this._send(payload);
      this.handlers.onMessage?.(payload);
    } else if (msg.type === 'rematch') {
      this.guestRematch = true;
      if (this.hostRematch && this.guestRematch) {
        this._startHostMatch();
      } else {
        this.handlers.onMessage?.({ type: 'emote', side: 1, text: 'Rematch?', name: this.guestLoadout?.name || 'Friend' });
      }
    }
  }

  _handleGuestMsg(msg) {
    this.handlers.onMessage?.(msg);
  }

  _startHostMatch() {
    const court = getCourt(this.courtId);
    const fmt = getFormat(this.formatId);
    this.state = createMatchState({ courtId: court.id, formatId: fmt.id, firstServer: 0 });
    this.hostRematch = false;
    this.guestRematch = false;

    const p0 = this.hostLoadout || { name: 'Host', racketId: 'starter', outfitId: 'ocean-pro', capId: 'none' };
    const p1 = this.guestLoadout || { name: 'Friend', racketId: 'carbon-x', outfitId: 'crimson-ace', capId: 'white-visor' };
    this.state.players[0].name = p0.name || 'Host';
    this.state.players[0].racketId = p0.racketId || 'starter';
    this.state.players[0].outfitId = p0.outfitId || 'ocean-pro';
    this.state.players[0].capId = p0.capId || 'none';

    this.state.players[1].name = p1.name || 'Friend';
    this.state.players[1].racketId = p1.racketId || 'carbon-x';
    this.state.players[1].outfitId = p1.outfitId || 'crimson-ace';
    this.state.players[1].capId = p1.capId || 'white-visor';

    positionPlayersForServe(this.state);

    const startPayload = {
      type: 'match_start',
      code: this.roomCode,
      courtId: this.courtId,
      timeOfDay: this.timeOfDay,
      formatId: this.formatId,
      players: [
        { name: p0.name || 'Host', loadout: p0 },
        { name: p1.name || 'Friend', loadout: p1 },
      ],
    };
    this._send({ ...startPayload, side: 1 });
    this.handlers.onMessage?.({ ...startPayload, side: 0 });

    this._stopLoop();
    this.lastTick = performance.now();
    this.timer = setInterval(() => this._tickHost(), 33);
  }

  _emitSfx(evt, payload = {}) {
    this._send({ type: 'sfx', evt, payload });
    this.handlers.onMessage?.({ type: 'sfx', evt, payload });
  }

  _tickHost() {
    if (!this.state) return;
    const now = performance.now();
    const dt = Math.min(0.06, (now - this.lastTick) / 1000);
    this.lastTick = now;

    stepMatchPhysics(this.state, dt, {
      onBounce: (x, z, strength) => this._emitSfx('bounce', { x, z, strength }),
      onNet: (x, y) => this._emitSfx('net', { x, y }),
      onFault: () => this._emitSfx('fault', {}),
      onPointEnd: () => this._emitSfx('point_end', {}),
      onNewPoint: () => {},
    });

    const snap = this._buildSnapshot();
    this._send(snap);
    this.handlers.onMessage?.(snap);
  }

  _buildSnapshot() {
    const s = this.state;
    return {
      type: 'state',
      phase: s.phase,
      server: s.server,
      serveFaults: s.serveFaults,
      serveSide: s.serveSide,
      rallyCount: s.rallyCount,
      longestRally: s.longestRally,
      shotClock: s.shotClock,
      pointWinner: s.pointWinner,
      pointReason: s.pointReason,
      winnerSide: s.winnerSide,
      lastCall: s.lastCall,
      score: s.score,
      stats: s.stats,
      heatmap: s.heatmap.slice(-20),
      players: s.players.map((p) => ({
        x: Number(p.x.toFixed(2)),
        z: Number(p.z.toFixed(2)),
        vx: Number(p.vx.toFixed(2)),
        vz: Number(p.vz.toFixed(2)),
        stamina: Math.round(p.stamina),
        swingTimer: Number(p.swingTimer.toFixed(2)),
        swingType: p.swingType,
        swingSide: p.swingSide,
        celebrateTimer: Number(p.celebrateTimer.toFixed(2)),
        name: p.name,
        racketId: p.racketId,
        outfitId: p.outfitId,
        capId: p.capId,
      })),
      ball: {
        x: Number(s.ball.x.toFixed(2)),
        y: Number(s.ball.y.toFixed(2)),
        z: Number(s.ball.z.toFixed(2)),
        vx: Number(s.ball.vx.toFixed(2)),
        vy: Number(s.ball.vy.toFixed(2)),
        vz: Number(s.ball.vz.toFixed(2)),
        shotType: s.ball.shotType,
        speedKmh: s.ball.speedKmh,
        alive: s.ball.alive,
        trail: s.ball.trail.slice(-14).map((t) => ({ x: Number(t.x.toFixed(2)), y: Number(t.y.toFixed(2)), z: Number(t.z.toFixed(2)) })),
      },
    };
  }

  sendInput(moveX, moveZ) {
    if (this.isHost) {
      if (this.state?.players[0]) {
        this.state.players[0].moveInputX = clamp(moveX, -1, 1);
        this.state.players[0].moveInputZ = clamp(moveZ, -1, 1);
      }
      return;
    }
    const now = performance.now();
    if (now - this.lastSend < 38) return;
    this.lastSend = now;
    this._send({ type: 'input', x: Number(moveX.toFixed(2)), z: Number(moveZ.toFixed(2)) });
  }

  sendShot(shotType, aimX, aimZ) {
    if (this.isHost) {
      if (!this.state) return;
      const hit = tryHitBall(this.state, 0, shotType, aimX, aimZ);
      if (hit) this._emitSfx('hit', { power: 0.92, shotType: hit.shotType });
      return;
    }
    this._send({ type: 'shot', shotType, aimX: Number(aimX.toFixed(2)), aimZ: Number(aimZ.toFixed(2)) });
  }

  sendServe(quality, aimOffset) {
    if (this.isHost) {
      if (!this.state) return;
      const res = performServe(this.state, 0, quality, aimOffset);
      if (res) this._emitSfx('hit', { power: 0.96, shotType: res.perfect ? 'smash' : 'flat' });
      return;
    }
    this._send({ type: 'serve', quality: Number(quality.toFixed(2)), aimOffset: Number(aimOffset.toFixed(2)) });
  }

  sendEmote(text) {
    const clean = String(text || '').slice(0, 14);
    const name = (this.isHost ? this.hostLoadout?.name : this.guestLoadout?.name) || 'Player';
    this._send({ type: 'emote', text: clean, side: this.mySide, name });
    this.handlers.onMessage?.({ type: 'emote', text: clean, side: this.mySide, name });
  }

  sendRematch() {
    if (this.isHost) {
      this.hostRematch = true;
      if (this.hostRematch && this.guestRematch) this._startHostMatch();
      else this._send({ type: 'emote', side: 0, text: 'Rematch?', name: this.hostLoadout?.name || 'Host' });
    } else {
      this._send({ type: 'rematch' });
    }
  }

  cancelMatch() {
    this.disconnect();
  }

  _stopLoop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  disconnect() {
    this._stopLoop();
    if (this.conn) { try { this.conn.close(); } catch {} this.conn = null; }
    if (this.peer) { try { this.peer.destroy(); } catch {} this.peer = null; }
    this.roomCode = null;
    this.state = null;
  }
}
