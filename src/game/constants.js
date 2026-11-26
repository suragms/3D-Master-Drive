// Central tuning + static definitions for MasterDrive 3D.
// All simulation units are SI (metres, seconds, kilograms, radians) unless a
// field name says otherwise. Display-time conversion happens in the HUD layer.

/** Road cross-section, measured laterally from the centreline (t, metres). */
export const ROAD = {
  laneWidth: 3.6,
  lanesPerDirection: 3,
  // Concrete median: t in [-medianHalfWidth, +medianHalfWidth]
  medianHalfWidth: 0.5,
  // Our carriageway starts at the median wall and runs to the right.
  innerEdge: 0.5,
  outerEdge: 11.3, // 0.5 + 3 * 3.6
  pavedEdge: 12.6, // includes shoulder
  railOffset: 12.85,
  terrainHalfWidth: 190,
  // Lane centres, right of the centreline. Index 0 = rightmost (slow) lane.
  laneCenters: [9.5, 5.9, 2.3],
  oppositeLaneCenters: [-2.3, -5.9, -9.5],
  startS: 1500,
  startLane: 1,
  chunkLength: 50,
  chunkCount: 26,
  tableStep: 2,
  maxTableAhead: 6000,
};

/** Lane centres ordered left → right for HUD/minimap convenience. */
export const LANE_CENTERS_LEFT_TO_RIGHT = [2.3, 5.9, 9.5];

export const VEHICLE = {
  name: "Spectre GT",
  mass: 1480,
  inertia: 2350,
  wheelbase: 2.72,
  cgToFront: 1.32,
  cgToRear: 1.4,
  cgHeight: 0.52,
  trackWidth: 1.58,
  wheelRadius: 0.34,
  bodyLength: 4.36,
  bodyWidth: 1.86,
  bodyHeight: 1.28,
  dragArea: 0.68, // Cd * A (m²)
  rollingResistance: 0.013,
  corneringStiffnessFront: 98000, // N/rad per axle
  corneringStiffnessRear: 118000,
  maxSteerAngle: 0.6, // rad at the front wheels, low speed
  steerRate: 3.6, // normalised input slew per second
  brakeForceMax: 15500, // N total
  handbrakeForce: 4200,
  maxReverseSpeed: 5.6, // m/s (~20 km/h) — reverse is a manoeuvring gear
  reverseLeak: 0.85,
  engine: {
    idleRpm: 780,
    redlineRpm: 6800,
    limiterRpm: 7250,
    maxTorque: 365, // Nm
    // torque multiplier by rpm, linearly interpolated
    torqueCurve: [
      [0, 0.5],
      [800, 0.55],
      [1500, 0.72],
      [2500, 0.88],
      [3500, 0.97],
      [4500, 1.0],
      [5500, 0.95],
      [6500, 0.84],
      [7250, 0.55],
    ],
    engineBraking: 0.16,
  },
  gearbox: {
    ratios: [3.54, 2.13, 1.42, 1.05, 0.82, 0.68],
    reverse: 3.2,
    finalDrive: 3.45,
    efficiency: 0.9,
    upshiftRpm: 2900,
    upshiftRpmFull: 6300,
    downshiftRpm: 1150,
    downshiftRpmFull: 2400,
    shiftTime: 0.34,
  },
  fuel: {
    capacity: 50, // litres
    idleConsumption: 0.75, // L/h
    consumptionPerKWh: 0.34, // L/kWh ~ 28% thermal efficiency
  },
  grip: {
    dry: 1.0,
    wet: 0.68,
    snow: 0.34,
    offRoad: 0.48,
    wornTirePenalty: 0.28,
  },
};

/** Vehicle classes shown on the start screen, in display order. */
export const VEHICLE_CATEGORIES = [
  { id: "sport", name: "Sport", blurb: "Low, stiff and rear-driven. Fast everywhere, unforgiving in the wet." },
  { id: "sedan", name: "Sedan", blurb: "The commuter's compromise: composed, quiet and easy to place in a lane." },
  { id: "suv", name: "SUV", blurb: "High, heavy and slow to change direction — but it shrugs off kerbs and puddles." },
];

export const DEFAULT_VEHICLE_ID = "spectre-gt";

/**
 * Vehicle catalogue. Each entry only overrides the parts of VEHICLE that make
 * it different; `vehicleSpec()` merges the rest of the base tuning in.
 */
