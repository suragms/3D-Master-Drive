// Procedural, infinite highway expressed in road space (s = distance along the
// centreline, t = lateral offset, positive to the driver's right).
//
// The centreline is analytic: curvature is a sum of sines, so heading is exact
// and world positions are integrated into a growable lookup table. Everything
// else in the game (cars, traffic, signs, chunks) is placed by sampling `s`.

import { ROAD, SPEED_LIMITS } from "./constants.js";

const CURVATURE_TERMS = [
  { amplitude: 0.00105, wavelength: 265, phase: 0.9 },
  { amplitude: 0.00062, wavelength: 118, phase: 2.35 },
  { amplitude: 0.00028, wavelength: 53, phase: 4.4 },
];

const ELEVATION_TERMS = [
  { amplitude: 5.5, wavelength: 330, phase: 1.1 },
  { amplitude: 2.1, wavelength: 135, phase: 0.4 },
];

const ZONE_LENGTH = 700;

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export class Road {
  constructor() {
    this.step = ROAD.tableStep;
    this.capacity = 4096;
    this.xs = new Float64Array(this.capacity);
    this.zs = new Float64Array(this.capacity);
    this.count = 1; // index 0 => s = 0
    this.xs[0] = 0;
    this.zs[0] = 0;
    this.ensure(ROAD.maxTableAhead * 0.6);
  }

  /** Curvature (1/m). Positive bends the road to the left. */
  curvature(s) {
    let k = 0;
    for (let i = 0; i < CURVATURE_TERMS.length; i++) {
      const t = CURVATURE_TERMS[i];
      k += t.amplitude * Math.sin(s / t.wavelength + t.phase);
    }
    return k;
  }

  /** Analytic integral of curvature: road heading at s. */
  heading(s) {
    let h = 0;
    for (let i = 0; i < CURVATURE_TERMS.length; i++) {
      const t = CURVATURE_TERMS[i];
      h -= t.amplitude * t.wavelength * (Math.cos(s / t.wavelength + t.phase) - Math.cos(t.phase));
    }
    return h;
  }

  /** Road elevation (metres above sea level). */
  elevation(s) {
    let y = 0;
    for (let i = 0; i < ELEVATION_TERMS.length; i++) {
      const t = ELEVATION_TERMS[i];
      y += t.amplitude * Math.sin(s / t.wavelength + t.phase);
    }
    return y;
  }

  /** d(elevation)/ds. */
  slope(s) {
    let d = 0;
    for (let i = 0; i < ELEVATION_TERMS.length; i++) {
      const t = ELEVATION_TERMS[i];
      d += (t.amplitude / t.wavelength) * Math.cos(s / t.wavelength + t.phase);
    }
    return d;
  }

  /** Grow the position table so queries up to `s` are valid. */
  ensure(s) {
    const target = Math.max(1, Math.ceil(Math.max(0, s) / this.step) + 2);
    if (target < this.capacity) {
      while (this.count < target) this._extend();
      return;
    }
    let capacity = this.capacity;
    while (capacity < target + 64) capacity *= 2;
    const xs = new Float64Array(capacity);
    const zs = new Float64Array(capacity);
    xs.set(this.xs.subarray(0, this.count));
    zs.set(this.zs.subarray(0, this.count));
    this.xs = xs;
    this.zs = zs;
    this.capacity = capacity;
    while (this.count < target) this._extend();
  }

  _extend() {
    const i = this.count;
    const s0 = (i - 1) * this.step;
    const sMid = s0 + this.step * 0.5;
    const h = this.heading(sMid);
    this.xs[i] = this.xs[i - 1] + Math.sin(h) * this.step;
    this.zs[i] = this.zs[i - 1] + Math.cos(h) * this.step;
    this.count = i + 1;
  }

  /** Interpolated world position of the centreline at s. */
  posAt(s, out = {}) {
    const clamped = Math.max(0, s);
    this.ensure(clamped);
    const f = clamped / this.step;
    let i = Math.floor(f);
    if (i >= this.count - 1) {
      this.ensure(clamped + this.step * 2);
      i = Math.floor(clamped / this.step);
    }
    const frac = f - i;
    out.x = this.xs[i] + (this.xs[i + 1] - this.xs[i]) * frac;
    out.y = this.elevation(clamped);
    out.z = this.zs[i] + (this.zs[i + 1] - this.zs[i]) * frac;
    return out;
  }

  /** Full sample: centreline position, heading, slope, elevation. */
  sample(s, out = {}) {
    this.posAt(s, out);
    out.heading = this.heading(s);
    out.slope = this.slope(s);
    out.elevation = out.y;
    return out;
  }

  /** Unit tangent (forward) vector at s. */
  tangentAt(s, out = {}) {
    const h = this.heading(s);
    out.x = Math.sin(h);
    out.y = 0;
    out.z = Math.cos(h);
    return out;
  }

  /** Unit right vector at s (points to the driver's right). */
  rightAt(s, out = {}) {
    const h = this.heading(s);
    out.x = -Math.cos(h);
    out.y = 0;
    out.z = Math.sin(h);
    return out;
  }

  /** Place a road-space point (s,t) in the world, including elevation. */
  toWorld(s, t, out = {}) {
    const base = this.posAt(s, out);
    const h = this.heading(s);
    base.x += -Math.cos(h) * t;
    base.z += Math.sin(h) * t;
    base.heading = h;
    return base;
  }

  /** Posted speed limit (km/h) for the zone containing s. */
  speedLimitAt(s) {
    const idx = Math.max(0, Math.floor(s / ZONE_LENGTH));
    const pick = Math.floor(hash01(idx) * SPEED_LIMITS.length) % SPEED_LIMITS.length;
    return SPEED_LIMITS[pick];
  }

  zoneIndex(s) {
    return Math.max(0, Math.floor(s / ZONE_LENGTH));
  }

  /** World s where the current speed-limit zone begins. */
  zoneStart(s) {
    return this.zoneIndex(s) * ZONE_LENGTH;
  }

  nextZoneStart(s) {
    return (this.zoneIndex(s) + 1) * ZONE_LENGTH;
  }

  /** Lane index (0 = right/slow lane … 2 = left/fast lane) for a lateral offset. */
  laneIndexAt(t) {
    const lanes = [9.5, 5.9, 2.3];
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < lanes.length; i++) {
      const d = Math.abs(t - lanes[i]);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  /** True when the point is on our carriageway (right of the median). */
  isOurSide(t) {
    return t > ROAD.medianHalfWidth;
  }
}

export const road = new Road();
