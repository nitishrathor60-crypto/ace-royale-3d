import './styles.css';
import {
  COURTS,
  MATCH_FORMATS,
  EVENTS_CATALOG,
  DAILY_CHALLENGES,
  RACKETS,
  OUTFITS,
  CAPS,
  EMOTES,
  SHOT_TYPES,
  getCourt,
} from './data/catalog.js';
import {
  loadProfile,
  updatePlayerName,
  buyShopItem,
  equipShopItem,
  claimDailyChallenge,
  loadMatches,
  recordMatchResult,
  getLadder,
} from './data/localStore.js';
import { InputController } from './game/controls.js';
import { TennisEngine } from './game/engine.js';
import { tennisAudio } from './game/audio.js';
import { P2PMultiplayerClient } from './net/p2pMultiplayer.js';

const $ = (id) => document.getElementById(id);

const state = {
  profile: loadProfile(),
  events: EVENTS_CATALOG,
  daily: DAILY_CHALLENGES,
  selectedCourt: 'melbourne-hard',
  selectedTime: 'day',
  selectedFormat: 'fast4',
  selectedDifficulty: 'normal',
  quality: 'high',
  shopTab: 'racket',
  multi: null,
  lastCallBannerTimer: null,
  toastTimer: null,
};

function getLoadout() {
  const p = state.profile;
  return {
    name: p?.displayName || 'Ace Player',
    racketId: p?.equippedRacket || 'starter',
    outfitId: p?.equippedOutfit || 'ocean-pro',
    capId: p?.equippedCap || 'none',
  };
}

function showToast(msg, ms = 3200) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

function showCall({ text, sub, color = '#f4c95d' }) {
  const el = $('callBanner');
  $('callText').textContent = text;
  $('callText').style.color = color;
  $('callSub').textContent = sub || '';
  el.classList.remove('hidden');
  clearTimeout(state.lastCallBannerTimer);
  state.lastCallBannerTimer = setTimeout(() => el.classList.add('hidden'), 1850);
}

function showFloatEmote(sender, text) {
  const el = $('emoteFloat');
  el.textContent = `${sender}: ${text}`;
  el.classList.remove('hidden');
  clearTimeout(showFloatEmote._t);
  showFloatEmote._t = setTimeout(() => el.classList.add('hidden'), 2200);
}

function updateTopWallet() {
  const p = state.profile;
  $('profileBtn').textContent = p.displayName;
  $('coinCount').textContent = p.coins ?? 0;
  $('eloCount').textContent = p.rating ?? 1200;
}
updateTopWallet();

// Setup input & 3D engine (Pure Slide & Swipe Controls — zero on-screen buttons!)
const input = new InputController();
input.bindSwipeSurface(window, $('swipeTrail'), (shotLabel) => {
  showToast(shotLabel, 650);
});

const btnLand = $('btnEnterLandscape');
if (btnLand) {
  btnLand.onclick = async () => {
    try {
      await document.documentElement.requestFullscreen?.();
      await screen.orientation?.lock?.('landscape');
    } catch {
      showToast('Rotate your phone sideways for Landscape!');
    }
  };
}

