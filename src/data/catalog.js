export const COURTS = [
  {
    id: 'melbourne-hard',
    name: 'Melbourne Arena',
    city: 'Melbourne',
    surface: 'hard',
    inColor: '#1a6bb8',
    outColor: '#2580cc',
    apronColor: '#14528a',
    lineColor: '#f8fafc',
    bounceRestitution: 0.78,
    surfaceFriction: 0.24,
    speedMultiplier: 1.0,
    dustColor: '#9fd0ff',
    defaultTime: 'day',
    badge: 'HARD',
  },
  {
    id: 'paris-clay',
    name: 'Court Philippe',
    city: 'Paris',
    surface: 'clay',
    inColor: '#c45b33',
    outColor: '#b34d28',
    apronColor: '#993f20',
    lineColor: '#f7f3ee',
    bounceRestitution: 0.73,
    surfaceFriction: 0.44,
    speedMultiplier: 0.87,
    dustColor: '#e27d4e',
    defaultTime: 'golden',
    badge: 'CLAY',
  },
  {
    id: 'london-grass',
    name: 'Centre Court',
    city: 'London',
    surface: 'grass',
    inColor: '#2f7a3e',
    outColor: '#256131',
    apronColor: '#1e4f28',
    lineColor: '#fafaf9',
    bounceRestitution: 0.66,
    surfaceFriction: 0.17,
    speedMultiplier: 1.12,
    dustColor: '#6fbf67',
    defaultTime: 'day',
    badge: 'GRASS',
  },
  {
    id: 'nyc-night',
    name: 'Queens Stadium',
    city: 'New York',
    surface: 'hard',
    inColor: '#254a8a',
    outColor: '#1e6e58',
    apronColor: '#175444',
    lineColor: '#ffffff',
    bounceRestitution: 0.8,
    surfaceFriction: 0.22,
    speedMultiplier: 1.05,
    dustColor: '#7ed5ff',
    defaultTime: 'night',
    badge: 'HARD • NIGHT',
  },
  {
    id: 'bengaluru-masters',
    name: 'Cubbon Arena',
    city: 'Bengaluru',
    surface: 'hard',
    inColor: '#1f6e78',
    outColor: '#1a4f5c',
    apronColor: '#143b45',
    lineColor: '#f8fafc',
    bounceRestitution: 0.79,
    surfaceFriction: 0.23,
    speedMultiplier: 1.03,
    dustColor: '#58e1d7',
    defaultTime: 'night',
    badge: 'MASTERS',
  },
  {
    id: 'legends-gold',
    name: 'Royale Dome',
    city: 'World Finals',
    surface: 'hard',
    inColor: '#182436',
    outColor: '#2a3441',
    apronColor: '#141a22',
    lineColor: '#f4c95d',
    bounceRestitution: 0.82,
    surfaceFriction: 0.2,
    speedMultiplier: 1.08,
    dustColor: '#f4c95d',
    defaultTime: 'night',
    badge: 'FINALS',
  },
];

export const MATCH_FORMATS = [
  { id: 'tb7', name: 'Tie-Break 7', desc: 'First to 7 pts (win by 2)', mode: 'tiebreak', targetPts: 7, gamesToWinSet: 4, setsToWin: 1, noAd: false },
  { id: 'supertb10', name: 'Super TB 10', desc: 'First to 10 pts (win by 2)', mode: 'tiebreak', targetPts: 10, gamesToWinSet: 4, setsToWin: 1, noAd: false },
  { id: 'fast4', name: 'Fast4 Set', desc: '1 Set • First to 4 games • No-Ad', mode: 'set', targetPts: 7, gamesToWinSet: 4, setsToWin: 1, noAd: true },
  { id: 'pro1', name: 'Classic Set', desc: '1 Set • First to 6 games', mode: 'set', targetPts: 7, gamesToWinSet: 6, setsToWin: 1, noAd: false },
  { id: 'bo3', name: 'Grand Slam Bo3', desc: 'Best of 3 Sets • First to 4 games', mode: 'set', targetPts: 7, gamesToWinSet: 4, setsToWin: 2, noAd: false },
];

