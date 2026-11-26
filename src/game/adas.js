// Simulated ADAS suite: Adaptive Cruise Control, Lane Keep Assist with Lane
// Departure Warning, Blind Spot Monitoring, Autonomous Emergency Braking with
// Forward Collision Warning, and Traffic Sign Recognition.
//
// Everything here is a *sensor and actuator model* — no rendering. The engine
// blends `assist` outputs into the driver's inputs before stepping physics.

import { ROAD } from "./constants.js";

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => clamp(v, 0, 1);

export const GAP_LEVELS = [
  { label: "Near", time: 0.9 },
  { label: "Medium", time: 1.4 },
  { label: "Far", time: 2.1 },
];

export class Adas {
  constructor() {
    this.reset();
  }

  reset() {
    this.enabled = { acc: false, lka: true, bsm: true, aeb: true, tsr: true };
    this.accSetKmh = 110;
    this.gapLevel = 1;
    this.accActive = false;
    this.accOverride = 0;
    this.laneWarning = null;
    this.laneWarnCooldown = 0;
    this.aebWarning = false;
    this.aebBraking = false;
    this.bsm = { left: false, right: false };
    this.limitKmh = 100;
    this.lastLimitKmh = 100;
    this.assist = { throttle: 0, brake: 0, steer: 0 };
    this.beepCooldown = 0;
    this.beepQueue = [];
    this.lkaStrength = 0;
  }

  toggle(key) {
    if (!(key in this.enabled)) return;
    this.enabled[key] = !this.enabled[key];
    if (key === "acc" && this.enabled.acc) {
      this.accSetKmh = Math.max(30, Math.round(this.accSetKmh));
    }
  }

  setEnabled(key, value) {
    if (key in this.enabled) this.enabled[key] = !!value;
  }

  cycleGap() {
    this.gapLevel = (this.gapLevel + 1) % GAP_LEVELS.length;
  }

  adjustSpeed(deltaKmh) {
    this.accSetKmh = clamp(Math.round(this.accSetKmh + deltaKmh), 30, 200);
  }