const engine = new TennisEngine($('gameCanvas'), input, {
  onMatchStart: ({ mode, court, event }) => {
    $('menuOverlay').classList.add('hidden');
    $('hudOverlay').classList.remove('hidden');
    $('hudTitle').textContent = (event ? event.name : court.name).toUpperCase();
    $('btnEmoteToggle').classList.toggle('hidden', mode !== 'online');
    $('trainingBadge').classList.toggle('hidden', mode !== 'training');
    $('speedRadar').classList.toggle('hidden', mode === 'training');
    closeModal();
  },
  onHudUpdate: (h) => {
    const flip = h.mySide === 1;
    const i0 = flip ? 1 : 0;
    const i1 = flip ? 0 : 1;
    $('sbName0').textContent = h.mySide === 1 ? h.p1Name : h.p0Name;
    $('sbName1').textContent = h.mySide === 1 ? h.p0Name : h.p1Name;
    $('sbSets0').textContent = h.labels.setsWon[i0];
    $('sbSets1').textContent = h.labels.setsWon[i1];
    $('sbGames0').textContent = h.labels.games[i0];
    $('sbGames1').textContent = h.labels.games[i1];
    $('sbPts0').textContent = h.labels.ptLabels[i0];
    $('sbPts1').textContent = h.labels.ptLabels[i1];
    $('srvDot0').classList.toggle('active', h.server === i0);
    $('srvDot1').classList.toggle('active', h.server === i1);
    $('hudClock').textContent = `${h.shotClock}s`;
    $('hudRally').textContent = `RALLY ${h.rallyCount}`;
    const myStam = h.mySide === 1 ? h.stamina1 : h.stamina0;
    $('staminaFill').style.width = `${myStam}%`;
    $('radarKmh').textContent = h.speedKmh || 0;
    $('radarType').textContent = (SHOT_TYPES[h.shotType]?.label || 'READY') + (h.serveFaults > 0 && h.phase === 'serve_ready' ? ' • 2ND' : '');
    $('trainPts').textContent = h.trainingScore;
    $('trainStreak').textContent = h.trainingStreak;

    $('serveMeterBox').classList.toggle('hidden', !h.isMyServe);
    if (h.isMyServe) {
      $('serveNeedle').style.left = `${Math.min(98, Math.max(0, h.serveMeter * 100))}%`;
      const lbl = $('serveMeterBox').querySelector('.serve-label');
      if (lbl) lbl.textContent = h.serveFaults > 0 ? '2ND SERVE — SPACE / K / L' : 'PRESS SPACE / K / L TO SERVE';
    }
  },
  onCall: showCall,
  onToast: showToast,
  onHawkEye: (call) => {
    showCall({
      text: call.isOut ? 'HAWK-EYE: OUT' : 'HAWK-EYE: IN',
      sub: call.reason || 'Electronic Line Call',
      color: call.isOut ? '#ef4444' : '#22c55e',
    });
  },
  onMatchEnd: (summary) => {
    const res = recordMatchResult({ ...summary, meSide: engine.mySide });
    state.profile = res.profile;
    updateTopWallet();
    const rewardNote = `+${res.coinDelta} Coins • +${res.xpDelta} XP${res.titleAdded ? ' • 🏆 TROPHY WON!' : ''}`;
    setTimeout(() => openMatchSummary(summary, rewardNote), 1200);
  },
});

const camModes = ['action', 'broadcast', 'high'];
let camIdx = 0;
$('btnCamMode').onclick = () => {
  camIdx = (camIdx + 1) % camModes.length;
  engine.setCameraMode(camModes[camIdx]);
  showToast(`Camera: ${camModes[camIdx].toUpperCase()}`);
};

// Emotes bar
const emoteBar = $('emoteBar');
EMOTES.forEach((em) => {
  const b = document.createElement('button');
  b.textContent = em;
  b.onclick = () => {
    state.multi?.sendEmote(em);
    emoteBar.classList.add('hidden');
  };
  emoteBar.appendChild(b);
});
$('btnEmoteToggle').onclick = () => emoteBar.classList.toggle('hidden');

$('btnHawkEye').onclick = () => {
  if (!engine.state.lastCall) showToast('No close call yet in this match!');
  else engine.triggerHawkEye();
};

$('btnExitMatch').onclick = () => {
  if (engine.mode === 'online') {
    state.multi?.cancelMatch();
  }
  engine.returnToMenu();
  $('hudOverlay').classList.add('hidden');
  $('menuOverlay').classList.remove('hidden');
  emoteBar.classList.add('hidden');
};

$('profileBtn').onclick = () => openSettings();

// Modal system
function openModal(title, html) {
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = html;
  $('modalBackdrop').classList.remove('hidden');
}
function closeModal() {
  $('modalBackdrop').classList.add('hidden');
}
$('modalClose').onclick = closeModal;
$('modalBackdrop').onclick = (e) => {
  if (e.target === $('modalBackdrop')) closeModal();
};

