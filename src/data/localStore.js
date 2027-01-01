import {
  DAILY_CHALLENGES,
  RACKETS,
  OUTFITS,
  CAPS,
  getEvent,
  getCourt,
} from './catalog.js';

const PROFILE_KEY = 'ace_royale_profile_v1';
const MATCHES_KEY = 'ace_royale_matches_v1';

const RIVALS = [
  { uid: 'ai-novak', displayName: 'V. Novak', rating: 1850, wins: 48, losses: 7, titles: 6, bestStreak: 14, maxServeKmh: 218 },
  { uid: 'ai-mercer', displayName: 'A. Mercer', rating: 1690, wins: 39, losses: 11, titles: 4, bestStreak: 10, maxServeKmh: 212 },
  { uid: 'ai-morales', displayName: 'R. Morales', rating: 1580, wins: 35, losses: 14, titles: 3, bestStreak: 9, maxServeKmh: 204 },
  { uid: 'ai-takahashi', displayName: 'K. Takahashi', rating: 1460, wins: 29, losses: 15, titles: 2, bestStreak: 7, maxServeKmh: 199 },
  { uid: 'ai-vance', displayName: 'L. Vance', rating: 1340, wins: 21, losses: 14, titles: 1, bestStreak: 5, maxServeKmh: 221 },
  { uid: 'ai-mehta', displayName: 'R. Mehta', rating: 1260, wins: 16, losses: 12, titles: 1, bestStreak: 4, maxServeKmh: 206 },
];

export function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function createDefaultProfile() {
  return {
    uid: 'local-player',
    displayName: 'Ace Player',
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

export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    const p = raw ? { ...createDefaultProfile(), ...JSON.parse(raw) } : createDefaultProfile();
    if (!p.dailyProgress || p.dailyProgress.date !== todayKey()) {
      p.dailyProgress = { date: todayKey(), wins: 0, aces: 0, clayWin: 0, rally: 0 };
      p.dailyClaims = [];
      saveProfile(p);
    }
    return p;
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(p) {
  p.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {}
  return p;
}

export function updatePlayerName(name) {
  const clean = String(name || '').trim().slice(0, 22);
  if (!clean) throw new Error('Enter a valid name');
  const p = loadProfile();
  p.displayName = clean;
  return saveProfile(p);
}

export function buyShopItem(kind, itemId) {
  const list = kind === 'racket' ? RACKETS : kind === 'outfit' ? OUTFITS : CAPS;
  const ownedKey = kind === 'racket' ? 'ownedRackets' : kind === 'outfit' ? 'ownedOutfits' : 'ownedCaps';
  const equipKey = kind === 'racket' ? 'equippedRacket' : kind === 'outfit' ? 'equippedOutfit' : 'equippedCap';
  const item = list.find((x) => x.id === itemId);
  if (!item) throw new Error('Item not found');
  const p = loadProfile();
  if (p[ownedKey].includes(item.id)) return p;
  if (p.coins < item.price) throw new Error('Not enough coins! Win matches or daily challenges.');
  p.coins -= item.price;
  p[ownedKey] = [...p[ownedKey], item.id];
  p[equipKey] = item.id;
  return saveProfile(p);
}

export function equipShopItem(kind, itemId) {
  const ownedKey = kind === 'racket' ? 'ownedRackets' : kind === 'outfit' ? 'ownedOutfits' : 'ownedCaps';
  const equipKey = kind === 'racket' ? 'equippedRacket' : kind === 'outfit' ? 'equippedOutfit' : 'equippedCap';
  const p = loadProfile();
  if (!p[ownedKey].includes(itemId)) throw new Error('Buy this item first');
  p[equipKey] = itemId;
  return saveProfile(p);
}

export function claimDailyChallenge(challengeId) {
  const ch = DAILY_CHALLENGES.find((c) => c.id === challengeId);
  if (!ch) throw new Error('Challenge not found');
  const p = loadProfile();
  if (p.dailyClaims.includes(ch.id)) throw new Error('Already claimed today');
  if ((p.dailyProgress[ch.metric] || 0) < ch.goal) throw new Error('Goal not reached yet');
  p.dailyClaims = [...p.dailyClaims, ch.id];
  p.coins += ch.rewardCoins;
  p.xp += 60;
  saveProfile(p);
  return { profile: p, reward: ch.rewardCoins };
}

export function loadMatches() {
  try {
    return JSON.parse(localStorage.getItem(MATCHES_KEY) || '[]');
  } catch {
    return [];
  }
}

export function recordMatchResult(summary) {
  const p = loadProfile();
  const isTraining = summary.mode === 'training';
  const won = Boolean(summary.won);
  const ev = summary.eventId ? getEvent(summary.eventId) : null;
  const myStats = summary.stats?.[summary.meSide ?? 0] || summary.stats?.[0] || {};

  let coinDelta = isTraining ? Math.min(200, Math.round((summary.trainingScore || 0) * 0.15)) : won ? 120 : 40;
  let xpDelta = won ? 95 : 40;
  let titleAdded = 0;

  if (ev && won) {
    if (!p.completedEvents.includes(ev.id)) {
      p.completedEvents = [...p.completedEvents, ev.id];
      coinDelta += ev.prizeCoins;
      xpDelta += ev.xpReward;
      titleAdded = 1;
    } else {
      coinDelta += Math.round(ev.prizeCoins * 0.35);
      xpDelta += Math.round(ev.xpReward * 0.4);
    }
  }

  const aces = Number(myStats.aces || 0);
  const maxServe = Number(myStats.maxServeKmh || 0);
  const rally = Number(summary.longestRally || 0);

  if (!isTraining) {
    if (won) {
      p.wins += 1;
      p.currentStreak += 1;
      p.bestStreak = Math.max(p.bestStreak, p.currentStreak);
      p.rating = Math.min(3500, p.rating + (summary.mode === 'online' ? 30 : 18));
    } else {
      p.losses += 1;
      p.currentStreak = 0;
      p.rating = Math.max(800, p.rating - (summary.mode === 'online' ? 16 : 8));
    }
  }

  p.titles += titleAdded;
  p.coins += coinDelta;
  p.xp += xpDelta;
  p.acesTotal += aces;
  p.maxServeKmh = Math.max(p.maxServeKmh, maxServe);

  const dp = p.dailyProgress || { date: todayKey(), wins: 0, aces: 0, clayWin: 0, rally: 0 };
  dp.date = todayKey();
  if (won && !isTraining) dp.wins += 1;
  dp.aces += aces;
  if (won && getCourt(summary.courtId).surface === 'clay') dp.clayWin += 1;
  dp.rally = Math.max(dp.rally, rally);
  p.dailyProgress = dp;
  saveProfile(p);

  if (!isTraining) {
    const matches = loadMatches();
    matches.unshift({
      mode: summary.mode,
      p1Name: summary.players[0],
      p2Name: summary.players[1],
      scoreText: summary.scoreText,
      won,
      courtId: summary.courtId,
      createdAt: new Date().toISOString(),
    });
    try {
      localStorage.setItem(MATCHES_KEY, JSON.stringify(matches.slice(0, 20)));
    } catch {}
  }

  return { profile: p, coinDelta, xpDelta, titleAdded };
}

export function getLadder(profile) {
  const me = {
    uid: 'local-player',
    displayName: `${profile.displayName} (You)`,
    rating: profile.rating,
    wins: profile.wins,
    losses: profile.losses,
    titles: profile.titles,
    bestStreak: profile.bestStreak,
    maxServeKmh: profile.maxServeKmh,
    isMe: true,
  };
  return [me, ...RIVALS].sort((a, b) => b.rating - a.rating);
}
