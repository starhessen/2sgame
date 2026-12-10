'use strict';

const DEFAULT_BEZEL_GAP = 0.06;
const MIN_BEZEL_GAP = 0.0;
const MAX_BEZEL_GAP = 0.25;

const ALL_SIDES = ['left', 'center', 'right'];
const GAME_MODES = ['auto_expand', 'open_world', 'classic'];
const MIDDLE_MODES = ['right', 'center', 'left', 'rotate'];

const PLAYER_RADIUS = 0.032;
const WALL_MARGIN = 0.02;
const MAX_HP = 5;
const PLAYER_SPEED = 0.55;
const OPEN_WORLD_SPEED_MULT = 1.2;
const DASH_DURATION = 0.16;
const DASH_SPEED_MULT = 3.2;
const DASH_COOLDOWN = 2.0;
const AFTERBURNER_DASH_COOLDOWN = 1.3;
const SHOOT_COOLDOWN = 0.28;
const RAPID_SHOOT_COOLDOWN = 0.13;
const MEGA_SHOOT_COOLDOWN = 0.52;

const LASER_SPEED = 1.35;
const LASER_RADIUS = 0.012;
const MEGA_LASER_SPEED = 1.18;
const MEGA_LASER_RADIUS = 0.044;
const HOMING_TURN_RATE = 2.5;
const MAX_BOUNCES = 3;
const MAX_AIM_ANGLE = 0.49;
const TRIPLE_SPREAD_ANGLE = 0.14;

const POWERUP_RADIUS = 0.024;
const POWERUP_INTERVAL = 4.2;
const MAX_POWERUPS = 3;
const MAX_POWERUPS_OPEN_WORLD = 5;
const POWERUP_KINDS = [
  'shield',
  'rapid',
  'triple',
  'heal',
  'megalaser',
  'wormhole',
  'homing',
  'emp',
  'overdrive',
  'reflect',
  'nova_burst',
  'vortex',
  'pierce',
  'freeze'
];
const SHIELD_DURATION = 8.0;
const RAPID_DURATION = 6.0;
const TRIPLE_DURATION = 6.0;
const MEGA_LASER_DURATION = 5.0;
const WORMHOLE_DURATION = 4.5;
const HOMING_DURATION = 6.0;
const SLOW_DURATION = 4.0;
const SLOW_SPEED_MULT = 0.5;
const OVERDRIVE_DURATION = 5.5;
const REFLECT_DURATION = 4.5;
const VORTEX_DURATION = 5.5;
const PIERCE_DURATION = 6.0;
const FREEZE_DURATION = 1.8;
const FREEZE_SPEED_MULT = 0.4;

const EXPAND_TRIGGER_SEC = 15.0;
const EXPAND_DURATION_SEC = 3.5;
const OPEN_WORLD_WIDTH = 4.2;
const EXPANDED_HEIGHT = 2.4;
const OBSTACLE_COUNT = 9;
const OBSTACLE_HP = 3;
const PORTAL_RADIUS = 0.055;
const PORTAL_COOLDOWN = 1.6;
const BOOST_GATE_RADIUS = 0.085;
const NEBULA_RADIUS = 0.26;
const BEACON_RADIUS = 0.2;
const BEACON_CAPTURE_TIME = 3.2;
const BEACON_COOLDOWN = 12.0;

const WARP_COOLDOWN = 9.0;
const NOVA_COOLDOWN = 10.0;
const MINE_COOLDOWN = 8.0;
const TURRET_COOLDOWN = 11.0;
const TURRET_LIFETIME = 8.0;
const TURRET_FIRE_INTERVAL = 1.45;
const CLOAK_COOLDOWN = 11.0;
const CLOAK_DURATION = 2.4;
const SALVO_COOLDOWN = 13.0;
const DRONE_FIRE_INTERVAL = 2.2;
const SUPERNOVA_COOLDOWN = 18.0;
const SUPERNOVA_CHARGE_TIME = 0.85;
const RAILBEAM_COOLDOWN = 15.0;
const RAILBEAM_CHARGE_TIME = 0.55;
const RAILBEAM_FIRE_TIME = 0.35;
const BLACKHOLE_COOLDOWN = 16.0;
const BLACKHOLE_LIFETIME = 4.8;
const BLACKHOLE_RADIUS = 0.34;
const MINE_TRIGGER_RADIUS = 0.085;
const MINE_RADIUS = 0.02;
const MINE_LIFETIME = 14.0;

const CALIBRATION_SPEED = 0.85;
const CALIBRATION_RADIUS = 0.016;

const UNLOCK_CATALOG = [
  {
    id: 'twin_blaster',
    name: 'ZWILLINGS-KANONE',
    desc: 'Feuert 2 parallele Laser pro Schuss',
    type: 'passive',
    key: null
  },
  {
    id: 'afterburner_shield',
    name: 'HYPER-SCHILD DASH',
    desc: 'Dash-CD 1.3s + 0.45s Schildpuls beim Dash',
    type: 'passive',
    key: null
  },
  {
    id: 'overcharge_hull',
    name: 'PANZER-HÜLLE',
    desc: '+2 Max-HP & 3s Start-Schild jede Runde',
    type: 'passive',
    key: null
  },
  {
    id: 'ricochet_pro',
    name: 'PRISMA-ABPRALLER',
    desc: '+2 Extra-Abpraller & +14% Lasertempo',
    type: 'passive',
    key: null
  },
  {
    id: 'wing_drones',
    name: 'BEGLEIT-DROHNE',
    desc: 'Auto-Drohne umkreist & feuert alle 2.2s',
    type: 'passive',
    key: null
  },
  {
    id: 'overclock_thrusters',
    name: 'OVERCLOCK-SCHUB',
    desc: '+18% Schiffstempo & +12% Feuerrate',
    type: 'passive',
    key: null
  },
  {
    id: 'vampire_siphon',
    name: 'VAMPIR-REAKTOR',
    desc: 'Jeder 3. Treffer heilt +1 HP (oder +1.5s Schild)',
    type: 'passive',
    key: null
  },
  {
    id: 'split_burst',
    name: 'SPLITTER-PRISMA',
    desc: 'Erster Wand-/Astero-Abprall teilt Laser in 2',
    type: 'passive',
    key: null
  },
  {
    id: 'warp_drive',
    name: 'TAKTIK-WARP',
    desc: '[E/Q] Sprung zum Gegner oder Langstrecken-Blink',
    type: 'active',
    key: 'E'
  },
  {
    id: 'ion_nova',
    name: 'IONEN-NOVA',
    desc: '[F] Löscht nahe Laser & verlangsamt Gegner',
    type: 'active',
    key: 'F'
  },
  {
    id: 'plasma_mines',
    name: 'GRAV-MINEN',
    desc: '[G] Legt Annäherungs-Minen im Sektor ab',
    type: 'active',
    key: 'G'
  },
  {
    id: 'turret_beacon',
    name: 'GESCHÜTZ-BOJE',
    desc: '[R] Platziert Auto-Geschütz (8s / alle 1.45s)',
    type: 'active',
    key: 'R'
  },
  {
    id: 'phase_cloak',
    name: 'PHASEN-TARNUNG',
    desc: '[C] 2.4s unsichtbar (+20% Tempo, endet bei Schuss)',
    type: 'active',
    key: 'C'
  },
  {
    id: 'orbital_beam',
    name: 'ORBITAL-SALVE',
    desc: '[X] Feuert 5-fach Laser-Sperrfeuer in Blickrichtung',
    type: 'active',
    key: 'X'
  },
  {
    id: 'supernova_detonator',
    name: 'SUPERNOVA-KERN',
    desc: '[V] Lädt 0.85s -> GANZER BILDSCHIRM EXPLODIERT (2 DMG + räumt alles)',
    type: 'ultimate',
    key: 'V'
  },
  {
    id: 'hyper_railbeam',
    name: 'TODESSTERN-STRAHL',
    desc: '[B] 0.55s Zielstrahl -> Mega-Laser über gesamte Arena (2 DMG)',
    type: 'ultimate',
    key: 'B'
  },
  {
    id: 'black_hole_singularity',
    name: 'SCHWARZES LOCH',
    desc: '[N] Startet Gravitations-Singularität: zieht Gegner & Laser ein',
    type: 'ultimate',
    key: 'N'
  }
];

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function r4(n) {
  return Math.round(n * 10000) / 10000;
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

function emptyKeys() {
  return {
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
}

function distSqPointToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) {
    const ex = px - x1;
    const ey = py - y1;
    return ex * ex + ey * ey;
  }
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  const ex = px - cx;
  const ey = py - cy;
  return ex * ex + ey * ey;
}

class GameEngine {
  /**
   * Authoritative 60 Hz Cross-Screen Duel simulation engine (2P & 3P + Open-World + Slot Unlocks).
   */
  constructor() {
    this.bezelGap = DEFAULT_BEZEL_GAP;
    this.screenCount = 2;
    this.activeSides = ['left', 'right'];

    this.gameMode = 'auto_expand';
    this.middleMode = 'right';
    this.rotateIndex = 0;
    this.currentMiddleSide = 'right';
    this.sectorOrder = ['left', 'right'];

    this.worldWidth = this.baseWorldWidth();
    this.worldHeight = 1.0;

    this.phase = 'lobby';
    this.tick = 0;
    this.roundTime = 0;
    this.arenaExpanded = false;
    this.expandProgress = 0;

    this.scores = { left: 0, center: 0, right: 0 };
    this.winner = null;

    this.unlocks = { left: [], center: [], right: [] };
    this.pendingUnlocks = { left: 0, center: 0, right: 0 };
    this.unlockOffers = { left: [], center: [], right: [] };
    this.rerollsLeft = { left: 0, center: 0, right: 0 };

    this.nextProjectileId = 1;
    this.nextPowerupId = 1;
    this.nextObstacleId = 1;
    this.nextMineId = 1;
    this.nextPortalId = 1;
    this.nextTurretId = 1;
    this.nextBeamId = 1;
    this.nextBlackHoleId = 1;
    this.powerupTimer = 0;
    this.nextPowerupIndex = 0;
    this.obstacleRespawnTimer = 0;

    this.inputs = {
      left: { keys: emptyKeys(), aimY: null, aimX: null, aimWorld: null },
      center: { keys: emptyKeys(), aimY: null, aimX: null, aimWorld: null },
      right: { keys: emptyKeys(), aimY: null, aimX: null, aimWorld: null }
    };

    this.players = {
      left: this._createPlayer('left', true),
      center: this._createPlayer('center', false),
      right: this._createPlayer('right', true)
    };
    this.projectiles = [];
    this.powerups = [];
    this.obstacles = [];
    this.mines = [];
    this.portals = [];
    this.turrets = [];
    this.beams = [];
    this.blackHoles = [];
    this.nebulaZones = [];
    this.boostGates = [];
    this.sectorBeacon = null;
  }

  baseWorldWidth() {
    return this.screenCount + (this.screenCount - 1) * this.bezelGap;
  }

  _computeSectorOrder() {
    if (this.screenCount === 2) {
      this.currentMiddleSide = 'right';
      return ['left', 'right'];
    }
    const rotateSeq = ['right', 'center', 'left'];
    const mid =
      this.middleMode === 'rotate'
        ? rotateSeq[this.rotateIndex % rotateSeq.length]
        : ALL_SIDES.includes(this.middleMode)
          ? this.middleMode
          : 'right';
    this.currentMiddleSide = mid;
    const others = ALL_SIDES.filter((s) => s !== mid);
    return [others[0], mid, others[1]];
  }

  _refreshSectorOrder() {
    const prevOrder = this.sectorOrder.slice();
    this.sectorOrder = this._computeSectorOrder();
    if (!this.arenaExpanded) {
      for (const side of this.activeSides) {
        const p = this.players[side];
        if (!p) continue;
        const oldIdx = prevOrder.indexOf(side);
        const newIdx = this._getScreenIndex(side);
        if (oldIdx >= 0 && oldIdx !== newIdx) {
          const relX = p.x - oldIdx * (1.0 + this.bezelGap);
          p.x = newIdx * (1.0 + this.bezelGap) + relX;
          p.facing = newIdx === this.screenCount - 1 ? -1 : 1;
        }
        this._clampPlayerPosition(side, p);
      }
    }
  }

