# MasterDrive — UI ⇄ Engine contract (v1)

This file is the frozen interface between the simulation engine (`src/game/*`, `src/scene/*`)
and the UI layer (`src/ui/*`). The engine produces **one immutable HUD snapshot object**
(`hud`) ~15 times per second and an **actions** object (stable identity) of callbacks.

Nothing in the UI layer may import from `src/game/*` or `src/scene/*`. The UI is pure:
props in, DOM out.

- All numbers are always finite (never `NaN` / `undefined`). Booleans are real booleans.
- Speeds are available both in km/h and mph. `hud.speed.unit` is the player's preferred unit
  (`"km/h"` or `"mph"`) and `hud.speed.display` is already converted — use `display` + `unit`
  for the big readout. Convert limits with `hud.speed.unit === "mph" ? kmh * 0.621371 : kmh`.
- Times are seconds (float). Distances are kilometres unless the field name says `m`.
- Never mutate `hud` or `actions`.

## 1. Components to implement (all under `src/ui/`, all default-exported)

| File | Export | Props | Purpose |
|---|---|---|---|
| `src/ui/Dashboard.jsx` | default `Dashboard` | `{ hud, actions }` | In-game HUD overlay only (gauges, ADAS, minimap, warnings, mirrors are in 3D) |
| `src/ui/StartScreen.jsx` | default `StartScreen` | `{ hud, actions }` | Title screen, mode select, stats, buttons for Settings / Garage / Controls |
| `src/ui/PauseMenu.jsx` | default `PauseMenu` | `{ hud, actions }` | Paused overlay with tabs Overview / Settings / Garage; Resume, Restart, Quit |
| `src/ui/SettingsPanel.jsx` | default `SettingsPanel` | `{ hud, actions, onClose }` | Reusable settings form (also used inside PauseMenu) |
| `src/ui/GaragePanel.jsx` | default `GaragePanel` | `{ hud, actions, onClose }` | Vehicle customisation + career stats |
| `src/ui/ResultsScreen.jsx` | default `ResultsScreen` | `{ hud, actions }` | Post-run summary; shown when `hud.mode.finished === true` |
| `src/ui/ui.css` | — | — | All styles, imported once from `Dashboard.jsx` |

`src/ui/index.js` re-exports all of the above. Only create files inside `src/ui/` — do not edit
`src/App.jsx`, `src/index.css`, `src/game/*`, `src/scene/*`, or `package.json`.

CSS rules:
- Every class name is prefixed `md-` (e.g. `md-hud`, `md-gauge`). No bare element selectors.
- The UI is an overlay: root element is `position: fixed; inset: 0; pointer-events: none;`.
  Interactive children re-enable `pointer-events: auto`.
- No external assets, no webfonts, no images — CSS gradients, SVG and inline data only.
- Define colours as CSS variables on `.md-ui` (`--md-accent`, `--md-warn`, `--md-danger`,
  `--md-ok`, `--md-bg`, `--md-panel`, `--md-line`, `--md-text`, `--md-dim`) so the
  colorblind setting can swap them via a `data-cb` attribute on the root (see settings).
- Design language: dark automotive glass, cyan/ice accent, tabular numerals for readouts,
  subtle borders, blur. Must look at home on a 1280×720 viewport and scale up.

## 2. HUD snapshot shape

