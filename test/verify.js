'use strict';

const assert = require('assert');
const http = require('http');
const { WebSocket } = require('ws');
const { createServer, DEFAULT_PORT } = require('../server');
const { GameEngine, UNLOCK_CATALOG, POWERUP_KINDS } = require('../game');

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          resolve({ statusCode: res.statusCode, json: JSON.parse(body) });
        } catch (err) {
          reject(err);
        }
      });
    }).on('error', reject);
  });
}

function createClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const messages = [];
    const waiters = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      messages.push(msg);
      for (let i = waiters.length - 1; i >= 0; i -= 1) {
        const w = waiters[i];
        if (w.predicate(msg)) {
          waiters.splice(i, 1);
          clearTimeout(w.timer);
          w.resolve(msg);
        }
      }
    });

    function waitFor(predicate, timeoutMs = 6000, label = 'message') {
      const existing = messages.find(predicate);
      if (existing) return Promise.resolve(existing);
      return new Promise((res, rej) => {
        const entry = {
          predicate,
          resolve: res,
          timer: setTimeout(() => {
            const idx = waiters.indexOf(entry);
            if (idx >= 0) waiters.splice(idx, 1);
            rej(new Error(`Timed out waiting for ${label}`));
          }, timeoutMs)
        };
        waiters.push(entry);
      });
    }

    function clearMessages() {
      messages.length = 0;
    }

    function send(payload) {
      ws.send(JSON.stringify(payload));
    }

    ws.once('open', () => resolve({ ws, messages, waitFor, clearMessages, send }));
    ws.once('error', reject);
  });
}

