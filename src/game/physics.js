// Shared authoritative 3D tennis physics & scoring (runs identically in browser & Node server)
import { getCourt, getFormat, getRacket, SHOT_TYPES } from '../data/catalog.js';

export const COURT = {
  HALF_WIDTH_SINGLES: 4.115,
  HALF_WIDTH_DOUBLES: 5.485,
  HALF_LENGTH: 11.885,
  SERVICE_LINE: 6.4,
  NET_HEIGHT_CENTER: 0.914,
  NET_HEIGHT_POST: 1.07,
  BALL_RADIUS: 0.085, // slightly enhanced for crisp 3D readability
  GRAVITY: -13.6,
  AIR_DRAG: 0.014,
  MAGNUS: 0.045,
};

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function createMatchState({ courtId = 'melbourne-hard', formatId = 'fast4', firstServer = 0 } = {}) {
  const court = getCourt(courtId);
  const format = getFormat(formatId);
  return {
    courtId: court.id,
    formatId: format.id,
    format,
    phase: 'serve_ready', // serve_ready | serve_toss | rally | point_over | match_over
    phaseTimer: 0,
    server: firstServer, // 0 = bottom (p1, +Z), 1 = top (p2, -Z)
    serveFaults: 0,
    serveSide: 'deuce', // deuce (right) | ad (left)
    lastHitter: null,
    rallyCount: 0,
    bouncesSinceHit: 0,
    bounceOnSide: null, // 0 or 1
    firstBouncePos: null,
    pointWinner: null,
    pointReason: '',
    lastCall: null, // { text, isOut, isClose, pos, traj }
    winnerSide: null,
    shotClock: 25,
    players: [
      createPlayerState(0, 1.5, 11.6),
      createPlayerState(1, -1.5, -11.6),
    ],
    ball: {
      x: 1.5,
      y: 1.1,
      z: 11.4,
      vx: 0,
      vy: 0,
      vz: 0,
      spinY: 0, // topspin (+) / backspin (-)
      spinX: 0,
      shotType: 'flat',
      speedKmh: 0,
      lastBounceY: 0,
      trail: [],
      alive: false,
    },
    score: {
      setsWon: [0, 0],
      games: [0, 0],
      points: [0, 0], // raw point counter within game/tiebreak
      setHistory: [],
      inTieBreak: format.mode === 'tiebreak',
      tbTarget: format.targetPts || 7,
    },
    stats: [
      createPlayerStats(),
      createPlayerStats(),
    ],
    longestRally: 0,
    heatmap: [], // { x, z, side, kind: 'winner'|'bounce'|'out' }
    pendingHawkEye: null,
  };
}

function createPlayerState(side, x, z) {
  return {
    side,
    x,
    z,
    vx: 0,
    vz: 0,
    facing: side === 0 ? Math.PI : 0,
    stamina: 100,
    swingTimer: 0,
    swingType: 'flat',
    swingSide: 'fh',
    tossTimer: 0,
    diveTimer: 0,
    celebrateTimer: 0,
    moveInputX: 0,
    moveInputZ: 0,
    racketId: 'starter',
    outfitId: 'ocean-pro',
    capId: 'none',
    name: side === 0 ? 'Player 1' : 'Player 2',
  };
}

function createPlayerStats() {
  return {
    aces: 0,
    doubleFaults: 0,
    firstServesIn: 0,
    firstServesTotal: 0,
    winners: 0,
    unforcedErrors: 0,
    maxServeKmh: 0,
    netPointsWon: 0,
    netPointsTotal: 0,
    breakPointsWon: 0,
    breakPointsTotal: 0,
    totalPointsWon: 0,
  };
}

export function getServiceSide(state) {
  const pts = state.score.points[0] + state.score.points[1];
  return pts % 2 === 0 ? 'deuce' : 'ad';
}

