'use strict';

(function () {
  const AIM_SEND_INTERVAL_MS = 33; // ~30 Hz cap for mouse aim updates
  const AIM_EPSILON = 0.004;
  const MAX_SNAPSHOTS = 16;
  const MIN_INTERP_DELAY_MS = 24;
  const MAX_INTERP_DELAY_MS = 75;
  const MAX_EXTRAPOLATION_SEC = 0.06;
  const prevProjMap = new Map();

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
  const hudAbilities = document.getElementById('hud-abilities');
  const hudScoreLeft = document.getElementById('hud-score-left');
  const hudScoreCenterWrap = document.getElementById('hud-score-center-wrap');
  const hudScoreCenter = document.getElementById('hud-score-center');
  const hudScoreRight = document.getElementById('hud-score-right');
  const hudRoundTimer = document.getElementById('hud-round-timer');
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
  const btnSideCenter = document.getElementById('btn-side-center');
  const btnSideRight = document.getElementById('btn-side-right');
  const statusSideLeft = document.getElementById('status-side-left');
  const statusSideCenter = document.getElementById('status-side-center');
  const statusSideRight = document.getElementById('status-side-right');
  const midTagLeft = document.getElementById('mid-tag-left');
  const midTagRight = document.getElementById('mid-tag-right');
  const midTagCenter = document.getElementById('mid-tag-center');
  const bezelSlider = document.getElementById('bezel-slider');
  const bezelValue = document.getElementById('bezel-value');
  const btnModeToggle = document.getElementById('btn-mode-toggle');
  const btnMiddleToggle = document.getElementById('btn-middle-toggle');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnCalibrate = document.getElementById('btn-calibrate');
  const btnStartMatch = document.getElementById('btn-start-match');
  const btnResumeGame = document.getElementById('btn-resume-game');

  const roundOverOverlay = document.getElementById('round-over-overlay');
  const roundSublabel = document.getElementById('round-sublabel');
  const roundWinnerTitle = document.getElementById('round-winner-title');
  const roundScoreLeft = document.getElementById('round-score-left');
  const roundScoreCenterWrap = document.getElementById('round-score-center-wrap');
  const roundScoreCenter = document.getElementById('round-score-center');
  const roundScoreRight = document.getElementById('round-score-right');
  const unlockPicker = document.getElementById('unlock-picker');
  const slotReelsEl = document.getElementById('slot-reels');
  const btnRerollUnlocks = document.getElementById('btn-reroll-unlocks');
  const unlockStatusEl = document.getElementById('unlock-status');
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
  let takenSides = { left: false, center: false, right: false };
  let screenCount = 2;
  let phase = 'lobby';
  let bezelGap = 0.06;
  let gameMode = 'auto_expand';
  let middleMode = 'right';
  let currentMiddleSide = 'right';
  let sectorOrder = ['left', 'right'];
  let scores = { left: 0, center: 0, right: 0 };
  let manualLobbyOpen = false;

  // Slot-machine unlock state
  let unlockCatalog = [];
  let pendingUnlocks = { left: 0, center: 0, right: 0 };
  let unlockOffers = { left: [], center: [], right: [] };
  let rerollsLeft = { left: 0, center: 0, right: 0 };
  let slotSpinning = false;
  let slotLockedReels = [false, false, false];
  let slotDisplayed = [null, null, null];
  let slotPickedId = null;
  let slotTickTimer = null;
  let slotLockTimers = [];
  let lastOfferSignature = '';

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
    document.body.classList.toggle('low-gfx', lowGfxMode);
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
    scoreCenter: null,
    scoreRight: null,
    screenCount: null,
    roundTimerText: null,
    roundTimerMode: null,
    hp: null,
    maxHp: null,
    sideClass: null,
    dashPct: null,
    powerupKey: null,
    abilityKey: null,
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
    dash: false,
    warp: false,
    nova: false,
    mine: false,
    turret: false,
    cloak: false,
    salvo: false,
    supernova: false,
    railbeam: false,
    blackhole: false
  };
  const mouseState = {
    shoot: false,
    dash: false
  };
  let aimX = null;
  let aimY = null;
  let lastSentAimY = null;
  let lastSentAimX = null;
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
    if (state.arenaExpanded) {
      activeCameraSide = ownSide;
      return ownSide;
    }
    const me = state.players[mySide];
    if (!me || !me.alive) {
      activeCameraSide = ownSide;
      return ownSide;
    }

    const gap = typeof state.bezelGap === 'number' ? state.bezelGap : bezelGap;
    const sc = state.screenCount === 3 ? 3 : 2;
    const order = Array.isArray(state.sectorOrder) && state.sectorOrder.length === sc
      ? state.sectorOrder
      : sc === 3
        ? ['left', 'center', 'right']
        : ['left', 'right'];
    if (sc === 3) {
      const b1 = 1.0 + gap * 0.5;
      const b2 = 2.0 + gap * 1.5;
      if (me.x < b1 - gap * 0.15) activeCameraSide = order[0];
      else if (me.x > b2 + gap * 0.15) activeCameraSide = order[2];
      else if (me.x >= b1 + gap * 0.15 && me.x <= b2 - gap * 0.15) activeCameraSide = order[1];
      else if (activeCameraSide === null) activeCameraSide = ownSide;
    } else {
      if (activeCameraSide === null || activeCameraSide === 'center') {
        activeCameraSide = me.x > 1.0 + gap * 0.5 ? 'right' : 'left';
      } else if (activeCameraSide === 'left' && me.x > 1.0 + gap * 0.65) {
        activeCameraSide = 'right';
      } else if (activeCameraSide === 'right' && me.x < 1.0 + gap * 0.35) {
        activeCameraSide = 'left';
      }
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
      dash: keyState.dash || mouseState.dash,
      warp: keyState.warp,
      nova: keyState.nova,
      mine: keyState.mine,
      turret: keyState.turret,
      cloak: keyState.cloak,
      salvo: keyState.salvo,
      supernova: keyState.supernova,
      railbeam: keyState.railbeam,
      blackhole: keyState.blackhole
    };
  }

  function sendInputNow() {
    if (!mySide || phase !== 'playing') return;
    lastSentAimY = aimY;
    lastSentAimX = aimX;
    lastAimSentAt = performance.now();
    aimDirty = false;
    const newest = snapshots.length > 0 ? snapshots[snapshots.length - 1].state : null;
    const isMiddle3P = Boolean(newest && newest.screenCount === 3 && mySide === (newest.currentMiddleSide || currentMiddleSide));
    const useWorldAim = Boolean(
      aimX !== null &&
      aimY !== null &&
      newest &&
      (newest.arenaExpanded || isMiddle3P)
    );
    const aimWorld = useWorldAim && renderer.screenToWorld
      ? renderer.screenToWorld(aimX, aimY)
      : null;
    sendMessage({
      type: 'input',
      keys: buildCombinedKeys(),
      aimY,
      aimX,
      aimWorld
    });
  }

  function resetLocalInputs() {
    keyState.up = false;
    keyState.down = false;
    keyState.left = false;
    keyState.right = false;
    keyState.shoot = false;
    keyState.dash = false;
    keyState.warp = false;
    keyState.nova = false;
    keyState.mine = false;
    keyState.turret = false;
    keyState.cloak = false;
    keyState.salvo = false;
    keyState.supernova = false;
    keyState.railbeam = false;
    keyState.blackhole = false;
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
          center: Boolean(msg.takenSides && msg.takenSides.center),
          right: Boolean(msg.takenSides && msg.takenSides.right)
        };
        if (typeof msg.screenCount === 'number') screenCount = msg.screenCount;
        if (typeof msg.gameMode === 'string') gameMode = msg.gameMode;
        if (typeof msg.middleMode === 'string') middleMode = msg.middleMode;
        if (typeof msg.currentMiddleSide === 'string') currentMiddleSide = msg.currentMiddleSide;
        if (Array.isArray(msg.sectorOrder)) sectorOrder = msg.sectorOrder.slice();
        if (typeof msg.bezelGap === 'number') {
          bezelGap = msg.bezelGap;
          syncBezelSliders(bezelGap);
        }
        if (msg.scores) {
          scores = {
            left: msg.scores.left || 0,
            center: msg.scores.center || 0,
            right: msg.scores.right || 0
          };
        }
        if (Array.isArray(msg.unlockCatalog)) unlockCatalog = msg.unlockCatalog;
        if (msg.pendingUnlocks) pendingUnlocks = { ...msg.pendingUnlocks };
        if (msg.unlockOffers) unlockOffers = { ...msg.unlockOffers };
        if (msg.rerollsLeft) rerollsLeft = { ...msg.rerollsLeft };
        if (msg.phase) {
          phase = msg.phase;
          if (phase !== prevPhase) {
            if (phase === 'playing' || phase === 'calibration') {
              manualLobbyOpen = false;
              snapshots.length = 0;
              renderer.clearEffects();
              clearSlotTimers();
              lastOfferSignature = '';
              slotPickedId = null;
            }
          }
        }
        updateLobbyUI();
        updateOverlayVisibility();
        if (phase === 'round_over') {
          syncUnlockPicker();
        }
        break;
      }

      case 'joined': {
        if (msg.side === 'left' || msg.side === 'center' || msg.side === 'right') {
          mySide = msg.side;
          preferredSide = msg.side;
          updateLobbyUI();
          updateHudRoleBadge();
          const label = mySide === 'left'
            ? 'PC 1 (REBEL)'
            : mySide === 'center'
              ? 'PC 3 (BOUNTY)'
              : 'PC 2 (IMPERIAL)';
          showToast(`Beigetreten als ${label}`, true);
        }
        break;
      }

      case 'state': {
        const prevPhase = phase;
        if (typeof msg.screenCount === 'number') screenCount = msg.screenCount;
        if (typeof msg.gameMode === 'string') gameMode = msg.gameMode;
        if (typeof msg.middleMode === 'string') middleMode = msg.middleMode;
        if (typeof msg.currentMiddleSide === 'string') currentMiddleSide = msg.currentMiddleSide;
        if (Array.isArray(msg.sectorOrder)) sectorOrder = msg.sectorOrder.slice();
        if (typeof msg.bezelGap === 'number') {
          bezelGap = msg.bezelGap;
          syncBezelSliders(bezelGap);
        }
        if (msg.scores) {
          scores = {
            left: msg.scores.left || 0,
            center: msg.scores.center || 0,
            right: msg.scores.right || 0
          };
        }
        if (Array.isArray(msg.unlockCatalog)) unlockCatalog = msg.unlockCatalog;
        if (msg.pendingUnlocks) pendingUnlocks = { ...msg.pendingUnlocks };
        if (msg.unlockOffers) unlockOffers = { ...msg.unlockOffers };
        if (msg.rerollsLeft) rerollsLeft = { ...msg.rerollsLeft };
        if (msg.phase) {
          phase = msg.phase;
        }

        pushSnapshot(msg);

        if (phase !== prevPhase) {
          if (phase === 'playing' || phase === 'calibration') {
            manualLobbyOpen = false;
            clearSlotTimers();
            lastOfferSignature = '';
            slotPickedId = null;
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
          const who = msg.side === 'left' ? 'PC 1' : msg.side === 'center' ? 'PC 3' : msg.side === 'right' ? 'PC 2' : '';
          if (msg.kind === 'wormhole') {
            showToast(`WURMLOCH! ${who} springt auf den Gegner-Screen`, true);
            if (window.SpaceParallax) window.SpaceParallax.recoil(0.9);
          } else if (msg.kind === 'emp') {
            showToast(`EMP! ${who} löscht Laser & verlangsamt Gegner`, true);
            if (window.SpaceParallax) window.SpaceParallax.recoil(0.8);
          } else if (msg.kind === 'megalaser') {
            showToast(`MEGA-LASER AKTIVIERT (${who})`, true);
          } else if (msg.kind === 'unlock') {
            const up = unlockCatalog.find((u) => u.id === msg.upgrade);
            showToast(`${who} INSTALLIERT: ${up ? up.name : msg.upgrade}`, true);
          }
        } else if (msg.event === 'arena_expand') {
          showToast('OPEN SPACE BREACH! Freier Flug über den gesamten Sektor!', true);
          if (window.SpaceParallax) window.SpaceParallax.recoil(1.3);
        }
        if (window.SpaceParallax && (msg.event === 'hit' || msg.event === 'round_win')) {
          window.SpaceParallax.recoil(msg.event === 'round_win' ? 1.4 : 0.7);
        }
        if (msg.scores) {
          scores = {
            left: msg.scores.left || 0,
            center: msg.scores.center || 0,
            right: msg.scores.right || 0
          };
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

    const centerMine = mySide === 'center';
    const centerTakenByOther = takenSides.center && !centerMine;
    btnSideCenter.classList.toggle('is-mine', centerMine);
    btnSideCenter.classList.toggle('is-taken', centerTakenByOther);
    btnSideCenter.disabled = centerTakenByOther;
    statusSideCenter.textContent = centerMine
      ? 'BEREIT'
      : centerTakenByOther
        ? 'BELEGT'
        : 'OPTIONAL';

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

    if (btnModeToggle) {
      btnModeToggle.textContent = gameMode === 'open_world'
        ? 'MODUS: OPEN WORLD'
        : gameMode === 'classic'
          ? 'MODUS: CLASSIC'
          : 'MODUS: AUTO 15s';
    }
    if (btnMiddleToggle) {
      btnMiddleToggle.textContent = middleMode === 'right'
        ? 'MITTE: PC 2 IMP'
        : middleMode === 'center'
          ? 'MITTE: PC 3 BNT'
          : middleMode === 'left'
            ? 'MITTE: PC 1 REB'
            : 'MITTE: ROTATION';
    }
    const activeMid = middleMode === 'rotate' ? currentMiddleSide : middleMode;
    if (midTagLeft) midTagLeft.classList.toggle('hidden', activeMid !== 'left');
    if (midTagRight) midTagRight.classList.toggle('hidden', activeMid !== 'right');
    if (midTagCenter) midTagCenter.classList.toggle('hidden', activeMid !== 'center');
  }

  function updateHudRoleBadge() {
    hudRoleBadge.classList.remove('is-left', 'is-center', 'is-right');
    if (mySide === 'left') {
      hudRoleBadge.textContent = '1P REBEL';
      hudRoleBadge.classList.add('is-left');
    } else if (mySide === 'center') {
      hudRoleBadge.textContent = '3P BOUNTY';
      hudRoleBadge.classList.add('is-center');
    } else if (mySide === 'right') {
      hudRoleBadge.textContent = '2P IMPERIAL';
      hudRoleBadge.classList.add('is-right');
    } else {
      hudRoleBadge.textContent = 'ZUSCHAUER';
    }
  }

  function updateHudFromState(state) {
    const sLeft = state.scores ? state.scores.left || 0 : 0;
    const sCenter = state.scores ? state.scores.center || 0 : 0;
    const sRight = state.scores ? state.scores.right || 0 : 0;
    const is3P = state.screenCount === 3;

    if (hudCache.screenCount !== is3P) {
      hudCache.screenCount = is3P;
      hudScoreCenterWrap.classList.toggle('hidden', !is3P);
    }
    if (hudCache.scoreLeft !== sLeft) {
      hudCache.scoreLeft = sLeft;
      hudScoreLeft.textContent = String(sLeft);
    }
    if (hudCache.scoreCenter !== sCenter) {
      hudCache.scoreCenter = sCenter;
      hudScoreCenter.textContent = String(sCenter);
    }
    if (hudCache.scoreRight !== sRight) {
      hudCache.scoreRight = sRight;
      hudScoreRight.textContent = String(sRight);
    }

    const rt = Math.max(0, Math.floor(state.roundTime || 0));
    const mins = String(Math.floor(rt / 60)).padStart(2, '0');
    const secs = String(rt % 60).padStart(2, '0');
    const triggerSec = Math.floor(state.expandTriggerSec || 15);
    let timerMode = 'normal';
    let timerSuffix = state.gameMode === 'classic' ? `CLASSIC ${is3P ? '3P' : '2P'}` : `SEKTOR ${is3P ? '3P' : '2P'}`;
    if (state.arenaExpanded) {
      timerMode = 'breach';
      timerSuffix = 'OPEN WORLD';
    } else if (state.gameMode !== 'classic' && state.phase === 'playing' && rt >= triggerSec - 3) {
      timerMode = 'warn';
      timerSuffix = `BREACH ${Math.max(1, triggerSec - rt)}s`;
    }
    const timerText = `${mins}:${secs} · ${timerSuffix}`;
    if (hudCache.roundTimerText !== timerText || hudCache.roundTimerMode !== timerMode) {
      hudCache.roundTimerText = timerText;
      hudCache.roundTimerMode = timerMode;
      hudRoundTimer.textContent = timerText;
      hudRoundTimer.classList.toggle('is-warn', timerMode === 'warn');
      hudRoundTimer.classList.toggle('is-breach', timerMode === 'breach');
    }

    const viewSide = mySide || 'left';
    const player = state.players ? state.players[viewSide] : null;
    const activeSides = Array.isArray(state.activeSides) ? state.activeSides : ['left', 'right'];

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
      if (hudCache.abilityKey !== '') {
        hudCache.abilityKey = '';
        hudAbilities.innerHTML = '';
      }
      const calibText = state.phase === 'calibration' ? 'Kalibrierungsmodus' : '';
      if (hudCache.enemyHpText !== calibText) {
        hudCache.enemyHpText = calibText;
        hudEnemyHp.textContent = calibText;
      }
      return;
    }

    const maxHp = player.maxHp || 5;
    const sideClass = viewSide === 'right' ? 'is-right' : viewSide === 'center' ? 'is-center' : 'is-left';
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

    const maxCd = player.dashCooldownMax || 2.0;
    const dashPct = Math.round(clamp(1 - (player.dashCooldown || 0) / maxCd, 0, 1) * 100);
    if (hudCache.dashPct !== dashPct) {
      hudCache.dashPct = dashPct;
      hudDashFill.style.width = `${dashPct}%`;
      hudDashFill.classList.toggle('cooling', dashPct < 100);
    }

    const sSec = player.shield > 0 ? player.shield.toFixed(1) : '';
    const rSec = player.rapidFire > 0 ? player.rapidFire.toFixed(1) : '';
    const tSec = player.tripleShot > 0 ? player.tripleShot.toFixed(1) : '';
    const mSec = player.megaLaser > 0 ? player.megaLaser.toFixed(1) : '';
    const wSec = player.wormhole > 0 ? player.wormhole.toFixed(1) : '';
    const hSec = player.homing > 0 ? player.homing.toFixed(1) : '';
    const slSec = player.slowed > 0 ? player.slowed.toFixed(1) : '';
    const cSec = player.cloak > 0 ? player.cloak.toFixed(1) : '';
    const ovrSec = player.overdrive > 0 ? player.overdrive.toFixed(1) : '';
    const rflSec = player.reflect > 0 ? player.reflect.toFixed(1) : '';
    const vtxSec = player.vortex > 0 ? player.vortex.toFixed(1) : '';
    const prcSec = player.pierce > 0 ? player.pierce.toFixed(1) : '';
    const frzSec = player.frozen > 0 ? player.frozen.toFixed(1) : '';
    const bstSec = player.boostTimer > 0 ? player.boostTimer.toFixed(1) : '';
    const nebFlag = player.inNebula ? '1' : '';
    const puKey = `${sSec}|${rSec}|${tSec}|${mSec}|${wSec}|${hSec}|${slSec}|${cSec}|${ovrSec}|${rflSec}|${vtxSec}|${prcSec}|${frzSec}|${bstSec}|${nebFlag}`;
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
      if (cSec) badges.push(`<span class="pu-badge pu-wormhole">[TARN ${cSec}s]</span>`);
      if (ovrSec) badges.push(`<span class="pu-badge pu-overdrive">[OVR ${ovrSec}s]</span>`);
      if (rflSec) badges.push(`<span class="pu-badge pu-reflect">[RFL ${rflSec}s]</span>`);
      if (vtxSec) badges.push(`<span class="pu-badge pu-vortex">[VTX ${vtxSec}s]</span>`);
      if (prcSec) badges.push(`<span class="pu-badge pu-pierce">[PRC ${prcSec}s]</span>`);
      if (frzSec) badges.push(`<span class="pu-badge pu-freeze">[FRZ ${frzSec}s]</span>`);
      if (bstSec) badges.push(`<span class="pu-badge pu-boost">[BOOST ${bstSec}s]</span>`);
      if (nebFlag) badges.push('<span class="pu-badge pu-nebula">[NEBEL TARN]</span>');
      hudPowerups.innerHTML = badges.join('');
    }

    // Unlocked active abilities & passive readout
    const myUnlocks = (state.unlocks && state.unlocks[viewSide]) || [];
    const abItems = [];
    if (myUnlocks.includes('warp_drive')) {
      const cd = Math.ceil(player.warpCooldown || 0);
      abItems.push(`<span class="ab-badge ${cd > 0 ? 'ab-cooling' : 'ab-ready'}">[E] WARP ${cd > 0 ? cd + 's' : 'OK'}</span>`);
    }
    if (myUnlocks.includes('ion_nova')) {
      const cd = Math.ceil(player.novaCooldown || 0);
      abItems.push(`<span class="ab-badge ${cd > 0 ? 'ab-cooling' : 'ab-ready'}">[F] NOVA ${cd > 0 ? cd + 's' : 'OK'}</span>`);
    }
    if (myUnlocks.includes('plasma_mines')) {
      const cd = Math.ceil(player.mineCooldown || 0);
      abItems.push(`<span class="ab-badge ${cd > 0 ? 'ab-cooling' : 'ab-ready'}">[G] MINE ${cd > 0 ? cd + 's' : 'OK'}</span>`);
    }
    if (myUnlocks.includes('turret_beacon')) {
      const cd = Math.ceil(player.turretCooldown || 0);
      abItems.push(`<span class="ab-badge ${cd > 0 ? 'ab-cooling' : 'ab-ready'}">[R] TURM ${cd > 0 ? cd + 's' : 'OK'}</span>`);
    }
    if (myUnlocks.includes('phase_cloak')) {
      const cd = Math.ceil(player.cloakCooldown || 0);
      abItems.push(`<span class="ab-badge ${cd > 0 ? 'ab-cooling' : 'ab-ready'}">[C] TARN ${cd > 0 ? cd + 's' : 'OK'}</span>`);
    }
    if (myUnlocks.includes('orbital_beam')) {
      const cd = Math.ceil(player.salvoCooldown || 0);
      abItems.push(`<span class="ab-badge ${cd > 0 ? 'ab-cooling' : 'ab-ready'}">[X] SALVE ${cd > 0 ? cd + 's' : 'OK'}</span>`);
    }
    if (myUnlocks.includes('supernova_detonator')) {
      const cd = Math.ceil(player.supernovaCooldown || 0);
      abItems.push(`<span class="ab-badge ${cd > 0 ? 'ab-cooling' : 'ab-ultimate'}">[V] SUPERNOVA ${cd > 0 ? cd + 's' : 'BEREIT'}</span>`);
    }
    if (myUnlocks.includes('hyper_railbeam')) {
      const cd = Math.ceil(player.railbeamCooldown || 0);
      abItems.push(`<span class="ab-badge ${cd > 0 ? 'ab-cooling' : 'ab-ultimate'}">[B] STRAHL ${cd > 0 ? cd + 's' : 'BEREIT'}</span>`);
    }
    if (myUnlocks.includes('black_hole_singularity')) {
      const cd = Math.ceil(player.blackholeCooldown || 0);
      abItems.push(`<span class="ab-badge ${cd > 0 ? 'ab-cooling' : 'ab-ultimate'}">[N] LOCH ${cd > 0 ? cd + 's' : 'BEREIT'}</span>`);
    }
    const abKey = abItems.join('');
    if (hudCache.abilityKey !== abKey) {
      hudCache.abilityKey = abKey;
      hudAbilities.innerHTML = abKey;
    }

    // Opponent HP compact indicator (supports 1 or 2 enemies)
    const enemyParts = [];
    for (const s of activeSides) {
      if (s === viewSide) continue;
      const ep = state.players && state.players[s];
      if (!ep) continue;
      const tag = s === 'left' ? 'REB' : s === 'center' ? 'BNT' : 'IMP';
      enemyParts.push(`${tag} ${ep.hp}/${ep.maxHp}`);
    }
    const enemyText = enemyParts.join(' · ');
    if (hudCache.enemyHpText !== enemyText) {
      hudCache.enemyHpText = enemyText;
      hudEnemyHp.textContent = enemyText;
    }
  }

  // ==================== 3-REEL SLOT-MACHINE UNLOCK PICKER ====================
  function clearSlotTimers() {
    if (slotTickTimer) {
      clearInterval(slotTickTimer);
      slotTickTimer = null;
    }
    for (const t of slotLockTimers) {
      clearTimeout(t);
    }
    slotLockTimers = [];
    slotSpinning = false;
  }

  function findUpgradeMeta(id) {
    return unlockCatalog.find((u) => u.id === id) || { id, name: id.toUpperCase(), desc: '' };
  }

  function renderSlotReels() {
    if (!slotReelsEl) return;
    slotReelsEl.innerHTML = '';
    for (let i = 0; i < 3; i += 1) {
      const meta = slotDisplayed[i];
      if (!meta) continue;
      const locked = slotLockedReels[i];
      const isPicked = slotPickedId && slotPickedId === meta.id;
      const isDimmed = slotPickedId && slotPickedId !== meta.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slot-reel';
      if (meta.type === 'ultimate') btn.classList.add('is-ultimate');
      if (!locked) btn.classList.add('is-spinning');
      else if (isPicked) btn.classList.add('is-picked');
      else if (isDimmed) btn.classList.add('is-dimmed');
      else btn.classList.add('is-ready');

      btn.disabled = !locked || Boolean(slotPickedId);
      const slotNum = `[${i + 1}]`;
      const tag = meta.type === 'ultimate'
        ? `ULTIMATE ${meta.key}`
        : meta.key
          ? `AKTIV ${meta.key}`
          : 'PASSIV';
      btn.innerHTML =
        `<div class="reel-head"><span>${tag}</span><span class="reel-key">${slotNum}</span></div>` +
        `<div class="reel-name">${meta.name}</div>` +
        `<div class="reel-desc">${meta.desc}</div>`;
      btn.addEventListener('click', () => pickSlotUpgrade(i));
      slotReelsEl.appendChild(btn);
    }
  }

  function startSlotSpin(offers) {
    clearSlotTimers();
    if (!Array.isArray(offers) || offers.length === 0 || unlockCatalog.length === 0) {
      unlockPicker.classList.add('hidden');
      return;
    }

    slotSpinning = true;
    slotPickedId = null;
    slotLockedReels = [false, false, false];
    slotDisplayed = offers.map((_, i) => unlockCatalog[i % unlockCatalog.length]);

    btnRerollUnlocks.disabled = true;
    unlockStatusEl.textContent = 'SLOT DREHT...';
    renderSlotReels();

    let spinStep = 0;
    slotTickTimer = setInterval(() => {
      spinStep += 1;
      for (let i = 0; i < offers.length; i += 1) {
        if (!slotLockedReels[i]) {
          slotDisplayed[i] = unlockCatalog[(spinStep + i * 3) % unlockCatalog.length];
        }
      }
      renderSlotReels();
      if (spinStep % 2 === 0) {
        audio.play('slot_tick');
      }
    }, 75);

    const lockDelays = [580, 960, 1340];
    offers.forEach((offerId, idx) => {
      const timer = setTimeout(() => {
        slotLockedReels[idx] = true;
        slotDisplayed[idx] = findUpgradeMeta(offerId);
        audio.play('slot_lock', { reelIndex: idx });

        if (idx === offers.length - 1) {
          clearInterval(slotTickTimer);
          slotTickTimer = null;
          slotSpinning = false;
          const rLeft = mySide ? (rerollsLeft[mySide] || 0) : 0;
          btnRerollUnlocks.textContent = `REROLL (${rLeft})`;
          btnRerollUnlocks.disabled = rLeft <= 0;
          unlockStatusEl.textContent = 'KLICKE ODER DRÜCKE [1-3] ZUM FREISCHALTEN';
        }
        renderSlotReels();
      }, lockDelays[idx] || 1340);
      slotLockTimers.push(timer);
    });
  }

  function pickSlotUpgrade(index) {
    if (!mySide || slotSpinning || slotPickedId) return;
    const offers = unlockOffers[mySide] || [];
    const chosenId = offers[index];
    if (!chosenId) return;
    slotPickedId = chosenId;
    btnRerollUnlocks.disabled = true;
    unlockStatusEl.textContent = `INSTALLIERT: ${findUpgradeMeta(chosenId).name}`;
    renderSlotReels();
    sendMessage({ type: 'unlock_upgrade', upgrade: chosenId });
  }

  function syncUnlockPicker() {
    if (phase !== 'round_over' || !mySide) {
      unlockPicker.classList.add('hidden');
      return;
    }

    const pending = pendingUnlocks[mySide] || 0;
    const offers = unlockOffers[mySide] || [];
    const rLeft = rerollsLeft[mySide] || 0;

    if (pending > 0 && offers.length > 0) {
      unlockPicker.classList.remove('hidden');
      const sig = `${mySide}|${pending}|${rLeft}|${offers.join(',')}`;
      if (sig !== lastOfferSignature) {
        lastOfferSignature = sig;
        startSlotSpin(offers);
      }
    } else if (slotPickedId) {
      unlockPicker.classList.remove('hidden');
      btnRerollUnlocks.disabled = true;
    } else {
      unlockPicker.classList.add('hidden');
    }
  }

  function updateRoundOverUI(state) {
    const winner = state.winner;
    const is3P = state.screenCount === 3;
    roundScoreCenterWrap.classList.toggle('hidden', !is3P);
    roundScoreLeft.textContent = String(state.scores ? state.scores.left || 0 : scores.left);
    roundScoreCenter.textContent = String(state.scores ? state.scores.center || 0 : scores.center);
    roundScoreRight.textContent = String(state.scores ? state.scores.right || 0 : scores.right);

    roundWinnerTitle.classList.remove('side-left-text', 'side-center-text', 'side-right-text');
    if (winner === 'left') {
      roundWinnerTitle.textContent = 'REBEL VICTORY';
      roundWinnerTitle.classList.add('side-left-text');
    } else if (winner === 'center') {
      roundWinnerTitle.textContent = 'BOUNTY VICTORY';
      roundWinnerTitle.classList.add('side-center-text');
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

    syncUnlockPicker();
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
        y: lerp(a.y, b.y, alpha),
        droneX: typeof a.droneX === 'number' && typeof b.droneX === 'number' ? lerp(a.droneX, b.droneX, alpha) : b.droneX,
        droneY: typeof a.droneY === 'number' && typeof b.droneY === 'number' ? lerp(a.droneY, b.droneY, alpha) : b.droneY
      };
    };

    prevProjMap.clear();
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
        center: interpPlayer('center'),
        right: interpPlayer('right')
      },
      projectiles: interpProjectiles
    };
  }

  function extrapolateState(state, extraSec) {
    if (extraSec <= 0.0005) return state;
    const wH = state.worldHeight || 1.0;

    const extrapPlayer = (side) => {
      const p = state.players && state.players[side];
      if (!p || !p.alive) return p;
      return {
        ...p,
        x: p.x + (p.vx || 0) * extraSec,
        y: clamp(p.y + (p.vy || 0) * extraSec, p.radius + 0.02, wH - p.radius - 0.02)
      };
    };

    const extrapProjectiles = (state.projectiles || []).map((proj) => ({
      ...proj,
      x: proj.x + (proj.vx || 0) * extraSec,
      y: clamp(proj.y + (proj.vy || 0) * extraSec, proj.radius, wH - proj.radius)
    }));

    return {
      ...state,
      players: {
        left: extrapPlayer('left'),
        center: extrapPlayer('center'),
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
  btnSideCenter.addEventListener('click', () => {
    preferredSide = 'center';
    sendMessage({ type: 'join', side: 'center' });
  });
  btnSideRight.addEventListener('click', () => {
    preferredSide = 'right';
    sendMessage({ type: 'join', side: 'right' });
  });

  btnRerollUnlocks.addEventListener('click', () => {
    if (!slotSpinning && mySide && (rerollsLeft[mySide] || 0) > 0) {
      sendMessage({ type: 'reroll_unlocks' });
    }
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

  if (btnModeToggle) {
    const modeCycle = ['auto_expand', 'open_world', 'classic'];
    btnModeToggle.addEventListener('click', () => {
      const idx = modeCycle.indexOf(gameMode);
      gameMode = modeCycle[(idx + 1) % modeCycle.length];
      updateLobbyUI();
      sendMessage({ type: 'config', gameMode });
    });
  }
  if (btnMiddleToggle) {
    const midCycle = ['right', 'center', 'left', 'rotate'];
    btnMiddleToggle.addEventListener('click', () => {
      const idx = midCycle.indexOf(middleMode);
      middleMode = midCycle[(idx + 1) % midCycle.length];
      updateLobbyUI();
      sendMessage({ type: 'config', middleMode });
    });
  }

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
      case 'KeyE':
      case 'KeyQ':
        return 'warp';
      case 'KeyF':
        return 'nova';
      case 'KeyG':
        return 'mine';
      case 'KeyR':
        return 'turret';
      case 'KeyC':
        return 'cloak';
      case 'KeyX':
        return 'salvo';
      case 'KeyV':
        return 'supernova';
      case 'KeyB':
        return 'railbeam';
      case 'KeyN':
        return 'blackhole';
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

    if (phase === 'round_over' && !manualLobbyOpen && !slotSpinning && mySide) {
      if (e.code === 'Digit1') { pickSlotUpgrade(0); return; }
      if (e.code === 'Digit2') { pickSlotUpgrade(1); return; }
      if (e.code === 'Digit3') { pickSlotUpgrade(2); return; }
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
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    const nextX = clamp(e.clientX / w, 0.0, 1.0);
    const nextY = clamp(e.clientY / h, 0.0, 1.0);
    if (
      aimY === null ||
      aimX === null ||
      Math.abs(nextY - aimY) >= AIM_EPSILON ||
      Math.abs(nextX - aimX) >= AIM_EPSILON
    ) {
      aimX = nextX;
      aimY = nextY;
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
        if (
          lastSentAimY === null ||
          lastSentAimX === null ||
          Math.abs(aimY - lastSentAimY) >= AIM_EPSILON ||
          Math.abs(aimX - lastSentAimX) >= AIM_EPSILON
        ) {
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
      if (!lowGfxMode && fps > 0 && fps < 46) {
        lowFpsStreak += 1;
        if (lowFpsStreak >= 2) {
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
