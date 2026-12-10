'use strict';

const DEFAULT_BEZEL_GAP = 0.06;
const MIN_BEZEL_GAP = 0.0;
const MAX_BEZEL_GAP = 0.25;

const PLAYER_RADIUS = 0.032;
const WALL_MARGIN = 0.02;
const MAX_HP = 5;
const PLAYER_SPEED = 0.55;
const DASH_DURATION = 0.16;
const DASH_SPEED_MULT = 3.2;
const DASH_COOLDOWN = 2.0;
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

const CALIBRATION_SPEED = 0.85;
const CALIBRATION_RADIUS = 0.016;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function emptyKeys() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    shoot: false,
    dash: false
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
   * Authoritative 60 Hz Cross-Screen Duel simulation engine.
   */
  constructor() {
    this.bezelGap = DEFAULT_BEZEL_GAP;
    this.worldWidth = 2.0 + this.bezelGap;
    this.phase = 'lobby';
    this.tick = 0;
    this.scores = { left: 0, right: 0 };
    this.winner = null;

    this.nextProjectileId = 1;
    this.nextPowerupId = 1;
    this.powerupTimer = 0;
    this.nextPowerupSide = 'left';

    this.inputs = {
      left: { keys: emptyKeys(), aimY: null },
      right: { keys: emptyKeys(), aimY: null }
    };

    this.players = {
      left: this._createPlayer('left'),
      right: this._createPlayer('right')
    };
    this.projectiles = [];
    this.powerups = [];
  }

  _createPlayer(side) {
    const startX = side === 'left' ? 0.15 : this.worldWidth - 0.15;
    return {
      x: startX,
      y: 0.5,
      vx: 0,
      vy: 0,
      radius: PLAYER_RADIUS,
      hp: MAX_HP,
      maxHp: MAX_HP,
      alive: true,
      dashCooldown: 0,
      dashCooldownMax: DASH_COOLDOWN,
      dashTimer: 0,
      dashDirX: side === 'left' ? 1 : -1,
      dashDirY: 0,
      shootCooldown: 0,
      shield: 0,
      rapidFire: 0,
      tripleShot: 0,
      megaLaser: 0,
      wormhole: 0,
      homing: 0,
      slowed: 0,
      facing: side === 'left' ? 1 : -1,
      aimY: null
    };
  }

  _clampPlayerPosition(side, player) {
    const minY = player.radius + WALL_MARGIN;
    const maxY = 1.0 - player.radius - WALL_MARGIN;
    player.y = clamp(player.y, minY, maxY);

    if (player.wormhole > 0) {
      // Unlocked full-arena movement while invading through the wormhole
      const minX = player.radius + WALL_MARGIN;
      const maxX = this.worldWidth - player.radius - WALL_MARGIN;
      player.x = clamp(player.x, minX, maxX);
      return;
    }

    if (side === 'left') {
      const minX = player.radius + WALL_MARGIN;
      const maxX = 1.0 - player.radius - WALL_MARGIN;
      player.x = clamp(player.x, minX, maxX);
    } else {
      const minX = 1.0 + this.bezelGap + player.radius + WALL_MARGIN;
      const maxX = this.worldWidth - player.radius - WALL_MARGIN;
      player.x = clamp(player.x, minX, maxX);
    }
  }

  /**
   * Sets bezel gap in [0.0, 0.25] and updates world width and right-side bounds.
   */
  setBezelGap(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return this.bezelGap;
    const prevGap = this.bezelGap;
    this.bezelGap = clamp(Math.round(num * 1000) / 1000, MIN_BEZEL_GAP, MAX_BEZEL_GAP);
    this.worldWidth = 2.0 + this.bezelGap;

    const delta = this.bezelGap - prevGap;
    if (delta !== 0) {
      this.players.right.x += delta;
      this._clampPlayerPosition('right', this.players.right);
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
  setInput(side, keys = {}, aimY = null) {
    if (side !== 'left' && side !== 'right') return;
    const target = this.inputs[side];
    target.keys = {
      up: Boolean(keys && keys.up),
      down: Boolean(keys && keys.down),
      left: Boolean(keys && keys.left),
      right: Boolean(keys && keys.right),
      shoot: Boolean(keys && keys.shoot),
      dash: Boolean(keys && keys.dash)
    };
    if (aimY === null || aimY === undefined) {
      target.aimY = null;
    } else {
      const parsedAim = Number(aimY);
      target.aimY = Number.isFinite(parsedAim) ? clamp(parsedAim, 0.0, 1.0) : null;
    }
  }

  /**
   * Resets a player's input state.
   */
  clearInput(side) {
    if (side !== 'left' && side !== 'right') return;
    this.inputs[side] = { keys: emptyKeys(), aimY: null };
  }

  /**
   * Starts bezel calibration mode with a horizontal test laser crossing both screens.
   */
  startCalibration() {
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
        bounces: 0
      }
    ];
    this.powerups = [];
  }

  /**
   * Starts a match round; optionally resets scores.
   */
  startMatch(resetScores = true) {
    if (resetScores) {
      this.scores = { left: 0, right: 0 };
    }
    this.winner = null;
    this.phase = 'playing';
    this.projectiles = [];
    this.powerups = [];
    this.powerupTimer = 0;
    this.nextPowerupSide = 'left';

    this.players.left = this._createPlayer('left');
    this.players.right = this._createPlayer('right');
  }

  /**
   * Starts next round while keeping accumulated scores.
   */
  rematch() {
    this.startMatch(false);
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

    for (const side of ['left', 'right']) {
      this._updatePlayer(side, dt, events);
    }

    this._updateProjectiles(dt, events);
    if (this.phase === 'playing') {
      this._updatePowerups(dt, events);
    } else {
      lobbyChanged = true;
    }

    return lobbyChanged;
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

    const prevWormhole = player.wormhole;
    player.wormhole = Math.max(0, player.wormhole - dt);
    if (prevWormhole > 0 && player.wormhole <= 0) {
      // Wormhole expired: warp safely back to home screen
      events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_return'));
      player.x = side === 'left' ? 0.22 : this.worldWidth - 0.22;
      player.facing = side === 'left' ? 1 : -1;
      events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_return'));
    }

    const enemySide = side === 'left' ? 'right' : 'left';
    const enemy = this.players[enemySide];
    if (player.wormhole > 0 && enemy && enemy.alive) {
      player.facing = enemy.x >= player.x ? 1 : -1;
    } else {
      player.facing = side === 'left' ? 1 : -1;
    }

    let moveX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let moveY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    const mag = Math.hypot(moveX, moveY);
    if (mag > 0) {
      moveX /= mag;
      moveY /= mag;
    }

    if (keys.dash && player.dashCooldown <= 0 && player.dashTimer <= 0) {
      player.dashTimer = DASH_DURATION;
      player.dashCooldown = DASH_COOLDOWN;
      if (mag > 0) {
        player.dashDirX = moveX;
        player.dashDirY = moveY;
      } else {
        player.dashDirX = player.facing;
        player.dashDirY = 0;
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
  }

  _fireLaser(side, player, events) {
    const isMega = player.megaLaser > 0;
    const isHoming = !isMega && player.homing > 0;
    let cooldown = player.rapidFire > 0 ? RAPID_SHOOT_COOLDOWN : SHOOT_COOLDOWN;
    if (isMega) {
      cooldown = player.rapidFire > 0 ? MEGA_SHOOT_COOLDOWN * 0.65 : MEGA_SHOOT_COOLDOWN;
    }
    player.shootCooldown = cooldown;

    const dirX = player.facing || (side === 'left' ? 1 : -1);
    let baseAngle = 0;
    if (player.aimY !== null) {
      const dy = clamp(player.aimY - player.y, -0.5, 0.5);
      baseAngle = clamp(dy * 1.4, -MAX_AIM_ANGLE, MAX_AIM_ANGLE);
    }

    const offsets = !isMega && player.tripleShot > 0
      ? [-TRIPLE_SPREAD_ANGLE, 0, TRIPLE_SPREAD_ANGLE]
      : [0];

    const projRadius = isMega ? MEGA_LASER_RADIUS : LASER_RADIUS;
    const projSpeed = isMega ? MEGA_LASER_SPEED : LASER_SPEED;
    const projKind = isMega ? 'mega' : isHoming ? 'homing' : 'laser';
    const spawnX = player.x + dirX * (player.radius + projRadius + 0.004);

    for (const offset of offsets) {
      const angle = baseAngle + offset;
      const vx = dirX * Math.cos(angle) * projSpeed;
      const vy = Math.sin(angle) * projSpeed;
      this.projectiles.push({
        id: this.nextProjectileId++,
        owner: side,
        kind: projKind,
        x: spawnX,
        y: player.y,
        prevX: player.x,
        prevY: player.y,
        vx,
        vy,
        radius: projRadius,
        damage: isMega ? 2 : 1,
        bounces: 0
      });
    }

    events.push(this._makeEvent('shoot', spawnX, player.y, side, null, isMega ? 'megalaser' : null));
  }

  _updateProjectiles(dt, events) {
    const remaining = [];

    for (const proj of this.projectiles) {
      proj.prevX = proj.x;
      proj.prevY = proj.y;

      // Homing lasers gently steer toward the opponent
      if (proj.kind === 'homing' && (proj.owner === 'left' || proj.owner === 'right')) {
        const targetSide = proj.owner === 'left' ? 'right' : 'left';
        const target = this.players[targetSide];
        if (target && target.alive) {
          const desiredAngle = Math.atan2(target.y - proj.y, target.x - proj.x);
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

      if (proj.y <= proj.radius) {
        proj.y = proj.radius + (proj.radius - proj.y);
        proj.vy = Math.abs(proj.vy);
        proj.bounces += 1;
        if (proj.bounces > MAX_BOUNCES) {
          destroyed = true;
        } else {
          events.push(this._makeEvent('bounce', proj.x, proj.y, proj.owner, null, null));
        }
      } else if (proj.y >= 1.0 - proj.radius) {
        proj.y = (1.0 - proj.radius) - (proj.y - (1.0 - proj.radius));
        proj.vy = -Math.abs(proj.vy);
        proj.bounces += 1;
        if (proj.bounces > MAX_BOUNCES) {
          destroyed = true;
        } else {
          events.push(this._makeEvent('bounce', proj.x, proj.y, proj.owner, null, null));
        }
      }

      if (destroyed || proj.x < -0.05 || proj.x > this.worldWidth + 0.05) {
        continue;
      }

      if (
        (proj.kind === 'laser' || proj.kind === 'mega' || proj.kind === 'homing') &&
        (proj.owner === 'left' || proj.owner === 'right')
      ) {
        const targetSide = proj.owner === 'left' ? 'right' : 'left';
        const target = this.players[targetSide];
        if (target.alive) {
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
            const dmg = proj.damage || 1;
            if (target.shield > 0) {
              target.shield = 0;
              if (dmg > 1) {
                // Mega laser shatters shield AND deals 1 piercing damage
                target.hp = Math.max(0, target.hp - 1);
                events.push(this._makeEvent('hit', proj.x, proj.y, targetSide, null, 'megalaser'));
                if (target.hp <= 0) {
                  target.alive = false;
                  this.winner = proj.owner;
                  this.scores[this.winner] += 1;
                  this.phase = 'round_over';
                  events.push(
                    this._makeEvent('round_win', target.x, target.y, this.winner, this.winner, null)
                  );
                }
              } else {
                events.push(this._makeEvent('bounce', proj.x, proj.y, targetSide, null, null));
              }
            } else {
              target.hp = Math.max(0, target.hp - dmg);
              events.push(
                this._makeEvent('hit', proj.x, proj.y, targetSide, null, proj.kind === 'mega' ? 'megalaser' : null)
              );
              if (target.hp <= 0) {
                target.alive = false;
                this.winner = proj.owner;
                this.scores[this.winner] += 1;
                this.phase = 'round_over';
                events.push(
                  this._makeEvent('round_win', target.x, target.y, this.winner, this.winner, null)
                );
              }
            }
            continue;
          }
        }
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
      for (const side of ['left', 'right']) {
        const player = this.players[side];
        if (!player.alive) continue;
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
    const side = this.nextPowerupSide;
    this.nextPowerupSide = side === 'left' ? 'right' : 'left';

    const minX = side === 'left' ? 0.14 : 1.0 + this.bezelGap + 0.14;
    const maxX = side === 'left' ? 0.86 : this.worldWidth - 0.14;
    const x = minX + Math.random() * Math.max(0.05, maxX - minX);
    const y = 0.15 + Math.random() * 0.7;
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
    const enemySide = side === 'left' ? 'right' : 'left';
    const enemy = this.players[enemySide];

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
      // Warp player directly onto the opponent's screen near the seam
      player.x = side === 'left' ? 1.0 + this.bezelGap + 0.14 : 0.86;
      if (enemy && enemy.alive) {
        player.facing = enemy.x >= player.x ? 1 : -1;
      }
      if (events) {
        events.push(this._makeEvent('powerup', player.x, player.y, side, null, 'wormhole_exit'));
      }
    } else if (kind === 'homing') {
      player.homing = HOMING_DURATION;
    } else if (kind === 'emp') {
      // Clear all enemy projectiles and slow the opponent
      this.projectiles = this.projectiles.filter((p) => p.owner !== enemySide);
      if (enemy && enemy.alive) {
        enemy.slowed = SLOW_DURATION;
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
      scores: { left: this.scores.left, right: this.scores.right }
    };
  }

  /**
   * Builds a lobby_update packet matching CONTRACT.md.
   */
  getLobbyUpdate(takenSides) {
    return {
      type: 'lobby_update',
      takenSides: {
        left: Boolean(takenSides && takenSides.left),
        right: Boolean(takenSides && takenSides.right)
      },
      phase: this.phase,
      bezelGap: this.bezelGap,
      scores: { left: this.scores.left, right: this.scores.right }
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
      aimY: player.aimY
    };
  }

  /**
   * Builds a 60 Hz state packet matching CONTRACT.md.
   */
  getState() {
    return {
      type: 'state',
      tick: this.tick,
      timestamp: Date.now(),
      phase: this.phase,
      bezelGap: this.bezelGap,
      worldWidth: this.worldWidth,
      scores: { left: this.scores.left, right: this.scores.right },
      winner: this.winner,
      players: {
        left: this._serializePlayer(this.players.left),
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
      }))
    };
  }
}

module.exports = {
  GameEngine,
  DEFAULT_BEZEL_GAP,
  MIN_BEZEL_GAP,
  MAX_BEZEL_GAP,
  PLAYER_RADIUS,
  MAX_HP,
  LASER_SPEED,
  CALIBRATION_SPEED
};
