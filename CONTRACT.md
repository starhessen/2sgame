# Cross-Screen Duel – API & Protokoll-Vertrag (READ-ONLY)

Keine der beiden Seiten darf dieses Protokoll eigenmächtig ändern.

## 1. Netzwerk & HTTP
- Server läuft auf Port `3000` (`0.0.0.0`) und liefert statische Dateien aus `/public`.
- WebSocket läuft auf demselben Host/Port (`ws://<location.host>`).
- **GET `/api/info`** liefert JSON:
  `{ "lanIp": "192.168.x.x", "port": 3000, "url": "http://192.168.x.x:3000" }`

## 2. Normalisiertes Koordinatensystem (Cross-Screen)
- `bezelGap`: Zahl zwischen `0.0` und `0.25` (Standard: `0.06`).
- Weltbreite: `0.0` bis `2.0 + bezelGap`. Welthöhe `Y`: `0.0` (oben) bis `1.0` (unten).
- **PC 1 (`"left"`)** rendert Welt-X von `0.0` bis `1.0`.
- **Unsichtbarer Monitor-Spalt:** Welt-X von `1.0` bis `1.0 + bezelGap`.
- **PC 2 (`"right"`)** rendert Welt-X von `1.0 + bezelGap` bis `2.0 + bezelGap`.
  (Screen-X auf PC 2 = `(worldX - (1.0 + bezelGap)) * canvasWidth`).

## 3. Client -> Server (WebSocket JSON)
- Seite wählen: `{ "type": "join", "side": "left" | "right" }`
- Steuerung (bei Änderung oder 60 Hz):
  `{ "type": "input", "keys": { "up": bool, "down": bool, "left": bool, "right": bool, "shoot": bool, "dash": bool }, "aimY": number | null }`
- Bezel-Gap einstellen: `{ "type": "config", "bezelGap": number }`
- Spielsteuerung:
  - `{ "type": "start_calibration" }`
  - `{ "type": "start_match" }`
  - `{ "type": "rematch" }`

## 4. Server -> Client (WebSocket JSON)
- Lobby-Status:
  ```json
  {
    "type": "lobby_update",
    "takenSides": { "left": true, "right": false },
    "phase": "lobby" | "calibration" | "playing" | "round_over",
    "bezelGap": 0.06,
    "scores": { "left": 0, "right": 0 }
  }
  ```
- Beitritts-Bestätigung:
  ```json
  {
    "type": "joined",
    "side": "left" | "right"
  }
  ```
- Spielzustand (60 Hz Broadcast in `"calibration"`, `"playing"` und beim Übergang nach `"round_over"`):
  ```json
  {
    "type": "state",
    "tick": 120,
    "timestamp": 1733814708000,
    "phase": "lobby" | "calibration" | "playing" | "round_over",
    "bezelGap": 0.06,
    "worldWidth": 2.06,
    "scores": { "left": 0, "right": 0 },
    "winner": null | "left" | "right",
    "players": {
      "left": {
        "x": 0.15,
        "y": 0.5,
        "vx": 0,
        "vy": 0,
        "radius": 0.032,
        "hp": 5,
        "maxHp": 5,
        "alive": true,
        "dashCooldown": 0,
        "dashCooldownMax": 2.0,
        "dashActive": false,
        "shield": 0,
        "rapidFire": 0,
        "tripleShot": 0,
        "aimY": null
      },
      "right": {
        "x": 1.91,
        "y": 0.5,
        "vx": 0,
        "vy": 0,
        "radius": 0.032,
        "hp": 5,
        "maxHp": 5,
        "alive": true,
        "dashCooldown": 0,
        "dashCooldownMax": 2.0,
        "dashActive": false,
        "shield": 0,
        "rapidFire": 0,
        "tripleShot": 0,
        "aimY": null
      }
    },
    "projectiles": [
      {
        "id": 1,
        "owner": "left" | "right" | "calibration",
        "kind": "laser" | "calibration",
        "x": 0.5,
        "y": 0.5,
        "prevX": 0.48,
        "prevY": 0.5,
        "vx": 1.35,
        "vy": 0,
        "radius": 0.012,
        "bounces": 0
      }
    ],
    "powerups": [
      {
        "id": 1,
        "kind": "shield" | "rapid" | "triple" | "heal",
        "x": 0.5,
        "y": 0.3,
        "radius": 0.024
      }
    ]
  }
  ```
- Spielereignisse (für Effekte & Audio):
  ```json
  {
    "type": "event",
    "event": "shoot" | "bounce" | "hit" | "dash" | "powerup" | "round_win",
    "x": 0.5,
    "y": 0.5,
    "side": "left" | "right" | null,
    "winner": "left" | "right" | null,
    "kind": "shield" | "rapid" | "triple" | "heal" | null,
    "scores": { "left": 1, "right": 0 }
  }
  ```
- Fehler:
  ```json
  {
    "type": "error",
    "message": "Side already taken"
  }
  ```
