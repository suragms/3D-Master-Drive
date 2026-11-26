// Vehicle dynamics for MasterDrive 3D.
//
// Model: a dynamic single-track ("bicycle") model with load transfer, per-axle
// slip angles, a grip-limited friction circle, aerodynamic drag, engine braking
// and a six-speed gearbox with automatic, manual (clutch) and tip-tronic modes.
//
// Conventions
//   s      distance along the road centreline (m)
//   t      lateral offset from the centreline, positive to the driver's right
//   u      longitudinal body velocity (m/s, positive forward)
//   vy     lateral body velocity (m/s, positive to the driver's LEFT)
//   r      yaw rate (rad/s, positive turning LEFT)
//   steer  front wheel angle (rad, positive steering LEFT)
//   heading world yaw (rad, three.js rotation.y semantics)

import { ROAD, VEHICLE } from "./constants.js";

const G = 9.81;
const RHO = 1.225;
const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function lerp(a, b, f) {
  return a + (b - a) * f;
}
export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function torqueFactorAtRpm(rpm, curve) {
  if (rpm <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    if (rpm <= curve[i][0]) {
      const [r0, f0] = curve[i - 1];
      const [r1, f1] = curve[i];
      const k = (rpm - r0) / (r1 - r0);
      return f0 + (f1 - f0) * k;
    }
  }
  return curve[curve.length - 1][1];
}

export class Vehicle {
  constructor(spec = VEHICLE) {
    this.spec = spec;
    this.reset(ROAD.startS, ROAD.laneCenters[ROAD.startLane], 0);
  }

  /** Swap the vehicle tuning (only safe while parked / between runs). */
  setSpec(spec) {
    this.spec = spec;
  }

  reset(s = ROAD.startS, t = ROAD.laneCenters[ROAD.startLane], heading = 0, gearMode = "auto") {
    const v = this.spec;
    this.s = s;
    this.t = t;
    this.heading = heading;
    this.u = 0;
    this.vy = 0;
    this.r = 0;
    this.steer = 0;
    this.steerInput = 0;
    this.yawRel = 0;
    this.accelLong = 0;
    this.accelLat = 0;
    this.slip = 0;

    this.gearMode = gearMode; // "auto" | "manual"
    this.gear = -2; // -2 = P, -1 = R, 0 = N, 1..6
    this.autoGear = 1;
    this.shiftTimer = 0;
    this.kickdownTimer = 0;
    // Reverse can only be auto-selected once the driver has come to a full stop
    // and released the brake; this latch stops braking in traffic from slotting
    // the car into reverse.
    this.reverseArm = true;

    this.engineOn = true;
    this.stalled = false;
    this.rpm = v.engine.idleRpm;
    this.throttle = 0;
    this.brake = 0;
    this.clutchPedal = 0;
    this.handbrake = false;
    this.engineTorque = 0;
    this.driveForce = 0;

    this.wheelSpin = 0;
    this.absActive = false;
    this.tcActive = false;
    this.escActive = false;

    this.fuel = v.fuel.capacity;
    this.tireWear = { fl: 0.02, fr: 0.02, rl: 0.02, rr: 0.02 };
    this.damage = 0;
    this.odometer = 0;
    this.trip = 0;

    this.pitch = 0;
    this.roll = 0;
    this.wheelRotation = 0;
    this.shoulder = false;
    this.wrongWay = false;
    this.events = [];
    this.stopTimer = 0;
  }

  get speed() {
    return Math.abs(this.u);
  }

  get speedKmh() {
    return Math.abs(this.u) * 3.6;
  }

  get gearNumber() {
    if (this.gear > 0) return this.gear;
    if (this.gear === -1) return -1;
    return 0;
  }

  get gearLabel() {
    if (this.gear === -2) return "P";
    if (this.gear === -1) return "R";
    if (this.gear === 0) return "N";
    if (this.gearMode === "auto") return "D";
    return String(this.gear);
  }