export const VEHICLES = [
  {
    id: "spectre-gt",
    name: "Spectre GT",
    category: "sport",
    blurb: "Naturally aspirated flat-six, short gearing and a rear axle that talks to you.",
    stats: [
      { label: "Power", value: "365 hp" },
      { label: "0–100", value: "4.6 s" },
      { label: "Top", value: "290 km/h" },
    ],
    spec: {},
  },
  {
    id: "viper-rs",
    name: "Viper RS",
    category: "sport",
    blurb: "Widebody track special. More torque, more tyre, less patience for clumsy inputs.",
    stats: [
      { label: "Power", value: "420 hp" },
      { label: "0–100", value: "4.0 s" },
      { label: "Top", value: "305 km/h" },
    ],
    spec: {
      mass: 1420,
      inertia: 2280,
      wheelbase: 2.68,
      cgToFront: 1.3,
      cgToRear: 1.38,
      cgHeight: 0.49,
      trackWidth: 1.64,
      wheelRadius: 0.345,
      bodyLength: 4.5,
      bodyWidth: 1.92,
      bodyHeight: 1.2,
      dragArea: 0.64,
      brakeForceMax: 16400,
      maxSteerAngle: 0.58,
      corneringStiffnessFront: 104000,
      corneringStiffnessRear: 122000,
      engine: { maxTorque: 430, redlineRpm: 7200, limiterRpm: 7600, idleRpm: 820 },
      fuel: { capacity: 46 },
      gearbox: { upshiftRpm: 3100, upshiftRpmFull: 6800, downshiftRpm: 1300, downshiftRpmFull: 2600 },
    },
  },
  {
    id: "meridian-300",
    name: "Meridian 300",
    category: "sedan",
    blurb: "Turbo four, long wheelbase and sensible damping. The default mile-eater.",
    stats: [
      { label: "Power", value: "255 hp" },
      { label: "0–100", value: "6.4 s" },
      { label: "Top", value: "240 km/h" },
    ],
    spec: {
      mass: 1620,
      inertia: 2480,
      wheelbase: 2.84,
      cgToFront: 1.38,
      cgToRear: 1.46,
      cgHeight: 0.56,
      trackWidth: 1.6,
      wheelRadius: 0.34,
      bodyLength: 4.72,
      bodyWidth: 1.84,
      bodyHeight: 1.44,
      dragArea: 0.66,
      brakeForceMax: 14800,
      corneringStiffnessFront: 92000,
      corneringStiffnessRear: 110000,
      engine: { maxTorque: 310, redlineRpm: 6500, limiterRpm: 6900, idleRpm: 760 },
      fuel: { capacity: 60 },
      gearbox: { upshiftRpm: 2600, upshiftRpmFull: 5800, downshiftRpm: 1100, downshiftRpmFull: 2200 },
    },
  },
  {
    id: "meridian-s",
    name: "Meridian S",
    category: "sedan",
    blurb: "The quick one: sport suspension, bigger brakes and a little more boost.",
    stats: [
      { label: "Power", value: "300 hp" },
      { label: "0–100", value: "5.7 s" },
      { label: "Top", value: "255 km/h" },
    ],
    spec: {
      mass: 1660,
      inertia: 2520,
      wheelbase: 2.84,
      cgToFront: 1.37,
      cgToRear: 1.47,
      cgHeight: 0.54,
      trackWidth: 1.62,
      wheelRadius: 0.345,
      bodyLength: 4.72,
      bodyWidth: 1.86,
      bodyHeight: 1.4,
      dragArea: 0.64,
      brakeForceMax: 16200,
      corneringStiffnessFront: 98000,
      corneringStiffnessRear: 116000,
      engine: { maxTorque: 360, redlineRpm: 6600, limiterRpm: 7000, idleRpm: 780 },
      fuel: { capacity: 60 },
      gearbox: { upshiftRpm: 2800, upshiftRpmFull: 6100, downshiftRpm: 1150, downshiftRpmFull: 2300 },
    },
  },
  {
    id: "ridgeline-xr",
    name: "Ridgeline XR",
    category: "suv",
    blurb: "Two and a bit tonnes of torque-rich V6. Straight-line easy, corners a negotiation.",
    stats: [
      { label: "Power", value: "375 hp" },
      { label: "0–100", value: "6.1 s" },
      { label: "Top", value: "230 km/h" },
    ],
    spec: {
      mass: 2050,
      inertia: 3200,
      wheelbase: 2.95,
      cgToFront: 1.42,
      cgToRear: 1.53,
      cgHeight: 0.72,
      trackWidth: 1.68,
      wheelRadius: 0.4,
      bodyLength: 4.9,
      bodyWidth: 2.0,
      bodyHeight: 1.78,
      dragArea: 0.95,
      brakeForceMax: 17800,
      maxSteerAngle: 0.58,
      corneringStiffnessFront: 88000,
      corneringStiffnessRear: 104000,
      engine: { maxTorque: 420, redlineRpm: 6000, limiterRpm: 6300, idleRpm: 700 },
      fuel: { capacity: 72 },
      gearbox: { upshiftRpm: 2400, upshiftRpmFull: 5400, downshiftRpm: 1000, downshiftRpmFull: 2000 },
    },
  },
  {
    id: "ridgeline-trail",
    name: "Ridgeline Trail",
    category: "suv",
    blurb: "Lifted, knobbly-tyred and geared for grunt. Puddles and kerbs are optional.",
    stats: [
      { label: "Power", value: "400 hp" },
      { label: "0–100", value: "6.0 s" },
      { label: "Top", value: "220 km/h" },
    ],
    spec: {
      mass: 2140,
      inertia: 3350,
      wheelbase: 2.98,
      cgToFront: 1.44,
      cgToRear: 1.54,
      cgHeight: 0.78,
      trackWidth: 1.72,
      wheelRadius: 0.42,
      bodyLength: 4.94,
      bodyWidth: 2.04,
      bodyHeight: 1.86,
      dragArea: 1.02,
      brakeForceMax: 18200,
      maxSteerAngle: 0.58,
      corneringStiffnessFront: 86000,
      corneringStiffnessRear: 100000,
      engine: { maxTorque: 440, redlineRpm: 5900, limiterRpm: 6200, idleRpm: 690 },
      fuel: { capacity: 78 },
      gearbox: { upshiftRpm: 2300, upshiftRpmFull: 5200, downshiftRpm: 1000, downshiftRpmFull: 1950 },
    },
  },
];

