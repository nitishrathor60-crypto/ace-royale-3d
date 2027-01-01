import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import {
  EVENTS_CATALOG,
  DAILY_CHALLENGES,
  RACKETS,
  OUTFITS,
  CAPS,
  getEvent,
  getCourt,
  getFormat,
} from './src/data/catalog.js';
import {
  createMatchState,
  positionPlayersForServe,
  performServe,
  tryHitBall,
  stepMatchPhysics,
  clamp,
} from './src/game/physics.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));

// Initialize Firebase Admin SDK
let adminApp;
let adminAuth = null;
let db = null;
try {
  adminApp = initializeApp({
    credential: applicationDefault(),
    projectId: firebaseConfig.projectId,
  });
  adminAuth = getAuth(adminApp);
  db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
  console.log(`Firebase Admin ready for ${firebaseConfig.projectId} / ${firebaseConfig.firestoreDatabaseId}`);
} catch (err) {
  console.warn('Firebase Admin init warning:', err?.message || err);
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Seed events catalog once in Firestore
async function seedEventsIfNeeded() {
  if (!db) return;
  try {
    const col = db.collection('events');
    const snap = await col.limit(1).get();
    if (snap.empty) {
      const batch = db.batch();
      for (const ev of EVENTS_CATALOG) {
        batch.set(col.doc(ev.id), ev);
      }
      await batch.commit();
      console.log('Seeded Grand Slam events catalog.');
    }
  } catch (err) {
    console.warn('Event seeding skipped:', err?.message || err);
  }
}
seedEventsIfNeeded();

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function defaultProfile(decoded) {
  const safeName = String(decoded.name || `Player ${decoded.uid.slice(0, 6)}`).slice(0, 28);
  return {
    uid: decoded.uid,
    displayName: safeName,
    rating: 1200,
    coins: 500,
    xp: 0,
    wins: 0,
    losses: 0,
    titles: 0,
    bestStreak: 0,
    currentStreak: 0,
    acesTotal: 0,
    maxServeKmh: 0,
    equippedRacket: 'starter',
    equippedOutfit: 'ocean-pro',
    equippedCap: 'none',
    ownedRackets: ['starter'],
    ownedOutfits: ['ocean-pro'],
    ownedCaps: ['none'],
    completedEvents: [],
    dailyClaims: [],
    dailyProgress: { date: todayKey(), wins: 0, aces: 0, clayWin: 0, rally: 0 },
    updatedAt: new Date().toISOString(),
  };
}

async function ensureProfile(decoded) {
  if (!db) throw new Error('Database unavailable');
  const ref = db.collection('profiles').doc(decoded.uid);
  const snap = await ref.get();
  if (snap.exists) {
    const data = snap.data();
    // Reset dailyProgress if date changed
    if (!data.dailyProgress || data.dailyProgress.date !== todayKey()) {
      data.dailyProgress = { date: todayKey(), wins: 0, aces: 0, clayWin: 0, rally: 0 };
      data.dailyClaims = [];
      await ref.update({ dailyProgress: data.dailyProgress, dailyClaims: [] });
    }
    return { ref, data };
  }
  const fresh = defaultProfile(decoded);
  await ref.set(fresh);
  await syncLeaderboard(fresh);
  return { ref, data: fresh };
}

async function syncLeaderboard(profile) {
  if (!db) return;
  await db.collection('leaderboard').doc(profile.uid).set({
    uid: profile.uid,
    displayName: profile.displayName,
    rating: profile.rating,
    wins: profile.wins,
    losses: profile.losses,
    titles: profile.titles,
    bestStreak: profile.bestStreak,
    maxServeKmh: profile.maxServeKmh,
    equippedRacket: profile.equippedRacket,
    equippedOutfit: profile.equippedOutfit,
    updatedAt: new Date().toISOString(),
  });
}

async function verifyBearer(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ') || !adminAuth) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    return null;
  }
}