// --- Quick Play Modal ---
function openQuickPlay(mode = 'solo') {
  const courtOpts = COURTS.map((c) => `<option value="${c.id}" ${c.id === state.selectedCourt ? 'selected' : ''}>${c.name} (${c.badge})</option>`).join('');
  const fmtOpts = MATCH_FORMATS.map((f) => `<option value="${f.id}" ${f.id === state.selectedFormat ? 'selected' : ''}>${f.name} — ${f.desc}</option>`).join('');
  openModal(mode === 'local2p' ? 'LOCAL 2-PLAYER SETUP' : 'PLAY VS AI — SETUP', `
    <div class="form-row">
      <div class="field"><label>STADIUM &amp; SURFACE</label><select id="qpCourt">${courtOpts}</select></div>
      <div class="field"><label>TIME OF DAY</label>
        <select id="qpTime">
          <option value="day" ${state.selectedTime === 'day' ? 'selected' : ''}>Bright Sun (Day)</option>
          <option value="golden" ${state.selectedTime === 'golden' ? 'selected' : ''}>Golden Hour (Sunset)</option>
          <option value="night" ${state.selectedTime === 'night' ? 'selected' : ''}>Stadium Floodlights (Night)</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="field"><label>MATCH FORMAT</label><select id="qpFormat">${fmtOpts}</select></div>
      ${mode === 'local2p' ? `<div class="field"><label>P2 CONTROLS</label><div class="item-meta" style="padding:10px 0">Arrows Move • Enter/Slash Flat • Period Spin • Comma Slice</div></div>` : `
      <div class="field"><label>AI DIFFICULTY</label>
        <select id="qpDiff">
          <option value="rookie" ${state.selectedDifficulty === 'rookie' ? 'selected' : ''}>Rookie</option>
          <option value="normal" ${state.selectedDifficulty === 'normal' ? 'selected' : ''}>Challenger</option>
          <option value="pro" ${state.selectedDifficulty === 'pro' ? 'selected' : ''}>Pro Tour</option>
          <option value="legend" ${state.selectedDifficulty === 'legend' ? 'selected' : ''}>Legend Boss</option>
        </select>
      </div>`}
    </div>
    <button id="qpStartBtn" class="btn btn-gold btn-lg" style="width:100%; margin-top:6px">ENTER THE COURT</button>
  `);
  $('qpCourt').onchange = (e) => {
    const c = getCourt(e.target.value);
    $('qpTime').value = c.defaultTime;
  };
  $('qpStartBtn').onclick = () => {
    state.selectedCourt = $('qpCourt').value;
    state.selectedTime = $('qpTime').value;
    state.selectedFormat = $('qpFormat').value;
    if ($('qpDiff')) state.selectedDifficulty = $('qpDiff').value;
    engine.startMatch({
      mode,
      courtId: state.selectedCourt,
      timeOfDay: state.selectedTime,
      formatId: state.selectedFormat,
      difficulty: state.selectedDifficulty,
      loadout: getLoadout(),
      opponentName: mode === 'local2p' ? 'Player 2' : 'Tour Pro AI',
    });
  };
}

// --- Events Hub Modal ---
function openEvents() {
  const done = state.profile?.completedEvents || [];
  const cards = state.events.map((ev) => {
    const isWon = done.includes(ev.id);
    return `
      <div class="item-card ${isWon ? 'equipped' : ''}">
        <div class="swatch-bar" style="background:${ev.accent || '#f4c95d'}"></div>
        <span class="item-badge">${isWon ? '🏆 CHAMPION' : ev.tag || ev.tier}</span>
        <div class="item-title">${ev.name}</div>
        <div class="item-meta">${ev.city} • ${ev.surface.toUpperCase()} • ${ev.timeOfDay.toUpperCase()}<br/>Boss: ${ev.opponentName} (${ev.opponentStyle})<br/>Prize: <b style="color:#f4c95d">${ev.prizeCoins} Coins</b> • +${ev.xpReward} XP</div>
        <button class="btn ${isWon ? 'btn-glass' : 'btn-gold'}" data-ev="${ev.id}">${isWon ? 'PLAY AGAIN' : 'ENTER EVENT'}</button>
      </div>
    `;
  }).join('');
  openModal('GRAND SLAM & MASTERS EVENTS', `<div class="card-grid">${cards}</div>`);
  document.querySelectorAll('[data-ev]').forEach((btn) => {
    btn.onclick = () => {
      const ev = state.events.find((x) => x.id === btn.dataset.ev);
      if (!ev) return;
      engine.startMatch({
        mode: 'event',
        eventId: ev.id,
        courtId: ev.courtId,
        timeOfDay: ev.timeOfDay,
        formatId: ev.formatId,
        difficulty: ev.difficulty,
        loadout: getLoadout(),
        opponentName: ev.opponentName,
        opponentLoadout: { racketId: ev.difficulty === 'legend' ? 'royal-gold' : 'thunder-pro', outfitId: 'obsidian-gold', capId: 'gold-crown' },
      });
    };
  });
}