export function positionPlayersForServe(state) {
  const server = state.server;
  const receiver = 1 - server;
  const deuce = getServiceSide(state) === 'deuce';
  state.serveSide = deuce ? 'deuce' : 'ad';

  // Server side right/left relative to their own facing direction
  const sSignX = server === 0 ? (deuce ? 1 : -1) : (deuce ? -1 : 1);
  const sX = sSignX * 1.45;
  const sZ = server === 0 ? COURT.HALF_LENGTH + 0.15 : -(COURT.HALF_LENGTH + 0.15);

  const rX = -sSignX * 2.75;
  const rZ = receiver === 0 ? COURT.HALF_LENGTH + 0.3 : -(COURT.HALF_LENGTH + 0.3);

  state.players[server].x = sX;
  state.players[server].z = sZ;
  state.players[server].vx = 0;
  state.players[server].vz = 0;

  state.players[receiver].x = rX;
  state.players[receiver].z = rZ;
  state.players[receiver].vx = 0;
  state.players[receiver].vz = 0;

  state.ball.x = sX + (server === 0 ? 0.32 : -0.32);
  state.ball.y = 1.15;
  state.ball.z = sZ + (server === 0 ? -0.3 : 0.3);
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.spinY = 0;
  state.ball.spinX = 0;
  state.ball.speedKmh = 0;
  state.ball.trail = [];
  state.ball.alive = false;

  state.bouncesSinceHit = 0;
  state.bounceOnSide = null;
  state.firstBouncePos = null;
  state.lastHitter = null;
  state.rallyCount = 0;
  if (state.pointWinner !== null) state.serveFaults = 0;
  state.ball.shotType = 'flat';
  state.shotClock = 25;
  state.phase = 'serve_ready';
  state.phaseTimer = 0;
  state.pointWinner = null;
  state.pointReason = '';
}

export function getScoreLabels(state) {
  const { points, games, setsWon, inTieBreak } = state.score;
  const p0 = points[0];
  const p1 = points[1];
  let ptLabels;
  if (inTieBreak) {
    ptLabels = [String(p0), String(p1)];
  } else {
    const names = ['0', '15', '30', '40'];
    if (p0 >= 3 && p1 >= 3) {
      if (p0 === p1) ptLabels = ['40', '40'];
      else if (p0 > p1) ptLabels = ['AD', '40'];
      else ptLabels = ['40', 'AD'];
    } else {
      ptLabels = [names[Math.min(3, p0)], names[Math.min(3, p1)]];
    }
  }
  return {
    ptLabels,
    games: [...games],
    setsWon: [...setsWon],
    inTieBreak,
    deuce: !inTieBreak && p0 >= 3 && p1 >= 3 && p0 === p1,
    breakPoint: isBreakPoint(state),
  };
}

export function isBreakPoint(state) {
  if (state.score.inTieBreak) return false;
  const recv = 1 - state.server;
  const rP = state.score.points[recv];
  const sP = state.score.points[state.server];
  if (state.format.noAd) return rP >= 3 && rP >= sP;
  return rP >= 3 && rP > sP;
}

export function getCallAnnouncement(state) {
  const lbl = getScoreLabels(state);
  if (lbl.inTieBreak) return `${state.score.points[0]} - ${state.score.points[1]}`;
  if (lbl.deuce) return state.format.noAd ? 'Deciding Point!' : 'Deuce';
  if (lbl.ptLabels[0] === 'AD') return `Advantage ${state.players[0].name}`;
  if (lbl.ptLabels[1] === 'AD') return `Advantage ${state.players[1].name}`;
  const map = { '0': 'Love', '15': '15', '30': '30', '40': '40' };
  const sIdx = state.server;
  const rIdx = 1 - sIdx;
  const sTxt = map[lbl.ptLabels[sIdx]] || lbl.ptLabels[sIdx];
  const rTxt = map[lbl.ptLabels[rIdx]] || lbl.ptLabels[rIdx];
  return sTxt === rTxt ? `${sTxt} All` : `${sTxt} - ${rTxt}`;
}

export function computeBallShotVelocity(origin, target, flightSpeed, extraArc = 0, topspin = 20, netMinClear = 1.4) {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const distXZ = Math.max(0.5, Math.hypot(dx, dz));
  let time = distXZ / Math.max(8, flightSpeed);
  time += extraArc * 0.55;

  // Solve gravity + magnus approximation for Y
  const effG = COURT.GRAVITY - topspin * COURT.MAGNUS * 0.48;
  let vx = dx / time;
  let vz = dz / time;
  let vy = (target.y - origin.y - 0.5 * effG * time * time) / time;

  // Guarantee net clearance if crossing z=0
  if (origin.z * target.z < 0) {
    const tNet = (0 - origin.z) / vz;
    if (tNet > 0 && tNet < time) {
      const yNet = origin.y + vy * tNet + 0.5 * effG * tNet * tNet;
      if (yNet < netMinClear) {
        vy += (netMinClear - yNet) / tNet;
      }
    }
  }
  return { vx, vy, vz };
}

