// MasterDrive 3D game engine.
//
// Owns the whole simulation: road, player vehicle, traffic, ADAS, audio,
// session/scoring rules and persistence. The React layer only reads the HUD
// snapshot it publishes and calls its action methods.

import {
  CAMERA_MODES,
  DEFAULT_VEHICLE_ID,
  GARAGE_ITEMS,
  LANE_CENTERS_LEFT_TO_RIGHT,
  MODES,
  ROAD,
  SPEED_LIMITS,
  TIME_PRESETS,
  VEHICLE_CATEGORIES,
  VEHICLES,
  WEATHER,
  levelFromXp,
  nextTimePreset,
  timePresetAt,
  timePresetHours,
  vehicleById,
  vehicleSpec,
} from "./constants.js";
import { Road } from "./road.js";
import { Vehicle } from "./vehicle.js";
import { Traffic } from "./traffic.js";
import { Adas } from "./adas.js";
import { Autopilot } from "./autopilot.js";
import { AudioEngine } from "./audio.js";
import { loadProfile, profileLevel, saveProfile } from "./storage.js";

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => clamp(v, 0, 1);

function formatClock(hours) {
  const h = ((hours % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function timePhase(hours) {
  if (hours < 5.5 || hours >= 20.5) return "night";
  if (hours < 8 || hours >= 18) return "dusk";
  return "day";
}

let notificationSeq = 0;

export class GameEngine {
  constructor() {
    this.road = new Road();
    this.traffic = new Traffic(this.road);
    this.adas = new Adas();
    this.autopilot = new Autopilot();
    this.audio = new AudioEngine();

    this.profile = loadProfile();
    this.settings = this.profile.settings;
    this.garage = this.profile.garage;
    this.vehicleId = vehicleById(this.profile.vehicle) ? this.profile.vehicle : DEFAULT_VEHICLE_ID;
    this.profile.vehicle = this.vehicleId;
    this.vehicle = new Vehicle(vehicleSpec(this.vehicleId));

    this.mode = "menu"; // menu | driving | paused | results
    this.modeId = this.profile.lastMode || "cruise";
    this.camera = "chase";
    this.shake = 0;
    this.fps = 60;
    this.menuTime = 0;
    this.hudTimer = 0;
    this.hud = null;
    this.listeners = new Set();

    this.weather = this.settings.weather in WEATHER ? this.settings.weather : "clear";
    this.time = this.settings.timeOfDay;
    this.displayTime = this.time;
    this.wetness = WEATHER[this.weather].wetness;
    this.lightsMode = "auto";
    this.highBeams = false;
    this.indicators = { left: false, right: false, hazard: false };
    this.hornOn = false;

    this.input = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: 0 };
    // Pointer/touch input from the on-screen wheel and pedals.
    this.driveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
    this.keys = {};
    this.lastAxis = 0;
    this.session = null;
    this.notifications = [];
    this.collisionCooldown = 0;
    this.overTimer = 0;
    this.wrongWayTimer = 0;
    this.shoulderTimer = 0;
    this.padShift = { up: false, down: false };
    this.attached = false;

    this.vehicle.setGearMode(this.settings.gearbox);
    this._parkForMenu();
    this._bindKeyHandlers();
    this.hud = this.buildHud();
  }

  // ---------------------------------------------------------------- lifecycle

  attach() {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    window.addEventListener("blur", this._onBlur);
    const unlock = () => this.audio.start();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    this.audio.setVolume(this.settings.volume);
  }

  detach() {
    if (!this.attached) return;
    this.attached = false;
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    window.removeEventListener("blur", this._onBlur);
    this.keys = {};
    this.clearDriveInput();
  }

  subscribeHud(fn) {
    this.listeners.add(fn);
    fn(this.hud || this.buildHud());
    return () => this.listeners.delete(fn);
  }

  emitHud() {
    this.hud = this.buildHud();
    for (const fn of this.listeners) fn(this.hud);
  }

  // -------------------------------------------------------------------- input

  _bindKeyHandlers() {
    this._onKeyDown = (e) => this._handleKey(e, true);
    this._onKeyUp = (e) => this._handleKey(e, false);
    this._onBlur = () => {
      this.keys = {};
    };
  }

  _handleKey(e, down) {
    const code = e.code;
    const gameActive = this.mode === "driving" || this.mode === "paused" || this.mode === "results";
    if (!gameActive && !(this.mode === "menu" && down)) return;

    // Prevent scrolling / focus jumps for game keys.
    if (
      ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(code) &&
      this.mode !== "menu"
    ) {
      e.preventDefault();
    }

    const keys = this.keys;
    switch (code) {
      case "KeyW":
      case "ArrowUp":
        keys.throttle = down;
        return;
      case "KeyS":
      case "ArrowDown":
        keys.brake = down;
        return;
      case "KeyA":
      case "ArrowLeft":
        keys.left = down;
        return;
      case "KeyD":
      case "ArrowRight":
        keys.right = down;
        return;
      case "Space":
        keys.handbrake = down;
        return;
      case "ShiftLeft":
      case "ShiftRight":
        keys.clutch = down;
        return;
      case "KeyH":
        keys.horn = down;
        this.hornOn = down;
        this.audio.horn(down);
        return;
      default:
        break;
    }

    if (!down) return;

    switch (code) {
      case "Escape":
      case "KeyP":
        if (this.mode === "driving") this.pause();
        else if (this.mode === "paused") this.resume();
        else if (this.mode === "results") this.quitToMenu();
        break;
      case "KeyC":
        this.cycleCamera();
        break;
      case "KeyR":
        this.respawnVehicle();
        break;
      case "KeyE":
        this.vehicle.shiftUp();
        this.audio.beep("shift");
        break;
      case "KeyQ":
        this.vehicle.shiftDown();
        this.audio.beep("shift");
        break;
      case "KeyM":
        this.setSetting("mirrors", !this.settings.mirrors);
        break;
      case "KeyG":
        this.toggleGearbox();
        break;
      case "KeyL":
        this.toggleLights();
        break;
      case "KeyK":
        this.toggleHighBeam();
        break;
      case "Tab":
        this.toggleHazard();
        break;
      case "KeyZ":
        this.toggleIndicator("left");
        break;
      case "KeyX":
        this.toggleIndicator("right");
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4":
      case "Digit5":
      case "Digit6":
        if (this.vehicle.gearMode === "manual") {
          this.vehicle.selectGear(Number(code.slice(5)));
          this.audio.beep("shift");
        }
        break;
      case "Digit0":
        this.setRange("P");
        break;
      case "KeyN":
        this.setRange("N");
        break;
      case "KeyB":
        this.setRange("R");
        break;
      case "KeyV":
        this.setRange("D");
        break;
      case "KeyU":
        this.toggleAutopilot();
        break;
      case "KeyT":
        this.cycleTimeOfDay();
        break;
      default:
        break;
    }
  }

  /**
   * Merge pointer/touch axes from the on-screen controls. Values use the same
   * normalised convention as the keyboard: steer +1 turns left, throttle and
   * brake run from 0 to 1.
   */
  setDriveInput(input) {
    if (!input || typeof input !== "object") return;
    const drive = this.driveInput;
    if (typeof input.throttle === "number") drive.throttle = clamp01(input.throttle);
    if (typeof input.brake === "number") drive.brake = clamp01(input.brake);
    if (typeof input.steer === "number") drive.steer = clamp(input.steer, -1, 1);
    if (typeof input.handbrake === "boolean") drive.handbrake = input.handbrake;
  }

  clearDriveInput() {
    this.driveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  }

  _readInput(dt) {
    const keys = this.keys;
    let throttle = keys.throttle ? 1 : 0;
    let brake = keys.brake ? 1 : 0;
    let steer = 0;
    if (keys.left) steer += 1;
    if (keys.right) steer -= 1;
    let handbrake = !!keys.handbrake;
    let clutch = keys.clutch ? 1 : 0;

    // Gamepad (first connected pad).
    if (navigator.getGamepads) {
      const pads = navigator.getGamepads();
      const pad = pads && pads[0];
      if (pad) {
        const axes = pad.axes || [];
        const buttons = pad.buttons || [];
        const stick = Math.abs(axes[0] || 0) > 0.12 ? -axes[0] : 0;
        if (stick !== 0) steer = stick;
        const rt = buttons[7] ? buttons[7].value || 0 : 0;
        const lt = buttons[6] ? buttons[6].value || 0 : 0;
        if (rt > 0.03) throttle = Math.max(throttle, rt);
        if (lt > 0.03) brake = Math.max(brake, lt);
        if (buttons[0] && buttons[0].pressed) handbrake = true;
        if (buttons[1] && buttons[1].pressed) clutch = 1;
        const rb = !!(buttons[5] && buttons[5].pressed);
        const lb = !!(buttons[4] && buttons[4].pressed);
        if (rb && !this.padShift.up) this.vehicle.shiftUp();
        if (lb && !this.padShift.down) this.vehicle.shiftDown();
        this.padShift.up = rb;
        this.padShift.down = lb;
      }
    }

    // On-screen wheel and pedals are analog already; let them win over the
    // digital keyboard when the driver is using them.
    const direct = this.driveInput;
    if (direct.throttle > 0.001) throttle = Math.max(throttle, direct.throttle);
    if (direct.brake > 0.001) brake = Math.max(brake, direct.brake);
    if (Math.abs(direct.steer) > 0.001) steer = clamp(direct.steer, -1, 1);
    if (direct.handbrake) handbrake = true;

    const tRate = 9;
    this.input.throttle = clamp01(
      this.input.throttle + clamp(throttle - this.input.throttle, -tRate * dt, tRate * dt)
    );
    this.input.brake = clamp01(
      this.input.brake + clamp(brake - this.input.brake, -12 * dt, 12 * dt)
    );
    this.input.steer = clamp(steer, -1, 1);
    this.input.handbrake = handbrake;
    this.input.clutch = clutch;
  }

  // ------------------------------------------------------------------- actions

  start(modeId = this.modeId) {
    const mode = MODES[modeId] ? modeId : "cruise";
    this.modeId = mode;
    this.profile.lastMode = mode;
    this.mode = "driving";
    this.session = this._createSession(mode);
    this.adas.reset();
    this.notifications = [];
    this.indicators = { left: false, right: false, hazard: false };
    this.collisionCooldown = 0;
    this.overTimer = 0;
    this.shoulderTimer = 0;
    this.shake = 0;
    this.camera = "chase";
    this.clearDriveInput();

    const v = this.vehicle;
    v.reset(ROAD.startS, ROAD.laneCenters[ROAD.startLane], this.road.heading(ROAD.startS));
    v.setGearMode(this.settings.gearbox);
    v.gear = this.settings.gearbox === "manual" ? 1 : -2;
    v.fuel = MODES[mode].fuel !== null ? MODES[mode].fuel : v.spec.fuel.capacity;
    this.session.startFuel = v.fuel;
    this.autopilot.reset();
    this.autopilotState = null;
    if (this.settings.autopilot) this.autopilot.engage(this.road, v);

    this.traffic.setDensity(this.settings.traffic);
    this.traffic.ignorePlayer = false;
    this.traffic.reset(ROAD.startS);
    this.lightsMode = "auto";
    this.displayTime = this.settings.timeOfDay;
    this.audio.start();
    this.audio.beep("sign");

    this.pushNotification(`${MODES[mode].name} started`, "info");
    this.emitHud();
  }

  restart() {
    this.start(this.modeId);
  }

  pause() {
    if (this.mode !== "driving") return;
    this.mode = "paused";
    this.audio.horn(false);
    this.emitHud();
  }

  resume() {
    if (this.mode !== "paused") return;
    this.mode = "driving";
    this.emitHud();
  }

  quitToMenu() {
    if (this.mode === "driving" || this.mode === "paused") {
      this._finish("quit", false);
    }
    this.mode = "menu";
    this.session = null;
    this.notifications = [];
    this.input = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: 0 };
    this.clearDriveInput();
    this._parkForMenu();
    this.emitHud();
  }

  _parkForMenu() {
    const s = ROAD.startS;
    this.vehicle.reset(s, ROAD.pavedEdge - 1.0, this.road.heading(s));
    this.vehicle.gear = -2;
    this.vehicle.tireWear = { fl: 0.02, fr: 0.02, rl: 0.02, rr: 0.02 };
    this.traffic.reset(s);
    this.traffic.ignorePlayer = true;
    this.traffic.setDensity(this.settings.traffic);
  }

  setCamera(modeId) {
    if (CAMERA_MODES.some((m) => m.id === modeId)) {
      this.camera = modeId;
      this.emitHud();
    }
  }

  cycleCamera() {
    const index = CAMERA_MODES.findIndex((m) => m.id === this.camera);
    this.camera = CAMERA_MODES[(index + 1) % CAMERA_MODES.length].id;
    this.emitHud();
  }

  toggleAdas(key) {
    if (key === "autopilot") {
      this.toggleAutopilot();
      return;
    }
    this.adas.toggle(key);
    this.pushNotification(
      `${key.toUpperCase()} ${this.adas.enabled[key] ? "on" : "off"}`,
      "info"
    );
    this.emitHud();
  }

  /** Engage or release the highway autopilot (lane keep + overtaking). */
  toggleAutopilot() {
    const next = !this.settings.autopilot;
    this.settings.autopilot = next;
    if (next) {
      this.autopilot.engage(this.road, this.vehicle);
      this.adas.setEnabled("acc", true);
      this.adas.setEnabled("lka", true);
      this.pushNotification("Autopilot engaged", "good");
    } else {
      this.autopilot.reset();
      this.autopilotState = null;
      this.pushNotification("Autopilot released", "info");
    }
    saveProfile(this.profile);
    this.emitHud();
  }

  /** Cycle the day/night preset: day → dusk → night → day. */
  cycleTimeOfDay() {
    const next = nextTimePreset(timePresetAt(this.settings.timeOfDay));
    this.setSetting("timeOfDay", timePresetHours(next));
    const preset = TIME_PRESETS.find((p) => p.id === next);
    this.pushNotification(`${preset ? preset.label : "Time"} lighting`, "info");
  }

  /** Jump straight to a named lighting preset. */
  setTimeOfDay(presetId) {
    const preset = TIME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    this.setSetting("timeOfDay", preset.hours);
    this.pushNotification(`${preset.label} lighting`, "info");
  }

  accGap() {
    this.adas.cycleGap();
    this.emitHud();
  }

  accSpeed(delta) {
    this.adas.adjustSpeed(delta);
    this.emitHud();
  }

  toggleGearbox() {
    const next = this.settings.gearbox === "manual" ? "auto" : "manual";
    this.setSetting("gearbox", next);
    this.vehicle.setGearMode(next);
    if (next === "manual" && this.vehicle.gear <= 0) this.vehicle.gear = 1;
    this.pushNotification(`${next === "auto" ? "Automatic" : "Manual"} transmission`, "info");
  }

  /** Select a drivetrain range: "P" | "R" | "N" | "D" (auto) or a gear (manual). */
  setRange(range) {
    if (this.mode !== "driving" && this.mode !== "paused") return;
    this.vehicle.selectRange(range);
    this.audio.beep("shift");
    this.emitHud();
  }

  shiftUp() {
    this.vehicle.shiftUp();
    this.audio.beep("shift");
  }

  shiftDown() {
    this.vehicle.shiftDown();
    this.audio.beep("shift");
  }

  toggleLights() {
    this.lightsMode = this.lightsMode === "auto" ? "off" : this.lightsMode === "off" ? "low" : "auto";
    this.emitHud();
  }

  toggleHighBeam() {
    this.highBeams = !this.highBeams;
    this.emitHud();
  }

  toggleIndicator(side) {
    if (!this.indicators[side] && this.indicators.hazard) {
      this.indicators = { left: false, right: false, hazard: false };
    }
    this.indicators[side] = !this.indicators[side];
    this.emitHud();
  }

  toggleHazard() {
    const hazard = !this.indicators.hazard;
    this.indicators = { left: hazard, right: hazard, hazard };
    this.emitHud();
  }

  horn() {
    this.audio.horn(true);
    window.setTimeout(() => this.audio.horn(false), 350);
  }

  respawnVehicle() {
    if (this.mode !== "driving") return;
    const v = this.vehicle;
    const lane = this.road.laneIndexAt(v.t);
    const keep = {
      fuel: v.fuel,
      tireWear: { ...v.tireWear },
      damage: v.damage,
      odometer: v.odometer,
      trip: v.trip,
    };
    v.reset(v.s, ROAD.laneCenters[lane], this.road.heading(v.s), this.settings.gearbox);
    v.fuel = keep.fuel;
    v.tireWear = keep.tireWear;
    v.damage = keep.damage;
    v.odometer = keep.odometer;
    v.trip = keep.trip;
    v.gear = this.settings.gearbox === "manual" ? 1 : 1;
    this.session.timer = this.session.timer === null ? null : Math.max(0, this.session.timer);
    this.pushNotification("Vehicle reset", "info");
    this.emitHud();
  }

  refuel() {
    if (this.session && this.session.modeId === "economy" && this.mode !== "menu") {
      this.pushNotification("No refuelling allowed on an economy run", "warn");
      return;
    }
    const v = this.vehicle;
    const missing = Math.max(0, v.spec.fuel.capacity - v.fuel);
    const cost = Math.round(missing * 14);
    if (missing < 0.5) {
      this.pushNotification("Fuel tank is already full", "info");
      return;
    }
    if (this.profile.credits < cost) {
      this.pushNotification("Not enough credits to refuel", "warn");
      return;
    }
    this.profile.credits -= cost;
    v.fuel = v.spec.fuel.capacity;
    saveProfile(this.profile);
    this.pushNotification(`Refuelled for ${cost} credits`, "good");
    this.emitHud();
  }

  repair() {
    const v = this.vehicle;
    const cost = Math.round(v.damage * 1400 + 120);
    if (v.damage < 0.01) {
      this.pushNotification("Vehicle is already in perfect condition", "info");
      return;
    }
    if (this.profile.credits < cost) {
      this.pushNotification("Not enough credits for repairs", "warn");
      return;
    }
    this.profile.credits -= cost;
    v.damage = 0;
    v.tireWear = { fl: 0.02, fr: 0.02, rl: 0.02, rr: 0.02 };
    saveProfile(this.profile);
    this.pushNotification(`Repaired for ${cost} credits`, "good");
    this.emitHud();
  }

  setVehicle(id) {
    if (this.mode !== "menu") return;
    const item = vehicleById(id);
    if (!item || id === this.vehicleId) return;
    this.vehicleId = id;
    this.profile.vehicle = id;
    this.vehicle.setSpec(vehicleSpec(id));
    saveProfile(this.profile);
    this._parkForMenu();
    this.emitHud();
  }

  setSetting(key, value) {
    if (!(key in this.settings)) return;
    this.settings[key] = value;
    switch (key) {
      case "weather":
        this.weather = value in WEATHER ? value : "clear";
        break;
      case "gearbox":
        if (this.vehicle.gearMode !== value) this.vehicle.setGearMode(value);
        break;
      case "volume":
        this.audio.setVolume(value);
        break;
      case "traffic":
        this.traffic.setDensity(value);
        break;
      case "timeOfDay":
        this.time = value;
        break;
      case "autopilot":
        if (value) {
          this.autopilot.engage(this.road, this.vehicle);
          this.adas.setEnabled("acc", true);
          this.adas.setEnabled("lka", true);
        } else {
          this.autopilot.reset();
          this.autopilotState = null;
        }
        break;
      default:
        break;
    }
    saveProfile(this.profile);
    this.emitHud();
  }

  buyItem(id) {
    const item = GARAGE_ITEMS.find((i) => i.id === id);
    if (!item) return;
    const owned = this.profile.garage.owned;
    if (owned.includes(id)) {
      this.applyItem(id);
      return;
    }
    if (this.profile.credits < item.cost) {
      this.pushNotification(`Need ${item.cost - this.profile.credits} more credits`, "warn");
      this.emitHud();
      return;
    }
    this.profile.credits -= item.cost;
    owned.push(id);
    this._applyGarageItem(item);
    saveProfile(this.profile, true);
    this.pushNotification(`Unlocked ${item.name}`, "good");
    this.emitHud();
  }

  applyItem(id) {
    const item = GARAGE_ITEMS.find((i) => i.id === id);
    if (!item) return;
    if (!this.profile.garage.owned.includes(id)) return;
    this._applyGarageItem(item);
    if (item.kind === "spoiler") {
      this.garage.spoiler = !this.garage.spoiler;
    }
    saveProfile(this.profile);
    this.emitHud();
  }

  _applyGarageItem(item) {
    switch (item.kind) {
      case "paint":
        this.garage.paint = item.value;
        break;
      case "rim":
        this.garage.rim = item.value;
        break;
      case "underglow":
        this.garage.underglow = item.value;
        break;
      case "spoiler":
        this.garage.spoiler = true;
        break;
      default:
        break;
    }
  }

  dismissNotification(id) {
    this.notifications = this.notifications.filter((n) => n.id !== id);
    this.emitHud();
  }

  pushNotification(text, tone = "info") {
    this.notifications.push({
      id: `n${++notificationSeq}`,
      text,
      tone,
      life: 2.8,
    });
    if (this.notifications.length > 5) this.notifications.shift();
  }

  // ------------------------------------------------------------------ session

  _createSession(modeId) {
    const mode = MODES[modeId];
    return {
      modeId,
      mode,
      elapsed: 0,
      timer: mode.timer !== null ? mode.timer : null,
      timerMax: mode.timer !== null ? mode.timer : null,
      gates: 0,
      nextGate: mode.gateSpacing ? ROAD.startS + mode.gateSpacing : Infinity,
      gateSpacing: mode.gateSpacing,
      scoreDistance: 0,
      scoreSafe: 0,
      scoreNearMiss: 0,
      penalty: 0,
      combo: 1,
      safeTime: 0,
      distanceKm: 0,
      infractions: { speed: 0, offroad: 0, collision: 0, wrongWay: 0 },
      finished: false,
      result: null,
      startFuel: null,
    };
  }

  totalScore() {
    const s = this.session;
    if (!s) return 0;
    const total =
      s.scoreDistance + s.scoreSafe + s.scoreNearMiss - s.penalty + s.gates * 100;
    return Math.max(0, Math.round(total));
  }

  _finish(reason, showResults = true) {
    const s = this.session;
    if (!s || s.finished) return;
    s.finished = true;
    const distanceKm = this.vehicle.trip / 1000;
    const score = this.totalScore();
    const credits = Math.round(score / 8 + distanceKm * 3 + s.gates * 20);
    const xp = Math.round(score / 5 + distanceKm * 4 + s.gates * 30);
    const fuelUsed = Math.max(0, (s.startFuel || 0) - this.vehicle.fuel);
    const economy = distanceKm > 0.05 ? (fuelUsed / distanceKm) * 100 : 0;

    let best = false;
    if (s.modeId === "sprint" && s.gates > this.profile.bestSprint) {
      this.profile.bestSprint = s.gates;
      best = true;
    }
    if (s.modeId === "economy" && distanceKm > this.profile.bestEconomy) {
      this.profile.bestEconomy = distanceKm;
      best = true;
    }
    if (distanceKm > this.profile.bestCruiseKm) {
      this.profile.bestCruiseKm = distanceKm;
    }
    this.profile.credits += credits;
    this.profile.xp += xp;
    this.profile.drives += 1;
    this.profile.totalKm += distanceKm;
    s.result = {
      modeId: s.modeId,
      modeName: s.mode.name,
      reason,
      distanceKm,
      score,
      credits,
      xp,
      gates: s.gates,
      elapsed: s.elapsed,
      infractions: s.infractions,
      fuelUsed,
      economy,
      best,
    };
    saveProfile(this.profile, true);
    if (showResults) {
      this.mode = "results";
      this.audio.beep(s.modeId === "sprint" ? "warn" : "sign");
    }
    this.emitHud();
  }

  // ------------------------------------------------------------------- update

  update(dtRaw) {
    const dt = Math.min(Math.max(dtRaw, 0.0005), 0.1);
    this.fps = this.fps * 0.92 + (1 / dt) * 0.08;

    if (this.mode === "driving") this._updateDriving(dt);
    else if (this.mode === "menu") this._updateMenu(dt);

    if (this.mode === "driving" || this.mode === "menu") {
      this.shake = Math.max(0, this.shake - dt * 2.4);
      this.displayTime += (this.settings.timeOfDay - this.displayTime) * Math.min(1, dt * 3);
      this.time = this.settings.timeOfDay;
      this.wetness += (WEATHER[this.weather].wetness - this.wetness) * Math.min(1, dt * 1.5);
      this._updateAudio();
      this.hudTimer += dt;
      if (this.hudTimer >= 0.066) {
        this.hudTimer = 0;
        this.emitHud();
      }
    }
  }

  _updateMenu(dt) {
    this.menuTime += dt;
    const v = this.vehicle;
    v.rpm = v.spec.engine.idleRpm + Math.sin(this.menuTime * 2.2) * 22;
    v.engineOn = true;
    this.input.throttle = 0;
    this.input.brake = 0;
    this.input.steer = 0;
    this.traffic.update(dt, { s: v.s, t: v.t, speed: 0 });
  }

  _updateDriving(dt) {
    const v = this.vehicle;
    const road = this.road;
    const session = this.session;
    if (!session) return;

    this._readInput(dt);
    const weather = WEATHER[this.weather] || WEATHER.clear;

    const adasResult = this.adas.update(dt, {
      vehicle: v,
      road,
      traffic: this.traffic,
      indicators: this.indicators,
      settings: this.settings,
      input: this.input,
    });
    for (const beep of adasResult.beeps) {
      if (beep.type === "lane") this.audio.beep("lane");
      else if (beep.type === "collision") this.audio.beep("collision");
      else if (beep.type === "warn") this.audio.beep("warn");
      else if (beep.type === "sign") this.audio.beep("sign");
    }

    let throttle = this.input.throttle;
    let brake = this.input.brake;
    let steer = this.input.steer;
    if (adasResult.adas.acc.active) {
      throttle = Math.max(throttle, adasResult.assist.throttle);
      brake = Math.max(brake, adasResult.assist.brake);
    }
    if (adasResult.adas.aeb.braking) {
      throttle = 0;
      brake = 1;
    }
    steer = clamp(steer + adasResult.assist.steer, -1, 1);

    // Highway autopilot drives the car itself: it owns the pedals and the wheel
    // unless the driver is actively overriding it.
    let auto = null;
    if (this.settings.autopilot) {
      auto = this.autopilot.update(dt, {
        vehicle: v,
        road,
        traffic: this.traffic,
        input: this.input,
        cruiseKmh: this.adas.accSetKmh,
      });
      if (auto.active) {
        throttle = auto.assist.throttle;
        brake = auto.assist.brake;
        steer = auto.assist.steer;
        if (auto.indicator) {
          this.indicators = {
            left: auto.indicator === "left",
            right: auto.indicator === "right",
            hazard: false,
          };
        }
      }
    }
    this.autopilotState = auto;

    // Substep the vehicle model so the tyres, gearbox and integration behave
    // the same at 30, 60 or 144 Hz. A single clamped step used to throw away
    // time on slow frames, which made the car lurch under load.
    const steps = Math.min(5, Math.max(1, Math.ceil(dt / 0.02)));
    const subDt = dt / steps;
    const events = [];
    for (let i = 0; i < steps; i += 1) {
      v.step(
        subDt,
        {
          throttle,
          brake,
          steer,
          handbrake: this.input.handbrake,
          clutch: this.input.clutch,
        },
        { road, grip: weather.grip, assists: this.settings.assists }
      );
      if (v.events.length) events.push(...v.events);
    }

    for (const ev of events) {
      if (ev.type === "impact") {
        this.shake = Math.min(1, 0.25 + ev.strength * 0.06);
        this.audio.impact(ev.strength);
        session.penalty += 40;
      } else if (ev.type === "stall") {
        this.pushNotification("Engine stalled — press clutch and throttle", "warn");
        this.audio.beep("warn");
      } else if (ev.type === "start") {
        this.pushNotification("Engine restarted", "info");
      }
    }

    this.traffic.update(dt, {
      s: v.s,
      t: v.t,
      speed: Math.max(0, v.u),
    });

    this._checkCollisions(dt);
    this._updateScoring(dt, adasResult);

    this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    for (const note of this.notifications) note.life -= dt;
    this.notifications = this.notifications.filter((n) => n.life > 0);
  }

  _checkCollisions(dt) {
    if (this.collisionCooldown > 0) return;
    const v = this.vehicle;
    const hit = this.traffic.overlaps(v.s, v.t, 2.25, 0.98);
    if (!hit) return;

    const relSpeed = Math.abs(v.u - hit.speed * hit.dir);
    const severity = clamp(relSpeed / 28, 0.15, 1);
    v.u *= 0.32;
    v.damage = clamp01(v.damage + 0.015 + severity * 0.055);
    v.s -= Math.sign(hit.s - v.s || 1) * 0.9;
    const side = hit.t - v.t;
    v.t += (side > 0 ? -1 : 1) * 0.55;
    if (side > 0) v.t = Math.max(v.t, ROAD.medianHalfWidth + 0.95);
    hit.speed *= 0.75;
    hit.brake = true;

    this.session.penalty += 280;
    this.session.combo = 1;
    this.session.infractions.collision += 1;
    this.collisionCooldown = 1.4;
    this.shake = Math.min(1, 0.35 + severity);
    this.audio.impact(severity);
    this.pushNotification("COLLISION  −280", "bad");
  }

  _updateScoring(dt, adasResult) {
    const v = this.vehicle;
    const s = this.session;
    s.elapsed += dt;
    s.distanceKm = v.trip / 1000;
    s.scoreDistance = Math.floor(s.distanceKm * 100);

    const limit = adasResult.adas.tsr.limitKmh;
    const kmh = v.speedKmh;
    const over = kmh > limit + 5;
    if (over) {
      s.penalty += dt * 9;
      this.overTimer += dt;
      if (this.overTimer > 1.2) {
        s.infractions.speed += 1;
        this.overTimer = 0;
      }
    } else {
      this.overTimer = Math.max(0, this.overTimer - dt);
      s.safeTime += dt;
      s.scoreSafe = Math.floor(s.safeTime * 5);
    }

    if (v.shoulder) {
      this.shoulderTimer += dt;
      s.penalty += dt * 12;
      if (this.shoulderTimer > 1.5) {
        s.infractions.offroad += 1;
        this.shoulderTimer = 0;
      }
    } else {
      this.shoulderTimer = Math.max(0, this.shoulderTimer - dt);
    }
    if (v.wrongWay) {
      this.wrongWayTimer += dt;
      s.penalty += dt * 20;
      if (this.wrongWayTimer > 3) {
        s.infractions.wrongWay += 1;
        this.wrongWayTimer = 0;
      }
    } else {
      this.wrongWayTimer = 0;
    }

    // Near misses: passing traffic closely at speed.
    for (const car of this.traffic.cars) {
      if (car.dir < 0) continue;
      const ds = Math.abs(car.s - v.s);
      const lat = Math.abs(car.t - v.t);
      if (ds < 5.5 && lat > 1.55 && lat < 3.4 && Math.abs(v.u) > 16) {
        const now = s.elapsed;
        if (!car.lastNearMiss || now - car.lastNearMiss > 8) {
          car.lastNearMiss = now;
          s.scoreNearMiss += Math.round(120 * s.combo);
          s.combo = Math.min(3, s.combo + 0.15);
          this.pushNotification(`NEAR MISS  +${Math.round(120 * s.combo)}`, "good");
          this.audio.beep("shift");
        }
      }
    }

    // Combo recovers slowly while clean.
    s.combo = Math.min(3, s.combo + dt * 0.012);

    // Mode-specific rules.
    if (s.modeId === "sprint") {
      s.timer = Math.max(0, s.timer - dt);
      if (v.s > s.nextGate) {
        s.gates += 1;
        s.timer = Math.min(s.timerMax, s.timer + MODES.sprint.timeBonus);
        s.nextGate += MODES.sprint.gateSpacing;
        this.pushNotification(`CHECKPOINT ${s.gates}  +${MODES.sprint.timeBonus}s`, "good");
        this.audio.beep("shift");
      }
      if (s.timer <= 0) {
        this._finish("time");
        return;
      }
    }
    if (s.modeId === "economy") {
      if (s.timer !== null) {
        s.timer = Math.max(0, s.timer - dt);
        if (s.timer <= 0) {
          this._finish("time");
          return;
        }
      }
      if (v.fuel <= 0.02) {
        this._finish("fuel");
        return;
      }
    }
  }

  _updateAudio() {
    const v = this.vehicle;
    this.audio.update({
      rpm: v.rpm,
      throttle: this.input.throttle,
      speed: v.u,
      slip: v.slip,
      braking: v.brake > 0.05,
      engineOn: v.engineOn && !v.stalled,
      rain: WEATHER[this.weather].rain,
      wetness: this.wetness,
    });
  }

  gates() {
    const s = this.session;
    if (!s || s.modeId !== "sprint" || s.finished) return [];
    const list = [];
    for (let i = 0; i < 4; i++) {
      const gateS = s.nextGate + i * s.gateSpacing;
      list.push({ s: gateS, index: s.gates + i + 1 });
    }
    return list;
  }

  // --------------------------------------------------------------------- HUD

  buildHud() {
    const v = this.vehicle;
    const s = this.session;
    const mode = MODES[this.modeId] || MODES.cruise;
    const currentVehicle = vehicleById(this.vehicleId) || VEHICLES[0];
    const settings = this.settings;
    const imperial = settings.units === "imperial";
    const weather = WEATHER[this.weather] || WEATHER.clear;
    const adas = this.adas;
    const laneIndex = this.road.laneIndexAt(v.t);
    const laneCenter = ROAD.laneCenters[laneIndex];
    const laneOffset = v.t - laneCenter;
    const fuelPct = clamp01(v.fuel / v.spec.fuel.capacity);
    const damage = clamp01(v.damage);
    const kmh = v.speedKmh;
    const limit = adas.limitKmh;
    const over = kmh > limit + 5;
    const auto = this.autopilotState;
    const beamsOn =
      this.lightsMode === "low" ||
      (this.lightsMode === "auto" &&
        (this.displayTime < 7.2 || this.displayTime > 17.8 || weather.wetness > 0.4));

    const warnings = [];
    if (v.wrongWay && this.mode === "driving") {
      warnings.push({ id: "wrongway", label: "WRONG WAY", severity: "critical", icon: "wrongway" });
    }
    if (adas.aebBraking) {
      warnings.push({ id: "aeb", label: "AEB BRAKING", severity: "critical", icon: "aeb" });
    } else if (adas.aebWarning) {
      warnings.push({ id: "fcw", label: "COLLISION WARNING", severity: "warn", icon: "collision" });
    }
    if (adas.laneWarning) {
      warnings.push({
        id: "ldw",
        label: "LANE DEPARTURE",
        severity: "warn",
        icon: "lane",
        side: adas.laneWarning,
      });
    }
    if (over) {
      warnings.push({ id: "speed", label: "OVER SPEED LIMIT", severity: "warn", icon: "speed" });
    }
    if (v.stalled) {
      warnings.push({ id: "stall", label: "ENGINE STALLED", severity: "critical", icon: "stall" });
    }
    if (!v.engineOn && v.fuel <= 0.02 && this.mode === "driving") {
      warnings.push({ id: "fuel", label: "OUT OF FUEL", severity: "critical", icon: "fuel" });
    } else if (fuelPct < 0.09 && this.mode === "driving") {
      warnings.push({ id: "fuel", label: "LOW FUEL", severity: "warn", icon: "fuel" });
    }
    if (damage > 0.7) {
      warnings.push({ id: "damage", label: "SEVERE DAMAGE", severity: "critical", icon: "damage" });
    }
    if (v.shoulder && this.mode === "driving") {
      warnings.push({ id: "shoulder", label: "ON SHOULDER", severity: "info", icon: "shoulder" });
    }

    const levelInfo = profileLevel(this.profile);

    const minimapCars = this.traffic.cars
      .filter((c) => Math.abs(c.s - v.s) < 165)
      .map((c) => ({
        x: c.t - v.t,
        y: c.s - v.s,
        w: c.width,
        dir: c.dir,
        brake: c.brake,
        player: false,
      }));
    minimapCars.push({ x: 0, y: 0, w: v.spec.bodyWidth, dir: 1, brake: v.brake > 0.1, player: true });

    const sessionGates = this.gates().map((g) => ({ x: 0, y: g.s - v.s, index: g.index }));

    const score =
      s && !s.finished
        ? {
            total: this.totalScore(),
            distance: s.scoreDistance,
            safe: s.scoreSafe,
            nearMiss: s.scoreNearMiss,
            penalty: Math.round(s.penalty),
            combo: Math.round(s.combo * 100) / 100,
          }
        : s && s.finished && s.result
          ? {
              total: s.result.score,
              distance: s.scoreDistance,
              safe: s.scoreSafe,
              nearMiss: s.scoreNearMiss,
              penalty: Math.round(s.penalty),
              combo: s.combo,
            }
          : { total: 0, distance: 0, safe: 0, nearMiss: 0, penalty: 0, combo: 1 };

    return {
      mode: {
        id: this.modeId,
        name: mode.name,
        tagline: mode.tagline,
        description: mode.description,
        active: this.mode === "driving" || this.mode === "paused",
        finished: Boolean(s && s.finished),
        paused: this.mode === "paused",
        timer: s ? s.timer : mode.timer,
        timerMax: s ? s.timerMax : mode.timer,
        gates: s ? s.gates : 0,
        gatesTarget: null,
        elapsed: s ? s.elapsed : 0,
      },
      score,
      distance: {
        tripKm: v.trip / 1000,
        sessionKm: s ? s.distanceKm : 0,
        odoKm: this.profile.totalKm + v.odometer / 1000,
      },
      speed: {
        kmh,
        mph: kmh * 0.621371,
        unit: imperial ? "mph" : "km/h",
        display: Math.round(imperial ? kmh * 0.621371 : kmh),
        limitKmh: limit,
        limitDisplay: Math.round(imperial ? limit * 0.621371 : limit),
        over,
        slip: clamp01(v.slip),
      },
      engine: {
        rpm: Math.round(v.rpm),
        redline: v.spec.engine.redlineRpm,
        maxRpm: v.spec.engine.limiterRpm,
        idle: v.spec.engine.idleRpm,
        gear: v.gearLabel,
        gearNumber: v.gearNumber,
        throttle: this.input.throttle,
        brake: this.input.brake,
        clutch: 1 - this.input.clutch,
        running: v.engineOn && !v.stalled,
        stalled: v.stalled,
        torquePct: clamp01(Math.abs(v.engineTorque) / v.spec.engine.maxTorque),
      },
      chassis: {
        brake: v.brake > 0.05 || this.input.handbrake,
        handbrake: this.input.handbrake,
        gLat: v.accelLat / 9.81,
        gLong: v.accelLong / 9.81,
        damage,
        tireWear: { ...v.tireWear },
        abs: v.absActive,
        tc: v.tcActive,
        esc: v.escActive,
        offRoad: v.shoulder,
      },
      fuel: { liters: v.fuel, capacity: v.spec.fuel.capacity, pct: fuelPct },
      adas: {
        acc: {
          enabled: adas.enabled.acc,
          active: adas.accActive,
          setKmh: adas.accSetKmh,
          gapLevel: adas.gapLevel,
          gapMeters: adas.leadGap,
          lead: adas.hasLead,
        },
        lka: {
          enabled: adas.enabled.lka,
          active: adas.lkaStrength > 0.02,
          warning: adas.laneWarning,
          strength: adas.lkaStrength,
        },
        bsm: {
          enabled: adas.enabled.bsm,
          left: adas.bsm.left && adas.enabled.bsm,
          right: adas.bsm.right && adas.enabled.bsm,
        },
        aeb: { enabled: adas.enabled.aeb, warning: adas.aebWarning, braking: adas.aebBraking },
        tsr: { enabled: adas.enabled.tsr, limitKmh: limit, sign: "speed" },
        autopilot: {
          enabled: Boolean(this.settings.autopilot),
          active: Boolean(auto && auto.active),
          state: auto ? auto.state : "off",
          lane: auto ? auto.lane : laneIndex,
          overtaking: Boolean(auto && auto.overtaking),
          overtakes: auto ? auto.overtakes : 0,
          targetKmh: auto ? auto.targetKmh : 0,
          leadGap: auto ? auto.leadGap : null,
        },
      },
      lane: {
        index: laneIndex,
        offset: laneOffset,
        departure: Boolean(adas.laneWarning),
        width: ROAD.laneWidth,
        center: laneCenter,
      },
      indicators: { ...this.indicators },
      lights: { mode: this.lightsMode, beams: beamsOn, highBeam: !!this.highBeams },
      weather: {
        id: weather.id,
        label: weather.label,
        wetness: this.wetness,
        rain: weather.rain,
        fog: weather.fog,
      },
      time: {
        hours: this.displayTime,
        label: formatClock(this.displayTime),
        phase: timePhase(this.displayTime),
        preset: timePresetAt(this.settings.timeOfDay),
        presets: TIME_PRESETS.map((p) => ({ ...p })),
      },
      camera: {
        mode: this.camera,
        name: (CAMERA_MODES.find((m) => m.id === this.camera) || CAMERA_MODES[0]).name,
        modes: CAMERA_MODES.map((m) => ({ ...m })),
      },
      warnings,
      notifications: this.notifications.map((n) => ({ ...n })),
      profile: {
        credits: Math.round(this.profile.credits),
        xp: Math.round(this.profile.xp),
        level: levelInfo.level,
        levelPct: levelInfo.levelPct,
        levelXp: levelInfo.levelXp,
        levelNext: levelInfo.levelNext,
        bestSprint: this.profile.bestSprint,
        bestEconomy: this.profile.bestEconomy,
        bestCruiseKm: this.profile.bestCruiseKm,
        totalKm: this.profile.totalKm,
        drives: this.profile.drives,
      },
      garage: {
        paint: this.garage.paint,
        accent: this.garage.accent,
        rim: this.garage.rim,
        spoiler: this.garage.spoiler,
        underglow: this.garage.underglow,
        tint: this.garage.tint,
        wheelSize: this.garage.wheelSize,
        items: GARAGE_ITEMS.map((item) => ({
          ...item,
          owned: this.profile.garage.owned.includes(item.id),
          active: this._isItemActive(item),
        })),
      },
      vehicle: {
        id: this.vehicleId,
        name: currentVehicle.name,
        category: currentVehicle.category,
        blurb: currentVehicle.blurb,
        categories: VEHICLE_CATEGORIES.map((c) => ({ ...c })),
        options: VEHICLES.map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          blurb: item.blurb,
          stats: item.stats.map((stat) => ({ ...stat })),
          active: item.id === this.vehicleId,
        })),
      },
      settings: { ...this.settings },
      minimap: {
        range: 165,
        laneCenters: ROAD.laneCenters.map((c) => c - v.t),
        leftToRight: LANE_CENTERS_LEFT_TO_RIGHT.map((c) => c - v.t),
        roadHalfWidth: ROAD.pavedEdge,
        cars: minimapCars,
        gates: sessionGates,
      },
      view: {
        paused: this.mode === "paused",
        menu: this.mode === "menu",
        finished: this.mode === "results",
        fps: Math.round(this.fps),
      },
      result: s && s.result ? { ...s.result } : null,
      limits: SPEED_LIMITS,
    };
  }

  _isItemActive(item) {
    switch (item.kind) {
      case "paint":
        return this.garage.paint === item.value;
      case "rim":
        return this.garage.rim === item.value;
      case "underglow":
        return (this.garage.underglow || null) === (item.value || null);
      case "spoiler":
        return !!this.garage.spoiler;
      default:
        return false;
    }
  }
}

export default GameEngine;