// --- Daily Challenges Modal ---
function openDaily() {
  const prog = state.profile?.dailyProgress || {};
  const claims = state.profile?.dailyClaims || [];
  const html = `
    <div class="item-meta">Complete daily court goals to claim bonus Coins &amp; XP!</div>
    <div class="card-grid">
      ${state.daily.map((ch) => {
        const cur = Number(prog[ch.metric] || 0);
        const claimed = claims.includes(ch.id);
        const ready = cur >= ch.goal && !claimed;
        return `
          <div class="item-card ${claimed ? 'equipped' : ''}">
            <span class="item-badge">${claimed ? 'CLAIMED' : `${Math.min(cur, ch.goal)} / ${ch.goal}`}</span>
            <div class="item-title">${ch.title}</div>
            <div class="item-meta">${ch.desc}<br/>Reward: <b style="color:#f4c95d">${ch.rewardCoins} Coins</b></div>
            <button class="btn ${ready ? 'btn-gold' : 'btn-glass'}" ${claimed || !ready ? 'disabled' : ''} data-claim="${ch.id}">
              ${claimed ? 'DONE ✓' : ready ? 'CLAIM REWARD' : 'IN PROGRESS'}
            </button>
          </div>
        `;
      }).join('')}
    </div>
  `;
  openModal('DAILY CHALLENGES', html);
  document.querySelectorAll('[data-claim]').forEach((btn) => {
    btn.onclick = () => {
      try {
        const res = claimDailyChallenge(btn.dataset.claim);
        state.profile = res.profile;
        updateTopWallet();
        showToast(`Claimed +${res.reward} Coins!`);
        openDaily();
      } catch (err) {
        showToast(err.message);
      }
    };
  });
}

