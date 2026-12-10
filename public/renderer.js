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
  const MAX_PARTICLES = 80;
  const CULL_MARGIN_PX = 180;
  const SPRITE_SIZE = 256;
  const SPRITE_UNIT = 78;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  class CrossScreenRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { desynchronized: true }) || canvas.getContext('2d');
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.0);
      this.lowPowerMode = false;

      this.particles = [];
      this.shockwaves = [];
      this.dashGhosts = [];
      this.projectileTrails = new Map();

      this.shakeTime = 0;
      this.shakeDuration = 0.22;
      this.shakeMagnitude = 0;
      this.damageEmitAcc = 0;
      this.lastCameraSide = null;
      this.camSwitchFlash = 0;

      this._buildShuttleSprites();
      this.resize();
    }

    _buildShuttleSprites() {
      this.rebelSprite = this._renderRebelSprite();
      this.imperialSprite = this._renderImperialSprite();
    }

    _renderRebelSprite() {
      const c = document.createElement('canvas');
      c.width = SPRITE_SIZE;
      c.height = SPRITE_SIZE;
      const ctx = c.getContext('2d');
      const s = SPRITE_UNIT;

      ctx.save();
      ctx.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);

      // Subtle engine soot & hull shadow behind wings
      for (const sign of [-1, 1]) {
        // Brushed gunmetal wingtip laser cannon + cooling jacket
        const barrelGrad = ctx.createLinearGradient(0, sign * s * 1.06 - 5, 0, sign * s * 1.06 + 5);
        barrelGrad.addColorStop(0, '#9ba3ad');
        barrelGrad.addColorStop(0.5, '#596069');
        barrelGrad.addColorStop(1, '#262b30');
        ctx.fillStyle = barrelGrad;
        ctx.fillRect(s * 0.08, sign * s * 1.06 - s * 0.045, s * 0.8, s * 0.09);

        // Cooling rings on barrel
        ctx.fillStyle = '#2b3036';
        ctx.fillRect(s * 0.24, sign * s * 1.06 - s * 0.055, s * 0.06, s * 0.11);
        ctx.fillRect(s * 0.42, sign * s * 1.06 - s * 0.055, s * 0.06, s * 0.11);

        // Flash suppressor tip
        ctx.fillStyle = '#c43e29';
        ctx.fillRect(s * 0.82, sign * s * 1.06 - s * 0.04, s * 0.1, s * 0.08);

        // S-foil wing with directional studio shading
        const wingGrad = ctx.createLinearGradient(0, -s * 1.15, 0, s * 1.15);
        wingGrad.addColorStop(0, '#ede7db');
        wingGrad.addColorStop(0.5, '#cec6b6');
        wingGrad.addColorStop(1, '#787268');
        ctx.fillStyle = wingGrad;
        ctx.strokeStyle = '#33373d';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s * 0.34, sign * s * 0.24);
        ctx.lineTo(s * 0.16, sign * s * 1.12);
        ctx.lineTo(-s * 0.48, sign * s * 1.12);
        ctx.lineTo(-s * 0.36, sign * s * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Wing panel seams
        ctx.strokeStyle = 'rgba(40, 42, 46, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-s * 0.04, sign * s * 0.32);
        ctx.lineTo(-s * 0.16, sign * s * 1.08);
        ctx.stroke();

        // Weathered Rebel crimson squadron stripe
        ctx.fillStyle = '#b93622';
        ctx.beginPath();
        ctx.moveTo(s * 0.14, sign * s * 0.44);
        ctx.lineTo(s * 0.04, sign * s * 0.96);
        ctx.lineTo(-s * 0.24, sign * s * 0.96);
        ctx.lineTo(-s * 0.14, sign * s * 0.44);
        ctx.closePath();
        ctx.fill();

        // Weathering scratch across stripe
        ctx.strokeStyle = 'rgba(225, 218, 205, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-s * 0.06, sign * s * 0.68);
        ctx.lineTo(s * 0.02, sign * s * 0.72);
        ctx.stroke();
      }

      // Twin cylindrical rear sublight nacelles with metallic gradient & carbon soot
      for (const ey of [-s * 0.24, s * 0.24]) {
        const podGrad = ctx.createLinearGradient(0, ey - s * 0.16, 0, ey + s * 0.16);
        podGrad.addColorStop(0, '#8d949e');
        podGrad.addColorStop(0.45, '#5b616b');
        podGrad.addColorStop(1, '#262a30');
        ctx.fillStyle = podGrad;
        ctx.strokeStyle = '#1d2026';
        ctx.lineWidth = 1.3;
        ctx.fillRect(-s * 1.02, ey - s * 0.15, s * 0.64, s * 0.3);
        ctx.strokeRect(-s * 1.02, ey - s * 0.15, s * 0.64, s * 0.3);

        // Exhaust nozzle ring & carbon soot
        ctx.fillStyle = '#181a1f';
        ctx.fillRect(-s * 1.04, ey - s * 0.12, s * 0.08, s * 0.24);
        const soot = ctx.createLinearGradient(-s * 1.0, ey, -s * 0.55, ey);
        soot.addColorStop(0, 'rgba(18, 16, 15, 0.55)');
        soot.addColorStop(1, 'rgba(18, 16, 15, 0)');
        ctx.fillStyle = soot;
        ctx.fillRect(-s * 1.0, ey - s * 0.14, s * 0.45, s * 0.28);
      }

      // Cylindrical shaded main fuselage (top sunlit, bottom shaded)
      const hullGrad = ctx.createLinearGradient(0, -s * 0.34, 0, s * 0.34);
      hullGrad.addColorStop(0.0, '#f2ede3');
      hullGrad.addColorStop(0.32, '#ded6c7');
      hullGrad.addColorStop(0.68, '#b3aa9a');
      hullGrad.addColorStop(1.0, '#5a554e');
      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = '#2d3138';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(s * 1.38, 0);
      ctx.lineTo(s * 0.68, -s * 0.3);
      ctx.lineTo(-s * 0.68, -s * 0.34);
      ctx.lineTo(-s * 0.82, -s * 0.18);
      ctx.lineTo(-s * 0.82, s * 0.18);
      ctx.lineTo(-s * 0.68, s * 0.34);
      ctx.lineTo(s * 0.68, s * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Nose squadron marking + panel grooves
      ctx.fillStyle = '#b93622';
      ctx.fillRect(s * 0.82, -s * 0.08, s * 0.32, s * 0.16);
      ctx.strokeStyle = 'rgba(42, 40, 38, 0.48)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-s * 0.6, -s * 0.17);
      ctx.lineTo(s * 0.58, -s * 0.17);
      ctx.moveTo(-s * 0.6, s * 0.17);
      ctx.lineTo(s * 0.58, s * 0.17);
      ctx.moveTo(-s * 0.15, -s * 0.32);
      ctx.lineTo(-s * 0.15, s * 0.32);
      ctx.moveTo(-s * 0.48, -s * 0.32);
      ctx.lineTo(-s * 0.48, s * 0.32);
      ctx.stroke();

      // Curved glass cockpit canopy with specular highlight & warm cockpit glow
      const glassGrad = ctx.createLinearGradient(0, -s * 0.18, 0, s * 0.18);
      glassGrad.addColorStop(0, '#3a4a5e');
      glassGrad.addColorStop(0.4, '#18212c');
      glassGrad.addColorStop(1, '#0b0f14');
      ctx.fillStyle = glassGrad;
      ctx.strokeStyle = '#5a6675';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(s * 0.72, 0);
      ctx.lineTo(s * 0.36, -s * 0.17);
      ctx.lineTo(s * 0.02, -s * 0.16);
      ctx.lineTo(s * 0.02, s * 0.16);
      ctx.lineTo(s * 0.36, s * 0.17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Specular glass streak + subtle warm interior reflection
      ctx.fillStyle = 'rgba(255, 240, 200, 0.55)';
      ctx.beginPath();
      ctx.moveTo(s * 0.6, -s * 0.02);
      ctx.lineTo(s * 0.35, -s * 0.11);
      ctx.lineTo(s * 0.14, -s * 0.09);
      ctx.lineTo(s * 0.44, -s * 0.01);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
      return c;
    }

    _renderImperialSprite() {
      const c = document.createElement('canvas');
      c.width = SPRITE_SIZE;
      c.height = SPRITE_SIZE;
      const ctx = c.getContext('2d');
      const s = SPRITE_UNIT;

      ctx.save();
      ctx.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);

      // Swept-back metallic tri-wings + twin turbolaser barrels
      for (const sign of [-1, 1]) {
        const cannonGrad = ctx.createLinearGradient(0, sign * s * 0.88 - 4, 0, sign * s * 0.88 + 4);
        cannonGrad.addColorStop(0, '#8d97a3');
        cannonGrad.addColorStop(0.5, '#49525c');
        cannonGrad.addColorStop(1, '#1f242b');
        ctx.fillStyle = cannonGrad;
        ctx.fillRect(-s * 0.12, sign * s * 0.88 - s * 0.04, s * 0.74, s * 0.08);
        ctx.fillStyle = '#313a42';
        ctx.fillRect(s * 0.56, sign * s * 0.88 - s * 0.04, s * 0.1, s * 0.08);

        const wingGrad = ctx.createLinearGradient(0, -s * 1.28, 0, s * 1.28);
        wingGrad.addColorStop(0, '#d8dfe6');
        wingGrad.addColorStop(0.5, '#a8b2bd');
        wingGrad.addColorStop(1, '#4c545e');
        ctx.fillStyle = wingGrad;
        ctx.strokeStyle = '#1f262e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s * 0.14, sign * s * 0.24);
        ctx.lineTo(-s * 0.34, sign * s * 1.28);
        ctx.lineTo(-s * 0.88, sign * s * 1.18);
        ctx.lineTo(-s * 0.56, sign * s * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Dark charcoal radiator/armor rib recessed into wing
        ctx.fillStyle = '#252c36';
        ctx.strokeStyle = 'rgba(200, 210, 222, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-s * 0.15, sign * s * 0.42);
        ctx.lineTo(-s * 0.42, sign * s * 1.12);
        ctx.lineTo(-s * 0.66, sign * s * 1.07);
        ctx.lineTo(-s * 0.4, sign * s * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Faceted brushed-titanium wedge fuselage (lit upper facet vs shaded lower facet)
      ctx.fillStyle = '#d3dae2';
      ctx.strokeStyle = '#232a33';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(s * 1.42, 0);
      ctx.lineTo(s * 0.56, -s * 0.29);
      ctx.lineTo(-s * 0.96, -s * 0.34);
      ctx.lineTo(-s * 0.96, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#6c7580';
      ctx.beginPath();
      ctx.moveTo(s * 1.42, 0);
      ctx.lineTo(-s * 0.96, 0);
      ctx.lineTo(-s * 0.96, s * 0.34);
      ctx.lineTo(s * 0.56, s * 0.29);
      ctx.closePath();
      ctx.fill();

      // Outer hull stroke
      ctx.beginPath();
      ctx.moveTo(s * 1.42, 0);
      ctx.lineTo(s * 0.56, -s * 0.29);
      ctx.lineTo(-s * 0.96, -s * 0.34);
      ctx.lineTo(-s * 0.96, s * 0.34);
      ctx.lineTo(s * 0.56, s * 0.29);
      ctx.closePath();
      ctx.stroke();

      // Fine Imperial armor panel seams
      ctx.strokeStyle = 'rgba(30, 36, 44, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-s * 0.2, -s * 0.31);
      ctx.lineTo(-s * 0.2, s * 0.31);
      ctx.moveTo(-s * 0.58, -s * 0.32);
      ctx.lineTo(-s * 0.58, s * 0.32);
      ctx.moveTo(s * 0.22, -s * 0.28);
      ctx.lineTo(s * 0.22, s * 0.28);
      ctx.stroke();

      // Soft cast shadow from tall central dorsal fin onto lower side
      ctx.fillStyle = 'rgba(18, 22, 28, 0.34)';
      ctx.fillRect(-s * 0.92, s * 0.05, s * 1.4, s * 0.11);

      // Central Lambda dorsal fin ridge with sunlit top edge
      const finGrad = ctx.createLinearGradient(0, -s * 0.065, 0, s * 0.065);
      finGrad.addColorStop(0, '#5a6370');
      finGrad.addColorStop(0.5, '#2b323b');
      finGrad.addColorStop(1, '#191d24');
      ctx.fillStyle = finGrad;
      ctx.strokeStyle = '#9aa4b0';
      ctx.lineWidth = 1;
      ctx.fillRect(-s * 0.95, -s * 0.065, s * 1.45, s * 0.13);
      ctx.strokeRect(-s * 0.95, -s * 0.065, s * 1.45, s * 0.13);

      // Narrow dark Imperial visor slit with optical green specular sheen
      ctx.fillStyle = '#0c1210';
      ctx.strokeStyle = '#47525e';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(s * 1.06, 0);
      ctx.lineTo(s * 0.68, -s * 0.16);
      ctx.lineTo(s * 0.46, -s * 0.12);
      ctx.lineTo(s * 0.72, 0);
      ctx.lineTo(s * 0.46, s * 0.12);
      ctx.lineTo(s * 0.68, s * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(120, 255, 160, 0.65)';
      ctx.fillRect(s * 0.78, -s * 0.032, s * 0.17, s * 0.064);

      ctx.restore();
      return c;
    }

    setLowPowerMode(enabled) {
      this.lowPowerMode = Boolean(enabled);
      if (this.lowPowerMode && this.particles.length > 36) {
        this.particles.length = 36;
      }
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.0);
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

    handleEvent(ev, viewSide, bezelGap, ownSide = viewSide) {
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
            this._spawnParticles(wx, wy, isMega ? 10 : 4, color, isMega ? 0.45 : 0.24, isMega ? 0.24 : 0.14, isMega ? 3.4 : 2.0, 'spark');
            this._spawnParticles(wx, wy, isMega ? 6 : 2, '#fff5cc', 0.22, 0.14, isMega ? 6 : 3.5, 'fire');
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
            this._spawnParticles(wx, wy, 9, color, 0.42, 0.24, 2.4, 'spark');
            this._spawnParticles(wx, wy, 3, '#fff0c4', 0.18, 0.14, 4.0, 'fire');
            this._spawnShockwave(wx, wy, color, 0.05, 0.2);
          }
          break;
        }
        case 'hit': {
          const isMega = ev.kind === 'megalaser';
          const hitColor = isMega ? COLORS.megalaser : ev.side === 'right' ? COLORS.right : COLORS.left;
          if (onThisScreen) {
            this._spawnParticles(wx, wy, isMega ? 18 : 14, hitColor, isMega ? 0.85 : 0.65, isMega ? 0.44 : 0.35, 3.2, 'spark');
            this._spawnParticles(wx, wy, isMega ? 12 : 8, '#ff9a2e', 0.32, 0.34, isMega ? 11 : 8, 'fire');
            this._spawnParticles(wx, wy, isMega ? 9 : 6, '#3a3d42', 0.18, 0.62, isMega ? 14 : 10, 'smoke');
            this._spawnShockwave(wx, wy, hitColor, isMega ? 0.18 : 0.11, isMega ? 0.36 : 0.3);
          }
          if (onThisScreen || ev.side === ownSide) {
            this.triggerShake(isMega ? 18 : 13, isMega ? 0.28 : 0.22);
          } else {
            this.triggerShake(isMega ? 7 : 4, 0.14);
          }
          break;
        }
        case 'dash': {
          if (onThisScreen) {
            const color = ev.side === 'right' ? COLORS.right : COLORS.left;
            this._spawnParticles(wx, wy, 10, color, 0.38, 0.22, 2.5, 'spark');
            this._spawnShockwave(wx, wy, color, 0.07, 0.22);
          }
          break;
        }
        case 'powerup': {
          const isWormhole = ev.kind === 'wormhole' || ev.kind === 'wormhole_exit' || ev.kind === 'wormhole_return';
          const isEmp = ev.kind === 'emp';
          if (isEmp) {
            this._spawnShockwave(wx, wy, COLORS.emp, 0.45, 0.45);
            this._spawnParticles(wx, wy, 22, COLORS.emp, 0.72, 0.4, 3.0, 'spark');
            this.triggerShake(8, 0.18);
          } else if (isWormhole) {
            if (onThisScreen) {
              this._spawnShockwave(wx, wy, COLORS.wormhole, 0.18, 0.38);
              this._spawnShockwave(wx, wy, COLORS.left, 0.11, 0.28);
              this._spawnParticles(wx, wy, 20, COLORS.wormhole, 0.56, 0.4, 3.0, 'spark');
              this.triggerShake(7, 0.16);
            }
          } else if (onThisScreen) {
            const color = COLORS[ev.kind] || COLORS.heal;
            this._spawnParticles(wx, wy, 14, color, 0.46, 0.32, 2.8, 'spark');
            this._spawnShockwave(wx, wy, color, 0.095, 0.32);
          }
          break;
        }
        case 'round_win': {
          const winColor = ev.winner === 'right' ? COLORS.right : COLORS.left;
          this._spawnParticles(wx, wy, 28, '#ffb84d', 0.92, 0.58, 3.8, 'spark');
          this._spawnParticles(wx, wy, 18, winColor, 0.78, 0.52, 3.2, 'spark');
          this._spawnParticles(wx, wy, 20, '#ff8224', 0.42, 0.52, 13, 'fire');
          this._spawnParticles(wx, wy, 14, '#2f3238', 0.22, 0.95, 16, 'smoke');
          this._spawnShockwave(wx, wy, '#ffd180', 0.24, 0.54);
          this._spawnShockwave(wx, wy, winColor, 0.16, 0.38);
          this.triggerShake(16, 0.34);
          break;
        }
        default:
          break;
      }
    }

    _spawnParticles(wx, wy, count, color, speed, life, size, kind = 'spark') {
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
          size: size * (0.65 + Math.random() * 0.7),
          kind
        });
      }
      const cap = this.lowPowerMode ? 36 : MAX_PARTICLES;
      if (this.particles.length > cap) {
        this.particles.splice(0, this.particles.length - cap);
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
      this.lastCameraSide = null;
      this.camSwitchFlash = 0;
    }

    render(state, dt, viewSide, nowMs, ownSide = viewSide) {
      const ctx = this.ctx;
      const cameraSide = viewSide === 'right' ? 'right' : 'left';
      const localSide = ownSide === 'right' ? 'right' : 'left';
      const bezelGap = state && typeof state.bezelGap === 'number' ? state.bezelGap : 0.06;
      const phase = state ? state.phase : 'lobby';
      const timeSec = nowMs * 0.001;

      if (this.lastCameraSide && this.lastCameraSide !== cameraSide && phase === 'playing') {
        this.camSwitchFlash = 0.26;
      }
      this.lastCameraSide = cameraSide;
      if (this.camSwitchFlash > 0) {
        this.camSwitchFlash = Math.max(0, this.camSwitchFlash - dt);
      }

      this._updateEffects(dt, state, cameraSide, bezelGap);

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
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.translate(shakeX, shakeY);

      this._drawBackground(ctx, cameraSide);

      if (phase === 'calibration') {
        this._drawCalibrationGuides(ctx, cameraSide, bezelGap, timeSec);
      }

      if (state) {
        this._drawPowerups(ctx, state.powerups || [], cameraSide, bezelGap, timeSec);
        this._drawDashGhosts(ctx, cameraSide, bezelGap);
        this._drawProjectiles(ctx, state.projectiles || [], cameraSide, bezelGap);

        if (phase !== 'calibration' && state.players) {
          this._drawPlayer(ctx, 'left', state.players.left, cameraSide, bezelGap, timeSec, localSide);
          this._drawPlayer(ctx, 'right', state.players.right, cameraSide, bezelGap, timeSec, localSide);
        }
      }

      this._drawShockwaves(ctx, cameraSide, bezelGap);
      this._drawParticles(ctx, cameraSide, bezelGap);

      ctx.restore();

      if (state && phase === 'playing' && state.players) {
        this._drawEnemyMarker(ctx, state.players, cameraSide, bezelGap, timeSec, localSide);
        if (cameraSide !== localSide) {
          this._drawRemoteCamOverlay(ctx, state.players[localSide], cameraSide, timeSec);
        }
      }

      if (this.camSwitchFlash > 0) {
        const flashAlpha = (this.camSwitchFlash / 0.26) * 0.22;
        ctx.save();
        ctx.fillStyle = `rgba(217, 70, 239, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.restore();
      }
    }

    _updateEffects(dt, state, viewSide, bezelGap) {
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const drag = p.kind === 'smoke' ? 0.91 : 0.95;
        p.vx *= drag;
        p.vy *= drag;
      }

      for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = this.shockwaves[i];
        sw.age += dt;
        if (sw.age >= sw.duration) {
          this.shockwaves.splice(i, 1);
        }
      }

      if (state && state.players && state.phase === 'playing') {
        this.damageEmitAcc += dt;
        const emitDamage = this.damageEmitAcc >= 0.08;
        if (emitDamage) this.damageEmitAcc = 0;

        for (const pSide of ['left', 'right']) {
          const player = state.players[pSide];
          if (!player || !player.alive) continue;

          if (player.dashActive) {
            this.dashGhosts.push({
              side: pSide,
              x: player.x,
              y: player.y,
              vy: player.vy || 0,
              facing: player.facing,
              radius: player.radius,
              aimY: player.aimY,
              age: 0,
              duration: 0.18
            });
          }

          // Realistic battle damage smoke & sparks when hull HP <= 2
          if (emitDamage && player.hp <= 2) {
            const pos = this.worldToScreen(player.x, player.y, viewSide, bezelGap);
            if (this.isScreenPointVisible(pos.x, pos.y, 120)) {
              this._spawnParticles(player.x, player.y, 1, '#32353b', 0.08, 0.52, 7.5, 'smoke');
              if (Math.random() > 0.45) {
                this._spawnParticles(player.x, player.y, 1, '#ff9a2e', 0.24, 0.2, 2.2, 'spark');
              }
            }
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
      ctx.strokeStyle = 'rgba(242, 169, 0, 0.2)';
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
      ctx.strokeStyle = 'rgba(242, 169, 0, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pad, pad + len);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + len, pad);
      ctx.moveTo(w - pad - len, pad);
      ctx.lineTo(w - pad, pad);
      ctx.lineTo(w - pad, pad + len);
      ctx.moveTo(pad, h - pad - len);
      ctx.lineTo(pad, h - pad);
      ctx.lineTo(pad + len, h - pad);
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

        const alpha = (1 - g.age / g.duration) * 0.35;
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
        ctx.lineWidth = 1.6;
        this._traceShuttleSilhouette(ctx, g.side, size);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawThrusterPlume(ctx, playerSide, size, player, timeSec) {
      const speedMag = Math.hypot(player.vx || 0, player.vy || 0);
      const flameLen = (player.dashActive ? 1.5 : 0.45 + Math.min(0.6, speedMag)) * size;
      const flicker = 0.86 + 0.24 * Math.sin(timeSec * 48);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (playerSide === 'left') {
        for (const ey of [-size * 0.24, size * 0.24]) {
          // Outer soft plasma glow
          ctx.fillStyle = player.dashActive ? 'rgba(255, 220, 150, 0.48)' : 'rgba(255, 130, 30, 0.36)';
          ctx.beginPath();
          ctx.moveTo(-size * 0.94, ey - size * 0.21);
          ctx.lineTo(-size * 0.94 - flameLen * 1.25 * flicker, ey);
          ctx.lineTo(-size * 0.94, ey + size * 0.21);
          ctx.closePath();
          ctx.fill();

          // Inner Mach core
          ctx.fillStyle = player.dashActive ? '#ffffff' : '#ffb84d';
          ctx.beginPath();
          ctx.moveTo(-size * 0.96, ey - size * 0.11);
          ctx.lineTo(-size * 0.96 - flameLen * 0.88 * flicker, ey);
          ctx.lineTo(-size * 0.96, ey + size * 0.11);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#fff9e6';
          ctx.beginPath();
          ctx.moveTo(-size * 0.97, ey - size * 0.05);
          ctx.lineTo(-size * 0.97 - flameLen * 0.45 * flicker, ey);
          ctx.lineTo(-size * 0.97, ey + size * 0.05);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        // Wide Imperial ion engine flare
        ctx.fillStyle = player.dashActive ? 'rgba(180, 240, 255, 0.52)' : 'rgba(85, 195, 255, 0.34)';
        ctx.beginPath();
        ctx.moveTo(-size * 0.96, -size * 0.36);
        ctx.lineTo(-size * 0.96 - flameLen * 1.25 * flicker, 0);
        ctx.lineTo(-size * 0.96, size * 0.36);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = player.dashActive ? '#ffffff' : '#8cd8ff';
        ctx.beginPath();
        ctx.moveTo(-size * 0.98, -size * 0.22);
        ctx.lineTo(-size * 0.98 - flameLen * 0.85 * flicker, 0);
        ctx.lineTo(-size * 0.98, size * 0.22);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#effaff';
        ctx.fillRect(-size * 1.03, -size * 0.2, size * 0.09, size * 0.4);
      }

      ctx.restore();
    }

    _drawPlayer(ctx, playerSide, player, viewSide, bezelGap, timeSec, ownSide = viewSide) {
      if (!player || !player.alive) return;

      const pos = this.worldToScreen(player.x, player.y, viewSide, bezelGap);
      if (!this.isScreenPointVisible(pos.x, pos.y)) return;

      const unitScale = Math.min(this.width, this.height);
      const size = player.radius * unitScale;
      const angle = this._getPlayerAngle(playerSide, player);
      const bankScale = clamp(1 - Math.abs(player.vy || 0) * 0.22, 0.78, 1);

      ctx.save();
      ctx.translate(pos.x, pos.y);

      // Subtle tactical aim line for own shuttle
      if (playerSide === ownSide && typeof player.aimY === 'number') {
        ctx.save();
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = playerSide === 'right'
          ? 'rgba(56, 255, 98, 0.32)'
          : 'rgba(255, 65, 38, 0.32)';
        ctx.lineWidth = 1.3;
        ctx.moveTo(size * 1.55, 0);
        ctx.lineTo(size * 5.6, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Power-up indicator rings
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

      // Orient & bank shuttle + draw additive plasma thrusters + cached studio-lit sprite
      ctx.save();
      ctx.rotate(angle);
      ctx.scale(1, bankScale);

      this._drawThrusterPlume(ctx, playerSide, size, player, timeSec);

      const sprite = playerSide === 'left' ? this.rebelSprite : this.imperialSprite;
      const drawDim = (size / SPRITE_UNIT) * SPRITE_SIZE;
      ctx.drawImage(sprite, -drawDim / 2, -drawDim / 2, drawDim, drawDim);
      ctx.restore();

      // Realistic curved Fresnel deflector shield bubble
      if (player.shield > 0) {
        const pulse = 1 + 0.04 * Math.sin(timeSec * 8);
        const shieldR = size * 1.66 * pulse;
        ctx.save();
        const grad = ctx.createRadialGradient(0, 0, shieldR * 0.45, 0, 0, shieldR);
        grad.addColorStop(0, 'rgba(92, 200, 255, 0)');
        grad.addColorStop(0.76, 'rgba(92, 200, 255, 0.12)');
        grad.addColorStop(0.95, 'rgba(130, 225, 255, 0.48)');
        grad.addColorStop(1, 'rgba(200, 245, 255, 0.05)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, shieldR, 0, Math.PI * 2);
        ctx.fill();

        // Specular refraction arc
        ctx.strokeStyle = 'rgba(205, 245, 255, 0.72)';
        ctx.lineWidth = 1.6;
        const arcStart = timeSec * 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, shieldR * 0.94, arcStart, arcStart + 1.1);
        ctx.stroke();
        ctx.restore();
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
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Fading optical trail
        for (let i = 1; i < screenPts.length; i += 1) {
          const p0 = screenPts[i - 1];
          const p1 = screenPts[i];
          const t = i / (screenPts.length - 1);

          ctx.strokeStyle = color;
          ctx.globalAlpha = t * (isMega ? 0.65 : 0.45);
          ctx.lineWidth = Math.max(2, rad * (isMega ? 1.85 : 1.25) * t);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();

          ctx.strokeStyle = core;
          ctx.globalAlpha = t * 0.6;
          ctx.lineWidth = Math.max(1, rad * (isMega ? 0.68 : 0.36) * t);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }

        const boltAngle = Math.atan2(proj.vy || 0, proj.vx || 1);
        const boltLen = isMega ? rad * 4.0 : isCalib ? rad * 2.8 : rad * 3.4;
        ctx.globalAlpha = 1;
        ctx.translate(head.x, head.y);
        ctx.rotate(boltAngle);

        if (isHoming) {
          // Metallic micro-torpedo body + bright exhaust flare
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#c4ccd4';
          ctx.beginPath();
          ctx.moveTo(rad * 1.8, 0);
          ctx.lineTo(-rad * 0.6, -rad * 0.62);
          ctx.lineTo(-rad * 1.1, 0);
          ctx.lineTo(-rad * 0.6, rad * 0.62);
          ctx.closePath();
          ctx.fill();

          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(-rad * 1.15, 0, rad * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = COLORS.white;
          ctx.beginPath();
          ctx.arc(-rad * 1.05, 0, rad * 0.34, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Multi-pass optical-printer plasma bloom + razor-sharp white-hot core
          ctx.globalAlpha = 0.22;
          ctx.strokeStyle = color;
          ctx.lineWidth = rad * (isMega ? 4.2 : 3.4);
          ctx.beginPath();
          ctx.moveTo(-boltLen * 1.12, 0);
          ctx.lineTo(rad * 0.55, 0);
          ctx.stroke();

          ctx.globalAlpha = 0.62;
          ctx.strokeStyle = color;
          ctx.lineWidth = rad * (isMega ? 2.2 : 1.7);
          ctx.beginPath();
          ctx.moveTo(-boltLen, 0);
          ctx.lineTo(rad * 0.45, 0);
          ctx.stroke();

          ctx.globalAlpha = 1;
          ctx.strokeStyle = COLORS.white;
          ctx.lineWidth = rad * (isMega ? 0.85 : 0.62);
          ctx.beginPath();
          ctx.moveTo(-boltLen * 0.88, 0);
          ctx.lineTo(rad * 0.38, 0);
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
        const alpha = (1 - t) * 0.72;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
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

      // Pass 1: Soft drifting smoke clouds
      ctx.save();
      for (const p of this.particles) {
        if (p.kind !== 'smoke') continue;
        const pos = this.worldToScreen(p.x, p.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const lifeRatio = clamp(p.life / p.maxLife, 0, 1);
        const expand = 1.0 + (1.0 - lifeRatio) * 1.4;
        ctx.globalAlpha = lifeRatio * 0.42;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, p.size * expand, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Pass 2: Additive fireballs & streaking incandescent sparks
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const p of this.particles) {
        if (p.kind === 'smoke') continue;
        const pos = this.worldToScreen(p.x, p.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const lifeRatio = clamp(p.life / p.maxLife, 0, 1);
        if (p.kind === 'fire') {
          const rad = Math.max(2, p.size * (0.5 + 0.8 * (1 - lifeRatio)));
          ctx.globalAlpha = lifeRatio * 0.65;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, rad, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = lifeRatio * 0.7;
          ctx.fillStyle = '#fff3c4';
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, rad * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Streaking velocity-aligned sparks
          const tailX = pos.x - p.vx * this.width * 0.022;
          const tailY = pos.y - p.vy * this.height * 0.022;
          ctx.globalAlpha = lifeRatio;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.2, p.size * 0.68 * lifeRatio);
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(pos.x, pos.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _drawEnemyMarker(ctx, players, viewSide, bezelGap, timeSec, ownSide = viewSide) {
      const enemySide = ownSide === 'left' ? 'right' : 'left';
      const enemy = players[enemySide];
      if (!enemy || !enemy.alive) return;

      // Hide edge marker when the opponent is currently visible on the active camera screen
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

      // 2. Sharp vertical seam lock bar along inner monitor border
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

    _drawRemoteCamOverlay(ctx, localPlayer, cameraSide, timeSec) {
      const w = this.width;
      const h = this.height;
      const pad = 10;
      const len = 26;
      const pulse = 0.68 + 0.32 * Math.sin(timeSec * 6);

      ctx.save();
      ctx.strokeStyle = `rgba(217, 70, 239, ${(0.72 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2;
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

      const sectorLabel = cameraSide === 'right' ? 'PC 2 SEKTOR' : 'PC 1 SEKTOR';
      const wormText = localPlayer && localPlayer.wormhole > 0
        ? ` · ${localPlayer.wormhole.toFixed(1)}s`
        : '';
      const label = `REMOTE CAM // ${sectorLabel}${wormText}`;

      ctx.font = '700 11px "Courier New", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const textW = ctx.measureText(label).width;
      const pillW = textW + 20;
      const pillH = 22;
      const cx = w / 2;
      const cy = 74;

      ctx.fillStyle = 'rgba(10, 8, 16, 0.84)';
      ctx.strokeStyle = 'rgba(217, 70, 239, 0.78)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(cx - pillW / 2, cy - pillH / 2, pillW, pillH);
      ctx.strokeRect(cx - pillW / 2, cy - pillH / 2, pillW, pillH);

      ctx.fillStyle = '#f0abfc';
      ctx.fillText(label, cx, cy + 0.5);
      ctx.restore();
    }
  }

  window.CrossScreenRenderer = CrossScreenRenderer;
})();