export function performServe(state, side, quality = 0.85, aimOffset = 0, shotType = 'flat') {
  if (state.phase !== 'serve_ready' && state.phase !== 'serve_toss') return null;
  if (side !== state.server) return null;

  const p = state.players[side];
  const racket = getRacket(p.racketId);
  const deuce = state.serveSide === 'deuce';
  const dirZ = side === 0 ? -1 : 1; // target half
  const targetBoxSignX = side === 0 ? (deuce ? -1 : 1) : (deuce ? 1 : -1);

  const clampedQ = clamp(quality, 0, 1);
  const isSecond = state.serveFaults > 0;

  // Determine fault probability if timing is really poor
  let isIntentionalFault = clampedQ < 0.14;
  const baseSpeed = isSecond ? 26.5 : 32.5;
  const speed = baseSpeed * (0.8 + 0.34 * clampedQ) * (0.94 + (racket.power - 1) * 0.7);
  const spin = shotType === 'slice' ? -30 : isSecond ? 42 : 20 * racket.spin;

  // Aim across service box
  let tx = targetBoxSignX * clamp(2.05 + aimOffset * 1.45, 0.35, COURT.HALF_WIDTH_SINGLES - 0.32);
  let tz = dirZ * clamp(4.85 + (clampedQ - 0.5) * 2.1, 2.2, COURT.SERVICE_LINE - 0.25);

  if (isIntentionalFault) {
    tz = dirZ * (COURT.SERVICE_LINE + 0.75);
  }

  const origin = { x: p.x + (side === 0 ? 0.2 : -0.2), y: 2.35, z: p.z + dirZ * 0.35 };
  const target = { x: tx, y: COURT.BALL_RADIUS, z: tz };
  const vel = computeBallShotVelocity(origin, target, speed, isSecond ? 0.1 : 0.02, spin, 1.24);

  state.ball.x = origin.x;
  state.ball.y = origin.y;
  state.ball.z = origin.z;
  state.ball.vx = vel.vx;
  state.ball.vy = vel.vy;
  state.ball.vz = vel.vz;
  state.ball.spinY = spin;
  state.ball.spinX = shotType === 'slice' ? (side === 0 ? -18 : 18) : 0;
  state.ball.shotType = clampedQ > 0.85 ? 'smash' : 'flat';
  state.ball.speedKmh = Math.round(Math.hypot(vel.vx, vel.vz) * 5.9 * (racket.power ** 0.4));
  state.ball.trail = [];
  state.ball.alive = true;

  if (state.serveFaults === 0) {
    state.stats[side].firstServesTotal++;
  }
  if (state.ball.speedKmh > state.stats[side].maxServeKmh) {
    state.stats[side].maxServeKmh = state.ball.speedKmh;
  }

  p.swingTimer = 0.36;
  p.swingType = 'serve';
  p.tossTimer = 0;
  p.stamina = Math.max(15, p.stamina - 3);
  state.lastHitter = side;
  state.bouncesSinceHit = 0;
  state.bounceOnSide = null;
  state.firstBouncePos = null;
  state.phase = 'rally';
  state.rallyCount = 0;
  state.pendingHawkEye = null;

  return { speedKmh: state.ball.speedKmh, isServe: true, perfect: clampedQ >= 0.82, origin, target };
}