// --- Pro Shop Modal ---
function openShop() {
  const p = state.profile;
  const tab = state.shopTab;
  const list = tab === 'racket' ? RACKETS : tab === 'outfit' ? OUTFITS : CAPS;
  const ownedKey = tab === 'racket' ? 'ownedRackets' : tab === 'outfit' ? 'ownedOutfits' : 'ownedCaps';
  const equipKey = tab === 'racket' ? 'equippedRacket' : tab === 'outfit' ? 'equippedOutfit' : 'equippedCap';
  const owned = p[ownedKey] || [list[0].id];
  const equipped = p[equipKey] || list[0].id;

  const html = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px">
      <div class="tabs">
        <button class="tab-btn ${tab === 'racket' ? 'active' : ''}" data-tab="racket">RACKETS</button>
        <button class="tab-btn ${tab === 'outfit' ? 'active' : ''}" data-tab="outfit">OUTFITS</button>
        <button class="tab-btn ${tab === 'cap' ? 'active' : ''}" data-tab="cap">CAPS &amp; VISORS</button>
      </div>
      <div class="pill"><span class="coin-dot"></span> ${p.coins ?? 0} Coins</div>
    </div>
    <div class="card-grid">
      ${list.map((it) => {
        const isOwned = owned.includes(it.id);
        const isEq = equipped === it.id;
        const bar = tab === 'racket' ? `linear-gradient(90deg, ${it.frameColor}, ${it.accentColor})` : tab === 'outfit' ? `linear-gradient(90deg, ${it.jersey}, ${it.shorts})` : it.color;
        const meta = tab === 'racket' ? `PWR ${Math.round(it.power * 100)} • SPIN ${Math.round(it.spin * 100)} • CTRL ${Math.round(it.control * 100)}<br/>${it.desc}` : 'Pro Stadium Look';
        return `
          <div class="item-card ${isEq ? 'equipped' : ''}">
            <div class="swatch-bar" style="background:${bar}"></div>
            <span class="item-badge">${isEq ? 'EQUIPPED' : isOwned ? 'OWNED' : `${it.price} COINS`}</span>
            <div class="item-title">${it.name}</div>
            <div class="item-meta">${meta}</div>
            <button class="btn ${isEq ? 'btn-glass' : isOwned ? 'btn-primary' : 'btn-gold'}" ${isEq ? 'disabled' : ''} data-shop-id="${it.id}" data-owned="${isOwned}">
              ${isEq ? 'ACTIVE' : isOwned ? 'EQUIP' : `BUY (${it.price})`}
            </button>
          </div>
        `;
      }).join('')}
    </div>
  `;
  openModal('PRO SHOP & CUSTOMIZATION', html);

  document.querySelectorAll('[data-tab]').forEach((b) => {
    b.onclick = () => { state.shopTab = b.dataset.tab; openShop(); };
  });
  document.querySelectorAll('[data-shop-id]').forEach((b) => {
    b.onclick = () => {
      try {
        const isOwned = b.dataset.owned === 'true';
        state.profile = isOwned
          ? equipShopItem(tab, b.dataset.shopId)
          : buyShopItem(tab, b.dataset.shopId);
        updateTopWallet();
        showToast(isOwned ? 'Gear equipped!' : 'Purchased & equipped!');
        openShop();
      } catch (err) {
        showToast(err.message);
      }
    };
  });
}

// --- Direct P2P Online Multiplayer (Zero Server / Zero Card!) ---
function getMultiClient() {
  if (!state.multi) {
    state.multi = new P2PMultiplayerClient({
      onMessage: (msg) => {
        if (msg.type === 'room_created') {
          const inviteUrl = `${location.origin}${location.pathname}?room=${msg.code}`;
          const waUrl = `https://wa.me/?text=${encodeURIComponent(`Join my live 3D tennis match on Ace Royale 3D! Room Code: ${msg.code}\n${inviteUrl}`)}`;
          openModal('WAITING FOR FRIEND TO JOIN', `
            <div class="item-meta" style="text-align:center">Share this code or invite link — match starts automatically when your friend joins!</div>
            <div class="room-code-big">${msg.code}</div>
            <div style="display:flex; gap:10px; flex-wrap:wrap">
              <button id="copyInviteBtn" class="btn btn-gold" style="flex:1">COPY INVITE LINK</button>
              <a class="btn btn-primary" style="flex:1; text-align:center; text-decoration:none" href="${waUrl}" target="_blank" rel="noopener noreferrer">SHARE ON WHATSAPP</a>
            </div>
            <button id="cancelWaitBtn" class="btn btn-danger">CANCEL ROOM</button>
          `);
          $('copyInviteBtn').onclick = async () => {
            try {
              await navigator.clipboard.writeText(inviteUrl);
              showToast('Invite link copied!');
            } catch {
              showToast(`Code: ${msg.code}`);
            }
          };
          $('cancelWaitBtn').onclick = () => { state.multi.cancelMatch(); closeModal(); };
        } else if (msg.type === 'match_start') {
          const p0 = msg.players[0];
          const p1 = msg.players[1];
          engine.startMatch({
            mode: 'online',
            mySide: msg.side,
            courtId: msg.courtId,
            timeOfDay: msg.timeOfDay,
            formatId: msg.formatId,
            loadout: { ...p0.loadout, name: p0.name },
            opponentLoadout: { ...p1.loadout },
            opponentName: p1.name,
            onlineNet: state.multi,
          });
          showToast(`Online Match Live! Room ${msg.code}`);
        } else if (msg.type === 'state') {
          engine.applyOnlineSnapshot(msg);
        } else if (msg.type === 'sfx') {
          engine.handleSoundEvent(msg.evt, msg.payload || {});
        } else if (msg.type === 'emote') {
          showFloatEmote(msg.name || 'Friend', msg.text);
        } else if (msg.type === 'opponent_left') {
          showToast(msg.message || 'Opponent left the match.');
          engine.returnToMenu();
          $('hudOverlay').classList.add('hidden');
          $('menuOverlay').classList.remove('hidden');
        } else if (msg.type === 'error') {
          showToast(msg.message || 'Connection error');
        }
      },
    });
  }
  return state.multi;
}

