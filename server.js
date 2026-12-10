'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { performance } = require('perf_hooks');
const express = require('express');
const { WebSocketServer, WebSocket } = require('ws');
const { GameEngine, ALL_SIDES } = require('./game');

const DEFAULT_PORT = 3000;
const DEFAULT_HOST = '0.0.0.0';
const TICK_MS = 1000 / 60;
const MAX_STATE_BUFFERED_BYTES = 8192;

/**
 * Detects the best LAN IPv4 address for PC 2 to connect to.
 */
function getLanIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const entries of Object.values(interfaces)) {
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal && entry.address) {
        candidates.push(entry.address);
      }
    }
  }

  const pref192 = candidates.find((ip) => ip.startsWith('192.168.'));
  if (pref192) return pref192;

  const pref10 = candidates.find((ip) => ip.startsWith('10.'));
  if (pref10) return pref10;

  const pref172 = candidates.find((ip) => {
    const parts = ip.split('.').map(Number);
    return parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31;
  });
  if (pref172) return pref172;

  return candidates[0] || '127.0.0.1';
}

/**
 * Creates the HTTP + WebSocket Cross-Screen Duel server.
 */
function createServer({ port = DEFAULT_PORT, host = DEFAULT_HOST } = {}) {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, perMessageDeflate: false });
  const game = new GameEngine();

  const clientsBySide = { left: null, center: null, right: null };
  let serverRunning = false;
  let loopActive = false;
  let timeoutId = null;
  let immediateId = null;
  let nextTickAt = 0;
  let lastTickAt = 0;

  function getTakenSides() {
    return {
      left: Boolean(clientsBySide.left),
      center: Boolean(clientsBySide.center),
      right: Boolean(clientsBySide.right)
    };
  }

  function sendJson(ws, payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcast(payload) {
    const encoded = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(encoded);
      }
    }
  }

  function broadcastLobbyUpdate() {
    broadcast(game.getLobbyUpdate(getTakenSides()));
  }

  function broadcastState(force = false) {
    const encoded = JSON.stringify(game.getState());
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      if (!force && client.bufferedAmount > MAX_STATE_BUFFERED_BYTES) continue;
      client.send(encoded);
    }
  }

  app.get('/api/info', (_req, res) => {
    const address = server.address();
    const activePort = address && typeof address === 'object' ? address.port : port;
    const lanIp = getLanIp();
    res.json({
      lanIp,
      port: activePort,
      url: `http://${lanIp}:${activePort}`
    });
  });

  const publicDir = path.join(__dirname, 'public');
  app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three', 'build')));
  app.use(express.static(publicDir));

  app.get('/', (_req, res) => {
    const indexPath = path.join(publicDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    return res.status(200).type('html').send(
      '<!doctype html><html><head><meta charset="utf-8"><title>Cross-Screen Duel</title></head>' +
        '<body style="background:#0a0a12;color:#e6f7ff;font-family:sans-serif;padding:2rem;">' +
        '<h1>Cross-Screen Duel Backend</h1>' +
        '<p>Server ready. Waiting for frontend files in <code>/public</code>.</p>' +
        '</body></html>'
    );
  });

  wss.on('connection', (ws) => {
    if (ws._socket && typeof ws._socket.setNoDelay === 'function') {
      ws._socket.setNoDelay(true);
    }
    ws.side = null;
    sendJson(ws, game.getLobbyUpdate(getTakenSides()));
    if (game.phase !== 'lobby') {
      sendJson(ws, game.getState());
    }

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        sendJson(ws, { type: 'error', message: 'Invalid JSON' });
        return;
      }

      if (!msg || typeof msg !== 'object') return;

      switch (msg.type) {
        case 'join': {
          const side = msg.side;
          if (!ALL_SIDES.includes(side)) {
            sendJson(ws, { type: 'error', message: 'Invalid side' });
            return;
          }
          const holder = clientsBySide[side];
          if (holder && holder !== ws) {
            sendJson(ws, { type: 'error', message: 'Side already taken' });
            return;
          }
          if (ws.side && ws.side !== side && clientsBySide[ws.side] === ws) {
            clientsBySide[ws.side] = null;
            game.clearInput(ws.side);
          }
          clientsBySide[side] = ws;
          ws.side = side;
          sendJson(ws, { type: 'joined', side });
          broadcastLobbyUpdate();
          break;
        }
        case 'input': {
          if (ws.side) {
            game.setInput(ws.side, msg.keys, msg.aimY, msg.aimX, msg.aimWorld);
          }
          break;
        }
        case 'config': {
          if (msg.bezelGap !== undefined) {
            game.setBezelGap(msg.bezelGap);
          }
          if (msg.gameMode !== undefined) {
            game.setGameMode(msg.gameMode);
          }
          if (msg.middleMode !== undefined) {
            game.setMiddleMode(msg.middleMode);
          }
          broadcastLobbyUpdate();
          if (game.phase !== 'lobby') {
            broadcastState(true);
          }
          break;
        }
        case 'start_calibration': {
          game.startCalibration(getTakenSides());
          broadcastLobbyUpdate();
          broadcastState(true);
          startTickLoop();
          break;
        }
        case 'start_match': {
          game.startMatch(true, getTakenSides());
          broadcastLobbyUpdate();
          broadcastState(true);
          startTickLoop();
          break;
        }
        case 'rematch': {
          game.rematch(getTakenSides());
          broadcastLobbyUpdate();
          broadcastState(true);
          startTickLoop();
          break;
        }
        case 'unlock_upgrade': {
          if (!ws.side) {
            sendJson(ws, { type: 'error', message: 'Must join a side first' });
            return;
          }
          const result = game.unlockUpgrade(ws.side, msg.upgrade);
          if (!result.ok) {
            sendJson(ws, { type: 'error', message: result.message || 'Unlock failed' });
            return;
          }
          broadcastLobbyUpdate();
          broadcastState(true);
          broadcast({
            type: 'event',
            event: 'powerup',
            x: 0.5,
            y: 0.5,
            side: ws.side,
            winner: null,
            kind: 'unlock',
            upgrade: msg.upgrade,
            scores: { ...game.scores }
          });
          break;
        }
        case 'reroll_unlocks': {
          if (!ws.side) {
            sendJson(ws, { type: 'error', message: 'Must join a side first' });
            return;
          }
          const result = game.rerollUnlocks(ws.side);
          if (!result.ok) {
            sendJson(ws, { type: 'error', message: result.message || 'Reroll failed' });
            return;
          }
          broadcastLobbyUpdate();
          broadcastState(true);
          break;
        }
        default:
          break;
      }
    });

    ws.on('close', () => {
      if (ws.side && clientsBySide[ws.side] === ws) {
        clientsBySide[ws.side] = null;
        game.clearInput(ws.side);
        broadcastLobbyUpdate();
      }
    });
  });

  function clearLoopTimers() {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (immediateId !== null) {
      clearImmediate(immediateId);
      immediateId = null;
    }
    loopActive = false;
  }

  function scheduleNext() {
    if (!serverRunning || !loopActive) return;
    if (game.phase !== 'calibration' && game.phase !== 'playing') {
      clearLoopTimers();
      return;
    }

    const remaining = nextTickAt - performance.now();
    if (remaining <= 0) {
      immediateId = setImmediate(runTick);
    } else if (remaining > 4) {
      const delay = Math.min(8, Math.max(1, Math.floor(remaining - 3)));
      timeoutId = setTimeout(scheduleNext, delay);
    } else {
      immediateId = setImmediate(scheduleNext);
    }
  }

  function runTick() {
    immediateId = null;
    if (!serverRunning || !loopActive) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTickAt) / 1000));
    lastTickAt = now;

    nextTickAt += TICK_MS;
    if (now - nextTickAt > TICK_MS * 4) {
      nextTickAt = now + TICK_MS;
    }

    if (game.phase === 'calibration' || game.phase === 'playing') {
      const { events, lobbyChanged } = game.step(dt);
      for (const ev of events) {
        broadcast(ev);
      }
      if (lobbyChanged) {
        broadcastLobbyUpdate();
      }
      broadcastState(lobbyChanged);
    }

    if (game.phase === 'calibration' || game.phase === 'playing') {
      scheduleNext();
    } else {
      clearLoopTimers();
    }
  }

  function startTickLoop() {
    if (!serverRunning || loopActive) return;
    if (game.phase !== 'calibration' && game.phase !== 'playing') return;
    loopActive = true;
    const now = performance.now();
    lastTickAt = now;
    nextTickAt = now + TICK_MS;
    scheduleNext();
  }

  function start() {
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        server.removeListener('error', reject);
        serverRunning = true;
        startTickLoop();
        const addr = server.address();
        resolve({
          port: addr && typeof addr === 'object' ? addr.port : port,
          host,
          lanIp: getLanIp()
        });
      });
    });
  }

  function close() {
    return new Promise((resolve) => {
      serverRunning = false;
      clearLoopTimers();
      for (const client of wss.clients) {
        client.terminate();
      }
      wss.close(() => {
        server.close(() => resolve());
      });
    });
  }

  return { app, server, wss, game, start, close, DEFAULT_PORT };
}

if (require.main === module) {
  const instance = createServer();
  instance.start().then(({ port, host, lanIp }) => {
    console.log(`Cross-Screen Duel server listening on http://${host}:${port}`);
    console.log(`LAN URL for PC 2: http://${lanIp}:${port}`);
  }).catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { createServer, getLanIp, DEFAULT_PORT, DEFAULT_HOST };