export function tryHitBall(state, side, shotKey = 'flat', aimX = 0, aimZ = 0, powerBoost = 1.0) {
  if (state.phase !== 'rally' || !state.ball.alive) return null;
  if (state.lastHitter === side) return null;

  const p = state.players[side];
  const b = state.ball;

  // Reach check (generous enough to feel awesome & responsive)
  const reachXZ = 2.45;
  const distXZ = Math.hypot(b.x - p.x, b.z - p.z);
  const canHitHeight = b.y >= 0.02 && b.y <= 3.15;
  const onOwnSide = (side === 0 && b.z > -0.6) || (side === 1 && b.z < 0.6);

  if (!onOwnSide || distXZ > reachXZ || !canHitHeight) return null;

  // Auto-upgrade to Smash on high balls near the net
  let chosenKey = shotKey;
  if (b.y > 1.85 && Math.abs(p.z) < 6.8 && shotKey !== 'drop' && shotKey !== 'lob') {
    chosenKey = 'smash';
  }
  const spec = SHOT_TYPES[chosenKey] || SHOT_TYPES.flat;
  const racket = getRacket(p.racketId);
  const court = getCourt(state.courtId);

  const dirZ = side === 0 ? -1 : 1;
  // Determine aiming target inside opponent court
  const sideBias = side === 0 ? 1 : -1;
  let tx = aimX * 3.55 * sideBias;
  let tz = dirZ * (chosenKey === 'drop' ? 3.2 : chosenKey === 'lob' ? 10.6 : clamp(8.6 + aimZ * 2.2 * sideBias, 5.2, 11.15));

  // If moving far wide, small natural error possible when exhausted
  const staminaFactor = p.stamina < 30 ? 0.9 : 1.0;
  const stretch = clamp(distXZ / reachXZ, 0, 1);
  if (stretch > 0.86 && Math.random() < (1 - racket.control * 0.88) * 0.25) {
    tx += (Math.random() > 0.5 ? 1 : -1) * 1.15;
  }

  // Slight spread so rallies feel natural
  tx = clamp(tx + (Math.random() - 0.5) * 0.45, -(COURT.HALF_WIDTH_SINGLES + 0.35), COURT.HALF_WIDTH_SINGLES + 0.35);

  const speed = spec.speed * racket.power * court.speedMultiplier * staminaFactor * powerBoost * (1 - stretch * 0.14);
  const topspin = spec.topspin * racket.spin;

  const origin = { x: b.x, y: clamp(b.y, 0.38, 2.75), z: b.z };
  const target = { x: tx, y: COURT.BALL_RADIUS, z: tz };
  const vel = computeBallShotVelocity(origin, target, speed, spec.arcY, topspin, spec.netClear);

  b.vx = vel.vx;
  b.vy = vel.vy;
  b.vz = vel.vz;
  b.spinY = topspin;
  b.spinX = chosenKey === 'slice' ? (b.x > p.x ? 12 : -12) : 0;
  b.shotType = chosenKey;
  b.speedKmh = Math.round(Math.hypot(vel.vx, vel.vz) * 4.9);

  // Swing animation metadata
  p.swingTimer = 0.32;
  p.swingType = chosenKey;
  p.swingSide = side === 0 ? (b.x >= p.x ? 'fh' : 'bh') : (b.x <= p.x ? 'fh' : 'bh');
  p.stamina = Math.max(12, p.stamina - spec.stamina * (0.95 - (racket.control - 1) * 0.4));

  if (stretch > 0.8 && Math.abs(b.x - p.x) > 1.45) {
    p.diveTimer = 0.35;
  }

  // First-serve-in check wasn't faulted if rally continues
  state.lastHitter = side;
  state.bouncesSinceHit = 0;
  state.bounceOnSide = null;
  state.firstBouncePos = null;
  state.rallyCount++;
  if (state.rallyCount > state.longestRally) state.longestRally = state.rallyCount;

  // Net point stat tracking
  if (Math.abs(p.z) < 4.5 && state.rallyCount >= 1) {
    state.stats[side]._wentToNet = true;
  }

  return { shotType: chosenKey, speedKmh: b.speedKmh, stretch, swingSide: p.swingSide };
}