function openOnlineLobby(prefillCode = '') {
  const courtOpts = COURTS.map((c) => `<option value="${c.id}" ${c.id === state.selectedCourt ? 'selected' : ''}>${c.name}</option>`).join('');
  const fmtOpts = MATCH_FORMATS.map((f) => `<option value="${f.id}" ${f.id === state.selectedFormat ? 'selected' : ''}>${f.name}</option>`).join('');
  openModal('ONLINE MULTIPLAYER (LIVE 1v1)', `
    <div class="item-meta">Play your friends live across phones or laptops — 100% free, no sign-in needed! Create a room code &amp; share the WhatsApp invite link.</div>
    <div class="form-row">
      <div class="field"><label>COURT</label><select id="mpCourt">${courtOpts}</select></div>
      <div class="field"><label>TIME OF DAY</label>
        <select id="mpTime">
          <option value="day">Bright Sun (Day)</option>
          <option value="golden">Golden Hour</option>
          <option value="night" selected>Night Floodlights</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="field"><label>FORMAT</label><select id="mpFormat">${fmtOpts}</select></div>
      <div class="field"><label>CREATE NEW ROOM</label><button id="mpCreateBtn" class="btn btn-gold btn-lg" style="width:100%">CREATE ROOM</button></div>
    </div>
    <div style="border-top:1px solid var(--border); padding-top:14px; display:flex; gap:10px; flex-wrap:wrap">
      <input id="mpJoinCode" value="${prefillCode}" placeholder="ENTER 6-LETTER CODE" style="flex:1; min-width:170px; text-transform:uppercase; padding:10px 14px; border-radius:10px; border:1px solid var(--border); background:rgba(255,255,255,0.08); color:#fff; font-weight:800; letter-spacing:0.15em" maxlength="6" />
      <button id="mpJoinBtn" class="btn btn-primary btn-lg">JOIN ROOM</button>
    </div>
  `);
  $('mpCreateBtn').onclick = () => {
    showToast('Creating room…');
    getMultiClient().createRoom({
      courtId: $('mpCourt').value,
      timeOfDay: $('mpTime').value,
      formatId: $('mpFormat').value,
      loadout: getLoadout(),
    });
  };
  $('mpJoinBtn').onclick = () => {
    const code = $('mpJoinCode').value.trim().toUpperCase();
    if (code.length < 4) { showToast('Enter a valid room code!'); return; }
    showToast(`Joining room ${code}…`);
    getMultiClient().joinRoom(code, getLoadout());
  };
}

// --- Leaderboard & Match History Modal ---
function openLeaderboard() {
  const ladder = getLadder(state.profile);
  const matches = loadMatches();
  const rows = ladder.map((r, i) => `
    <tr class="${r.isMe ? 'me' : ''}">
      <td>#${i + 1}</td>
      <td>${r.displayName}</td>
      <td style="color:#f4c95d; font-weight:800">${r.rating}</td>
      <td>${r.wins}-${r.losses}</td>
      <td>${r.titles || 0}</td>
      <td>${r.maxServeKmh || 0} km/h</td>
    </tr>
  `).join('');

  const hist = matches.length
    ? matches.slice(0, 8).map((m) => `
      <tr>
        <td>${(m.mode || '').toUpperCase()}</td>
        <td>${m.p1Name} vs ${m.p2Name}</td>
        <td>${m.scoreText || '—'}</td>
        <td style="color:${m.won ? '#22c55e' : '#ef4444'}; font-weight:800">${m.won ? 'WIN' : 'LOSS'}</td>
      </tr>
    `).join('')
    : `<tr><td colspan="4" style="color:#94a3b8; text-align:center">Play your first match to record history!</td></tr>`;

  openModal('WORLD LADDER & HISTORY', `
    <div style="font-size:11px; letter-spacing:0.14em; color:#f4c95d; font-weight:800">TOUR RANKINGS</div>
    <table class="table">
      <thead><tr><th>RANK</th><th>PLAYER</th><th>ELO</th><th>W-L</th><th>TITLES</th><th>MAX SERVE</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div style="font-size:11px; letter-spacing:0.14em; color:#f4c95d; font-weight:800; margin-top:8px">RECENT MATCHES</div>
    <table class="table">
      <thead><tr><th>MODE</th><th>MATCH</th><th>SCORE</th><th>RESULT</th></tr></thead>
      <tbody>${hist}</tbody>
    </table>
  `);
}

