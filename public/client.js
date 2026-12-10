'use strict';

(function () {
  const AIM_SEND_INTERVAL_MS = 33; // ~30 Hz cap for mouse aim updates
  const AIM_EPSILON = 0.004;
  const MAX_SNAPSHOTS = 16;
  const MIN_INTERP_DELAY_MS = 28;
  const MAX_INTERP_DELAY_MS = 85;
  const MAX_EXTRAPOLATION_SEC = 0.045;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // DOM Elements
  const canvas = document.getElementById('game-canvas');
  const hud = document.getElementById('hud');
  const hudRoleBadge = document.getElementById('hud-role-badge');
  const hudHpBlock = document.getElementById('hud-hp-block');
  const hudHpBars = document.getElementById('hud-hp-bars');
  const hudDashBlock = document.getElementById('hud-dash-block');
  const hudDashFill = document.getElementById('hud-dash-fill');
  const hudPowerups = document.getElementById('hud-powerups');
  const hudScoreLeft = document.getElementById('hud-score-left');
  const hudScoreRight = document.getElementById('hud-score-right');
  const hudEnemyHp = document.getElementById('hud-enemy-hp');
  const hudPerf = document.getElementById('hud-perf');
  const btnHudGfx = document.getElementById('btn-hud-gfx');
  const btnHudMute = document.getElementById('btn-hud-mute');
  const btnHudFullscreen = document.getElementById('btn-hud-fullscreen');
  const btnHudLobby = document.getElementById('btn-hud-lobby');

  const calibrationBar = document.getElementById('calibration-bar');
  const calibBezelSlider = document.getElementById('calib-bezel-slider');
  const calibBezelValue = document.getElementById('calib-bezel-value');
  const btnCalibFullscreen = document.getElementById('btn-calib-fullscreen');
  const btnCalibStart = document.getElementById('btn-calib-start');
  const btnCalibLobby = document.getElementById('btn-calib-lobby');

  const lobbyOverlay = document.getElementById('lobby-overlay');
  const connStatus = document.getElementById('conn-status');
  const btnLobbyMute = document.getElementById('btn-lobby-mute');
  const lanUrlEl = document.getElementById('lan-url');
  const btnCopyUrl = document.getElementById('btn-copy-url');
  const btnSideLeft = document.getElementById('btn-side-left');
  const btnSideRight = document.getElementById('btn-side-right');
  const statusSideLeft = document.getElementById('status-side-left');
  const statusSideRight = document.getElementById('status-side-right');
  const bezelSlider = document.getElementById('bezel-slider');
  const bezelValue = document.getElementById('bezel-value');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnCalibrate = document.getElementById('btn-calibrate');
  const btnStartMatch = document.getElementById('btn-start-match');
  const btnResumeGame = document.getElementById('btn-resume-game');

  const roundOverOverlay = document.getElementById('round-over-overlay');
  const roundSublabel = document.getElementById('round-sublabel');
  const roundWinnerTitle = document.getElementById('round-winner-title');
  const roundScoreLeft = document.getElementById('round-score-left');
  const roundScoreRight = document.getElementById('round-score-right');
  const btnRematch = document.getElementById('btn-rematch');
  const btnNewMatch = document.getElementById('btn-new-match');
  const btnRoundLobby = document.getElementById('btn-round-lobby');

  const toastEl = document.getElementById('toast');

  const renderer = new window.CrossScreenRenderer(canvas);
  const audio = window.GameAudio;

  // Client state
  let ws = null;
  let reconnectDelay = 600;
  let reconnectTimer = null;
  let toastTimer = null;

  let mySide = null;
  let preferredSide = null;
  let activeCameraSide = null;
  let takenSides = { left: false, right: false };
  let phase = 'lobby';
  let bezelGap = 0.06;
  let scores = { left: 0, right: 0 };
  let manualLobbyOpen = false;

  // Adaptive jitter-buffered snapshot interpolation
  // Each entry: { time: serverTimeMs, recvAt: localPerfMs, state }
  const snapshots = [];
  let clockOffsetMs = null; // serverTime - localPerfNow
  let interpDelayMs = 36;
  let lastArrivalAt = 0;
  let smoothedJitterMs = 4;
  let lastFrameAt = performance.now();

  // Perf metrics (updated twice per second)
  let frameCount = 0;
  let packetCount = 0;
  let lastPerfSampleAt = performance.now();
  let lowFpsStreak = 0;
  let lowGfxMode = false;
  try {
    lowGfxMode = window.localStorage.getItem('csd_low_gfx') === '1';
  } catch {
    lowGfxMode = false;
  }

  function applyGfxMode(enabled, persist = true) {
    lowGfxMode = Boolean(enabled);
    if (persist) {
      try {
        window.localStorage.setItem('csd_low_gfx', lowGfxMode ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
    }
    if (window.SpaceParallax && window.SpaceParallax.setLowPowerMode) {
      window.SpaceParallax.setLowPowerMode(lowGfxMode);
    }
    if (renderer.setLowPowerMode) {
      renderer.setLowPowerMode(lowGfxMode);
    }
    if (btnHudGfx) {
      btnHudGfx.textContent = lowGfxMode ? '3D LOW' : '3D ON';
    }
  }

  // Cached HUD values to avoid 60 Hz DOM thrashing
  const hudCache = {
    scoreLeft: null,
    scoreRight: null,
    hp: null,
    maxHp: null,
    sideClass: null,
    dashPct: null,
    powerupKey: null,
    enemyHpText: null,
    hudHiddenForCalib: null
  };

  // Input tracking (delta-only sending to prevent Wi-Fi congestion)
  const keyState = {
    up: false,
    down: false,
    left: false,
    right: false,
    shoot: false,
    dash: false
  };
  const mouseState = {
    shoot: false,
    dash: false
  };
  let aimY = null;
  let lastSentAimY = null;
  let lastAimSentAt = 0;
  let aimDirty = false;

  function getViewSide() {
    return mySide || preferredSide || 'left';
  }

  function getCameraSide(state) {
    const ownSide = getViewSide();
    if (phase !== 'playing' || !mySide || !state || !state.players) {
      activeCameraSide = ownSide;
      return ownSide;
    }
    const me = state.players[mySide];
    if (!me || !me.alive) {
      activeCameraSide = ownSide;
      return ownSide;
    }

    const gap = typeof state.bezelGap === 'number' ? state.bezelGap : bezelGap;
    if (activeCameraSide === null) {
      activeCameraSide = me.x > 1.0 + gap * 0.5 ? 'right' : 'left';
    } else if (activeCameraSide === 'left' && me.x > 1.0 + gap * 0.65) {
      activeCameraSide = 'right';
    } else if (activeCameraSide === 'right' && me.x < 1.0 + gap * 0.35) {
      activeCameraSide = 'left';
    }
    return activeCameraSide;
  }

  function showToast(message, isInfo = false) {
    toastEl.textContent = message;
    toastEl.classList.toggle('is-info', isInfo);
    toastEl.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 3000);
  }

  function sendMessage(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function buildCombinedKeys() {
    return {
      up: keyState.up,
      down: keyState.down,
      left: keyState.left,
      right: keyState.right,
      shoot: keyState.shoot || mouseState.shoot,
      dash: keyState.dash || mouseState.dash
    };
  }

  function sendInputNow() {
    if (!mySide || phase !== 'playing') return;
    lastSentAimY = aimY;
    lastAimSentAt = performance.now();
    aimDirty = false;
    sendMessage({
      type: 'input',
      keys: buildCombinedKeys(),
      aimY
    });
  }

  function resetLocalInputs() {
    keyState.up = false;
    keyState.down = false;
    keyState.left = false;
    keyState.right = false;
    keyState.shoot = false;
    keyState.dash = false;
    mouseState.shoot = false;
    mouseState.dash = false;
    aimDirty = false;
    sendInputNow();
  }

  // ==================== LAN INFO ====================
  async function loadLanInfo() {
    try {
      const res = await fetch('/api/info');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      lanUrlEl.textContent = data.url || window.location.origin;
    } catch {
      lanUrlEl.textContent = window.location.origin;
    }
  }

  // ==================== WEBSOCKET ====================
  function setConnectionStatus(state) {
    connStatus.classList.remove('status-connected', 'status-connecting', 'status-offline');
    if (state === 'connected') {
      connStatus.textContent = 'LINK OK';
      connStatus.classList.add('status-connected');
    } else if (state === 'connecting') {
      connStatus.textContent = 'SYNC...';
      connStatus.classList.add('status-connecting');
    } else {
      connStatus.textContent = 'NO LINK';
      connStatus.classList.add('status-offline');
    }
  }

  function connectWebSocket() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}`;
    setConnectionStatus('connecting');

    try {
      ws = new WebSocket(wsUrl);
    } catch {
      scheduleReconnect();
      return;
    }

    ws.addEventListener('open', () => {
      reconnectDelay = 600;
      setConnectionStatus('connected');
      if (preferredSide) {
        sendMessage({ type: 'join', side: preferredSide });
      }
    });

    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      handleServerMessage(msg);
    });

    ws.addEventListener('close', () => {
      setConnectionStatus('offline');
      scheduleReconnect();
    });

    ws.addEventListener('error', () => {
      // Close event handles reconnect
    });
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectWebSocket();
    }, reconnectDelay);
    reconnectDelay = Math.min(3000, Math.round(reconnectDelay * 1.4));
  }

  function pushSnapshot(msg) {
    const now = performance.now();
    packetCount += 1;

    // Measure inter-packet arrival jitter to adapt buffer smoothly on Wi-Fi
    if (lastArrivalAt > 0) {
      const gap = now - lastArrivalAt;
      if (gap < 500) {
        const deviation = Math.abs(gap - 16.67);
        smoothedJitterMs = smoothedJitterMs * 0.9 + deviation * 0.1;
        const targetDelay = clamp(24 + smoothedJitterMs * 2.2, MIN_INTERP_DELAY_MS, MAX_INTERP_DELAY_MS);
        interpDelayMs = interpDelayMs * 0.92 + targetDelay * 0.08;
      }
    }
    lastArrivalAt = now;

    // Server timestamp synchronization (use monotonic tick-backed clock)
    const serverTime = typeof msg.timestamp === 'number' ? msg.timestamp : Date.now();
    const sampleOffset = serverTime - now;
    if (clockOffsetMs === null) {
      clockOffsetMs = sampleOffset;
    } else {
      // Fast-forward on lower latency, slow-drift otherwise to avoid jitter spikes
      const diff = sampleOffset - clockOffsetMs;
      if (Math.abs(diff) > 250) {
        clockOffsetMs = sampleOffset;
      } else {
        clockOffsetMs += diff * 0.06;
      }
    }

    const lastSnap = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;
    if (lastSnap && (lastSnap.state.phase !== msg.phase || msg.tick < lastSnap.state.tick)) {
      snapshots.length = 0;
    }

    // Ensure strictly increasing snapshot time even if 2 packets share the same ms
    let snapTime = serverTime;
    if (snapshots.length > 0 && snapTime <= snapshots[snapshots.length - 1].time) {
      snapTime = snapshots[snapshots.length - 1].time + 16.67;
    }

    snapshots.push({ time: snapTime, recvAt: now, state: msg });
    while (snapshots.length > MAX_SNAPSHOTS) {
      snapshots.shift();
    }
  }

  function handleServerMessage(msg) {
    if (!msg || typeof msg !== 'object') return;

    switch (msg.type) {
      case 'lobby_update': {
        const prevPhase = phase;
        takenSides = {
          left: Boolean(msg.takenSides && msg.takenSides.left),
          right: Boolean(msg.takenSides && msg.takenSides.right)
        };
        if (typeof msg.bezelGap === 'number') {
          bezelGap = msg.bezelGap;
          syncBezelSliders(bezelGap);
        }
        if (msg.scores) {
          scores = { left: msg.scores.left || 0, right: msg.scores.right || 0 };
        }
        if (msg.phase) {
          phase = msg.phase;
          if (phase !== prevPhase) {
            if (phase === 'playing' || phase === 'calibration') {
              manualLobbyOpen = false;
              snapshots.length = 0;
              renderer.clearEffects();
            }
          }
        }
        updateLobbyUI();
        updateOverlayVisibility();
        break;
      }

      case 'joined': {
        if (msg.side === 'left' || msg.side === 'right') {
          mySide = msg.side;
          preferredSide = msg.side;
          updateLobbyUI();
          updateHudRoleBadge();
          showToast(
            mySide === 'left' ? 'Beigetreten als PC 1 (Links)' : 'Beigetreten als PC 2 (Rechts)',
            true
          );
        }
        break;
      }

      case 'state': {
        const prevPhase = phase;
        if (typeof msg.bezelGap === 'number') {
          bezelGap = msg.bezelGap;
          syncBezelSliders(bezelGap);
        }
        if (msg.scores) {
          scores = { left: msg.scores.left || 0, right: msg.scores.right || 0 };
        }
        if (msg.phase) {
          phase = msg.phase;
        }

        pushSnapshot(msg);

        if (phase !== prevPhase) {
          if (phase === 'playing' || phase === 'calibration') {
            manualLobbyOpen = false;
          }
          if (phase === 'round_over') {
            updateRoundOverUI(msg);
          }
          updateOverlayVisibility();
        } else if (phase === 'round_over') {
          updateRoundOverUI(msg);
        }

        updateHudFromState(msg);
        break;
      }

      case 'event': {
        renderer.handleEvent(msg, activeCameraSide || getViewSide(), bezelGap, getViewSide());
        audio.play(msg.event, msg);
        if (msg.event === 'powerup') {
          const who = msg.side === 'left' ? 'PC 1' : msg.side === 'right' ? 'PC 2' : '';
          if (msg.kind === 'wormhole') {
            showToast(`WURMLOCH! ${who} springt auf den Gegner-Screen`, true);
            if (window.SpaceParallax) window.SpaceParallax.recoil(0.9);
          } else if (msg.kind === 'emp') {
            showToast(`EMP! ${who} löscht Laser & verlangsamt Gegner`, true);
            if (window.SpaceParallax) window.SpaceParallax.recoil(0.8);
          } else if (msg.kind === 'megalaser') {
            showToast(`MEGA-LASER AKTIVIERT (${who})`, true);
          }
        }
        if (window.SpaceParallax && (msg.event === 'hit' || msg.event === 'round_win')) {
          window.SpaceParallax.recoil(msg.event === 'round_win' ? 1.4 : 0.7);
        }
        if (msg.scores) {
          scores = { left: msg.scores.left || 0, right: msg.scores.right || 0 };
        }
        break;
      }

      case 'error': {
        showToast(msg.message || 'Unbekannter Fehler');
        if (msg.message === 'Side already taken' && preferredSide && preferredSide !== mySide) {
          preferredSide = mySide;
        }
        break;
      }

      default:
        break;
    }
  }

  // ==================== UI UPDATES ====================
  function syncBezelSliders(val) {
    const formatted = Number(val).toFixed(2);
    if (document.activeElement !== bezelSlider) {
      bezelSlider.value = formatted;
    }
    if (document.activeElement !== calibBezelSlider) {
      calibBezelSlider.value = formatted;
    }
    bezelValue.textContent = formatted;
    calibBezelValue.textContent = formatted;
  }

  function updateLobbyUI() {
    const leftMine = mySide === 'left';
    const leftTakenByOther = takenSides.left && !leftMine;
    btnSideLeft.classList.toggle('is-mine', leftMine);
    btnSideLeft.classList.toggle('is-taken', leftTakenByOther);
    btnSideLeft.disabled = leftTakenByOther;
    statusSideLeft.textContent = leftMine
      ? 'BEREIT'
      : leftTakenByOther
        ? 'BELEGT'
        : 'WÄHLEN';

    const rightMine = mySide === 'right';
    const rightTakenByOther = takenSides.right && !rightMine;
    btnSideRight.classList.toggle('is-mine', rightMine);
    btnSideRight.classList.toggle('is-taken', rightTakenByOther);
    btnSideRight.disabled = rightTakenByOther;
    statusSideRight.textContent = rightMine
      ? 'BEREIT'
      : rightTakenByOther
        ? 'BELEGT'
        : 'WÄHLEN';

    const canResume = phase === 'playing' || phase === 'calibration';
    btnResumeGame.classList.toggle('hidden', !canResume);
  }

  function updateHudRoleBadge() {
    hudRoleBadge.classList.remove('is-left', 'is-right');
    if (mySide === 'left') {
      hudRoleBadge.textContent = '1P REBEL';
      hudRoleBadge.classList.add('is-left');
    } else if (mySide === 'right') {
      hudRoleBadge.textContent = '2P IMPERIAL';
      hudRoleBadge.classList.add('is-right');
    } else {
      hudRoleBadge.textContent = 'ZUSCHAUER';
    }
  }

  function updateHudFromState(state) {
    const sLeft = state.scores ? state.scores.left : 0;
    const sRight = state.scores ? state.scores.right : 0;
    if (hudCache.scoreLeft !== sLeft) {
      hudCache.scoreLeft = sLeft;
      hudScoreLeft.textContent = String(sLeft);
    }
    if (hudCache.scoreRight !== sRight) {
      hudCache.scoreRight = sRight;
      hudScoreRight.textContent = String(sRight);
    }

    const viewSide = mySide || 'left';
    const enemySide = viewSide === 'left' ? 'right' : 'left';
    const player = state.players ? state.players[viewSide] : null;
    const enemy = state.players ? state.players[enemySide] : null;

    const hideCombatHud = !player || state.phase === 'calibration';
    if (hudCache.hudHiddenForCalib !== hideCombatHud) {
      hudCache.hudHiddenForCalib = hideCombatHud;
      hudHpBlock.classList.toggle('hidden', hideCombatHud);
      hudDashBlock.classList.toggle('hidden', hideCombatHud);
    }

    if (hideCombatHud) {
      if (hudCache.powerupKey !== '') {
        hudCache.powerupKey = '';
        hudPowerups.innerHTML = '';
      }
      const calibText = state.phase === 'calibration' ? 'Kalibrierungsmodus' : '';
      if (hudCache.enemyHpText !== calibText) {
        hudCache.enemyHpText = calibText;
        hudEnemyHp.textContent = calibText;
      }
      return;
    }

    // HP Pips (only update when hp, maxHp, or side changes)
    const maxHp = player.maxHp || 5;
    const sideClass = viewSide === 'right' ? 'is-right' : 'is-left';
    if (hudCache.maxHp !== maxHp) {
      hudCache.maxHp = maxHp;
      hudHpBars.innerHTML = '';
      for (let i = 0; i < maxHp; i += 1) {
        const pip = document.createElement('div');
        pip.className = 'hp-pip';
        hudHpBars.appendChild(pip);
      }
      hudCache.hp = null;
    }
    if (hudCache.hp !== player.hp || hudCache.sideClass !== sideClass) {
      hudCache.hp = player.hp;
      hudCache.sideClass = sideClass;
      for (let i = 0; i < maxHp; i += 1) {
        const pip = hudHpBars.children[i];
        const active = i < player.hp;
        pip.className = `hp-pip${active ? ' active ' + sideClass : ''}`;
      }
    }

    // Dash Cooldown Bar (quantized to integer % to prevent redundant style writes)
    const maxCd = player.dashCooldownMax || 2.0;
    const dashPct = Math.round(clamp(1 - (player.dashCooldown || 0) / maxCd, 0, 1) * 100);
    if (hudCache.dashPct !== dashPct) {
      hudCache.dashPct = dashPct;
      hudDashFill.style.width = `${dashPct}%`;
      hudDashFill.classList.toggle('cooling', dashPct < 100);
    }

    // Active Powerup Timers (quantized to 0.1s)
    const sSec = player.shield > 0 ? player.shield.toFixed(1) : '';
    const rSec = player.rapidFire > 0 ? player.rapidFire.toFixed(1) : '';
    const tSec = player.tripleShot > 0 ? player.tripleShot.toFixed(1) : '';
    const mSec = player.megaLaser > 0 ? player.megaLaser.toFixed(1) : '';
    const wSec = player.wormhole > 0 ? player.wormhole.toFixed(1) : '';
    const hSec = player.homing > 0 ? player.homing.toFixed(1) : '';
    const slSec = player.slowed > 0 ? player.slowed.toFixed(1) : '';
    const puKey = `${sSec}|${rSec}|${tSec}|${mSec}|${wSec}|${hSec}|${slSec}`;
    if (hudCache.powerupKey !== puKey) {
      hudCache.powerupKey = puKey;
      const badges = [];
      if (sSec) badges.push(`<span class="pu-badge pu-shield">[SHD ${sSec}s]</span>`);
      if (rSec) badges.push(`<span class="pu-badge pu-rapid">[RPD ${rSec}s]</span>`);
      if (tSec) badges.push(`<span class="pu-badge pu-triple">[TRP ${tSec}s]</span>`);
      if (mSec) badges.push(`<span class="pu-badge pu-mega">[MEGA ${mSec}s]</span>`);
      if (wSec) badges.push(`<span class="pu-badge pu-wormhole">[WORM ${wSec}s]</span>`);
      if (hSec) badges.push(`<span class="pu-badge pu-homing">[HOMING ${hSec}s]</span>`);
      if (slSec) badges.push(`<span class="pu-badge pu-emp">[EMP ${slSec}s]</span>`);
      hudPowerups.innerHTML = badges.join('');
    }

    // Opponent HP compact indicator
    const enemyText = enemy
      ? `${enemySide === 'left' ? 'REB' : 'IMP'} HULL ${enemy.hp}/${enemy.maxHp}`
      : '';
    if (hudCache.enemyHpText !== enemyText) {
      hudCache.enemyHpText = enemyText;
      hudEnemyHp.textContent = enemyText;
    }
  }

  function updateRoundOverUI(state) {
    const winner = state.winner;
    roundScoreLeft.textContent = String(state.scores ? state.scores.left : scores.left);
    roundScoreRight.textContent = String(state.scores ? state.scores.right : scores.right);

    roundWinnerTitle.classList.remove('side-left-text', 'side-right-text');
    if (winner === 'left') {
      roundWinnerTitle.textContent = 'REBEL VICTORY';
      roundWinnerTitle.classList.add('side-left-text');
    } else if (winner === 'right') {
      roundWinnerTitle.textContent = 'IMPERIAL VICTORY';
      roundWinnerTitle.classList.add('side-right-text');
    } else {
      roundWinnerTitle.textContent = 'GEFECHT BEENDET';
    }

    if (mySide && winner) {
      roundSublabel.textContent = mySide === winner ? 'SIEG' : 'NIEDERLAGE';
    } else {
      roundSublabel.textContent = 'GEFECHT BEENDET';
    }
  }

  function updateOverlayVisibility() {
    const showLobby = phase === 'lobby' || manualLobbyOpen;
    const showCalib = phase === 'calibration' && !manualLobbyOpen;
    const showRoundOver = phase === 'round_over' && !manualLobbyOpen;
    const showHud = !showLobby && (phase === 'playing' || phase === 'calibration' || phase === 'round_over');

    lobbyOverlay.classList.toggle('hidden', !showLobby);
    calibrationBar.classList.toggle('hidden', !showCalib);
    roundOverOverlay.classList.toggle('hidden', !showRoundOver);
    hud.classList.toggle('hidden', !showHud);
  }

  function updateMuteButtons() {
    const label = audio.isMuted() ? 'SFX OFF' : 'SFX ON';
    btnHudMute.textContent = label;
    btnLobbyMute.textContent = label;
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {
        showToast('Vollbild wurde vom Browser blockiert');
      });
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  // ==================== INTERPOLATION (JITTER-BUFFERED) ====================
  function interpolateBetween(stateA, stateB, alpha) {
    const interpPlayer = (side) => {
      const a = stateA.players && stateA.players[side];
      const b = stateB.players && stateB.players[side];
      if (!b) return null;
      if (!a || !a.alive || !b.alive) return b;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      if (dist > 0.35) return b;
      return {
        ...b,
        x: lerp(a.x, b.x, alpha),
        y: lerp(a.y, b.y, alpha)
      };
    };

    const prevProjMap = new Map();
    if (Array.isArray(stateA.projectiles)) {
      for (const p of stateA.projectiles) {
        prevProjMap.set(p.id, p);
      }
    }

    const interpProjectiles = (stateB.projectiles || []).map((proj) => {
      const prev = prevProjMap.get(proj.id);
      if (prev) {
        const dist = Math.hypot(proj.x - prev.x, proj.y - prev.y);
        if (dist < 0.3) {
          return {
            ...proj,
            x: lerp(prev.x, proj.x, alpha),
            y: lerp(prev.y, proj.y, alpha)
          };
        }
      } else if (typeof proj.prevX === 'number' && typeof proj.prevY === 'number') {
        return {
          ...proj,
          x: lerp(proj.prevX, proj.x, alpha),
          y: lerp(proj.prevY, proj.y, alpha)
        };
      }
      return proj;
    });

    return {
      ...stateB,
      players: {
        left: interpPlayer('left'),
        right: interpPlayer('right')
      },
      projectiles: interpProjectiles
    };
  }

  function extrapolateState(state, extraSec) {
    if (extraSec <= 0.0005) return state;

    const extrapPlayer = (side) => {
      const p = state.players && state.players[side];
      if (!p || !p.alive) return p;
      return {
        ...p,
        x: p.x + (p.vx || 0) * extraSec,
        y: clamp(p.y + (p.vy || 0) * extraSec, p.radius + 0.02, 1.0 - p.radius - 0.02)
      };
    };

    const extrapProjectiles = (state.projectiles || []).map((proj) => ({
      ...proj,
      x: proj.x + (proj.vx || 0) * extraSec,
      y: clamp(proj.y + (proj.vy || 0) * extraSec, proj.radius, 1.0 - proj.radius)
    }));

    return {
      ...state,
      players: {
        left: extrapPlayer('left'),
        right: extrapPlayer('right')
      },
      projectiles: extrapProjectiles
    };
  }

  function buildInterpolatedState(now) {
    if (snapshots.length === 0) return null;
    if (snapshots.length === 1 || clockOffsetMs === null) {
      return snapshots[snapshots.length - 1].state;
    }

    const renderTime = now + clockOffsetMs - interpDelayMs;

    // If renderTime is older than our oldest buffered snapshot, use oldest
    if (renderTime <= snapshots[0].time) {
      return snapshots[0].state;
    }

    // If renderTime is ahead of newest snapshot (packet briefly delayed over Wi-Fi),
    // smoothly extrapolate using velocity up to MAX_EXTRAPOLATION_SEC
    const newest = snapshots[snapshots.length - 1];
    if (renderTime >= newest.time) {
      const extraSec = clamp((renderTime - newest.time) / 1000, 0, MAX_EXTRAPOLATION_SEC);
      return extrapolateState(newest.state, extraSec);
    }

    // Find the two snapshots bracketing renderTime
    for (let i = snapshots.length - 1; i >= 1; i -= 1) {
      const snapA = snapshots[i - 1];
      const snapB = snapshots[i];
      if (renderTime >= snapA.time && renderTime <= snapB.time) {
        const span = Math.max(1, snapB.time - snapA.time);
        const alpha = clamp((renderTime - snapA.time) / span, 0, 1);
        return interpolateBetween(snapA.state, snapB.state, alpha);
      }
    }

    return newest.state;
  }

  // ==================== EVENT LISTENERS ====================
  function unlockAudioOnce() {
    audio.unlock();
  }
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
  window.addEventListener('keydown', unlockAudioOnce, { passive: true });

  window.addEventListener('resize', () => {
    renderer.resize();
    if (window.SpaceParallax) {
      window.SpaceParallax.resize();
    }
  });

  // Side selection
  btnSideLeft.addEventListener('click', () => {
    preferredSide = 'left';
    sendMessage({ type: 'join', side: 'left' });
  });
  btnSideRight.addEventListener('click', () => {
    preferredSide = 'right';
    sendMessage({ type: 'join', side: 'right' });
  });

  // Bezel Gap sliders
  function onBezelInput(rawVal) {
    const parsed = clamp(Number(rawVal), 0, 0.25);
    if (!Number.isFinite(parsed)) return;
    bezelGap = Math.round(parsed * 100) / 100;
    bezelValue.textContent = bezelGap.toFixed(2);
    calibBezelValue.textContent = bezelGap.toFixed(2);
    bezelSlider.value = bezelGap.toFixed(2);
    calibBezelSlider.value = bezelGap.toFixed(2);
    sendMessage({ type: 'config', bezelGap });
  }
  bezelSlider.addEventListener('input', (e) => onBezelInput(e.target.value));
  calibBezelSlider.addEventListener('input', (e) => onBezelInput(e.target.value));

  // Copy LAN URL
  btnCopyUrl.addEventListener('click', async () => {
    const text = lanUrlEl.textContent.trim();
    try {
      await navigator.clipboard.writeText(text);
      showToast('URL kopiert: ' + text, true);
    } catch {
      showToast('Kopieren fehlgeschlagen – bitte manuell markieren');
    }
  });

  // Fullscreen & Mute
  btnFullscreen.addEventListener('click', toggleFullscreen);
  btnHudFullscreen.addEventListener('click', toggleFullscreen);
  btnCalibFullscreen.addEventListener('click', toggleFullscreen);

  function handleMuteClick() {
    audio.toggleMute();
    updateMuteButtons();
  }
  btnHudMute.addEventListener('click', handleMuteClick);
  btnLobbyMute.addEventListener('click', handleMuteClick);

  // Flow buttons
  btnCalibrate.addEventListener('click', () => {
    manualLobbyOpen = false;
    sendMessage({ type: 'start_calibration' });
  });

  btnStartMatch.addEventListener('click', () => {
    manualLobbyOpen = false;
    sendMessage({ type: 'start_match' });
  });

  btnCalibStart.addEventListener('click', () => {
    manualLobbyOpen = false;
    sendMessage({ type: 'start_match' });
  });

  btnRematch.addEventListener('click', () => {
    manualLobbyOpen = false;
    sendMessage({ type: 'rematch' });
  });

  btnNewMatch.addEventListener('click', () => {
    manualLobbyOpen = false;
    sendMessage({ type: 'start_match' });
  });

  function openLobbyMenu() {
    manualLobbyOpen = true;
    resetLocalInputs();
    updateLobbyUI();
    updateOverlayVisibility();
  }
  btnHudLobby.addEventListener('click', openLobbyMenu);
  btnCalibLobby.addEventListener('click', openLobbyMenu);
  btnRoundLobby.addEventListener('click', openLobbyMenu);

  btnResumeGame.addEventListener('click', () => {
    manualLobbyOpen = false;
    updateOverlayVisibility();
  });

  // Keyboard Controls
  function mapKeyToAction(code) {
    switch (code) {
      case 'KeyW':
      case 'ArrowUp':
        return 'up';
      case 'KeyS':
      case 'ArrowDown':
        return 'down';
      case 'KeyA':
      case 'ArrowLeft':
        return 'left';
      case 'KeyD':
      case 'ArrowRight':
        return 'right';
      case 'Space':
        return 'shoot';
      case 'ShiftLeft':
      case 'ShiftRight':
        return 'dash';
      default:
        return null;
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && phase !== 'lobby') {
      manualLobbyOpen = !manualLobbyOpen;
      if (manualLobbyOpen) resetLocalInputs();
      updateLobbyUI();
      updateOverlayVisibility();
      return;
    }

    if (manualLobbyOpen || phase !== 'playing') return;

    const action = mapKeyToAction(e.code);
    if (!action) return;

    e.preventDefault();
    if (!keyState[action]) {
      keyState[action] = true;
      sendInputNow();
    }
  });

  window.addEventListener('keyup', (e) => {
    const action = mapKeyToAction(e.code);
    if (!action) return;

    if (keyState[action]) {
      keyState[action] = false;
      sendInputNow();
    }
  });

  window.addEventListener('blur', () => {
    resetLocalInputs();
  });

  // Mouse Controls on Canvas
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  canvas.addEventListener('mousemove', (e) => {
    const h = window.innerHeight || 1;
    const nextAim = clamp(e.clientY / h, 0.0, 1.0);
    if (aimY === null || Math.abs(nextAim - aimY) >= AIM_EPSILON) {
      aimY = nextAim;
      aimDirty = true;
    }
  });

  canvas.addEventListener('mousedown', (e) => {
    if (manualLobbyOpen || phase !== 'playing') return;
    if (e.button === 0) {
      mouseState.shoot = true;
      sendInputNow();
    } else if (e.button === 2) {
      e.preventDefault();
      mouseState.dash = true;
      sendInputNow();
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0 && mouseState.shoot) {
      mouseState.shoot = false;
      sendInputNow();
    } else if (e.button === 2 && mouseState.dash) {
      mouseState.dash = false;
      sendInputNow();
    }
  });

  // ==================== RENDER LOOP ====================
  function frame(now) {
    const dt = clamp((now - lastFrameAt) / 1000, 0.001, 0.05);
    lastFrameAt = now;
    frameCount += 1;

    // Only transmit mouse aim changes at <= 30 Hz when aim actually moved
    if (aimDirty && phase === 'playing' && !manualLobbyOpen && mySide) {
      if (now - lastAimSentAt >= AIM_SEND_INTERVAL_MS) {
        if (lastSentAimY === null || Math.abs(aimY - lastSentAimY) >= AIM_EPSILON) {
          sendInputNow();
        } else {
          aimDirty = false;
        }
      }
    }

    // Update FPS / Net Hz readout twice per second + automatic FPS safeguard
    const perfElapsed = now - lastPerfSampleAt;
    if (perfElapsed >= 500) {
      const fps = Math.round((frameCount * 1000) / perfElapsed);
      const hz = Math.round((packetCount * 1000) / perfElapsed);
      frameCount = 0;
      packetCount = 0;
      lastPerfSampleAt = now;
      if (hudPerf) {
        hudPerf.textContent = `${fps} FPS · ${hz} Hz`;
        hudPerf.classList.toggle('perf-warn', fps < 45 || (phase === 'playing' && hz < 40));
      }
      if (!lowGfxMode && fps > 0 && fps < 38) {
        lowFpsStreak += 1;
        if (lowFpsStreak >= 3) {
          lowFpsStreak = 0;
          applyGfxMode(true, false);
          showToast('Performance-Modus aktiv (3D-Hintergrund statisch für max. FPS)', true);
        }
      } else {
        lowFpsStreak = 0;
      }
    }

    const renderState = buildInterpolatedState(now);
    const ownSide = getViewSide();
    const cameraSide = getCameraSide(renderState);
    if (window.SpaceParallax) {
      window.SpaceParallax.update(renderState, dt, cameraSide, now, ownSide);
    }
    renderer.render(renderState, dt, cameraSide, now, ownSide);

    requestAnimationFrame(frame);
  }

  // ==================== BOOTSTRAP ====================
  if (btnHudGfx) {
    btnHudGfx.addEventListener('click', () => {
      applyGfxMode(!lowGfxMode, true);
      showToast(lowGfxMode ? '3D LOW: Hintergrund statisch (max. FPS)' : '3D ON: 3D-Parallax aktiv', true);
    });
  }
  applyGfxMode(lowGfxMode, false);
  updateMuteButtons();
  updateHudRoleBadge();
  updateLobbyUI();
  updateOverlayVisibility();
  loadLanInfo();
  connectWebSocket();
  requestAnimationFrame(frame);
})();
