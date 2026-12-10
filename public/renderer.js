'use strict';

(function () {
  const COLORS = {
    bg: '#06070f',
    grid: 'rgba(60, 110, 210, 0.09)',
    left: '#00f0ff',
    leftGlow: 'rgba(0, 240, 255, 0.28)',
    leftCore: '#d9feff',
    right: '#ff2a85',
    rightGlow: 'rgba(255, 42, 133, 0.28)',
    rightCore: '#ffd6e8',
    calibration: '#ffd13b',
    calibrationGlow: 'rgba(255, 209, 59, 0.3)',
    calibrationCore: '#fff9d6',
    shield: '#00f0ff',
    rapid: '#ffd13b',
    triple: '#b666ff',
    heal: '#39ff9c',
    megalaser: '#ff5e00',
    megalaserGlow: 'rgba(255, 94, 0, 0.34)',
    megalaserCore: '#fff4d6',
    wormhole: '#d946ef',
    wormholeGlow: 'rgba(217, 70, 239, 0.32)',
    homing: '#b8ff00',
    homingGlow: 'rgba(184, 255, 0, 0.3)',
    homingCore: '#f4ffd1',
    emp: '#38bdf8',
    white: '#ffffff'
  };

  const MAX_AIM_ANGLE = 0.49;
  const TRAIL_MAX_POINTS = 10;
  const MAX_PARTICLES = 120;
  const CULL_MARGIN_PX = 180;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  class CrossScreenRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      // Cap DPR at 1.5 to avoid 4x pixel fill-rate cost on scaled laptops
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      this.particles = [];
      this.shockwaves = [];
      this.dashGhosts = [];
      this.projectileTrails = new Map();

      this.shakeTime = 0;
      this.shakeDuration = 0.22;
      this.shakeMagnitude = 0;

      // Offscreen cached background (rebuilt only on resize or side change)
      this.bgCanvas = document.createElement('canvas');
      this.bgCtx = this.bgCanvas.getContext('2d', { alpha: false });
      this.bgCachedSide = null;

      this.stars = this._createStars(42);
      this.resize();
    }

    _createStars(count) {
      const stars = [];
      for (let i = 0; i < count; i += 1) {
        stars.push({
          x: Math.random(),
          y: Math.random(),
          r: 0.7 + Math.random() * 1.2,
          alpha: 0.16 + Math.random() * 0.3
        });
      }
      return stars;
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      this.bgCanvas.width = Math.max(1, Math.floor(this.width * this.dpr));
      this.bgCanvas.height = Math.max(1, Math.floor(this.height * this.dpr));
      this.bgCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.bgCachedSide = null;
    }

    _rebuildBackgroundCache(side) {
      const ctx = this.bgCtx;
      const w = this.width;
      const h = this.height;

      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle radial glow
      const grad = ctx.createRadialGradient(
        side === 'left' ? w * 0.85 : w * 0.15,
        h * 0.5,
        20,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.85
      );
      grad.addColorStop(0, side === 'left' ? 'rgba(0, 140, 255, 0.08)' : 'rgba(255, 42, 133, 0.08)');
      grad.addColorStop(1, 'rgba(6, 7, 15, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle cyber grid
      const gridStep = Math.max(52, Math.round(Math.min(w, h) / 13));
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x += gridStep) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
      }
      for (let y = 0; y <= h; y += gridStep) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
      }
      ctx.stroke();

      // Static ambient stars baked into background cache
      for (const s of this.stars) {
        ctx.fillStyle = `rgba(180, 220, 255, ${s.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glowing transition seam on the inner monitor edge
      const seamX = side === 'left' ? w - 2 : 2;
      const seamGrad = ctx.createLinearGradient(0, 0, 0, h);
      const seamColor = side === 'left' ? 'rgba(0, 240, 255, 0.42)' : 'rgba(255, 42, 133, 0.42)';
      seamGrad.addColorStop(0, 'rgba(0,0,0,0)');
      seamGrad.addColorStop(0.5, seamColor);
      seamGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = seamGrad;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(seamX, 0);
      ctx.lineTo(seamX, h);
      ctx.stroke();

      this.bgCachedSide = side;
    }

    /**
     * Converts normalized world coordinates to local screen pixels.
     * left:  screenX = worldX * width
     * right: screenX = (worldX - (1.0 + bezelGap)) * width
     * both:  screenY = worldY * height
     */
    worldToScreen(worldX, worldY, viewSide, bezelGap) {
      const gap = Number.isFinite(bezelGap) ? bezelGap : 0.06;
      const sx = viewSide === 'right'
        ? (worldX - (1.0 + gap)) * this.width
        : worldX * this.width;
      const sy = worldY * this.height;
      return { x: sx, y: sy };
    }

    isScreenPointVisible(sx, sy, margin = CULL_MARGIN_PX) {
      return (
        sx >= -margin &&
        sx <= this.width + margin &&
        sy >= -margin &&
        sy <= this.height + margin
      );
    }

    triggerShake(magnitude = 10, duration = 0.2) {
      if (magnitude >= this.shakeMagnitude || this.shakeTime <= 0) {
        this.shakeMagnitude = magnitude;
        this.shakeDuration = duration;
        this.shakeTime = duration;
      }
    }

    handleEvent(ev, viewSide, bezelGap) {
      if (!ev || !ev.event) return;
      const wx = typeof ev.x === 'number' ? ev.x : 0.5;
      const wy = typeof ev.y === 'number' ? ev.y : 0.5;
      const pos = this.worldToScreen(wx, wy, viewSide, bezelGap);
      const onThisScreen = this.isScreenPointVisible(pos.x, pos.y, 140);

      switch (ev.event) {
        case 'shoot': {
          if (onThisScreen) {
            const isMega = ev.kind === 'megalaser';
            const color = isMega ? COLORS.megalaser : ev.side === 'right' ? COLORS.right : COLORS.left;
            this._spawnParticles(wx, wy, isMega ? 16 : 5, color, isMega ? 0.52 : 0.25, isMega ? 0.28 : 0.15, isMega ? 3.8 : 2.2);
            if (isMega) {
              this._spawnShockwave(wx, wy, COLORS.megalaser, 0.08, 0.2);
              this.triggerShake(7, 0.14);
            }
          }
          break;
        }
        case 'bounce': {
          if (onThisScreen) {
            const color = ev.side === 'right'
              ? COLORS.right
              : ev.side === 'left'
                ? COLORS.left
                : COLORS.calibration;
            this._spawnParticles(wx, wy, 10, color, 0.42, 0.25, 2.5);
            this._spawnShockwave(wx, wy, color, 0.055, 0.2);
          }
          break;
        }
        case 'hit': {
          const isMega = ev.kind === 'megalaser';
          const hitColor = isMega ? COLORS.megalaser : ev.side === 'right' ? COLORS.right : COLORS.left;
          if (onThisScreen) {
            this._spawnParticles(wx, wy, isMega ? 34 : 20, hitColor, isMega ? 0.85 : 0.65, isMega ? 0.48 : 0.38, isMega ? 4.4 : 3.4);
            this._spawnParticles(wx, wy, isMega ? 14 : 8, COLORS.white, 0.55, 0.26, 2.5);
            this._spawnShockwave(wx, wy, hitColor, isMega ? 0.18 : 0.11, isMega ? 0.36 : 0.28);
          }
          if (onThisScreen || ev.side === viewSide) {
            this.triggerShake(isMega ? 18 : 12, isMega ? 0.28 : 0.2);
          } else {
            this.triggerShake(isMega ? 7 : 4, 0.14);
          }
          break;
        }
        case 'dash': {
          if (onThisScreen) {
            const color = ev.side === 'right' ? COLORS.right : COLORS.left;
            this._spawnParticles(wx, wy, 12, color, 0.36, 0.24, 2.6);
            this._spawnShockwave(wx, wy, color, 0.07, 0.2);
          }
          break;
        }
        case 'powerup': {
          const isWormhole = ev.kind === 'wormhole' || ev.kind === 'wormhole_exit' || ev.kind === 'wormhole_return';
          const isEmp = ev.kind === 'emp';
          if (isEmp) {
            this._spawnShockwave(wx, wy, COLORS.emp, 0.45, 0.45);
            this._spawnParticles(wx, wy, 26, COLORS.emp, 0.72, 0.42, 3.2);
            this.triggerShake(8, 0.18);
          } else if (isWormhole) {
            if (onThisScreen) {
              this._spawnShockwave(wx, wy, COLORS.wormhole, 0.18, 0.38);
              this._spawnShockwave(wx, wy, COLORS.left, 0.11, 0.28);
              this._spawnParticles(wx, wy, 24, COLORS.wormhole, 0.56, 0.42, 3.2);
              this.triggerShake(7, 0.16);
            }
          } else if (onThisScreen) {
            const color = COLORS[ev.kind] || COLORS.heal;
            this._spawnParticles(wx, wy, 16, color, 0.48, 0.34, 2.8);
            this._spawnShockwave(wx, wy, color, 0.1, 0.3);
          }
          break;
        }
        case 'round_win': {
          const winColor = ev.winner === 'right' ? COLORS.right : COLORS.left;
          if (onThisScreen) {
            this._spawnParticles(wx, wy, 36, winColor, 0.85, 0.65, 4.0);
            this._spawnParticles(wx, wy, 16, COLORS.rapid, 0.65, 0.55, 3.0);
            this._spawnShockwave(wx, wy, winColor, 0.22, 0.48);
          }
          this.triggerShake(14, 0.3);
          break;
        }
        default:
          break;
      }
    }

    _spawnParticles(wx, wy, count, color, speed, life, size) {
      for (let i = 0; i < count; i += 1) {
        if (this.particles.length >= MAX_PARTICLES) {
          this.particles.shift();
        }
        const angle = Math.random() * Math.PI * 2;
        const mag = speed * (0.25 + Math.random() * 0.85);
        this.particles.push({
          x: wx,
          y: wy,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag,
          life: life * (0.65 + Math.random() * 0.5),
          maxLife: life,
          color,
          size: size * (0.65 + Math.random() * 0.7)
        });
      }
    }

    _spawnShockwave(wx, wy, color, maxRadius, duration) {
      this.shockwaves.push({
        x: wx,
        y: wy,
        color,
        maxRadius,
        age: 0,
        duration
      });
    }

    clearEffects() {
      this.particles = [];
      this.shockwaves = [];
      this.dashGhosts = [];
      this.projectileTrails.clear();
      this.shakeTime = 0;
    }

    render(state, dt, viewSide, nowMs) {
      const ctx = this.ctx;
      const side = viewSide === 'right' ? 'right' : 'left';
      const bezelGap = state && typeof state.bezelGap === 'number' ? state.bezelGap : 0.06;
      const phase = state ? state.phase : 'lobby';
      const timeSec = nowMs * 0.001;

      if (this.bgCachedSide !== side) {
        this._rebuildBackgroundCache(side);
      }

      this._updateEffects(dt, state);

      // Screen shake offset
      let shakeX = 0;
      let shakeY = 0;
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        const factor = this.shakeDuration > 0 ? this.shakeTime / this.shakeDuration : 0;
        const amp = this.shakeMagnitude * factor;
        shakeX = (Math.random() * 2 - 1) * amp;
        shakeY = (Math.random() * 2 - 1) * amp;
      }

      ctx.save();
      if (shakeX !== 0 || shakeY !== 0) {
        ctx.fillStyle = COLORS.bg;
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.translate(shakeX, shakeY);
      }

      // Single fast blit for static background
      ctx.drawImage(this.bgCanvas, 0, 0, this.width, this.height);

      if (phase === 'calibration') {
        this._drawCalibrationGuides(ctx, side, bezelGap, timeSec);
      }

      if (state) {
        this._drawPowerups(ctx, state.powerups || [], side, bezelGap, timeSec);
        this._drawDashGhosts(ctx, side, bezelGap);
        this._drawProjectiles(ctx, state.projectiles || [], side, bezelGap);

        if (phase !== 'calibration' && state.players) {
          this._drawPlayer(ctx, 'left', state.players.left, side, bezelGap, timeSec);
          this._drawPlayer(ctx, 'right', state.players.right, side, bezelGap, timeSec);
        }
      }

      this._drawShockwaves(ctx, side, bezelGap);
      this._drawParticles(ctx, side, bezelGap);

      ctx.restore();

      if (state && phase === 'playing' && state.players) {
        this._drawEnemyMarker(ctx, state.players, side, bezelGap, timeSec);
      }
    }

    _updateEffects(dt, state) {
      const damp = Math.pow(0.94, dt * 60);
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= damp;
        p.vy *= damp;
      }

      for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = this.shockwaves[i];
        sw.age += dt;
        if (sw.age >= sw.duration) {
          this.shockwaves.splice(i, 1);
        }
      }

      if (state && state.players && state.phase === 'playing') {
        for (const pSide of ['left', 'right']) {
          const player = state.players[pSide];
          if (player && player.alive && player.dashActive) {
            this.dashGhosts.push({
              side: pSide,
              x: player.x,
              y: player.y,
              radius: player.radius,
              aimY: player.aimY,
              age: 0,
              duration: 0.16
            });
          }
        }
      }
      for (let i = this.dashGhosts.length - 1; i >= 0; i -= 1) {
        const g = this.dashGhosts[i];
        g.age += dt;
        if (g.age >= g.duration) {
          this.dashGhosts.splice(i, 1);
        }
      }

      // Update projectile trail history
      const activeIds = new Set();
      if (state && Array.isArray(state.projectiles)) {
        for (const proj of state.projectiles) {
          activeIds.add(proj.id);
          let trail = this.projectileTrails.get(proj.id);
          if (!trail) {
            trail = [];
            if (typeof proj.prevX === 'number' && typeof proj.prevY === 'number') {
              trail.push({ x: proj.prevX, y: proj.prevY });
            }
            this.projectileTrails.set(proj.id, trail);
          }
          const last = trail[trail.length - 1];
          if (!last || Math.hypot(proj.x - last.x, proj.y - last.y) > 0.004) {
            trail.push({ x: proj.x, y: proj.y });
            const maxPts = proj.kind === 'calibration' ? 16 : TRAIL_MAX_POINTS;
            while (trail.length > maxPts) {
              trail.shift();
            }
          }
        }
      }
      for (const id of this.projectileTrails.keys()) {
        if (!activeIds.has(id)) {
          this.projectileTrails.delete(id);
        }
      }
    }

    _drawCalibrationGuides(ctx, side, bezelGap, timeSec) {
      const w = this.width;
      const h = this.height;
      const edgeX = side === 'left' ? w : 0;
      const inward = side === 'left' ? -1 : 1;

      ctx.save();

      const lines = [
        { y: 0.25, label: '25%', main: false },
        { y: 0.5, label: '50% LASER-ACHSE', main: true },
        { y: 0.75, label: '75%', main: false }
      ];

      for (const line of lines) {
        const py = line.y * h;
        ctx.beginPath();
        ctx.setLineDash(line.main ? [12, 8] : [4, 10]);
        ctx.strokeStyle = line.main
          ? 'rgba(255, 209, 59, 0.55)'
          : 'rgba(142, 163, 199, 0.26)';
        ctx.lineWidth = line.main ? 1.5 : 1;
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.strokeStyle = line.main ? '#ffd13b' : 'rgba(0, 240, 255, 0.65)';
        ctx.lineWidth = line.main ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(edgeX, py);
        ctx.lineTo(edgeX + inward * (line.main ? 56 : 30), py);
        ctx.stroke();

        ctx.font = '700 12px "Segoe UI", sans-serif';
        ctx.fillStyle = line.main ? '#ffd13b' : 'rgba(180, 210, 255, 0.7)';
        ctx.textAlign = side === 'left' ? 'right' : 'left';
        ctx.fillText(line.label, edgeX + inward * 64, py - 6);
      }

      ctx.strokeStyle = 'rgba(255, 209, 59, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < 20; i += 1) {
        const py = (i / 20) * h;
        const len = i % 5 === 0 ? 22 : 10;
        ctx.moveTo(edgeX, py);
        ctx.lineTo(edgeX + inward * len, py);
      }
      ctx.stroke();

      const pulse = 0.75 + 0.25 * Math.sin(timeSec * 3);
      ctx.fillStyle = `rgba(255, 209, 59, ${pulse.toFixed(2)})`;
      ctx.font = '800 13px "Cascadia Code", monospace';
      ctx.textAlign = side === 'left' ? 'right' : 'left';
      const edgeText = side === 'left'
        ? `ÜBERGANGSRAND → (GAP ${bezelGap.toFixed(2)})`
        : `← ÜBERGANGSRAND (GAP ${bezelGap.toFixed(2)})`;
      ctx.fillText(edgeText, edgeX + inward * 18, 86);

      ctx.restore();
    }

    _getPlayerAngle(playerSide, player) {
      let aimOffset = 0;
      if (player && typeof player.aimY === 'number') {
        const dy = clamp(player.aimY - player.y, -0.5, 0.5);
        aimOffset = clamp(dy * 1.4, -MAX_AIM_ANGLE, MAX_AIM_ANGLE);
      }
      const facingRight = player && typeof player.facing === 'number'
        ? player.facing >= 0
        : playerSide === 'left';
      return facingRight ? aimOffset : Math.PI - aimOffset;
    }

    _drawDashGhosts(ctx, viewSide, bezelGap) {
      if (this.dashGhosts.length === 0) return;
      const unitScale = Math.min(this.width, this.height);
      for (const g of this.dashGhosts) {
        const pos = this.worldToScreen(g.x, g.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const alpha = (1 - g.age / g.duration) * 0.35;
        const color = g.side === 'right' ? COLORS.right : COLORS.left;
        const size = g.radius * unitScale;
        const angle = this._getPlayerAngle(g.side, g);

        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(angle);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        this._traceTrianglePath(ctx, size);
        ctx.stroke();
        ctx.restore();
      }
    }

    _traceTrianglePath(ctx, size) {
      ctx.beginPath();
      ctx.moveTo(size * 1.25, 0);
      ctx.lineTo(-size * 0.95, -size * 0.88);
      ctx.lineTo(-size * 0.55, 0);
      ctx.lineTo(-size * 0.95, size * 0.88);
      ctx.closePath();
    }

    _drawPlayer(ctx, playerSide, player, viewSide, bezelGap, timeSec) {
      if (!player || !player.alive) return;

      const pos = this.worldToScreen(player.x, player.y, viewSide, bezelGap);
      if (!this.isScreenPointVisible(pos.x, pos.y)) return;

      const unitScale = Math.min(this.width, this.height);
      const size = player.radius * unitScale;
      const color = playerSide === 'right' ? COLORS.right : COLORS.left;
      const glow = playerSide === 'right' ? COLORS.rightGlow : COLORS.leftGlow;
      const core = playerSide === 'right' ? COLORS.rightCore : COLORS.leftCore;
      const angle = this._getPlayerAngle(playerSide, player);

      ctx.save();
      ctx.translate(pos.x, pos.y);

      // Subtle aim preview line for own player
      if (playerSide === viewSide && typeof player.aimY === 'number') {
        ctx.save();
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = playerSide === 'right'
          ? 'rgba(255, 42, 133, 0.28)'
          : 'rgba(0, 240, 255, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.moveTo(size * 1.4, 0);
        ctx.lineTo(size * 5.2, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Power-up indicator rings
      if (player.rapidFire > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.rapid;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.rotate(timeSec * 3.2);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.tripleShot > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.triple;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.rotate(-timeSec * 2.5);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.megaLaser > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.megalaser;
        ctx.lineWidth = 3.2;
        ctx.setLineDash([12, 5]);
        ctx.rotate(timeSec * 4.5);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.homing > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.homing;
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 6]);
        ctx.rotate(-timeSec * 3.8);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.wormhole > 0) {
        // Spinning purple vortex + remaining duration arc around invading ship
        const ratio = clamp(player.wormhole / 4.5, 0, 1);
        ctx.save();
        ctx.strokeStyle = COLORS.wormholeGlow;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(0, 0, size * 2.05, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = COLORS.wormhole;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, size * 2.05, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.stroke();
        ctx.restore();
      }

      if (player.slowed > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.emp;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 4]);
        ctx.rotate(timeSec * 1.4);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.38, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Shield Aura (layered glow without shadowBlur)
      if (player.shield > 0) {
        const pulse = 1 + 0.06 * Math.sin(timeSec * 8);
        const shieldR = size * 1.62 * pulse;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2 + timeSec * 0.9;
          const hx = Math.cos(a) * shieldR;
          const hy = Math.sin(a) * shieldR;
          if (i === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(0, 240, 255, 0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.3)';
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.95)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }

      ctx.rotate(angle);

      // Engine thruster flame
      const speedMag = Math.hypot(player.vx || 0, player.vy || 0);
      const flameLen = (player.dashActive ? 1.55 : 0.65 + Math.min(0.6, speedMag)) * size;
      const flicker = 0.85 + 0.3 * Math.sin(timeSec * 45);
      ctx.fillStyle = player.dashActive ? '#ffffff' : color;
      ctx.beginPath();
      ctx.moveTo(-size * 0.62, -size * 0.28);
      ctx.lineTo(-size * 0.62 - flameLen * flicker, 0);
      ctx.lineTo(-size * 0.62, size * 0.28);
      ctx.closePath();
      ctx.fill();

      // Layered neon glow halo (replaces expensive shadowBlur)
      this._traceTrianglePath(ctx, size);
      ctx.strokeStyle = glow;
      ctx.lineWidth = player.dashActive ? 14 : 10;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Main triangle body + bright edge
      ctx.fillStyle = 'rgba(8, 14, 28, 0.92)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Inner cockpit core
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(size * 0.55, 0);
      ctx.lineTo(-size * 0.25, -size * 0.28);
      ctx.lineTo(-size * 0.25, size * 0.28);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawProjectiles(ctx, projectiles, viewSide, bezelGap) {
      if (projectiles.length === 0) return;
      const unitScale = Math.min(this.width, this.height);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (const proj of projectiles) {
        const trail = this.projectileTrails.get(proj.id) || [
          { x: proj.prevX ?? proj.x, y: proj.prevY ?? proj.y },
          { x: proj.x, y: proj.y }
        ];

        const screenPts = trail.map((pt) => this.worldToScreen(pt.x, pt.y, viewSide, bezelGap));
        const head = this.worldToScreen(proj.x, proj.y, viewSide, bezelGap);
        screenPts.push(head);

        let anyVisible = false;
        for (const sp of screenPts) {
          if (this.isScreenPointVisible(sp.x, sp.y, CULL_MARGIN_PX)) {
            anyVisible = true;
            break;
          }
        }
        if (!anyVisible) continue;

        const isCalib = proj.kind === 'calibration' || proj.owner === 'calibration';
        const isMega = proj.kind === 'mega';
        const isHoming = proj.kind === 'homing';
        const color = isCalib
          ? COLORS.calibration
          : isMega
            ? COLORS.megalaser
            : isHoming
              ? COLORS.homing
              : proj.owner === 'right'
                ? COLORS.right
                : COLORS.left;
        const glow = isCalib
          ? COLORS.calibrationGlow
          : isMega
            ? COLORS.megalaserGlow
            : isHoming
              ? COLORS.homingGlow
              : proj.owner === 'right'
                ? COLORS.rightGlow
                : COLORS.leftGlow;
        const core = isCalib
          ? COLORS.calibrationCore
          : isMega
            ? COLORS.megalaserCore
            : isHoming
              ? COLORS.homingCore
              : proj.owner === 'right'
                ? COLORS.rightCore
                : COLORS.leftCore;
        const rad = Math.max(4, proj.radius * unitScale);

        // Single-path layered glow trail (3 fast strokes instead of 28 shadowBlur passes!)
        if (screenPts.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(screenPts[0].x, screenPts[0].y);
          for (let i = 1; i < screenPts.length; i += 1) {
            ctx.lineTo(screenPts[i].x, screenPts[i].y);
          }

          // Wide soft neon glow
          ctx.strokeStyle = glow;
          ctx.lineWidth = rad * (isMega ? 3.2 : 2.8);
          ctx.stroke();

          // Crisp colored beam
          ctx.strokeStyle = color;
          ctx.lineWidth = rad * (isMega ? 1.7 : 1.25);
          ctx.stroke();

          // Hot core
          ctx.strokeStyle = core;
          ctx.lineWidth = Math.max(1.5, rad * (isMega ? 0.72 : 0.45));
          ctx.stroke();
        }

        // Laser head (layered circles, zero shadowBlur)
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(head.x, head.y, rad * (isMega ? 2.1 : 1.9), 0, Math.PI * 2);
        ctx.fill();

        if (isHoming) {
          // Diamond warhead for homing laser
          ctx.save();
          ctx.translate(head.x, head.y);
          ctx.rotate(Math.atan2(proj.vy || 0, proj.vx || 1));
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(rad * 1.4, 0);
          ctx.lineTo(0, -rad * 0.9);
          ctx.lineTo(-rad * 1.1, 0);
          ctx.lineTo(0, rad * 0.9);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = COLORS.white;
          ctx.beginPath();
          ctx.arc(0, 0, rad * 0.42, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(head.x, head.y, rad * 0.95, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = COLORS.white;
          ctx.beginPath();
          ctx.arc(head.x, head.y, rad * (isMega ? 0.6 : 0.48), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    _drawPowerups(ctx, powerups, viewSide, bezelGap, timeSec) {
      if (powerups.length === 0) return;
      const unitScale = Math.min(this.width, this.height);

      for (const pu of powerups) {
        const pos = this.worldToScreen(pu.x, pu.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const r = Math.max(12, pu.radius * unitScale);
        const color = COLORS[pu.kind] || COLORS.heal;
        const bob = Math.sin(timeSec * 4 + pu.id) * 4;
        const pulse = 1 + 0.08 * Math.sin(timeSec * 6 + pu.id);

        ctx.save();
        ctx.translate(pos.x, pos.y + bob);

        // Soft outer halo without shadowBlur
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, r * pulse * 1.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(10, 14, 28, 0.9)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const s = r * 0.52;
        if (pu.kind === 'shield') {
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.85, -s * 0.45);
          ctx.lineTo(s * 0.65, s * 0.45);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.65, s * 0.45);
          ctx.lineTo(-s * 0.85, -s * 0.45);
          ctx.closePath();
          ctx.stroke();
        } else if (pu.kind === 'rapid') {
          ctx.beginPath();
          ctx.moveTo(s * 0.2, -s);
          ctx.lineTo(-s * 0.55, s * 0.08);
          ctx.lineTo(0, s * 0.08);
          ctx.lineTo(-s * 0.2, s);
          ctx.lineTo(s * 0.55, -s * 0.08);
          ctx.lineTo(0, -s * 0.08);
          ctx.closePath();
          ctx.fill();
        } else if (pu.kind === 'triple') {
          for (const a of [-0.45, 0, 0.45]) {
            ctx.beginPath();
            ctx.moveTo(-s * 0.5, 0);
            ctx.lineTo(Math.cos(a) * s * 0.9, Math.sin(a) * s * 0.9);
            ctx.stroke();
          }
        } else if (pu.kind === 'heal') {
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(-s * 0.72, 0);
          ctx.lineTo(s * 0.72, 0);
          ctx.moveTo(0, -s * 0.72);
          ctx.lineTo(0, s * 0.72);
          ctx.stroke();
        } else if (pu.kind === 'megalaser') {
          // Thick horizontal super-beam icon
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(-s * 0.85, 0);
          ctx.lineTo(s * 0.85, 0);
          ctx.stroke();
          ctx.strokeStyle = COLORS.white;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(-s * 0.75, 0);
          ctx.lineTo(s * 0.75, 0);
          ctx.stroke();
        } else if (pu.kind === 'wormhole') {
          // Spinning portal spiral icon
          ctx.save();
          ctx.rotate(timeSec * 3.5);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.78, 0, Math.PI * 1.35);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.42, Math.PI, Math.PI * 2.35);
          ctx.stroke();
          ctx.restore();
        } else if (pu.kind === 'homing') {
          // Target crosshair reticle icon
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.62, 0, Math.PI * 2);
          ctx.moveTo(-s * 0.9, 0);
          ctx.lineTo(-s * 0.35, 0);
          ctx.moveTo(s * 0.35, 0);
          ctx.lineTo(s * 0.9, 0);
          ctx.moveTo(0, -s * 0.9);
          ctx.lineTo(0, -s * 0.35);
          ctx.moveTo(0, s * 0.35);
          ctx.lineTo(0, s * 0.9);
          ctx.stroke();
        } else if (pu.kind === 'emp') {
          // Concentric EMP shockwave rings
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.82, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.36, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }

    _drawShockwaves(ctx, viewSide, bezelGap) {
      if (this.shockwaves.length === 0) return;
      const unitScale = Math.min(this.width, this.height);
      ctx.save();
      for (const sw of this.shockwaves) {
        const pos = this.worldToScreen(sw.x, sw.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const t = clamp(sw.age / sw.duration, 0, 1);
        const radius = sw.maxRadius * unitScale * (0.15 + 0.85 * t);
        const alpha = (1 - t) * 0.82;

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1.2, 3.5 * (1 - t));
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawParticles(ctx, viewSide, bezelGap) {
      if (this.particles.length === 0) return;
      ctx.save();
      for (const p of this.particles) {
        const pos = this.worldToScreen(p.x, p.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y, 60)) continue;

        const alpha = clamp(p.life / p.maxLife, 0, 1);
        const r = p.size * (0.45 + 0.55 * alpha);

        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(pos.x - r, pos.y - r, r * 2, r * 2);
      }
      ctx.restore();
    }

    _drawEnemyMarker(ctx, players, viewSide, bezelGap, timeSec) {
      const enemySide = viewSide === 'left' ? 'right' : 'left';
      const enemy = players[enemySide];
      if (!enemy || !enemy.alive) return;

      // Hide edge marker when the opponent is currently invading our screen via wormhole
      const enemyPos = this.worldToScreen(enemy.x, enemy.y, viewSide, bezelGap);
      if (enemyPos.x >= 0 && enemyPos.x <= this.width) return;

      const color = enemySide === 'right' ? COLORS.right : COLORS.left;
      const core = enemySide === 'right' ? COLORS.rightCore : COLORS.leftCore;
      const rgbaBase = enemySide === 'right' ? '255, 42, 133' : '0, 240, 255';

      const gap = Number.isFinite(bezelGap) ? bezelGap : 0.06;
      const edgeX = viewSide === 'left' ? this.width : 0;
      const inward = viewSide === 'left' ? -1 : 1;
      const ey = clamp(enemy.y * this.height, 34, this.height - 34);

      // 0 = right at the seam, 1 = at the far outer edge of opponent's screen
      const depth = enemySide === 'right'
        ? clamp((enemy.x - (1.0 + gap)) / 1.0, 0, 1)
        : clamp((1.0 - enemy.x) / 1.0, 0, 1);

      const pulse = 0.78 + 0.22 * Math.sin(timeSec * 6);

      ctx.save();

      // 1. Fading horizontal sightline from seam edge into own screen
      const sightEndX = edgeX + inward * 140;
      const sightGrad = ctx.createLinearGradient(edgeX, ey, sightEndX, ey);
      sightGrad.addColorStop(0, `rgba(${rgbaBase}, 0.36)`);
      sightGrad.addColorStop(1, `rgba(${rgbaBase}, 0)`);
      ctx.save();
      ctx.strokeStyle = sightGrad;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(edgeX, ey);
      ctx.lineTo(sightEndX, ey);
      ctx.stroke();
      ctx.restore();

      // 2. Glowing vertical seam bar along inner monitor border
      const barX = edgeX + inward * 3;
      const barHalfH = enemy.dashActive ? 38 : 32;
      ctx.save();
      ctx.strokeStyle = enemy.dashActive ? COLORS.white : color;
      ctx.shadowColor = color;
      ctx.shadowBlur = enemy.dashActive ? 26 : 18;
      ctx.globalAlpha = enemy.dashActive ? 1 : pulse;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(barX, ey - barHalfH);
      ctx.lineTo(barX, ey + barHalfH);
      ctx.stroke();
      ctx.restore();

      // 3. Outward-pointing neon chevron/arrow toward opponent screen
      const arrowX = edgeX + inward * 20;
      const outDir = -inward; // points toward opponent's screen
      const arrowSize = 11;

      if (enemy.shield > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.shield;
        ctx.shadowColor = COLORS.shield;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(arrowX, ey, arrowSize + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(arrowX, ey);
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
      ctx.fillStyle = 'rgba(8, 12, 24, 0.92)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(outDir * arrowSize, 0);
      ctx.lineTo(-outDir * arrowSize * 0.75, -arrowSize * 0.85);
      ctx.lineTo(-outDir * arrowSize * 0.35, 0);
      ctx.lineTo(-outDir * arrowSize * 0.75, arrowSize * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright inner core triangle
      ctx.shadowBlur = 6;
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(outDir * arrowSize * 0.55, 0);
      ctx.lineTo(-outDir * arrowSize * 0.3, -arrowSize * 0.32);
      ctx.lineTo(-outDir * arrowSize * 0.3, arrowSize * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 4. Compact radar pill badge (depth track + HP pips)
      const pillW = 56;
      const pillH = 28;
      const pillCx = edgeX + inward * 62;
      const pillLeft = pillCx - pillW / 2;
      const pillTop = ey - pillH / 2;
      const radius = 8;

      ctx.save();
      ctx.fillStyle = 'rgba(8, 12, 26, 0.86)';
      ctx.strokeStyle = `rgba(${rgbaBase}, 0.55)`;
      ctx.lineWidth = 1.4;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.roundRect(pillLeft, pillTop, pillW, pillH, radius);
      ctx.fill();
      ctx.stroke();

      // Top row: mini horizontal depth track (edge closer to seam = depth 0)
      const trackW = 36;
      const trackY = ey - 5;
      const seamEndX = pillCx - inward * (trackW / 2);
      const farEndX = pillCx + inward * (trackW / 2);

      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(180, 210, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(seamEndX, trackY);
      ctx.lineTo(farEndX, trackY);
      ctx.stroke();

      const dotX = seamEndX + (farEndX - seamEndX) * depth;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(dotX, trackY, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Bottom row: compact enemy HP pips
      const maxHp = Math.max(1, enemy.maxHp || 5);
      const hp = clamp(enemy.hp ?? maxHp, 0, maxHp);
      const pipSpacing = 8;
      const pipsStartX = pillCx - ((maxHp - 1) * pipSpacing) / 2;
      const pipY = ey + 6;

      for (let i = 0; i < maxHp; i += 1) {
        const px = pipsStartX + i * pipSpacing;
        const filled = i < hp;
        ctx.beginPath();
        ctx.arc(px, pipY, 2.3, 0, Math.PI * 2);
        if (filled) {
          ctx.fillStyle = color;
          ctx.shadowColor = color;
          ctx.shadowBlur = 6;
          ctx.fill();
        } else {
          ctx.shadowBlur = 0;
          ctx.strokeStyle = `rgba(${rgbaBase}, 0.35)`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }

      ctx.restore();
      ctx.restore();
    }
  }

  window.CrossScreenRenderer = CrossScreenRenderer;
})();