// --- Settings Modal ---
function openSettings() {
  openModal('PLAYER, STADIUM & AUDIO', `
    <div class="field"><label>YOUR PLAYER NAME</label>
      <div style="display:flex; gap:8px">
        <input id="setDispName" value="${state.profile.displayName || ''}" maxlength="22" />
        <button id="saveNameBtn" class="btn btn-gold">SAVE</button>
      </div>
    </div>
    <div class="form-row">
      <div class="field"><label>GRAPHICS QUALITY</label>
        <select id="setQuality">
          <option value="low" ${state.quality === 'low' ? 'selected' : ''}>Low (Battery Saver)</option>
          <option value="medium" ${state.quality === 'medium' ? 'selected' : ''}>Medium</option>
          <option value="high" ${state.quality === 'high' ? 'selected' : ''}>High (Recommended)</option>
          <option value="ultra" ${state.quality === 'ultra' ? 'selected' : ''}>Ultra (Max Shadows)</option>
        </select>
      </div>
      <div class="field"><label>MENU STADIUM PREVIEW</label>
        <select id="setPreviewTime">
          <option value="day" ${state.selectedTime === 'day' ? 'selected' : ''}>Daytime Sun</option>
          <option value="golden" ${state.selectedTime === 'golden' ? 'selected' : ''}>Golden Hour</option>
          <option value="night" ${state.selectedTime === 'night' ? 'selected' : ''}>Night Floodlights</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <button id="toggleSfxBtn" class="btn ${tennisAudio.enabled ? 'btn-primary' : 'btn-glass'}">Sound Effects: ${tennisAudio.enabled ? 'ON' : 'OFF'}</button>
      <button id="toggleVoiceBtn" class="btn ${tennisAudio.speechEnabled ? 'btn-primary' : 'btn-glass'}">Umpire Calls: ${tennisAudio.speechEnabled ? 'ON' : 'OFF'}</button>
    </div>
  `);
  $('saveNameBtn').onclick = () => {
    try {
      state.profile = updatePlayerName($('setDispName').value);
      updateTopWallet();
      showToast('Player name updated!');
    } catch (err) { showToast(err.message); }
  };
  $('setQuality').onchange = (e) => {
    state.quality = e.target.value;
    engine.setQuality(state.quality);
    showToast(`Graphics set to ${state.quality.toUpperCase()}`);
  };
  $('setPreviewTime').onchange = (e) => {
    state.selectedTime = e.target.value;
    engine.setEnvironment(engine.currentCourt.id, state.selectedTime);
  };
  $('toggleSfxBtn').onclick = () => { tennisAudio.enabled = !tennisAudio.enabled; openSettings(); };
  $('toggleVoiceBtn').onclick = () => { tennisAudio.speechEnabled = !tennisAudio.speechEnabled; openSettings(); };
}

