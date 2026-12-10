'use strict';

const DEFAULT_BEZEL_GAP = 0.06;
const MIN_BEZEL_GAP = 0.0;
const MAX_BEZEL_GAP = 0.25;

const ALL_SIDES = ['left', 'center', 'right'];

const PLAYER_RADIUS = 0.032;
const WALL_MARGIN = 0.02;
const MAX_HP = 5;
const PLAYER_SPEED = 0.55;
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
const POWERUP_INTERVAL = 5.0;
const MAX_POWERUPS = 3;
const POWERUP_KINDS = [
  'shield',
  'rapid',
  'triple',
  'heal',
  'megalaser',
  'wormhole',
  'homing',
  'emp'
];
const SHIELD_DURATION = 8.0;
const RAPID_DURATION = 6.0;
const TRIPLE_DURATION = 6.0;
const MEGA_LASER_DURATION = 5.5;
const WORMHOLE_DURATION = 4.5;
const HOMING_DURATION = 6.0;
const SLOW_DURATION = 4.0;
const SLOW_SPEED_MULT = 0.5;

const EXPAND_TRIGGER_SEC = 20.0;
const EXPAND_DURATION_SEC = 4.0;
const EXPANDED_HEIGHT = 2.2;
const OBSTACLE_COUNT = 7;

