import * as THREE from 'three';
import { getCourt, getEvent, AI_PRESETS, SHOT_TYPES } from '../data/catalog.js';
import {
  COURT,
  clamp,
  createMatchState,
  positionPlayersForServe,
  performServe,
  tryHitBall,
  stepMatchPhysics,
  getScoreLabels,
  getCallAnnouncement,
} from './physics.js';
import { buildStadium } from './stadium.js';
import { createPlayerRig } from './playerMesh.js';
import { createBallTexture } from './textures.js';
import { tennisAudio } from './audio.js';

export class TennisEngine {
  constructor(canvas, input, callbacks = {}) {
    this.canvas = canvas;
    this.input = input;
    this.cb = callbacks;

    this.quality = 'high';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 250);
    this.camera.position.set(0, 8.8, 22);
    this.camera.lookAt(0, 0.8, 0);

    this.stadium = null;
    this.playersRig = [createPlayerRig(0), createPlayerRig(1)];
    this.scene.add(this.playersRig[0].root);
    this.scene.add(this.playersRig[1].root);

    // Tennis Ball
    const ballTex = createBallTexture();
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(COURT.BALL_RADIUS * 1.4, 20, 16),
      new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.72, emissive: 0x3b4800, emissiveIntensity: 0.2 })
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    // Ball ground contact shadow (critical for 3D depth perception!)
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.02;
    this.scene.add(this.ballShadow);

    // Ball bounce target ring (shows where ball will land next!)
    this.landingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.38, 24),
      new THREE.MeshBasicMaterial({ color: 0xf4c95d, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    this.landingRing.rotation.x = -Math.PI / 2;
    this.landingRing.position.y = 0.022;
    this.landingRing.visible = false;
    this.scene.add(this.landingRing);

    // Ball Trail Line
    this.trailMax = 28;
    const trailPos = new Float32Array(this.trailMax * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    this.trailMat = new THREE.LineBasicMaterial({ color: 0xf4c95d, transparent: true, opacity: 0.78 });
    this.trailLine = new THREE.Line(trailGeo, this.trailMat);
    this.scene.add(this.trailLine);

    // Hawk-Eye 3D overlay group
    this.hawkGroup = new THREE.Group();
    this.hawkGroup.visible = false;
    this.scene.add(this.hawkGroup);
    this.hawkTimer = 0;

    // Training Target Cones group
    this.targetGroup = new THREE.Group();
    this.scene.add(this.targetGroup);
    this.targets = [];
    this.trainingScore = 0;
    this.trainingStreak = 0;

    // Particles pool
    this.particles = [];
    this.particleGeo = new THREE.SphereGeometry(0.08, 6, 6);

    // Serve timing bar state
    this.serveMeter = 0;
    this.serveMeterDir = 1;
    this.serveAim = 0;

    // Match state
    this.mode = 'menu'; // menu | solo | event | local2p | online | training
    this.mySide = 0;
    this.activeEvent = null;
    this.aiPreset = AI_PRESETS.normal;
    this.aiCooldown = 0;
    this.timeOfDay = 'day';
    this.currentCourt = getCourt('melbourne-hard');
    this.state = createMatchState({ courtId: this.currentCourt.id, formatId: 'fast4' });
    this.onlineNet = null;
    this.shake = 0;
    this.clockTime = 0;
    this.lastFrame = 0;
    this.rafId = null;
    this.hudTick = 0;
    this.matchFinishedSent = false;

    this.setEnvironment('melbourne-hard', 'day');
    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
    this.startLoop();
  }

  handleResize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = Math.max(0.4, w / Math.max(1, h));
    this.camera.updateProjectionMatrix();
  }

  setQuality(q) {
    this.quality = q;
    const dprCap = q === 'ultra' ? 2 : q === 'high' ? 1.6 : q === 'medium' ? 1.2 : 0.9;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.shadowMap.enabled = q !== 'low';
    this.setEnvironment(this.currentCourt.id, this.timeOfDay);
  }

  setEnvironment(courtId, timeOfDay) {
    this.currentCourt = getCourt(courtId);
    this.timeOfDay = timeOfDay || this.currentCourt.defaultTime || 'day';
    if (this.stadium) this.stadium.dispose();
    this.stadium = buildStadium(this.scene, this.currentCourt, this.timeOfDay, this.quality);
  }

  startMatch({ mode = 'solo', courtId = 'melbourne-hard', timeOfDay = 'day', formatId = 'fast4', difficulty = 'normal', eventId = null, loadout = {}, opponentLoadout = {}, opponentName = 'AI Pro', mySide = 0, onlineNet = null }) {
    this.mode = mode;
    this.mySide = mySide;
    this.onlineNet = onlineNet;
    this.activeEvent = eventId ? getEvent(eventId) : null;
    this.aiPreset = AI_PRESETS[difficulty] || AI_PRESETS.normal;
    this.matchFinishedSent = false;
    this.hawkTimer = 0;
    this.hawkGroup.visible = false;

    this.setEnvironment(courtId, timeOfDay);
    this.state = createMatchState({ courtId, formatId, firstServer: 0 });
    this.state.players[0].name = loadout.name || 'You';
    this.state.players[0].racketId = loadout.racketId || 'starter';
    this.state.players[0].outfitId = loadout.outfitId || 'ocean-pro';
    this.state.players[0].capId = loadout.capId || 'none';

    this.state.players[1].name = opponentName;
    this.state.players[1].racketId = opponentLoadout.racketId || 'carbon-x';
    this.state.players[1].outfitId = opponentLoadout.outfitId || 'crimson-ace';
    this.state.players[1].capId = opponentLoadout.capId || 'white-visor';

    positionPlayersForServe(this.state);
    this.clearTargets();
    if (mode === 'training') {
      this.trainingScore = 0;
      this.trainingStreak = 0;
      this.spawnTrainingTargets();
    }

    this.updateScoreboardUI();
    tennisAudio.unlock();
    this.cb.onMatchStart?.({ mode, court: this.currentCourt, event: this.activeEvent });
  }

  applyOnlineSnapshot(snap) {
    if (!snap || this.mode !== 'online') return;
    const s = this.state;
    s.phase = snap.phase;
    s.server = snap.server;
    s.serveFaults = snap.serveFaults;
    s.serveSide = snap.serveSide;
    s.rallyCount = snap.rallyCount;
    s.longestRally = snap.longestRally;
    s.shotClock = snap.shotClock;
    s.pointWinner = snap.pointWinner;
    s.pointReason = snap.pointReason;
    s.winnerSide = snap.winnerSide;
    s.lastCall = snap.lastCall || s.lastCall;
    s.score = snap.score;
    s.stats = snap.stats;
    s.heatmap = snap.heatmap || s.heatmap;

    for (let i = 0; i < 2; i++) {
      const sp = snap.players[i];
      const lp = s.players[i];
      // Smooth lerp for remote positions
      lp.x += (sp.x - lp.x) * 0.45;
      lp.z += (sp.z - lp.z) * 0.45;
      lp.vx = sp.vx;
      lp.vz = sp.vz;
      lp.stamina = sp.stamina;
      lp.swingTimer = sp.swingTimer;
      lp.swingType = sp.swingType;
      lp.swingSide = sp.swingSide;
      lp.celebrateTimer = sp.celebrateTimer;
      lp.name = sp.name;
      lp.racketId = sp.racketId;
      lp.outfitId = sp.outfitId;
      lp.capId = sp.capId;
    }

    s.ball.x += (snap.ball.x - s.ball.x) * 0.6;
    s.ball.y += (snap.ball.y - s.ball.y) * 0.6;
    s.ball.z += (snap.ball.z - s.ball.z) * 0.6;
    s.ball.vx = snap.ball.vx;
    s.ball.vy = snap.ball.vy;
    s.ball.vz = snap.ball.vz;
    s.ball.shotType = snap.ball.shotType;
    s.ball.speedKmh = snap.ball.speedKmh;
    s.ball.alive = snap.ball.alive;
    s.ball.trail = snap.ball.trail || s.ball.trail;

    this.updateScoreboardUI();
  }

  returnToMenu() {
    this.mode = 'menu';
    this.onlineNet = null;
    this.hawkGroup.visible = false;
    this.clearTargets();
  }

  clearTargets() {
    this.targets.forEach((t) => this.targetGroup.remove(t.mesh));
    this.targets = [];
  }

  spawnTrainingTargets() {
    this.clearTargets();
    const spots = [
      [-2.8, -8.8, 100],
      [2.8, -8.8, 100],
      [0, -4.6, 150],
      [-2.9, -4.2, 200],
      [2.9, -4.2, 200],
    ];
    spots.forEach(([x, z, pts]) => {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.85, 0.08, 24),
        new THREE.MeshBasicMaterial({ color: pts >= 150 ? 0xf4c95d : 0x22d3ee, transparent: true, opacity: 0.78 })
      );
      m.position.set(x, 0.05, z);
      this.targetGroup.add(m);
      this.targets.push({ x, z, pts, hit: false, mesh: m });
    });
  }

  spawnBurst(x, y, z, colorHex, count = 10, spread = 3.2) {
    if (this.quality === 'low') count = Math.ceil(count / 2);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat.clone());
      m.position.set(x, Math.max(0.06, y), z);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * spread,
        vy: 1.2 + Math.random() * 2.8,
        vz: (Math.random() - 0.5) * spread,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  triggerHawkEye(callData = null) {
    const call = callData || this.state.lastCall;
    if (!call || !call.pos) return;
    while (this.hawkGroup.children.length) {
      const ch = this.hawkGroup.children.pop();
      ch.geometry?.dispose?.();
      ch.material?.dispose?.();
    }

    const col = call.isOut ? 0xef4444 : 0x22c55e;
    const spot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.03, 24),
      new THREE.MeshBasicMaterial({ color: col })
    );
    spot.position.set(call.pos.x, 0.03, call.pos.z);
    this.hawkGroup.add(spot);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.44, 28),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(call.pos.x, 0.04, call.pos.z);
    this.hawkGroup.add(ring);

    if (call.traj && call.traj.length >= 2) {
      const pts = call.traj.map((p) => new THREE.Vector3(p.x, Math.max(0.06, p.y), p.z));
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 24, 0.055, 8, false),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })
      );
      this.hawkGroup.add(tube);
    }

    this.hawkGroup.visible = true;
    this.hawkTimer = 2.6;
    this.cb.onHawkEye?.(call);
  }

  handleSoundEvent(evt, payload) {
    if (evt === 'hit') {
      tennisAudio.playHit(payload.power || 0.8, payload.shotType);
      this.shake = Math.max(this.shake, payload.shotType === 'smash' ? 0.25 : 0.06);
      this.spawnBurst(this.state.ball.x, this.state.ball.y, this.state.ball.z, SHOT_TYPES[payload.shotType]?.color || '#f4c95d', 6, 2.5);
    } else if (evt === 'bounce') {
      tennisAudio.playBounce(this.currentCourt.surface, payload.strength || 0.6);
      this.spawnBurst(payload.x, 0.08, payload.z, this.currentCourt.dustColor, 8, 2.2);
      if (this.mode === 'training' && payload.z < 0) {
        this.targets.forEach((t) => {
          if (!t.hit && Math.hypot(payload.x - t.x, payload.z - t.z) < 1.1) {
            t.hit = true;
            t.mesh.visible = false;
            this.trainingStreak++;
            this.trainingScore += t.pts * this.trainingStreak;
            tennisAudio.playChime('ace');
            this.spawnBurst(t.x, 0.3, t.z, 0xf4c95d, 16, 4.2);
            this.cb.onToast?.(`TARGET HIT! +${t.pts * this.trainingStreak}`);
            if (this.targets.every((x) => x.hit)) {
              setTimeout(() => this.mode === 'training' && this.spawnTrainingTargets(), 600);
            }
          }
        });
      }
    } else if (evt === 'net') {
      tennisAudio.playNet();
      this.stadium?.triggerNetRipple();
    } else if (evt === 'fault') {
      tennisAudio.playChime('out');
      tennisAudio.speakCall('Fault');
      this.cb.onCall?.({ text: 'FAULT', sub: '2nd Serve', color: '#f97316' });
      this.stadium?.exciteCrowd(0.35);
    } else if (evt === 'point_end') {
      const s = this.state;
      const isAce = s.pointReason === 'ACE!';
      const isMatch = s.phase === 'match_over';
      tennisAudio.playChime(isMatch ? 'match' : isAce ? 'ace' : s.pointReason === 'OUT' ? 'out' : 'point');
      if (isAce || s.pointReason === 'WINNER!' || s.pointReason === 'SMASH!' || isMatch) {
        tennisAudio.playCrowdCheer(isMatch ? 1.0 : 0.72);
        this.stadium?.exciteCrowd(isMatch ? 1.2 : 0.85);
      }
      if (s.lastCall?.isClose && !isMatch) {
        this.triggerHawkEye(s.lastCall);
      }
      if (isMatch) {
        const wName = s.players[s.winnerSide].name;
        tennisAudio.speakCall(`Game, set, match, ${wName}`);
        this.cb.onCall?.({ text: 'GAME, SET, MATCH!', sub: `${wName} Wins`, color: '#f4c95d' });
        if (!this.matchFinishedSent) {
          this.matchFinishedSent = true;
          this.cb.onMatchEnd?.(this.getSummary());
        }
      } else {
        const announcement = getCallAnnouncement(s);
        tennisAudio.speakCall(isAce ? `Ace! ${announcement}` : s.pointReason === 'OUT' ? `Out. ${announcement}` : announcement);
        this.cb.onCall?.({
          text: s.pointReason || 'POINT!',
          sub: announcement,
          color: isAce ? '#f4c95d' : s.pointReason === 'OUT' ? '#ef4444' : '#38bdf8',
        });
      }
      this.updateScoreboardUI();
    }
  }

  getSummary() {
    const s = this.state;
    const scoreText = s.score.setHistory.map((g) => `${g[0]}-${g[1]}`).join('  ') || `${s.score.games[0]}-${s.score.games[1]}`;
    return {
      mode: this.mode,
      eventId: this.activeEvent?.id || '',
      courtId: s.courtId,
      surface: this.currentCourt.surface,
      formatId: s.formatId,
      winnerSide: s.winnerSide,
      won: s.winnerSide === this.mySide,
      scoreText,
      players: [s.players[0].name, s.players[1].name],
      stats: s.stats,
      longestRally: s.longestRally,
      heatmap: s.heatmap,
      trainingScore: this.trainingScore,
    };
  }

  updateScoreboardUI() {
    const labels = getScoreLabels(this.state);
    this.stadium?.updateScoreboard(
      this.state.players[0].name,
      this.state.players[1].name,
      labels,
      this.state.server,
      this.activeEvent ? this.activeEvent.name.toUpperCase() : this.currentCourt.name.toUpperCase()
    );
    this.cb.onHudUpdate?.({
      labels,
      server: this.state.server,
      phase: this.state.phase,
      serveFaults: this.state.serveFaults,
      shotClock: Math.ceil(this.state.shotClock),
      speedKmh: this.state.ball.speedKmh,
      shotType: this.state.ball.shotType,
      rallyCount: this.state.rallyCount,
      stamina0: Math.round(this.state.players[0].stamina),
      stamina1: Math.round(this.state.players[1].stamina),
      p0Name: this.state.players[0].name,
      p1Name: this.state.players[1].name,
      mySide: this.mySide,
      serveMeter: this.serveMeter,
      isMyServe: this.state.phase === 'serve_ready' && this.state.server === this.mySide,
      trainingScore: this.trainingScore,
      trainingStreak: this.trainingStreak,
    });
  }

  _stepAI(dt) {
    const s = this.state;
    const ai = s.players[1];
    this.aiCooldown = Math.max(0, this.aiCooldown - dt);

    if (s.phase === 'serve_ready' && s.server === 1) {
      if (this.aiCooldown <= 0) {
        const res = performServe(s, 1, 0.58 + Math.random() * 0.34, (Math.random() - 0.5) * 1.1);
        if (res) this.handleSoundEvent('hit', { power: 0.9, shotType: 'flat' });
      } else {
        ai.moveInputX = 0;
        ai.moveInputZ = 0;
      }
      return;
    }

    if (s.phase !== 'rally') {
      ai.moveInputX = 0;
      ai.moveInputZ = 0;
      return;
    }

    const b = s.ball;
    const headingToAI = b.vz < 0 && s.lastHitter !== 1;
    let targetX = 0;
    let targetZ = -10.2;
    if (headingToAI) {
      const estT = Math.max(0.05, Math.min(1.4, (ai.z - b.z) / Math.min(-2, b.vz)));
      targetX = clamp(b.x + b.vx * estT * 0.68, -COURT.HALF_WIDTH_SINGLES - 0.8, COURT.HALF_WIDTH_SINGLES + 0.8);
      targetZ = clamp(b.z + b.vz * estT * 0.25, -COURT.HALF_LENGTH - 1.2, -3.5);
    }

    const dx = targetX - ai.x;
    const dz = targetZ - ai.z;
    const spdFactor = this.aiPreset.moveSpeed / 8.6;
    ai.moveInputX = clamp(dx * 1.2, -spdFactor, spdFactor);
    ai.moveInputZ = clamp(dz * 1.1, -spdFactor, spdFactor);

    if (headingToAI && this.aiCooldown <= 0) {
      const dist = Math.hypot(b.x - ai.x, b.z - ai.z);
      if (dist < 2.25 && b.z < -0.5) {
        // Choose shot variety
        const r = Math.random();
        const choice = this.mode === 'training' ? 'flat' : r < 0.36 ? 'topspin' : r < 0.66 ? 'flat' : r < 0.83 ? 'slice' : r < 0.92 ? 'lob' : 'drop';
        const aimX = (Math.random() - 0.5) * 1.7;
        const hit = tryHitBall(s, 1, choice, aimX, 0, this.aiPreset.powerScale);
        if (hit) {
          this.aiCooldown = 0.25;
          this.handleSoundEvent('hit', { power: 0.85, shotType: hit.shotType });
        }
      }
    }
  }

  _stepLocalInput(dt) {
    const s = this.state;
    const p1Move = this.input.getMoveP1(this.mode === 'local2p');
    const flip = this.mySide === 1 ? -1 : 1;

    if (this.mode === 'online') {
      this.onlineNet?.sendInput(p1Move.x * flip, p1Move.z * flip);
      const shot = this.input.consumeShot();
      if (shot) {
        if (s.phase === 'serve_ready' && s.server === this.mySide) {
          const q = 1 - Math.abs(this.serveMeter - 0.84) * 1.8;
          this.onlineNet?.sendServe(clamp(q, 0.1, 1), p1Move.x * flip * 0.7);
          tennisAudio.playHit(0.95, 'flat');
        } else {
          this.onlineNet?.sendShot(shot, p1Move.x * flip, p1Move.z * flip);
        }
      }
      return;
    }

    // Solo / Event / Training / Local2P
    s.players[0].moveInputX = p1Move.x;
    s.players[0].moveInputZ = p1Move.z;
    const shot1 = this.input.consumeShot();
    if (shot1) {
      if (s.phase === 'serve_ready' && s.server === 0) {
        const q = 1 - Math.abs(this.serveMeter - 0.84) * 1.9;
        const res = performServe(s, 0, clamp(q, 0.1, 1), p1Move.x * 0.85, shot1);
        if (res) {
          this.aiCooldown = 0.9;
          this.handleSoundEvent('hit', { power: 0.98, shotType: res.perfect ? 'smash' : 'flat' });
          this.cb.onServe?.(res);
        }
      } else {
        const hit = tryHitBall(s, 0, shot1, p1Move.x, p1Move.z);
        if (hit) this.handleSoundEvent('hit', { power: 0.92, shotType: hit.shotType });
      }
    }

    if (this.mode === 'local2p') {
      const p2Move = this.input.getMoveP2();
      s.players[1].moveInputX = -p2Move.x;
      s.players[1].moveInputZ = -p2Move.z;
      const shot2 = this.input.consumeP2Shot();
      if (shot2) {
        if (s.phase === 'serve_ready' && s.server === 1) {
          const q = 1 - Math.abs(this.serveMeter - 0.84) * 1.9;
          const res = performServe(s, 1, clamp(q, 0.1, 1), -p2Move.x * 0.85, shot2);
          if (res) this.handleSoundEvent('hit', { power: 0.95, shotType: 'flat' });
        } else {
          const hit = tryHitBall(s, 1, shot2, -p2Move.x, -p2Move.z);
          if (hit) this.handleSoundEvent('hit', { power: 0.92, shotType: hit.shotType });
        }
      }
    } else {
      this._stepAI(dt);
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        pt.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += -11 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.04, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.material.opacity = pt.life / pt.maxLife;
      const sc = 0.5 + pt.life;
      pt.mesh.scale.setScalar(sc);
    }
  }

  _updateBallVisuals() {
    const b = this.state.ball;
    this.ballMesh.position.set(b.x, Math.max(COURT.BALL_RADIUS, b.y), b.z);
    this.ballMesh.rotation.x += (b.spinY || 5) * 0.025;
    this.ballMesh.visible = this.mode !== 'menu';

    this.ballShadow.position.set(b.x, 0.02, b.z);
    const sScale = clamp(1.3 - b.y * 0.14, 0.45, 1.3);
    this.ballShadow.scale.setScalar(sScale);
    this.ballShadow.material.opacity = clamp(0.45 - b.y * 0.06, 0.1, 0.45);
    this.ballShadow.visible = this.mode !== 'menu';

    // Show landing guide ring when ball is flying towards court
    if (b.alive && b.vy < 1 && b.y > 0.25) {
      const tLand = Math.max(0, (b.y - COURT.BALL_RADIUS) / Math.max(2.5, -b.vy + 5.5));
      this.landingRing.position.set(b.x + b.vx * tLand, 0.025, b.z + b.vz * tLand);
      this.landingRing.visible = true;
    } else {
      this.landingRing.visible = false;
    }

    // Update trail ribbon
    const shotColor = SHOT_TYPES[b.shotType]?.color || '#f4c95d';
    this.trailMat.color.set(shotColor);
    const pos = this.trailLine.geometry.attributes.position.array;
    const tr = b.trail;
    for (let i = 0; i < this.trailMax; i++) {
      const pt = tr[Math.min(tr.length - 1, Math.floor((i / this.trailMax) * Math.max(1, tr.length)))];
      if (pt && b.alive && tr.length > 1) {
        pos[i * 3] = pt.x;
        pos[i * 3 + 1] = Math.max(0.05, pt.y);
        pos[i * 3 + 2] = pt.z;
      } else {
        pos[i * 3] = b.x;
        pos[i * 3 + 1] = b.y;
        pos[i * 3 + 2] = b.z;
      }
    }
    this.trailLine.geometry.attributes.position.needsUpdate = true;
    this.trailLine.visible = b.alive && tr.length > 1;
  }

  _updateCamera(dt) {
    if (this.mode === 'menu') {
      const ang = this.clockTime * 0.16;
      this.camera.position.set(Math.sin(ang) * 19, 8.2 + Math.sin(ang * 0.5) * 1.1, Math.cos(ang) * 23);
      this.camera.lookAt(0, 1.4, -1);
      return;
    }

    if (this.hawkTimer > 0 && this.state.lastCall?.pos) {
      const p = this.state.lastCall.pos;
      const sideSign = this.mySide === 1 ? -1 : 1;
      const targetPos = new THREE.Vector3(p.x * 0.7 + 4.2 * sideSign, 4.6, p.z + 5.6 * sideSign);
      this.camera.position.lerp(targetPos, Math.min(1, dt * 4.5));
      this.camera.lookAt(p.x, 0.25, p.z);
      return;
    }

    const pMe = this.state.players[this.mySide];
    const b = this.state.ball;
    const sign = this.mySide === 1 ? -1 : 1;
    const targetX = clamp(pMe.x * 0.42 + b.x * 0.22, -5.5, 5.5);
    const targetY = this.state.phase === 'serve_ready' ? 7.4 : 8.5 + (Math.abs(b.z) > 10 ? 0.5 : 0);
    const targetZ = sign * (this.state.phase === 'serve_ready' ? 19.6 : 21.8);

    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.4);

    this.camera.position.lerp(new THREE.Vector3(targetX + shakeX, targetY + shakeY, targetZ), Math.min(1, dt * 5.2));
    this.camera.lookAt(clamp(b.x * 0.35, -3.5, 3.5), 0.75, -sign * 1.8);
  }

  startLoop() {
    this.lastFrame = performance.now();
    const tick = (now) => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      this.clockTime += dt;

      // Serve meter oscillation
      if (this.state.phase === 'serve_ready') {
        this.serveMeter += this.serveMeterDir * dt * 1.55;
        if (this.serveMeter >= 1) { this.serveMeter = 1; this.serveMeterDir = -1; }
        if (this.serveMeter <= 0) { this.serveMeter = 0; this.serveMeterDir = 1; }
      }

      if (this.hawkTimer > 0) {
        this.hawkTimer -= dt;
        if (this.hawkTimer <= 0) this.hawkGroup.visible = false;
      }

      if (this.mode !== 'menu') {
        this._stepLocalInput(dt);
        if (this.mode !== 'online') {
          stepMatchPhysics(this.state, dt, {
            onBounce: (x, z, str) => this.handleSoundEvent('bounce', { x, z, strength: str }),
            onNet: (x, y) => this.handleSoundEvent('net', { x, y }),
            onFault: () => this.handleSoundEvent('fault'),
            onPointEnd: () => this.handleSoundEvent('point_end'),
            onNewPoint: () => {
              this.aiCooldown = 1.05;
              this.updateScoreboardUI();
            },
          });
        }
      }

      // Sync player rigs
      this.playersRig[0].update(this.state.players[0], this.clockTime, this.state.phase === 'serve_ready' && this.state.server === 0);
      this.playersRig[1].update(this.state.players[1], this.clockTime, this.state.phase === 'serve_ready' && this.state.server === 1);
      this._updateBallVisuals();
      this._updateParticles(dt);
      this.stadium?.update(dt, this.clockTime);
      this._updateCamera(dt);

      this.hudTick += dt;
      if (this.hudTick >= 0.08 && this.mode !== 'menu') {
        this.hudTick = 0;
        this.updateScoreboardUI();
      }

      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
