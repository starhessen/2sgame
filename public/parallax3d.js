import * as THREE from '/vendor/three/three.module.js';

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createStarLayer(rand, count, xSpread, ySpread, zMin, zMax, size, baseColor) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color(0xf4ecd8), // warm ivory
    new THREE.Color(0xe8be78), // vintage amber
    new THREE.Color(0x9db8d4), // cool steel blue
    new THREE.Color(baseColor)
  ];

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    positions[i3] = (rand() - 0.5) * xSpread;
    positions[i3 + 1] = (rand() - 0.5) * ySpread;
    positions[i3 + 2] = zMin + rand() * (zMax - zMin);

    const c = palette[Math.floor(rand() * palette.length)];
    const brightness = 0.55 + rand() * 0.45;
    colors[i3] = c.r * brightness;
    colors[i3 + 1] = c.g * brightness;
    colors[i3 + 2] = c.b * brightness;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    sizeAttenuation: true,
    depthWrite: false
  });

  return new THREE.Points(geo, mat);
}

function buildRingedPlanet() {
  const group = new THREE.Group();
  group.position.set(16, 13, -135);

  const planetGeo = new THREE.IcosahedronGeometry(14.5, 2);
  const planetMat = new THREE.MeshStandardMaterial({
    color: 0xa6623a,
    roughness: 0.92,
    metalness: 0.06,
    flatShading: true
  });
  const planet = new THREE.Mesh(planetGeo, planetMat);
  group.add(planet);

  const ringGeo = new THREE.RingGeometry(19.5, 29.5, 44);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xc2ab88,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.34
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI * 0.38;
  ring.rotation.y = -0.22;
  group.add(ring);

  const innerRingGeo = new THREE.RingGeometry(17.2, 18.7, 40);
  const innerRingMat = new THREE.MeshBasicMaterial({
    color: 0x7a6953,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.25
  });
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.rotation.copy(ring.rotation);
  group.add(innerRing);

  const moonGeo = new THREE.IcosahedronGeometry(2.6, 1);
  const moonMat = new THREE.MeshStandardMaterial({
    color: 0x868a91,
    roughness: 0.95,
    metalness: 0.05,
    flatShading: true
  });
  const moon = new THREE.Mesh(moonGeo, moonMat);
  moon.position.set(-24, 9, 12);
  group.add(moon);

  return { group, planet, moon };
}

function buildRebelBlockadeRunner() {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0a6,
    roughness: 0.85,
    metalness: 0.18,
    flatShading: true
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0x8f3424,
    roughness: 0.82,
    metalness: 0.15,
    flatShading: true
  });

  // Main cylindrical spine
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 13, 8), hullMat);
  spine.rotation.z = Math.PI / 2;
  ship.add(spine);

  // Hammerhead bow
  const bow = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.7, 4.4), hullMat);
  bow.position.set(7.4, 0, 0);
  ship.add(bow);

  const bowBand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.85, 4.55), stripeMat);
  bowBand.position.set(6.4, 0, 0);
  ship.add(bowBand);

  // Rear engine block
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.6, 5.2), hullMat);
  engineBlock.position.set(-7.1, 0, 0);
  ship.add(engineBlock);

  const engineGlowGeo = new THREE.BoxGeometry(0.4, 0.7, 0.7);
  const engineGlowMat = new THREE.MeshBasicMaterial({ color: 0xffa64d });
  for (let r = -1; r <= 1; r += 2) {
    for (let c = -1; c <= 1; c += 1) {
      const glow = new THREE.Mesh(engineGlowGeo, engineGlowMat);
      glow.position.set(-9.0, r * 0.9, c * 1.4);
      ship.add(glow);
    }
  }

  ship.position.set(-44, 15, -102);
  ship.rotation.set(0.18, 0.35, -0.08);
  return ship;
}

