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

function createRadialGlowTexture(size, stops) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createStarTexture() {
  return createRadialGlowTexture(64, [
    [0.0, 'rgba(255, 255, 255, 1.0)'],
    [0.16, 'rgba(255, 252, 245, 0.92)'],
    [0.4, 'rgba(220, 232, 255, 0.34)'],
    [0.72, 'rgba(180, 205, 255, 0.08)'],
    [1.0, 'rgba(0, 0, 0, 0.0)']
  ]);
}

function createMilkyWayTexture(rand) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#05070b';
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal galactic dust & star-cloud band
  ctx.save();
  ctx.translate(w * 0.5, h * 0.52);
  ctx.rotate(-0.18);

  const bandGrad = ctx.createLinearGradient(0, -80, 0, 80);
  bandGrad.addColorStop(0.0, 'rgba(10, 14, 24, 0)');
  bandGrad.addColorStop(0.32, 'rgba(32, 42, 62, 0.28)');
  bandGrad.addColorStop(0.5, 'rgba(66, 58, 48, 0.32)');
  bandGrad.addColorStop(0.68, 'rgba(28, 38, 56, 0.25)');
  bandGrad.addColorStop(1.0, 'rgba(10, 14, 24, 0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(-w, -90, w * 2, 180);

  // Faint sepia & cool slate dust clouds
  for (let i = 0; i < 42; i += 1) {
    const cx = (rand() - 0.5) * w * 1.1;
    const cy = (rand() - 0.5) * 75;
    const rad = 28 + rand() * 72;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    if (i % 3 === 0) {
      g.addColorStop(0, 'rgba(92, 74, 54, 0.14)');
    } else {
      g.addColorStop(0, 'rgba(46, 62, 88, 0.16)');
    }
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark cosmic dust absorption rift along center
  for (let i = 0; i < 24; i += 1) {
    const cx = (rand() - 0.5) * w;
    const cy = (rand() - 0.5) * 26;
    const rad = 14 + rand() * 34;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(4, 5, 9, 0.55)');
    g.addColorStop(1, 'rgba(4, 5, 9, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine unresolved background star dust
  for (let i = 0; i < 650; i += 1) {
    const sx = (rand() - 0.5) * w * 1.15;
    const sy = (rand() - 0.5) * h * 0.95;
    const a = 0.08 + rand() * 0.28;
    ctx.fillStyle = rand() > 0.4 ? `rgba(225, 220, 206, ${a})` : `rgba(175, 198, 232, ${a})`;
    ctx.fillRect(sx, sy, 1.1, 1.1);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGasGiantTexture(rand) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Atmospheric base gradient (rust, ochre, warm cream, dark umber)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#4f3a2e');
  bg.addColorStop(0.16, '#87573b');
  bg.addColorStop(0.28, '#c59c72');
  bg.addColorStop(0.42, '#9e623f');
  bg.addColorStop(0.54, '#d9bf9a');
  bg.addColorStop(0.68, '#a66844');
  bg.addColorStop(0.84, '#6e4532');
  bg.addColorStop(1.0, '#3e2d24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Horizontal turbulent cloud bands
  const bandPalette = [
    'rgba(225, 202, 168, 0.24)',
    'rgba(148, 86, 52, 0.28)',
    'rgba(84, 52, 38, 0.25)',
    'rgba(198, 152, 108, 0.2)'
  ];
  for (let i = 0; i < 65; i += 1) {
    const y = rand() * h;
    const bandH = 2 + rand() * 9;
    ctx.fillStyle = bandPalette[Math.floor(rand() * bandPalette.length)];
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) {
      const wave = Math.sin((x / w) * Math.PI * 4 + i) * (1.2 + rand() * 2.5);
      ctx.lineTo(x, y + wave);
    }
    for (let x = w; x >= 0; x -= 32) {
      const wave = Math.sin((x / w) * Math.PI * 4 + i + 0.5) * 2;
      ctx.lineTo(x, y + bandH + wave);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Subtle anticyclonic storm ovals
  for (let i = 0; i < 6; i += 1) {
    const sx = 40 + rand() * (w - 80);
    const sy = 50 + rand() * (h - 100);
    const rx = 14 + rand() * 22;
    const ry = 5 + rand() * 7;
    const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, rx);
    g.addColorStop(0, 'rgba(218, 168, 122, 0.52)');
    g.addColorStop(0.65, 'rgba(156, 86, 52, 0.32)');
    g.addColorStop(1, 'rgba(156, 86, 52, 0)');
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRingTexture(rand) {
  const w = 256;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, w, h);

  // Radial profile along U (0 = inner edge, 1 = outer edge)
  for (let x = 0; x < w; x += 1) {
    const u = x / (w - 1);
    const fadeEdges = Math.sin(u * Math.PI);
    const cassiniGap = u > 0.58 && u < 0.65 ? 0.08 : 1.0;
    const fineWaves = 0.55 + 0.45 * Math.sin(u * 95 + rand() * 0.4);
    const alpha = clamp(fadeEdges * cassiniGap * fineWaves * 0.65, 0, 0.72);
    const tone = Math.round(175 + 45 * Math.sin(u * 38));
    const warm = Math.round(tone * 0.9);
    const blue = Math.round(tone * 0.74);
    ctx.fillStyle = `rgba(${tone}, ${warm}, ${blue}, ${alpha.toFixed(3)})`;
    ctx.fillRect(x, 0, 1, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonTexture(rand) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#7b7e84';
  ctx.fillRect(0, 0, size, size);

  // Dark lunar maria patches
  for (let i = 0; i < 14; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 44;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(68, 71, 78, 0.5)');
    g.addColorStop(1, 'rgba(68, 71, 78, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Impact craters with sunlit rim + dark interior shadow
  for (let i = 0; i < 64; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2.5 + rand() * 11;
    ctx.fillStyle = 'rgba(46, 48, 54, 0.55)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(182, 186, 194, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x - 0.8, y - 0.8, r, -Math.PI * 0.85, Math.PI * 0.15);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsteroidRockTexture(rand) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#5e5851';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 110; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 14;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(38, 35, 32, 0.42)' : 'rgba(128, 120, 110, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHullPlatingTexture(rand) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#8b929c';
  ctx.fillRect(0, 0, size, size);

  // Armor plating blocks
  for (let y = 0; y < size; y += 32) {
    for (let x = 0; x < size; x += 32) {
      const shade = 115 + Math.floor(rand() * 44);
      ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 9})`;
      ctx.fillRect(x + 1, y + 1, 30, 30);

      ctx.strokeStyle = 'rgba(28, 32, 38, 0.72)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, 31, 31);

      // Sub-panels
      if (rand() > 0.35) {
        ctx.fillStyle = 'rgba(40, 46, 55, 0.25)';
        ctx.fillRect(x + 4, y + 4, 14, 10);
      }

      // Tiny lit hull/bridge windows
      if (rand() > 0.78) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 224, 168, 0.8)' : 'rgba(182, 225, 255, 0.75)';
        ctx.fillRect(x + 6 + Math.floor(rand() * 14), y + 18, 3, 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarLayer(rand, count, xSpread, ySpread, zMin, zMax, size, starTex, baseColor) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color(0xfff6e8), // warm ivory
    new THREE.Color(0xffd79e), // K-star gold
    new THREE.Color(0xb8d4ff), // B-star blue-white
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
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    depthWrite: false
  });

  return new THREE.Points(geo, mat);
}

function buildRingedPlanet(rand) {
  const group = new THREE.Group();
  group.position.set(16, 13, -135);

  const planetTex = createGasGiantTexture(rand);
  const planetGeo = new THREE.SphereGeometry(15.5, 22, 16);
  const planetMat = new THREE.MeshLambertMaterial({
    map: planetTex
  });
  const planet = new THREE.Mesh(planetGeo, planetMat);
  planet.rotation.z = 0.22;
  group.add(planet);

  // Subtle sunlit atmospheric limb halo
  const limbTex = createRadialGlowTexture(128, [
    [0.58, 'rgba(0, 0, 0, 0)'],
    [0.74, 'rgba(215, 165, 120, 0.22)'],
    [0.88, 'rgba(130, 170, 225, 0.14)'],
    [1.0, 'rgba(0, 0, 0, 0)']
  ]);
  const limbSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: limbTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  limbSprite.scale.set(39, 39, 1);
  limbSprite.position.set(1.2, 0.8, -1);
  group.add(limbSprite);

  // Radial multi-band planetary ring
  const innerR = 19.5;
  const outerR = 31.5;
  const ringGeo = new THREE.RingGeometry(innerR, outerR, 64, 1);
  const posAttr = ringGeo.attributes.position;
  const uvAttr = ringGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i += 1) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const dist = Math.hypot(vx, vy);
    const u = clamp((dist - innerR) / (outerR - innerR), 0, 1);
    uvAttr.setXY(i, u, 0.5);
  }
  uvAttr.needsUpdate = true;

  const ringMat = new THREE.MeshBasicMaterial({
    map: createRingTexture(rand),
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI * 0.39;
  ring.rotation.y = -0.22;
  group.add(ring);

  // Cratered lunar regolith moon
  const moonGeo = new THREE.SphereGeometry(2.9, 14, 10);
  const moonMat = new THREE.MeshLambertMaterial({
    map: createMoonTexture(rand)
  });
  const moon = new THREE.Mesh(moonGeo, moonMat);
  moon.position.set(-24, 9, 12);
  group.add(moon);

  return { group, planet, moon };
}

function buildRebelBlockadeRunner(hullTex, warmGlowTex) {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshLambertMaterial({
    map: hullTex,
    color: 0xb6bac0
  });
  const stripeMat = new THREE.MeshLambertMaterial({
    map: hullTex,
    color: 0xa23c2a
  });

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 13, 14), hullMat);
  spine.rotation.z = Math.PI / 2;
  ship.add(spine);

  const bow = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.7, 4.4), hullMat);
  bow.position.set(7.4, 0, 0);
  ship.add(bow);

  const bowBand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.85, 4.55), stripeMat);
  bowBand.position.set(6.4, 0, 0);
  ship.add(bowBand);

  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.6, 5.2), hullMat);
  engineBlock.position.set(-7.1, 0, 0);
  ship.add(engineBlock);

  for (let r = -1; r <= 1; r += 2) {
    for (let c = -1; c <= 1; c += 1) {
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: warmGlowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      glow.position.set(-9.1, r * 0.9, c * 1.4);
      glow.scale.set(2.4, 2.4, 1);
      ship.add(glow);
    }
  }

  ship.position.set(-44, 15, -102);
  ship.rotation.set(0.18, 0.35, -0.08);
  return ship;
}

function buildImperialStarDestroyer(hullTex, ionGlowTex) {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshLambertMaterial({
    map: hullTex,
    color: 0x9aa4b0
  });
  const darkMat = new THREE.MeshLambertMaterial({
    map: hullTex,
    color: 0x4e5764
  });

  const wedgeGeo = new THREE.ConeGeometry(8.5, 22, 4);
  wedgeGeo.rotateY(Math.PI / 4);
  wedgeGeo.rotateZ(Math.PI / 2);
  wedgeGeo.scale(1, 0.24, 0.75);
  const wedge = new THREE.Mesh(wedgeGeo, hullMat);
  ship.add(wedge);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.3, 4.4), darkMat);
  deck.position.set(4.5, 1.3, 0);
  ship.add(deck);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 1.8), hullMat);
  neck.position.set(6.4, 2.5, 0);
  ship.add(neck);

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 4.2), hullMat);
  bridge.position.set(6.5, 3.7, 0);
  ship.add(bridge);

  for (let i = -1; i <= 1; i += 1) {
    const vent = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: ionGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    vent.position.set(11.3, 0.1, i * 2.1);
    vent.scale.set(2.5, 2.5, 1);
    ship.add(vent);
  }

  ship.position.set(46, -11, -108);
  ship.rotation.set(0.22, -0.45, 0.11);
  return ship;
}

function buildAsteroids(rand, count) {
  const asteroids = [];
  const rockTex = createAsteroidRockTexture(rand);
  const baseMat = new THREE.MeshLambertMaterial({
    map: rockTex,
    color: 0x8d857b
  });
  const altMat = new THREE.MeshLambertMaterial({
    map: rockTex,
    color: 0x737880
  });

  for (let i = 0; i < count; i += 1) {
    const radius = 0.6 + rand() * 1.45;
    const geo = new THREE.IcosahedronGeometry(radius, 1);
    const pos = geo.attributes.position;

    // Coherent directional rock deformation so shared vertices stay welded smoothly
    const sx = 0.78 + rand() * 0.45;
    const sy = 0.72 + rand() * 0.48;
    const sz = 0.78 + rand() * 0.45;
    const p1 = rand() * 6.28;
    const p2 = rand() * 6.28;

    for (let v = 0; v < pos.count; v += 1) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      const len = Math.hypot(vx, vy, vz) || 1;
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;
      const disp =
        1 +
        0.16 * Math.sin(nx * 3.1 + p1) * Math.cos(ny * 2.7 + p2) +
        0.09 * Math.sin(nz * 4.9 + p2);
      pos.setXYZ(v, vx * sx * disp, vy * sy * disp, vz * sz * disp);
    }
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, i % 2 === 0 ? baseMat : altMat);
    const baseX = (rand() - 0.5) * 145;
    const baseY = (rand() - 0.5) * 62;
    const baseZ = -78 + rand() * 54;

    mesh.position.set(baseX, baseY, baseZ);
    mesh.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);

    asteroids.push({
      mesh,
      baseX,
      baseY,
      baseZ,
      rotX: (rand() - 0.5) * 0.24,
      rotY: (rand() - 0.5) * 0.26,
      driftPhase: rand() * Math.PI * 2,
      driftAmp: 0.35 + rand() * 0.85
    });
  }

  return asteroids;
}

function buildOrbitalStation(hullTex, greenGlowTex) {
  const station = new THREE.Group();
  const hullMat = new THREE.MeshLambertMaterial({
    map: hullTex,
    color: 0x7f8896
  });
  const trenchMat = new THREE.MeshLambertMaterial({
    map: hullTex,
    color: 0x383f4a
  });

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(9.6, 20, 14), hullMat);
  station.add(sphere);

  const equatorialTrench = new THREE.Mesh(new THREE.TorusGeometry(9.62, 0.36, 8, 32), trenchMat);
  equatorialTrench.rotation.x = Math.PI * 0.5;
  station.add(equatorialTrench);

  const dish = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 1.4, 1.1, 16), trenchMat);
  dish.rotation.x = Math.PI * 0.5;
  dish.rotation.z = -0.3;
  dish.position.set(3.2, 3.6, 7.6);
  station.add(dish);

  const reactorGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: greenGlowTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  reactorGlow.position.set(3.4, 3.8, 8.6);
  reactorGlow.scale.set(5.4, 5.4, 1);
  station.add(reactorGlow);

  station.position.set(-34, 21, -162);
  station.rotation.set(0.16, 0.42, -0.06);
  return { station, reactorGlow };
}

function buildFighterSquadron(hullTex, glowTex, isImperial) {
  const squad = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({
    map: hullTex,
    color: isImperial ? 0x6f7885 : 0xb8b2a6
  });
  const panelMat = new THREE.MeshLambertMaterial({
    color: isImperial ? 0x202630 : 0x8d3428
  });

  const offsets = [
    [0, 0, 0],
    [-2.4, 0.9, -1.5],
    [-2.4, -0.9, 1.5]
  ];

  for (const [ox, oy, oz] of offsets) {
    const fighter = new THREE.Group();
    if (isImperial) {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), bodyMat);
      fighter.add(pod);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 1.1), panelMat);
      wingL.position.z = -0.75;
      fighter.add(wingL);
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 1.1), panelMat);
      wingR.position.z = 0.75;
      fighter.add(wingR);
    } else {
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.9, 6), bodyMat);
      nose.rotation.z = -Math.PI / 2;
      fighter.add(nose);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 1.95), panelMat);
      wing.position.set(-0.35, 0, 0);
      fighter.add(wing);
    }
    const engine = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    engine.position.set(isImperial ? 0.65 : -1.0, 0, 0);
    engine.scale.set(1.15, 1.15, 1);
    fighter.add(engine);

    fighter.position.set(ox, oy, oz);
    squad.add(fighter);
  }
  return squad;
}

function buildRelaySatellite(hullTex, warmGlowTex) {
  const sat = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ map: hullTex, color: 0x8b95a2 });
  const solarMat = new THREE.MeshLambertMaterial({ color: 0x2a4168 });

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.1, 8), mat);
  sat.add(core);

  const dish = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.55, 10, 1, true), mat);
  dish.position.set(0, 1.35, 0);
  dish.rotation.x = Math.PI;
  sat.add(dish);

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 1.1), solarMat);
  wingL.position.set(-2.5, 0, 0);
  sat.add(wingL);
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 1.1), solarMat);
  wingR.position.set(2.5, 0, 0);
  sat.add(wingR);

  const beacon = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: warmGlowTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  beacon.position.set(0, 1.75, 0);
  beacon.scale.set(1.8, 1.8, 1);
  sat.add(beacon);

  sat.position.set(28, -17, -56);
  sat.rotation.set(0.35, -0.4, 0.25);
  return { sat, beacon };
}

function buildInstancedAsteroidBelt(rand) {
  const count = 22;
  const rockTex = createAsteroidRockTexture(rand);
  const geo = new THREE.DodecahedronGeometry(0.85, 0);
  const mat = new THREE.MeshLambertMaterial({
    map: rockTex,
    color: 0x7e7870
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const px = -72 + t * 144 + (rand() - 0.5) * 8;
    const py = Math.sin(t * Math.PI * 1.4 - 0.5) * 20 + (rand() - 0.5) * 6;
    const pz = -138 + rand() * 30;
    const sc = 0.65 + rand() * 1.25;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(sc * (0.8 + rand() * 0.4), sc * (0.8 + rand() * 0.4), sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

function createParallaxController() {
  const canvas = document.getElementById('bg-3d-canvas');
  if (!canvas) {
    return { update() {}, resize() {}, recoil() {}, flash() {} };
  }

  let renderer;
  let scene;
  let camera;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 0.65));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.setClearColor(0x04060a, 1);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x04060a, 0.0024);

    camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.5,
      420
    );
    camera.position.set(-15, 0, 20);
  } catch (err) {
    console.warn('SpaceParallax WebGL disabled:', err);
    return { update() {}, resize() {}, recoil() {}, flash() {} };
  }

  const rand = mulberry32(1977);

  // Studio-realistic solar key + faint blue cosmic rim lighting
  const ambient = new THREE.AmbientLight(0x1f2836, 0.72);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.05);
  keyLight.position.set(48, 30, 38);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x4c73a8, 0.68);
  rimLight.position.set(-45, -22, -12);
  scene.add(rimLight);

  const flashLight = new THREE.PointLight(0xff8833, 0, 260, 1.2);
  flashLight.position.set(0, 0, -35);
  scene.add(flashLight);

  // Far Milky Way / cosmic dust plane
  const nebulaMat = new THREE.MeshBasicMaterial({
    map: createMilkyWayTexture(rand),
    depthWrite: false
  });
  const nebulaPlane = new THREE.Mesh(new THREE.PlaneGeometry(460, 230), nebulaMat);
  nebulaPlane.position.set(0, 0, -215);
  scene.add(nebulaPlane);

  // Distant solar corona aligned with keyLight
  const sunTex = createRadialGlowTexture(128, [
    [0.0, 'rgba(255, 252, 240, 1.0)'],
    [0.14, 'rgba(255, 234, 185, 0.85)'],
    [0.36, 'rgba(235, 175, 110, 0.28)'],
    [0.7, 'rgba(140, 110, 90, 0.06)'],
    [1.0, 'rgba(0, 0, 0, 0)']
  ]);
  const sunSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: sunTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  sunSprite.position.set(66, 38, -195);
  sunSprite.scale.set(28, 28, 1);
  scene.add(sunSprite);

  // Optical circular stars across 3 parallax layers (optimized counts)
  const starTex = createStarTexture();
  const farStars = createStarLayer(rand, 360, 280, 140, -185, -115, 1.35, starTex, 0xf8f1e0);
  const midStars = createStarLayer(rand, 180, 220, 110, -95, -45, 1.1, starTex, 0xe8be78);
  const nearDust = createStarLayer(rand, 65, 150, 75, -22, -7, 0.7, starTex, 0x9db8d4);
  scene.add(farStars, midStars, nearDust);

  const { group: planetGroup, planet, moon } = buildRingedPlanet(rand);
  scene.add(planetGroup);

  const hullTex = createHullPlatingTexture(rand);
  const warmGlowTex = createRadialGlowTexture(64, [
    [0.0, 'rgba(255, 245, 215, 1.0)'],
    [0.32, 'rgba(255, 166, 77, 0.85)'],
    [0.7, 'rgba(255, 110, 30, 0.24)'],
    [1.0, 'rgba(0, 0, 0, 0)']
  ]);
  const ionGlowTex = createRadialGlowTexture(64, [
    [0.0, 'rgba(238, 250, 255, 1.0)'],
    [0.32, 'rgba(126, 196, 255, 0.85)'],
    [0.7, 'rgba(70, 140, 230, 0.24)'],
    [1.0, 'rgba(0, 0, 0, 0)']
  ]);

  const greenGlowTex = createRadialGlowTexture(64, [
    [0.0, 'rgba(215, 255, 225, 1.0)'],
    [0.32, 'rgba(68, 255, 118, 0.85)'],
    [0.7, 'rgba(38, 190, 82, 0.24)'],
    [1.0, 'rgba(0, 0, 0, 0)']
  ]);

  const rebelShip = buildRebelBlockadeRunner(hullTex, warmGlowTex);
  const imperialShip = buildImperialStarDestroyer(hullTex, ionGlowTex);
  const { station: orbitalStation, reactorGlow } = buildOrbitalStation(hullTex, greenGlowTex);
  const rebelSquadron = buildFighterSquadron(hullTex, warmGlowTex, false);
  const imperialSquadron = buildFighterSquadron(hullTex, ionGlowTex, true);
  const { sat: relaySat, beacon: relayBeacon } = buildRelaySatellite(hullTex, warmGlowTex);
  const beltMesh = buildInstancedAsteroidBelt(rand);

  scene.add(
    rebelShip,
    imperialShip,
    orbitalStation,
    rebelSquadron,
    imperialSquadron,
    relaySat,
    beltMesh
  );

  const asteroids = buildAsteroids(rand, 12);
  for (const a of asteroids) {
    scene.add(a.mesh);
  }

  let smoothX = -15;
  let smoothY = 0;
  let smoothRoll = 0;
  let smoothPitch = 0;
  let smoothYaw = 0;
  let smoothFov = 52;
  let recoilAmount = 0;
  let flashAmount = 0;
  let externalDriveActive = false;
  let lastIdleAt = performance.now();
  let lastRenderAt = 0;
  let accumDt = 0;
  let lowPowerMode = false;
  let staticRenderedSide = null;
  let staticRenderedGap = null;
  let lastCamSide = null;
  const RENDER_INTERVAL_MS = 50; // ~20 FPS for slow-drifting space backdrop

  function resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPowerMode ? 0.55 : 0.65));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    staticRenderedSide = null;
  }

  function setLowPowerMode(enabled) {
    const next = Boolean(enabled);
    if (lowPowerMode === next) return;
    lowPowerMode = next;
    staticRenderedSide = null;
    resize();
  }

  function isLowPowerMode() {
    return lowPowerMode;
  }

  function recoil(strength = 0.7) {
    recoilAmount = clamp(recoilAmount + strength, 0, 2.2);
  }

  function flash(strength = 1.0, colorHex = 0xff8833) {
    flashAmount = clamp(Math.max(flashAmount, strength), 0, 2.0);
    flashLight.color.setHex(colorHex);
  }

  function stepScene(state, dt, viewSide, nowMs, ownSide = viewSide, snapCamera = false) {
    const side = viewSide === 'center' ? 'center' : viewSide === 'right' ? 'right' : 'left';
    const playerSide = ownSide === 'center' ? 'center' : ownSide === 'right' ? 'right' : 'left';
    const gap = state && typeof state.bezelGap === 'number' ? state.bezelGap : 0.06;
    const screenCount = state && state.screenCount === 3 ? 3 : 2;
    const tSec = nowMs * 0.001;

    let baseCamX;
    let baseCamY = 0;
    const order = state && Array.isArray(state.sectorOrder)
      ? state.sectorOrder
      : screenCount === 3
        ? ['left', 'center', 'right']
        : ['left', 'right'];
    const rawSideIdx = order.indexOf(side);
    const sideIdx = rawSideIdx >= 0 ? rawSideIdx : (side === 'left' ? 0 : screenCount - 1);

    if (state && state.arenaExpanded) {
      const wW = state.worldWidth || 4.2;
      const wH = state.worldHeight || 2.4;
      const p = state.players && state.players[playerSide];
      const fx = p && p.alive ? p.x / wW - 0.5 : 0;
      const fy = p && p.alive ? p.y / wH - 0.5 : 0;
      baseCamX = fx * 42;
      baseCamY = -fy * 22;
    } else if (screenCount === 3) {
      const slotOffsets = [-22 - gap * 12, 0, 22 + gap * 12];
      baseCamX = slotOffsets[sideIdx] || 0;
    } else {
      baseCamX = sideIdx === 0 ? -15 - gap * 12 : 15 + gap * 12;
    }

    let normX = 0;
    let normY = 0;
    let velX = 0;
    let velY = 0;
    let isDashing = false;

    const localPlayer = state && state.players ? state.players[playerSide] : null;
    if (localPlayer && state.phase === 'playing') {
      const localScreenX = state.arenaExpanded
        ? (localPlayer.x / (state.worldWidth || 4.2))
        : localPlayer.x - sideIdx * (1.0 + gap);
      const localScreenY = state.arenaExpanded
        ? (localPlayer.y / (state.worldHeight || 2.4))
        : localPlayer.y;
      normX = clamp(localScreenX - 0.5, -0.5, 0.5);
      normY = clamp(localScreenY - 0.5, -0.5, 0.5);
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
    const targetY = baseCamY - normY * 3.8 - velY * 0.4 + jy;
    const targetRoll = clamp(-velY * 0.016 - velX * 0.01, -0.045, 0.045);
    const targetPitch = clamp(normY * 0.045, -0.04, 0.04);
    const targetYaw = clamp(-normX * 0.055, -0.05, 0.05);
    const targetFov = isDashing ? 56 : 52;

    if (side !== lastCamSide || snapCamera) {
      lastCamSide = side;
      smoothX = targetX;
      smoothY = targetY;
      smoothRoll = targetRoll;
      smoothPitch = targetPitch;
      smoothYaw = targetYaw;
    } else {
      const lerpFactor = clamp(dt * 7.5, 0.02, 0.35);
      smoothX += (targetX - smoothX) * lerpFactor;
      smoothY += (targetY - smoothY) * lerpFactor;
      smoothRoll += (targetRoll - smoothRoll) * lerpFactor;
      smoothPitch += (targetPitch - smoothPitch) * lerpFactor;
      smoothYaw += (targetYaw - smoothYaw) * lerpFactor;
    }
    smoothFov += (targetFov - smoothFov) * clamp(dt * 10, 0.05, 0.45);

    camera.position.set(smoothX, smoothY, 20);
    camera.rotation.set(smoothPitch, smoothYaw, smoothRoll);
    if (Math.abs(camera.fov - smoothFov) > 0.05) {
      camera.fov = smoothFov;
      camera.updateProjectionMatrix();
    }

    planet.rotation.y += dt * 0.018;
    moon.rotation.y += dt * 0.04;
    moon.position.x = -24 + Math.sin(tSec * 0.12) * 3.5;
    moon.position.z = 12 + Math.cos(tSec * 0.12) * 2.5;

    rebelShip.position.x = -44 + Math.sin(tSec * 0.09) * 2.4;
    rebelShip.position.y = 15 + Math.cos(tSec * 0.14) * 0.7;

    imperialShip.position.x = 46 - Math.sin(tSec * 0.08) * 2.2;
    imperialShip.position.y = -11 + Math.sin(tSec * 0.12) * 0.6;

    orbitalStation.rotation.y += dt * 0.008;
    const pulse = 0.7 + 0.3 * Math.sin(tSec * 2.2);
    reactorGlow.scale.set(5.4 * pulse, 5.4 * pulse, 1);

    const rebCycle = ((tSec * 4.5) % 140) - 70;
    rebelSquadron.position.set(rebCycle, 9 + Math.sin(tSec * 0.4) * 1.8, -58);
    rebelSquadron.rotation.set(0.08, 0.15, Math.sin(tSec * 0.6) * 0.14);

    const impCycle = 70 - ((tSec * 5.0) % 140);
    imperialSquadron.position.set(impCycle, -9 + Math.cos(tSec * 0.36) * 1.6, -74);
    imperialSquadron.rotation.set(-0.08, Math.PI - 0.12, Math.cos(tSec * 0.55) * 0.14);

    relaySat.rotation.y += dt * 0.24;
    relaySat.rotation.z = 0.25 + Math.sin(tSec * 0.5) * 0.06;
    const bPulse = 0.5 + 0.5 * Math.sin(tSec * 5.0);
    relayBeacon.scale.set(1.2 + bPulse * 0.9, 1.2 + bPulse * 0.9, 1);

    beltMesh.rotation.z += dt * 0.006;

    if (flashAmount > 0) {
      flashAmount = Math.max(0, flashAmount - dt * 2.8);
      flashLight.intensity = flashAmount * 14;
      flashLight.position.set(smoothX, smoothY, -28);
    } else if (flashLight.intensity !== 0) {
      flashLight.intensity = 0;
    }

    nearDust.position.z = (tSec * 1.4) % 10;

    for (const a of asteroids) {
      a.mesh.rotation.x += a.rotX * dt;
      a.mesh.rotation.y += a.rotY * dt;
      a.mesh.position.y = a.baseY + Math.sin(tSec * 0.35 + a.driftPhase) * a.driftAmp;
    }

    renderer.render(scene, camera);
  }

  function update(state, dt, viewSide, nowMs, ownSide = viewSide) {
    externalDriveActive = true;
    const now = nowMs || performance.now();
    const side = viewSide === 'center' ? 'center' : viewSide === 'right' ? 'right' : 'left';
    const gap = state && typeof state.bezelGap === 'number' ? state.bezelGap : 0.06;

    // In Low-Power Mode, render the 3D space backdrop once per side/resize (0% ongoing GPU cost!)
    if (lowPowerMode) {
      if (staticRenderedSide !== side || Math.abs((staticRenderedGap ?? -1) - gap) > 0.001) {
        staticRenderedSide = side;
        staticRenderedGap = gap;
        stepScene(state, 0.016, side, now, ownSide, true);
      }
      return;
    }

    accumDt += clamp(dt || 0.016, 0.001, 0.05);
    if (now - lastRenderAt < RENDER_INTERVAL_MS) return;
    lastRenderAt = now;
    const stepDt = clamp(accumDt, 0.001, 0.08);
    accumDt = 0;
    stepScene(state, stepDt, side, now, ownSide, false);
  }

  function idleLoop(nowMs) {
    if (externalDriveActive) return;
    if (lowPowerMode && staticRenderedSide === 'left') return;
    if (nowMs - lastIdleAt >= RENDER_INTERVAL_MS) {
      const dt = clamp((nowMs - lastIdleAt) / 1000, 0.001, 0.08);
      lastIdleAt = nowMs;
      staticRenderedSide = 'left';
      stepScene(null, dt, 'left', nowMs);
    }
    requestAnimationFrame(idleLoop);
  }

  requestAnimationFrame(idleLoop);

  return { update, resize, recoil, flash, setLowPowerMode, isLowPowerMode };
}

window.SpaceParallax = createParallaxController();