async function requireAuth(req, res, next) {
  const decoded = await verifyBearer(req);
  if (!decoded) {
    return res.status(401).json({ error: 'Please sign in with Google first.' });
  }
  req.user = decoded;
  next();
}

// Public catalog endpoint
app.get('/api/events', async (_req, res) => {
  try {
    if (db) {
      const snap = await db.collection('events').get();
      if (!snap.empty) {
        return res.json({ events: snap.docs.map((d) => d.data()), daily: DAILY_CHALLENGES });
      }
    }
  } catch {}
  res.json({ events: EVENTS_CATALOG, daily: DAILY_CHALLENGES });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, waiting: waitingQueue.length });
});

app.post('/api/profile/sync', requireAuth, async (req, res) => {
  try {
    const { data, ref } = await ensureProfile(req.user);
    const customName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 24) : '';
    if (customName && /^[A-Za-z0-9 _.-]+$/.test(customName) && customName !== data.displayName) {
      data.displayName = customName;
      data.updatedAt = new Date().toISOString();
      await ref.update({ displayName: customName, updatedAt: data.updatedAt });
      await syncLeaderboard(data);
    }
    res.json({ profile: data });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

app.post('/api/shop/buy', requireAuth, async (req, res) => {
  try {
    const { kind, itemId } = req.body || {};
    const list = kind === 'racket' ? RACKETS : kind === 'outfit' ? OUTFITS : kind === 'cap' ? CAPS : null;
    const ownedKey = kind === 'racket' ? 'ownedRackets' : kind === 'outfit' ? 'ownedOutfits' : 'ownedCaps';
    const equipKey = kind === 'racket' ? 'equippedRacket' : kind === 'outfit' ? 'equippedOutfit' : 'equippedCap';
    if (!list) return res.status(400).json({ error: 'Invalid item category.' });
    const item = list.find((x) => x.id === itemId);
    if (!item) return res.status(404).json({ error: 'Item not found.' });

    const { ref, data } = await ensureProfile(req.user);
    const owned = Array.isArray(data[ownedKey]) ? [...data[ownedKey]] : [];
    if (owned.includes(item.id)) {
      return res.json({ profile: data, message: 'Already owned.' });
    }
    if ((data.coins || 0) < item.price) {
      return res.status(400).json({ error: 'Not enough coins! Win matches or daily challenges.' });
    }
    data.coins -= item.price;
    owned.push(item.id);
    data[ownedKey] = owned;
    data[equipKey] = item.id;
    data.updatedAt = new Date().toISOString();
    await ref.update({ coins: data.coins, [ownedKey]: owned, [equipKey]: item.id, updatedAt: data.updatedAt });
    await syncLeaderboard(data);
    res.json({ profile: data });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

app.post('/api/shop/equip', requireAuth, async (req, res) => {
  try {
    const { kind, itemId } = req.body || {};
    const ownedKey = kind === 'racket' ? 'ownedRackets' : kind === 'outfit' ? 'ownedOutfits' : kind === 'cap' ? 'ownedCaps' : null;
    const equipKey = kind === 'racket' ? 'equippedRacket' : kind === 'outfit' ? 'equippedOutfit' : 'equippedCap';
    if (!ownedKey) return res.status(400).json({ error: 'Invalid category.' });
    const { ref, data } = await ensureProfile(req.user);
    if (!(data[ownedKey] || []).includes(itemId)) {
      return res.status(403).json({ error: 'Item not owned yet.' });
    }
    data[equipKey] = itemId;
    data.updatedAt = new Date().toISOString();
    await ref.update({ [equipKey]: itemId, updatedAt: data.updatedAt });
    await syncLeaderboard(data);
    res.json({ profile: data });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

app.post('/api/daily/claim', requireAuth, async (req, res) => {
  try {
    const { challengeId } = req.body || {};
    const ch = DAILY_CHALLENGES.find((c) => c.id === challengeId);
    if (!ch) return res.status(404).json({ error: 'Challenge not found.' });
    const { ref, data } = await ensureProfile(req.user);
    const claimed = Array.isArray(data.dailyClaims) ? [...data.dailyClaims] : [];
    if (claimed.includes(ch.id)) return res.status(400).json({ error: 'Already claimed today.' });
    const progress = Number(data.dailyProgress?.[ch.metric] || 0);
    if (progress < ch.goal) return res.status(400).json({ error: 'Challenge goal not met yet.' });

    claimed.push(ch.id);
    data.dailyClaims = claimed;
    data.coins = (data.coins || 0) + ch.rewardCoins;
    data.xp = (data.xp || 0) + 60;
    data.updatedAt = new Date().toISOString();
    await ref.update({ dailyClaims: claimed, coins: data.coins, xp: data.xp, updatedAt: data.updatedAt });
    res.json({ profile: data, reward: ch.rewardCoins });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

async function recordPlayerMatch(uid, decodedFallback, payload) {
  if (!db || !uid) return null;
  const { ref, data } = await ensureProfile({ uid, name: decodedFallback?.name || 'Player' });
  const won = Boolean(payload.won);
  const event = payload.eventId ? getEvent(payload.eventId) : null;
  const isTraining = payload.mode === 'training';

  let coinDelta = isTraining ? Math.min(200, Math.round((payload.trainingScore || 0) * 0.15)) : won ? 110 : 35;
  let xpDelta = won ? 90 : 35;
  let titleAdded = 0;

  if (event && won) {
    const comp = Array.isArray(data.completedEvents) ? [...data.completedEvents] : [];
    if (!comp.includes(event.id)) {
      comp.push(event.id);
      data.completedEvents = comp;
      coinDelta += event.prizeCoins;
      xpDelta += event.xpReward;
      titleAdded = 1;
    } else {
      coinDelta += Math.round(event.prizeCoins * 0.35);
      xpDelta += Math.round(event.xpReward * 0.4);
    }
  }

  const aces = Math.min(25, Math.max(0, Number(payload.aces || 0)));
  const maxServe = Math.min(255, Math.max(0, Number(payload.maxServeKmh || 0)));
  const longestRally = Math.min(80, Math.max(0, Number(payload.longestRally || 0)));

  if (!isTraining) {
    if (won) {
      data.wins = (data.wins || 0) + 1;
      data.currentStreak = (data.currentStreak || 0) + 1;
      data.bestStreak = Math.max(data.bestStreak || 0, data.currentStreak);
      data.rating = Math.min(3500, (data.rating || 1200) + (payload.mode === 'online' ? 28 : 14));
    } else {
      data.losses = (data.losses || 0) + 1;
      data.currentStreak = 0;
      data.rating = Math.max(800, (data.rating || 1200) - (payload.mode === 'online' ? 16 : 6));
    }
  }

  data.titles = (data.titles || 0) + titleAdded;
  data.coins = (data.coins || 0) + coinDelta;
  data.xp = (data.xp || 0) + xpDelta;
  data.acesTotal = (data.acesTotal || 0) + aces;
  data.maxServeKmh = Math.max(data.maxServeKmh || 0, maxServe);

  const dp = data.dailyProgress || { date: todayKey(), wins: 0, aces: 0, clayWin: 0, rally: 0 };
  dp.date = todayKey();
  if (won && !isTraining) dp.wins = (dp.wins || 0) + 1;
  dp.aces = (dp.aces || 0) + aces;
  if (won && payload.surface === 'clay') dp.clayWin = (dp.clayWin || 0) + 1;
  dp.rally = Math.max(dp.rally || 0, longestRally);
  data.dailyProgress = dp;
  data.updatedAt = new Date().toISOString();

  await ref.set(data);
  await syncLeaderboard(data);

  return { profile: data, coinDelta, xpDelta, titleAdded };
}

app.post('/api/match/record', requireAuth, async (req, res) => {
  try {
    const b = req.body || {};
    if (b.mode === 'online') return res.status(400).json({ error: 'Online matches are recorded automatically.' });
    const myStats = b.stats?.[0] || {};
    const result = await recordPlayerMatch(req.user.uid, req.user, {
      mode: b.mode || 'solo',
      eventId: b.eventId || '',
      surface: getCourt(b.courtId).surface,
      won: Boolean(b.won),
      aces: myStats.aces || 0,
      maxServeKmh: myStats.maxServeKmh || 0,
      longestRally: b.longestRally || 0,
      trainingScore: b.trainingScore || 0,
    });

    if (db && b.mode !== 'training') {
      await db.collection('matches').add({
        mode: String(b.mode || 'solo').slice(0, 24),
        eventId: String(b.eventId || '').slice(0, 40),
        courtId: String(b.courtId || 'melbourne-hard').slice(0, 40),
        formatId: String(b.formatId || 'fast4').slice(0, 24),
        participants: [req.user.uid],
        p1Uid: req.user.uid,
        p2Uid: 'ai',
        p1Name: String(b.players?.[0] || 'Player').slice(0, 40),
        p2Name: String(b.players?.[1] || 'AI Pro').slice(0, 40),
        scoreText: String(b.scoreText || '').slice(0, 60),
        winnerSide: Number(b.winnerSide ?? 0),
        stats: {
          aces: Number(myStats.aces || 0),
          winners: Number(myStats.winners || 0),
          maxServeKmh: Number(myStats.maxServeKmh || 0),
          longestRally: Number(b.longestRally || 0),
        },
        createdAt: new Date().toISOString(),
      });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

// Serve Vite built frontend
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
} else {
  app.get('/', (_req, res) => res.send('Ace Royale 3D API running. Build frontend with npm run build.'));
}

// ============================================================
// AUTHORITATIVE REAL-TIME MULTIPLAYER WEBSOCKET SERVER
// ============================================================
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

const rooms = new Map();
const waitingQueue = [];

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeRoomCode() : code;
}

function sendJson(ws, data) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(data));
}

function broadcastRoom(room, data) {
  room.clients.forEach((c) => sendJson(c.ws, data));
}

function startRoomMatch(room) {
  const court = getCourt(room.courtId);
  const format = getFormat(room.formatId);
  room.state = createMatchState({ courtId: court.id, formatId: format.id, firstServer: 0 });
  room.clients.forEach((c, idx) => {
    room.state.players[idx].name = c.loadout?.name || c.name || `Player ${idx + 1}`;
    room.state.players[idx].racketId = c.loadout?.racketId || 'starter';
    room.state.players[idx].outfitId = c.loadout?.outfitId || (idx === 0 ? 'ocean-pro' : 'crimson-ace');
    room.state.players[idx].capId = c.loadout?.capId || 'none';
  });
  positionPlayersForServe(room.state);
  room.status = 'playing';
  room.lastTick = Date.now();
  room.recorded = false;

  room.clients.forEach((c, idx) => {
    sendJson(c.ws, {
      type: 'match_start',
      code: room.code,
      side: idx,
      courtId: room.courtId,
      timeOfDay: room.timeOfDay || court.defaultTime,
      formatId: room.formatId,
      players: room.clients.map((cl) => ({ name: cl.loadout?.name || cl.name, loadout: cl.loadout })),
    });
  });

  if (room.timer) clearInterval(room.timer);
  room.timer = setInterval(() => tickRoom(room), 33); // 30Hz authoritative tick
}

function buildSnapshot(room) {
  const s = room.state;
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

function tickRoom(room) {
  if (room.status !== 'playing' || !room.state) return;
  const now = Date.now();
  const dt = Math.min(0.06, (now - room.lastTick) / 1000);
  room.lastTick = now;

  stepMatchPhysics(room.state, dt, {
    onBounce: (x, z, str) => broadcastRoom(room, { type: 'sfx', evt: 'bounce', payload: { x, z, strength: str } }),
    onNet: (x, y) => broadcastRoom(room, { type: 'sfx', evt: 'net', payload: { x, y } }),
    onFault: () => broadcastRoom(room, { type: 'sfx', evt: 'fault', payload: {} }),
    onPointEnd: async () => {
      broadcastRoom(room, { type: 'sfx', evt: 'point_end', payload: {} });
      if (room.state.phase === 'match_over' && !room.recorded) {
        room.recorded = true;
        await finalizeOnlineMatch(room);
      }
    },
    onNewPoint: () => {},
  });

  broadcastRoom(room, buildSnapshot(room));
}

async function finalizeOnlineMatch(room) {
  try {
    const s = room.state;
    const scoreText = s.score.setHistory.map((g) => `${g[0]}-${g[1]}`).join('  ') || `${s.score.games[0]}-${s.score.games[1]}`;
    const c0 = room.clients[0];
    const c1 = room.clients[1];
    if (c0?.uid) {
      await recordPlayerMatch(c0.uid, { name: c0.name }, {
        mode: 'online',
        surface: getCourt(room.courtId).surface,
        won: s.winnerSide === 0,
        aces: s.stats[0].aces,
        maxServeKmh: s.stats[0].maxServeKmh,
        longestRally: s.longestRally,
      });
    }
    if (c1?.uid) {
      await recordPlayerMatch(c1.uid, { name: c1.name }, {
        mode: 'online',
        surface: getCourt(room.courtId).surface,
        won: s.winnerSide === 1,
        aces: s.stats[1].aces,
        maxServeKmh: s.stats[1].maxServeKmh,
        longestRally: s.longestRally,
      });
    }
    if (db && c0?.uid && c1?.uid) {
      await db.collection('matches').add({
        mode: 'online',
        eventId: '',
        courtId: room.courtId,
        formatId: room.formatId,
        participants: [c0.uid, c1.uid],
        p1Uid: c0.uid,
        p2Uid: c1.uid,
        p1Name: s.players[0].name,
        p2Name: s.players[1].name,
        scoreText,
        winnerSide: s.winnerSide,
        stats: {
          p1Aces: s.stats[0].aces,
          p2Aces: s.stats[1].aces,
          longestRally: s.longestRally,
        },
        createdAt: new Date().toISOString(),
      });
    }
  } catch (err) {
    console.warn('Finalize online match error:', err?.message || err);
  }
}

function cleanupClientFromRoom(client) {
  const qIdx = waitingQueue.indexOf(client);
  if (qIdx >= 0) waitingQueue.splice(qIdx, 1);

  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  if (!room) return;
  room.clients = room.clients.filter((c) => c !== client);
  if (room.timer) {
    clearInterval(room.timer);
    room.timer = null;
  }
  if (room.clients.length > 0) {
    room.status = 'ended';
    broadcastRoom(room, { type: 'opponent_left', message: 'Opponent disconnected.' });
  } else {
    rooms.delete(room.code);
  }
  client.roomCode = null;
}

wss.on('connection', (ws) => {
  const client = {
    ws,
    uid: null,
    name: 'Guest Pro',
    loadout: { name: 'Player', racketId: 'starter', outfitId: 'ocean-pro', capId: 'none' },
    roomCode: null,
    side: 0,
    rematchReady: false,
  };

  ws.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(String(raw)); } catch { return; }

    if (msg.type === 'auth') {
      if (msg.idToken && adminAuth) {
        try {
          const decoded = await adminAuth.verifyIdToken(msg.idToken);
          client.uid = decoded.uid;
          client.name = String(decoded.name || decoded.email?.split('@')[0] || 'Player').slice(0, 24);
          sendJson(ws, { type: 'auth_ok', uid: client.uid, name: client.name });
        } catch {
          sendJson(ws, { type: 'error', message: 'Sign-in session expired. Please sign in again.' });
        }
      }
      return;
    }

    if (msg.type === 'create_room') {
      cleanupClientFromRoom(client);
      if (msg.loadout) client.loadout = { ...client.loadout, ...msg.loadout };
      const code = makeRoomCode();
      const court = getCourt(msg.courtId);
      const room = {
        code,
        courtId: court.id,
        timeOfDay: msg.timeOfDay || court.defaultTime,
        formatId: msg.formatId || 'fast4',
        clients: [client],
        status: 'waiting',
        state: null,
        timer: null,
      };
      client.roomCode = code;
      client.side = 0;
      rooms.set(code, room);
      sendJson(ws, { type: 'room_created', code, side: 0, courtId: room.courtId, formatId: room.formatId });
      return;
    }

    if (msg.type === 'join_room') {
      const code = String(msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room || room.clients.length >= 2 || room.status !== 'waiting') {
        sendJson(ws, { type: 'error', message: 'Room not found or already full.' });
        return;
      }
      cleanupClientFromRoom(client);
      if (msg.loadout) client.loadout = { ...client.loadout, ...msg.loadout };
      client.roomCode = code;
      client.side = 1;
      room.clients.push(client);
      sendJson(ws, { type: 'room_joined', code, side: 1 });
      startRoomMatch(room);
      return;
    }

    if (msg.type === 'quick_match') {
      cleanupClientFromRoom(client);
      if (msg.loadout) client.loadout = { ...client.loadout, ...msg.loadout };
      if (waitingQueue.length > 0 && waitingQueue[0].ws.readyState === 1) {
        const host = waitingQueue.shift();
        const code = makeRoomCode();
        const court = getCourt(msg.courtId || 'nyc-night');
        const room = {
          code,
          courtId: court.id,
          timeOfDay: court.defaultTime,
          formatId: msg.formatId || 'fast4',
          clients: [host, client],
          status: 'waiting',
          state: null,
          timer: null,
        };
        host.roomCode = code;
        host.side = 0;
        client.roomCode = code;
        client.side = 1;
        rooms.set(code, room);
        sendJson(host.ws, { type: 'room_created', code, side: 0 });
        sendJson(client.ws, { type: 'room_joined', code, side: 1 });
        startRoomMatch(room);
      } else {
        waitingQueue.push(client);
        sendJson(ws, { type: 'queue_waiting', position: waitingQueue.length });
      }
      return;
    }

    if (msg.type === 'leave_room') {
      cleanupClientFromRoom(client);
      return;
    }

    const room = client.roomCode ? rooms.get(client.roomCode) : null;
    if (!room || !room.state) return;

    if (msg.type === 'input') {
      const p = room.state.players[client.side];
      if (p) {
        p.moveInputX = clamp(Number(msg.x || 0), -1, 1);
        p.moveInputZ = clamp(Number(msg.z || 0), -1, 1);
      }
    } else if (msg.type === 'serve') {
      const res = performServe(room.state, client.side, Number(msg.quality ?? 0.8), Number(msg.aimOffset ?? 0));
      if (res) broadcastRoom(room, { type: 'sfx', evt: 'hit', payload: { power: 0.98, shotType: res.perfect ? 'smash' : 'flat' } });
    } else if (msg.type === 'shot') {
      const hit = tryHitBall(room.state, client.side, msg.shotType || 'flat', Number(msg.aimX || 0), Number(msg.aimZ || 0));
      if (hit) broadcastRoom(room, { type: 'sfx', evt: 'hit', payload: { power: 0.92, shotType: hit.shotType } });
    } else if (msg.type === 'emote') {
      const txt = String(msg.text || '').slice(0, 12);
      broadcastRoom(room, { type: 'emote', side: client.side, text: txt, name: client.loadout?.name || client.name });
    } else if (msg.type === 'rematch') {
      client.rematchReady = true;
      if (room.clients.length === 2 && room.clients.every((c) => c.rematchReady)) {
        room.clients.forEach((c) => { c.rematchReady = false; });
        startRoomMatch(room);
      } else {
        broadcastRoom(room, { type: 'emote', side: client.side, text: 'Rematch?', name: client.loadout?.name || client.name });
      }
    }
  });

  ws.on('close', () => cleanupClientFromRoom(client));
});

const port = Number(process.env.PORT || 8080);
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
server.listen(port, host, () => {
  console.log(`Ace Royale 3D running at http://localhost:${port}`);
});