function buildImperialStarDestroyer() {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x7e8792,
    roughness: 0.84,
    metalness: 0.24,
    flatShading: true
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x3b424c,
    roughness: 0.9,
    metalness: 0.2,
    flatShading: true
  });

  // Main wedge hull
  const wedgeGeo = new THREE.ConeGeometry(8.5, 22, 4);
  wedgeGeo.rotateY(Math.PI / 4);
  wedgeGeo.rotateZ(Math.PI / 2);
  wedgeGeo.scale(1, 0.24, 0.75);
  const wedge = new THREE.Mesh(wedgeGeo, hullMat);
  ship.add(wedge);

  // Superstructure deck & bridge tower
  const deck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.3, 4.4), darkMat);
  deck.position.set(4.5, 1.3, 0);
  ship.add(deck);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 1.8), hullMat);
  neck.position.set(6.4, 2.5, 0);
  ship.add(neck);

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 4.2), hullMat);
  bridge.position.set(6.5, 3.7, 0);
  ship.add(bridge);

  // Subtle pale-blue sublight ion vents
  const ionMat = new THREE.MeshBasicMaterial({ color: 0x7ec4ff });
  for (let i = -1; i <= 1; i += 1) {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.4, 8), ionMat);
    vent.rotation.z = Math.PI / 2;
    vent.position.set(11.1, 0.1, i * 2.1);
    ship.add(vent);
  }

  ship.position.set(46, -11, -108);
  ship.rotation.set(0.22, -0.45, 0.11);
  return ship;
}

function buildAsteroids(rand, count) {
  const asteroids = [];
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x6c655c,
    roughness: 0.96,
    metalness: 0.06,
    flatShading: true
  });
  const altMat = new THREE.MeshStandardMaterial({
    color: 0x565960,
    roughness: 0.94,
    metalness: 0.08,
    flatShading: true
  });

  for (let i = 0; i < count; i += 1) {
    const radius = 0.55 + rand() * 1.45;
    const geo = new THREE.IcosahedronGeometry(radius, 0);
    const pos = geo.attributes.position;
    for (let v = 0; v < pos.count; v += 1) {
      const n = 0.76 + rand() * 0.48;
      pos.setXYZ(v, pos.getX(v) * n, pos.getY(v) * n, pos.getZ(v) * n);
    }
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, i % 2 === 0 ? baseMat : altMat);
    const baseX = (rand() - 0.5) * 145;
    const baseY = (rand() - 0.5) * 62;
    const baseZ = -78 + rand() * 54; // -78 to -24

    mesh.position.set(baseX, baseY, baseZ);
    mesh.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);

    asteroids.push({
      mesh,
      baseX,
      baseY,
      baseZ,
      rotX: (rand() - 0.5) * 0.25,
      rotY: (rand() - 0.5) * 0.28,
      driftPhase: rand() * Math.PI * 2,
      driftAmp: 0.35 + rand() * 0.85
    });
  }

  return asteroids;
}