  selectGear(gear) {
    if (this.gearMode === "manual" && gear > 0) {
      this.gear = clamp(gear, 1, 6);
    } else {
      this.gear = clamp(gear, -2, 6);
    }
    this.shiftTimer = this.spec.gearbox.shiftTime * 0.6;
  }

  /** Move the manual H-pattern selector one step: R → N → 1 → … → 6. */
  shiftUp() {
    if (this.gearMode !== "manual") return;
    if (this.gear === -1) {
      this.gear = 0;
    } else if (this.gear === 0) {
      this.gear = 1;
    } else if (this.gear < 6) {
      this.gear += 1;
    }
    this.shiftTimer = this.spec.gearbox.shiftTime;
  }

  /** Move the manual H-pattern selector one step down, down to reverse. */
  shiftDown() {
    if (this.gearMode !== "manual") return;
    if (this.gear === -2) return;
    if (this.gear > 1) {
      this.gear -= 1;
    } else if (this.gear === 1) {
      this.gear = 0;
    } else if (this.gear === 0) {
      // Neutral down into reverse only when (nearly) stationary.
      if (Math.abs(this.u) < 0.6) this.gear = -1;
    }
    this.shiftTimer = this.spec.gearbox.shiftTime;
  }

  setGearMode(mode) {
    if (mode === this.gearMode) return;
    this.gearMode = mode;
    if (mode === "manual") {
      if (this.gear <= 0) this.gear = 1;
    } else {
      this.gear = this.u >= 0 ? 1 : -1;
      this.autoGear = Math.max(1, this.gear);
    }
  }

  _ratioForGear() {
    const gb = this.spec.gearbox;
    if (this.gear > 0) return gb.ratios[this.gear - 1] * gb.finalDrive;
    if (this.gear === -1) return gb.reverse * gb.finalDrive;
    return 0;
  }

  /**
   * Select a drivetrain range. Automatic cars use P/R/N/D (with the internal
   * cog chosen by kickdown logic); manual cars use P/R/N plus 1…6.
   */
  selectRange(range) {
    const key = String(range || "").toUpperCase();
    if (this.gearMode === "auto") {
      if (key === "P") {
        this.gear = -2;
        this.stopTimer = 0;
      } else if (key === "R") {
        // Reverse is only selectable from a standstill — a moving car must be
        // braked to rest first, exactly like a real automatic.
        if (Math.abs(this.u) < 0.35) {
          this.gear = -1;
          this.stopTimer = 0;
        }
      } else if (key === "N") {
        this.gear = 0;
      } else if (key === "D") {
        this.autoGear = Math.max(1, this.autoGear);
        this.gear = this.autoGear;
      }
      this.shiftTimer = this.spec.gearbox.shiftTime * 0.5;
      return;
    }
    if (key === "P") this.gear = -2;
    else if (key === "R") {
      // Even with a clutch, reverse is a manoeuvring range: never slot it while
      // the car is rolling forward.
      if (Math.abs(this.u) < 1.5) this.gear = -1;
    } else if (key === "N") this.gear = 0;
    else if (key === "D") this.gear = 1;
    this.shiftTimer = this.spec.gearbox.shiftTime * 0.5;
  }

