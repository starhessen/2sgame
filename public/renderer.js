'use strict';

(function () {
  const COLORS = {
    left: '#ff4126',
    leftCore: '#fff3c4',
    leftHull: '#e4dcc8',
    leftShade: '#9e9583',
    leftStripe: '#c93622',
    right: '#38ff62',
    rightCore: '#e0ffe8',
    rightHull: '#c8d0d8',
    rightShade: '#6d7782',
    rightDark: '#232b35',
    calibration: '#f2a900',
    calibrationCore: '#fff6d4',
    shield: '#5cc8ff',
    rapid: '#f2a900',
    triple: '#ff6b35',
    heal: '#42e66b',
    megalaser: '#ff5e00',
    megalaserGlow: 'rgba(255, 94, 0, 0.34)',
    megalaserCore: '#fff4d6',
    wormhole: '#d946ef',
    wormholeGlow: 'rgba(217, 70, 239, 0.32)',
    homing: '#b8ff00',
    homingGlow: 'rgba(184, 255, 0, 0.3)',
    homingCore: '#f4ffd1',
    emp: '#38bdf8',
    amber: '#f2a900',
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
      this.ctx = canvas.getContext('2d', { desynchronized: true }) || canvas.getContext('2d');
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.25);

      this.particles = [];
      this.shockwaves = [];
      this.dashGhosts = [];
      this.projectileTrails = new Map();

      this.shakeTime = 0;
      this.shakeDuration = 0.22;
      this.shakeMagnitude = 0;

      this.resize();
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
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
            this._spawnParticles(wx, wy, isMega ? 16 : 5, color, isMega ? 0.52 : 0.24, isMega ? 0.28 : 0.14, isMega ? 3.8 : 2.0);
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
            this._spawnParticles(wx, wy, 10, color, 0.4, 0.24, 2.4);
            this._spawnShockwave(wx, wy, color, 0.05, 0.2);
          }
          break;
        }
        case 'hit': {
          const isMega = ev.kind === 'megalaser';
          const hitColor = isMega ? COLORS.megalaser : ev.side === 'right' ? COLORS.right : COLORS.left;
          if (onThisScreen) {
            this._spawnParticles(wx, wy, isMega ? 34 : 24, hitColor, isMega ? 0.85 : 0.65, isMega ? 0.48 : 0.4, isMega ? 4.4 : 3.4);
            this._spawnParticles(wx, wy, isMega ? 14 : 12, COLORS.amber, 0.52, 0.28, 2.5);
            this._spawnShockwave(wx, wy, hitColor, isMega ? 0.18 : 0.11, isMega ? 0.36 : 0.3);
          }
          if (onThisScreen || ev.side === viewSide) {
            this.triggerShake(isMega ? 18 : 13, isMega ? 0.28 : 0.22);
          } else {
            this.triggerShake(isMega ? 7 : 4, 0.14);
          }
          break;
        }
        case 'dash': {
          if (onThisScreen) {
            const color = ev.side === 'right' ? COLORS.right : COLORS.left;
            this._spawnParticles(wx, wy, 12, color, 0.36, 0.24, 2.6);
            this._spawnShockwave(wx, wy, color, 0.07, 0.22);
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
            this._spawnParticles(wx, wy, 16, color, 0.46, 0.36, 2.8);
            this._spawnShockwave(wx, wy, color, 0.095, 0.32);
          }
          break;
        }
        case 'round_win': {
          const winColor = ev.winner === 'right' ? COLORS.right : COLORS.left;
          this._spawnParticles(wx, wy, 52, winColor, 0.85, 0.72, 4.0);
          this._spawnParticles(wx, wy, 28, COLORS.amber, 0.65, 0.58, 3.2);
          this._spawnShockwave(wx, wy, winColor, 0.22, 0.52);
          this.triggerShake(16, 0.34);
          break;
        }
        default:
          break;
      }
    }

    _spawnParticles(wx, wy, count, color, speed, life, size) {
      for (let i = 0; i < count; i += 1) {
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
      if (this.particles.length > MAX_PARTICLES) {
        this.particles.splice(0, this.particles.length - MAX_PARTICLES);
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
      // Clear transparently so the Three.js 3D space scene shows underneath
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.translate(shakeX, shakeY);

      this._drawBackground(ctx, side);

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
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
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
              vy: player.vy || 0,
              radius: player.radius,
              aimY: player.aimY,
              age: 0,
              duration: 0.18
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
          if (!last || Math.hypot(proj.x - last.x, proj.y - last.y) > 0.002) {
            trail.push({ x: proj.x, y: proj.y });
            const maxPts = proj.kind === 'calibration' ? 20 : TRAIL_MAX_POINTS;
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

    _drawBackground(ctx, side) {
      this._drawSeamRuler(ctx, side);
      this._drawCornerBrackets(ctx);
    }

    _drawSeamRuler(ctx, side) {
      const w = this.width;
      const h = this.height;
      const edgeX = side === 'left' ? w - 1 : 1;
      const inward = side === 'left' ? -1 : 1;

      ctx.save();
      ctx.strokeStyle = 'rgba(242, 169, 0, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(edgeX, 0);
      ctx.lineTo(edgeX, h);
      for (let i = 1; i < 16; i += 1) {
        const py = Math.round((i / 16) * h) + 0.5;
        const tickLen = i % 4 === 0 ? 12 : 6;
        ctx.moveTo(edgeX, py);
        ctx.lineTo(edgeX + inward * tickLen, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawCornerBrackets(ctx) {
      const w = this.width;
      const h = this.height;
      const pad = 16;
      const len = 18;

      ctx.save();
      ctx.strokeStyle = 'rgba(242, 169, 0, 0.2)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(pad, pad + len);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + len, pad);
      // Top-right
      ctx.moveTo(w - pad - len, pad);
      ctx.lineTo(w - pad, pad);
      ctx.lineTo(w - pad, pad + len);
      // Bottom-left
      ctx.moveTo(pad, h - pad - len);
      ctx.lineTo(pad, h - pad);
      ctx.lineTo(pad + len, h - pad);
      // Bottom-right
      ctx.moveTo(w - pad - len, h - pad);
      ctx.lineTo(w - pad, h - pad);
      ctx.lineTo(w - pad, h - pad - len);
      ctx.stroke();
      ctx.restore();
    }

    _drawCalibrationGuides(ctx, side, bezelGap, timeSec) {
      const w = this.width;
      const h = this.height;
      const edgeX = side === 'left' ? w : 0;
      const inward = side === 'left' ? -1 : 1;

      ctx.save();

      const lines = [
        { y: 0.25, label: '25% ELEVATION', main: false },
        { y: 0.5, label: '50% LASER-ACHSE', main: true },
        { y: 0.75, label: '75% ELEVATION', main: false }
      ];

      for (const line of lines) {
        const py = line.y * h;
        ctx.beginPath();
        ctx.setLineDash(line.main ? [12, 8] : [4, 10]);
        ctx.strokeStyle = line.main
          ? 'rgba(242, 169, 0, 0.62)'
          : 'rgba(138, 146, 156, 0.28)';
        ctx.lineWidth = line.main ? 1.5 : 1;
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.strokeStyle = line.main ? COLORS.amber : 'rgba(229, 222, 201, 0.55)';
        ctx.lineWidth = line.main ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(edgeX, py);
        ctx.lineTo(edgeX + inward * (line.main ? 56 : 30), py);
        ctx.stroke();

        ctx.font = '700 11px "Cascadia Mono", "Consolas", monospace';
        ctx.fillStyle = line.main ? COLORS.amber : 'rgba(229, 222, 201, 0.65)';
        ctx.textAlign = side === 'left' ? 'right' : 'left';
        ctx.fillText(line.label, edgeX + inward * 64, py - 6);
      }

      const pulse = 0.75 + 0.25 * Math.sin(timeSec * 3);
      ctx.fillStyle = `rgba(242, 169, 0, ${pulse.toFixed(2)})`;
      ctx.font = '700 12px "Cascadia Mono", "Consolas", monospace';
      ctx.textAlign = side === 'left' ? 'right' : 'left';
      const edgeText = side === 'left'
        ? `ÜBERGANGSRAND → [GAP ${bezelGap.toFixed(2)}]`
        : `← ÜBERGANGSRAND [GAP ${bezelGap.toFixed(2)}]`;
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

    _traceShuttleSilhouette(ctx, playerSide, size) {
      ctx.beginPath();
      if (playerSide === 'left') {
        // Rebel Assault Shuttle silhouette
        ctx.moveTo(size * 1.38, 0);
        ctx.lineTo(size * 0.45, -size * 0.3);
        ctx.lineTo(size * 0.22, -size * 1.12);
        ctx.lineTo(-size * 0.48, -size * 1.12);
        ctx.lineTo(-size * 0.42, -size * 0.36);
        ctx.lineTo(-size * 1.02, -size * 0.36);
        ctx.lineTo(-size * 1.02, size * 0.36);
        ctx.lineTo(-size * 0.42, size * 0.36);
        ctx.lineTo(-size * 0.48, size * 1.12);
        ctx.lineTo(size * 0.22, size * 1.12);
        ctx.lineTo(size * 0.45, size * 0.3);
      } else {
        // Imperial Lambda-Class Tri-Wing Shuttle silhouette
        ctx.moveTo(size * 1.42, 0);
        ctx.lineTo(size * 0.55, -size * 0.26);
        ctx.lineTo(-size * 0.32, -size * 1.28);
        ctx.lineTo(-size * 0.88, -size * 1.18);
        ctx.lineTo(-size * 0.65, -size * 0.34);
        ctx.lineTo(-size * 1.02, -size * 0.34);
        ctx.lineTo(-size * 1.02, size * 0.34);
        ctx.lineTo(-size * 0.65, size * 0.34);
        ctx.lineTo(-size * 0.88, size * 1.18);
        ctx.lineTo(-size * 0.32, size * 1.28);
        ctx.lineTo(size * 0.55, size * 0.26);
      }
      ctx.closePath();
    }

    _drawDashGhosts(ctx, viewSide, bezelGap) {
      const unitScale = Math.min(this.width, this.height);
      for (const g of this.dashGhosts) {
        const pos = this.worldToScreen(g.x, g.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const alpha = (1 - g.age / g.duration) * 0.38;
        const color = g.side === 'right' ? COLORS.right : COLORS.left;
        const size = g.radius * unitScale;
        const angle = this._getPlayerAngle(g.side, g);
        const bankScale = clamp(1 - Math.abs(g.vy || 0) * 0.22, 0.78, 1);

        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(angle);
        ctx.scale(1, bankScale);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        this._traceShuttleSilhouette(ctx, g.side, size);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawRebelShuttle(ctx, size, player, timeSec) {
      const speedMag = Math.hypot(player.vx || 0, player.vy || 0);
      const flameLen = (player.dashActive ? 1.4 : 0.45 + Math.min(0.55, speedMag)) * size;
      const flicker = 0.84 + 0.28 * Math.sin(timeSec * 46);

      // Twin sublight engine plumes (layered glow, zero shadowBlur)
      for (const ey of [-size * 0.24, size * 0.24]) {
        ctx.fillStyle = 'rgba(255, 140, 26, 0.32)';
        ctx.beginPath();
        ctx.moveTo(-size * 0.94, ey - size * 0.2);
        ctx.lineTo(-size * 0.94 - flameLen * 1.2 * flicker, ey);
        ctx.lineTo(-size * 0.94, ey + size * 0.2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = player.dashActive ? '#ffffff' : '#ff9a2e';
        ctx.beginPath();
        ctx.moveTo(-size * 0.96, ey - size * 0.12);
        ctx.lineTo(-size * 0.96 - flameLen * flicker, ey);
        ctx.lineTo(-size * 0.96, ey + size * 0.12);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.moveTo(-size * 0.96, ey - size * 0.05);
        ctx.lineTo(-size * 0.96 - flameLen * 0.52 * flicker, ey);
        ctx.lineTo(-size * 0.96, ey + size * 0.05);
        ctx.closePath();
        ctx.fill();
      }

      // Swept S-foil stabilizer wings + forward laser cannons
      for (const sign of [-1, 1]) {
        // Wing laser barrel
        ctx.fillStyle = '#6f7782';
        ctx.fillRect(size * 0.12, sign * size * 1.06 - size * 0.045, size * 0.72, size * 0.09);
        ctx.fillStyle = COLORS.left;
        ctx.fillRect(size * 0.78, sign * size * 1.06 - size * 0.045, size * 0.12, size * 0.09);

        // Main S-foil wing
        ctx.fillStyle = COLORS.leftHull;
        ctx.strokeStyle = '#3c434d';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(size * 0.34, sign * size * 0.24);
        ctx.lineTo(size * 0.16, sign * size * 1.12);
        ctx.lineTo(-size * 0.48, sign * size * 1.12);
        ctx.lineTo(-size * 0.36, sign * size * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Rebel crimson squadron stripe
        ctx.fillStyle = COLORS.leftStripe;
        ctx.beginPath();
        ctx.moveTo(size * 0.14, sign * size * 0.44);
        ctx.lineTo(size * 0.04, sign * size * 0.96);
        ctx.lineTo(-size * 0.24, sign * size * 0.96);
        ctx.lineTo(-size * 0.14, sign * size * 0.44);
        ctx.closePath();
        ctx.fill();
      }

      // Twin cylindrical engine pods
      ctx.fillStyle = '#5c636e';
      ctx.strokeStyle = '#2b3038';
      ctx.lineWidth = 1.2;
      for (const ey of [-size * 0.24, size * 0.24]) {
        ctx.fillRect(-size * 1.0, ey - size * 0.15, size * 0.62, size * 0.3);
        ctx.strokeRect(-size * 1.0, ey - size * 0.15, size * 0.62, size * 0.3);
      }

      // Elongated ceramic-white main hull
      ctx.fillStyle = COLORS.leftHull;
      ctx.strokeStyle = '#3c434d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(size * 1.38, 0);
      ctx.lineTo(size * 0.68, -size * 0.3);
      ctx.lineTo(-size * 0.68, -size * 0.34);
      ctx.lineTo(-size * 0.82, -size * 0.18);
      ctx.lineTo(-size * 0.82, size * 0.18);
      ctx.lineTo(-size * 0.68, size * 0.34);
      ctx.lineTo(size * 0.68, size * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Panel seam & nose stripe
      ctx.fillStyle = COLORS.leftStripe;
      ctx.fillRect(size * 0.84, -size * 0.08, size * 0.32, size * 0.16);
      ctx.strokeStyle = COLORS.leftShade;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-size * 0.55, -size * 0.18);
      ctx.lineTo(size * 0.55, -size * 0.18);
      ctx.moveTo(-size * 0.55, size * 0.18);
      ctx.lineTo(size * 0.55, size * 0.18);
      ctx.stroke();

      // Recessed beveled cockpit canopy with warm amber glint
      ctx.fillStyle = '#18202b';
      ctx.strokeStyle = '#475261';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(size * 0.72, 0);
      ctx.lineTo(size * 0.36, -size * 0.17);
      ctx.lineTo(size * 0.02, -size * 0.16);
      ctx.lineTo(size * 0.02, size * 0.16);
      ctx.lineTo(size * 0.36, size * 0.17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(242, 169, 0, 0.72)';
      ctx.beginPath();
      ctx.moveTo(size * 0.62, 0);
      ctx.lineTo(size * 0.34, -size * 0.08);
      ctx.lineTo(size * 0.2, -size * 0.07);
      ctx.lineTo(size * 0.45, 0);
      ctx.closePath();
      ctx.fill();
    }

    _drawImperialShuttle(ctx, size, player, timeSec) {
      const speedMag = Math.hypot(player.vx || 0, player.vy || 0);
      const flameLen = (player.dashActive ? 1.35 : 0.4 + Math.min(0.5, speedMag)) * size;
      const flicker = 0.85 + 0.25 * Math.sin(timeSec * 42);

      // Wide pale-blue rear ion engine glow (layered, zero shadowBlur)
      ctx.fillStyle = 'rgba(92, 200, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(-size * 0.96, -size * 0.38);
      ctx.lineTo(-size * 0.96 - flameLen * 1.2 * flicker, 0);
      ctx.lineTo(-size * 0.96, size * 0.38);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = player.dashActive ? '#ffffff' : '#6bc8ff';
      ctx.beginPath();
      ctx.moveTo(-size * 0.98, -size * 0.28);
      ctx.lineTo(-size * 0.98 - flameLen * flicker, 0);
      ctx.lineTo(-size * 0.98, size * 0.28);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#e8f8ff';
      ctx.fillRect(-size * 1.03, -size * 0.22, size * 0.1, size * 0.44);

      // Swept-back Lambda stabilizer wings
      for (const sign of [-1, 1]) {
        // Wingtip turbolaser cannon
        ctx.fillStyle = '#4e5866';
        ctx.fillRect(-size * 0.12, sign * size * 0.88 - size * 0.04, size * 0.72, size * 0.08);
        ctx.fillStyle = COLORS.right;
        ctx.fillRect(size * 0.56, sign * size * 0.88 - size * 0.04, size * 0.1, size * 0.08);

        ctx.fillStyle = '#b4bdc7';
        ctx.strokeStyle = COLORS.rightDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(size * 0.14, sign * size * 0.24);
        ctx.lineTo(-size * 0.34, sign * size * 1.28);
        ctx.lineTo(-size * 0.88, sign * size * 1.18);
        ctx.lineTo(-size * 0.56, sign * size * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Dark gunmetal wing armor rib
        ctx.fillStyle = COLORS.rightDark;
        ctx.beginPath();
        ctx.moveTo(-size * 0.15, sign * size * 0.42);
        ctx.lineTo(-size * 0.42, sign * size * 1.12);
        ctx.lineTo(-size * 0.66, sign * size * 1.07);
        ctx.lineTo(-size * 0.4, sign * size * 0.42);
        ctx.closePath();
        ctx.fill();
      }

      // Angular Imperial wedge nose & fuselage
      ctx.fillStyle = COLORS.rightHull;
      ctx.strokeStyle = COLORS.rightDark;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(size * 1.42, 0);
      ctx.lineTo(size * 0.56, -size * 0.29);
      ctx.lineTo(-size * 0.96, -size * 0.34);
      ctx.lineTo(-size * 0.96, size * 0.34);
      ctx.lineTo(size * 0.56, size * 0.29);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Side armor bevel shading
      ctx.fillStyle = COLORS.rightShade;
      ctx.beginPath();
      ctx.moveTo(size * 0.55, size * 0.16);
      ctx.lineTo(-size * 0.9, size * 0.2);
      ctx.lineTo(-size * 0.9, size * 0.31);
      ctx.lineTo(size * 0.52, size * 0.26);
      ctx.closePath();
      ctx.fill();

      // Central Lambda dorsal fin ridge
      ctx.fillStyle = COLORS.rightDark;
      ctx.strokeStyle = '#8b95a3';
      ctx.lineWidth = 1;
      ctx.fillRect(-size * 0.95, -size * 0.065, size * 1.45, size * 0.13);
      ctx.strokeRect(-size * 0.95, -size * 0.065, size * 1.45, size * 0.13);

      // Narrow Imperial cockpit visor slit
      ctx.fillStyle = '#0e1512';
      ctx.strokeStyle = '#47525e';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(size * 1.06, 0);
      ctx.lineTo(size * 0.68, -size * 0.16);
      ctx.lineTo(size * 0.46, -size * 0.12);
      ctx.lineTo(size * 0.72, 0);
      ctx.lineTo(size * 0.46, size * 0.12);
      ctx.lineTo(size * 0.68, size * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Phosphor green sensor glint
      ctx.fillStyle = 'rgba(56, 255, 98, 0.78)';
      ctx.fillRect(size * 0.78, -size * 0.035, size * 0.16, size * 0.07);
    }

    _drawPlayer(ctx, playerSide, player, viewSide, bezelGap, timeSec) {
      if (!player || !player.alive) return;

      const pos = this.worldToScreen(player.x, player.y, viewSide, bezelGap);
      if (!this.isScreenPointVisible(pos.x, pos.y)) return;

      const unitScale = Math.min(this.width, this.height);
      const size = player.radius * unitScale;
      const color = playerSide === 'right' ? COLORS.right : COLORS.left;
      const angle = this._getPlayerAngle(playerSide, player);
      const bankScale = clamp(1 - Math.abs(player.vy || 0) * 0.22, 0.78, 1);

      ctx.save();
      ctx.translate(pos.x, pos.y);

      // Subtle tactical aim line for own shuttle
      if (playerSide === viewSide && typeof player.aimY === 'number') {
        ctx.save();
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = playerSide === 'right'
          ? 'rgba(56, 255, 98, 0.34)'
          : 'rgba(255, 65, 38, 0.34)';
        ctx.lineWidth = 1.4;
        ctx.moveTo(size * 1.55, 0);
        ctx.lineTo(size * 5.6, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Power-up indicator rings (rapidFire / tripleShot)
      if (player.rapidFire > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.rapid;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 5]);
        ctx.rotate(timeSec * 3.0);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.tripleShot > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.triple;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([8, 6]);
        ctx.rotate(-timeSec * 2.4);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.76, 0, Math.PI * 2);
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

      // Deflector Shield Aura (layered glow, zero shadowBlur)
      if (player.shield > 0) {
        const pulse = 1 + 0.05 * Math.sin(timeSec * 8);
        const shieldR = size * 1.65 * pulse;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2 + timeSec * 0.85;
          const hx = Math.cos(a) * shieldR;
          const hy = Math.sin(a) * shieldR;
          if (i === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(92, 200, 255, 0.11)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(92, 200, 255, 0.28)';
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(92, 200, 255, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }

      // Orient & bank shuttle
      ctx.rotate(angle);
      ctx.scale(1, bankScale);

      if (playerSide === 'left') {
        this._drawRebelShuttle(ctx, size, player, timeSec);
      } else {
        this._drawImperialShuttle(ctx, size, player, timeSec);
      }

      // Hull critical damage flicker sparks when HP <= 2
      if (player.hp <= 2 && Math.sin(timeSec * 28) > 0.35) {
        ctx.fillStyle = COLORS.amber;
        ctx.fillRect(-size * 0.28, -size * 0.35, 3, 3);
        ctx.fillStyle = color;
        ctx.fillRect(size * 0.15, size * 0.28, 3, 3);
      }

      ctx.restore();
    }

    _drawProjectiles(ctx, projectiles, viewSide, bezelGap) {
      const unitScale = Math.min(this.width, this.height);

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

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Fading blaster streak trail (no shadowBlur per segment for high FPS)
        for (let i = 1; i < screenPts.length; i += 1) {
          const p0 = screenPts[i - 1];
          const p1 = screenPts[i];
          const t = i / (screenPts.length - 1);

          ctx.strokeStyle = color;
          ctx.globalAlpha = t * (isMega ? 0.85 : 0.72);
          ctx.lineWidth = Math.max(2, rad * (isMega ? 1.75 : 1.2) * t);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();

          ctx.strokeStyle = core;
          ctx.globalAlpha = t * 0.85;
          ctx.lineWidth = Math.max(1, rad * (isMega ? 0.72 : 0.42) * t);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }

        // Classic rotoscoped Star Wars blaster bolt / Turbolaser / Homing missile
        const boltAngle = Math.atan2(proj.vy || 0, proj.vx || 1);
        const boltLen = isMega ? rad * 3.6 : isCalib ? rad * 2.8 : rad * 3.1;
        ctx.globalAlpha = 1;
        ctx.translate(head.x, head.y);
        ctx.rotate(boltAngle);

        if (isHoming) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(rad * 1.6, 0);
          ctx.lineTo(0, -rad * 0.95);
          ctx.lineTo(-rad * 1.2, 0);
          ctx.lineTo(0, rad * 0.95);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = COLORS.white;
          ctx.beginPath();
          ctx.arc(0, 0, rad * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Layered rotoscoped blaster bolt (zero shadowBlur)
          ctx.globalAlpha = 0.28;
          ctx.strokeStyle = color;
          ctx.lineWidth = rad * (isMega ? 3.2 : 2.5);
          ctx.beginPath();
          ctx.moveTo(-boltLen * 1.05, 0);
          ctx.lineTo(rad * 0.5, 0);
          ctx.stroke();

          ctx.globalAlpha = 1;
          ctx.strokeStyle = color;
          ctx.lineWidth = rad * (isMega ? 1.8 : 1.35);
          ctx.beginPath();
          ctx.moveTo(-boltLen, 0);
          ctx.lineTo(rad * 0.4, 0);
          ctx.stroke();

          ctx.strokeStyle = COLORS.white;
          ctx.lineWidth = rad * (isMega ? 0.8 : 0.58);
          ctx.beginPath();
          ctx.moveTo(-boltLen * 0.85, 0);
          ctx.lineTo(rad * 0.35, 0);
          ctx.stroke();
        }

        ctx.restore();
      }
    }

    _drawPowerups(ctx, powerups, viewSide, bezelGap, timeSec) {
      const unitScale = Math.min(this.width, this.height);
      const codeMap = {
        shield: 'SHD',
        rapid: 'RPD',
        triple: 'TRP',
        heal: '+HP',
        megalaser: 'MGA',
        wormhole: 'WRP',
        homing: 'HMG',
        emp: 'EMP'
      };

      for (const pu of powerups) {
        const pos = this.worldToScreen(pu.x, pu.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const r = Math.max(14, pu.radius * unitScale);
        const color = COLORS[pu.kind] || COLORS.heal;
        const bob = Math.sin(timeSec * 3.5 + pu.id) * 3;
        const pulse = 0.82 + 0.18 * Math.sin(timeSec * 6 + pu.id);
        const code = codeMap[pu.kind] || 'SUP';

        ctx.save();
        ctx.translate(pos.x, pos.y + bob);

        // Industrial octagonal supply canister (zero shadowBlur)
        const cut = r * 0.42;
        ctx.fillStyle = 'rgba(17, 20, 25, 0.94)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r + cut, -r);
        ctx.lineTo(r - cut, -r);
        ctx.lineTo(r, -r + cut);
        ctx.lineTo(r, r - cut);
        ctx.lineTo(r - cut, r);
        ctx.lineTo(-r + cut, r);
        ctx.lineTo(-r, r - cut);
        ctx.lineTo(-r, -r + cut);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.25 * pulse;
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Stenciled tactical code
        ctx.fillStyle = color;
        ctx.font = `700 ${Math.max(9, Math.round(r * 0.56))}px "Cascadia Mono", "Consolas", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(code, 0, 1);

        ctx.restore();
      }
    }

    _drawShockwaves(ctx, viewSide, bezelGap) {
      const unitScale = Math.min(this.width, this.height);
      for (const sw of this.shockwaves) {
        const pos = this.worldToScreen(sw.x, sw.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const t = clamp(sw.age / sw.duration, 0, 1);
        const radius = sw.maxRadius * unitScale * (0.15 + 0.85 * t);
        const alpha = (1 - t) * 0.8;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1, 3 * (1 - t));
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawParticles(ctx, viewSide, bezelGap) {
      if (this.particles.length === 0) return;
      ctx.save();
      for (const p of this.particles) {
        const pos = this.worldToScreen(p.x, p.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const alpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        const s = Math.max(1.5, p.size * (0.4 + 0.6 * alpha));
        ctx.fillRect(pos.x - s * 0.5, pos.y - s * 0.5, s, s);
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
      const rgbaBase = enemySide === 'right' ? '56, 255, 98' : '255, 65, 38';

      const gap = Number.isFinite(bezelGap) ? bezelGap : 0.06;
      const edgeX = viewSide === 'left' ? this.width : 0;
      const inward = viewSide === 'left' ? -1 : 1;
      const ey = clamp(enemy.y * this.height, 36, this.height - 36);

      // 0 = right at the seam, 1 = at the far outer edge of opponent's screen
      const depth = enemySide === 'right'
        ? clamp((enemy.x - (1.0 + gap)) / 1.0, 0, 1)
        : clamp((1.0 - enemy.x) / 1.0, 0, 1);

      const pulse = 0.78 + 0.22 * Math.sin(timeSec * 6);

      ctx.save();

      // 1. Fading horizontal targeting-computer sightline from seam edge
      const sightEndX = edgeX + inward * 140;
      const sightGrad = ctx.createLinearGradient(edgeX, ey, sightEndX, ey);
      sightGrad.addColorStop(0, `rgba(${rgbaBase}, 0.42)`);
      sightGrad.addColorStop(1, `rgba(${rgbaBase}, 0)`);
      ctx.save();
      ctx.strokeStyle = sightGrad;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(edgeX, ey);
      ctx.lineTo(sightEndX, ey);
      ctx.stroke();
      ctx.restore();

      // 2. Sharp vertical seam lock bar along inner monitor border (zero shadowBlur)
      const barX = edgeX + inward * 3;
      const barHalfH = enemy.dashActive ? 36 : 28;
      ctx.save();
      ctx.strokeStyle = enemy.dashActive ? COLORS.white : color;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(barX, ey - barHalfH);
      ctx.lineTo(barX, ey + barHalfH);
      ctx.stroke();
      ctx.globalAlpha = enemy.dashActive ? 1 : pulse;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();

      // 3. Outward-pointing targeting chevron toward opponent screen
      const arrowX = edgeX + inward * 20;
      const outDir = -inward;
      const arrowSize = 11;

      if (enemy.shield > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.shield;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(arrowX, ey, arrowSize + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(arrowX, ey);
      ctx.fillStyle = '#0d1015';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(outDir * arrowSize, 0);
      ctx.lineTo(-outDir * arrowSize * 0.72, -arrowSize * 0.82);
      ctx.lineTo(-outDir * arrowSize * 0.35, 0);
      ctx.lineTo(-outDir * arrowSize * 0.72, arrowSize * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(outDir * arrowSize * 0.55, 0);
      ctx.lineTo(-outDir * arrowSize * 0.28, -arrowSize * 0.3);
      ctx.lineTo(-outDir * arrowSize * 0.28, arrowSize * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 4. Retro square-cornered targeting computer bracket (depth + hull pips)
      const boxW = 60;
      const boxH = 30;
      const boxCx = edgeX + inward * 64;
      const boxLeft = boxCx - boxW / 2;
      const boxTop = ey - boxH / 2;

      ctx.save();
      ctx.fillStyle = 'rgba(13, 16, 21, 0.9)';
      ctx.strokeStyle = `rgba(${rgbaBase}, 0.65)`;
      ctx.lineWidth = 1.4;
      ctx.fillRect(boxLeft, boxTop, boxW, boxH);
      ctx.strokeRect(boxLeft, boxTop, boxW, boxH);

      // Corner targeting ticks
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(boxLeft, boxTop + 5);
      ctx.lineTo(boxLeft, boxTop);
      ctx.lineTo(boxLeft + 5, boxTop);
      ctx.moveTo(boxLeft + boxW - 5, boxTop);
      ctx.lineTo(boxLeft + boxW, boxTop);
      ctx.lineTo(boxLeft + boxW, boxTop + 5);
      ctx.moveTo(boxLeft, boxTop + boxH - 5);
      ctx.lineTo(boxLeft, boxTop + boxH);
      ctx.lineTo(boxLeft + 5, boxTop + boxH);
      ctx.moveTo(boxLeft + boxW - 5, boxTop + boxH);
      ctx.lineTo(boxLeft + boxW, boxTop + boxH);
      ctx.lineTo(boxLeft + boxW, boxTop + boxH - 5);
      ctx.stroke();

      // Top row: mini horizontal depth track (seamEndX closer to edgeX)
      const trackW = 40;
      const trackY = ey - 6;
      const seamEndX = boxCx - inward * (trackW / 2);
      const farEndX = boxCx + inward * (trackW / 2);

      ctx.strokeStyle = 'rgba(229, 222, 201, 0.3)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(seamEndX, trackY);
      ctx.lineTo(farEndX, trackY);
      ctx.stroke();

      const dotX = seamEndX + (farEndX - seamEndX) * depth;
      ctx.fillStyle = color;
      ctx.fillRect(dotX - 3, trackY - 3, 6, 6);

      // Bottom row: blocky enemy hull pips
      const maxHp = Math.max(1, enemy.maxHp || 5);
      const hp = clamp(enemy.hp ?? maxHp, 0, maxHp);
      const pipW = 5;
      const pipH = 5;
      const pipStep = 8;
      const pipsStartX = boxCx - ((maxHp - 1) * pipStep) / 2;
      const pipY = ey + 6;

      for (let i = 0; i < maxHp; i += 1) {
        const px = pipsStartX + i * pipStep - pipW / 2;
        if (i < hp) {
          ctx.fillStyle = color;
          ctx.fillRect(px, pipY - pipH / 2, pipW, pipH);
        } else {
          ctx.strokeStyle = `rgba(${rgbaBase}, 0.4)`;
          ctx.lineWidth = 1;
          ctx.strokeRect(px, pipY - pipH / 2, pipW, pipH);
        }
      }

      ctx.restore();
      ctx.restore();
    }
  }

  window.CrossScreenRenderer = CrossScreenRenderer;
})();
