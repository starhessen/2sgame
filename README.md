# Cross-Screen Duel (`2sgame`)

Lokales 2-PC-Multiplayer-Arcade-Spiel über zwei nebeneinander stehende Monitore mit konfigurierbarem Bezel-Gap (`CONTRACT.md`).

## Setup & Start

```bash
npm install
npm start
```

Der Server läuft standardmäßig auf `http://0.0.0.0:3000`.
Die lokale LAN-Adresse zum Öffnen auf PC 2 ist über `GET /api/info` abrufbar (`http://localhost:3000/api/info`).

## Tests

```bash
npm test
```

## Dateigrenzen (Parallel-Entwicklung)
- **Agent 1 (Backend):** `CONTRACT.md`, `package.json`, `server.js`, `game.js`, `test/verify.js`, `.gitignore`, `README.md`
- **Agent 2 (Frontend):** ausschließlich `public/index.html`, `public/style.css`, `public/client.js`, `public/renderer.js`, `public/audio.js`