export function vehicleById(id) {
  return VEHICLES.find((item) => item.id === id) || null;
}

/** Merge a catalogue entry's overrides onto the base VEHICLE tuning. */
export function vehicleSpec(id) {
  const item = vehicleById(id) || vehicleById(DEFAULT_VEHICLE_ID);
  const overrides = item.spec || {};
  return {
    ...VEHICLE,
    ...overrides,
    engine: { ...VEHICLE.engine, ...(overrides.engine || {}) },
    gearbox: { ...VEHICLE.gearbox, ...(overrides.gearbox || {}) },
    fuel: { ...VEHICLE.fuel, ...(overrides.fuel || {}) },
    grip: { ...VEHICLE.grip, ...(overrides.grip || {}) },
  };
}

export const WEATHER = {
  clear: { id: "clear", label: "Clear", wetness: 0, rain: 0, snow: 0, fog: 0.0016, grip: 1.0 },
  rain: { id: "rain", label: "Rain", wetness: 0.75, rain: 0.75, snow: 0, fog: 0.0042, grip: 0.7 },
  storm: { id: "storm", label: "Storm", wetness: 1, rain: 1, snow: 0, fog: 0.0065, grip: 0.62 },
  fog: { id: "fog", label: "Fog", wetness: 0.22, rain: 0, snow: 0, fog: 0.021, grip: 0.86 },
  snow: { id: "snow", label: "Snow", wetness: 0.85, rain: 0, snow: 0.85, fog: 0.007, grip: 0.36 },
};

export const WEATHER_ORDER = ["clear", "rain", "storm", "fog", "snow"];

export const CAMERA_MODES = [
  { id: "chase", name: "Chase Cam" },
  { id: "cockpit", name: "Cockpit" },
  { id: "hood", name: "Hood" },
  { id: "bumper", name: "Bumper" },
  { id: "drone", name: "Drone" },
  { id: "orbit", name: "Orbit 360" },
  { id: "front", name: "Front 360" },
  { id: "rear", name: "Rear 360" },
];

/** Quick time-of-day presets for the day/night switch. */
export const TIME_PRESETS = [
  { id: "day", label: "Day", hours: 12.5, icon: "sun" },
  { id: "dusk", label: "Dusk", hours: 18.4, icon: "sun" },
  { id: "night", label: "Night", hours: 22.5, icon: "moon" },
];

const TIME_PRESET_ORDER = ["day", "dusk", "night"];

/** Nearest time preset for an arbitrary hour (Picks the closest of the three). */
export function timePresetAt(hours) {
  const h = ((hours % 24) + 24) % 24;
  let best = "day";
  let bestDist = Infinity;
  for (const id of TIME_PRESET_ORDER) {
    const preset = TIME_PRESETS.find((p) => p.id === id);
    const raw = Math.abs(h - preset.hours);
    const dist = Math.min(raw, 24 - raw);
    if (dist < bestDist) {
      bestDist = dist;
      best = id;
    }
  }
  return best;
}

/** Next preset in the day → dusk → night → day cycle. */
export function nextTimePreset(current) {
  const index = TIME_PRESET_ORDER.indexOf(current);
  return TIME_PRESET_ORDER[(index + 1) % TIME_PRESET_ORDER.length];
}

export function timePresetHours(id) {
  const preset = TIME_PRESETS.find((p) => p.id === id);
  return preset ? preset.hours : 12.5;
}

