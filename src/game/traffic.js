// AI traffic. Cars live in road space (s, t) and only exist near the player:
// they spawn ahead/behind, follow the vehicle in front, overtake when the lane
// is free, and are recycled once they fall too far behind.
//
// Both directions are simulated: our carriageway (t > 0) and the oncoming one
// (t < 0), where cars run "backwards" along s with reversed heading.

import { ROAD } from "./constants.js";

const COLORS = [
  "#e5e7eb",
  "#94a3b8",
  "#334155",
  "#b91c1c",
  "#1d4ed8",
  "#047857",
  "#b45309",
  "#7c3aed",
  "#111827",
  "#f1f5f9",
];

const KINDS = {
  sedan: { length: 4.6, width: 1.84, height: 1.42, weight: 0.55, speed: [25, 34] },
  suv: { length: 4.9, width: 1.96, height: 1.68, weight: 0.3, speed: [24, 32] },
  van: { length: 5.4, width: 2.0, height: 2.05, weight: 0.1, speed: [22, 28] },
  truck: { length: 9.2, width: 2.44, height: 3.1, weight: 0.05, speed: [18, 23] },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

export class Traffic {
  constructor(road, seed = 20261122) {
    this.road = road;
    this.cars = [];
    this.rng = mulberry32(seed);
    this.nextId = 1;
    this.density = 0.6;
    this.ignorePlayer = true;
    this.bounds = { behind: 420, ahead: 520 };
  }

  reset(playerS) {
    this.cars.length = 0;
    this.nextId = 1;
    this.rng = mulberry32(20261122);
    this._seedAround(playerS);
  }

  setDensity(d) {
    this.density = clamp(d, 0, 1);
    return this.targetCount();
  }

  targetCount() {
    return Math.round(5 + this.density * 19); // 5 … 24
  }

  _seedAround(playerS) {
    const count = this.targetCount();
    for (let i = 0; i < count; i++) {
      const ahead = 40 + (i / count) * 430;
      this._spawn(playerS + ahead, true);
    }
    // A couple behind for mirror/BSM relevance.
    for (let i = 0; i < 3; i++) this._spawn(playerS - 60 - i * 90, true);
  }

  _makeCar(s, opposite, forcedKind) {
    const rng = this.rng;
    const kindName =
      forcedKind ||
      (rng() < 0.05 ? "truck" : rng() < 0.3 ? "suv" : rng() < 0.15 ? "van" : "sedan");
    const kind = KINDS[kindName];
    const laneCenters = opposite ? ROAD.oppositeLaneCenters : ROAD.laneCenters;
    // Trucks and vans prefer the slow (right) lane.
    let lane = Math.floor(rng() * laneCenters.length);
    if ((kindName === "truck" || kindName === "van") && rng() < 0.75) lane = 0;
    if (kindName === "truck" && !opposite) lane = 0;
    const t = laneCenters[lane];
    const desired = kind.speed[0] + rng() * (kind.speed[1] - kind.speed[0]);
    return {
      id: this.nextId++,
      kind: kindName,
      length: kind.length,
      width: kind.width,
      height: kind.height,
      color: pick(rng, COLORS),
      s,
      t,
      lane,
      baseT: t,
      targetT: t,
      dir: opposite ? -1 : 1,
      speed: desired,
      desired,
      brake: false,
      indicator: null,
      laneChange: 0,
      blockedFor: 0,
      wheelSpin: 0,
    };
  }

  _spawn(s, forceAhead = false, opposite = null) {
    const rng = this.rng;
    const isOpposite = opposite === null ? rng() < 0.28 : opposite;
    const car = this._makeCar(s, isOpposite);
    // Reject overlapping placements.
    for (let attempt = 0; attempt < 8; attempt++) {
      const clash = this.cars.some(
        (o) => Math.abs(o.s - car.s) < (o.length + car.length) / 2 + 6 && Math.abs(o.t - car.t) < 2.4
      );
      if (!clash) break;
      car.s += car.dir * (14 + this.rng() * 30);
    }
    if (forceAhead && car.s < 20) car.s = 20;
    this.cars.push(car);
    return car;
  }

  _recycle(car, playerS) {
    // Re-use the slot: put it far enough away to be unseen.
    const rng = this.rng;
    const ahead = rng() < 0.65;
    car.s = playerS + (ahead ? 460 + rng() * 180 : -(380 + rng() * 180));
    const opposite = rng() < 0.28;
    const lanes = opposite ? ROAD.oppositeLaneCenters : ROAD.laneCenters;
    car.lane = Math.floor(rng() * lanes.length);
    car.t = lanes[car.lane];
    car.baseT = car.t;
    car.targetT = car.t;
    car.dir = opposite ? -1 : 1;
    const kind = KINDS[car.kind];
    car.speed = kind.speed[0] + rng() * (kind.speed[1] - kind.speed[0]);
    car.desired = car.speed;
    car.brake = false;
    car.indicator = null;
    car.laneChange = 0;
    car.blockedFor = 0;
  }

  /**
   * Advance traffic and keep the population around the player.
   * @param {number} dt
   * @param {{s:number,t:number,speed:number,dir:number}} player
   */
  update(dt, player) {
    const { behind, ahead } = this.bounds;
    const target = this.targetCount();
    const lanes = ROAD.laneCenters;

    for (const car of this.cars) {
      const laneCenters = car.dir > 0 ? ROAD.laneCenters : ROAD.oppositeLaneCenters;

      // ---- Car following -------------------------------------------------
      let leader = null;
      let leaderGap = Infinity;
      for (const other of this.cars) {
        if (other === car || other.dir !== car.dir) continue;
        const delta = (other.s - car.s) * car.dir;
        if (delta <= 0 || delta > 140) continue;
        if (Math.abs(other.t - car.t) > 1.9) continue;
        const gap = delta - (car.length + other.length) / 2;
        if (gap < leaderGap) {
          leaderGap = gap;
          leader = other;
        }
      }
      // The player is an obstacle too.
      const playerDelta = (player.s - car.s) * car.dir;
      if (
        !this.ignorePlayer &&
        playerDelta > 0 &&
        playerDelta < 140 &&
        Math.abs(player.t - car.t) < 2.0
      ) {
        const gap = playerDelta - (car.length + 4.6) / 2;
        if (gap < leaderGap) {
          leaderGap = gap;
          leader = { speed: player.speed, isPlayer: true };
        }
      }

      const safeGap = 6 + car.speed * 1.45;
      let targetSpeed = car.desired;
      car.brake = false;
      if (leader && leaderGap < safeGap) {
        const closing = car.speed - (leader.speed || 0);
        if (leaderGap < safeGap * 0.55 || closing > 3) {
          car.brake = true;
          targetSpeed = Math.max(0, leader.speed - 2.5);
        } else {
          targetSpeed = Math.min(car.desired, leader.speed + (leaderGap - safeGap) * 0.35);
        }
        car.blockedFor += dt;
      } else {
        car.blockedFor = Math.max(0, car.blockedFor - dt * 0.6);
      }

      // ---- Lane changes --------------------------------------------------
      if (car.dir > 0) {
        let wantChange = false;
        if (car.blockedFor > 2.2 && car.laneChange <= 0) wantChange = true;
        else if (
          this.rng() < dt * 0.02 &&
          car.speed > 22 &&
          car.kind !== "truck" &&
          car.laneChange <= 0
        ) {
          wantChange = true;
        }
        if (wantChange) {
          const dirLane = this.rng() < 0.5 ? -1 : 1;
          for (const candidate of [dirLane, -dirLane]) {
            const newLane = car.lane + candidate;
            if (newLane < 0 || newLane >= laneCenters.length) continue;
            const free = this._laneFree(car, newLane, player);
            if (free) {
              car.lane = newLane;
              car.targetT = laneCenters[newLane];
              car.laneChange = 2.4;
              // Increasing lane index moves towards the median = left.
              car.indicator = candidate > 0 ? "left" : "right";
              car.blockedFor = 0;
              break;
            }
          }
        }
      }

      if (car.laneChange > 0) {
        car.laneChange -= dt;
        if (car.laneChange <= 0) car.indicator = null;
      }

      // ---- Longitudinal integration -------------------------------------
      const accel = clamp((targetSpeed - car.speed) * 1.1, -7.5, 2.4);
      car.speed = Math.max(0, car.speed + accel * dt);
      car.speed = Math.min(car.speed, car.desired * 1.25);
      car.brake = car.brake || accel < -1.2;
      car.s += car.dir * car.speed * dt;

      // ---- Lateral integration ------------------------------------------
      const dtLat = car.targetT - car.t;
      if (Math.abs(dtLat) > 0.02) {
        const step = clamp(dtLat, -2.4 * dt, 2.4 * dt);
        car.t += step;
      } else {
        car.t = car.targetT;
      }

      // ---- Recycling -----------------------------------------------------
      const rel = car.s - player.s;
      if (rel > ahead || rel < -behind) {
        this._recycle(car, player.s);
      }
      this.road.ensure(car.s + 300);
    }

    // Top the population back up.
    if (this.cars.length < target) {
      const missing = target - this.cars.length;
      for (let i = 0; i < missing; i++) {
        this._spawn(player.s + 300 + i * 30 + this.rng() * 80, true);
      }
    } else if (this.cars.length > target) {
      // Trim the farthest cars, preserving the pool order used by the renderer.
      while (this.cars.length > target) {
        let farthest = 0;
        for (let i = 1; i < this.cars.length; i++) {
          if (Math.abs(this.cars[i].s - player.s) > Math.abs(this.cars[farthest].s - player.s)) {
            farthest = i;
          }
        }
        this.cars.splice(farthest, 1);
      }
    }

    void lanes;
  }

  _laneFree(car, lane, player) {
    const laneCenters = car.dir > 0 ? ROAD.laneCenters : ROAD.oppositeLaneCenters;
    const t = laneCenters[lane];
    for (const other of this.cars) {
      if (other === car || other.dir !== car.dir) continue;
      if (Math.abs(other.t - t) > 1.6) continue;
      const delta = (other.s - car.s) * car.dir;
      if (delta > -25 && delta < 55 + car.speed * 1.1) return false;
    }
    const playerDelta = (player.s - car.s) * car.dir;
    if (
      !this.ignorePlayer &&
      playerDelta > -20 &&
      playerDelta < 60 &&
      Math.abs(player.t - t) < 2.2
    )
      return false;
    return true;
  }

  /** Nearest same-direction vehicle ahead of the player in the given lane band. */
  nearestAhead(playerS, playerT, band = 2.1, maxDistance = 140) {
    let best = null;
    let bestGap = Infinity;
    for (const car of this.cars) {
      if (car.dir < 0) continue;
      if (Math.abs(car.t - playerT) > band) continue;
      const delta = car.s - playerS;
      if (delta <= 0 || delta > maxDistance) continue;
      const gap = delta - car.length / 2 - 2.2;
      if (gap < bestGap) {
        bestGap = gap;
        best = car;
      }
    }
    return best ? { car: best, gap: Math.max(0, bestGap) } : null;
  }

  /** Any vehicle whose body overlaps the given road-space rectangle. */
  overlaps(s, t, halfLength, halfWidth) {
    for (const car of this.cars) {
      const ds = Math.abs(car.s - s);
      const dt = Math.abs(car.t - t);
      if (ds < halfLength + car.length / 2 && dt < halfWidth + car.width / 2) {
        return car;
      }
    }
    return null;
  }

  /** Traffic in the adjacent lane bands, for blind-spot monitoring. */
  adjacent(playerS, playerT) {
    let left = null;
    let right = null;
    for (const car of this.cars) {
      if (car.dir < 0) continue;
      const dt = car.t - playerT;
      const ds = car.s - playerS;
      if (ds < -14 || ds > 6) continue;
      if (dt > 1.5 && dt < 4.9) right = right || car;
      else if (dt < -1.5 && dt > -4.9) left = left || car;
    }
    return { left: !!left, right: !!right };
  }
}
