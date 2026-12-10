'use strict';

(function () {
  const SERVER_TICK_MS = 1000 / 60;
  const INPUT_HEARTBEAT_MS = 1000 / 60;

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
  let takenSides = { left: false, right: false };
  let phase = 'lobby';
  let bezelGap = 0.06;
  let scores = { left: 0, right: 0 };
  let manualLobbyOpen = false;

  // Interpolation state
  let prevState = null;
  let currState = null;
  let lastStateAt = performance.now();
  let lastFrameAt = performance.now();
  let lastInputSentAt = 0;

  // Input tracking (separate keyboard + mouse sources so releasing one doesn't cancel the other)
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

  function getViewSide() {
    return mySide || preferredSide || 'left';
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
    lastInputSentAt = performance.now();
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
      connStatus.textContent = 'Verbunden';
      connStatus.classList.add('status-connected');
    } else if (state === 'connecting') {
      connStatus.textContent = 'Verbinde…';
      connStatus.classList.add('status-connecting');
    } else {
      connStatus.textContent = 'Getrennt – Reconnect…';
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
      // Close event will trigger reconnect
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

        // Push into interpolation buffer
        if (!currState || currState.phase !== msg.phase || msg.tick < currState.tick) {
          prevState = msg;
        } else {
          prevState = currState;
        }
        currState = msg;
        lastStateAt = performance.now();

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
        renderer.handleEvent(msg, getViewSide(), bezelGap);
        audio.play(msg.event, msg);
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
    // Left side card
    const leftMine = mySide === 'left';
    const leftTakenByOther = takenSides.left && !leftMine;
    btnSideLeft.classList.toggle('is-mine', leftMine);
    btnSideLeft.classList.toggle('is-taken', leftTakenByOther);
    btnSideLeft.disabled = leftTakenByOther;
    statusSideLeft.textContent = leftMine
      ? 'Deine Seite ✓'
      : leftTakenByOther
        ? 'Belegt'
        : 'Frei';

    // Right side card
    const rightMine = mySide === 'right';
    const rightTakenByOther = takenSides.right && !rightMine;
    btnSideRight.classList.toggle('is-mine', rightMine);
    btnSideRight.classList.toggle('is-taken', rightTakenByOther);
    btnSideRight.disabled = rightTakenByOther;
    statusSideRight.textContent = rightMine
      ? 'Deine Seite ✓'
      : rightTakenByOther
        ? 'Belegt'
        : 'Frei';

    // Resume button when manually opened lobby during active session
    const canResume = phase === 'playing' || phase === 'calibration';
    btnResumeGame.classList.toggle('hidden', !canResume);
  }

  function updateHudRoleBadge() {
    hudRoleBadge.classList.remove('is-left', 'is-right');
    if (mySide === 'left') {
      hudRoleBadge.textContent = 'PC 1 · LINKS';
      hudRoleBadge.classList.add('is-left');
    } else if (mySide === 'right') {
      hudRoleBadge.textContent = 'PC 2 · RECHTS';
      hudRoleBadge.classList.add('is-right');
    } else {
      hudRoleBadge.textContent = 'ZUSCHAUER';
    }
  }

  function updateHudFromState(state) {
    hudScoreLeft.textContent = String(state.scores ? state.scores.left : 0);
    hudScoreRight.textContent = String(state.scores ? state.scores.right : 0);

    const viewSide = mySide || 'left';
    const enemySide = viewSide === 'left' ? 'right' : 'left';
    const player = state.players ? state.players[viewSide] : null;
    const enemy = state.players ? state.players[enemySide] : null;

    if (!player || state.phase === 'calibration') {
      hudHpBlock.classList.add('hidden');
      hudDashBlock.classList.add('hidden');
      hudPowerups.innerHTML = '';
      hudEnemyHp.textContent = state.phase === 'calibration' ? 'Kalibrierungsmodus' : '';
      return;
    }

    hudHpBlock.classList.remove('hidden');
    hudDashBlock.classList.remove('hidden');

    // HP Pips
    const maxHp = player.maxHp || 5;
    if (hudHpBars.childElementCount !== maxHp) {
      hudHpBars.innerHTML = '';
      for (let i = 0; i < maxHp; i += 1) {
        const pip = document.createElement('div');
        pip.className = 'hp-pip';
        hudHpBars.appendChild(pip);
      }
    }
    const sideClass = viewSide === 'right' ? 'is-right' : 'is-left';
    for (let i = 0; i < maxHp; i += 1) {
      const pip = hudHpBars.children[i];
      const active = i < player.hp;
      pip.className = `hp-pip${active ? ' active ' + sideClass : ''}`;
    }

    // Dash Cooldown Bar
    const maxCd = player.dashCooldownMax || 2.0;
    const readyRatio = clamp(1 - (player.dashCooldown || 0) / maxCd, 0, 1);
    hudDashFill.style.width = `${Math.round(readyRatio * 100)}%`;
    hudDashFill.classList.toggle('cooling', readyRatio < 0.999);

    // Active Powerup Timers
    const badges = [];
    if (player.shield > 0) {
      badges.push(`<span class="pu-badge pu-shield">SCHILD ${player.shield.toFixed(1)}s</span>`);
    }
    if (player.rapidFire > 0) {
      badges.push(`<span class="pu-badge pu-rapid">RAPID ${player.rapidFire.toFixed(1)}s</span>`);
    }
    if (player.tripleShot > 0) {
      badges.push(`<span class="pu-badge pu-triple">TRIPLE ${player.tripleShot.toFixed(1)}s</span>`);
    }
    hudPowerups.innerHTML = badges.join('');

    // Opponent HP compact indicator
    if (enemy) {
      const enemyLabel = enemySide === 'left' ? 'PC 1' : 'PC 2';
      hudEnemyHp.textContent = `Gegner (${enemyLabel}): ${enemy.hp}/${enemy.maxHp} HP`;
    } else {
      hudEnemyHp.textContent = '';
    }
  }

  function updateRoundOverUI(state) {
    const winner = state.winner;
    roundScoreLeft.textContent = String(state.scores ? state.scores.left : scores.left);
    roundScoreRight.textContent = String(state.scores ? state.scores.right : scores.right);

    roundWinnerTitle.classList.remove('side-left-text', 'side-right-text');
    if (winner === 'left') {
      roundWinnerTitle.textContent = 'PC 1 (LINKS) GEWINNT!';
      roundWinnerTitle.classList.add('side-left-text');
    } else if (winner === 'right') {
      roundWinnerTitle.textContent = 'PC 2 (RECHTS) GEWINNT!';
      roundWinnerTitle.classList.add('side-right-text');
    } else {
      roundWinnerTitle.textContent = 'RUNDE BEENDET';
    }

    if (mySide && winner) {
      roundSublabel.textContent = mySide === winner ? 'SIEG!' : 'NIEDERLAGE';
    } else {
      roundSublabel.textContent = 'RUNDE BEENDET';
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
    const icon = audio.isMuted() ? '🔇' : '🔊';
    btnHudMute.textContent = icon;
    btnLobbyMute.textContent = icon;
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

  // ==================== INTERPOLATION ====================
  function buildInterpolatedState(now) {
    if (!currState) return null;
    if (!prevState || prevState === currState) return currState;

    const alpha = clamp((now - lastStateAt) / SERVER_TICK_MS, 0, 1.25);

    const interpPlayer = (side) => {
      const a = prevState.players && prevState.players[side];
      const b = currState.players && currState.players[side];
      if (!b) return null;
      if (!a || !a.alive || !b.alive) return b;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      if (dist > 0.35) return b; // Skip interpolation on teleport/respawn
      return {
        ...b,
        x: lerp(a.x, b.x, alpha),
        y: lerp(a.y, b.y, alpha)
      };
    };

    const prevProjMap = new Map();
    if (Array.isArray(prevState.projectiles)) {
      for (const p of prevState.projectiles) {
        prevProjMap.set(p.id, p);
      }
    }

    const interpProjectiles = (currState.projectiles || []).map((proj) => {
      const prev = prevProjMap.get(proj.id);
      if (prev) {
        const dist = Math.hypot(proj.x - prev.x, proj.y - prev.y);
        if (dist < 0.25) {
          return {
            ...proj,
            x: lerp(prev.x, proj.x, alpha),
            y: lerp(prev.y, proj.y, alpha)
          };
        }
      } else if (typeof proj.prevX === 'number' && typeof proj.prevY === 'number') {
        return {
          ...proj,
          x: lerp(proj.prevX, proj.x, clamp(alpha, 0, 1)),
          y: lerp(proj.prevY, proj.y, clamp(alpha, 0, 1))
        };
      }
      return proj;
    });

    return {
      ...currState,
      players: {
        left: interpPlayer('left'),
        right: interpPlayer('right')
      },
      projectiles: interpProjectiles
    };
  }

  // ==================== EVENT LISTENERS ====================
  function unlockAudioOnce() {
    audio.unlock();
  }
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
  window.addEventListener('keydown', unlockAudioOnce, { passive: true });

  window.addEventListener('resize', () => {
    renderer.resize();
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
    aimY = clamp(e.clientY / h, 0.0, 1.0);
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

    // 60 Hz input heartbeat while playing so aimY and held keys stay fresh
    if (phase === 'playing' && !manualLobbyOpen && mySide) {
      if (now - lastInputSentAt >= INPUT_HEARTBEAT_MS) {
        sendInputNow();
      }
    }

    const renderState = buildInterpolatedState(now);
    renderer.render(renderState, dt, getViewSide(), now);

    requestAnimationFrame(frame);
  }

  // ==================== BOOTSTRAP ====================
  updateMuteButtons();
  updateHudRoleBadge();
  updateLobbyUI();
  updateOverlayVisibility();
  loadLanInfo();
  connectWebSocket();
  requestAnimationFrame(frame);
})();