```jsonc
{
  "mode": {
    "id": "cruise",           // "cruise" | "sprint" | "economy"
    "name": "Free Cruise",
    "description": "Endless highway …",
    "active": true,
    "finished": false,
    "paused": false,
    "timer": null,            // seconds remaining (sprint) or null
    "timerMax": null,         // seconds, for the bar
    "gates": 0,               // gates passed
    "gatesTarget": null,      // null = endless
    "elapsed": 42.6
  },
  "score": {
    "total": 1250, "distance": 820, "safe": 300, "nearMiss": 160,
    "penalty": 30, "combo": 1.4
  },
  "distance": { "tripKm": 1.23, "sessionKm": 1.23, "odoKm": 148.2 },
  "speed": {
    "kmh": 84.3, "mph": 52.4, "unit": "km/h", "display": 84,
    "limitKmh": 100, "over": false, "slip": 0.06
  },
  "engine": {
    "rpm": 2200, "redline": 6800, "maxRpm": 7600, "idle": 800,
    "gear": "D",              // "P" | "R" | "N" | "D" | "1" … "6"
    "gearNumber": 3,          // 0 for N/P, -1 for R, 1..6 forward
    "throttle": 0.42, "brake": 0, "clutch": 1,
    "running": true, "stalled": false, "torquePct": 0.31
  },
  "chassis": {
    "brake": false, "handbrake": false,
    "gLat": 0.12, "gLong": -0.04,
    "damage": 0.02,           // 0..1
    "tireWear": { "fl": 0.1, "fr": 0.1, "rl": 0.12, "rr": 0.12 },
    "abs": false, "tc": false, "esc": false, "offRoad": false
  },
  "fuel": { "liters": 42.1, "capacity": 55, "pct": 0.77 },
  "adas": {
    "acc": { "enabled": true, "active": false, "setKmh": 100, "gapLevel": 2,
             "gapMeters": 34.2, "lead": true },
    "lka": { "enabled": true, "active": true, "warning": null,   // null | "left" | "right"
             "strength": 0.3 },
    "bsm": { "enabled": true, "left": false, "right": true },
    "aeb": { "enabled": true, "warning": false, "braking": false },
    "tsr": { "enabled": true, "limitKmh": 100, "sign": "speed" }, // sign: "speed"|"stop"|"yield"|null
    "hud": { "on": true }
  },
  "lane": { "index": 1, "offset": 0.35, "departure": false, "width": 3.6 },
  "indicators": { "left": false, "right": true, "hazard": false },
  "lights": { "mode": "auto", "beams": true, "highBeam": false }, // mode: "off"|"low"|"auto"
  "weather": { "id": "clear", "label": "Clear", "wetness": 0, "rain": 0, "fog": 0.002 },
  "time": { "hours": 17.4, "label": "17:24", "phase": "day" },  // "day"|"dusk"|"night"
  "camera": {
    "mode": "chase", "name": "Chase Cam",
    "modes": [{ "id": "chase", "name": "Chase Cam" }]
  },
  "warnings": [ { "id": "ldw", "label": "LANE DEPARTURE", "severity": "warn", "icon": "lane" } ],
  "notifications": [ { "id": "n1", "text": "+120 Near miss", "tone": "good", "life": 2.4 } ],
  "profile": {
    "credits": 3200, "xp": 1450, "level": 4, "levelPct": 0.45, "levelXp": 500,
    "levelNext": 1000, "bestSprint": 6, "bestEconomy": 7.4, "totalKm": 148.2,
    "bestCruiseKm": 22.1
  },
  "garage": {
    "paint": "#1e40af", "accent": "#0ea5e9", "rim": "#e5e7eb",
    "spoiler": true, "underglow": null, "tint": 0.35, "wheelSize": 1,
    "items": [
      { "id": "paint-azure", "name": "Azure Blue", "kind": "paint",
        "value": "#1e40af", "cost": 0, "owned": true, "active": true }
    ]
  },
  "settings": {
    "units": "metric",             // "metric" | "imperial"
    "gearbox": "auto",             // "auto" | "manual"
    "assists": "full",             // "full" | "sport" | "off"
    "quality": "high",             // "low" | "medium" | "high"
    "mirrors": true,
    "mirrorQuality": "high",
    "cameraShake": true,
    "colorblind": "none",          // "none" | "protanopia" | "deuteranopia" | "tritanopia"
    "volume": 0.7,
    "traffic": 0.6,                // 0..1 density
    "weather": "clear",            // "clear" | "rain" | "storm" | "fog" | "snow"
    "timeOfDay": 17.4,             // 0..24
    "fov": 60,
    "showControls": true,
    "hudScale": 1,
    "autopilot": false
  },
  "minimap": {
    "range": 140,                  // metres from centre to edge (vertical)
    "laneCenters": [-3.6, 0, 3.6], // metres right of centreline
    "roadHalfWidth": 12.6,
    "cars": [ { "x": 2.1, "y": 42.0, "w": 1.9, "dir": 1, "brake": false, "player": false } ],
    "gates": [ { "y": 120, "x": 0 } ]
  },
  "view": {
    "paused": false, "fps": 60, "menu": false,
    "toast": null
  }
}
```

Notes for the UI:
- `hud.mode.finished` ⇒ render `ResultsScreen` instead of the HUD.
- `hud.view.menu` is handled by `App`, not by `Dashboard`.
- Warnings are already prioritised; render them as compact stacked alerts, with
  `severity === "critical"` flashing.
- Notifications have a `life` (seconds left) — fade them.
- ADAS toggles: `actions.toggleAdas("acc" | "lka" | "bsm" | "aeb" | "tsr")`.
- Gear lever in automatic mode: read-only display. In manual mode the HUD shows
  `SHIFT ↑ / ↓` hints.

## 3. Actions (stable object, all methods callable any time)

```js
actions = {
  start(modeId),            // "cruise" | "sprint" | "economy"
  pause(), resume(), restart(), quitToMenu(),
  setSetting(key, value),   // keys of hud.settings; value already coerced
  setCamera(modeId), cycleCamera(),
  toggleAdas(key),           // "acc" | "lka" | "bsm" | "aeb" | "tsr"
  accGap(),                  // cycle ACC following distance
  accSpeed(deltaKmh),
  toggleGearbox(),           // auto <-> manual
  shiftUp(), shiftDown(),
  toggleLights(), toggleHighBeam(),
  toggleIndicator(side),     // "left" | "right"
  toggleHazard(),
  horn(),
  refuel(), repair(),
  buyItem(id),               // garage item id; spends credits
  applyItem(id),             // select owned item
  dismissNotification(id),
  requestPointerLock?        // not used
}
```

## 4. Key bindings shown in the controls panel

`W/↑` throttle · `S/↓` brake/reverse · `A/D` steer · `Space` handbrake ·
`Shift` clutch (manual) · `E/Q` shift up/down · `C` camera · `L` lights ·
`H` horn · `Tab` indicators · `M` mirror toggle · `P/Esc` pause · `R` reset car.