  _updateAutoGearbox(dt, throttleRaw, brakeRaw) {
    if (this.gearMode !== "auto") return;
    const gb = this.spec.gearbox;

    if (this.shiftTimer > 0) this.shiftTimer -= dt;

    // Only a genuinely stationary car may swap direction. Movement is measured
    // before the pedal roles are swapped so braking never engages reverse.
    const stopped = Math.abs(this.u) < 0.12;

    // Park: released by the throttle. Holding the brake at a dead stop selects
    // reverse (no need to find a lever); releasing everything stays in park.
    if (this.gear === -2) {
      if (throttleRaw > 0.05) {
        this.gear = 1;
        this.autoGear = 1;
        this.stopTimer = 0;
      } else if (stopped && brakeRaw > 0.45) {
        this.stopTimer += dt;
        if (this.stopTimer > 0.45) {
          this.gear = -1;
          this.stopTimer = 0;
          this.reverseArm = false;
        }
      } else {
        this.stopTimer = 0;
      }
      return;
    }

    if (this.gear === -1) {
      // Leaving reverse: a throttle press while stopped rolls forward again.
      if (stopped && throttleRaw > 0.12) {
        this.gear = 1;
        this.autoGear = 1;
        this.stopTimer = 0;
        return;
      }
      if (Math.abs(this.u) >= 0.12) this.stopTimer = 0;
      return;
    }

    if (this.gear === 0) {
      if (throttleRaw > 0.12) {
        this.gear = 1;
        this.autoGear = 1;
      }
      return;
    }

    if (stopped) {
      // Reverse needs a deliberate stop: come to rest, release the brake, then
      // press it again. Braking to a halt in traffic can never select reverse.
      if (brakeRaw < 0.15) this.reverseArm = true;
      if (brakeRaw > 0.45 && throttleRaw < 0.05 && this.reverseArm) {
        this.stopTimer += dt;
        if (this.stopTimer > 0.6) {
          this.gear = -1;
          this.stopTimer = 0;
          this.reverseArm = false;
          return;
        }
      } else {
        this.stopTimer = Math.max(0, this.stopTimer - dt * 2);
      }
    } else {
      this.stopTimer = 0;
      this.reverseArm = false;
    }

    // Synchronise the internal gear with the selector.
    if (this.autoGear < 1) this.autoGear = 1;
    this.gear = this.autoGear;

    if (this.shiftTimer > 0) return;

    const up = lerp(gb.upshiftRpm, gb.upshiftRpmFull, clamp01(throttleRaw));
    const down = lerp(gb.downshiftRpm, gb.downshiftRpmFull, clamp01(throttleRaw));

    if (this.rpm > up && this.autoGear < 6) {
      this.autoGear += 1;
      this.shiftTimer = gb.shiftTime;
    } else if (this.rpm < down && this.autoGear > 1) {
      this.autoGear -= 1;
      this.shiftTimer = gb.shiftTime;
    } else if (
      throttleRaw > 0.86 &&
      this.rpm < 2300 &&
      this.autoGear > 1 &&
      this.kickdownTimer <= 0
    ) {
      this.autoGear -= 1;
      this.shiftTimer = gb.shiftTime * 0.7;
      this.kickdownTimer = 0.8;
    }
    if (this.kickdownTimer > 0) this.kickdownTimer -= dt;
  }