  /**
   * @param {number} dt
   * @param {object} ctx { vehicle, road, traffic, indicators, settings, input }
   */
  update(dt, ctx) {
    const { vehicle, road, traffic } = ctx;
    const indicators = ctx.indicators || { left: false, right: false };
    const speed = Math.abs(vehicle.u);
    const assist = { throttle: 0, brake: 0, steer: 0 };

    this.beepCooldown = Math.max(0, this.beepCooldown - dt);
    this.laneWarnCooldown = Math.max(0, this.laneWarnCooldown - dt);
    this.beepQueue.length = 0;

    // ---- Traffic Sign Recognition ----------------------------------------
    const limit = road.speedLimitAt(vehicle.s);
    if (limit !== this.lastLimitKmh) {
      this.lastLimitKmh = limit;
      this.beepQueue.push({ type: "sign", limit });
    }
    this.limitKmh = limit;

    // ---- Adaptive Cruise Control -----------------------------------------
    this.accOverride = Math.max(0, this.accOverride - dt);
    const lead = traffic.nearestAhead(vehicle.s, vehicle.t, 2.2, 160);
    let accActive = false;
    if (this.enabled.acc) {
      const driverBraking = (ctx.input && ctx.input.brake > 0.05) || (ctx.input && ctx.input.throttle > 0.05);
      if (driverBraking) this.accOverride = 2.5;
      if (this.accOverride <= 0) {
        accActive = true;
        const setSpeed = this.accSetKmh / 3.6;
        const gapTime = GAP_LEVELS[this.gapLevel].time;
        const desiredGap = 6 + speed * gapTime;
        let targetSpeed = setSpeed;
        if (lead) {
          const gapError = lead.gap - desiredGap;
          const leadSpeed = lead.car.speed;
          if (lead.gap < 5.5 && leadSpeed < 1.2) {
            targetSpeed = 0;
          } else if (gapError < 0) {
            targetSpeed = Math.max(0, leadSpeed + gapError * 0.7);
          } else {
            targetSpeed = Math.min(setSpeed, leadSpeed + Math.min(gapError, 40) * 0.28);
          }
          if (lead.gap < 4) targetSpeed = Math.min(targetSpeed, leadSpeed * 0.5);
        }
        const err = targetSpeed - vehicle.u;
        if (err > 0) {
          assist.throttle = Math.max(assist.throttle, clamp01(err * 0.5));
          assist.brake = 0;
        } else {
          assist.brake = clamp01(-err * 0.55);
          assist.throttle = 0;
        }
        // Never accelerate towards a stopped queue.
        if (lead && lead.gap < desiredGap * 0.5) {
          assist.throttle = 0;
          assist.brake = Math.max(assist.brake, 0.45);
        }
      }
    }
    this.accActive = accActive;

    // ---- Lane Keep Assist / Lane Departure Warning ------------------------
    let laneWarn = null;
    let lkaSteer = 0;
    let lkaStrength = 0;
    const onOurSide = vehicle.t > ROAD.medianHalfWidth;
    if (onOurSide && speed > 4) {
      const laneIndex = road.laneIndexAt(vehicle.t);
      const center = ROAD.laneCenters[laneIndex];
      const offset = vehicle.t - center;
      const psi = vehicle.yawRel;
      const half = ROAD.laneWidth / 2;

      if (this.enabled.lka) {
        lkaStrength = clamp01((Math.abs(offset) - 0.15) / 0.9);
        const steer = clamp(offset * 0.115 - psi * 0.95, -0.55, 0.55) * lkaStrength;
        // Only help when the driver is not fighting the wheel.
        const playerSteer = Math.abs(ctx.input ? ctx.input.steer : 0);
        const blend = clamp01(1 - playerSteer * 0.85);
        lkaSteer = steer * blend;
      }

      const nearLine = Math.abs(offset) > half - 0.3;
      const leaving = Math.abs(offset) > half + 0.15;
      const indicating = offset > 0 ? indicators.right : indicators.left;
      if ((nearLine || leaving) && speed > 6 && !indicating) {
        laneWarn = offset > 0 ? "right" : "left";
        if (this.laneWarnCooldown <= 0) {
          this.beepQueue.push({ type: "lane", side: laneWarn });
          this.laneWarnCooldown = 0.9;
        }
      }
    }
    this.laneWarning = laneWarn;
    this.lkaStrength = lkaStrength;
    assist.steer = lkaSteer;

    // ---- Blind Spot Monitoring -------------------------------------------
    const adjacent = traffic.adjacent(vehicle.s, vehicle.t);
    this.bsm = { left: adjacent.left, right: adjacent.right };

    // ---- Autonomous Emergency Braking / Forward Collision Warning --------
    let aebWarning = false;
    let aebBraking = false;
    if (this.enabled.aeb && lead) {
      const closing = Math.max(0, vehicle.u - lead.car.speed);
      const gap = lead.gap;
      if (gap < 55 && closing > 1) {
        const ttc = gap / closing;
        if (ttc < 2.7) aebWarning = true;
        if (ttc < 1.15 && gap < 28) {
          aebBraking = true;
          assist.brake = 1;
          assist.throttle = 0;
          if (this.beepCooldown <= 0) {
            this.beepQueue.push({ type: "collision" });
            this.beepCooldown = 0.7;
          }
        } else if (aebWarning && this.beepCooldown <= 0 && ttc < 1.7) {
          this.beepQueue.push({ type: "warn" });
          this.beepCooldown = 0.9;
        }
      }
    }
    // Stationary emergency braking also covers the player closing on the median
    // or a stopped car directly ahead at very low relative speed.
    this.aebWarning = aebWarning;
    this.aebBraking = aebBraking;
    this.leadGap = lead ? lead.gap : null;
    this.leadSpeed = lead ? lead.car.speed : null;
    this.hasLead = !!lead;

    this.assist = assist;

    return {
      assist,
      adas: {
        acc: {
          enabled: this.enabled.acc,
          active: this.accActive,
          setKmh: this.accSetKmh,
          gapLevel: this.gapLevel,
          gapLabel: GAP_LEVELS[this.gapLevel].label,
          gapMeters: lead ? lead.gap : null,
          lead: !!lead,
        },
        lka: {
          enabled: this.enabled.lka,
          active: this.lkaStrength > 0.02,
          warning: this.laneWarning,
          strength: this.lkaStrength,
        },
        bsm: {
          enabled: this.enabled.bsm,
          left: this.bsm.left && this.enabled.bsm,
          right: this.bsm.right && this.enabled.bsm,
        },
        aeb: {
          enabled: this.enabled.aeb,
          warning: this.aebWarning,
          braking: this.aebBraking,
        },
        tsr: {
          enabled: this.enabled.tsr,
          limitKmh: this.limitKmh,
          sign: "speed",
        },
      },
      lead,
      beeps: this.beepQueue,
    };
  }
}