export function awardPoint(state, winnerSide, reason = '', isOutCall = false, bouncePos = null) {
  if (state.phase === 'point_over' || state.phase === 'match_over') return;
  const loserSide = 1 - winnerSide;

  state.phase = 'point_over';
  state.phaseTimer = 2.05;
  state.pointWinner = winnerSide;
  state.pointReason = reason;
  state.ball.alive = false;
  state.players[winnerSide].celebrateTimer = 1.6;

  // Stats
  state.stats[winnerSide].totalPointsWon++;
  if (state.stats[winnerSide]._wentToNet) {
    state.stats[winnerSide].netPointsTotal++;
    state.stats[winnerSide].netPointsWon++;
  }
  if (state.stats[loserSide]._wentToNet) {
    state.stats[loserSide].netPointsTotal++;
  }
  state.stats[0]._wentToNet = false;
  state.stats[1]._wentToNet = false;

  if (reason === 'ACE!') state.stats[winnerSide].aces++;
  else if (reason === 'DOUBLE FAULT') state.stats[loserSide].doubleFaults++;
  else if (reason === 'WINNER!' || reason === 'SMASH!') state.stats[winnerSide].winners++;
  else if (reason === 'OUT' || reason === 'NET') {
    if (state.lastHitter === loserSide) state.stats[loserSide].unforcedErrors++;
  }

  if (bouncePos) {
    state.heatmap.push({
      x: clamp(bouncePos.x, -6, 6),
      z: clamp(bouncePos.z, -14, 14),
      side: state.lastHitter ?? winnerSide,
      kind: isOutCall ? 'out' : 'winner',
    });
    if (state.heatmap.length > 60) state.heatmap.shift();
  }

  // Track break points
  const bpNow = isBreakPoint(state);
  if (bpNow) {
    const recv = 1 - state.server;
    state.stats[recv].breakPointsTotal++;
    if (winnerSide === recv) state.stats[recv].breakPointsWon++;
  }

  // Advance score
  const sc = state.score;
  sc.points[winnerSide]++;

  const gameWon = checkGameWon(state, winnerSide);
  if (gameWon) {
    if (sc.inTieBreak) {
      winSet(state, winnerSide);
    } else {
      sc.games[winnerSide]++;
      sc.points = [0, 0];
      state.server = 1 - state.server;
      // Check set won
      const gW = sc.games[winnerSide];
      const gL = sc.games[loserSide];
      const targetG = state.format.gamesToWinSet || 4;
      if (gW >= targetG && gW - gL >= 2) {
        winSet(state, winnerSide);
      } else if (gW === targetG && gL === targetG) {
        sc.inTieBreak = true;
        sc.tbTarget = state.format.targetPts || 7;
      }
    }
  } else if (sc.inTieBreak) {
    const total = sc.points[0] + sc.points[1];
    if (total % 2 === 1) state.server = 1 - state.server;
  }

  // Close-call Hawk-Eye trigger
  if (bouncePos) {
    const distLineX = Math.abs(Math.abs(bouncePos.x) - COURT.HALF_WIDTH_SINGLES);
    const distLineZ = Math.abs(Math.abs(bouncePos.z) - COURT.HALF_LENGTH);
    const isClose = distLineX < 0.42 || distLineZ < 0.42;
    state.lastCall = {
      text: isOutCall ? 'OUT' : 'IN',
      isOut: isOutCall,
      isClose: isClose || reason === 'ACE!',
      pos: { ...bouncePos },
      reason,
      traj: state.ball.trail.slice(-18),
    };
  }
}

function checkGameWon(state, side) {
  const sc = state.score;
  const pW = sc.points[side];
  const pL = sc.points[1 - side];
  if (sc.inTieBreak) {
    return pW >= sc.tbTarget && pW - pL >= 2;
  }
  if (state.format.noAd) {
    return pW >= 4 && pW > pL;
  }
  return pW >= 4 && pW - pL >= 2;
}

function winSet(state, side) {
  const sc = state.score;
  sc.setHistory.push([...sc.games]);
  sc.setsWon[side]++;
  sc.games = [0, 0];
  sc.points = [0, 0];
  sc.inTieBreak = state.format.mode === 'tiebreak';
  if (sc.setsWon[side] >= (state.format.setsToWin || 1)) {
    state.phase = 'match_over';
    state.winnerSide = side;
    state.phaseTimer = 999;
    state.pointReason = 'GAME, SET, MATCH!';
  } else {
    state.server = 1 - state.server;
  }
}