  _getScreenIndex(side) {
    const idx = this.sectorOrder.indexOf(side);
    return idx >= 0 ? idx : 0;
  }

  _hasUnlock(side, upgradeId) {
    return Array.isArray(this.unlocks[side]) && this.unlocks[side].includes(upgradeId);
  }

  _createPlayer(side, alive = true, customX = null, customY = 0.5) {
    const screenIdx = this._getScreenIndex(side);
    const screenLeft = screenIdx * (1.0 + this.bezelGap);
    let startX = screenLeft + 0.5;
    let facing = 1;
    if (screenIdx === 0) {
      startX = screenLeft + 0.15;
      facing = 1;
    } else if (screenIdx === this.screenCount - 1) {
      startX = screenLeft + 0.85;
      facing = -1;
    }

    if (typeof customX === 'number') {
      startX = customX;
    }

    const overcharged = this._hasUnlock(side, 'overcharge_hull');
    const afterburner = this._hasUnlock(side, 'afterburner_shield');
    const maxHp = overcharged ? MAX_HP + 2 : MAX_HP;

    return {
      x: startX,
      y: customY,
      vx: 0,
      vy: 0,
      radius: PLAYER_RADIUS,
      hp: maxHp,
      maxHp,
      alive,
      dashCooldown: 0,
      dashCooldownMax: afterburner ? AFTERBURNER_DASH_COOLDOWN : DASH_COOLDOWN,
      dashTimer: 0,
      dashDirX: facing,
      dashDirY: 0,
      shootCooldown: 0,
      shield: overcharged ? 3.0 : 0,
      rapidFire: 0,
      tripleShot: 0,
      megaLaser: 0,
      wormhole: 0,
      homing: 0,
      slowed: 0,
      cloak: 0,
      overdrive: 0,
      reflect: 0,
      vortex: 0,
      pierce: 0,
      frozen: 0,
      portalCooldown: 0,
      hitCounter: 0,
      facing,
      aimY: null,
      aimAngle: facing >= 0 ? 0 : Math.PI,
      hasDrone: this._hasUnlock(side, 'wing_drones'),
      droneAngle: screenIdx === this.screenCount - 1 ? Math.PI : 0,
      droneFireCooldown: 1.0,
      warpCooldown: 0,
      warpCooldownMax: WARP_COOLDOWN,
      novaCooldown: 0,
      novaCooldownMax: NOVA_COOLDOWN,
      mineCooldown: 0,
      mineCooldownMax: MINE_COOLDOWN,
      turretCooldown: 0,
      turretCooldownMax: TURRET_COOLDOWN,
      cloakCooldown: 0,
      cloakCooldownMax: CLOAK_COOLDOWN,
      salvoCooldown: 0,
      salvoCooldownMax: SALVO_COOLDOWN,
      supernovaCooldown: 0,
      supernovaCooldownMax: SUPERNOVA_COOLDOWN,
      supernovaCharge: 0,
      railbeamCooldown: 0,
      railbeamCooldownMax: RAILBEAM_COOLDOWN,
      blackholeCooldown: 0,
      blackholeCooldownMax: BLACKHOLE_COOLDOWN,
      boostTimer: 0,
      boostGateCooldown: 0,
      inNebula: false
    };
  }

  _clampPlayerPosition(side, player) {
    const minY = player.radius + WALL_MARGIN;
    const maxY = this.worldHeight - player.radius - WALL_MARGIN;
    player.y = clamp(player.y, minY, maxY);

    if (this.arenaExpanded || player.wormhole > 0) {
      const minX = player.radius + WALL_MARGIN;
      const maxX = this.worldWidth - player.radius - WALL_MARGIN;
      player.x = clamp(player.x, minX, maxX);
      return;
    }

    const screenIdx = this._getScreenIndex(side);
    const screenLeft = screenIdx * (1.0 + this.bezelGap);
    const minX = screenLeft + player.radius + WALL_MARGIN;
    const maxX = screenLeft + 1.0 - player.radius - WALL_MARGIN;
    player.x = clamp(player.x, minX, maxX);
  }

  /**
   * Sets bezel gap in [0.0, 0.25] and updates world width and side bounds.
   */
  setBezelGap(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return this.bezelGap;
    const prevGap = this.bezelGap;
    this.bezelGap = clamp(Math.round(num * 1000) / 1000, MIN_BEZEL_GAP, MAX_BEZEL_GAP);

    if (!this.arenaExpanded) {
      this.worldWidth = this.baseWorldWidth();
    }

    const delta = this.bezelGap - prevGap;
    if (delta !== 0 && !this.arenaExpanded) {
      for (const side of this.activeSides) {
        const idx = this._getScreenIndex(side);
        if (idx > 0) {
          this.players[side].x += delta * idx;
          this._clampPlayerPosition(side, this.players[side]);
        }
      }
      for (const pu of this.powerups) {
        if (pu.x > 1.0) {
          pu.x = clamp(pu.x + delta, 1.0 + this.bezelGap + 0.08, this.worldWidth - 0.08);
        }
      }
    }
    return this.bezelGap;
  }

  /**
   * Sets match expansion mode ('auto_expand', 'open_world', 'classic').
   */
  setGameMode(mode) {
    if (GAME_MODES.includes(mode)) {
      this.gameMode = mode;
    }
    return this.gameMode;
  }

  /**
   * Sets which player occupies the center monitor in 3-player mode.
   */
  setMiddleMode(mode) {
    if (MIDDLE_MODES.includes(mode)) {
      this.middleMode = mode;
      this._refreshSectorOrder();
    }
    return this.middleMode;
  }

  /**
   * Stores sanitized input state for a player side.
   */
  setInput(side, keys = {}, aimY = null, aimX = null, aimWorld = null) {
    if (!ALL_SIDES.includes(side)) return;
    const target = this.inputs[side];
    target.keys = {
      up: Boolean(keys && keys.up),
      down: Boolean(keys && keys.down),
      left: Boolean(keys && keys.left),
      right: Boolean(keys && keys.right),
      shoot: Boolean(keys && keys.shoot),
      dash: Boolean(keys && keys.dash),
      warp: Boolean(keys && keys.warp),
      nova: Boolean(keys && keys.nova),
      mine: Boolean(keys && keys.mine),
      turret: Boolean(keys && keys.turret),
      cloak: Boolean(keys && keys.cloak),
      salvo: Boolean(keys && keys.salvo),
      supernova: Boolean(keys && keys.supernova),
      railbeam: Boolean(keys && keys.railbeam),
      blackhole: Boolean(keys && keys.blackhole)
    };
    if (aimY === null || aimY === undefined) {
      target.aimY = null;
    } else {
      const parsedY = Number(aimY);
      target.aimY = Number.isFinite(parsedY) ? clamp(parsedY, 0.0, 1.0) : null;
    }
    if (aimX === null || aimX === undefined) {
      target.aimX = null;
    } else {
      const parsedX = Number(aimX);
      target.aimX = Number.isFinite(parsedX) ? clamp(parsedX, 0.0, 1.0) : null;
    }
    if (
      aimWorld &&
      typeof aimWorld === 'object' &&
      Number.isFinite(Number(aimWorld.x)) &&
      Number.isFinite(Number(aimWorld.y))
    ) {
      target.aimWorld = { x: Number(aimWorld.x), y: Number(aimWorld.y) };
    } else {
      target.aimWorld = null;
    }
  }

  /**
   * Resets a player's input state.
   */
  clearInput(side) {
    if (!ALL_SIDES.includes(side)) return;
    this.inputs[side] = { keys: emptyKeys(), aimY: null, aimX: null, aimWorld: null };
  }

  /**
   * Rolls up to 3 unowned upgrades for the slot machine picker.
   */
  rollUnlockOffers(side, excludePrevious = false) {
    if (!ALL_SIDES.includes(side)) return [];
    const owned = new Set(this.unlocks[side] || []);
    const locked = UNLOCK_CATALOG.filter((u) => !owned.has(u.id));
    if (locked.length === 0) {
      this.unlockOffers[side] = [];
      return [];
    }

    const prevSet = new Set(this.unlockOffers[side] || []);
    let pool = locked;
    if (excludePrevious && locked.length > 3) {
      const fresh = locked.filter((u) => !prevSet.has(u.id));
      if (fresh.length >= 3) {
        pool = fresh;
      }
    }

    const shuffled = pool.slice();
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }

    const pickedItems = shuffled.slice(0, 3);
    const lockedUltimates = pool.filter((u) => u.type === 'ultimate');
    if (
      locked.length > 3 &&
      lockedUltimates.length > 0 &&
      !pickedItems.some((u) => u.type === 'ultimate') &&
      Math.random() < 0.45
    ) {
      pickedItems[2] = lockedUltimates[Math.floor(Math.random() * lockedUltimates.length)];
    }

