// Highway autopilot (a simulated "Traffic Jam / Highway Assist").
//
// Turns the ADAS suite into an actual driver: it holds a lane, follows the car
// ahead, overtakes on the left when the lane is blocked, and drifts back to the
// right afterwards. It works purely in road space, so curves are handled by the
// same lateral controller that holds a straight lane.
//
// Like the rest of `src/game`, this is a sensor/actuator model — no rendering.

import { AUTOPILOT, ROAD } from "./constants.js";

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => clamp(v, 0, 1);

const LANE_COUNT = ROAD.laneCenters.length;

export class Autopilot {
  constructor() {
    this.reset();
  }

  reset() {
    this.lane = ROAD.startLane;
    this.targetT = ROAD.laneCenters[this.lane];
    this.state = "cruising"; // cruising | overtaking
    this.blockedFor = 0;
    this.cooldown = 0;
    this.indicator = null;
    this.indicatorTimer = 0;
    this.overrideTimer = 0;
    this.returnTimer = 0;
    this.active = false;
    this.leadGap = null;
    this.targetSpeed = 0;
    this.overtakes = 0;
    this.assist = { throttle: 0, brake: 0, steer: 0 };
  }

  /** Snap the committed lane onto whatever lane the car is in right now. */
  engage(road, vehicle) {
    const lane = clamp(road.laneIndexAt(vehicle.t), 0, LANE_COUNT - 1);
    this.lane = lane;
    this.targetT = ROAD.laneCenters[lane];
    this.state = "cruising";
    this.blockedFor = 0;
    this.cooldown = 0;
    this.overrideTimer = 0;
    this.returnTimer = 0;
    this.indicator = null;
    this.indicatorTimer = 0;
  }

  /**
   * @param {number} dt
   * @param {{vehicle:object, road:object, traffic:object, input?:object, cruiseKmh?:number}} ctx
   */
  update(dt, ctx) {
    const { vehicle: v, road, traffic, input } = ctx;
    const cruiseKmh = Number.isFinite(ctx.cruiseKmh) ? ctx.cruiseKmh : 110;
    const speed = Math.max(0, v.u);

    this.cooldown = Math.max(0, this.cooldown - dt);
    this.overrideTimer = Math.max(0, this.overrideTimer - dt);
    if (this.indicatorTimer > 0) {
      this.indicatorTimer = Math.max(0, this.indicatorTimer - dt);
      if (this.indicatorTimer === 0) this.indicator = null;
    }

    // The driver always outranks the machine: braking or fighting the wheel
    // suspends the assist for a moment, exactly like ACC's override window.
    const driverBrake = input ? clamp01(input.brake) : 0;
    const driverSteer = input ? Math.abs(input.steer) : 0;
    if (driverBrake > 0.35 || driverSteer > 0.5) this.overrideTimer = 3.2;
    this.active = this.overrideTimer <= 0;

    // ---- Longitudinal target ---------------------------------------------
    const limit = road.speedLimitAt(v.s);
    const targetSpeed = Math.min(cruiseKmh / 3.6, limit / 3.6 + 1.5);
    this.targetT = ROAD.laneCenters[this.lane];

    const lead = traffic.nearestAhead(v.s, this.targetT, 2.0, 130);
    this.leadGap = lead ? lead.gap : null;

    const safeGap = 6 + speed * 1.45;
    let target = targetSpeed;
    if (lead) {
      if (lead.gap < 6 && lead.car.speed < 1.5) {
        target = 0;
      } else if (lead.gap < safeGap) {
        target = Math.min(
          target,
          lead.car.speed + Math.max(0, lead.gap - safeGap) * 0.6
        );
      }
    }
    this.targetSpeed = Math.max(0, target);

    let throttle = 0;
    let brake = 0;
    const err = this.targetSpeed - v.u;
    if (err > 0.15) {
      throttle = clamp01(err * 0.4);
    } else if (err < -0.15) {
      brake = clamp01(-err * 0.45);
    }
    if (lead && lead.gap < safeGap * 0.5) {
      throttle = 0;
      brake = Math.max(brake, 0.4);
    }

    // ---- Lane choice: overtake on the left, then keep right --------------
    const leadSlow = lead && lead.car.speed < targetSpeed - 2.0;
    const leadNear = lead && lead.gap < Math.max(28, speed * 1.5);

    if (leadNear && leadSlow) this.blockedFor += dt;
    else this.blockedFor = Math.max(0, this.blockedFor - dt * 1.5);

    if (this.state === "overtaking" && (!lead || lead.gap > 18)) {
      this.state = "cruising";
      this.returnTimer = 1.4;
    }

    if (
      this.state === "cruising" &&
      this.blockedFor > AUTOPILOT.blockedTime &&
      this.cooldown <= 0
    ) {
      const left = this.lane + 1;
      if (left < LANE_COUNT && this._laneClear(traffic, v.s, left, speed)) {
        this.lane = left;
        this.state = "overtaking";
        this.cooldown = AUTOPILOT.overtakeCooldown;
        this.blockedFor = 0;
        this.indicator = "left";
        this.indicatorTimer = AUTOPILOT.laneChangeTime;
        this.overtakes += 1;
      }
    }

    if (this.state === "cruising" && this.lane > 0) {
      this.returnTimer = Math.max(0, this.returnTimer - dt);
      if (this.returnTimer <= 0) {
        const right = this.lane - 1;
        if (this._laneClear(traffic, v.s, right, speed, 70)) {
          this.lane = right;
          this.indicator = "right";
          this.indicatorTimer = AUTOPILOT.laneChangeTime;
        }
      }
    }

    // ---- Lateral control --------------------------------------------------
    const laneErr = v.t - this.targetT; // + = right of the lane centre
    const steerCmd = clamp(
      laneErr * AUTOPILOT.laneGain * (1 + speed * 0.02) -
        v.yawRel * AUTOPILOT.headingGain -
        v.r * AUTOPILOT.yawRateGain,
      -AUTOPILOT.maxSteer,
      AUTOPILOT.maxSteer
    );

    this.assist.throttle = this.active ? throttle : 0;
    this.assist.brake = this.active ? brake : 0;
    this.assist.steer = this.active ? steerCmd : 0;

    return {
      active: this.active,
      assist: this.assist,
      indicator: this.active ? this.indicator : null,
      state: this.state,
      lane: this.lane,
      overtaking: this.state === "overtaking",
      leadGap: this.leadGap,
      targetKmh: Math.round(this.targetSpeed * 3.6),
      overtakes: this.overtakes,
      override: this.overrideTimer > 0,
    };
  }

  /** True when the given lane has no same-direction car inside the window. */
  _laneClear(traffic, s, laneIdx, speed, ahead = AUTOPILOT.overtakeGap) {
    const t = ROAD.laneCenters[laneIdx];
    const behind = 14 + speed * 0.5;
    const front = ahead + speed * 1.1;
    for (const car of traffic.cars) {
      if (car.dir < 0) continue;
      if (Math.abs(car.t - t) > 2.0) continue;
      const ds = car.s - s;
      if (ds > -behind && ds < front) return false;
    }
    return true;
  }
}
