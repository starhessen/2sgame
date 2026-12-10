'use strict';

(function () {
  const COLORS = {
    left: '#ff4126',
    leftCore: '#fff3c4',
    leftHull: '#e4dcc8',
    leftShade: '#9e9583',
    leftStripe: '#c93622',
    center: '#f0c230',
    centerCore: '#fff9d6',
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
    overdrive: '#00f5d4',
    reflect: '#60a5fa',
    nova_burst: '#fb7185',
    vortex: '#a78bfa',
    pierce: '#fde047',
    pierceCore: '#ffffff',
    freeze: '#7dd3fc',
    amber: '#f2a900',
    white: '#ffffff'
  };

  const MAX_AIM_ANGLE = 0.49;
  const TRAIL_MAX_POINTS = 6;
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
      this.supernovaFlash = 0;
      this.supernovaColor = '#ff8833';
      this.smoothCamX = null;
      this.smoothCamY = null;
      this.lastCamera = { camX: 0, camY: 0, viewW: 1, viewH: 1 };

      this._buildShuttleSprites();
      this.resize();
    }

    _buildShuttleSprites() {
      this.rebelSprite = this._renderRebelSprite();
      this.bountySprite = this._renderBountySprite();
      this.imperialSprite = this._renderImperialSprite();
      this.asteroidSprite = this._renderAsteroidSprite();
    }

    _renderAsteroidSprite() {
      const s = 128;
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      const g = c.getContext('2d');
      const half = s / 2;
      const rad = 54;

      g.translate(half, half);
      const grad = g.createLinearGradient(-rad, -rad, rad, rad);
      grad.addColorStop(0, '#928b82');
      grad.addColorStop(0.55, '#59544e');
      grad.addColorStop(1, '#262421');
      g.fillStyle = grad;
      g.strokeStyle = '#1b1917';
      g.lineWidth = 2.4;
      g.beginPath();
      const verts = 9;
      for (let i = 0; i < verts; i += 1) {
        const a = (i / verts) * Math.PI * 2;
        const bump = 0.85 + 0.16 * Math.sin(i * 2.7 + 1.1);
        const vx = Math.cos(a) * rad * bump;
        const vy = Math.sin(a) * rad * bump;
        if (i === 0) g.moveTo(vx, vy);
        else g.lineTo(vx, vy);
      }
      g.closePath();
      g.fill();
      g.stroke();

      g.fillStyle = 'rgba(20, 18, 16, 0.48)';
      g.beginPath();
      g.arc(-rad * 0.28, -rad * 0.2, rad * 0.22, 0, Math.PI * 2);
      g.arc(rad * 0.26, rad * 0.25, rad * 0.16, 0, Math.PI * 2);
      g.arc(rad * 0.12, -rad * 0.34, rad * 0.11, 0, Math.PI * 2);
      g.fill();
      return c;
    }

    _renderBountySprite() {
      const c = document.createElement('canvas');
      c.width = SPRITE_SIZE;
      c.height = SPRITE_SIZE;
      const ctx = c.getContext('2d');
      const s = SPRITE_UNIT;

      ctx.save();
      ctx.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);

      // Twin oversized rear ion pods + forward chin cannons
      for (const sign of [-1, 1]) {
        const cannonGrad = ctx.createLinearGradient(0, sign * s * 0.62 - 4, 0, sign * s * 0.62 + 4);
        cannonGrad.addColorStop(0, '#9ba3ad');
        cannonGrad.addColorStop(0.5, '#596069');
        cannonGrad.addColorStop(1, '#262b30');
        ctx.fillStyle = cannonGrad;
        ctx.fillRect(s * 0.18, sign * s * 0.62 - s * 0.04, s * 0.72, s * 0.08);
        ctx.fillStyle = '#f0c230';
        ctx.fillRect(s * 0.84, sign * s * 0.62 - s * 0.035, s * 0.08, s * 0.07);

        // Swept forward-angled gunship wing
        const wingGrad = ctx.createLinearGradient(0, -s * 1.1, 0, s * 1.1);
        wingGrad.addColorStop(0, '#adb4bd');
        wingGrad.addColorStop(0.5, '#7e858f');
        wingGrad.addColorStop(1, '#3d434a');
        ctx.fillStyle = wingGrad;
        ctx.strokeStyle = '#1e2228';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-s * 0.2, sign * s * 0.28);
        ctx.lineTo(s * 0.42, sign * s * 1.05);
        ctx.lineTo(s * 0.64, sign * s * 0.88);
        ctx.lineTo(s * 0.08, sign * s * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Gunmetal rear thruster pod
        const podGrad = ctx.createLinearGradient(0, sign * s * 0.45 - 6, 0, sign * s * 0.45 + 6);
        podGrad.addColorStop(0, '#7e858f');
        podGrad.addColorStop(1, '#2c3138');
        ctx.fillStyle = podGrad;
        ctx.strokeStyle = '#1b1f24';
        ctx.lineWidth = 1.3;
        ctx.fillRect(-s * 0.96, sign * s * 0.42 - s * 0.14, s * 0.56, s * 0.28);
        ctx.strokeRect(-s * 0.96, sign * s * 0.42 - s * 0.14, s * 0.56, s * 0.28);
      }

      // Heavy armored steel main hull
      const hullGrad = ctx.createLinearGradient(0, -s * 0.38, 0, s * 0.38);
      hullGrad.addColorStop(0, '#c6ccd4');
      hullGrad.addColorStop(0.45, '#8f97a3');
      hullGrad.addColorStop(1, '#444b54');
      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = '#20242b';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(s * 1.32, 0);
      ctx.lineTo(s * 0.55, -s * 0.36);
      ctx.lineTo(-s * 0.65, -s * 0.38);
      ctx.lineTo(-s * 0.86, 0);
      ctx.lineTo(-s * 0.65, s * 0.38);
      ctx.lineTo(s * 0.55, s * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gold-amber bounty hull stripes
      ctx.fillStyle = '#d99b1e';
      ctx.fillRect(-s * 0.52, -s * 0.12, s * 0.44, s * 0.24);
      ctx.fillRect(s * 0.72, -s * 0.07, s * 0.28, s * 0.14);

      // Forward recessed visor with warm amber glint
      ctx.fillStyle = '#14171c';
      ctx.strokeStyle = '#4e5662';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(s * 0.86, 0);
      ctx.lineTo(s * 0.48, -s * 0.18);
      ctx.lineTo(s * 0.16, -s * 0.15);
      ctx.lineTo(s * 0.16, s * 0.15);
      ctx.lineTo(s * 0.48, s * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(240, 194, 48, 0.78)';
      ctx.fillRect(s * 0.44, -s * 0.04, s * 0.24, s * 0.08);

      ctx.restore();
      return c;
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

    _computeCamera(state, cameraSide, localSide, dt = 0.016) {
      const gap = state && typeof state.bezelGap === 'number' ? state.bezelGap : 0.06;
      const screenCount = state && state.screenCount === 3 ? 3 : 2;
      if (state && state.arenaExpanded) {
        const ep = clamp(state.expandProgress || 0, 0, 1);
        const viewW = 1.0 + 0.38 * ep;
        const viewH = 1.0 + 0.38 * ep;
        const wW = state.worldWidth || 4.2;
        const wH = state.worldHeight || 2.4;
        const me = state.players && state.players[localSide];
        let focusX = wW * 0.5;
        let focusY = wH * 0.5;
        if (me && me.alive) {
          focusX = me.x + (me.vx || 0) * 0.14;
          focusY = me.y + (me.vy || 0) * 0.14;
        } else if (state.players) {
          for (const s of ['left', 'center', 'right']) {
            if (state.players[s] && state.players[s].alive) {
              focusX = state.players[s].x;
              focusY = state.players[s].y;
              break;
            }
          }
        }
        const targetCamX = clamp(focusX - viewW * 0.5, 0, Math.max(0, wW - viewW));
        const targetCamY = clamp(focusY - viewH * 0.5, 0, Math.max(0, wH - viewH));
        if (this.smoothCamX === null || this.smoothCamY === null) {
          this.smoothCamX = targetCamX;
          this.smoothCamY = targetCamY;
        } else {
          const alpha = 1 - Math.exp(-Math.min(Math.max(dt || 0.016, 0.001), 0.05) * 9);
          this.smoothCamX += (targetCamX - this.smoothCamX) * alpha;
          this.smoothCamY += (targetCamY - this.smoothCamY) * alpha;
        }
        return { camX: this.smoothCamX, camY: this.smoothCamY, viewW, viewH };
      }

      this.smoothCamX = null;
      this.smoothCamY = null;
      const order = state && Array.isArray(state.sectorOrder)
        ? state.sectorOrder
        : screenCount === 3
          ? ['left', 'center', 'right']
          : ['left', 'right'];
      const rawIdx = order.indexOf(cameraSide);
      const idx = rawIdx >= 0 ? rawIdx : (cameraSide === 'left' ? 0 : screenCount - 1);
      return {
        camX: idx * (1.0 + gap),
        camY: 0,
        viewW: 1.0,
        viewH: 1.0
      };
    }

    _getUnitScale() {
      const cam = this.lastCamera;
      if (cam && cam.viewW > 0 && cam.viewH > 0) {
        return Math.min(this.width / cam.viewW, this.height / cam.viewH);
      }
      return Math.min(this.width, this.height);
    }

    screenToWorld(normX, normY) {
      const cam = this.lastCamera || { camX: 0, camY: 0, viewW: 1, viewH: 1 };
      return {
        x: cam.camX + clamp(normX, 0, 1) * cam.viewW,
        y: cam.camY + clamp(normY, 0, 1) * cam.viewH
      };
    }

    /**
     * Converts normalized world coordinates to local screen pixels.
     */
    worldToScreen(worldX, worldY, viewSide, bezelGap) {
      if (this.lastCamera) {
        const { camX, camY, viewW, viewH } = this.lastCamera;
        return {
          x: ((worldX - camX) / viewW) * this.width,
          y: ((worldY - camY) / viewH) * this.height
        };
      }
      const gap = Number.isFinite(bezelGap) ? bezelGap : 0.06;
      const idx = viewSide === 'right' ? 1 : 0;
      const sx = (worldX - idx * (1.0 + gap)) * this.width;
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
            const isNovaBurst = ev.kind === 'nova_burst';
            const color = isMega
              ? COLORS.megalaser
              : isNovaBurst
                ? COLORS.nova_burst
                : ev.side === 'right'
                  ? COLORS.right
                  : COLORS.left;
            this._spawnParticles(wx, wy, isMega || isNovaBurst ? 10 : 4, color, isMega ? 0.45 : 0.28, isMega ? 0.24 : 0.16, isMega ? 3.4 : 2.0, 'spark');
            this._spawnParticles(wx, wy, isMega ? 6 : 2, '#fff5cc', 0.22, 0.14, isMega ? 6 : 3.5, 'fire');
            if (isMega || isNovaBurst) {
              this._spawnShockwave(wx, wy, color, isNovaBurst ? 0.14 : 0.08, 0.24);
              this.triggerShake(7, 0.14);
            }
          }
          break;
        }
        case 'bounce': {
          if (onThisScreen) {
            const color = ev.kind === 'reflect'
              ? COLORS.reflect
              : ev.side === 'right'
                ? COLORS.right
                : ev.side === 'left'
                  ? COLORS.left
                  : COLORS.calibration;
            this._spawnParticles(wx, wy, ev.kind === 'reflect' ? 12 : 9, color, 0.42, 0.24, 2.4, 'spark');
            this._spawnParticles(wx, wy, 3, '#fff0c4', 0.18, 0.14, 4.0, 'fire');
            this._spawnShockwave(wx, wy, color, ev.kind === 'reflect' ? 0.08 : 0.05, 0.2);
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
          const isFreeze = ev.kind === 'freeze';
          const isBeacon = ev.kind === 'beacon';
          if (isEmp) {
            this._spawnShockwave(wx, wy, COLORS.emp, 0.45, 0.45);
            this._spawnParticles(wx, wy, 22, COLORS.emp, 0.72, 0.4, 3.0, 'spark');
            this.triggerShake(8, 0.18);
          } else if (isFreeze) {
            this._spawnShockwave(wx, wy, COLORS.freeze, 0.36, 0.42);
            this._spawnParticles(wx, wy, 20, COLORS.freeze, 0.6, 0.38, 2.8, 'spark');
            this.triggerShake(6, 0.16);
          } else if (isBeacon) {
            this._spawnShockwave(wx, wy, '#f0c230', 0.4, 0.5);
            this._spawnShockwave(wx, wy, '#ffffff', 0.22, 0.32);
            this._spawnParticles(wx, wy, 24, '#f0c230', 0.78, 0.48, 3.2, 'spark');
            this.triggerShake(9, 0.2);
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
        case 'arena_expand': {
          this.triggerShake(14, 0.45);
          this._spawnShockwave(wx, wy, COLORS.amber, 0.45, 0.6);
          break;
        }
        case 'supernova_charge': {
          if (onThisScreen) {
            this._spawnParticles(wx, wy, 18, '#f0c230', 0.42, 0.35, 3.0, 'spark');
            this._spawnShockwave(wx, wy, '#ff4126', 0.22, 0.35);
          }
          this.triggerShake(5, 0.25);
          break;
        }
        case 'supernova_blast': {
          this.supernovaFlash = 0.85;
          this.supernovaColor = '#ff8833';
          this._spawnShockwave(wx, wy, '#ffffff', 0.95, 0.42);
          this._spawnShockwave(wx, wy, '#f0c230', 1.25, 0.62);
          this._spawnShockwave(wx, wy, '#ff4126', 1.45, 0.78);
          this._spawnParticles(wx, wy, 32, '#ffd180', 1.15, 0.65, 4.0, 'spark');
          this._spawnParticles(wx, wy, 22, '#ff6b2b', 0.58, 0.55, 14, 'fire');
          this._spawnParticles(wx, wy, 12, '#3a3d42', 0.28, 0.9, 15, 'smoke');
          this.triggerShake(26, 0.55);
          if (window.SpaceParallax && window.SpaceParallax.flash) {
            window.SpaceParallax.flash(1.2, 0xff7722);
            window.SpaceParallax.recoil(2.0);
          }
          break;
        }
        case 'railbeam_charge': {
          if (onThisScreen) {
            const c = ev.side === 'right' ? COLORS.right : ev.side === 'center' ? COLORS.center : COLORS.left;
            this._spawnParticles(wx, wy, 12, c, 0.35, 0.25, 2.4, 'spark');
          }
          this.triggerShake(4, 0.18);
          break;
        }
        case 'railbeam_fire': {
          const c = ev.side === 'right' ? COLORS.right : ev.side === 'center' ? COLORS.center : COLORS.left;
          this.supernovaFlash = Math.max(this.supernovaFlash, 0.28);
          this.supernovaColor = c;
          this.triggerShake(18, 0.35);
          if (window.SpaceParallax && window.SpaceParallax.flash) {
            window.SpaceParallax.flash(0.9, 0x38ff62);
            window.SpaceParallax.recoil(1.3);
          }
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
      this.supernovaFlash = 0;
      this.smoothCamX = null;
      this.smoothCamY = null;
      this.lastCamera = { camX: 0, camY: 0, viewW: 1, viewH: 1 };
    }

    render(state, dt, viewSide, nowMs, ownSide = viewSide) {
      const ctx = this.ctx;
      const cameraSide = viewSide === 'center' ? 'center' : viewSide === 'right' ? 'right' : 'left';
      const localSide = ownSide === 'center' ? 'center' : ownSide === 'right' ? 'right' : 'left';
      const bezelGap = state && typeof state.bezelGap === 'number' ? state.bezelGap : 0.06;
      const phase = state ? state.phase : 'lobby';
      const timeSec = nowMs * 0.001;

      this.lastCamera = this._computeCamera(state, cameraSide, localSide, dt);

      if (this.lastCameraSide && this.lastCameraSide !== cameraSide && phase === 'playing' && !(state && state.arenaExpanded)) {
        this.camSwitchFlash = 0.26;
      }
      this.lastCameraSide = cameraSide;
      if (this.camSwitchFlash > 0) {
        this.camSwitchFlash = Math.max(0, this.camSwitchFlash - dt);
      }
      if (this.supernovaFlash > 0) {
        this.supernovaFlash = Math.max(0, this.supernovaFlash - dt * 1.4);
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

      this._drawBackground(ctx, cameraSide, state);

      if (phase === 'calibration') {
        this._drawCalibrationGuides(ctx, cameraSide, bezelGap, timeSec);
      }

      if (state) {
        if (state.arenaExpanded) {
          this._drawOpenWorldGrid(ctx, state, cameraSide, bezelGap);
          this._drawNebulaZones(ctx, state.nebulaZones || [], cameraSide, bezelGap, timeSec);
          this._drawArenaBounds(ctx, state, cameraSide, bezelGap);
          this._drawPortals(ctx, state.portals || [], cameraSide, bezelGap, timeSec);
          this._drawBoostGates(ctx, state.boostGates || [], cameraSide, bezelGap, timeSec);
          this._drawSectorBeacon(ctx, state.sectorBeacon, cameraSide, bezelGap, timeSec);
          this._drawObstacles(ctx, state.obstacles || [], cameraSide, bezelGap);
        }
        this._drawBlackHoles(ctx, state.blackHoles || [], cameraSide, bezelGap, timeSec);
        this._drawTurrets(ctx, state.turrets || [], cameraSide, bezelGap, timeSec);
        this._drawMines(ctx, state.mines || [], cameraSide, bezelGap, timeSec);
        this._drawPowerups(ctx, state.powerups || [], cameraSide, bezelGap, timeSec);
        this._drawDashGhosts(ctx, cameraSide, bezelGap);
        this._drawProjectiles(ctx, state.projectiles || [], cameraSide, bezelGap);
        this._drawBeams(ctx, state.beams || [], cameraSide, bezelGap, timeSec);

        if (phase !== 'calibration' && state.players) {
          for (const pSide of ['left', 'center', 'right']) {
            this._drawPlayer(ctx, pSide, state.players[pSide], cameraSide, bezelGap, timeSec, localSide);
          }
        }
      }

      this._drawShockwaves(ctx, cameraSide, bezelGap);
      this._drawParticles(ctx, cameraSide, bezelGap);

      ctx.restore();

      if (state && phase === 'playing' && state.players) {
        this._drawEnemyMarker(ctx, state.players, cameraSide, bezelGap, timeSec, localSide, state);
        if (cameraSide !== localSide && !state.arenaExpanded) {
          this._drawRemoteCamOverlay(ctx, state.players[localSide], cameraSide, timeSec);
        }
        this._drawExpansionAlert(ctx, state, timeSec);
        if (state.arenaExpanded) {
          this._drawMinimap(ctx, state, localSide);
        }
      }

      if (this.camSwitchFlash > 0) {
        const flashAlpha = (this.camSwitchFlash / 0.26) * 0.22;
        ctx.save();
        ctx.fillStyle = `rgba(217, 70, 239, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.restore();
      }

      if (this.supernovaFlash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = this.supernovaColor || '#ff8833';
        ctx.globalAlpha = clamp(this.supernovaFlash * 0.65, 0, 0.72);
        ctx.fillRect(0, 0, this.width, this.height);
        if (this.supernovaFlash > 0.52) {
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = (this.supernovaFlash - 0.52) * 1.1;
          ctx.fillRect(0, 0, this.width, this.height);
        }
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

        for (const pSide of ['left', 'center', 'right']) {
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
              aimAngle: player.aimAngle,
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
          if (last && Math.hypot(proj.x - last.x, proj.y - last.y) > 0.8) {
            trail.length = 0;
          }
          if (!last || trail.length === 0 || Math.hypot(proj.x - last.x, proj.y - last.y) > 0.002) {
            trail.push({ x: proj.x, y: proj.y });
            const maxPts = proj.kind === 'calibration' ? 14 : (this.lowPowerMode ? 4 : TRAIL_MAX_POINTS);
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

    _drawBackground(ctx, side, state) {
      if (!state || !state.arenaExpanded) {
        this._drawSeamRuler(ctx, side);
      }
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
      const unitScale = this._getUnitScale();
      for (const g of this.dashGhosts) {
        const pos = this.worldToScreen(g.x, g.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const alpha = (1 - g.age / g.duration) * 0.35;
        const color = g.side === 'right' ? COLORS.right : g.side === 'center' ? COLORS.center : COLORS.left;
        const size = g.radius * unitScale;
        const angle = typeof g.aimAngle === 'number' ? g.aimAngle : this._getPlayerAngle(g.side, g);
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
      } else if (playerSide === 'center') {
        for (const ey of [-size * 0.42, size * 0.42]) {
          ctx.fillStyle = player.dashActive ? 'rgba(255, 240, 175, 0.5)' : 'rgba(240, 194, 48, 0.38)';
          ctx.beginPath();
          ctx.moveTo(-size * 0.94, ey - size * 0.16);
          ctx.lineTo(-size * 0.94 - flameLen * 1.2 * flicker, ey);
          ctx.lineTo(-size * 0.94, ey + size * 0.16);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = player.dashActive ? '#ffffff' : '#f0c230';
          ctx.beginPath();
          ctx.moveTo(-size * 0.95, ey - size * 0.08);
          ctx.lineTo(-size * 0.95 - flameLen * 0.8 * flicker, ey);
          ctx.lineTo(-size * 0.95, ey + size * 0.08);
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

      const unitScale = this._getUnitScale();
      const size = player.radius * unitScale;
      const angle = typeof player.aimAngle === 'number' ? player.aimAngle : this._getPlayerAngle(playerSide, player);
      const bankScale = clamp(1 - Math.abs(player.vy || 0) * 0.22, 0.78, 1);

      ctx.save();
      ctx.translate(pos.x, pos.y);
      if (player.cloak > 0) {
        ctx.globalAlpha = playerSide === ownSide ? 0.42 : 0.09;
      }

      // Subtle tactical aim line for own shuttle
      if (playerSide === ownSide) {
        ctx.save();
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = playerSide === 'right'
          ? 'rgba(56, 255, 98, 0.34)'
          : playerSide === 'center'
            ? 'rgba(240, 194, 48, 0.34)'
            : 'rgba(255, 65, 38, 0.34)';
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

      if (player.overdrive > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.overdrive;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([10, 4]);
        ctx.rotate(timeSec * 5.2);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.46, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.reflect > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.reflect;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([7, 5]);
        ctx.rotate(-timeSec * 3.1);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.66, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.vortex > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.vortex;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 7]);
        ctx.rotate(timeSec * 2.2);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.92, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.pierce > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.pierce;
        ctx.lineWidth = 2.0;
        ctx.setLineDash([12, 6]);
        ctx.rotate(-timeSec * 4.2);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.54, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.frozen > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.freeze;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2 + timeSec * 0.5;
          const hx = Math.cos(a) * size * 1.48;
          const hy = Math.sin(a) * size * 1.48;
          if (i === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      if (player.boostTimer > 0) {
        ctx.save();
        ctx.strokeStyle = '#00f5d4';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([8, 4]);
        ctx.rotate(timeSec * 6.0);
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.supernovaCharge > 0) {
        const ratio = clamp(player.supernovaCharge / 0.85, 0, 1);
        ctx.save();
        ctx.strokeStyle = '#ff4126';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, size * (1.2 + ratio * 2.4), 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, size * (0.9 + (1 - ratio) * 0.8), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Orient & bank shuttle + draw additive plasma thrusters + cached studio-lit sprite
      ctx.save();
      ctx.rotate(angle);
      ctx.scale(1, bankScale);

      this._drawThrusterPlume(ctx, playerSide, size, player, timeSec);

      const sprite = playerSide === 'left'
        ? this.rebelSprite
        : playerSide === 'center'
          ? this.bountySprite
          : this.imperialSprite;
      const drawDim = (size / SPRITE_UNIT) * SPRITE_SIZE;
      ctx.drawImage(sprite, -drawDim / 2, -drawDim / 2, drawDim, drawDim);
      ctx.restore();

      // Companion wing drone
      if (player.hasDrone && typeof player.droneX === 'number' && typeof player.droneY === 'number') {
        const dPos = this.worldToScreen(player.droneX, player.droneY, viewSide, bezelGap);
        const dx = dPos.x - pos.x;
        const dy = dPos.y - pos.y;
        const dr = Math.max(5, size * 0.32);
        const dColor = playerSide === 'right' ? COLORS.right : playerSide === 'center' ? COLORS.center : COLORS.left;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.fillStyle = '#181c24';
        ctx.strokeStyle = dColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, dr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = COLORS.white;
        ctx.beginPath();
        ctx.arc(0, 0, dr * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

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
      const unitScale = this._getUnitScale();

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
        const isPierce = proj.kind === 'pierce';
        const isHoming = proj.kind === 'homing';
        const color = isCalib
          ? COLORS.calibration
          : isMega
            ? COLORS.megalaser
            : isPierce
              ? COLORS.pierce
              : isHoming
                ? COLORS.homing
                : proj.owner === 'right'
                  ? COLORS.right
                  : proj.owner === 'center'
                    ? COLORS.center
                    : COLORS.left;
        const core = isCalib
          ? COLORS.calibrationCore
          : isMega
            ? COLORS.megalaserCore
            : isPierce
              ? COLORS.pierceCore
              : isHoming
                ? COLORS.homingCore
                : proj.owner === 'right'
                  ? COLORS.rightCore
                  : proj.owner === 'center'
                    ? COLORS.centerCore
                    : COLORS.leftCore;
        const rad = Math.max(4, proj.radius * unitScale);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Batched 2-pass optical trail polyline (max 2 stroke() calls per projectile)
        if (screenPts.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(screenPts[0].x, screenPts[0].y);
          for (let i = 1; i < screenPts.length; i += 1) {
            ctx.lineTo(screenPts[i].x, screenPts[i].y);
          }
          ctx.strokeStyle = color;
          ctx.globalAlpha = isMega ? 0.52 : isPierce ? 0.56 : 0.36;
          ctx.lineWidth = Math.max(2, rad * (isMega ? 1.65 : isPierce ? 1.4 : 1.15));
          ctx.stroke();

          ctx.strokeStyle = core;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = Math.max(1, rad * (isMega ? 0.58 : 0.32));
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
      const unitScale = this._getUnitScale();
      const codeMap = {
        shield: 'SHD',
        rapid: 'RPD',
        triple: 'TRP',
        heal: '+HP',
        megalaser: 'MGA',
        wormhole: 'WRP',
        homing: 'HMG',
        emp: 'EMP',
        overdrive: 'OVR',
        reflect: 'RFL',
        nova_burst: 'NVA',
        vortex: 'VTX',
        pierce: 'PRC',
        freeze: 'FRZ'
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
      const unitScale = this._getUnitScale();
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

    _drawEnemyMarker(ctx, players, viewSide, bezelGap, timeSec, ownSide = viewSide, state = null) {
      const activeList = state && Array.isArray(state.activeSides) ? state.activeSides : ['left', 'right'];
      const cam = this.lastCamera || { camX: 0, camY: 0, viewW: 1, viewH: 1 };

      for (const enemySide of activeList) {
        if (enemySide === ownSide) continue;
        const enemy = players[enemySide];
        if (!enemy || !enemy.alive || enemy.cloak > 0 || enemy.inNebula) continue;

        const enemyPos = this.worldToScreen(enemy.x, enemy.y, viewSide, bezelGap);
        if (
          enemyPos.x >= 0 &&
          enemyPos.x <= this.width &&
          enemyPos.y >= 0 &&
          enemyPos.y <= this.height
        ) {
          continue;
        }

        const color = enemySide === 'right' ? COLORS.right : enemySide === 'center' ? COLORS.center : COLORS.left;
        const core = enemySide === 'right' ? COLORS.rightCore : enemySide === 'center' ? COLORS.centerCore : COLORS.leftCore;
        const rgbaBase = enemySide === 'right' ? '56, 255, 98' : enemySide === 'center' ? '240, 194, 48' : '255, 65, 38';

        const cx = this.width * 0.5;
        const cy = this.height * 0.5;
        const dirX = enemyPos.x - cx;
        const dirY = enemyPos.y - cy;
        const angleToEnemy = Math.atan2(dirY, dirX);

        const padX = 20;
        const padY = 48;
        const halfW = Math.max(40, cx - padX);
        const halfH = Math.max(40, cy - padY);
        const scaleX = Math.abs(dirX) > 1e-4 ? halfW / Math.abs(dirX) : Infinity;
        const scaleY = Math.abs(dirY) > 1e-4 ? halfH / Math.abs(dirY) : Infinity;
        const edgeScale = Math.min(scaleX, scaleY);
        const arrowX = clamp(cx + dirX * edgeScale, padX, this.width - padX);
        const arrowY = clamp(cy + dirY * edgeScale, padY, this.height - padY);

        const isLeftEdge = arrowX <= padX + 4;
        const isRightEdge = arrowX >= this.width - padX - 4;
        const inward = isRightEdge ? -1 : isLeftEdge ? 1 : 0;
        const pulse = 0.78 + 0.22 * Math.sin(timeSec * 6);

        ctx.save();

        if (inward !== 0) {
          const edgeX = isRightEdge ? this.width : 0;
          const barX = edgeX + inward * 3;
          const barHalfH = enemy.dashActive ? 34 : 26;
          ctx.strokeStyle = enemy.dashActive ? COLORS.white : color;
          ctx.globalAlpha = 0.25;
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(barX, arrowY - barHalfH);
          ctx.lineTo(barX, arrowY + barHalfH);
          ctx.stroke();
          ctx.globalAlpha = enemy.dashActive ? 1 : pulse;
          ctx.lineWidth = 3.5;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        const arrowSize = 11;
        if (enemy.shield > 0) {
          ctx.strokeStyle = COLORS.shield;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(arrowX, arrowY, arrowSize + 6, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(arrowX, arrowY);
        ctx.rotate(angleToEnemy);
        ctx.fillStyle = '#0d1015';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(arrowSize, 0);
        ctx.lineTo(-arrowSize * 0.72, -arrowSize * 0.82);
        ctx.lineTo(-arrowSize * 0.35, 0);
        ctx.lineTo(-arrowSize * 0.72, arrowSize * 0.82);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.moveTo(arrowSize * 0.55, 0);
        ctx.lineTo(-arrowSize * 0.28, -arrowSize * 0.3);
        ctx.lineTo(-arrowSize * 0.28, arrowSize * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const offsetX = isRightEdge ? -52 : isLeftEdge ? 52 : 0;
        const offsetY = arrowY < 90 ? 34 : arrowY > this.height - 90 ? -34 : 0;
        const boxCx = clamp(arrowX + offsetX, 42, this.width - 42);
        const boxCy = clamp(arrowY + (inward !== 0 ? 0 : offsetY), 44, this.height - 44);
        const boxW = 58;
        const boxH = 26;
        const boxLeft = boxCx - boxW / 2;
        const boxTop = boxCy - boxH / 2;

        ctx.fillStyle = 'rgba(13, 16, 21, 0.9)';
        ctx.strokeStyle = `rgba(${rgbaBase}, 0.65)`;
        ctx.lineWidth = 1.3;
        ctx.fillRect(boxLeft, boxTop, boxW, boxH);
        ctx.strokeRect(boxLeft, boxTop, boxW, boxH);

        const myP = players[ownSide];
        const distVal = myP && myP.alive
          ? Math.hypot(enemy.x - myP.x, enemy.y - myP.y).toFixed(1)
          : Math.abs(enemy.x - (cam.camX + cam.viewW * 0.5)).toFixed(1);
        ctx.fillStyle = color;
        ctx.font = '700 9px "Courier New", "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${enemySide === 'left' ? 'REB' : enemySide === 'center' ? 'BNT' : 'IMP'} ${distVal}`, boxCx, boxTop + 9);

        const maxHp = Math.max(1, enemy.maxHp || 5);
        const hp = clamp(enemy.hp ?? maxHp, 0, maxHp);
        const pipW = 4;
        const pipH = 4;
        const pipStep = 7;
        const pipsStartX = boxCx - ((maxHp - 1) * pipStep) / 2;
        const pipY = boxTop + 18;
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
      }
    }

    _drawOpenWorldGrid(ctx, state, viewSide, bezelGap) {
      const wW = state.worldWidth || 4.2;
      const wH = state.worldHeight || 2.4;
      const cols = Math.ceil(wW);
      const rows = Math.ceil(wH);
      ctx.save();
      ctx.strokeStyle = 'rgba(240, 194, 48, 0.08)';
      ctx.lineWidth = 1;
      ctx.font = '700 10px "Courier New", "Consolas", monospace';
      ctx.fillStyle = 'rgba(240, 194, 48, 0.22)';
      ctx.textAlign = 'left';

      for (let c = 1; c < cols; c += 1) {
        const p1 = this.worldToScreen(c, 0, viewSide, bezelGap);
        const p2 = this.worldToScreen(c, wH, viewSide, bezelGap);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      for (let r = 1; r < rows; r += 1) {
        const p1 = this.worldToScreen(0, r, viewSide, bezelGap);
        const p2 = this.worldToScreen(wW, r, viewSide, bezelGap);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      const letters = ['A', 'B', 'C', 'D', 'E'];
      for (let c = 0; c < cols; c += 1) {
        for (let r = 0; r < rows; r += 1) {
          const pt = this.worldToScreen(c + 0.05, r + 0.08, viewSide, bezelGap);
          if (this.isScreenPointVisible(pt.x, pt.y, 40)) {
            ctx.fillText(`${letters[c] || c}${r + 1}`, pt.x, pt.y);
          }
        }
      }
      ctx.restore();
    }

    _drawPortals(ctx, portals, viewSide, bezelGap, timeSec) {
      const unitScale = this._getUnitScale();
      for (const pt of portals) {
        const pos = this.worldToScreen(pt.x, pt.y, viewSide, bezelGap);
        const r = Math.max(14, (pt.radius || 0.055) * unitScale);
        if (!this.isScreenPointVisible(pos.x, pos.y, r + 30)) continue;

        ctx.save();
        ctx.translate(pos.x, pos.y);

        ctx.strokeStyle = COLORS.wormholeGlow;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.rotate(timeSec * 2.4);
        ctx.strokeStyle = COLORS.wormhole;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate(-timeSec * 3.8);
        ctx.strokeStyle = '#5cc8ff';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = 'rgba(217, 70, 239, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawTurrets(ctx, turrets, viewSide, bezelGap, timeSec) {
      const unitScale = this._getUnitScale();
      for (const t of turrets) {
        const pos = this.worldToScreen(t.x, t.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y, 40)) continue;
        const r = Math.max(8, 0.022 * unitScale);
        const ownerColor = t.owner === 'right' ? COLORS.right : t.owner === 'center' ? COLORS.center : COLORS.left;

        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.fillStyle = '#141820';
        ctx.strokeStyle = ownerColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.rotate(t.angle || 0);
        ctx.strokeStyle = COLORS.gold || '#f0c230';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(r * 1.45, 0);
        ctx.stroke();

        const blink = 0.55 + 0.45 * Math.sin(timeSec * 10 + t.id);
        ctx.fillStyle = ownerColor;
        ctx.globalAlpha = blink;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawNebulaZones(ctx, zones, viewSide, bezelGap, timeSec) {
      const unitScale = this._getUnitScale();
      for (const nb of zones) {
        const pos = this.worldToScreen(nb.x, nb.y, viewSide, bezelGap);
        const r = (nb.r || 0.26) * unitScale;
        if (!this.isScreenPointVisible(pos.x, pos.y, r + 30)) continue;

        const baseColor = nb.kind === 'teal' ? '#00f5d4' : '#f0c230';
        const pulse = 0.88 + 0.12 * Math.sin(timeSec * 1.6 + nb.id);
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.fillStyle = baseColor;
        ctx.globalAlpha = 0.055 * pulse;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.08 * pulse;
        ctx.beginPath();
        ctx.arc(-r * 0.18, r * 0.12, r * 0.68, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = baseColor;
        ctx.globalAlpha = 0.26;
        ctx.lineWidth = 1.3;
        ctx.setLineDash([8, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.globalAlpha = 0.55;
        ctx.font = '700 9px "Courier New", "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('NEBEL // TARN', 0, -r + 14);
        ctx.restore();
      }
    }

    _drawBoostGates(ctx, gates, viewSide, bezelGap, timeSec) {
      const unitScale = this._getUnitScale();
      for (const gate of gates) {
        const pos = this.worldToScreen(gate.x, gate.y, viewSide, bezelGap);
        const r = Math.max(16, (gate.r || 0.085) * unitScale);
        if (!this.isScreenPointVisible(pos.x, pos.y, r + 30)) continue;

        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.strokeStyle = '#00f5d4';
        ctx.lineWidth = 2.2;
        ctx.save();
        ctx.rotate(timeSec * 2.2);
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#00f5d4';
        ctx.font = '700 9px "Courier New", "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BOOST', 0, 3);
        ctx.restore();
      }
    }

    _drawSectorBeacon(ctx, beacon, viewSide, bezelGap, timeSec) {
      if (!beacon) return;
      const unitScale = this._getUnitScale();
      const pos = this.worldToScreen(beacon.x, beacon.y, viewSide, bezelGap);
      const r = Math.max(24, (beacon.r || 0.2) * unitScale);
      if (!this.isScreenPointVisible(pos.x, pos.y, r + 40)) return;

      const ownerColor = beacon.owner === 'right'
        ? COLORS.right
        : beacon.owner === 'center'
          ? COLORS.center
          : beacon.owner === 'left'
            ? COLORS.left
            : COLORS.amber;

      ctx.save();
      ctx.translate(pos.x, pos.y);

      ctx.strokeStyle = ownerColor;
      ctx.globalAlpha = beacon.cooldown > 0 ? 0.25 : 0.45;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (beacon.progress > 0 && beacon.cooldown <= 0) {
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = ownerColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.92, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(beacon.progress, 0, 1));
        ctx.stroke();
      }

      const pulse = 0.78 + 0.22 * Math.sin(timeSec * 4.5);
      ctx.globalAlpha = beacon.cooldown > 0 ? 0.4 : pulse;
      ctx.strokeStyle = COLORS.amber;
      ctx.fillStyle = 'rgba(12, 16, 22, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const hx = Math.cos(a) * 14;
        const hy = Math.sin(a) * 14;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.globalAlpha = 0.85;
      ctx.fillStyle = ownerColor;
      ctx.font = '700 9px "Courier New", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(beacon.cooldown > 0 ? `BEACON ${Math.ceil(beacon.cooldown)}s` : 'SECTOR BEACON', 0, -r + 13);
      ctx.restore();
    }

    _drawBlackHoles(ctx, blackHoles, viewSide, bezelGap, timeSec) {
      const unitScale = this._getUnitScale();
      for (const bh of blackHoles) {
        const pos = this.worldToScreen(bh.x, bh.y, viewSide, bezelGap);
        const r = Math.max(24, (bh.r || 0.34) * unitScale);
        if (!this.isScreenPointVisible(pos.x, pos.y, r + 40)) continue;

        ctx.save();
        ctx.translate(pos.x, pos.y);

        ctx.strokeStyle = 'rgba(167, 139, 250, 0.32)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 8]);
        ctx.save();
        ctx.rotate(timeSec * 1.9);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate(-timeSec * 4.2);
        ctx.strokeStyle = '#f0c230';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#030407';
        ctx.strokeStyle = '#d946ef';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawBeams(ctx, beams, viewSide, bezelGap, timeSec) {
      const unitScale = this._getUnitScale();
      for (const b of beams) {
        const start = this.worldToScreen(b.x, b.y, viewSide, bezelGap);
        const ex = b.x + Math.cos(b.angle || 0) * 5.0;
        const ey = b.y + Math.sin(b.angle || 0) * 5.0;
        const end = this.worldToScreen(ex, ey, viewSide, bezelGap);
        const ownerColor = b.owner === 'right' ? COLORS.right : b.owner === 'center' ? COLORS.center : COLORS.left;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (b.state === 'charging') {
          ctx.strokeStyle = ownerColor;
          ctx.globalAlpha = 0.45 + 0.4 * Math.sin(timeSec * 28);
          ctx.lineWidth = 2;
          ctx.setLineDash([10, 8]);
          ctx.beginPath();
          ctx.moveTo(start.x, start.y);
          ctx.lineTo(end.x, end.y);
          ctx.stroke();
        } else {
          const beamW = Math.max(18, 0.068 * unitScale);
          ctx.strokeStyle = ownerColor;
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = beamW * 1.9;
          ctx.beginPath();
          ctx.moveTo(start.x, start.y);
          ctx.lineTo(end.x, end.y);
          ctx.stroke();

          ctx.strokeStyle = ownerColor;
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = beamW;
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = 1;
          ctx.lineWidth = beamW * 0.42;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawArenaBounds(ctx, state, viewSide, bezelGap) {
      const tl = this.worldToScreen(0, 0, viewSide, bezelGap);
      const br = this.worldToScreen(state.worldWidth, state.worldHeight, viewSide, bezelGap);
      ctx.save();
      ctx.strokeStyle = 'rgba(240, 194, 48, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      ctx.restore();
    }

    _drawObstacles(ctx, obstacles, viewSide, bezelGap) {
      const unitScale = this._getUnitScale();
      for (const ob of obstacles) {
        const pos = this.worldToScreen(ob.x, ob.y, viewSide, bezelGap);
        const r = ob.radius * unitScale;
        if (!this.isScreenPointVisible(pos.x, pos.y, r + 40)) continue;

        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(ob.angle || 0);

        if (this.asteroidSprite) {
          ctx.drawImage(this.asteroidSprite, -r * 1.08, -r * 1.08, r * 2.16, r * 2.16);
        }

        const hp = typeof ob.hp === 'number' ? ob.hp : 3;
        const maxHp = typeof ob.maxHp === 'number' ? ob.maxHp : 3;
        if (hp < maxHp) {
          ctx.strokeStyle = hp <= 1 ? '#ff6b35' : '#dfd8c3';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-r * 0.55, -r * 0.25);
          ctx.lineTo(0, r * 0.05);
          ctx.lineTo(r * 0.48, -r * 0.35);
          if (hp <= 1) {
            ctx.moveTo(0, r * 0.05);
            ctx.lineTo(-r * 0.15, r * 0.62);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawMines(ctx, mines, viewSide, bezelGap, timeSec) {
      const unitScale = this._getUnitScale();
      for (const m of mines) {
        const pos = this.worldToScreen(m.x, m.y, viewSide, bezelGap);
        if (!this.isScreenPointVisible(pos.x, pos.y)) continue;

        const r = Math.max(7, m.radius * unitScale);
        const ownerColor = m.owner === 'right' ? COLORS.right : m.owner === 'center' ? COLORS.center : COLORS.left;
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 8 + m.id);

        ctx.save();
        ctx.translate(pos.x, pos.y);
        if (m.armed) {
          ctx.strokeStyle = ownerColor;
          ctx.globalAlpha = 0.26 * pulse;
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, r * 3.4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#20242b';
        ctx.strokeStyle = m.armed ? ownerColor : '#7e858f';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = m.armed ? ownerColor : '#7e858f';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.28 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawExpansionAlert(ctx, state, timeSec) {
      const t = state.roundTime || 0;
      const triggerSec = state.expandTriggerSec || 15;
      let text = '';
      let color = COLORS.amber;
      if (state.gameMode !== 'classic' && !state.arenaExpanded && t >= triggerSec - 3 && t < triggerSec) {
        const rem = Math.ceil(triggerSec - t);
        text = `OPEN WORLD BREACH IN ${rem}s`;
        color = COLORS.left;
      } else if (state.arenaExpanded) {
        const startsImmediately = state.gameMode === 'open_world' || (state.screenCount === 3 && state.gameMode !== 'classic');
        const startT = startsImmediately ? 0 : triggerSec;
        if (t >= startT && t < startT + 3.5) {
          text = state.screenCount === 3
            ? '3P OPEN WORLD // SYMMETRISCHER DREIECKS-START'
            : 'OPEN WORLD AKTIV // PORTALE & ZERSTÖRBARE ASTEROIDEN';
          color = COLORS.amber;
        }
      }
      if (!text) return;

      const blink = 0.65 + 0.35 * Math.sin(timeSec * 12);
      ctx.save();
      ctx.globalAlpha = blink;
      ctx.font = '700 12px "Courier New", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      ctx.fillText(text, this.width * 0.5, 86);
      ctx.restore();
    }

    _drawMinimap(ctx, state, localSide) {
      const wW = state.worldWidth || 4.2;
      const wH = state.worldHeight || 2.4;
      const mapW = 176;
      const mapH = Math.round(mapW * (wH / wW));
      const mx = this.width - mapW - 18;
      const my = this.height - mapH - 18;

      ctx.save();
      ctx.fillStyle = 'rgba(6, 7, 10, 0.82)';
      ctx.strokeStyle = 'rgba(240, 194, 48, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(mx, my, mapW, mapH);
      ctx.strokeRect(mx, my, mapW, mapH);

      for (const nb of state.nebulaZones || []) {
        ctx.fillStyle = nb.kind === 'teal' ? 'rgba(0, 245, 212, 0.16)' : 'rgba(240, 194, 48, 0.16)';
        ctx.beginPath();
        ctx.arc(mx + (nb.x / wW) * mapW, my + (nb.y / wH) * mapH, (nb.r / wW) * mapW, 0, Math.PI * 2);
        ctx.fill();
      }

      const cam = this.lastCamera;
      if (cam) {
        ctx.strokeStyle = 'rgba(223, 216, 195, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(
          mx + (cam.camX / wW) * mapW,
          my + (cam.camY / wH) * mapH,
          (cam.viewW / wW) * mapW,
          (cam.viewH / wH) * mapH
        );
      }

      ctx.fillStyle = 'rgba(140, 134, 126, 0.6)';
      for (const ob of state.obstacles || []) {
        ctx.beginPath();
        ctx.arc(
          mx + (ob.x / wW) * mapW,
          my + (ob.y / wH) * mapH,
          Math.max(1.5, (ob.radius / wW) * mapW),
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      ctx.fillStyle = '#00f5d4';
      for (const gate of state.boostGates || []) {
        ctx.fillRect(mx + (gate.x / wW) * mapW - 2, my + (gate.y / wH) * mapH - 2, 4, 4);
      }

      if (state.sectorBeacon) {
        const b = state.sectorBeacon;
        const bx = mx + (b.x / wW) * mapW;
        const by = my + (b.y / wH) * mapH;
        ctx.strokeStyle = b.owner === 'right' ? COLORS.right : b.owner === 'center' ? COLORS.center : b.owner === 'left' ? COLORS.left : COLORS.amber;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(bx, by - 4);
        ctx.lineTo(bx + 4, by);
        ctx.lineTo(bx, by + 4);
        ctx.lineTo(bx - 4, by);
        ctx.closePath();
        ctx.stroke();
      }

      ctx.fillStyle = '#5cc8ff';
      for (const pu of state.powerups || []) {
        ctx.fillRect(mx + (pu.x / wW) * mapW - 1.5, my + (pu.y / wH) * mapH - 1.5, 3, 3);
      }

      const portals = state.portals || [];
      if (portals.length >= 2) {
        ctx.strokeStyle = 'rgba(217, 70, 239, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mx + (portals[0].x / wW) * mapW, my + (portals[0].y / wH) * mapH);
        ctx.lineTo(mx + (portals[1].x / wW) * mapW, my + (portals[1].y / wH) * mapH);
        ctx.stroke();
      }
      ctx.strokeStyle = COLORS.wormhole;
      ctx.lineWidth = 1.4;
      for (const pt of portals) {
        ctx.beginPath();
        ctx.arc(mx + (pt.x / wW) * mapW, my + (pt.y / wH) * mapH, 3.2, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const bh of state.blackHoles || []) {
        ctx.strokeStyle = '#a78bfa';
        ctx.fillStyle = '#050508';
        ctx.beginPath();
        ctx.arc(mx + (bh.x / wW) * mapW, my + (bh.y / wH) * mapH, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      for (const tr of state.turrets || []) {
        ctx.fillStyle = tr.owner === 'right' ? COLORS.right : tr.owner === 'center' ? COLORS.center : COLORS.left;
        ctx.fillRect(mx + (tr.x / wW) * mapW - 1.2, my + (tr.y / wH) * mapH - 1.2, 2.4, 2.4);
      }

      for (const s of state.activeSides || ['left', 'right']) {
        const p = state.players && state.players[s];
        if (!p || !p.alive) continue;
        if (s !== localSide && (p.cloak > 0 || p.inNebula)) continue;
        ctx.fillStyle = s === 'right' ? COLORS.right : s === 'center' ? COLORS.center : COLORS.left;
        const px = mx + (p.x / wW) * mapW;
        const py = my + (p.y / wH) * mapH;
        ctx.beginPath();
        ctx.arc(px, py, s === localSide ? 3.5 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(240, 194, 48, 0.72)';
      ctx.font = '700 8px "Courier New", "Consolas", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('SECTOR RADAR', mx + 4, my + 9);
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

      const sectorLabel = cameraSide === 'right' ? 'PC 2 SEKTOR' : cameraSide === 'center' ? 'PC 3 SEKTOR' : 'PC 1 SEKTOR';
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