async function run() {
  assert.strictEqual(DEFAULT_PORT, 3000, 'Default port must be 3000');

  const srv = createServer({ port: 0, host: '127.0.0.1' });
  const { port } = await srv.start();
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}`;

  let c1;
  let c2;
  let c3;

  try {
    // 1. Verify /api/info
    const infoRes = await httpGetJson(`${baseUrl}/api/info`);
    assert.strictEqual(infoRes.statusCode, 200);
    assert.strictEqual(typeof infoRes.json.lanIp, 'string');
    assert.strictEqual(infoRes.json.port, port);
    assert.strictEqual(infoRes.json.url, `http://${infoRes.json.lanIp}:${port}`);
    console.log('[PASS] GET /api/info:', infoRes.json);

    // 2. Connect left & right clients and test join + duplicate error
    c1 = await createClient(wsUrl);
    const initLobby = await c1.waitFor((m) => m.type === 'lobby_update', 2000, 'initial lobby');
    assert.strictEqual(initLobby.phase, 'lobby');
    assert.strictEqual(initLobby.bezelGap, 0.06);
    assert.deepStrictEqual(initLobby.takenSides, { left: false, center: false, right: false });

    c1.clearMessages();
    c1.send({ type: 'join', side: 'left' });
    const joined1 = await c1.waitFor((m) => m.type === 'joined', 2000, 'joined left');
    assert.strictEqual(joined1.side, 'left');

    c3 = await createClient(wsUrl);
    await c3.waitFor((m) => m.type === 'lobby_update');
    c3.send({ type: 'join', side: 'left' });
    const dupErr = await c3.waitFor((m) => m.type === 'error', 2000, 'duplicate side error');
    assert.strictEqual(dupErr.message, 'Side already taken');
    c3.ws.close();
    c3 = null;

    c2 = await createClient(wsUrl);
    c2.send({ type: 'join', side: 'right' });
    const joined2 = await c2.waitFor((m) => m.type === 'joined', 2000, 'joined right');
    assert.strictEqual(joined2.side, 'right');
    console.log('[PASS] join & duplicate-side rejection');

    // 3. Test config (bezelGap)
    c1.clearMessages();
    c1.send({ type: 'config', bezelGap: 0.12 });
    const cfgLobby = await c1.waitFor(
      (m) => m.type === 'lobby_update' && Math.abs(m.bezelGap - 0.12) < 1e-6,
      2000,
      'bezelGap lobby_update'
    );
    assert.strictEqual(cfgLobby.bezelGap, 0.12);
    console.log('[PASS] config bezelGap=0.12');

    // 4. Test calibration crossing the bezel gap
    c1.clearMessages();
    c1.send({ type: 'start_calibration' });
    const crossedState = await c1.waitFor(
      (m) =>
        m.type === 'state' &&
        m.phase === 'calibration' &&
        m.projectiles.some((p) => p.kind === 'calibration' && p.x > 1.0 + 0.12),
      5000,
      'calibration laser crossing bezel gap'
    );
    assert.strictEqual(crossedState.worldWidth, 2.12);
    console.log('[PASS] calibration laser crossed bezel gap to x > 1.12');

    // 4b. Verify stable ~60 Hz server tick rate over 1 second
    c1.clearMessages();
    const measureStart = performance.now();
    await new Promise((res) => setTimeout(res, 1000));
    const measureElapsed = (performance.now() - measureStart) / 1000;
    const calibStates = c1.messages.filter((m) => m.type === 'state' && m.phase === 'calibration');
    const measuredHz = calibStates.length / measureElapsed;
    assert.ok(
      measuredHz >= 56 && measuredHz <= 64,
      `Expected ~60 Hz tick rate (56-64 Hz), got ${measuredHz.toFixed(1)} Hz`
    );
    console.log(`[PASS] server tick rate: ${measuredHz.toFixed(1)} Hz`);

    // 5. Test match start, dash, shoot, hit, round_win, round_over
    c1.clearMessages();
    c2.clearMessages();
    c1.send({ type: 'start_match' });
    await c1.waitFor((m) => m.type === 'state' && m.phase === 'playing', 2000, 'playing state');

    // Trigger dash + shoot at aimY=0.5 so lasers travel horizontally across bezel gap to right player
    c1.send({
      type: 'input',
      keys: { up: false, down: false, left: false, right: false, shoot: true, dash: true },
      aimY: 0.5
    });

    await c1.waitFor((m) => m.type === 'event' && m.event === 'dash', 2000, 'dash event');
    await c1.waitFor((m) => m.type === 'event' && m.event === 'shoot', 2000, 'shoot event');
    await c1.waitFor((m) => m.type === 'event' && m.event === 'hit', 5000, 'hit event');
    const winEvent = await c1.waitFor(
      (m) => m.type === 'event' && m.event === 'round_win',
      8000,
      'round_win event'
    );
    assert.strictEqual(winEvent.winner, 'left');
    assert.strictEqual(winEvent.scores.left, 1);

    const roundOverState = await c1.waitFor(
      (m) => m.type === 'state' && m.phase === 'round_over',
      2000,
      'round_over state'
    );
    assert.strictEqual(roundOverState.winner, 'left');
    assert.strictEqual(roundOverState.players.right.alive, false);
    assert.strictEqual(roundOverState.pendingUnlocks.left, 1);
    assert.strictEqual(roundOverState.unlockOffers.left.length, 3);
    assert.strictEqual(roundOverState.rerollsLeft.left, 1);
    console.log('[PASS] match dash, shoot, hit, round_win, round_over + 3-reel slot offer');

    // 5b. Test slot reroll + unlock_upgrade persistence across rematch
    c1.clearMessages();
    c1.send({ type: 'reroll_unlocks' });
    const rerolledState = await c1.waitFor(
      (m) => m.type === 'state' && m.phase === 'round_over' && m.rerollsLeft.left === 0,
      2000,
      'reroll_unlocks state'
    );
    const chosenUpgrade = rerolledState.unlockOffers.left[0];
    c1.clearMessages();
    c1.send({ type: 'unlock_upgrade', upgrade: chosenUpgrade });
    const unlockedState = await c1.waitFor(
      (m) => m.type === 'state' && m.phase === 'round_over' && m.unlocks.left.includes(chosenUpgrade),
      2000,
      'unlock_upgrade state'
    );
    assert.strictEqual(unlockedState.pendingUnlocks.left, 0);
    console.log('[PASS] slot reroll & unlock_upgrade:', chosenUpgrade);

    // 6. Test rematch preserves scores & unlocked upgrade
    c1.clearMessages();
    c1.send({ type: 'rematch' });
    const rematchState = await c1.waitFor(
      (m) => m.type === 'state' && m.phase === 'playing',
      2000,
      'rematch playing state'
    );
    assert.strictEqual(rematchState.scores.left, 1);
    assert.strictEqual(rematchState.scores.right, 0);
    assert.ok(rematchState.unlocks.left.includes(chosenUpgrade));
    assert.strictEqual(rematchState.players.right.hp, 5);
    assert.strictEqual(rematchState.players.right.alive, true);
    console.log('[PASS] rematch preserved scores and unlocked upgrade');

    // 7. Test 3-player mode (left + center + right) & reset on start_match
    c3 = await createClient(wsUrl);
    await c3.waitFor((m) => m.type === 'lobby_update');
    c3.send({ type: 'join', side: 'center' });
    const joined3 = await c3.waitFor((m) => m.type === 'joined', 2000, 'joined center');
    assert.strictEqual(joined3.side, 'center');

    c1.clearMessages();
    c1.send({ type: 'start_match' });
    const state3p = await c1.waitFor(
      (m) => m.type === 'state' && m.phase === 'playing' && m.screenCount === 3,
      2000,
      '3-player playing state'
    );
    assert.strictEqual(state3p.screenCount, 3);
    assert.ok(Math.abs(state3p.worldWidth - 3.24) < 1e-6);
    assert.deepStrictEqual(state3p.sectorOrder, ['left', 'right', 'center']);
    assert.strictEqual(state3p.currentMiddleSide, 'right');
    assert.strictEqual(state3p.players.center.alive, true);
    assert.strictEqual(state3p.unlocks.left.length, 0);
    console.log('[PASS] 3-player mode (worldWidth=3.24, default order PC1|PC2|PC3) & start_match unlock reset');

    // 8. Test 17 slot upgrades, configurable middle-player order, open_world immediate start, & 15s expansion
    assert.strictEqual(UNLOCK_CATALOG.length, 17, 'Expected 17 unlocks in catalog');

    const simMid = new GameEngine();
    simMid.setMiddleMode('left');
    simMid.startMatch(true, { left: true, center: true, right: true });
    assert.deepStrictEqual(simMid.sectorOrder, ['center', 'left', 'right']);
    assert.strictEqual(simMid.currentMiddleSide, 'left');

    simMid.setMiddleMode('rotate');
    simMid.startMatch(true, { left: true, center: true, right: true });
    assert.strictEqual(simMid.currentMiddleSide, 'right');
    simMid.rematch({ left: true, center: true, right: true });
    assert.strictEqual(simMid.currentMiddleSide, 'center');
    simMid.rematch({ left: true, center: true, right: true });
    assert.strictEqual(simMid.currentMiddleSide, 'left');

    const simOw = new GameEngine();
    simOw.setGameMode('open_world');
    simOw.startMatch(true, { left: true, center: true, right: true });
    assert.strictEqual(simOw.arenaExpanded, true);
    assert.strictEqual(simOw.portals.length, 2);
    assert.strictEqual(simOw.obstacles.length, 9);
    assert.strictEqual(simOw.obstacles[0].hp, 3);
    console.log('[PASS] 14 unlocks, middleMode order/rotation & immediate open_world mode');

    const sim = new GameEngine();
    sim.startMatch(true, { left: true, center: true, right: true });
    let sawExpandEvent = false;
    for (let i = 0; i < 60 * 24; i += 1) {
      const { events } = sim.step(1 / 60);
      if (events.some((e) => e.event === 'arena_expand')) {
        sawExpandEvent = true;
      }
    }
    assert.strictEqual(sawExpandEvent, true);
    assert.strictEqual(sim.arenaExpanded, true);
    assert.ok(sim.worldHeight >= 2.4 - 1e-6, `Expected worldHeight >= 2.4, got ${sim.worldHeight}`);
    assert.ok(sim.worldWidth >= 4.2 - 1e-6, `Expected expanded worldWidth >= 4.2, got ${sim.worldWidth}`);
    assert.ok(sim.obstacles.length > 0, 'Expected drifting asteroid obstacles');
    assert.strictEqual(sim.portals.length, 2, 'Expected 2 linked portals in expanded Open World');
    console.log('[PASS] open-world auto-expansion:', {
      worldWidth: sim.worldWidth.toFixed(2),
      worldHeight: sim.worldHeight.toFixed(2),
      obstacles: sim.obstacles.length,
      portals: sim.portals.length
    });

    // 9. Test 14 power-ups & compact state serialization
    assert.strictEqual(POWERUP_KINDS.length, 14, 'Expected 14 power-up kinds');

    const simPu = new GameEngine();
    simPu.setGameMode('open_world');
    simPu.startMatch(true, { left: true, right: true });
    const leftP = simPu.players.left;
    const rightP = simPu.players.right;

    // 9a. nova_burst spawns 10 radial projectiles
    simPu._applyPowerup('left', leftP, 'nova_burst', []);
    assert.strictEqual(simPu.projectiles.length, 10, 'nova_burst should spawn 10 projectiles');

    // 9b. freeze sets enemy frozen > 0
    simPu._applyPowerup('left', leftP, 'freeze', []);
    assert.ok(rightP.frozen > 0, 'freeze should freeze opponent');

    // 9c. overdrive resets dashCooldown & accelerates player
    leftP.dashCooldown = 1.5;
    simPu._applyPowerup('left', leftP, 'overdrive', []);
    assert.strictEqual(leftP.dashCooldown, 0, 'overdrive should reset dashCooldown');
    assert.ok(leftP.overdrive > 0, 'overdrive timer should be active');

    // 9d. vortex pulls nearby powerup closer
    simPu.powerups = [{ id: 901, kind: 'heal', x: leftP.x + 0.2, y: leftP.y, radius: 0.024 }];
    simPu._applyPowerup('left', leftP, 'vortex', []);
    simPu.step(1 / 60);
    assert.ok(simPu.powerups[0].x < leftP.x + 0.2, 'vortex should pull nearby powerup');

    // 9e. reflect bounces incoming laser back with owner flipped
    simPu.projectiles = [{
      id: 902,
      owner: 'right',
      kind: 'laser',
      x: leftP.x,
      y: leftP.y,
      prevX: leftP.x + 0.05,
      prevY: leftP.y,
      vx: -1.35,
      vy: 0,
      radius: 0.012,
      damage: 1,
      bounces: 0,
      maxBounces: 3
    }];
    simPu._applyPowerup('left', leftP, 'reflect', []);
    simPu.step(1 / 60);
    assert.strictEqual(simPu.projectiles[0].owner, 'left', 'reflect should flip projectile owner');
    assert.ok(simPu.projectiles[0].vx > 0, 'reflect should reverse projectile velocity');

    // 9f. pierce destroys 3-HP asteroid in 1 hit without stopping & ignores shield
    const targetOb = simPu.obstacles[0];
    const startObsCount = simPu.obstacles.length;
    rightP.shield = 5.0;
    const prevRightHp = rightP.hp;
    simPu.projectiles = [
      {
        id: 903,
        owner: 'left',
        kind: 'pierce',
        x: targetOb.x,
        y: targetOb.y,
        prevX: targetOb.x - 0.02,
        prevY: targetOb.y,
        vx: 2.0,
        vy: 0,
        radius: 0.013,
        damage: 1,
        bounces: 0,
        maxBounces: 3
      },
      {
        id: 904,
        owner: 'left',
        kind: 'pierce',
        x: rightP.x,
        y: rightP.y,
        prevX: rightP.x - 0.03,
        prevY: rightP.y,
        vx: 2.0,
        vy: 0,
        radius: 0.013,
        damage: 1,
        bounces: 0,
        maxBounces: 3
      }
    ];
    simPu.step(1 / 60);
    assert.strictEqual(simPu.obstacles.length, startObsCount - 1, 'pierce should destroy 3-HP asteroid in 1 hit');
    assert.ok(simPu.projectiles.some((p) => p.id === 903), 'pierce bolt should continue through asteroid');
    assert.strictEqual(rightP.hp, prevRightHp - 1, 'pierce should bypass shield and deal 1 HP');

    // 9g. Compact state serialization check
    const compactState = simPu.getState();
    const compactBytes = JSON.stringify(compactState).length;
    assert.strictEqual(compactState.unlockCatalog, undefined, 'getState must omit unlockCatalog');
    assert.ok(compactBytes < 2400, `Expected compact state < 2400 bytes, got ${compactBytes}`);
    assert.strictEqual(simPu.getLobbyUpdate({ left: true, right: true }).unlockCatalog.length, 17);
    console.log('[PASS] 14 power-ups & compact state packet:', { compactBytes });

    // 10. Test 3 Ultimates (Supernova, Railbeam, Black Hole), Open-World landmarks, & Underdog comeback
    const simUlt = new GameEngine();
    simUlt.setGameMode('open_world');
    simUlt.startMatch(true, { left: true, right: true });
    assert.strictEqual(simUlt.nebulaZones.length, 2, 'Expected 2 nebula zones');
    assert.strictEqual(simUlt.boostGates.length, 2, 'Expected 2 boost gates');
    assert.ok(simUlt.sectorBeacon !== null, 'Expected central sectorBeacon');

    // Boost gate trigger
    const gate = simUlt.boostGates[0];
    simUlt.players.left.x = gate.x;
    simUlt.players.left.y = gate.y;
    simUlt.step(1 / 60);
    assert.ok(simUlt.players.left.boostTimer > 0, 'Flying into boostGate should activate boostTimer');

    // Supernova charge -> detonation clears projectiles, destroys nearby asteroid, damages enemy by 2
    simUlt.unlocks.left.push('supernova_detonator', 'hyper_railbeam', 'black_hole_singularity');
    const lp = simUlt.players.left;
    const rp = simUlt.players.right;
    rp.x = lp.x + 0.5;
    rp.y = lp.y;
    rp.hp = 5;
    rp.shield = 0;
    simUlt.obstacles[0].x = lp.x + 0.3;
    simUlt.obstacles[0].y = lp.y;
    const obsBefore = simUlt.obstacles.length;
    simUlt.projectiles = [{
      id: 950,
      owner: 'right',
      kind: 'laser',
      x: lp.x + 0.25,
      y: lp.y + 0.15,
      prevX: lp.x + 0.25,
      prevY: lp.y + 0.15,
      vx: 0,
      vy: 0,
      radius: 0.012,
      damage: 1,
      bounces: 0,
      maxBounces: 3
    }];
    simUlt.setInput('left', { supernova: true });
    let sawSupernovaBlast = false;
    for (let i = 0; i < 60; i += 1) {
      const { events } = simUlt.step(1 / 60);
      if (events.some((e) => e.event === 'supernova_blast')) {
        sawSupernovaBlast = true;
      }
      if (i === 1) simUlt.clearInput('left');
    }
    assert.strictEqual(sawSupernovaBlast, true, 'Supernova should trigger supernova_blast after 0.85s charge');
    assert.strictEqual(simUlt.projectiles.length, 0, 'Supernova should clear nearby enemy projectiles');
    assert.ok(simUlt.obstacles.length < obsBefore, 'Supernova should destroy nearby asteroids');
    assert.strictEqual(rp.hp, 3, 'Supernova close blast should deal 2 damage');

    // Death-Star Railbeam charge -> fire damages enemy along aim line
    lp.x = 1.0;
    lp.y = 1.2;
    rp.x = 2.6;
    rp.y = 1.2;
    rp.hp = 5;
    simUlt.setInput('left', { railbeam: true }, null, null, { x: 2.6, y: 1.2 });
    let sawRailbeamFire = false;
    for (let i = 0; i < 45; i += 1) {
      const { events } = simUlt.step(1 / 60);
      if (events.some((e) => e.event === 'railbeam_fire')) {
        sawRailbeamFire = true;
      }
      if (i === 1) simUlt.clearInput('left');
    }
    assert.strictEqual(sawRailbeamFire, true, 'Railbeam should fire after charge');
    assert.strictEqual(rp.hp, 3, 'Railbeam should deal 2 damage along beam line');

    // Black Hole pulls enemy inward
    rp.x = lp.x + 0.24;
    rp.y = lp.y;
    const prevRx = rp.x;
    simUlt.setInput('left', { blackhole: true }, null, null, { x: lp.x + 0.1, y: lp.y });
    simUlt.step(1 / 60);
    simUlt.clearInput('left');
    for (let i = 0; i < 12; i += 1) simUlt.step(1 / 60);
    assert.ok(rp.x < prevRx, 'Black Hole should pull enemy ship inward');

    // Underdog comeback roll when winner leads by >= 2
    simUlt.scores.left = 1;
    simUlt.scores.right = 0;
    simUlt.pendingUnlocks = { left: 0, center: 0, right: 0 };
    simUlt._damagePlayer('right', 'left', 10, rp.x, rp.y, 'laser', [], true);
    assert.strictEqual(simUlt.scores.left, 2);
    assert.strictEqual(simUlt.pendingUnlocks.right, 1, 'Trailing loser should receive 1 underdog slot pick');
    console.log('[PASS] 3 Ultimates (Supernova, Railbeam, Black Hole), Open-World landmarks & underdog comeback');

    console.log('ALL TESTS PASSED');
  } finally {
    if (c1) c1.ws.close();
    if (c2) c2.ws.close();
    if (c3) c3.ws.close();
    await srv.close();
  }
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