function createParallaxController() {
  const canvas = document.getElementById('bg-3d-canvas');
  if (!canvas) {
    return { update() {}, resize() {}, recoil() {} };
  }

  let renderer;
  let scene;
  let camera;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.setClearColor(0x06070a, 1);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x06070a, 0.0032);

    camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.5,
      400
    );
    camera.position.set(-15, 0, 20);
  } catch (err) {
    console.warn('SpaceParallax WebGL disabled:', err);
    return { update() {}, resize() {}, recoil() {} };
  }

  const rand = mulberry32(1977);

  // Subtle retro sci-fi three-point lighting
  const ambient = new THREE.AmbientLight(0x283244, 0.85);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xffebd1, 1.75);
  keyLight.position.set(40, 26, 35);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x5278a8, 0.7);
  rimLight.position.set(-45, -20, -10);
  scene.add(rimLight);

  // 3 parallax star layers across full dual-screen vista
  const farStars = createStarLayer(rand, 950, 280, 140, -185, -115, 0.72, 0xf4ecd8);
  const midStars = createStarLayer(rand, 520, 220, 110, -95, -45, 0.62, 0xe8be78);
  const nearDust = createStarLayer(rand, 220, 150, 75, -22, -7, 0.38, 0x9db8d4);
  scene.add(farStars, midStars, nearDust);

  const { group: planetGroup, planet, moon } = buildRingedPlanet();
  scene.add(planetGroup);

  const rebelShip = buildRebelBlockadeRunner();
  const imperialShip = buildImperialStarDestroyer();
  scene.add(rebelShip, imperialShip);

  const asteroids = buildAsteroids(rand, 28);
  for (const a of asteroids) {
    scene.add(a.mesh);
  }

  // Smooth camera & impulse state
  let smoothX = -15;
  let smoothY = 0;
  let smoothRoll = 0;
  let smoothPitch = 0;
  let smoothYaw = 0;
  let smoothFov = 52;
  let recoilAmount = 0;
  let externalDriveActive = false;
  let lastIdleAt = performance.now();

  function resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function recoil(strength = 0.7) {
    recoilAmount = clamp(recoilAmount + strength, 0, 2.2);
  }

  function stepScene(state, dt, viewSide, nowMs) {
    const side = viewSide === 'right' ? 'right' : 'left';
    const gap = state && typeof state.bezelGap === 'number' ? state.bezelGap : 0.06;
    const tSec = nowMs * 0.001;

    // Cross-screen seamless framing: PC 1 views left half, PC 2 views right half
    const baseCamX = side === 'left' ? -15 - gap * 12 : 15 + gap * 12;

    let normX = 0;
    let normY = 0;
    let velX = 0;
    let velY = 0;
    let isDashing = false;

    const localPlayer = state && state.players ? state.players[side] : null;
    if (localPlayer && state.phase === 'playing') {
      const localScreenX = side === 'left'
        ? localPlayer.x
        : localPlayer.x - (1.0 + gap);
      normX = clamp(localScreenX - 0.5, -0.5, 0.5);
      normY = clamp(localPlayer.y - 0.5, -0.5, 0.5);
      velX = clamp(localPlayer.vx || 0, -2, 2);
      velY = clamp(localPlayer.vy || 0, -2, 2);
      isDashing = Boolean(localPlayer.dashActive);
    } else {
      normX = Math.sin(tSec * 0.22) * 0.16;
      normY = Math.cos(tSec * 0.17) * 0.12;
    }

    recoilAmount = Math.max(0, recoilAmount - dt * 4.5);
    const jx = recoilAmount > 0 ? Math.sin(tSec * 67) * recoilAmount * 0.35 : 0;
    const jy = recoilAmount > 0 ? Math.cos(tSec * 53) * recoilAmount * 0.25 : 0;

    const targetX = baseCamX + normX * 5.2 + velX * 0.65 + jx;
    const targetY = -normY * 3.8 - velY * 0.4 + jy;
    const targetRoll = clamp(-velY * 0.016 - velX * 0.01, -0.045, 0.045);
    const targetPitch = clamp(normY * 0.045, -0.04, 0.04);
    const targetYaw = clamp(-normX * 0.055, -0.05, 0.05);
    const targetFov = isDashing ? 56 : 52;

    const lerpFactor = clamp(dt * 7.5, 0.02, 0.35);
    smoothX += (targetX - smoothX) * lerpFactor;
    smoothY += (targetY - smoothY) * lerpFactor;
    smoothRoll += (targetRoll - smoothRoll) * lerpFactor;
    smoothPitch += (targetPitch - smoothPitch) * lerpFactor;
    smoothYaw += (targetYaw - smoothYaw) * lerpFactor;
    smoothFov += (targetFov - smoothFov) * clamp(dt * 10, 0.05, 0.45);

    camera.position.set(smoothX, smoothY, 20);
    camera.rotation.set(smoothPitch, smoothYaw, smoothRoll);
    if (Math.abs(camera.fov - smoothFov) > 0.01) {
      camera.fov = smoothFov;
      camera.updateProjectionMatrix();
    }

    // Slow celestial drift & asteroid belt tumbling
    planet.rotation.y += dt * 0.025;
    moon.position.x = -24 + Math.sin(tSec * 0.12) * 3.5;
    moon.position.z = 12 + Math.cos(tSec * 0.12) * 2.5;

    rebelShip.position.x = -44 + Math.sin(tSec * 0.09) * 2.4;
    rebelShip.position.y = 15 + Math.cos(tSec * 0.14) * 0.7;

    imperialShip.position.x = 46 - Math.sin(tSec * 0.08) * 2.2;
    imperialShip.position.y = -11 + Math.sin(tSec * 0.12) * 0.6;

    nearDust.position.z = (tSec * 1.4) % 10;

    for (const a of asteroids) {
      a.mesh.rotation.x += a.rotX * dt;
      a.mesh.rotation.y += a.rotY * dt;
      a.mesh.position.y = a.baseY + Math.sin(tSec * 0.35 + a.driftPhase) * a.driftAmp;
    }

    renderer.render(scene, camera);
  }

  function update(state, dt, viewSide, nowMs) {
    externalDriveActive = true;
    stepScene(state, clamp(dt || 0.016, 0.001, 0.05), viewSide, nowMs || performance.now());
  }

  function idleLoop(nowMs) {
    if (externalDriveActive) return;
    const dt = clamp((nowMs - lastIdleAt) / 1000, 0.001, 0.05);
    lastIdleAt = nowMs;
    stepScene(null, dt, 'left', nowMs);
    requestAnimationFrame(idleLoop);
  }

  requestAnimationFrame(idleLoop);

  return { update, resize, recoil };
}

window.SpaceParallax = createParallaxController();