export const EVENTS_CATALOG = [
  {
    id: 'ao-slam',
    name: 'Melbourne Grand Slam',
    city: 'Melbourne',
    tier: 'GRAND SLAM',
    surface: 'hard',
    courtId: 'melbourne-hard',
    timeOfDay: 'day',
    formatId: 'fast4',
    difficulty: 'pro',
    opponentName: 'L. Vance',
    opponentStyle: 'Big Server',
    prizeCoins: 450,
    xpReward: 180,
    accent: '#2f95ff',
    active: true,
    tag: 'LIVE SEASON',
  },
  {
    id: 'paris-clay-cup',
    name: 'Paris Clay Classic',
    city: 'Paris',
    tier: 'GRAND SLAM',
    surface: 'clay',
    courtId: 'paris-clay',
    timeOfDay: 'golden',
    formatId: 'fast4',
    difficulty: 'pro',
    opponentName: 'R. Morales',
    opponentStyle: 'Clay Baseliner',
    prizeCoins: 550,
    xpReward: 220,
    accent: '#ea6c3c',
    active: true,
    tag: 'GOLDEN HOUR',
  },
  {
    id: 'london-grass-open',
    name: 'London Grass Open',
    city: 'London',
    tier: 'GRAND SLAM',
    surface: 'grass',
    courtId: 'london-grass',
    timeOfDay: 'day',
    formatId: 'fast4',
    difficulty: 'legend',
    opponentName: 'A. Mercer',
    opponentStyle: 'Serve & Volley',
    prizeCoins: 650,
    xpReward: 260,
    accent: '#37b85e',
    active: true,
    tag: 'CHAMPIONSHIP',
  },
  {
    id: 'nyc-night-slam',
    name: 'NYC Night Showdown',
    city: 'New York',
    tier: 'GRAND SLAM',
    surface: 'hard',
    courtId: 'nyc-night',
    timeOfDay: 'night',
    formatId: 'supertb10',
    difficulty: 'pro',
    opponentName: 'K. Takahashi',
    opponentStyle: 'Counter-Puncher',
    prizeCoins: 500,
    xpReward: 210,
    accent: '#4f7cff',
    active: true,
    tag: 'NIGHT SESSION',
  },
  {
    id: 'bengaluru-1000',
    name: 'India Masters 1000',
    city: 'Bengaluru',
    tier: 'MASTERS 1000',
    surface: 'hard',
    courtId: 'bengaluru-masters',
    timeOfDay: 'night',
    formatId: 'tb7',
    difficulty: 'normal',
    opponentName: 'R. Mehta',
    opponentStyle: 'All-Courter',
    prizeCoins: 350,
    xpReward: 150,
    accent: '#1fd6cb',
    active: true,
    tag: 'FEATURED',
  },
  {
    id: 'royale-finals',
    name: 'Ace Royale Finals',
    city: 'World Finals',
    tier: 'WORLD FINALS',
    surface: 'hard',
    courtId: 'legends-gold',
    timeOfDay: 'night',
    formatId: 'bo3',
    difficulty: 'legend',
    opponentName: 'V. Novak',
    opponentStyle: 'Legend Boss',
    prizeCoins: 1000,
    xpReward: 420,
    accent: '#f4c95d',
    active: true,
    tag: 'BOSS EVENT',
  },
];

export const DAILY_CHALLENGES = [
  { id: 'daily-first-win', title: 'Court Starter', desc: 'Win 1 match in any mode', goal: 1, metric: 'wins', rewardCoins: 120 },
  { id: 'daily-aces-3', title: 'Ace Machine', desc: 'Hit 2 Aces in a match', goal: 2, metric: 'aces', rewardCoins: 160 },
  { id: 'daily-clay-win', title: 'King of Clay', desc: 'Win a match on Paris Clay', goal: 1, metric: 'clayWin', rewardCoins: 180 },
  { id: 'daily-rally-8', title: 'Iron Wall', desc: 'Reach an 8-shot rally', goal: 8, metric: 'rally', rewardCoins: 150 },
];

export const RACKETS = [
  { id: 'starter', name: 'Tour Classic', price: 0, frameColor: '#d9e2ec', accentColor: '#2563eb', power: 1.0, spin: 1.0, control: 1.0, desc: 'Balanced entry frame' },
  { id: 'carbon-x', name: 'Carbon X9', price: 250, frameColor: '#1f2937', accentColor: '#22d3ee', power: 1.05, spin: 1.04, control: 1.02, desc: 'Crisp carbon response' },
  { id: 'clay-master', name: 'Terra Spin Pro', price: 450, frameColor: '#7c2d12', accentColor: '#f97316', power: 1.04, spin: 1.14, control: 1.05, desc: 'Heavy topspin bite' },
  { id: 'grass-viper', name: 'Viper Blade', price: 650, frameColor: '#14532d', accentColor: '#4ade80', power: 1.1, spin: 1.06, control: 1.08, desc: 'Fast serve & net snap' },
  { id: 'thunder-pro', name: 'Thunder 300', price: 900, frameColor: '#1e3a8a', accentColor: '#facc15', power: 1.15, spin: 1.08, control: 1.06, desc: 'Rocket baseline power' },
  { id: 'aero-ti', name: 'Titanium Aero', price: 1200, frameColor: '#334155', accentColor: '#e879f9', power: 1.14, spin: 1.16, control: 1.12, desc: 'Tour-level precision' },
  { id: 'royal-gold', name: 'Royale Sovereign', price: 1800, frameColor: '#111827', accentColor: '#f4c95d', power: 1.18, spin: 1.18, control: 1.16, desc: 'Championship flagship' },
];