/** Autopilot (highway assist) tuning. */
export const AUTOPILOT = {
  laneGain: 0.055, // lateral error → steer
  headingGain: 0.75, // heading error damping
  yawRateGain: 0.16,
  maxSteer: 0.55,
  minSteerSpeed: 5, // m/s — below this the driver keeps the wheel
  overtakeGap: 34, // metres of clear space required in the target lane
  overtakeCooldown: 6,
  laneChangeTime: 2.6,
  blockedTime: 1.6,
};

export const DEFAULT_SETTINGS = {
  units: "metric",
  gearbox: "auto",
  assists: "full",
  quality: "high",
  mirrors: true,
  mirrorQuality: "high",
  cameraShake: true,
  colorblind: "none",
  volume: 0.7,
  traffic: 0.6,
  weather: "clear",
  timeOfDay: 17.4,
  fov: 60,
  showControls: true,
  hudScale: 1,
  autopilot: false,
};

/** Speed limits rotate with distance; the Road class owns the mapping. */
export const SPEED_LIMITS = [110, 100, 90, 80, 70, 60];

export const GARAGE_ITEMS = [
  { id: "paint-azure", name: "Azure Blue", kind: "paint", value: "#1e40af", cost: 0 },
  { id: "paint-graphite", name: "Graphite", kind: "paint", value: "#27272a", cost: 0 },
  { id: "paint-pearl", name: "Pearl White", kind: "paint", value: "#e2e8f0", cost: 0 },
  { id: "paint-red", name: "Monza Red", kind: "paint", value: "#dc2626", cost: 0 },
  { id: "paint-emerald", name: "Emerald", kind: "paint", value: "#047857", cost: 500 },
  { id: "paint-sunset", name: "Sunset Orange", kind: "paint", value: "#ea580c", cost: 700 },
  { id: "paint-chameleon", name: "Chameleon", kind: "paint", value: "#7c3aed", cost: 1200 },
  { id: "paint-cyber", name: "Cyber Lime", kind: "paint", value: "#a3e635", cost: 900 },
  { id: "rim-silver", name: "Silver Alloy", kind: "rim", value: "#e5e7eb", cost: 0 },
  { id: "rim-black", name: "Satin Black", kind: "rim", value: "#18181b", cost: 0 },
  { id: "rim-bronze", name: "Bronze", kind: "rim", value: "#b45309", cost: 400 },
  { id: "rim-gold", name: "Gold", kind: "rim", value: "#facc15", cost: 900 },
  { id: "rim-cyan", name: "Neon Cyan", kind: "rim", value: "#22d3ee", cost: 700 },
  { id: "glow-none", name: "No Underglow", kind: "underglow", value: null, cost: 0 },
  { id: "glow-cyan", name: "Underglow Cyan", kind: "underglow", value: "#22d3ee", cost: 400 },
  { id: "glow-magenta", name: "Underglow Magenta", kind: "underglow", value: "#e879f9", cost: 500 },
  { id: "glow-amber", name: "Underglow Amber", kind: "underglow", value: "#f59e0b", cost: 450 },
  { id: "spoiler-sport", name: "Sport Spoiler", kind: "spoiler", value: true, cost: 700 },
];

export const DEFAULT_GARAGE = {
  paint: "#1e40af",
  accent: "#0ea5e9",
  rim: "#e5e7eb",
  spoiler: true,
  underglow: null,
  tint: 0.35,
  wheelSize: 1,
  owned: [
    "paint-azure",
    "paint-graphite",
    "paint-pearl",
    "paint-red",
    "rim-silver",
    "rim-black",
    "glow-none",
  ],
};

export const MODES = {
  cruise: {
    id: "cruise",
    name: "Free Cruise",
    tagline: "Endless highway",
    description:
      "Cruise an endless procedurally generated highway. Traffic, weather and time of day are yours to set. Bank clean kilometres for credits and XP.",
    timer: null,
    gateSpacing: null,
    fuel: null,
  },
  sprint: {
    id: "sprint",
    name: "Time Attack",
    tagline: "Beat the clock",
    description:
      "The clock starts at 60 seconds. Every checkpoint gate you clear adds 7 seconds and 100 points. How far can you get?",
    timer: 60,
    gateSpacing: 470,
    timeBonus: 7,
    fuel: null,
  },
  economy: {
    id: "economy",
    name: "Economy Run",
    tagline: "Stretch every litre",
    description:
      "Five litres and five minutes. Smooth, efficient driving covers the most ground — distance and consumption are both scored.",
    timer: 300,
    gateSpacing: null,
    fuel: 5,
  },
};

export const LEVEL_STEP = 500;

export function levelFromXp(xp) {
  let level = 1;
  let remaining = Math.max(0, xp);
  let need = LEVEL_STEP;
  while (remaining >= need && level < 99) {
    remaining -= need;
    level += 1;
    need = LEVEL_STEP * level;
  }
  return { level, levelPct: need > 0 ? remaining / need : 0, levelXp: remaining, levelNext: need };
}