const WARP_COOLDOWN = 9.0;
const NOVA_COOLDOWN = 10.0;
const MINE_COOLDOWN = 8.0;
const DRONE_FIRE_INTERVAL = 1.8;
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
    desc: '+3 Extra-Abpraller & +18% Lasertempo',
    type: 'passive',
    key: null
  },
  {
    id: 'wing_drones',
    name: 'BEGLEIT-DROHNE',
    desc: 'Auto-Drohne umkreist & feuert alle 1.8s',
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
  }
];

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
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
    mine: false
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
   * Authoritative 60 Hz Cross-Screen Duel simulation engine (2P & 3P + Open-Space + Slot Unlocks).
   */
  constructor() {
    this.bezelGap = DEFAULT_BEZEL_GAP;
    this.screenCount = 2;
    this.activeSides = ['left', 'right'];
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
    this.powerupTimer = 0;
    this.nextPowerupIndex = 0;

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
  }

  baseWorldWidth() {
    return this.screenCount + (this.screenCount - 1) * this.bezelGap;
  }

  _hasUnlock(side, upgradeId) {
    return Array.isArray(this.unlocks[side]) && this.unlocks[side].includes(upgradeId);
  }

  _createPlayer(side, alive = true) {
    const bw = this.baseWorldWidth();
    let startX = 0.15;
    if (side === 'center') {
      startX = 1.0 + this.bezelGap + 0.5;
    } else if (side === 'right') {
      startX = bw - 0.15;
    }

    const overcharged = this._hasUnlock(side, 'overcharge_hull');
    const afterburner = this._hasUnlock(side, 'afterburner_shield');
    const maxHp = overcharged ? MAX_HP + 2 : MAX_HP;
    const facing = side === 'right' ? -1 : 1;

    return {
      x: startX,
      y: 0.5,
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
      facing,
      aimY: null,
      aimAngle: facing >= 0 ? 0 : Math.PI,
      hasDrone: this._hasUnlock(side, 'wing_drones'),
      droneAngle: side === 'right' ? Math.PI : 0,
      droneFireCooldown: 1.0,
      warpCooldown: 0,
      warpCooldownMax: WARP_COOLDOWN,
      novaCooldown: 0,
      novaCooldownMax: NOVA_COOLDOWN,
      mineCooldown: 0,
      mineCooldownMax: MINE_COOLDOWN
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

    const screenIdx = side === 'left' ? 0 : side === 'center' && this.screenCount === 3 ? 1 : this.screenCount - 1;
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
      if (this.screenCount === 3) {
        this.players.center.x += delta;
        this._clampPlayerPosition('center', this.players.center);
        this.players.right.x += delta * 2;
        this._clampPlayerPosition('right', this.players.right);
      } else {
        this.players.right.x += delta;
        this._clampPlayerPosition('right', this.players.right);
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
      mine: Boolean(keys && keys.mine)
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

    const picked = shuffled.slice(0, 3).map((u) => u.id);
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
      this.screenCount = takenSides && takenSides.center ? 3 : 2;
    } else if (takenSides && takenSides.center) {
      this.screenCount = 3;
    }

    this.activeSides = this.screenCount === 3 ? ['left', 'center', 'right'] : ['left', 'right'];
    this.arenaExpanded = false;
    this.expandProgress = 0;
    this.roundTime = 0;
    this.worldHeight = 1.0;
    this.worldWidth = this.baseWorldWidth();

    this.winner = null;
    this.phase = 'playing';
    this.projectiles = [];
    this.powerups = [];
    this.obstacles = [];
    this.mines = [];
    this.powerupTimer = 0;
    this.nextPowerupIndex = 0;

    this.players = {
      left: this._createPlayer('left', true),
      center: this._createPlayer('center', this.screenCount === 3),
      right: this._createPlayer('right', true)
    };
  }

  /**
   * Starts next round while keeping accumulated scores and unlocked techs.
   */
  rematch(takenSides = null) {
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

    // Trigger giant open-space expansion if players survive past 20s
    if (!this.arenaExpanded && this.roundTime >= EXPAND_TRIGGER_SEC) {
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
    }

    this._updateMines(dt, events);
    this._updateProjectiles(dt, events);

    if (this.phase === 'playing') {
      this._updatePowerups(dt, events);
    } else {
      lobbyChanged = true;
    }

    return lobbyChanged;
  }

  _triggerArenaExpansion(events) {
    this.arenaExpanded = true;
    this.expandProgress = 0;
    const targetW = Math.max(3.6, this.baseWorldWidth() * 1.45);
    const targetH = EXPANDED_HEIGHT;

    this.obstacles = [];
    for (let i = 0; i < OBSTACLE_COUNT; i += 1) {
      const r = 0.055 + Math.random() * 0.045;
      let ox = 0.25 + ((i + 0.5) / OBSTACLE_COUNT) * (targetW - 0.5);
      let oy = 0.28 + Math.random() * (targetH - 0.56);
      ox += (Math.random() - 0.5) * 0.22;
      ox = clamp(ox, r + 0.12, targetW - r - 0.12);

      // Avoid spawning directly on top of a player
      for (const side of this.activeSides) {
        const p = this.players[side];
        if (!p.alive) continue;
        const dx = ox - p.x;
        const dy = oy - p.y;
        if (Math.hypot(dx, dy) < r + 0.25) {
          oy = oy < targetH * 0.5 ? oy + 0.35 : oy - 0.35;
          oy = clamp(oy, r + 0.12, targetH - r - 0.12);
        }
      }

      const speed = 0.03 + Math.random() * 0.045;
      const dir = Math.random() * Math.PI * 2;
      this.obstacles.push({
        id: this.nextObstacleId++,
        x: ox,
        y: oy,
        vx: Math.cos(dir) * speed,
        vy: Math.sin(dir) * speed,
        radius: r,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.7
      });
    }

    events.push(
      this._makeEvent('arena_expand', this.worldWidth * 0.5, this.worldHeight * 0.5, null, null, 'open_space')
    );
  }

  _stepArenaExpansion(dt) {
    const baseW = this.baseWorldWidth();
    const targetW = Math.max(3.6, baseW * 1.45);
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

      // Gently separate ships overlapping obstacles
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
  }

  _findNearestEnemy(side, player) {
    let best = null;
    let bestDistSq = Infinity;
    for (const otherSide of this.activeSides) {
      if (otherSide === side) continue;
      const other = this.players[otherSide];
      if (!other || !other.alive) continue;
      const dx = other.x - player.x;
      const dy = other.y - player.y;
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
    player.warpCooldown = Math.max(0, player.warpCooldown - dt);
    player.novaCooldown = Math.max(0, player.novaCooldown - dt);
    player.mineCooldown = Math.max(0, player.mineCooldown - dt);

    const prevWormhole = player.wormhole;
    player.wormhole = Math.max(0, player.wormhole - dt);
    if (prevWormhole > 0 && player.wormhole <= 0 && !this.arenaExpanded) {
      events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_return'));
      if (side === 'left') {
        player.x = 0.22;
      } else if (side === 'center' && this.screenCount === 3) {
        player.x = 1.0 + this.bezelGap + 0.5;
      } else {
        player.x = this.worldWidth - 0.22;
      }
      player.facing = side === 'right' ? -1 : 1;
      events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_return'));
    }

    const nearest = this._findNearestEnemy(side, player);
    if (this.arenaExpanded || side === 'center' || player.wormhole > 0) {
      if (nearest) {
        player.facing = nearest.player.x >= player.x ? 1 : -1;
      }
    } else {
      player.facing = side === 'right' ? -1 : 1;
    }

    // Compute 360° or classic aimAngle
    if (this.arenaExpanded || side === 'center') {
      if (input.aimWorld) {
        const dx = input.aimWorld.x - player.x;
        const dy = input.aimWorld.y - player.y;
        if (Math.hypot(dx, dy) > 0.01) {
          player.aimAngle = Math.atan2(dy, dx);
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

    // Active unlocked abilities: Warp Drive, Ion Nova, Gravity Mines
    if (keys.warp && this._hasUnlock(side, 'warp_drive') && player.warpCooldown <= 0) {
      this._activateWarpDrive(side, player, moveX, moveY, mag, events);
    }
    if (keys.nova && this._hasUnlock(side, 'ion_nova') && player.novaCooldown <= 0) {
      this._activateIonNova(side, player, events);
    }
    if (keys.mine && this._hasUnlock(side, 'plasma_mines') && player.mineCooldown <= 0) {
      this._activateGravityMine(side, player, events);
    }

    // Dash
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

    const slowMult = player.slowed > 0 ? SLOW_SPEED_MULT : 1.0;
    if (player.dashTimer > 0) {
      player.dashTimer = Math.max(0, player.dashTimer - dt);
      const speed = PLAYER_SPEED * DASH_SPEED_MULT * slowMult;
      player.vx = player.dashDirX * speed;
      player.vy = player.dashDirY * speed;
    } else {
      player.vx = moveX * PLAYER_SPEED * slowMult;
      player.vy = moveY * PLAYER_SPEED * slowMult;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;
    this._clampPlayerPosition(side, player);

    if (keys.shoot && player.shootCooldown <= 0) {
      this._fireLaser(side, player, events);
    }

    // Companion wing drone auto-fire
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
          maxBounces: this._hasUnlock(side, 'ricochet_pro') ? MAX_BOUNCES + 3 : MAX_BOUNCES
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
      const target = this._findNearestEnemy(side, player);
      const targetScreenIdx = target
        ? target.side === 'left'
          ? 0
          : target.side === 'center' && this.screenCount === 3
            ? 1
            : this.screenCount - 1
        : side === 'left'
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

  _fireLaser(side, player, events) {
    const isMega = player.megaLaser > 0;
    const isHoming = !isMega && player.homing > 0;
    let cooldown = player.rapidFire > 0 ? RAPID_SHOOT_COOLDOWN : SHOOT_COOLDOWN;
    if (isMega) {
      cooldown = player.rapidFire > 0 ? MEGA_SHOOT_COOLDOWN * 0.65 : MEGA_SHOOT_COOLDOWN;
    }
    player.shootCooldown = cooldown;

    const baseAngle = player.aimAngle;
    const offsets = !isMega && player.tripleShot > 0
      ? [-TRIPLE_SPREAD_ANGLE, 0, TRIPLE_SPREAD_ANGLE]
      : [0];

    const ricochetPro = this._hasUnlock(side, 'ricochet_pro');
    const twinBlaster = !isMega && this._hasUnlock(side, 'twin_blaster');

    const projRadius = isMega ? MEGA_LASER_RADIUS : LASER_RADIUS;
    const baseSpeed = isMega ? MEGA_LASER_SPEED : LASER_SPEED;
    const projSpeed = ricochetPro ? baseSpeed * 1.18 : baseSpeed;
    const projKind = isMega ? 'mega' : isHoming ? 'homing' : 'laser';
    const maxBounces = ricochetPro ? MAX_BOUNCES + 3 : MAX_BOUNCES;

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

  _damagePlayer(targetSide, attackerSide, dmg, hitX, hitY, kind, events) {
    const target = this.players[targetSide];
    if (!target || !target.alive) return;

    if (target.shield > 0) {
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

        // Award 1 slot-machine unlock pick if winner still has locked techs
        if (this.unlocks[winnerSide].length < UNLOCK_CATALOG.length) {
          this.pendingUnlocks[winnerSide] += 1;
          this.rerollsLeft[winnerSide] = 1;
          this.rollUnlockOffers(winnerSide);
        }

        events.push(
          this._makeEvent('round_win', target.x, target.y, winnerSide, winnerSide, null)
        );
      }
    }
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

  _updateProjectiles(dt, events) {
    const remaining = [];

    for (const proj of this.projectiles) {
      proj.prevX = proj.x;
      proj.prevY = proj.y;

      // Homing lasers steer toward nearest enemy
      if (proj.kind === 'homing' && ALL_SIDES.includes(proj.owner)) {
        let bestTarget = null;
        let bestDistSq = Infinity;
        for (const candidateSide of this.activeSides) {
          if (candidateSide === proj.owner) continue;
          const candidate = this.players[candidateSide];
          if (!candidate || !candidate.alive) continue;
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
          events.push(this._makeEvent('bounce', proj.x, proj.y, proj.owner, null, null));
        }
      } else if (proj.y >= this.worldHeight - proj.radius) {
        proj.y = (this.worldHeight - proj.radius) - (proj.y - (this.worldHeight - proj.radius));
        proj.vy = -Math.abs(proj.vy);
        proj.bounces += 1;
        if (proj.bounces > limitBounces) {
          destroyed = true;
        } else {
          events.push(this._makeEvent('bounce', proj.x, proj.y, proj.owner, null, null));
        }
      }

      // Reflect off drifting asteroid obstacles in expanded mode
      if (!destroyed && this.arenaExpanded && this.obstacles.length > 0) {
        for (const ob of this.obstacles) {
          const dx = proj.x - ob.x;
          const dy = proj.y - ob.y;
          const minR = ob.radius + proj.radius;
          const dist = Math.hypot(dx, dy);
          if (dist < minR && dist > 1e-6) {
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
            if (proj.bounces > limitBounces) {
              destroyed = true;
            } else {
              events.push(this._makeEvent('bounce', proj.x, proj.y, proj.owner, null, null));
            }
            break;
          }
        }
      }

      if (destroyed || proj.x < -0.05 || proj.x > this.worldWidth + 0.05) {
        continue;
      }

      if (
        (proj.kind === 'laser' || proj.kind === 'mega' || proj.kind === 'homing') &&
        ALL_SIDES.includes(proj.owner)
      ) {
        let hitSomething = false;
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
            this._damagePlayer(
              targetSide,
              proj.owner,
              proj.damage || 1,
              proj.x,
              proj.y,
              proj.kind === 'mega' ? 'megalaser' : null,
              events
            );
            hitSomething = true;
            break;
          }
        }
        if (hitSomething) continue;
      }

      remaining.push(proj);
    }

    this.projectiles = remaining;
  }

  _updatePowerups(dt, events) {
    this.powerupTimer += dt;
    if (this.powerupTimer >= POWERUP_INTERVAL) {
      this.powerupTimer -= POWERUP_INTERVAL;
      if (this.powerups.length < MAX_POWERUPS) {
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
      const screenIdx = spawnSide === 'left' ? 0 : spawnSide === 'center' && this.screenCount === 3 ? 1 : this.screenCount - 1;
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
        const nearest = this._findNearestEnemy(side, player);
        if (nearest) {
          const targetIdx = nearest.side === 'left' ? 0 : nearest.side === 'center' && this.screenCount === 3 ? 1 : this.screenCount - 1;
          player.x = targetIdx * (1.0 + this.bezelGap) + (nearest.player.x < targetIdx * (1.0 + this.bezelGap) + 0.5 ? 0.84 : 0.16);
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
   * Builds a lobby_update packet matching CONTRACT.md (+ 3P & unlock state).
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

  _serializePlayer(player) {
    return {
      x: player.x,
      y: player.y,
      vx: player.vx,
      vy: player.vy,
      radius: player.radius,
      hp: player.hp,
      maxHp: player.maxHp,
      alive: player.alive,
      dashCooldown: player.dashCooldown,
      dashCooldownMax: player.dashCooldownMax,
      dashActive: player.dashTimer > 0,
      shield: player.shield,
      rapidFire: player.rapidFire,
      tripleShot: player.tripleShot,
      megaLaser: player.megaLaser,
      wormhole: player.wormhole,
      homing: player.homing,
      slowed: player.slowed,
      facing: player.facing,
      aimY: player.aimY,
      aimAngle: player.aimAngle,
      hasDrone: player.hasDrone,
      droneX: player.x + Math.cos(player.droneAngle) * 0.072,
      droneY: player.y + Math.sin(player.droneAngle) * 0.072,
      warpCooldown: player.warpCooldown,
      warpCooldownMax: player.warpCooldownMax,
      novaCooldown: player.novaCooldown,
      novaCooldownMax: player.novaCooldownMax,
      mineCooldown: player.mineCooldown,
      mineCooldownMax: player.mineCooldownMax
    };
  }

  /**
   * Builds a 60 Hz state packet matching CONTRACT.md (+ 3P, expansion & unlocks).
   */
  getState() {
    return {
      type: 'state',
      tick: this.tick,
      timestamp: Date.now(),
      phase: this.phase,
      screenCount: this.screenCount,
      activeSides: this.activeSides,
      bezelGap: this.bezelGap,
      worldWidth: this.worldWidth,
      worldHeight: this.worldHeight,
      roundTime: this.roundTime,
      arenaExpanded: this.arenaExpanded,
      expandProgress: this.expandProgress,
      scores: { left: this.scores.left, center: this.scores.center, right: this.scores.right },
      winner: this.winner,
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
      unlockCatalog: UNLOCK_CATALOG,
      players: {
        left: this._serializePlayer(this.players.left),
        center: this._serializePlayer(this.players.center),
        right: this._serializePlayer(this.players.right)
      },
      projectiles: this.projectiles.map((p) => ({
        id: p.id,
        owner: p.owner,
        kind: p.kind,
        x: p.x,
        y: p.y,
        prevX: p.prevX,
        prevY: p.prevY,
        vx: p.vx,
        vy: p.vy,
        radius: p.radius,
        bounces: p.bounces
      })),
      powerups: this.powerups.map((pu) => ({
        id: pu.id,
        kind: pu.kind,
        x: pu.x,
        y: pu.y,
        radius: pu.radius
      })),
      obstacles: this.obstacles.map((ob) => ({
        id: ob.id,
        x: ob.x,
        y: ob.y,
        radius: ob.radius,
        angle: ob.angle
      })),
      mines: this.mines.map((m) => ({
        id: m.id,
        owner: m.owner,
        x: m.x,
        y: m.y,
        radius: m.radius,
        armed: m.armTimer <= 0
      }))
    };
  }
}

module.exports = {
  GameEngine,
  ALL_SIDES,
  UNLOCK_CATALOG,
  DEFAULT_BEZEL_GAP,
  MIN_BEZEL_GAP,
  MAX_BEZEL_GAP,
  PLAYER_RADIUS,
  MAX_HP,
  LASER_SPEED,
  CALIBRATION_SPEED,
  EXPAND_TRIGGER_SEC
};