  /**
   * Advance the vehicle by dt seconds.
   * @param {number} dt
   * @param {{throttle:number,brake:number,steer:number,handbrake:boolean,clutch:number,shiftUp:boolean,shiftDown:boolean}} input
   * @param {{road:import('./road.js').Road, grip:number, assists:string}} env
   */
  step(dt, input, env) {
    dt = clamp(dt, 0.0005, 0.05);
    const v = this.spec;
    const road = env.road;
    const assists = env.assists || "full";
    this.events.length = 0;

    const throttleRaw = clamp01(input.throttle || 0);
    const brakeRaw = clamp01(input.brake || 0);
    this.handbrake = !!input.handbrake;
    this.clutchPedal = clamp01(input.clutch || 0);

    // Steering input slew: keyboard steering is a rate, not a position.
    const steerTarget = clamp(input.steer || 0, -1, 1);
    const slew = v.steerRate * dt * (steerTarget === 0 ? 1.7 : 1);
    this.steerInput += clamp(steerTarget - this.steerInput, -slew, slew);

    this._updateAutoGearbox(dt, throttleRaw, brakeRaw);

    // In reverse the pedals swap roles: S drives backwards, W brakes.
    const reversing = this.gear === -1;
    const throttleIn = reversing ? brakeRaw : throttleRaw;
    const brakeIn = reversing ? throttleRaw : brakeRaw;

    // Travelling backwards mirrors the steering response.
    const direction = this.u < -0.3 ? -1 : 1;

    // ---- Engine -----------------------------------------------------------
    const gb = v.gearbox;
    const ratio = this._ratioForGear();
    const wheelRpm =
      ratio > 0 ? (Math.abs(this.u) / (TAU * v.wheelRadius)) * ratio * 60 : 0;

    const engagement =
      this.gearMode === "manual" ? clamp01(1 - this.clutchPedal) * (this.gear === 0 ? 0 : 1) : this.gear === 0 ? 0 : 1;

    const speedSlip = clamp01(1 - Math.abs(this.u) / 10);
    const freeRpm = v.engine.idleRpm + throttleIn * (v.engine.limiterRpm - v.engine.idleRpm) * 0.92;
    let coupledRpm = Math.max(v.engine.idleRpm, wheelRpm);
    if (this.gearMode === "auto") {
      coupledRpm += throttleIn * speedSlip * 2100;
    }
    let rpmTarget;
    if (!this.engineOn || this.stalled) rpmTarget = 0;
    else rpmTarget = coupledRpm * engagement + freeRpm * (1 - engagement);
    if (this.shiftTimer > 0) rpmTarget = Math.max(v.engine.idleRpm, wheelRpm);

    const rpmLag = this.stalled ? 0.35 : 0.07;
    this.rpm = lerp(this.rpm, clamp(rpmTarget, 0, v.engine.limiterRpm), clamp01(dt / rpmLag));

    let torque = 0;
    if (this.engineOn && !this.stalled) {
      const tqFactor = torqueFactorAtRpm(this.rpm, v.engine.torqueCurve);
      torque = v.engine.maxTorque * tqFactor * throttleIn;
      // Idle governor.
      if (this.rpm < v.engine.idleRpm + 80 && engagement > 0.6) {
        torque += v.engine.maxTorque * 0.1;
      }
      // Engine braking / overrun.
      if (throttleIn < 0.03 && this.rpm > v.engine.idleRpm + 120) {
        torque -= v.engine.maxTorque * v.engine.engineBraking * (this.rpm / v.engine.redlineRpm);
      }
      // Rev limiter: cut fuel.
      if (this.rpm >= v.engine.limiterRpm) torque = -2;
      if (this.shiftTimer > 0) torque *= 0.15;
    }
    this.engineTorque = torque;

    // ---- Load transfer ----------------------------------------------------
    const aLongPrev = this.accelLong || 0;
    const staticFront = (v.mass * G * v.cgToRear) / v.wheelbase;
    const staticRear = (v.mass * G * v.cgToFront) / v.wheelbase;
    const transfer = (v.mass * aLongPrev * v.cgHeight) / v.wheelbase;
    const minLoad = v.mass * G * 0.14;
    let Fzf = clamp(staticFront - transfer, minLoad, v.mass * G - minLoad);
    let Fzr = clamp(staticRear + transfer, minLoad, v.mass * G - minLoad);

    // ---- Grip -------------------------------------------------------------
    const wear = (this.tireWear.fl + this.tireWear.fr + this.tireWear.rl + this.tireWear.rr) / 4;
    const tireFactor = 1 - v.grip.wornTirePenalty * wear;
    const damageFactor = 1 - this.damage * 0.35;
    let mu = env.grip * tireFactor * damageFactor;
    if (this.shoulder) mu *= 0.94;
    const muF = mu;
    let muR = mu;

    // ---- Drive force ------------------------------------------------------
    let driveForce = 0;
    let wheelSpin = 0;
    let tcActive = false;
    if (this.engineOn && !this.stalled && ratio > 0 && engagement > 0.05) {
      driveForce = (torque * ratio * gb.efficiency * engagement) / v.wheelRadius;
      if (this.gear === -1) driveForce = -Math.abs(driveForce);
      const tractionMax = muR * Fzr * 1.02;
      if (Math.abs(driveForce) > tractionMax) {
        wheelSpin = clamp01(Math.abs(driveForce) / tractionMax - 1);
        if (assists !== "off") {
          tcActive = true;
          driveForce = Math.sign(driveForce) * tractionMax * 0.93;
        } else {
          driveForce = Math.sign(driveForce) * tractionMax * 1.06;
        }
      }
    } else if (this.engineOn && !this.stalled && this.gear === 0 && throttleIn > 0.05) {
      // Neutral revving: no drive.
      driveForce = 0;
    }
    this.driveForce = driveForce;
    this.wheelSpin = wheelSpin;
    this.tcActive = tcActive;

    // ---- Steering ---------------------------------------------------------
    const speedAbs = Math.abs(this.u);
    const assistF = assists === "full" ? 1.15 : assists === "sport" ? 1.5 : 2.4;
    const gripLat = mu * G * assistF;
    let steerCap = Math.atan((gripLat * v.wheelbase) / (speedAbs * speedAbs + 3));
    steerCap = Math.min(steerCap, v.maxSteerAngle);
    this.steer = this.steerInput * steerCap;

    // ---- Brakes -----------------------------------------------------------
    const brakeDemand = brakeIn * v.brakeForceMax + (this.handbrake ? v.handbrakeForce : 0);
    let frontBrake = brakeDemand * 0.62;
    let rearBrake = brakeDemand * 0.38;
    const maxFrontBrake = muF * Fzf;
    const maxRearBrake = (this.handbrake ? muR * 0.45 : muR) * Fzr;
    let absActive = false;
    if (frontBrake > maxFrontBrake) {
      absActive = true;
      frontBrake = maxFrontBrake;
    }
    if (rearBrake > maxRearBrake) {
      absActive = absActive || brakeIn > 0.05;
      rearBrake = maxRearBrake;
    }
    if (this.handbrake) {
      // Locking the rear axle removes most lateral capability.
      muR *= 0.42;
    }

    // ---- Lateral tire forces ---------------------------------------------
    const Lf = v.cgToFront;
    const Lr = v.cgToRear;
    const uSafe = Math.max(speedAbs, 1.4);
    const steerEff = this.steer * direction;
    const alphaF = steerEff - Math.atan2(this.vy + Lf * this.r, uSafe);
    const alphaR = -Math.atan2(this.vy - Lr * this.r, uSafe);

    // Friction circle: longitudinal braking eats into lateral grip.
    const fyMaxF = Math.sqrt(Math.max(0, (muF * Fzf) ** 2 - frontBrake ** 2));
    const fyMaxR = Math.sqrt(Math.max(0, (muR * Fzr) ** 2 - rearBrake ** 2));
    let Fyf = clamp(v.corneringStiffnessFront * alphaF, -fyMaxF, fyMaxF);
    let Fyr = clamp(v.corneringStiffnessRear * alphaR, -fyMaxR, fyMaxR);

    // ---- Electronic stability control ------------------------------------
    let escActive = false;
    if (assists !== "off" && speedAbs > 4 && speedAbs < 65) {
      const rTarget = (this.u * Math.tan(steerEff)) / v.wheelbase;
      const err = this.r - rTarget;
      const threshold = assists === "full" ? 0.09 : 0.35;
      if (Math.abs(err) > threshold) {
        const gain = assists === "full" ? 900 : 380;
        const moment = -clamp(err * gain, -1, 1) * v.inertia * 1.6;
        Fyf += moment / Lf;
        Fyr -= moment / Lr;
        escActive = true;
      }
    }

    // ---- Steering assist ------------------------------------------------
    // Keyboard steering is digital: a tap rotates the car, and without a
    // counter-steer it keeps tracking diagonally into the barrier. With
    // assists on, a centred wheel eases the car back toward road-parallel,
    // which is what makes keyboard and gamepad driving controllable. Applied
    // after the heading integrates, below.
    const centreAssist =
      assists !== "off" && speedAbs > 3 && Math.abs(steerTarget) < 0.06;
    this.absActive = absActive;
    this.escActive = escActive;

    // ---- Longitudinal forces ---------------------------------------------
    this.accelLong = this.accelLong || 0;
    const drag = 0.5 * RHO * v.dragArea * this.u * Math.abs(this.u);
    const rollRes =
      Math.abs(this.u) > 0.05 ? v.rollingResistance * v.mass * G * Math.sign(this.u) : 0;
    const gradeAngle = Math.atan(road.slope(this.s)) * Math.cos(this.yawRel);
    let brakeForce = 0;
    if (Math.abs(this.u) > 0.02) {
      brakeForce = Math.sign(this.u) * (frontBrake + rearBrake);
    }
    const netLong =
      driveForce - brakeForce - drag - rollRes - v.mass * G * Math.sin(gradeAngle);
    let aLong = netLong / v.mass;

    const uBefore = this.u;
    this.u += aLong * dt;
    // Brakes may not drag the car backwards.
    if (brakeIn > 0.02 || this.handbrake) {
      if (uBefore >= 0 && this.u < 0) this.u = 0;
      if (uBefore <= 0 && this.u > 0) this.u = 0;
    }
    // Reverse is a manoeuvring range, not a second top gear.
    const reverseLimit = v.maxReverseSpeed || 5.6;
    if (this.gear === -1 && this.u < -reverseLimit) {
      this.u = -reverseLimit;
    }
    if (this.gear === -2) {
      this.u *= Math.max(0, 1 - 6 * dt);
      if (Math.abs(this.u) < 0.05) this.u = 0;
    }

    // ---- Lateral / yaw integration ---------------------------------------
    const aLat = (Fyf * Math.cos(this.steer) + Fyr) / v.mass - this.u * this.r;
    this.vy += aLat * dt;

    // Yaw moment; low-speed damping keeps the model well behaved.
    let yawAccel = (Lf * Fyf * Math.cos(this.steer) - Lr * Fyr) / v.inertia;
    this.r += yawAccel * dt;
    const lowSpeed = clamp01(1 - speedAbs / 5);
    this.vy *= 1 - lowSpeed * 3.4 * dt;
    this.r *= 1 - lowSpeed * 2.6 * dt;
    this.r = clamp(this.r, -2.4, 2.4);
    this.vy = clamp(this.vy, -12, 12);
    if (this.stalled) {
      this.r *= 1 - 1.5 * dt;
    }

    // World integration in road space. The car's forward direction has a
    // component along the road's right vector of -sin(yawRel): steering left
    // (positive yawRel) must therefore *decrease* t, moving toward the median.
    this.heading = wrapAngle(this.heading + this.r * dt);

    // Self-centring: unwind residual yaw toward road-parallel while the wheel
    // is centred. Rotating the heading directly (rather than adding a yaw
    // moment) cannot be overpowered by the tyre model's own alignment torque.
    if (centreAssist) {
      const rate = assists === "full" ? 2.6 : 1.4;
      const yaw = wrapAngle(this.heading - road.heading(this.s));
      const unwind = clamp(-yaw * rate * dt, -0.9 * dt, 0.9 * dt);
      this.heading = wrapAngle(this.heading + unwind);
      this.r *= 1 - clamp01(rate * 0.55 * dt);
      this.vy *= 1 - clamp01(rate * 0.45 * dt);
      if (Math.abs(this.heading - road.heading(this.s)) < 0.0015) {
        this.heading = road.heading(this.s);
        this.r = 0;
        this.vy = 0;
      }
      this.escActive = true;
    }

    const roadHeading = road.heading(this.s);
    this.yawRel = wrapAngle(this.heading - roadHeading);
    const cosPsi = Math.cos(this.yawRel);
    const sinPsi = Math.sin(this.yawRel);
    const ds = this.u * cosPsi - this.vy * sinPsi;
    const dLat = -this.u * sinPsi - this.vy * cosPsi;
    this.s += ds * dt;
    this.t += dLat * dt;
    if (this.s < 5) {
      this.s = 5;
      this.u = Math.min(this.u, 0);
    }

    // ---- Barriers ---------------------------------------------------------
    const halfWidth = v.bodyWidth / 2;
    const railLimit = ROAD.railOffset - halfWidth - 0.15;
    const medianLimit = ROAD.medianHalfWidth + halfWidth;
    const lateralSpeed = Math.abs(dLat);
    if (this.t > railLimit) this._hitBarrier(railLimit, lateralSpeed, "right");
    else if (this.t < -railLimit) this._hitBarrier(-railLimit, lateralSpeed, "left");
    else if (this.t >= 0 && this.t < medianLimit) {
      this._hitBarrier(medianLimit, lateralSpeed, "median");
    } else if (this.t < 0 && this.t > -medianLimit) {
      this._hitBarrier(-medianLimit, lateralSpeed, "median");
    }

    // ---- Surface / direction ---------------------------------------------
    this.shoulder = Math.abs(this.t) > ROAD.outerEdge - 0.2;
    this.wrongWay = this.t < -medianLimit && this.u > 1;

    // ---- Engine stall -----------------------------------------------------
    if (
      this.gearMode === "manual" &&
      this.engineOn &&
      !this.stalled &&
      engagement > 0.9 &&
      this.gear > 0 &&
      this.rpm < 480 &&
      throttleIn < 0.15 &&
      Math.abs(this.u) < 4
    ) {
      this.stalled = true;
      this.events.push({ type: "stall" });
    }
    if (this.stalled) {
      const restart =
        (this.clutchPedal > 0.5 || this.gear === 0) && throttleIn > 0.25;
      if (restart) {
        this.stalled = false;
        this.rpm = v.engine.idleRpm;
        this.events.push({ type: "start" });
      }
    }

    // ---- Wear, fuel and distance -----------------------------------------
    const wheelSlip = Math.abs(this.vy) / Math.max(1, Math.abs(this.u));
    this.slip = clamp01(wheelSlip * 2.2 + wheelSpin * 1.4 + brakeIn * 0.08);
    const latLoad = clamp01(Math.abs(aLat) / (G * 1.05));
    const wearRate =
      6e-6 + latLoad * latLoad * 2.2e-5 + brakeIn * 6e-6 + Math.abs(this.u) * 2e-7;
    this.tireWear.fl = clamp01(this.tireWear.fl + wearRate * dt);
    this.tireWear.fr = clamp01(this.tireWear.fr + wearRate * dt);
    this.tireWear.rl = clamp01(this.tireWear.rl + wearRate * 1.15 * dt);
    this.tireWear.rr = clamp01(this.tireWear.rr + wearRate * 1.15 * dt);

    if (this.engineOn && this.rpm > 0) {
      const powerKw = Math.abs((this.engineTorque * this.rpm * TAU) / 60) / 1000;
      const litresPerHour = v.fuel.idleConsumption + powerKw * v.fuel.consumptionPerKWh;
      this.fuel = Math.max(0, this.fuel - (litresPerHour / 3600) * dt);
    }
    if (this.fuel <= 0.001) {
      this.engineOn = false;
    }

    const travelled = Math.abs(ds) * dt;
    this.odometer += travelled;
    this.trip += travelled;

    // ---- Visual dynamics --------------------------------------------------
    const slopeAngle = Math.atan(road.slope(this.s)) * cosPsi;
    const pitchTarget = -slopeAngle - clamp(aLong * 0.0045, -0.03, 0.05);
    const rollTarget = clamp((this.u * this.r * 0.0095), -0.075, 0.075);
    this.pitch = lerp(this.pitch, pitchTarget, clamp01(dt * 6));
    this.roll = lerp(this.roll, rollTarget, clamp01(dt * 5));
    this.accelLong = lerp(this.accelLong, aLong, clamp01(dt * 8));
    this.accelLat = lerp(this.accelLat, aLat, clamp01(dt * 8));
    this.wheelRotation += ((this.u * dt) / v.wheelRadius) * (1 + wheelSpin * 0.8);
    this.throttle = throttleRaw;
    this.brake = brakeRaw;
    this.driveThrottle = throttleIn;

    if (this.handbrake) this.events.push({ type: "handbrake" });
  }

  _hitBarrier(limit, lateralSpeed, side) {
    const impact = Math.max(0, lateralSpeed);
    this.t = limit;
    if (impact > 0.6) {
      this.damage = clamp01(this.damage + impact * 0.0035);
      this.u *= 1 - clamp(impact * 0.01, 0, 0.22);
      this.vy = -this.vy * 0.18;
      this.r *= 0.55;
      this.events.push({ type: "impact", side, strength: impact });
    }
  }
}