// --- Post-Match Summary Modal with Shot Heatmap ---
function openMatchSummary(summary, rewardNote) {
  const meIdx = summary.mode === 'online' ? engine.mySide : 0;
  const st = summary.stats?.[meIdx] || {};
  const fsPct = st.firstServesTotal ? Math.round((st.firstServesIn / st.firstServesTotal) * 100) : 0;
  openModal(summary.won ? '🏆 VICTORY!' : 'MATCH COMPLETE', `
    <div style="text-align:center">
      <div style="font-family:Oswald,sans-serif; font-size:32px; color:${summary.won ? '#f4c95d' : '#e2e8f0'}">${summary.players[0]} vs ${summary.players[1]}</div>
      <div style="font-size:18px; font-weight:800; margin-top:4px">${summary.scoreText}</div>
      ${rewardNote ? `<div class="item-badge" style="margin:10px auto 0; font-size:12px">${rewardNote}</div>` : ''}
    </div>
    <div class="stats-grid">
      <div class="stat-box"><div class="stat-val">${st.aces || 0}</div><div class="stat-lbl">ACES</div></div>
      <div class="stat-box"><div class="stat-val">${st.winners || 0}</div><div class="stat-lbl">WINNERS</div></div>
      <div class="stat-box"><div class="stat-val">${fsPct}%</div><div class="stat-lbl">1ST SERVE</div></div>
      <div class="stat-box"><div class="stat-val">${st.maxServeKmh || 0}</div><div class="stat-lbl">MAX KM/H</div></div>
      <div class="stat-box"><div class="stat-val">${summary.longestRally || 0}</div><div class="stat-lbl">LONG RALLY</div></div>
      <div class="stat-box"><div class="stat-val">${st.unforcedErrors || 0}</div><div class="stat-lbl">ERRORS</div></div>
    </div>
    <canvas id="heatmapCanvas" class="heatmap-canvas" width="240" height="280"></canvas>
    <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap">
      ${summary.mode === 'online' ? `<button id="sumRematch" class="btn btn-gold btn-lg">REMATCH</button>` : `<button id="sumAgain" class="btn btn-gold btn-lg">PLAY AGAIN</button>`}
      <button id="sumMenu" class="btn btn-glass btn-lg">MAIN MENU</button>
    </div>
  `);

  drawHeatmap($('heatmapCanvas'), summary.heatmap || [], engine.currentCourt);

  if ($('sumAgain')) {
    $('sumAgain').onclick = () => {
      closeModal();
      engine.startMatch({
        mode: summary.mode,
        eventId: summary.eventId || null,
        courtId: summary.courtId,
        timeOfDay: engine.timeOfDay,
        formatId: summary.formatId,
        difficulty: state.selectedDifficulty,
        loadout: getLoadout(),
        opponentName: summary.players[1],
      });
    };
  }
  if ($('sumRematch')) {
    $('sumRematch').onclick = () => {
      state.multi?.sendRematch();
      showToast('Rematch requested!');
      closeModal();
    };
  }
  $('sumMenu').onclick = () => {
    closeModal();
    if (engine.mode === 'online') state.multi?.cancelMatch();
    engine.returnToMenu();
    $('hudOverlay').classList.add('hidden');
    $('menuOverlay').classList.remove('hidden');
  };
}

function drawHeatmap(canvas, pts, court) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = court.outColor;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = court.inColor;
  ctx.fillRect(30, 24, w - 60, h - 48);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 24, w - 60, h - 48);
  ctx.beginPath();
  ctx.moveTo(30, h / 2);
  ctx.lineTo(w - 30, h / 2);
  ctx.stroke();

  pts.forEach((p) => {
    const px = w / 2 + (p.x / 5.5) * (w / 2 - 20);
    const py = h / 2 + (p.z / 12.5) * (h / 2 - 20);
    ctx.fillStyle = p.kind === 'out' ? 'rgba(239,68,68,0.85)' : 'rgba(244,201,93,0.88)';
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
  });
}

// Wire Menu buttons
$('btnQuickPlay').onclick = () => openQuickPlay('solo');
$('btnLocal2P').onclick = () => openQuickPlay('local2p');
$('btnOnline').onclick = () => openOnlineLobby();
$('btnEvents').onclick = () => openEvents();
$('btnTraining').onclick = () => {
  engine.startMatch({
    mode: 'training',
    courtId: 'melbourne-hard',
    timeOfDay: 'day',
    formatId: 'supertb10',
    difficulty: 'rookie',
    loadout: getLoadout(),
    opponentName: 'Ball Machine AI',
  });
};

document.querySelectorAll('[data-open]').forEach((btn) => {
  btn.onclick = () => {
    const t = btn.dataset.open;
    if (t === 'shop') openShop();
    else if (t === 'daily') openDaily();
    else if (t === 'leaderboard') openLeaderboard();
    else if (t === 'settings') openSettings();
  };
});

// Auto-open Online Multiplayer Join modal if opened with ?room=CODE invite link
const urlRoom = new URLSearchParams(window.location.search).get('room');
if (urlRoom) {
  openOnlineLobby(urlRoom.toUpperCase());
}