export const OUTFITS = [
  { id: 'ocean-pro', name: 'Ocean Striker', price: 0, jersey: '#0ea5e9', shorts: '#0f172a', accent: '#ffffff', skin: '#e6b89c' },
  { id: 'crimson-ace', name: 'Crimson Ace', price: 180, jersey: '#dc2626', shorts: '#18181b', accent: '#fef08a', skin: '#d49a73' },
  { id: 'royal-white', name: 'Wimbledon White', price: 260, jersey: '#f8fafc', shorts: '#e2e8f0', accent: '#16a34a', skin: '#ecc6a8' },
  { id: 'neon-volt', name: 'Night Volt', price: 380, jersey: '#a3e635', shorts: '#111827', accent: '#22d3ee', skin: '#8d5d3f' },
  { id: 'saffron-india', name: 'India Blaze', price: 450, jersey: '#f97316', shorts: '#1e3a8a', accent: '#22c55e', skin: '#b97e57' },
  { id: 'obsidian-gold', name: 'Royale Gold', price: 750, jersey: '#111827', shorts: '#1f2937', accent: '#f4c95d', skin: '#d9a47e' },
];

export const CAPS = [
  { id: 'none', name: 'No Cap', price: 0, color: '#111827', style: 'hair' },
  { id: 'white-visor', name: 'Classic Visor', price: 120, color: '#f8fafc', style: 'cap' },
  { id: 'navy-cap', name: 'Midnight Cap', price: 180, color: '#1e3a8a', style: 'cap' },
  { id: 'clay-band', name: 'Terracotta Band', price: 220, color: '#ea580c', style: 'band' },
  { id: 'gold-crown', name: 'Gold Tour Cap', price: 420, color: '#f4c95d', style: 'cap' },
];

export const AI_PRESETS = {
  rookie: { name: 'Rookie', moveSpeed: 6.2, reactionDelay: 0.24, errorChance: 0.24, powerScale: 0.84, aimSpread: 1.75 },
  normal: { name: 'Challenger', moveSpeed: 7.4, reactionDelay: 0.16, errorChance: 0.14, powerScale: 0.94, aimSpread: 1.25 },
  pro: { name: 'Pro Tour', moveSpeed: 8.5, reactionDelay: 0.11, errorChance: 0.08, powerScale: 1.03, aimSpread: 0.8 },
  legend: { name: 'Legend', moveSpeed: 9.5, reactionDelay: 0.07, errorChance: 0.04, powerScale: 1.1, aimSpread: 0.5 },
};

export const SHOT_TYPES = {
  flat: { label: 'FLAT', color: '#f4c95d', speed: 29.5, arcY: 0.14, topspin: 18, netClear: 1.45, stamina: 5 },
  topspin: { label: 'TOPSPIN', color: '#ff6b35', speed: 27.5, arcY: 0.22, topspin: 58, netClear: 2.15, stamina: 6 },
  slice: { label: 'SLICE', color: '#38bdf8', speed: 23.0, arcY: 0.21, topspin: -36, netClear: 1.7, stamina: 4 },
  lob: { label: 'LOB', color: '#4ade80', speed: 17.5, arcY: 0.62, topspin: 22, netClear: 5.4, stamina: 7 },
  drop: { label: 'DROP', color: '#c084fc', speed: 13.5, arcY: 0.34, topspin: -42, netClear: 1.55, stamina: 5 },
  smash: { label: 'SMASH', color: '#fb7185', speed: 35.5, arcY: -0.05, topspin: 25, netClear: 1.25, stamina: 8 },
};

export const EMOTES = ['🔥', '👏', 'Nice!', 'ACE!', '😮', 'Let’s Go!'];

export function getCourt(id) {
  return COURTS.find((c) => c.id === id) || COURTS[0];
}
export function getFormat(id) {
  return MATCH_FORMATS.find((f) => f.id === id) || MATCH_FORMATS[2];
}
export function getRacket(id) {
  return RACKETS.find((r) => r.id === id) || RACKETS[0];
}
export function getOutfit(id) {
  return OUTFITS.find((o) => o.id === id) || OUTFITS[0];
}
export function getCap(id) {
  return CAPS.find((c) => c.id === id) || CAPS[0];
}
export function getEvent(id) {
  return EVENTS_CATALOG.find((e) => e.id === id) || null;
}