    const picked = pickedItems.map((u) => u.id);
    this.unlockOffers[side] = picked;
    return picked;
  }

  /**
   * Re-rolls slot offers if the player still has a reroll available.
   */
  rerollUnlocks(side) {
    if (!ALL_SIDES.includes(side)) return { ok: false, message: 'Invalid side' };
    if (this.pendingUnlocks[side] <= 0) {
      return { ok: false, message: 'No pending unlock' };
    }
    if (this.rerollsLeft[side] <= 0) {
      return { ok: false, message: 'No rerolls remaining' };
    }
    this.rerollsLeft[side] -= 1;
    const offers = this.rollUnlockOffers(side, true);
    return { ok: true, offers };
  }

  /**
   * Installs an upgrade from the slot machine onto the player's ship for this match.
   */
  unlockUpgrade(side, upgradeId) {
    if (!ALL_SIDES.includes(side)) return { ok: false, message: 'Invalid side' };
    if (this.pendingUnlocks[side] <= 0) {
      return { ok: false, message: 'No pending unlock' };
    }
    const valid = UNLOCK_CATALOG.find((u) => u.id === upgradeId);
    if (!valid) {
      return { ok: false, message: 'Unknown upgrade' };
    }
    if (this._hasUnlock(side, upgradeId)) {
      return { ok: false, message: 'Upgrade already unlocked' };
    }
    const offers = this.unlockOffers[side];
    if (Array.isArray(offers) && offers.length > 0 && !offers.includes(upgradeId)) {
      return { ok: false, message: 'Upgrade not in current slot offer' };
    }

    this.unlocks[side].push(upgradeId);
    this.pendingUnlocks[side] -= 1;

    if (this.pendingUnlocks[side] > 0) {
      this.rollUnlockOffers(side);
    } else {
      this.unlockOffers[side] = [];
      this.rerollsLeft[side] = 0;
    }

    return { ok: true, upgrade: valid };
  }

  /**
   * Starts bezel calibration mode with a horizontal test laser crossing all active screens.
   */
  startCalibration(takenSides = null) {
    this.screenCount = takenSides && takenSides.center ? 3 : 2;
    this.activeSides = this.screenCount === 3 ? ['left', 'center', 'right'] : ['left', 'right'];
    this.sectorOrder = this._computeSectorOrder();
    this.arenaExpanded = false;
    this.expandProgress = 0;
    this.roundTime = 0;
    this.worldHeight = 1.0;
    this.worldWidth = this.baseWorldWidth();
    this.phase = 'calibration';
    this.winner = null;
    this.projectiles = [
      {
        id: this.nextProjectileId++,
        owner: 'calibration',
        kind: 'calibration',
        x: 0.05,
        y: 0.5,
        prevX: 0.05,
        prevY: 0.5,
        vx: CALIBRATION_SPEED,
        vy: 0,
        radius: CALIBRATION_RADIUS,
        bounces: 0,
        maxBounces: MAX_BOUNCES
      }
    ];
    this.powerups = [];
    this.obstacles = [];
    this.mines = [];
    this.portals = [];
    this.turrets = [];
    this.beams = [];
    this.blackHoles = [];
    this.nebulaZones = [];
    this.boostGates = [];
    this.sectorBeacon = null;
  }

  /**
   * Starts a match round; optionally resets scores and unlocks.
   */
  startMatch(resetScores = true, takenSides = null) {
    if (resetScores) {
      this.scores = { left: 0, center: 0, right: 0 };
      this.unlocks = { left: [], center: [], right: [] };
      this.pendingUnlocks = { left: 0, center: 0, right: 0 };
      this.unlockOffers = { left: [], center: [], right: [] };
      this.rerollsLeft = { left: 0, center: 0, right: 0 };
      this.rotateIndex = 0;
      this.screenCount = takenSides && takenSides.center ? 3 : 2;
    } else if (takenSides && takenSides.center) {
      this.screenCount = 3;
    }

    this.activeSides = this.screenCount === 3 ? ['left', 'center', 'right'] : ['left', 'right'];
    this.sectorOrder = this._computeSectorOrder();
    this.roundTime = 0;
    this.winner = null;
    this.phase = 'playing';
    this.projectiles = [];
    this.powerups = [];
    this.obstacles = [];
    this.mines = [];
    this.portals = [];
    this.turrets = [];
    this.beams = [];
    this.blackHoles = [];
    this.nebulaZones = [];
    this.boostGates = [];
    this.sectorBeacon = null;
    this.powerupTimer = 0;
    this.nextPowerupIndex = 0;
    this.obstacleRespawnTimer = 0;

    if (this.gameMode === 'open_world') {
      const targetW = Math.max(OPEN_WORLD_WIDTH, this.baseWorldWidth() * 1.45);
      const targetH = EXPANDED_HEIGHT;
      this.arenaExpanded = true;
      this.expandProgress = 1;
      this.worldWidth = targetW;
      this.worldHeight = targetH;

      const slotX =
        this.screenCount === 3
          ? [0.45, targetW * 0.5, targetW - 0.45]
          : [0.45, targetW - 0.45];

      this.players = {
        left: this._createPlayer('left', false),
        center: this._createPlayer('center', false),
        right: this._createPlayer('right', false)
      };
      for (let i = 0; i < this.sectorOrder.length; i += 1) {
        const s = this.sectorOrder[i];
        const p = this._createPlayer(s, true, slotX[i], targetH * 0.5);
        p.facing = i === this.sectorOrder.length - 1 ? -1 : 1;
        p.aimAngle = p.facing >= 0 ? 0 : Math.PI;
        this.players[s] = p;
      }

      this._spawnObstacles(targetW, targetH);
      this._spawnPortals(targetW, targetH);
      this._spawnOpenWorldLandmarks(targetW, targetH);
    } else {
      this.arenaExpanded = false;
      this.expandProgress = 0;
      this.worldHeight = 1.0;
      this.worldWidth = this.baseWorldWidth();

      this.players = {
        left: this._createPlayer('left', true),
        center: this._createPlayer('center', this.screenCount === 3),
        right: this._createPlayer('right', true)
      };
    }
  }

  /**
   * Starts next round while keeping accumulated scores and unlocked techs.
   */
  rematch(takenSides = null) {
    if (this.middleMode === 'rotate' && this.screenCount === 3) {
      this.rotateIndex = (this.rotateIndex + 1) % 3;
    }
    this.startMatch(false, takenSides);
  }

  /**
   * Advances simulation by dt seconds and returns emitted events and lobbyChanged flag.
   */
  step(dt) {
    const events = [];
    let lobbyChanged = false;
    this.tick += 1;

    if (this.phase === 'calibration') {
      this._stepCalibration(dt, events);
    } else if (this.phase === 'playing') {
      lobbyChanged = this._stepPlaying(dt, events);
    }

    return { events, lobbyChanged };
  }

  _stepCalibration(dt, events) {
    for (const proj of this.projectiles) {
      proj.prevX = proj.x;
      proj.prevY = proj.y;
      proj.x += proj.vx * dt;
      proj.y = 0.5;

      if (proj.x <= proj.radius) {
        proj.x = proj.radius;
        proj.vx = Math.abs(CALIBRATION_SPEED);
        proj.bounces += 1;
        events.push(this._makeEvent('bounce', proj.x, proj.y, 'left', null, null));
      } else if (proj.x >= this.worldWidth - proj.radius) {
        proj.x = this.worldWidth - proj.radius;
        proj.vx = -Math.abs(CALIBRATION_SPEED);
        proj.bounces += 1;
        events.push(this._makeEvent('bounce', proj.x, proj.y, 'right', null, null));
      }
    }
  }

  _stepPlaying(dt, events) {
    let lobbyChanged = false;
    this.roundTime += dt;

    if (
      this.gameMode === 'auto_expand' &&
      !this.arenaExpanded &&
      this.roundTime >= EXPAND_TRIGGER_SEC
    ) {
      this._triggerArenaExpansion(events);
    }
    if (this.arenaExpanded && this.expandProgress < 1) {
      this._stepArenaExpansion(dt);
    }

    for (const side of this.activeSides) {
      this._updatePlayer(side, dt, events);
    }

    if (this.arenaExpanded) {
      this._updateObstacles(dt);
      this._updatePortals(dt, events);
      this._updateOpenWorldLandmarks(dt, events);
    }

    this._updateBlackHoles(dt, events);
    this._updateBeams(dt, events);
    this._updateTurrets(dt, events);
    this._updateMines(dt, events);
    this._updateProjectiles(dt, events);

    if (this.phase === 'playing') {
      this._updatePowerups(dt, events);
    } else {
      lobbyChanged = true;
    }

    return lobbyChanged;
  }

  _createAsteroid(x, y, vx, vy, radius) {
    return {
      id: this.nextObstacleId++,
      x,
      y,
      vx,
      vy,
      radius,
      hp: OBSTACLE_HP,
      maxHp: OBSTACLE_HP,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.7
    };
  }

  _spawnObstacles(targetW, targetH) {
    this.obstacles = [];
    for (let i = 0; i < OBSTACLE_COUNT; i += 1) {
      const r = 0.055 + Math.random() * 0.045;
      let ox = 0.35 + ((i + 0.5) / OBSTACLE_COUNT) * (targetW - 0.7);
      let oy = 0.3 + Math.random() * (targetH - 0.6);
      ox += (Math.random() - 0.5) * 0.22;
      ox = clamp(ox, r + 0.14, targetW - r - 0.14);

      for (const side of this.activeSides) {
        const p = this.players[side];
        if (!p.alive) continue;
        const dx = ox - p.x;
        const dy = oy - p.y;
        if (Math.hypot(dx, dy) < r + 0.28) {
          oy = oy < targetH * 0.5 ? oy + 0.42 : oy - 0.42;
          oy = clamp(oy, r + 0.14, targetH - r - 0.14);
        }
      }

      const speed = 0.03 + Math.random() * 0.045;
      const dir = Math.random() * Math.PI * 2;
      this.obstacles.push(
        this._createAsteroid(ox, oy, Math.cos(dir) * speed, Math.sin(dir) * speed, r)
      );
    }
  }

  _spawnPortals(targetW, targetH) {
    const idA = this.nextPortalId++;
    const idB = this.nextPortalId++;
    this.portals = [
      {
        id: idA,
        targetId: idB,
        x: targetW * 0.24,
        y: targetH * 0.28,
        radius: PORTAL_RADIUS
      },
      {
        id: idB,
        targetId: idA,
        x: targetW * 0.76,
        y: targetH * 0.72,
        radius: PORTAL_RADIUS
      }
    ];
  }

  _spawnOpenWorldLandmarks(targetW, targetH) {
    this.nebulaZones = [
      { id: 1, kind: 'amber', x: targetW * 0.3, y: targetH * 0.72, r: NEBULA_RADIUS },
      { id: 2, kind: 'teal', x: targetW * 0.7, y: targetH * 0.28, r: NEBULA_RADIUS }
    ];
    this.boostGates = [
      { id: 1, x: targetW * 0.5, y: targetH * 0.2, r: BOOST_GATE_RADIUS, angle: 0 },
      { id: 2, x: targetW * 0.5, y: targetH * 0.8, r: BOOST_GATE_RADIUS, angle: Math.PI }
    ];
    this.sectorBeacon = {
      x: targetW * 0.5,
      y: targetH * 0.5,
      r: BEACON_RADIUS,
      owner: null,
      progress: 0,
      cooldown: 0
    };
  }

  _updateOpenWorldLandmarks(dt, events) {
    for (const side of this.activeSides) {
      const player = this.players[side];
      if (!player || !player.alive) {
        if (player) player.inNebula = false;
        continue;
      }

      let insideNebula = false;
      for (const nb of this.nebulaZones) {
        const dx = player.x - nb.x;
        const dy = player.y - nb.y;
        if (dx * dx + dy * dy <= nb.r * nb.r) {
          insideNebula = true;
          break;
        }
      }
      player.inNebula = insideNebula;
      if (insideNebula && player.dashCooldown > 0) {
        player.dashCooldown = Math.max(0, player.dashCooldown - dt * 0.35);
      }

      if (player.boostGateCooldown <= 0) {
        for (const gate of this.boostGates) {
          const dx = player.x - gate.x;
          const dy = player.y - gate.y;
          const hitR = gate.r + player.radius;
          if (dx * dx + dy * dy <= hitR * hitR) {
            player.boostTimer = 2.2;
            player.dashCooldown = 0;
            player.boostGateCooldown = 1.8;
            events.push(this._makeEvent('dash', gate.x, gate.y, side, null, 'boost_gate'));
            break;
          }
        }
      }
    }

    const beacon = this.sectorBeacon;
    if (!beacon) return;

    if (beacon.cooldown > 0) {
      beacon.cooldown = Math.max(0, beacon.cooldown - dt);
      return;
    }

    const insideSides = [];
    for (const side of this.activeSides) {
      const player = this.players[side];
      if (!player || !player.alive) continue;
      const dx = player.x - beacon.x;
      const dy = player.y - beacon.y;
      if (dx * dx + dy * dy <= beacon.r * beacon.r) {
        insideSides.push(side);
      }
    }

    if (insideSides.length === 1) {
      const capSide = insideSides[0];
      beacon.owner = capSide;
      beacon.progress = Math.min(1, beacon.progress + dt / BEACON_CAPTURE_TIME);
      if (beacon.progress >= 1) {
        const capPlayer = this.players[capSide];
        if (capPlayer.hp < capPlayer.maxHp) {
          capPlayer.hp = Math.min(capPlayer.maxHp, capPlayer.hp + 1);
        } else {
          capPlayer.shield = Math.max(capPlayer.shield, 6.0);
        }
        const epicKinds = ['overdrive', 'megalaser', 'pierce', 'reflect', 'triple', 'homing'];
        const chosen = epicKinds[Math.floor(Math.random() * epicKinds.length)];
        this._applyPowerup(capSide, capPlayer, chosen, events);
        beacon.progress = 0;
        beacon.owner = null;
        beacon.cooldown = BEACON_COOLDOWN;
        events.push(this._makeEvent('powerup', beacon.x, beacon.y, capSide, null, 'beacon'));
      }
    } else {
      beacon.progress = Math.max(0, beacon.progress - dt * 0.25);
      if (beacon.progress === 0) {
        beacon.owner = null;
      }
    }
  }

  _triggerArenaExpansion(events) {
    this.arenaExpanded = true;
    this.expandProgress = 0;
    const targetW = Math.max(OPEN_WORLD_WIDTH, this.baseWorldWidth() * 1.45);
    const targetH = EXPANDED_HEIGHT;

    this._spawnObstacles(targetW, targetH);
    this._spawnPortals(targetW, targetH);
    this._spawnOpenWorldLandmarks(targetW, targetH);

    events.push(
      this._makeEvent('arena_expand', this.worldWidth * 0.5, this.worldHeight * 0.5, null, null, 'open_space')
    );
  }

  _stepArenaExpansion(dt) {
    const baseW = this.baseWorldWidth();
    const targetW = Math.max(OPEN_WORLD_WIDTH, baseW * 1.45);
    const prevW = this.worldWidth;
    const prevH = this.worldHeight;

    this.expandProgress = clamp(this.expandProgress + dt / EXPAND_DURATION_SEC, 0, 1);
    const eased = 1 - Math.pow(1 - this.expandProgress, 2);

    this.worldWidth = lerp(baseW, targetW, eased);
    this.worldHeight = lerp(1.0, EXPANDED_HEIGHT, eased);

    const shiftX = (this.worldWidth - prevW) * 0.5;
    const shiftY = (this.worldHeight - prevH) * 0.5;

    for (const side of this.activeSides) {
      const p = this.players[side];
      if (!p.alive) continue;
      p.x += shiftX;
      p.y += shiftY;
      this._clampPlayerPosition(side, p);
    }
    for (const pu of this.powerups) {
      pu.x += shiftX;
      pu.y += shiftY;
    }
    for (const proj of this.projectiles) {
      proj.x += shiftX;
      proj.y += shiftY;
      proj.prevX += shiftX;
      proj.prevY += shiftY;
    }
    for (const m of this.mines) {
      m.x += shiftX;
      m.y += shiftY;
    }
    for (const t of this.turrets) {
      t.x += shiftX;
      t.y += shiftY;
    }
    for (const bh of this.blackHoles) {
      bh.x += shiftX;
      bh.y += shiftY;
    }
    for (const b of this.beams) {
      b.x += shiftX;
      b.y += shiftY;
    }
  }

  _updateObstacles(dt) {
    for (const ob of this.obstacles) {
      ob.x += ob.vx * dt;
      ob.y += ob.vy * dt;
      ob.angle += ob.spin * dt;

      const margin = ob.radius + 0.06;
      if (ob.x <= margin) {
        ob.x = margin;
        ob.vx = Math.abs(ob.vx);
      } else if (ob.x >= this.worldWidth - margin) {
        ob.x = this.worldWidth - margin;
        ob.vx = -Math.abs(ob.vx);
      }
      if (ob.y <= margin) {
        ob.y = margin;
        ob.vy = Math.abs(ob.vy);
      } else if (ob.y >= this.worldHeight - margin) {
        ob.y = this.worldHeight - margin;
        ob.vy = -Math.abs(ob.vy);
      }

      for (const side of this.activeSides) {
        const p = this.players[side];
        if (!p.alive) continue;
        const dx = p.x - ob.x;
        const dy = p.y - ob.y;
        const dist = Math.hypot(dx, dy);
        const minDist = p.radius + ob.radius;
        if (dist < minDist) {
          const nx = dist > 1e-5 ? dx / dist : 1;
          const ny = dist > 1e-5 ? dy / dist : 0;
          p.x = ob.x + nx * minDist;
          p.y = ob.y + ny * minDist;
          this._clampPlayerPosition(side, p);
        }
      }
    }

    if (this.obstacles.length < 5) {
      this.obstacleRespawnTimer += dt;
      if (this.obstacleRespawnTimer >= 4.5) {
        this.obstacleRespawnTimer = 0;
        const r = 0.055 + Math.random() * 0.04;
        const fromLeft = Math.random() < 0.5;
        const ox = fromLeft ? r + 0.1 : this.worldWidth - r - 0.1;
        const oy = 0.25 + Math.random() * Math.max(0.4, this.worldHeight - 0.5);
        const vx = (fromLeft ? 1 : -1) * (0.04 + Math.random() * 0.04);
        const vy = (Math.random() - 0.5) * 0.05;
        this.obstacles.push(this._createAsteroid(ox, oy, vx, vy, r));
      }
    }
  }

  _updatePortals(dt, events) {
    if (this.portals.length < 2) return;
    const byId = new Map(this.portals.map((p) => [p.id, p]));

    for (const side of this.activeSides) {
      const player = this.players[side];
      if (!player || !player.alive || player.portalCooldown > 0) continue;
      for (const portal of this.portals) {
        const dx = player.x - portal.x;
        const dy = player.y - portal.y;
        const r = portal.radius + player.radius * 0.5;
        if (dx * dx + dy * dy <= r * r) {
          const dest = byId.get(portal.targetId);
          if (!dest) continue;
          events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole'));
          player.x = dest.x;
          player.y = dest.y;
          player.portalCooldown = PORTAL_COOLDOWN;
          this._clampPlayerPosition(side, player);
          events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_exit'));
          break;
        }
      }
    }

    for (const proj of this.projectiles) {
      if (proj.owner === 'calibration') continue;
      if (proj.portalCooldown > 0) {
        proj.portalCooldown = Math.max(0, proj.portalCooldown - dt);
        continue;
      }
      for (const portal of this.portals) {
        const dx = proj.x - portal.x;
        const dy = proj.y - portal.y;
        const r = portal.radius + proj.radius;
        if (dx * dx + dy * dy <= r * r) {
          const dest = byId.get(portal.targetId);
          if (!dest) continue;
          proj.vx *= 1.15;
          proj.vy *= 1.15;
          const speed = Math.hypot(proj.vx, proj.vy) || 1;
          const nx = proj.vx / speed;
          const ny = proj.vy / speed;
          proj.x = dest.x + nx * (dest.radius + proj.radius + 0.01);
          proj.y = dest.y + ny * (dest.radius + proj.radius + 0.01);
          proj.prevX = dest.x;
          proj.prevY = dest.y;
          proj.portalCooldown = 0.28;
          events.push(this._makeEvent('bounce', proj.x, proj.y, proj.owner, null, null));
          break;
        }
      }
    }
  }

  _findNearestEnemy(side, source, ignoreCloaked = true) {
    let best = null;
    let bestDistSq = Infinity;
    for (const otherSide of this.activeSides) {
      if (otherSide === side) continue;
      const other = this.players[otherSide];
      if (!other || !other.alive) continue;
      if (ignoreCloaked && other.cloak > 0) continue;
      const dx = other.x - source.x;
      const dy = other.y - source.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = { side: otherSide, player: other, distSq: dSq };
      }
    }
    return best;
  }

  _updatePlayer(side, dt, events) {
    const player = this.players[side];
    if (!player.alive) return;

    const input = this.inputs[side];
    const keys = input.keys;
    player.aimY = input.aimY;

    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.shootCooldown = Math.max(0, player.shootCooldown - dt);
    player.shield = Math.max(0, player.shield - dt);
    player.rapidFire = Math.max(0, player.rapidFire - dt);
    player.tripleShot = Math.max(0, player.tripleShot - dt);
    player.megaLaser = Math.max(0, player.megaLaser - dt);
    player.homing = Math.max(0, player.homing - dt);
    player.slowed = Math.max(0, player.slowed - dt);
    player.cloak = Math.max(0, player.cloak - dt);
    player.overdrive = Math.max(0, player.overdrive - dt);
    if (player.overdrive > 0) {
      player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    }
    player.reflect = Math.max(0, player.reflect - dt);
    player.vortex = Math.max(0, player.vortex - dt);
    player.pierce = Math.max(0, player.pierce - dt);
    player.frozen = Math.max(0, player.frozen - dt);
    player.portalCooldown = Math.max(0, player.portalCooldown - dt);
    player.warpCooldown = Math.max(0, player.warpCooldown - dt);
    player.novaCooldown = Math.max(0, player.novaCooldown - dt);
    player.mineCooldown = Math.max(0, player.mineCooldown - dt);
    player.turretCooldown = Math.max(0, player.turretCooldown - dt);
    player.cloakCooldown = Math.max(0, player.cloakCooldown - dt);
    player.salvoCooldown = Math.max(0, player.salvoCooldown - dt);
    player.supernovaCooldown = Math.max(0, player.supernovaCooldown - dt);
    player.railbeamCooldown = Math.max(0, player.railbeamCooldown - dt);
    player.blackholeCooldown = Math.max(0, player.blackholeCooldown - dt);
    player.boostTimer = Math.max(0, player.boostTimer - dt);
    player.boostGateCooldown = Math.max(0, player.boostGateCooldown - dt);

    if (player.supernovaCharge > 0) {
      player.supernovaCharge = Math.max(0, player.supernovaCharge - dt);
      if (player.supernovaCharge <= 0) {
        this._detonateSupernova(side, player, events);
      }
    }

    const screenIdx = this._getScreenIndex(side);
    const prevWormhole = player.wormhole;
    player.wormhole = Math.max(0, player.wormhole - dt);
    if (prevWormhole > 0 && player.wormhole <= 0 && !this.arenaExpanded) {
      events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_return'));
      const screenLeft = screenIdx * (1.0 + this.bezelGap);
      if (screenIdx === 0) {
        player.x = screenLeft + 0.22;
        player.facing = 1;
      } else if (screenIdx === this.screenCount - 1) {
        player.x = screenLeft + 0.78;
        player.facing = -1;
      } else {
        player.x = screenLeft + 0.5;
      }
      events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_return'));
    }

    const nearest = this._findNearestEnemy(side, player, true);
    const isMiddle3P = this.screenCount === 3 && side === this.currentMiddleSide;

    if (this.arenaExpanded || isMiddle3P || player.wormhole > 0) {
      if (nearest) {
        player.facing = nearest.player.x >= player.x ? 1 : -1;
      }
    } else {
      player.facing = screenIdx === this.screenCount - 1 ? -1 : 1;
    }

    if (this.arenaExpanded || isMiddle3P) {
      if (input.aimWorld) {
        const dx = input.aimWorld.x - player.x;
        const dy = input.aimWorld.y - player.y;
        if (Math.hypot(dx, dy) > 0.01) {
          player.aimAngle = Math.atan2(dy, dx);
          player.facing = Math.cos(player.aimAngle) >= 0 ? 1 : -1;
        }
      } else if (nearest) {
        player.aimAngle = Math.atan2(nearest.player.y - player.y, nearest.player.x - player.x);
      }
    } else {
      let aimOffset = 0;
      if (player.aimY !== null) {
        const dy = clamp(player.aimY - player.y, -0.5, 0.5);
        aimOffset = clamp(dy * 1.4, -MAX_AIM_ANGLE, MAX_AIM_ANGLE);
      }
      player.aimAngle = player.facing >= 0 ? aimOffset : Math.PI - aimOffset;
    }

    let moveX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let moveY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    const mag = Math.hypot(moveX, moveY);
    if (mag > 0) {
      moveX /= mag;
      moveY /= mag;
    }

    if (keys.warp && this._hasUnlock(side, 'warp_drive') && player.warpCooldown <= 0) {
      this._activateWarpDrive(side, player, moveX, moveY, mag, events);
    }
    if (keys.nova && this._hasUnlock(side, 'ion_nova') && player.novaCooldown <= 0) {
      this._activateIonNova(side, player, events);
    }
    if (keys.mine && this._hasUnlock(side, 'plasma_mines') && player.mineCooldown <= 0) {
      this._activateGravityMine(side, player, events);
    }
    if (keys.turret && this._hasUnlock(side, 'turret_beacon') && player.turretCooldown <= 0) {
      this._activateTurretBeacon(side, player, events);
    }
    if (keys.cloak && this._hasUnlock(side, 'phase_cloak') && player.cloakCooldown <= 0) {
      this._activatePhaseCloak(side, player, events);
    }
    if (keys.salvo && this._hasUnlock(side, 'orbital_beam') && player.salvoCooldown <= 0) {
      this._activateOrbitalSalvo(side, player, events);
    }
    if (keys.supernova && this._hasUnlock(side, 'supernova_detonator') && player.supernovaCooldown <= 0 && player.supernovaCharge <= 0) {
      this._activateSupernova(side, player, events);
    }
    if (keys.railbeam && this._hasUnlock(side, 'hyper_railbeam') && player.railbeamCooldown <= 0) {
      this._activateRailbeam(side, player, events);
    }
    if (keys.blackhole && this._hasUnlock(side, 'black_hole_singularity') && player.blackholeCooldown <= 0) {
      this._activateBlackHole(side, player, events);
    }

    if (keys.dash && player.dashCooldown <= 0 && player.dashTimer <= 0) {
      player.dashTimer = DASH_DURATION;
      player.dashCooldown = player.dashCooldownMax;
      if (mag > 0) {
        player.dashDirX = moveX;
        player.dashDirY = moveY;
      } else {
        player.dashDirX = Math.cos(player.aimAngle);
        player.dashDirY = Math.sin(player.aimAngle);
      }
      if (this._hasUnlock(side, 'afterburner_shield')) {
        player.shield = Math.max(player.shield, 0.45);
      }
      events.push(this._makeEvent('dash', player.x, player.y, side, null, null));
    }

    if (player.vortex > 0) {
      for (const pu of this.powerups) {
        const dx = player.x - pu.x;
        const dy = player.y - pu.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.42 && dist > 1e-4) {
          pu.x += (dx / dist) * 0.45 * dt;
          pu.y += (dy / dist) * 0.45 * dt;
        }
      }
      for (const proj of this.projectiles) {
        if (proj.owner === side || proj.owner === 'calibration') continue;
        const dx = proj.x - player.x;
        const dy = proj.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.26 && dist > 1e-4) {
          const speed = Math.hypot(proj.vx, proj.vy) || LASER_SPEED;
          proj.vx += (dx / dist) * 1.4 * dt;
          proj.vy += (dy / dist) * 1.4 * dt;
          const nextSpeed = Math.hypot(proj.vx, proj.vy) || 1;
          proj.vx = (proj.vx / nextSpeed) * speed;
          proj.vy = (proj.vy / nextSpeed) * speed;
        }
      }
    }

    const slowMult = player.slowed > 0 ? SLOW_SPEED_MULT : 1.0;
    const freezeMult = player.frozen > 0 ? FREEZE_SPEED_MULT : 1.0;
    const overclockMult = this._hasUnlock(side, 'overclock_thrusters') ? 1.18 : 1.0;
    const overdriveMult = player.overdrive > 0 ? 1.32 : 1.0;
    const boostMult = player.boostTimer > 0 ? 1.45 : 1.0;
    const openWorldMult = this.arenaExpanded ? OPEN_WORLD_SPEED_MULT : 1.0;
    const cloakMult = player.cloak > 0 ? 1.2 : 1.0;
    const moveMult = slowMult * freezeMult * overclockMult * overdriveMult * boostMult * openWorldMult * cloakMult;

    if (player.dashTimer > 0) {
      player.dashTimer = Math.max(0, player.dashTimer - dt);
      const speed = PLAYER_SPEED * DASH_SPEED_MULT * moveMult;
      player.vx = player.dashDirX * speed;
      player.vy = player.dashDirY * speed;
    } else {
      player.vx = moveX * PLAYER_SPEED * moveMult;
      player.vy = moveY * PLAYER_SPEED * moveMult;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;
    this._clampPlayerPosition(side, player);

    if (keys.shoot && player.shootCooldown <= 0) {
      this._fireLaser(side, player, events);
    }

    if (player.hasDrone) {
      player.droneAngle = (player.droneAngle + dt * 2.6) % (Math.PI * 2);
      player.droneFireCooldown -= dt;
      if (player.droneFireCooldown <= 0 && nearest) {
        player.droneFireCooldown = DRONE_FIRE_INTERVAL;
        const dx = player.x + Math.cos(player.droneAngle) * 0.072;
        const dy = player.y + Math.sin(player.droneAngle) * 0.072;
        const angle = Math.atan2(nearest.player.y - dy, nearest.player.x - dx);
        const speed = LASER_SPEED * 0.92;
        this.projectiles.push({
          id: this.nextProjectileId++,
          owner: side,
          kind: 'laser',
          x: dx,
          y: dy,
          prevX: dx,
          prevY: dy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: LASER_RADIUS * 0.85,
          damage: 1,
          bounces: 0,
          maxBounces: this._hasUnlock(side, 'ricochet_pro') ? MAX_BOUNCES + 2 : MAX_BOUNCES
        });
        events.push(this._makeEvent('shoot', dx, dy, side, null, null));
      }
    }
  }

  _activateWarpDrive(side, player, moveX, moveY, mag, events) {
    player.warpCooldown = player.warpCooldownMax;
    if (this.arenaExpanded) {
      const dirX = mag > 0 ? moveX : Math.cos(player.aimAngle);
      const dirY = mag > 0 ? moveY : Math.sin(player.aimAngle);
      events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole'));
      player.x += dirX * 0.48;
      player.y += dirY * 0.48;
      this._clampPlayerPosition(side, player);
      events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_exit'));
    } else {
      player.wormhole = 3.5;
      const target = this._findNearestEnemy(side, player, false);
      const targetScreenIdx = target
        ? this._getScreenIndex(target.side)
        : this._getScreenIndex(side) === 0
          ? this.screenCount - 1
          : 0;
      player.x = targetScreenIdx * (1.0 + this.bezelGap) + 0.5;
      this._clampPlayerPosition(side, player);
      events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_exit'));
    }
  }

  _activateIonNova(side, player, events) {
    player.novaCooldown = player.novaCooldownMax;
    const clearRadiusSq = 0.45 * 0.45;
    this.projectiles = this.projectiles.filter((p) => {
      if (p.owner === side || p.owner === 'calibration') return true;
      const dx = p.x - player.x;
      const dy = p.y - player.y;
      return dx * dx + dy * dy > clearRadiusSq;
    });

    const slowRadiusSq = 0.55 * 0.55;
    for (const otherSide of this.activeSides) {
      if (otherSide === side) continue;
      const enemy = this.players[otherSide];
      if (!enemy || !enemy.alive) continue;
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      if (dx * dx + dy * dy <= slowRadiusSq) {
        enemy.slowed = Math.max(enemy.slowed, 2.5);
      }
    }

    events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'emp'));
  }

  _activateGravityMine(side, player, events) {
    player.mineCooldown = player.mineCooldownMax;
    const ownedMines = this.mines.filter((m) => m.owner === side);
    if (ownedMines.length >= 3) {
      const oldest = ownedMines[0];
      this.mines = this.mines.filter((m) => m.id !== oldest.id);
    }
    this.mines.push({
      id: this.nextMineId++,
      owner: side,
      x: player.x,
      y: player.y,
      radius: MINE_RADIUS,
      triggerRadius: MINE_TRIGGER_RADIUS,
      armTimer: 0.5,
      ttl: MINE_LIFETIME
    });
    events.push(this._makeEvent('dash', player.x, player.y, side, null, 'mine'));
  }

  _activateTurretBeacon(side, player, events) {
    player.turretCooldown = player.turretCooldownMax;
    const owned = this.turrets.filter((t) => t.owner === side);
    if (owned.length >= 1) {
      const oldest = owned[0];
      this.turrets = this.turrets.filter((t) => t.id !== oldest.id);
    }
    this.turrets.push({
      id: this.nextTurretId++,
      owner: side,
      x: player.x,
      y: player.y,
      ttl: TURRET_LIFETIME,
      fireCooldown: 0.45,
      angle: player.aimAngle
    });
    events.push(this._makeEvent('dash', player.x, player.y, side, null, 'turret'));
  }

  _activatePhaseCloak(side, player, events) {
    player.cloakCooldown = player.cloakCooldownMax;
    player.cloak = CLOAK_DURATION;
    events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'cloak'));
  }

  _activateOrbitalSalvo(side, player, events) {
    player.salvoCooldown = player.salvoCooldownMax;
    player.cloak = 0;
    const offsets = [-0.36, -0.18, 0, 0.18, 0.36];
    const speed = LASER_SPEED * 1.15;
    const forward = player.radius + LASER_RADIUS + 0.008;
    const ricochetPro = this._hasUnlock(side, 'ricochet_pro');
    const maxBounces = ricochetPro ? MAX_BOUNCES + 2 : MAX_BOUNCES;

    for (const off of offsets) {
      const a = player.aimAngle + off;
      const sx = player.x + Math.cos(a) * forward;
      const sy = player.y + Math.sin(a) * forward;
      this.projectiles.push({
        id: this.nextProjectileId++,
        owner: side,
        kind: 'laser',
        x: sx,
        y: sy,
        prevX: player.x,
        prevY: player.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: LASER_RADIUS * 1.1,
        damage: 1,
        bounces: 0,
        maxBounces
      });
    }
    events.push(this._makeEvent('shoot', player.x, player.y, side, null, 'megalaser'));
  }

  _activateSupernova(side, player, events) {
    player.supernovaCooldown = player.supernovaCooldownMax;
    player.supernovaCharge = SUPERNOVA_CHARGE_TIME;
    player.cloak = 0;
    events.push(this._makeEvent('supernova_charge', player.x, player.y, side, null, 'supernova'));
  }

  _detonateSupernova(side, player, events) {
    const clearSq = 1.4 * 1.4;
    this.projectiles = this.projectiles.filter((p) => {
      if (p.owner === side || p.owner === 'calibration') return true;
      return (p.x - player.x) ** 2 + (p.y - player.y) ** 2 > clearSq;
    });
    this.mines = this.mines.filter((m) => {
      if (m.owner === side) return true;
      return (m.x - player.x) ** 2 + (m.y - player.y) ** 2 > clearSq;
    });
    this.turrets = this.turrets.filter((t) => {
      if (t.owner === side) return true;
      return (t.x - player.x) ** 2 + (t.y - player.y) ** 2 > clearSq;
    });

    const obsSq = 1.25 * 1.25;
    const remainingObs = [];
    for (const ob of this.obstacles) {
      if ((ob.x - player.x) ** 2 + (ob.y - player.y) ** 2 <= obsSq) {
        if (this.powerups.length < MAX_POWERUPS_OPEN_WORLD && Math.random() < 0.45) {
          const kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
          this.powerups.push({
            id: this.nextPowerupId++,
            kind,
            x: ob.x,
            y: ob.y,
            radius: POWERUP_RADIUS
          });
        }
      } else {
        remainingObs.push(ob);
      }
    }
    this.obstacles = remainingObs;

    for (const enemySide of this.activeSides) {
      if (enemySide === side) continue;
      const enemy = this.players[enemySide];
      if (!enemy || !enemy.alive) continue;
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 1.15) {
        const dmg = dist <= 0.78 ? 2 : 1;
        this._damagePlayer(enemySide, side, dmg, enemy.x, enemy.y, 'supernova', events, false);
        if (enemy.alive && dist > 1e-4) {
          enemy.x += (dx / dist) * 0.22;
          enemy.y += (dy / dist) * 0.22;
          this._clampPlayerPosition(enemySide, enemy);
        }
      }
    }

    events.push(this._makeEvent('supernova_blast', player.x, player.y, side, null, 'supernova'));
  }

  _activateRailbeam(side, player, events) {
    player.railbeamCooldown = player.railbeamCooldownMax;
    player.cloak = 0;
    this.beams.push({
      id: this.nextBeamId++,
      owner: side,
      x: player.x,
      y: player.y,
      angle: player.aimAngle,
      state: 'charging',
      timer: RAILBEAM_CHARGE_TIME,
      hitSides: []
    });
    events.push(this._makeEvent('railbeam_charge', player.x, player.y, side, null, 'railbeam'));
  }

  _activateBlackHole(side, player, events) {
    player.blackholeCooldown = player.blackholeCooldownMax;
    player.cloak = 0;
    const speed = 0.24;
    this.blackHoles.push({
      id: this.nextBlackHoleId++,
      owner: side,
      x: player.x + Math.cos(player.aimAngle) * 0.1,
      y: player.y + Math.sin(player.aimAngle) * 0.1,
      vx: Math.cos(player.aimAngle) * speed,
      vy: Math.sin(player.aimAngle) * speed,
      radius: BLACKHOLE_RADIUS,
      ttl: BLACKHOLE_LIFETIME
    });
    events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'blackhole'));
  }

  _fireLaser(side, player, events) {
    player.cloak = 0;
    const isMega = player.megaLaser > 0;
    const isPierce = !isMega && player.pierce > 0;
    const isHoming = !isMega && !isPierce && player.homing > 0;
    let cooldown = player.rapidFire > 0 ? RAPID_SHOOT_COOLDOWN : SHOOT_COOLDOWN;
    if (isMega) {
      cooldown = player.rapidFire > 0 ? MEGA_SHOOT_COOLDOWN * 0.65 : MEGA_SHOOT_COOLDOWN;
    }
    if (this._hasUnlock(side, 'overclock_thrusters')) {
      cooldown *= 0.88;
    }
    if (this._hasUnlock(side, 'twin_blaster') && !isMega) {
      cooldown *= 1.12;
    }
    if (player.frozen > 0) {
      cooldown *= 1.5;
    }
    player.shootCooldown = cooldown;

    const baseAngle = player.aimAngle;
    const offsets = !isMega && player.tripleShot > 0
      ? [-TRIPLE_SPREAD_ANGLE, 0, TRIPLE_SPREAD_ANGLE]
      : [0];

    const ricochetPro = this._hasUnlock(side, 'ricochet_pro');
    const twinBlaster = !isMega && this._hasUnlock(side, 'twin_blaster');

    const projRadius = isMega ? MEGA_LASER_RADIUS : isPierce ? LASER_RADIUS * 1.05 : LASER_RADIUS;
    const baseSpeed = isMega ? MEGA_LASER_SPEED : isPierce ? LASER_SPEED * 1.75 : LASER_SPEED;
    const projSpeed = ricochetPro ? baseSpeed * 1.14 : baseSpeed;
    const projKind = isMega ? 'mega' : isPierce ? 'pierce' : isHoming ? 'homing' : 'laser';
    const maxBounces = ricochetPro ? MAX_BOUNCES + 2 : MAX_BOUNCES;

    const dirX = Math.cos(baseAngle);
    const dirY = Math.sin(baseAngle);
    const perpX = -dirY;
    const perpY = dirX;
    const lateralOffsets = twinBlaster ? [-0.015, 0.015] : [0];
    const forwardOffset = player.radius + projRadius + 0.004;

    for (const offset of offsets) {
      const angle = baseAngle + offset;
      const vx = Math.cos(angle) * projSpeed;
      const vy = Math.sin(angle) * projSpeed;
      for (const lat of lateralOffsets) {
        const spawnX = player.x + Math.cos(angle) * forwardOffset + perpX * lat;
        const spawnY = player.y + Math.sin(angle) * forwardOffset + perpY * lat;
        this.projectiles.push({
          id: this.nextProjectileId++,
          owner: side,
          kind: projKind,
          x: spawnX,
          y: spawnY,
          prevX: player.x,
          prevY: player.y,
          vx,
          vy,
          radius: projRadius,
          damage: isMega ? 2 : 1,
          bounces: 0,
          maxBounces
        });
      }
    }

    const evX = player.x + dirX * forwardOffset;
    const evY = player.y + dirY * forwardOffset;
    events.push(this._makeEvent('shoot', evX, evY, side, null, isMega ? 'megalaser' : null));
  }

  _damagePlayer(targetSide, attackerSide, dmg, hitX, hitY, kind, events, pierceShield = false) {
    const target = this.players[targetSide];
    if (!target || !target.alive) return;

    if (attackerSide && ALL_SIDES.includes(attackerSide) && this._hasUnlock(attackerSide, 'vampire_siphon')) {
      const attacker = this.players[attackerSide];
      if (attacker && attacker.alive) {
        attacker.hitCounter = (attacker.hitCounter || 0) + 1;
        if (attacker.hitCounter % 3 === 0) {
          if (attacker.hp < attacker.maxHp) {
            attacker.hp = Math.min(attacker.maxHp, attacker.hp + 1);
          } else {
            attacker.shield = Math.max(attacker.shield, 1.5);
          }
          events.push(this._makeEvent('powerup', attacker.x, attacker.y, attackerSide, null, 'heal'));
        }
      }
    }

    if (target.shield > 0 && !pierceShield) {
      target.shield = 0;
      if (dmg > 1) {
        target.hp = Math.max(0, target.hp - 1);
        events.push(this._makeEvent('hit', hitX, hitY, targetSide, null, kind));
      } else {
        events.push(this._makeEvent('bounce', hitX, hitY, targetSide, null, null));
        return;
      }
    } else {
      target.hp = Math.max(0, target.hp - dmg);
      events.push(this._makeEvent('hit', hitX, hitY, targetSide, null, kind));
    }

    if (target.hp <= 0) {
      target.alive = false;
      const aliveRemaining = this.activeSides.filter((s) => this.players[s].alive);
      if (aliveRemaining.length <= 1) {
        const winnerSide = aliveRemaining[0] || attackerSide;
        this.winner = winnerSide;
        this.scores[winnerSide] += 1;
        this.phase = 'round_over';

        if (this.unlocks[winnerSide].length < UNLOCK_CATALOG.length) {
          this.pendingUnlocks[winnerSide] += 1;
          this.rerollsLeft[winnerSide] = 1;
          this.rollUnlockOffers(winnerSide);
        }

        for (const s of this.activeSides) {
          if (s === winnerSide) continue;
          if (
            this.scores[winnerSide] - this.scores[s] >= 2 &&
            this.unlocks[s].length < UNLOCK_CATALOG.length
          ) {
            this.pendingUnlocks[s] += 1;
            this.rerollsLeft[s] = 0;
            this.rollUnlockOffers(s);
          }
        }

        events.push(
          this._makeEvent('round_win', target.x, target.y, winnerSide, winnerSide, null)
        );
      }
    }
  }

  _updateBlackHoles(dt, events) {
    const remaining = [];
    for (const bh of this.blackHoles) {
      bh.ttl -= dt;
      bh.x = clamp(bh.x + bh.vx * dt, 0.12, Math.max(0.12, this.worldWidth - 0.12));
      bh.y = clamp(bh.y + bh.vy * dt, 0.12, Math.max(0.12, this.worldHeight - 0.12));

      if (bh.ttl <= 0) {
        for (const side of this.activeSides) {
          if (side === bh.owner) continue;
          const enemy = this.players[side];
          if (!enemy || !enemy.alive) continue;
          if ((enemy.x - bh.x) ** 2 + (enemy.y - bh.y) ** 2 <= 0.16 * 0.16) {
            this._damagePlayer(side, bh.owner, 1, bh.x, bh.y, 'blackhole', events, false);
          }
        }
        events.push(this._makeEvent('hit', bh.x, bh.y, bh.owner, null, 'blackhole'));
        continue;
      }

      const rSq = bh.radius * bh.radius;
      for (const side of this.activeSides) {
        if (side === bh.owner) continue;
        const enemy = this.players[side];
        if (!enemy || !enemy.alive) continue;
        const dx = bh.x - enemy.x;
        const dy = bh.y - enemy.y;
        const dSq = dx * dx + dy * dy;
        if (dSq <= rSq && dSq > 1e-6) {
          const dist = Math.sqrt(dSq);
          enemy.x += (dx / dist) * 0.42 * dt;
          enemy.y += (dy / dist) * 0.42 * dt;
          this._clampPlayerPosition(side, enemy);
        }
      }

      for (const proj of this.projectiles) {
        if (proj.owner === bh.owner || proj.owner === 'calibration') continue;
        const dx = bh.x - proj.x;
        const dy = bh.y - proj.y;
        const dSq = dx * dx + dy * dy;
        if (dSq <= rSq && dSq > 1e-6) {
          const dist = Math.sqrt(dSq);
          proj.vx += (dx / dist) * 2.2 * dt;
          proj.vy += (dy / dist) * 2.2 * dt;
        }
      }

      for (const ob of this.obstacles) {
        const dx = bh.x - ob.x;
        const dy = bh.y - ob.y;
        const dSq = dx * dx + dy * dy;
        if (dSq <= rSq && dSq > 1e-6) {
          const dist = Math.sqrt(dSq);
          ob.x += (dx / dist) * 0.18 * dt;
          ob.y += (dy / dist) * 0.18 * dt;
        }
      }

      remaining.push(bh);
    }
    this.blackHoles = remaining;
  }

  _updateBeams(dt, events) {
    const remaining = [];
    for (const beam of this.beams) {
      const ownerP = this.players[beam.owner];
      beam.timer -= dt;

      if (beam.state === 'charging') {
        if (!ownerP || !ownerP.alive) continue;
        beam.x = ownerP.x;
        beam.y = ownerP.y;
        beam.angle = ownerP.aimAngle;
        if (beam.timer <= 0) {
          beam.state = 'firing';
          beam.timer = RAILBEAM_FIRE_TIME;
          events.push(this._makeEvent('railbeam_fire', beam.x, beam.y, beam.owner, null, 'railbeam'));
        }
        remaining.push(beam);
      } else if (beam.state === 'firing') {
        if (beam.timer <= 0) continue;
        const ex = beam.x + Math.cos(beam.angle) * 5.0;
        const ey = beam.y + Math.sin(beam.angle) * 5.0;

        for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
          const ob = this.obstacles[i];
          const hitR = ob.radius + 0.055;
          if (distSqPointToSegment(ob.x, ob.y, beam.x, beam.y, ex, ey) <= hitR * hitR) {
            this.obstacles.splice(i, 1);
            events.push(this._makeEvent('hit', ob.x, ob.y, beam.owner, null, 'asteroid'));
          }
        }

        for (const targetSide of this.activeSides) {
          if (targetSide === beam.owner || beam.hitSides.includes(targetSide)) continue;
          const enemy = this.players[targetSide];
          if (!enemy || !enemy.alive) continue;
          const hitR = enemy.radius + 0.055;
          if (distSqPointToSegment(enemy.x, enemy.y, beam.x, beam.y, ex, ey) <= hitR * hitR) {
            beam.hitSides.push(targetSide);
            this._damagePlayer(targetSide, beam.owner, 2, enemy.x, enemy.y, 'railbeam', events, false);
          }
        }

        remaining.push(beam);
      }
    }
    this.beams = remaining;
  }

  _updateTurrets(dt, events) {
    const remaining = [];
    for (const turret of this.turrets) {
      turret.ttl -= dt;
      if (turret.ttl <= 0) continue;
      turret.fireCooldown -= dt;
      const nearest = this._findNearestEnemy(turret.owner, turret, true);
      if (nearest) {
        turret.angle = Math.atan2(nearest.player.y - turret.y, nearest.player.x - turret.x);
        if (turret.fireCooldown <= 0) {
          turret.fireCooldown = TURRET_FIRE_INTERVAL;
          const speed = LASER_SPEED * 0.95;
          const sx = turret.x + Math.cos(turret.angle) * 0.032;
          const sy = turret.y + Math.sin(turret.angle) * 0.032;
          this.projectiles.push({
            id: this.nextProjectileId++,
            owner: turret.owner,
            kind: 'laser',
            x: sx,
            y: sy,
            prevX: turret.x,
            prevY: turret.y,
            vx: Math.cos(turret.angle) * speed,
            vy: Math.sin(turret.angle) * speed,
            radius: LASER_RADIUS * 0.9,
            damage: 1,
            bounces: 0,
            maxBounces: this._hasUnlock(turret.owner, 'ricochet_pro') ? MAX_BOUNCES + 2 : MAX_BOUNCES
          });
          events.push(this._makeEvent('shoot', sx, sy, turret.owner, null, null));
        }
      }
      remaining.push(turret);
    }
    this.turrets = remaining;
  }

  _updateMines(dt, events) {
    const remaining = [];
    for (const mine of this.mines) {
      mine.ttl -= dt;
      if (mine.ttl <= 0) continue;
      if (mine.armTimer > 0) {
        mine.armTimer = Math.max(0, mine.armTimer - dt);
        remaining.push(mine);
        continue;
      }

      let detonated = false;
      for (const side of this.activeSides) {
        if (side === mine.owner) continue;
        const target = this.players[side];
        if (!target || !target.alive) continue;
        const dx = target.x - mine.x;
        const dy = target.y - mine.y;
        const r = mine.triggerRadius + target.radius;
        if (dx * dx + dy * dy <= r * r) {
          this._damagePlayer(side, mine.owner, 1, mine.x, mine.y, 'mine', events);
          detonated = true;
          break;
        }
      }
      if (!detonated) {
        remaining.push(mine);
      }
    }
    this.mines = remaining;
  }

  _maybeSpawnSplit(proj, spawnedList) {
    if (
      proj.kind !== 'laser' ||
      proj.isSplit ||
      proj.hasSplit ||
      proj.bounces !== 1 ||
      !this._hasUnlock(proj.owner, 'split_burst')
    ) {
      return;
    }
    proj.hasSplit = true;
    const speed = Math.hypot(proj.vx, proj.vy) || LASER_SPEED;
    const angle = Math.atan2(proj.vy, proj.vx);
    const a1 = angle + 0.22;
    const a2 = angle - 0.22;
    proj.vx = Math.cos(a1) * speed;
    proj.vy = Math.sin(a1) * speed;

    spawnedList.push({
      id: this.nextProjectileId++,
      owner: proj.owner,
      kind: 'laser',
      isSplit: true,
      hasSplit: true,
      x: proj.x,
      y: proj.y,
      prevX: proj.x,
      prevY: proj.y,
      vx: Math.cos(a2) * speed,
      vy: Math.sin(a2) * speed,
      radius: LASER_RADIUS * 0.85,
      damage: 1,
      bounces: proj.bounces,
      maxBounces: proj.maxBounces
    });
  }

  _updateProjectiles(dt, events) {
    const remaining = [];
    const spawnedSplits = [];

    for (const proj of this.projectiles) {
      proj.prevX = proj.x;
      proj.prevY = proj.y;

      if (proj.kind === 'homing' && ALL_SIDES.includes(proj.owner)) {
        let bestTarget = null;
        let bestDistSq = Infinity;
        for (const candidateSide of this.activeSides) {
          if (candidateSide === proj.owner) continue;
          const candidate = this.players[candidateSide];
          if (!candidate || !candidate.alive || candidate.cloak > 0) continue;
          const dSq = (candidate.x - proj.x) ** 2 + (candidate.y - proj.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestTarget = candidate;
          }
        }
        if (bestTarget) {
          const desiredAngle = Math.atan2(bestTarget.y - proj.y, bestTarget.x - proj.x);
          const currentAngle = Math.atan2(proj.vy, proj.vx);
          let diff = desiredAngle - currentAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = HOMING_TURN_RATE * dt;
          const nextAngle = currentAngle + clamp(diff, -maxTurn, maxTurn);
          const speed = Math.hypot(proj.vx, proj.vy) || LASER_SPEED;
          proj.vx = Math.cos(nextAngle) * speed;
          proj.vy = Math.sin(nextAngle) * speed;
        }
      }

      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      let destroyed = false;
      const limitBounces = proj.maxBounces || MAX_BOUNCES;

      if (proj.y <= proj.radius) {
        proj.y = proj.radius + (proj.radius - proj.y);
        proj.vy = Math.abs(proj.vy);
        proj.bounces += 1;
        if (proj.bounces > limitBounces) {
          destroyed = true;
        } else {
          this._maybeSpawnSplit(proj, spawnedSplits);
          events.push(this._makeEvent('bounce', proj.x, proj.y, proj.owner, null, null));
        }
      } else if (proj.y >= this.worldHeight - proj.radius) {
        proj.y = (this.worldHeight - proj.radius) - (proj.y - (this.worldHeight - proj.radius));
        proj.vy = -Math.abs(proj.vy);
        proj.bounces += 1;
        if (proj.bounces > limitBounces) {
          destroyed = true;
        } else {
          this._maybeSpawnSplit(proj, spawnedSplits);
          events.push(this._makeEvent('bounce', proj.x, proj.y, proj.owner, null, null));
        }
      }

      if (!destroyed && this.arenaExpanded && this.obstacles.length > 0) {
        for (let i = 0; i < this.obstacles.length; i += 1) {
          const ob = this.obstacles[i];
          const dx = proj.x - ob.x;
          const dy = proj.y - ob.y;
          const minR = ob.radius + proj.radius;
          const dist = Math.hypot(dx, dy);
          if (dist < minR && dist > 1e-6) {
            if (proj.kind === 'pierce') {
              this.obstacles.splice(i, 1);
              events.push(this._makeEvent('hit', ob.x, ob.y, proj.owner, null, 'asteroid'));
              if (this.powerups.length < MAX_POWERUPS_OPEN_WORLD && Math.random() < 0.45) {
                const kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
                this.powerups.push({
                  id: this.nextPowerupId++,
                  kind,
                  x: ob.x,
                  y: ob.y,
                  radius: POWERUP_RADIUS
                });
              }
              i -= 1;
              continue;
            }

            const nx = dx / dist;
            const ny = dy / dist;
            proj.x = ob.x + nx * (minR + 0.002);
            proj.y = ob.y + ny * (minR + 0.002);
            const dot = proj.vx * nx + proj.vy * ny;
            if (dot < 0) {
              proj.vx -= 2 * dot * nx;
              proj.vy -= 2 * dot * ny;
            }
            proj.bounces += 1;

            ob.hp = (ob.hp || OBSTACLE_HP) - (proj.kind === 'mega' ? 2 : 1);
            if (ob.hp <= 0) {
              this.obstacles.splice(i, 1);
              events.push(this._makeEvent('hit', ob.x, ob.y, proj.owner, null, 'asteroid'));
              if (this.powerups.length < MAX_POWERUPS_OPEN_WORLD && Math.random() < 0.45) {
                const kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
                this.powerups.push({
                  id: this.nextPowerupId++,
                  kind,
                  x: ob.x,
                  y: ob.y,
                  radius: POWERUP_RADIUS
                });
              }
            } else {
              events.push(this._makeEvent('bounce', proj.x, proj.y, proj.owner, null, null));
            }

            if (proj.bounces > limitBounces) {
              destroyed = true;
            } else {
              this._maybeSpawnSplit(proj, spawnedSplits);
            }
            break;
          }
        }
      }

      if (destroyed || proj.x < -0.05 || proj.x > this.worldWidth + 0.05) {
        continue;
      }

      if (
        (proj.kind === 'laser' || proj.kind === 'mega' || proj.kind === 'homing' || proj.kind === 'pierce') &&
        ALL_SIDES.includes(proj.owner)
      ) {
        let hitSomething = false;
        let reflected = false;
        for (const targetSide of this.activeSides) {
          if (targetSide === proj.owner) continue;
          const target = this.players[targetSide];
          if (!target || !target.alive) continue;
          const hitRadius = target.radius + proj.radius;
          const dSq = distSqPointToSegment(
            target.x,
            target.y,
            proj.prevX,
            proj.prevY,
            proj.x,
            proj.y
          );
          if (dSq <= hitRadius * hitRadius) {
            if (target.reflect > 0 && !proj.justReflected) {
              proj.vx = -proj.vx * 1.2;
              proj.vy = -proj.vy * 1.2;
              proj.owner = targetSide;
              proj.bounces = 0;
              proj.justReflected = true;
              const sp = Math.hypot(proj.vx, proj.vy) || 1;
              proj.x = target.x + (proj.vx / sp) * (hitRadius + 0.004);
              proj.y = target.y + (proj.vy / sp) * (hitRadius + 0.004);
              proj.prevX = proj.x;
              proj.prevY = proj.y;
              events.push(this._makeEvent('bounce', proj.x, proj.y, targetSide, null, 'reflect'));
              reflected = true;
              break;
            }
            this._damagePlayer(
              targetSide,
              proj.owner,
              proj.damage || 1,
              proj.x,
              proj.y,
              proj.kind === 'mega' ? 'megalaser' : proj.kind === 'pierce' ? 'pierce' : null,
              events,
              proj.kind === 'pierce'
            );
            hitSomething = true;
            break;
          }
        }
        if (hitSomething && !reflected) continue;
      }

      remaining.push(proj);
    }

    this.projectiles = remaining.concat(spawnedSplits);
  }

  _updatePowerups(dt, events) {
    this.powerupTimer += dt;
    const cap = this.arenaExpanded ? MAX_POWERUPS_OPEN_WORLD : MAX_POWERUPS;
    if (this.powerupTimer >= POWERUP_INTERVAL) {
      this.powerupTimer -= POWERUP_INTERVAL;
      if (this.powerups.length < cap) {
        this._spawnPowerup();
      }
    }

    const remaining = [];
    for (const pu of this.powerups) {
      let picked = false;
      for (const side of this.activeSides) {
        const player = this.players[side];
        if (!player || !player.alive) continue;
        const dx = player.x - pu.x;
        const dy = player.y - pu.y;
        const r = player.radius + pu.radius;
        if (dx * dx + dy * dy <= r * r) {
          this._applyPowerup(side, player, pu.kind, events);
          events.push(this._makeEvent('powerup', pu.x, pu.y, side, null, pu.kind));
          picked = true;
          break;
        }
      }
      if (!picked) {
        remaining.push(pu);
      }
    }
    this.powerups = remaining;
  }

  _spawnPowerup() {
    let x;
    let y;
    if (this.arenaExpanded) {
      x = 0.2 + Math.random() * Math.max(0.2, this.worldWidth - 0.4);
      y = 0.2 + Math.random() * Math.max(0.2, this.worldHeight - 0.4);
    } else {
      const spawnSide = this.activeSides[this.nextPowerupIndex % this.activeSides.length];
      this.nextPowerupIndex += 1;
      const screenIdx = this._getScreenIndex(spawnSide);
      const base = screenIdx * (1.0 + this.bezelGap);
      x = base + 0.14 + Math.random() * 0.72;
      y = 0.15 + Math.random() * 0.7;
    }

    const kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];

    this.powerups.push({
      id: this.nextPowerupId++,
      kind,
      x,
      y,
      radius: POWERUP_RADIUS
    });
  }

  _applyPowerup(side, player, kind, events) {
    if (kind === 'shield') {
      player.shield = SHIELD_DURATION;
    } else if (kind === 'rapid') {
      player.rapidFire = RAPID_DURATION;
    } else if (kind === 'triple') {
      player.tripleShot = TRIPLE_DURATION;
    } else if (kind === 'heal') {
      player.hp = Math.min(player.maxHp, player.hp + 1);
    } else if (kind === 'megalaser') {
      player.megaLaser = MEGA_LASER_DURATION;
    } else if (kind === 'wormhole') {
      player.wormhole = WORMHOLE_DURATION;
      if (!this.arenaExpanded) {
        const nearest = this._findNearestEnemy(side, player, false);
        if (nearest) {
          const targetIdx = this._getScreenIndex(nearest.side);
          const base = targetIdx * (1.0 + this.bezelGap);
          player.x = base + (nearest.player.x < base + 0.5 ? 0.84 : 0.16);
          player.facing = nearest.player.x >= player.x ? 1 : -1;
        }
      }
      if (events) {
        events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_exit'));
      }
    } else if (kind === 'homing') {
      player.homing = HOMING_DURATION;
    } else if (kind === 'emp') {
      this.projectiles = this.projectiles.filter((p) => p.owner === side || p.owner === 'calibration');
      for (const otherSide of this.activeSides) {
        if (otherSide === side) continue;
        const enemy = this.players[otherSide];
        if (enemy && enemy.alive) {
          enemy.slowed = SLOW_DURATION;
        }
      }
    } else if (kind === 'overdrive') {
      player.overdrive = OVERDRIVE_DURATION;
      player.dashCooldown = 0;
    } else if (kind === 'reflect') {
      player.reflect = REFLECT_DURATION;
    } else if (kind === 'nova_burst') {
      const boltSpeed = LASER_SPEED * 1.05;
      const forward = player.radius + LASER_RADIUS + 0.008;
      const ricochetPro = this._hasUnlock(side, 'ricochet_pro');
      const maxBounces = ricochetPro ? MAX_BOUNCES + 3 : MAX_BOUNCES;
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        const sx = player.x + Math.cos(a) * forward;
        const sy = player.y + Math.sin(a) * forward;
        this.projectiles.push({
          id: this.nextProjectileId++,
          owner: side,
          kind: 'laser',
          x: sx,
          y: sy,
          prevX: player.x,
          prevY: player.y,
          vx: Math.cos(a) * boltSpeed,
          vy: Math.sin(a) * boltSpeed,
          radius: LASER_RADIUS,
          damage: 1,
          bounces: 0,
          maxBounces
        });
      }
      if (events) {
        events.push(this._makeEvent('shoot', player.x, player.y, side, null, 'nova_burst'));
      }
    } else if (kind === 'vortex') {
      player.vortex = VORTEX_DURATION;
    } else if (kind === 'pierce') {
      player.pierce = PIERCE_DURATION;
    } else if (kind === 'freeze') {
      for (const otherSide of this.activeSides) {
        if (otherSide === side) continue;
        const enemy = this.players[otherSide];
        if (enemy && enemy.alive) {
          enemy.frozen = Math.max(enemy.frozen, FREEZE_DURATION);
        }
      }
    }
  }

  _makeEvent(event, x, y, side, winner, kind) {
    return {
      type: 'event',
      event,
      x,
      y,
      side,
      winner,
      kind,
      scores: { left: this.scores.left, center: this.scores.center, right: this.scores.right }
    };
  }

  /**
   * Builds a lobby_update packet matching CONTRACT.md (+ 3P, Open-World & middle-player state).
   */
  getLobbyUpdate(takenSides) {
    return {
      type: 'lobby_update',
      takenSides: {
        left: Boolean(takenSides && takenSides.left),
        center: Boolean(takenSides && takenSides.center),
        right: Boolean(takenSides && takenSides.right)
      },
      screenCount: this.screenCount,
      activeSides: this.activeSides,
      sectorOrder: [...this.sectorOrder],
      gameMode: this.gameMode,
      middleMode: this.middleMode,
      currentMiddleSide: this.currentMiddleSide,
      phase: this.phase,
      bezelGap: this.bezelGap,
      scores: { left: this.scores.left, center: this.scores.center, right: this.scores.right },
      unlocks: {
        left: [...this.unlocks.left],
        center: [...this.unlocks.center],
        right: [...this.unlocks.right]
      },
      pendingUnlocks: { ...this.pendingUnlocks },
      unlockOffers: {
        left: [...this.unlockOffers.left],
        center: [...this.unlockOffers.center],
        right: [...this.unlockOffers.right]
      },
      rerollsLeft: { ...this.rerollsLeft },
      unlockCatalog: UNLOCK_CATALOG
    };
  }

  _serializePlayer(side, player) {
    if (!player.alive) {
      return {
        x: r4(player.x),
        y: r4(player.y),
        radius: player.radius,
        hp: player.hp,
        maxHp: player.maxHp,
        alive: false
      };
    }

    const out = {
      x: r4(player.x),
      y: r4(player.y),
      vx: r4(player.vx),
      vy: r4(player.vy),
      radius: player.radius,
      hp: player.hp,
      maxHp: player.maxHp,
      alive: true,
      facing: player.facing,
      aimAngle: r4(player.aimAngle)
    };

    if (player.aimY !== null) out.aimY = r4(player.aimY);
    if (player.dashCooldown > 0) out.dashCooldown = r2(player.dashCooldown);
    if (player.dashCooldownMax !== DASH_COOLDOWN) out.dashCooldownMax = player.dashCooldownMax;
    if (player.dashTimer > 0) out.dashActive = true;
    if (player.shield > 0) out.shield = r2(player.shield);
    if (player.rapidFire > 0) out.rapidFire = r2(player.rapidFire);
    if (player.tripleShot > 0) out.tripleShot = r2(player.tripleShot);
    if (player.megaLaser > 0) out.megaLaser = r2(player.megaLaser);
    if (player.wormhole > 0) out.wormhole = r2(player.wormhole);
    if (player.homing > 0) out.homing = r2(player.homing);
    if (player.slowed > 0) out.slowed = r2(player.slowed);
    if (player.cloak > 0) out.cloak = r2(player.cloak);
    if (player.overdrive > 0) out.overdrive = r2(player.overdrive);
    if (player.reflect > 0) out.reflect = r2(player.reflect);
    if (player.vortex > 0) out.vortex = r2(player.vortex);
    if (player.pierce > 0) out.pierce = r2(player.pierce);
    if (player.frozen > 0) out.frozen = r2(player.frozen);

    if (player.hasDrone) {
      out.hasDrone = true;
      out.droneX = r4(player.x + Math.cos(player.droneAngle) * 0.072);
      out.droneY = r4(player.y + Math.sin(player.droneAngle) * 0.072);
    }
    if (this._hasUnlock(side, 'warp_drive') && player.warpCooldown > 0) out.warpCooldown = r2(player.warpCooldown);
    if (this._hasUnlock(side, 'ion_nova') && player.novaCooldown > 0) out.novaCooldown = r2(player.novaCooldown);
    if (this._hasUnlock(side, 'plasma_mines') && player.mineCooldown > 0) out.mineCooldown = r2(player.mineCooldown);
    if (this._hasUnlock(side, 'turret_beacon') && player.turretCooldown > 0) out.turretCooldown = r2(player.turretCooldown);
    if (this._hasUnlock(side, 'phase_cloak') && player.cloakCooldown > 0) out.cloakCooldown = r2(player.cloakCooldown);
    if (this._hasUnlock(side, 'orbital_beam') && player.salvoCooldown > 0) out.salvoCooldown = r2(player.salvoCooldown);
    if (this._hasUnlock(side, 'supernova_detonator') && player.supernovaCooldown > 0) {
      out.supernovaCooldown = r2(player.supernovaCooldown);
    }
    if (player.supernovaCharge > 0) out.supernovaCharge = r2(player.supernovaCharge);
    if (this._hasUnlock(side, 'hyper_railbeam') && player.railbeamCooldown > 0) {
      out.railbeamCooldown = r2(player.railbeamCooldown);
    }
    if (this._hasUnlock(side, 'black_hole_singularity') && player.blackholeCooldown > 0) {
      out.blackholeCooldown = r2(player.blackholeCooldown);
    }
    if (player.boostTimer > 0) out.boostTimer = r2(player.boostTimer);
    if (player.inNebula) out.inNebula = true;

    return out;
  }

  /**
   * Builds a compact 60 Hz state packet matching CONTRACT.md (+ 3P, Open-World & unlocks).
   */
  getState() {
    const out = {
      type: 'state',
      tick: this.tick,
      timestamp: Date.now(),
      phase: this.phase,
      screenCount: this.screenCount,
      activeSides: this.activeSides,
      sectorOrder: [...this.sectorOrder],
      gameMode: this.gameMode,
      middleMode: this.middleMode,
      currentMiddleSide: this.currentMiddleSide,
      expandTriggerSec: EXPAND_TRIGGER_SEC,
      bezelGap: this.bezelGap,
      worldWidth: r4(this.worldWidth),
      worldHeight: r4(this.worldHeight),
      roundTime: r2(this.roundTime),
      arenaExpanded: this.arenaExpanded,
      expandProgress: r2(this.expandProgress),
      scores: { left: this.scores.left, center: this.scores.center, right: this.scores.right },
      winner: this.winner,
      unlocks: {
        left: [...this.unlocks.left],
        center: [...this.unlocks.center],
        right: [...this.unlocks.right]
      },
      players: {
        left: this._serializePlayer('left', this.players.left),
        center: this._serializePlayer('center', this.players.center),
        right: this._serializePlayer('right', this.players.right)
      },
      projectiles: this.projectiles.map((p) => ({
        id: p.id,
        owner: p.owner,
        kind: p.kind,
        x: r4(p.x),
        y: r4(p.y),
        prevX: r4(p.prevX),
        prevY: r4(p.prevY),
        vx: r4(p.vx),
        vy: r4(p.vy),
        radius: p.radius,
        bounces: p.bounces
      })),
      powerups: this.powerups.map((pu) => ({
        id: pu.id,
        kind: pu.kind,
        x: r4(pu.x),
        y: r4(pu.y),
        radius: pu.radius
      })),
      obstacles: this.obstacles.map((ob) => ({
        id: ob.id,
        x: r4(ob.x),
        y: r4(ob.y),
        radius: r4(ob.radius),
        angle: r4(ob.angle),
        hp: ob.hp,
        maxHp: ob.maxHp
      })),
      mines: this.mines.map((m) => ({
        id: m.id,
        owner: m.owner,
        x: r4(m.x),
        y: r4(m.y),
        radius: m.radius,
        armed: m.armTimer <= 0
      })),
      portals: this.portals.map((pt) => ({
        id: pt.id,
        targetId: pt.targetId,
        x: r4(pt.x),
        y: r4(pt.y),
        radius: pt.radius
      })),
      turrets: this.turrets.map((t) => ({
        id: t.id,
        owner: t.owner,
        x: r4(t.x),
        y: r4(t.y),
        angle: r4(t.angle),
        ttl: r2(t.ttl)
      }))
    };

    if (this.beams.length > 0) {
      out.beams = this.beams.map((b) => ({
        id: b.id,
        owner: b.owner,
        x: r4(b.x),
        y: r4(b.y),
        angle: r4(b.angle),
        state: b.state,
        timer: r2(b.timer)
      }));
    }
    if (this.blackHoles.length > 0) {
      out.blackHoles = this.blackHoles.map((bh) => ({
        id: bh.id,
        owner: bh.owner,
        x: r4(bh.x),
        y: r4(bh.y),
        r: bh.radius,
        ttl: r2(bh.ttl)
      }));
    }
    if (this.nebulaZones.length > 0) {
      out.nebulaZones = this.nebulaZones.map((nb) => ({
        id: nb.id,
        kind: nb.kind,
        x: r4(nb.x),
        y: r4(nb.y),
        r: nb.r
      }));
    }
    if (this.boostGates.length > 0) {
      out.boostGates = this.boostGates.map((g) => ({
        id: g.id,
        x: r4(g.x),
        y: r4(g.y),
        r: g.r,
        angle: r2(g.angle)
      }));
    }
    if (this.sectorBeacon) {
      out.sectorBeacon = {
        x: r4(this.sectorBeacon.x),
        y: r4(this.sectorBeacon.y),
        r: this.sectorBeacon.r,
        owner: this.sectorBeacon.owner,
        progress: r2(this.sectorBeacon.progress),
        cooldown: r2(this.sectorBeacon.cooldown)
      };
    }

    if (this.phase === 'round_over') {
      out.pendingUnlocks = { ...this.pendingUnlocks };
      out.unlockOffers = {
        left: [...this.unlockOffers.left],
        center: [...this.unlockOffers.center],
        right: [...this.unlockOffers.right]
      };
      out.rerollsLeft = { ...this.rerollsLeft };
    }

    return out;
  }
}

module.exports = {
  GameEngine,
  ALL_SIDES,
  GAME_MODES,
  MIDDLE_MODES,
  UNLOCK_CATALOG,
  POWERUP_KINDS,
  DEFAULT_BEZEL_GAP,
  MIN_BEZEL_GAP,
  MAX_BEZEL_GAP,
  PLAYER_RADIUS,
  MAX_HP,
  LASER_SPEED,
  CALIBRATION_SPEED,
  EXPAND_TRIGGER_SEC,
  OPEN_WORLD_WIDTH,
  EXPANDED_HEIGHT
};