export function stepMatchPhysics(state, dt, hooks = {}) {
  const court = getCourt(state.courtId);

  // Decay animation timers
  for (let i = 0; i < 2; i++) {
    const p = state.players[i];
    if (p.swingTimer > 0) p.swingTimer = Math.max(0, p.swingTimer - dt);
    if (p.diveTimer > 0) p.diveTimer = Math.max(0, p.diveTimer - dt);
    if (p.celebrateTimer > 0) p.celebrateTimer = Math.max(0, p.celebrateTimer - dt);
    if (p.tossTimer > 0) p.tossTimer = Math.max(0, p.tossTimer - dt);
    // Stamina recovery between points or standing still
    const speed = Math.hypot(p.vx, p.vz);
    if (state.phase !== 'rally') {
      p.stamina = Math.min(100, p.stamina + dt * 26);
    } else if (speed < 1.2) {
      p.stamina = Math.min(100, p.stamina + dt * 6);
    } else {
      p.stamina = Math.max(12, p.stamina - dt * 1.4);
    }
  }

  // Move players based on inputs
  for (let i = 0; i < 2; i++) {
    const p = state.players[i];
    if (state.phase === 'rally' || state.phase === 'serve_ready') {
      const mag = Math.hypot(p.moveInputX, p.moveInputZ);
      const nx = mag > 1 ? p.moveInputX / mag : p.moveInputX;
      const nz = mag > 1 ? p.moveInputZ / mag : p.moveInputZ;
      const maxSpd = (state.phase === 'serve_ready' ? 3.2 : 8.6) * (0.8 + 0.2 * (p.stamina / 100));
      p.vx = nx * maxSpd;
      p.vz = nz * maxSpd;

      p.x = clamp(p.x + p.vx * dt, -(COURT.HALF_WIDTH_DOUBLES + 1.4), COURT.HALF_WIDTH_DOUBLES + 1.4);
      if (state.phase === 'serve_ready' && i === state.server) {
        p.z = i === 0 ? COURT.HALF_LENGTH + 0.15 : -(COURT.HALF_LENGTH + 0.15);
      } else {
        const minZ = i === 0 ? 1.1 : -(COURT.HALF_LENGTH + 3.2);
        const maxZ = i === 0 ? COURT.HALF_LENGTH + 3.2 : -1.1;
        p.z = clamp(p.z + p.vz * dt, minZ, maxZ);
      }
    }
  }

  // Phase timers
  if (state.phase === 'serve_ready') {
    state.shotClock = Math.max(0, state.shotClock - dt);
    const s = state.players[state.server];
    state.ball.x = s.x + (state.server === 0 ? 0.32 : -0.32);
    state.ball.y = 1.15 + Math.sin(Date.now() * 0.008) * 0.12;
    state.ball.z = s.z + (state.server === 0 ? -0.3 : 0.3);
    return;
  }

  if (state.phase === 'point_over') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      positionPlayersForServe(state);
      hooks.onNewPoint?.();
    }
    return;
  }

  if (state.phase === 'match_over' || !state.ball.alive) return;

  // Ball integration (gravity + air drag + Magnus spin)
  const b = state.ball;
  const prevZ = b.z;
  const prevY = b.y;

  const drag = Math.max(0, 1 - COURT.AIR_DRAG * dt);
  b.vx *= drag;
  b.vz *= drag;

  const magnusY = -b.spinY * COURT.MAGNUS * 0.55;
  b.vx += b.spinX * 0.055 * dt;
  b.vy += (COURT.GRAVITY + magnusY) * dt;

  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;

  // Push trail point
  if (b.trail.length === 0 || Math.hypot(b.x - b.trail[b.trail.length - 1].x, b.z - b.trail[b.trail.length - 1].z) > 0.25) {
    b.trail.push({ x: b.x, y: b.y, z: b.z });
    if (b.trail.length > 26) b.trail.shift();
  }

  // Net collision check (crossing z = 0)
  if ((prevZ > 0 && b.z <= 0) || (prevZ < 0 && b.z >= 0)) {
    const tNet = prevZ / (prevZ - b.z);
    const xNet = b.x - b.vx * dt * (1 - tNet);
    const yNet = prevY + (b.y - prevY) * tNet;
    const netH = COURT.NET_HEIGHT_CENTER + (Math.abs(xNet) / COURT.HALF_WIDTH_DOUBLES) * (COURT.NET_HEIGHT_POST - COURT.NET_HEIGHT_CENTER);

    if (Math.abs(xNet) <= COURT.HALF_WIDTH_DOUBLES + 0.35 && yNet < netH + COURT.BALL_RADIUS * 0.65) {
      if (yNet >= netH - 0.14) {
        // Net cord clip — exciting deflection!
        b.vy = Math.abs(b.vy) * 0.35 + 1.5;
        b.vz *= 0.62;
        b.vx *= 0.78;
        hooks.onNet?.(xNet, netH);
      } else {
        // Solid net fault
        b.vz *= -0.22;
        b.vx *= 0.4;
        b.vy *= 0.2;
        hooks.onNet?.(xNet, yNet);
        if (state.rallyCount === 0 && state.serveFaults === 0) {
          state.serveFaults = 1;
          state.phase = 'point_over';
          state.phaseTimer = 1.45;
          state.pointWinner = null;
          state.pointReason = 'FAULT — 2ND SERVE';
          state.ball.alive = false;
          hooks.onFault?.('FAULT');
          return;
        }
        const reason = state.rallyCount === 0 ? 'DOUBLE FAULT' : 'NET';
        awardPoint(state, 1 - state.lastHitter, reason, false, { x: xNet, z: 0 });
        hooks.onPointEnd?.();
        return;
      }
    }
  }

  // Ground bounce check
  if (b.y <= COURT.BALL_RADIUS && b.vy < 0) {
    b.y = COURT.BALL_RADIUS;
    const speedAfterSpin = 1 - court.surfaceFriction * 0.22 + (b.spinY > 0 ? 0.06 : -0.06);
    b.vy = -b.vy * court.bounceRestitution * (b.spinY > 25 ? 1.07 : b.spinY < -20 ? 0.76 : 0.94);
    b.vx *= speedAfterSpin;
    b.vz *= speedAfterSpin;
    b.spinY *= 0.55;
    b.spinX *= 0.5;

    const landSide = b.z >= 0 ? 0 : 1; // side where ball landed
    state.bouncesSinceHit++;
    hooks.onBounce?.(b.x, b.z, Math.abs(b.vy));

    if (state.bouncesSinceHit === 1) {
      state.bounceOnSide = landSide;
      state.firstBouncePos = { x: b.x, z: b.z };

      // Check serve box vs singles lines
      const isServe = state.rallyCount === 0;
      const inSinglesX = Math.abs(b.x) <= COURT.HALF_WIDTH_SINGLES + COURT.BALL_RADIUS * 1.15;
      const inSinglesZ = Math.abs(b.z) <= COURT.HALF_LENGTH + COURT.BALL_RADIUS * 1.15;

      let inBounds = inSinglesX && inSinglesZ && landSide !== state.lastHitter;
      if (isServe && inBounds) {
        // Must land inside proper service box
        const deuce = state.serveSide === 'deuce';
        const expectedSignX = state.lastHitter === 0 ? (deuce ? -1 : 1) : (deuce ? 1 : -1);
        const inDepth = Math.abs(b.z) <= COURT.SERVICE_LINE + COURT.BALL_RADIUS * 1.3;
        const inBoxX = (expectedSignX > 0 ? b.x >= -0.15 : b.x <= 0.15);
        inBounds = inDepth && inBoxX;
      }

      if (!inBounds) {
        if (isServe && state.serveFaults === 0) {
          state.serveFaults = 1;
          state.phase = 'point_over';
          state.phaseTimer = 1.45;
          state.pointWinner = null;
          state.pointReason = 'FAULT — 2ND SERVE';
          state.ball.alive = false;
          state.lastCall = { text: 'FAULT', isOut: true, isClose: true, pos: { x: b.x, z: b.z }, reason: 'FAULT', traj: b.trail.slice(-16) };
          hooks.onFault?.('FAULT');
          return;
        }
        const reason = isServe ? 'DOUBLE FAULT' : 'OUT';
        awardPoint(state, 1 - state.lastHitter, reason, true, { x: b.x, z: b.z });
        hooks.onPointEnd?.();
        return;
      } else if (isServe && state.serveFaults === 0) {
        state.stats[state.lastHitter].firstServesIn++;
      }
    } else if (state.bouncesSinceHit >= 2) {
      // Double bounce — hitter wins point!
      const isAce = state.rallyCount === 0;
      const reason = isAce ? 'ACE!' : b.shotType === 'smash' ? 'SMASH!' : 'WINNER!';
      awardPoint(state, state.lastHitter, reason, false, state.firstBouncePos || { x: b.x, z: b.z });
      hooks.onPointEnd?.();
      return;
    }
  }

  // Far out-of-bounds safety stop
  if (Math.abs(b.z) > COURT.HALF_LENGTH + 7.5 || Math.abs(b.x) > COURT.HALF_WIDTH_DOUBLES + 5.5) {
    if (state.bouncesSinceHit === 0) {
      if (state.rallyCount === 0 && state.serveFaults === 0) {
        state.serveFaults = 1;
        state.phase = 'point_over';
        state.phaseTimer = 1.45;
        state.pointReason = 'FAULT — 2ND SERVE';
        state.ball.alive = false;
        hooks.onFault?.('FAULT');
        return;
      }
      awardPoint(state, 1 - state.lastHitter, state.rallyCount === 0 ? 'DOUBLE FAULT' : 'OUT', true, { x: b.x, z: clamp(b.z, -14, 14) });
    } else {
      awardPoint(state, state.lastHitter, state.rallyCount === 0 ? 'ACE!' : 'WINNER!', false, state.firstBouncePos || { x: b.x, z: b.z });
    }
    hooks.onPointEnd?.();
  }
}
