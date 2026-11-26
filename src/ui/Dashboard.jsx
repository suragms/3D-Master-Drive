/**
 * MasterDrive 3D — in-game HUD overlay.
 *
 * Pure presentation layer: reads the frozen `hud` snapshot and calls the
 * stable `actions` object. Everything is optional-chained so an empty `{}`
 * snapshot still renders a complete, calm dashboard.
 *
 * Layout zones (all anchored, never overlapping at 1280×720):
 *   top-left        ADAS strip
 *   top-right       status rail (mode, clock, score, camera, weather)
 *   centre          warning stack
 *   bottom-left     minimap
 *   bottom-centre   instrument cluster
 *   bottom-right    toasts + controls card
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Icon from "./icons.jsx";
import "./ui.css";

const KMH_TO_MPH = 0.621371;
const L_TO_GAL = 0.264172052;
const ARC_START = 150;
const ARC_SWEEP = 240;

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const finite = (value, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const frac = (value) => clamp(finite(value), 0, 1);

const unitShort = (speedUnit) => (speedUnit === "mph" ? "mph" : "km/h");
const distanceUnit = (units) => (units === "imperial" ? "mi" : "km");
const distanceIn = (km, units) => finite(km) * (units === "imperial" ? KMH_TO_MPH : 1);
const volumeIn = (liters, units) => finite(liters) * (units === "imperial" ? L_TO_GAL : 1);

function formatInt(value) {
  return Math.round(finite(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function formatClock(seconds) {
  const total = Math.max(0, Math.floor(finite(seconds)));
  const minutes = Math.floor(total / 60);
  return `${String(minutes).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function formatHours(hours) {
  const wrapped = ((finite(hours, 17.4) % 24) + 24) % 24;
  let h = Math.floor(wrapped);
  let m = Math.round((wrapped - h) * 60);
  if (m === 60) {
    m = 0;
    h = (h + 1) % 24;
  }
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const isNum = (value) => typeof value === "number" && Number.isFinite(value);

function polar(cx, cy, radius, degrees) {
  const radians = (degrees * Math.PI) / 180;
  return [cx + radius * Math.cos(radians), cy + radius * Math.sin(radians)];
}

function arcPath(cx, cy, radius, from, to) {
  if (!(to > from)) return null;
  const [x0, y0] = polar(cx, cy, radius, from);
  const [x1, y1] = polar(cx, cy, radius, to);
  const large = to - from > 180 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/* ═══════════════════════════════════════════════════════════════════════
   Shared micro components
   ═══════════════════════════════════════════════════════════════════════ */

function Bar({ value, tone = "accent", className = "" }) {
  const width = frac(value) * 100;
  return (
    <span className={`md-bar md-bar--${tone}${className ? ` ${className}` : ""}`} aria-hidden="true">
      <span className="md-bar__fill" style={{ width: `${width}%` }} />
    </span>
  );
}

function Lamp({ label, on, tone = "warn" }) {
  return (
    <span className={`md-lamp md-lamp--${tone}${on ? " is-on" : ""}`}>
      <span className="md-lamp__dot" aria-hidden="true" />
      {label}
    </span>
  );
}

function TurnArrow({ side, on, hazard }) {
  const lit = Boolean(on) || Boolean(hazard);
  return (
    <span
      className={`md-turn md-turn--${side}${lit ? " is-on" : ""}${hazard ? " is-hazard" : ""}`}
      role="img"
      aria-label={`${side === "left" ? "Left" : "Right"} turn signal ${lit ? "on" : "off"}`}
    >
      <Icon name={side === "left" ? "turn-left" : "turn-right"} size={20} />
    </span>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Instrument cluster — speedometer, tach, gear, fuel, wear, damage
   ═══════════════════════════════════════════════════════════════════════ */

function SpeedGauge({ hud }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const gradientId = `md-speed-grad-${uid}`;
  const speed = hud?.speed ?? {};
  const engine = hud?.engine ?? {};

  const unit = speed.unit === "mph" ? "mph" : "km/h";
  const factor = unit === "mph" ? KMH_TO_MPH : 1;
  const display = Math.max(0, finite(speed.display, Math.round(finite(speed.kmh) * factor)));
  const limit = isNum(speed.limitKmh) ? Math.max(0, Math.round(speed.limitKmh * factor)) : null;
  const baseMax = unit === "mph" ? 120 : 200;
  const max = clamp(Math.ceil(Math.max(baseMax, (limit ?? 0) + 40) / 20) * 20, 100, 340);
  const value = clamp(display, 0, max);
  const speedFrac = value / max;
  const headAngle = ARC_START + ARC_SWEEP * speedFrac;

  const rpm = Math.max(0, finite(engine.rpm));
  const maxRpm = Math.max(1000, finite(engine.maxRpm, 8000));
  const redline = clamp(finite(engine.redline, maxRpm * 0.85), 0, maxRpm);
  const rpmFrac = clamp(rpm / maxRpm, 0, 1);
  const redFrac = clamp(redline / maxRpm, 0, 1);
  const redlineHot = rpm >= redline;
  const over = Boolean(speed.over);

  const ticks = useMemo(() => {
    const list = [];
    for (let marker = 0; marker <= max; marker += 10) {
      const angle = ARC_START + ARC_SWEEP * (marker / max);
      const major = marker % 20 === 0;
      const [x1, y1] = polar(100, 100, 86, angle);
      const [x2, y2] = polar(100, 100, major ? 75 : 80.5, angle);
      list.push({ marker, x1, y1, x2, y2, major });
    }
    return list;
  }, [max]);

  const labels = useMemo(() => {
    const step = max > 260 ? 60 : 40;
    const list = [];
    for (let marker = 0; marker <= max; marker += step) {
      const [x, y] = polar(100, 100, 64, ARC_START + ARC_SWEEP * (marker / max));
      list.push({ marker, x, y });
    }
    return list;
  }, [max]);

  const trackPath = arcPath(100, 100, 90, ARC_START, ARC_START + ARC_SWEEP);
  const tachTrackPath = arcPath(100, 100, 52, ARC_START, ARC_START + ARC_SWEEP);
  const redlinePath = redFrac < 0.995 ? arcPath(100, 100, 52, ARC_START + ARC_SWEEP * redFrac, ARC_START + ARC_SWEEP) : null;
  const sweepPath = speedFrac > 0.001 ? arcPath(100, 100, 90, ARC_START, headAngle) : null;
  const tachPath = rpmFrac > 0.001 ? arcPath(100, 100, 52, ARC_START, ARC_START + ARC_SWEEP * rpmFrac) : null;
  const [hx1, hy1] = polar(100, 100, 73, headAngle);
  const [hx2, hy2] = polar(100, 100, 92, headAngle);

  return (
    <div className={`md-gauge${over ? " is-over" : ""}${redlineHot ? " is-redline" : ""}`}>
      <svg className="md-gauge__svg" viewBox="0 0 200 200" role="img" aria-label={`Speed ${Math.round(display)} ${unit}`}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--md-accent, #38bdf8)" />
            <stop offset="100%" stopColor="var(--md-accent-2, #7dd3fc)" />
          </linearGradient>
        </defs>
        <path className="md-gauge__track" d={trackPath || undefined} />
        <path className="md-gauge__track md-gauge__track--tach" d={tachTrackPath || undefined} />
        {redlinePath ? <path className="md-gauge__redline" d={redlinePath} /> : null}
        {sweepPath ? <path className="md-gauge__sweep" d={sweepPath} stroke={`url(#${gradientId})`} /> : null}
        {tachPath ? <path className={`md-gauge__tach${redlineHot ? " is-hot" : ""}`} d={tachPath} /> : null}
        <g className="md-gauge__ticks">
          {ticks.map((tick) => (
            <line
              key={tick.marker}
              className={`md-gauge__tick${tick.major ? " is-major" : ""}`}
              x1={tick.x1}
              y1={tick.y1}
              x2={tick.x2}
              y2={tick.y2}
            />
          ))}
        </g>
        <g className="md-gauge__labels">
          {labels.map((label) => (
            <text key={label.marker} className="md-gauge__label" x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle">
              {label.marker}
            </text>
          ))}
        </g>
        <line className="md-gauge__needle" x1={hx1} y1={hy1} x2={hx2} y2={hy2} />
        <circle className="md-gauge__needle-dot" cx={hx2} cy={hy2} r="2.8" />
      </svg>

      <div className="md-gauge__readout">
        <div className={`md-gauge__speed md-num${over ? " is-over" : ""}`}>{Math.round(display)}</div>
        <div className="md-gauge__unit">{unit === "mph" ? "MPH" : "KM/H"}</div>
      </div>

      <div className={`md-gauge__rpm md-num${redlineHot ? " is-hot" : ""}`}>
        {(rpm / 1000).toFixed(1)}
        <span>×1000 RPM</span>
      </div>

      {limit !== null ? (
        <div className={`md-limit${over ? " is-over" : ""}`} title={`Speed limit ${limit} ${unit}`} aria-label={`Speed limit ${limit} ${unit}`}>
          <span className="md-limit__value md-num">{limit}</span>
        </div>
      ) : null}
    </div>
  );
}

function GearIndicator({ engine, manual }) {
  const gear = typeof engine.gear === "string" && engine.gear ? engine.gear : "N";
  const gearNumber = finite(engine.gearNumber);
  const ladder = manual ? ["R", "N", "1", "2", "3", "4", "5", "6"] : ["P", "R", "N", "D"];
  const active = manual ? (gearNumber > 0 ? String(gearNumber) : gear) : gear;

  const isLit = (cell) => {
    if (manual) {
      if (cell === "R") return gearNumber === -1 || gear === "R";
      if (cell === "N") return gearNumber === 0 && gear !== "P";
      return String(gearNumber) === cell;
    }
    if (gear === "D" || gearNumber > 0) return cell === "D";
    return cell === gear;
  };

  return (
    <div className="md-gear">
      <div className="md-gear__big md-num">{active}</div>
      <div className="md-gear__ladder" role="img" aria-label={`Gear ${active}`}>
        {ladder.map((cell) => (
          <span key={cell} className={`md-gear__cell${isLit(cell) ? " is-on" : ""}`}>
            {cell}
          </span>
        ))}
      </div>
      {manual ? (
        <div className="md-gear__hint">
          <kbd>E</kbd>
          <Icon name="arrow-up" size={10} />
          <kbd>Q</kbd>
          <Icon name="arrow-down" size={10} />
          <span>CLUTCH</span>
          <kbd>SHIFT</kbd>
        </div>
      ) : (
        <div className="md-gear__hint md-gear__hint--auto">
          {engine.running === undefined || engine.running ? "AUTO" : "ENGINE OFF"}
        </div>
      )}
    </div>
  );
}

function WearDots({ wear }) {
  const items = [
    { key: "fl", label: "FL" },
    { key: "fr", label: "FR" },
    { key: "rl", label: "RL" },
    { key: "rr", label: "RR" },
  ];
  return (
    <div className="md-tires" role="img" aria-label="Tyre wear">
      {items.map((item) => {
        const value = frac(wear?.[item.key]);
        const tone = value > 0.8 ? "danger" : value > 0.55 ? "warn" : "ok";
        return (
          <span key={item.key} className={`md-tire md-tire--${tone}`} title={`${item.label} ${Math.round(value * 100)}% worn`}>
            <span className="md-tire__dot" />
            <span className="md-tire__label">{item.label}</span>
            <span className="md-tire__pct md-num">{Math.round(value * 100)}</span>
          </span>
        );
      })}
    </div>
  );
}

function InstrumentCluster({ hud }) {
  const speed = hud?.speed ?? {};
  const engine = hud?.engine ?? {};
  const chassis = hud?.chassis ?? {};
  const fuel = hud?.fuel ?? {};
  const distance = hud?.distance ?? {};
  const indicators = hud?.indicators ?? {};
  const lights = hud?.lights ?? {};
  const settings = hud?.settings ?? {};
  const mode = hud?.mode ?? {};

  const units = settings.units === "imperial" ? "imperial" : "metric";
  const manual = settings.gearbox === "manual";

  const fuelPct = frac(fuel.pct);
  const fuelTone = fuelPct <= 0.12 ? "danger" : fuelPct <= 0.25 ? "warn" : "accent";
  const fuelLitres = Math.max(0, finite(fuel.liters));
  const rangeKm = isNum(fuel.rangeKm) ? fuel.rangeKm : fuelLitres / 0.078;
  const range = Math.round(distanceIn(rangeKm, units));

  const trip = distanceIn(distance.tripKm, units);
  const odo = distanceIn(distance.odoKm, units);
  const elapsed = finite(mode.elapsed);
  const avgSpeed = elapsed > 3 && distance.tripKm > 0 ? (finite(distance.tripKm) / (elapsed / 3600)) * (units === "imperial" ? KMH_TO_MPH : 1) : 0;

  const damage = frac(chassis.damage);
  const damageTone = damage > 0.5 ? "danger" : damage > 0.15 ? "warn" : "ok";
  const beams = Boolean(lights.beams);
  const highBeam = Boolean(lights.highBeam);

  return (
    <section className={`md-cluster${Boolean(speed.over) ? " is-over" : ""}`} aria-label="Instrument cluster">
      <div className="md-cluster__col md-cluster__col--left">
        <div className="md-mini">
          <div className="md-mini__label">
            <Icon name="fuel" size={12} />
            <span>Fuel</span>
            <span className="md-mini__value md-num">{volumeIn(fuelLitres, units).toFixed(1)}</span>
            <span className="md-mini__unit">{units === "imperial" ? "gal" : "L"}</span>
          </div>
          <Bar value={fuelPct} tone={fuelTone} />
          <div className="md-mini__foot">
            <span className={`md-mini__pct md-num${fuelTone === "danger" ? " is-danger" : ""}`}>{Math.round(fuelPct * 100)}%</span>
            <span className="md-mini__range md-num">~{range} {distanceUnit(units)}</span>
          </div>
        </div>

        <div className="md-mini">
          <div className="md-mini__label">
            <Icon name="tire" size={12} />
            <span>Tyre wear</span>
          </div>
          <WearDots wear={chassis.tireWear} />
        </div>
      </div>

      <div className="md-cluster__center">
        <SpeedGauge hud={hud} />
        <GearIndicator engine={engine} manual={manual} />
      </div>

      <div className="md-cluster__col md-cluster__col--right">
        <div className="md-mini">
          <div className="md-mini__label">
            <Icon name="damage" size={12} />
            <span>Damage</span>
            <span className={`md-mini__value md-num md-tone--${damageTone}`}>{Math.round(damage * 100)}%</span>
          </div>
          <Bar value={damage} tone={damageTone} />
          <div className="md-mini__foot">
            <span className="md-mini__range">{damageTone === "danger" ? "SERVICE NOW" : damageTone === "warn" ? "CHECK BODY" : "ALL CLEAR"}</span>
          </div>
        </div>

        <div className="md-mini">
          <div className="md-mini__row">
            <span className="md-mini__k">TRIP</span>
            <span className="md-mini__v md-num">{trip.toFixed(2)}<em>{distanceUnit(units)}</em></span>
          </div>
          <div className="md-mini__row">
            <span className="md-mini__k">ODO</span>
            <span className="md-mini__v md-num">{odometerText(odo)}<em>{distanceUnit(units)}</em></span>
          </div>
          <div className="md-mini__row">
            <span className="md-mini__k">AVG</span>
            <span className="md-mini__v md-num">{Math.round(avgSpeed)}<em>{unitShort(speed.unit)}</em></span>
          </div>
        </div>
      </div>

      <div className="md-cluster__foot">
        <TurnArrow side="left" on={indicators.left} hazard={indicators.hazard} />
        <div className="md-lamps" role="group" aria-label="Vehicle status lamps">
          <Lamp label="BRAKE" on={Boolean(chassis.brake)} tone="danger" />
          <Lamp label="ABS" on={Boolean(chassis.abs)} tone="warn" />
          <Lamp label="TC" on={Boolean(chassis.tc)} tone="warn" />
          <Lamp label="ESC" on={Boolean(chassis.esc)} tone="warn" />
          <Lamp label="HBRK" on={Boolean(chassis.handbrake)} tone="danger" />
        </div>
        <div className={`md-beams${beams ? " is-on" : ""}${highBeam ? " is-high" : ""}`} title={`Lights ${String(lights.mode ?? "off")}${highBeam ? " · high beam" : ""}`}>
          <Icon name={highBeam ? "highbeam" : "headlight"} size={15} />
          <span>{highBeam ? "HIGH" : beams ? "LOW" : "OFF"}</span>
        </div>
        <TurnArrow side="right" on={indicators.right} hazard={indicators.hazard} />
      </div>
    </section>
  );
}

function odometerText(value) {
  const n = Math.max(0, Math.round(finite(value)));
  return n >= 10000 ? formatInt(n) : n.toFixed(0);
}

/* ═══════════════════════════════════════════════════════════════════════
   ADAS strip — toggles plus live sub-readouts
   ═══════════════════════════════════════════════════════════════════════ */

function LaneGraphic({ shift, warning, active }) {
  const carX = 40 + clamp(shift, -1.4, 1.4) * 13;
  return (
    <svg
      className={`md-lane${warning ? ` is-warn is-${warning}` : ""}${active ? " is-active" : ""}`}
      viewBox="0 0 80 30"
      aria-hidden="true"
    >
      <path className="md-lane__edge" d="M13 30 23 3M67 30 57 3" />
      <path className="md-lane__edge md-lane__edge--outer" d="M3 30 17 3M77 30 63 3" />
      <path className="md-lane__axis" d="M40 5v25" />
      <path className="md-lane__arrow md-lane__arrow--left" d="M11 12 6 17l5 5" />
      <path className="md-lane__arrow md-lane__arrow--right" d="M69 12l5 5-5 5" />
      <rect className="md-lane__car" x={carX - 4} y="19" width="8" height="9" rx="2" />
    </svg>
  );
}

function AdasStrip({ hud, actions }) {
  const adas = hud?.adas ?? {};
  const speed = hud?.speed ?? {};
  const lane = hud?.lane ?? {};

  const unit = speed.unit === "mph" ? "mph" : "km/h";
  const factor = unit === "mph" ? KMH_TO_MPH : 1;
  const abbrUnit = unit === "mph" ? "MPH" : "KM/H";

  const acc = adas.acc ?? {};
  const lka = adas.lka ?? {};
  const bsm = adas.bsm ?? {};
  const aeb = adas.aeb ?? {};
  const tsr = adas.tsr ?? {};
  const ap = adas.autopilot ?? {};

  const toggle = (key) => actions?.toggleAdas?.(key);
  const state = (module) => (module?.enabled ? (module?.active ? "active" : "on") : "off");

  const accSet = Math.max(0, Math.round((isNum(acc.setKmh) ? acc.setKmh : finite(speed.kmh)) * factor));
  const gapLevel = clamp(Math.round(finite(acc.gapLevel, 1)), 0, 3);
  const laneShift = clamp(finite(lane.offset) / Math.max(0.6, finite(lane.width, 3.6)), -1.4, 1.4);
  const tsrLimit = isNum(tsr.limitKmh) ? Math.max(0, Math.round(tsr.limitKmh * factor)) : null;
  const signKind = tsr.sign === "stop" ? "stop" : tsr.sign === "yield" ? "yield" : tsr.sign === "speed" ? "speed" : null;

  return (
    <section className="md-adas" role="toolbar" aria-label="Driver assistance systems">
      <div className={`md-adas__cell md-adas__cell--auto is-${ap.enabled ? (ap.active ? "active" : "on") : "off"}`}>
        <button
          type="button"
          className="md-adas__head"
          onClick={() => actions?.toggleAutopilot?.()}
          aria-pressed={Boolean(ap.enabled)}
          aria-label={`Autopilot ${ap.enabled ? "on" : "off"}`}
          title="Autopilot — holds a lane, follows traffic and overtakes (U)"
        >
          <Icon name="steering" size={15} />
          <span className="md-adas__abbr">AUTO</span>
          <span className="md-adas__state">
            {!ap.enabled ? "OFF" : ap.overtaking ? "PASS" : ap.active ? "DRIVE" : "HOLD"}
          </span>
        </button>
        <div className="md-adas__body md-adas__body--auto">
          <span className="md-adas__meta md-num">
            {!ap.enabled ? "MANUAL" : `LANE ${Math.max(1, Number(ap.lane) + 1)}`}
          </span>
          <span className={`md-adas__meta md-num${ap.overtaking ? " is-warn" : ""}`}>
            {ap.enabled ? `PASS ${Math.max(0, Math.round(finite(ap.overtakes)))}` : "STANDBY"}
          </span>
        </div>
      </div>

      <div className={`md-adas__cell md-adas__cell--acc is-${state(acc)}`}>
        <button
          type="button"
          className="md-adas__head"
          onClick={() => toggle("acc")}
          aria-pressed={Boolean(acc.enabled)}
          aria-label={`Adaptive cruise control ${acc.enabled ? "on" : "off"}`}
        >
          <Icon name="speed" size={15} />
          <span className="md-adas__abbr">ACC</span>
          <span className="md-adas__state">{acc.enabled ? (acc.active ? "ACT" : "ON") : "OFF"}</span>
        </button>
        <div className="md-adas__body md-adas__body--acc">
          <button
            type="button"
            className="md-step"
            onClick={() => actions?.accSpeed?.(-5)}
            disabled={!acc.enabled}
            aria-label="Decrease adaptive cruise set speed"
          >
            −
          </button>
          <span className="md-adas__set md-num">
            {accSet}
            <small>{abbrUnit}</small>
          </span>
          <button
            type="button"
            className="md-step"
            onClick={() => actions?.accSpeed?.(5)}
            disabled={!acc.enabled}
            aria-label="Increase adaptive cruise set speed"
          >
            +
          </button>
          <button
            type="button"
            className={`md-gap${acc.lead ? " is-lead" : ""}`}
            onClick={() => actions?.accGap?.()}
            aria-label={`Cycle following distance, currently level ${gapLevel + 1}`}
            title="Following distance"
          >
            {[0, 1, 2, 3].map((index) => (
              <span key={index} className={`md-gap__bar${index <= gapLevel ? " is-on" : ""}`} />
            ))}
          </button>
          <span className="md-adas__meta md-num">
            {acc.lead ? `${Math.round(finite(acc.gapMeters))} m` : "NO LEAD"}
          </span>
        </div>
      </div>

      <div className={`md-adas__cell md-adas__cell--lka is-${state(lka)}`}>
        <button
          type="button"
          className="md-adas__head"
          onClick={() => toggle("lka")}
          aria-pressed={Boolean(lka.enabled)}
          aria-label={`Lane keep assist ${lka.enabled ? "on" : "off"}`}
        >
          <Icon name="lane" size={15} />
          <span className="md-adas__abbr">LKA</span>
          <span className="md-adas__state">{lka.enabled ? (lka.active ? "ACT" : "ON") : "OFF"}</span>
        </button>
        <div className="md-adas__body md-adas__body--lka">
          <LaneGraphic shift={laneShift} warning={lka.warning} active={lka.enabled && lka.active} />
          <span className={`md-adas__meta${lka.warning ? " is-warn" : lane.departure ? " is-danger" : ""}`}>
            {lka.warning ? `${lka.warning === "left" ? "◀" : ""} DRIFT ${lka.warning === "right" ? "▶" : ""}` : lane.departure ? "DEPARTURE" : "TRACKING"}
          </span>
        </div>
      </div>

      <div className={`md-adas__cell md-adas__cell--bsm is-${state(bsm)}`}>
        <button
          type="button"
          className="md-adas__head"
          onClick={() => toggle("bsm")}
          aria-pressed={Boolean(bsm.enabled)}
          aria-label={`Blind spot monitoring ${bsm.enabled ? "on" : "off"}`}
        >
          <Icon name="blindspot" size={15} />
          <span className="md-adas__abbr">BSM</span>
          <span className="md-adas__state">{bsm.enabled ? "ON" : "OFF"}</span>
        </button>
        <div className="md-adas__body md-adas__body--bsm">
          <span className={`md-bsm${bsm.enabled && bsm.left ? " is-lit" : ""}`}>
            <span className="md-bsm__led" />
            L
          </span>
          <span className="md-bsm__car">
            <Icon name="car" size={17} />
          </span>
          <span className={`md-bsm${bsm.enabled && bsm.right ? " is-lit" : ""}`}>
            R
            <span className="md-bsm__led" />
          </span>
        </div>
      </div>

      <div className={`md-adas__cell md-adas__cell--aeb is-${state(aeb)}${aeb.braking ? " is-critical" : ""}`}>
        <button
          type="button"
          className="md-adas__head"
          onClick={() => toggle("aeb")}
          aria-pressed={Boolean(aeb.enabled)}
          aria-label={`Autonomous emergency braking ${aeb.enabled ? "on" : "off"}`}
        >
          <Icon name="alert" size={15} />
          <span className="md-adas__abbr">AEB</span>
          <span className="md-adas__state">{aeb.braking ? "BRAKE" : aeb.warning ? "WARN" : aeb.enabled ? "ARMED" : "OFF"}</span>
        </button>
        <div className="md-adas__body md-adas__body--aeb">
          <span className={`md-adas__meta${aeb.braking ? " is-danger" : aeb.warning ? " is-warn" : ""}`}>
            {!aeb.enabled ? "DISABLED" : aeb.braking ? "EMERGENCY BRAKE" : aeb.warning ? "COLLISION RISK" : "STANDBY"}
          </span>
        </div>
      </div>

      <div className={`md-adas__cell md-adas__cell--tsr is-${state(tsr)}`}>
        <button
          type="button"
          className="md-adas__head"
          onClick={() => toggle("tsr")}
          aria-pressed={Boolean(tsr.enabled)}
          aria-label={`Traffic sign recognition ${tsr.enabled ? "on" : "off"}`}
        >
          <Icon name="sign" size={15} />
          <span className="md-adas__abbr">TSR</span>
          <span className="md-adas__state">{tsr.enabled ? (signKind ? "SIGN" : "SCAN") : "OFF"}</span>
        </button>
        <div className="md-adas__body md-adas__body--tsr">
          <span className={`md-sign${signKind === "stop" ? " is-stop" : ""}${signKind === "yield" ? " is-yield" : ""}${tsr.enabled ? "" : " is-off"}`}>
            {signKind === "stop" ? "STOP" : signKind === "yield" ? "YIELD" : tsrLimit !== null ? tsrLimit : "–"}
          </span>
          <span className="md-adas__meta">{signKind === "stop" || signKind === "yield" ? "DETECTED" : tsrLimit !== null ? "LIMIT" : "NO SIGN"}</span>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Minimap — canvas 2D, redrawn from each snapshot
   ═══════════════════════════════════════════════════════════════════════ */

function drawMinimap(canvas, hud) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
  const cssWidth = Math.max(80, Math.round(canvas.clientWidth));
  const cssHeight = Math.max(80, Math.round(canvas.clientHeight));
  const pixelWidth = Math.round(cssWidth * dpr);
  const pixelHeight = Math.round(cssHeight * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const map = hud?.minimap ?? {};
  const range = clamp(finite(map.range, 140), 30, 600);
  const halfWidth = clamp(finite(map.roadHalfWidth, 12.6), 3, 60);
  const centreX = cssWidth / 2;
  const topPad = 10;
  const playerY = cssHeight - 24;
  const scaleX = (cssWidth - 16) / (halfWidth * 2);
  const scaleY = Math.max(0.35, (playerY - topPad) / range);
  const toX = (metres) => centreX + finite(metres) * scaleX;
  const toY = (metresAhead) => playerY - finite(metresAhead) * scaleY;

  ctx.save();
  roundRect(ctx, 0.5, 0.5, cssWidth - 1, cssHeight - 1, 12);
  const backdrop = ctx.createRadialGradient(centreX, playerY, 4, centreX, playerY, Math.max(cssWidth, cssHeight));
  backdrop.addColorStop(0, "rgba(14, 32, 52, 0.96)");
  backdrop.addColorStop(0.62, "rgba(7, 17, 31, 0.95)");
  backdrop.addColorStop(1, "rgba(3, 8, 16, 0.96)");
  ctx.fillStyle = backdrop;
  ctx.fill();
  ctx.clip();

  const roadLeft = toX(-halfWidth);
  const roadRight = toX(halfWidth);
  const roadGradient = ctx.createLinearGradient(roadLeft, 0, roadRight, 0);
  roadGradient.addColorStop(0, "rgba(30, 41, 59, 0.18)");
  roadGradient.addColorStop(0.5, "rgba(71, 85, 105, 0.34)");
  roadGradient.addColorStop(1, "rgba(30, 41, 59, 0.18)");
  ctx.fillStyle = roadGradient;
  ctx.fillRect(roadLeft, 0, roadRight - roadLeft, cssHeight);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.34)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(roadLeft + 0.5, 0);
  ctx.lineTo(roadLeft + 0.5, cssHeight);
  ctx.moveTo(roadRight - 0.5, 0);
  ctx.lineTo(roadRight - 0.5, cssHeight);
  ctx.stroke();

  const centres = Array.isArray(map.laneCenters)
    ? map.laneCenters.filter((value) => Number.isFinite(value)).slice().sort((a, b) => a - b)
    : [];
  const boundaries = [];
  for (let index = 0; index < centres.length - 1; index += 1) {
    boundaries.push((centres[index] + centres[index + 1]) / 2);
  }
  ctx.setLineDash([5, 7]);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
  boundaries.forEach((boundary) => {
    ctx.beginPath();
    ctx.moveTo(toX(boundary), 0);
    ctx.lineTo(toX(boundary), cssHeight);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  const gates = Array.isArray(map.gates) ? map.gates : [];
  gates.forEach((gate) => {
    if (!gate || !Number.isFinite(gate.y)) return;
    const gateY = toY(gate.y);
    if (gateY < -18 || gateY > cssHeight + 18) return;
    const gateX = toX(gate?.x ?? 0);
    ctx.strokeStyle = "rgba(16, 185, 129, 0.42)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(roadLeft + 2, gateY);
    ctx.lineTo(roadRight - 2, gateY);
    ctx.stroke();
    ctx.strokeStyle = "rgba(52, 211, 153, 0.95)";
    ctx.lineWidth = 1.8;
    [-1, 0, 1].forEach((slot) => {
      const chevronX = gateX + slot * 15;
      ctx.beginPath();
      ctx.moveTo(chevronX - 5, gateY + 4);
      ctx.lineTo(chevronX, gateY - 4);
      ctx.lineTo(chevronX + 5, gateY + 4);
      ctx.stroke();
    });
  });

  const cars = Array.isArray(map.cars) ? map.cars : [];
  cars.forEach((car) => {
    if (!car || !Number.isFinite(car.x) || !Number.isFinite(car.y)) return;
    const carX = toX(car.x);
    const carY = toY(car.y);
    if (carX < -20 || carX > cssWidth + 20 || carY < -20 || carY > cssHeight + 20) return;
    const width = clamp(finite(car.w, 1.9) * scaleX, 5, 22);
    const height = car.dir === -1 ? 7 : 10;
    ctx.save();
    ctx.translate(carX, carY);
    ctx.fillStyle = car.brake
      ? "rgba(239, 68, 68, 0.95)"
      : car.dir === -1
        ? "rgba(245, 158, 11, 0.82)"
        : "rgba(203, 213, 225, 0.72)";
    if (car.brake) {
      ctx.shadowColor = "rgba(239, 68, 68, 0.9)";
      ctx.shadowBlur = 7;
    }
    roundRect(ctx, -width / 2, -height / 2, width, height, 2.6);
    ctx.fill();
    ctx.restore();
  });

  const topFade = ctx.createLinearGradient(0, 0, 0, cssHeight * 0.36);
  topFade.addColorStop(0, "rgba(3, 8, 16, 0.72)");
  topFade.addColorStop(1, "rgba(3, 8, 16, 0)");
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, cssWidth, cssHeight * 0.36);

  ctx.save();
  ctx.translate(centreX, playerY);
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 20);
  halo.addColorStop(0, "rgba(56, 189, 248, 0.4)");
  halo.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7dd3fc";
  roundRect(ctx, -4.5, -7, 9, 14, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(3, 7, 18, 0.92)";
  roundRect(ctx, -3, -3.6, 6, 5.6, 1.4);
  ctx.fill();
  ctx.restore();

  ctx.restore();

  ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
  ctx.lineWidth = 1;
  roundRect(ctx, 0.5, 0.5, cssWidth - 1, cssHeight - 1, 12);
  ctx.stroke();
}

function Minimap({ hud }) {
  const canvasRef = useRef(null);
  const [resizeTick, setResizeTick] = useState(0);
  const range = Math.max(20, Math.round(finite(hud?.minimap?.range, 140)));
  const cars = Array.isArray(hud?.minimap?.cars) ? hud.minimap.cars.length : 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => setResizeTick((tick) => tick + 1));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    drawMinimap(canvasRef.current, hud);
  }, [hud, resizeTick]);

  return (
    <section className="md-minimap" aria-label="Navigation minimap">
      <header className="md-minimap__head">
        <span className="md-minimap__title">
          <Icon name="lane" size={12} />
          NAV
        </span>
        <span className="md-minimap__meta md-num">
          {range} m · {cars} {cars === 1 ? "CAR" : "CARS"}
        </span>
      </header>
      <div className="md-minimap__frame">
        <canvas
          ref={canvasRef}
          className="md-minimap__canvas"
          role="img"
          aria-label="Top-down view of the road ahead with traffic and checkpoints"
        />
        <span className="md-minimap__ahead" aria-hidden="true">
          AHEAD
        </span>
      </div>
      <footer className="md-minimap__foot">
        <span className="md-minimap__key md-minimap__key--you" />
        YOU
        <span className="md-minimap__key md-minimap__key--traffic" />
        TRAFFIC
        <span className="md-minimap__key md-minimap__key--gate" />
        GATE
      </footer>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Status rail — mode, clock, score, quick actions, environment
   ═══════════════════════════════════════════════════════════════════════ */

const WEATHER_ICONS = {
  clear: "sun",
  rain: "rain",
  storm: "storm",
  fog: "fog",
  snow: "snow",
};

function StatusRail({ hud, actions }) {
  const mode = hud?.mode ?? {};
  const score = hud?.score ?? {};
  const profile = hud?.profile ?? {};
  const camera = hud?.camera ?? {};
  const settings = hud?.settings ?? {};
  const weather = hud?.weather ?? {};
  const time = hud?.time ?? {};
  const view = hud?.view ?? {};
  const lights = hud?.lights ?? {};

  const [cameraOpen, setCameraOpen] = useState(false);
  const cameraRef = useRef(null);

  useEffect(() => {
    if (!cameraOpen) return undefined;
    const onPointerDown = (event) => {
      if (cameraRef.current && event.target instanceof Node && !cameraRef.current.contains(event.target)) {
        setCameraOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [cameraOpen]);

  const timerActive = isNum(mode.timer);
  const timer = timerActive ? Math.max(0, finite(mode.timer)) : 0;
  const timerMax = Math.max(1, finite(mode.timerMax, 60));
  const timerCritical = timerActive && timer <= 10;
  const gatesTarget = isNum(mode.gatesTarget) ? Math.max(1, mode.gatesTarget) : null;
  const gates = Math.max(0, finite(mode.gates));
  const combo = Math.max(1, finite(score.combo, 1));
  const weatherIcon = WEATHER_ICONS[weather.id] || (time.phase === "night" ? "moon" : "sun");
  const timeLabel = typeof time.label === "string" && time.label ? time.label : formatHours(time.hours);
  const fps = finite(view.fps);
  const modes = Array.isArray(camera.modes) ? camera.modes.filter((item) => item && item.id) : [];

  return (
    <aside className="md-rail" aria-label="Session status">
      <div className="md-rail__head">
        <div className="md-rail__mode">
          <span className="md-eyebrow">Mode</span>
          <strong className="md-rail__mode-name">{mode.name || "Free Cruise"}</strong>
        </div>
        <div className="md-rail__chips">
          <span className="md-chip md-chip--level" title={`Level ${finite(profile.level, 1)}`}>
            LV {finite(profile.level, 1)}
          </span>
          <span className="md-chip md-chip--credits" title={`${formatInt(profile.credits)} credits`}>
            <Icon name="coin" size={12} />
            <span className="md-num">{formatInt(profile.credits)}</span>
          </span>
        </div>
      </div>

      <div className={`md-timer${timerCritical ? " is-critical" : ""}`}>
        <div className="md-timer__top">
          <span className="md-eyebrow">{timerActive ? "Time left" : "Elapsed"}</span>
          <span className="md-timer__value md-num">{formatClock(timerActive ? timer : mode.elapsed)}</span>
        </div>
        {timerActive ? (
          <Bar value={timer / timerMax} tone={timerCritical ? "danger" : "accent"} />
        ) : (
          <div className="md-timer__meta">
            <span className="md-num">GATES {gates}</span>
            <span className="md-num">
              {distanceIn(hud?.distance?.sessionKm, settings.units === "imperial" ? "imperial" : "metric").toFixed(1)}{" "}
              {distanceUnit(settings.units === "imperial" ? "imperial" : "metric")}
            </span>
          </div>
        )}
      </div>

      <div className="md-rail__score">
        <div className="md-rail__score-main">
          <span className="md-eyebrow">Score</span>
          <strong className="md-rail__score-value md-num">{formatInt(score.total)}</strong>
        </div>
        <div className={`md-combo${combo > 1.01 ? " is-hot" : ""}`}>
          <span className="md-eyebrow">Combo</span>
          <span className="md-combo__value md-num">×{combo.toFixed(1)}</span>
        </div>
        {gatesTarget !== null ? (
          <div className="md-rail__gates">
            <div className="md-rail__gates-top">
              <span className="md-eyebrow">Checkpoints</span>
              <span className="md-num">
                {gates}/{gatesTarget}
              </span>
            </div>
            <Bar value={gates / gatesTarget} tone="ok" />
          </div>
        ) : null}
      </div>

      <div className="md-rail__actions" role="group" aria-label="Quick controls">
        <button type="button" className="md-iconbtn" onClick={() => actions?.pause?.()} aria-label="Pause game" title="Pause (P / Esc)">
          <Icon name="pause" size={16} />
        </button>
        <div className="md-campop" ref={cameraRef}>
          <button
            type="button"
            className={`md-iconbtn${cameraOpen ? " is-active" : ""}`}
            onClick={() => setCameraOpen((open) => !open)}
            aria-label="Change camera"
            aria-expanded={cameraOpen}
            title={`Camera · ${camera.name || "Chase Cam"} (C)`}
          >
            <Icon name="camera" size={16} />
          </button>
          {cameraOpen ? (
            <div className="md-campop__menu" role="menu" aria-label="Camera modes">
              <span className="md-campop__title">Camera</span>
              {modes.length ? (
                modes.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={item.id === camera.mode}
                    className={`md-campop__item${item.id === camera.mode ? " is-active" : ""}`}
                    onClick={() => {
                      actions?.setCamera?.(item.id);
                      setCameraOpen(false);
                    }}
                  >
                    <span>{item.name || item.id}</span>
                    {item.id === camera.mode ? <Icon name="check" size={13} /> : null}
                  </button>
                ))
              ) : (
                <span className="md-campop__empty">No camera modes</span>
              )}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className={`md-iconbtn${lights.beams ? " is-active" : ""}`}
          onClick={() => actions?.toggleLights?.()}
          aria-label="Toggle headlights"
          title={`Headlights · ${lights.mode || "off"} (L)`}
        >
          <Icon name="headlight" size={16} />
        </button>
        <button
          type="button"
          className={`md-iconbtn${lights.highBeam ? " is-active is-blue" : ""}`}
          onClick={() => actions?.toggleHighBeam?.()}
          aria-label="Toggle high beam"
          title="High beam"
        >
          <Icon name="highbeam" size={16} />
        </button>
        <button type="button" className="md-iconbtn" onClick={() => actions?.horn?.()} aria-label="Sound horn" title="Horn (H)">
          <Icon name="horn" size={16} />
        </button>
      </div>

      <div className="md-rail__env">
        <span className={`md-env-chip md-env-chip--${weather.id || "clear"}`} title={`Weather · ${weather.label || "Clear"}`}>
          <Icon name={weatherIcon} size={13} />
          {weather.label || "Clear"}
        </span>
        <button
          type="button"
          className={`md-env-chip md-env-chip--${time.phase || "day"} md-env-chip--button`}
          title={`Time of day · ${timeLabel} — click to cycle day / dusk / night (T)`}
          onClick={() => actions?.cycleTimeOfDay?.()}
        >
          <Icon name={time.phase === "night" ? "moon" : "clock"} size={13} />
          {timeLabel}
        </button>
        {fps > 0 ? <span className="md-rail__fps md-num">{Math.round(fps)} FPS</span> : null}
      </div>

      {settings.autopilot ? (
        <div className="md-rail__autopilot">
          <Icon name="steering" size={13} />
          AUTOPILOT ENGAGED
        </div>
      ) : null}
    </aside>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Warnings, toasts and contextual flags
   ═══════════════════════════════════════════════════════════════════════ */

const WARNING_ICONS = {
  lane: "lane",
  lane_departure: "lane",
  ldw: "lane",
  brake: "disc",
  abs: "disc",
  fuel: "fuel",
  fuel_low: "fuel",
  tire: "tire",
  tyre: "tire",
  collision: "alert",
  aeb: "alert",
  speed: "speed",
  speed_limit: "speed",
  sign: "sign",
  light: "headlight",
  lights: "headlight",
  engine: "gauge",
  esc: "shield",
  offroad: "offroad",
  off_road: "offroad",
  damage: "damage",
  weather: "rain",
  visibility: "fog",
  blindspot: "blindspot",
  bsm: "blindspot",
};

function warningIcon(icon) {
  const key = String(icon ?? "").toLowerCase();
  return WARNING_ICONS[key] || "alert";
}

function Warnings({ warnings }) {
  if (!warnings.length) return null;
  return (
    <div className="md-warnings" role="status" aria-live="polite">
      {warnings.slice(0, 3).map((warning, index) => {
        const severity = warning?.severity === "critical" ? "critical" : warning?.severity === "info" ? "info" : "warn";
        return (
          <div key={`${warning?.id ?? "alert"}-${index}`} className={`md-warning md-warning--${severity}`}>
            <span className="md-warning__icon">
              <Icon name={warningIcon(warning?.icon)} size={18} />
            </span>
            <span className="md-warning__label">{warning?.label || "Attention"}</span>
            <span className="md-warning__flash" aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );
}

function Toasts({ notifications, actions }) {
  if (!notifications.length) return null;
  const visible = notifications.slice(-4);
  return (
    <div className="md-toasts" role="status" aria-live="polite">
      {visible.map((toast, index) => {
        const life = isNum(toast?.life) ? toast.life : 1;
        const opacity = clamp(life / 0.9, 0, 1);
        const tone = ["good", "warn", "bad", "info"].includes(toast?.tone) ? toast.tone : "info";
        const key = `${toast?.id ?? "toast"}-${index}`;
        return (
          <div
            key={key}
            className={`md-toast md-toast--${tone}`}
            style={{ opacity, transform: `translateY(${(1 - opacity) * 6}px)` }}
          >
            <span className="md-toast__dot" aria-hidden="true" />
            <span className="md-toast__text">{toast?.text || "Event"}</span>
            <button
              type="button"
              className="md-toast__close"
              onClick={() => actions?.dismissNotification?.(toast?.id)}
              aria-label="Dismiss notification"
            >
              <Icon name="close" size={11} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Flags({ hud }) {
  const offRoad = Boolean(hud?.chassis?.offRoad);
  const lowFuel = isNum(hud?.fuel?.pct) && frac(hud.fuel.pct) <= 0.12;
  if (!offRoad && !lowFuel) return null;
  return (
    <div className="md-flags">
      {offRoad ? (
        <span className="md-flag md-flag--danger">
          <Icon name="offroad" size={13} />
          OFF ROAD · LOW GRIP
        </span>
      ) : null}
      {lowFuel ? (
        <span className="md-flag md-flag--warn">
          <Icon name="fuel" size={13} />
          LOW FUEL
        </span>
      ) : null}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Controls card
   ═══════════════════════════════════════════════════════════════════════ */

const BINDINGS = [
  { keys: ["W", "↑"], action: "Throttle" },
  { keys: ["S", "↓"], action: "Brake / reverse" },
  { keys: ["A", "D"], action: "Steer" },
  { keys: ["Space"], action: "Handbrake" },
  { keys: ["Shift"], action: "Clutch" },
  { keys: ["E", "Q"], action: "Shift up / down" },
  { keys: ["1", "-", "6"], action: "Select gear" },
  { keys: ["0", "N", "B", "V"], action: "P / N / R / D" },
  { keys: ["G"], action: "Auto / manual" },
  { keys: ["U"], action: "Autopilot" },
  { keys: ["C"], action: "Camera" },
  { keys: ["T"], action: "Day / dusk / night" },
  { keys: ["L", "K"], action: "Lights / high beam" },
  { keys: ["H"], action: "Horn" },
  { keys: ["Tab"], action: "Hazards" },
  { keys: ["Z", "X"], action: "Indicators" },
  { keys: ["M"], action: "Mirrors" },
  { keys: ["P", "Esc"], action: "Pause" },
  { keys: ["R"], action: "Reset car" },
];

function ControlsCard() {
  const [open, setOpen] = useState(true);
  return (
    <section className={`md-controls${open ? " is-open" : ""}`} aria-label="Keyboard controls">
      <button
        type="button"
        className="md-controls__head"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? "Collapse controls" : "Expand controls"}
      >
        <Icon name="steering" size={14} />
        <span>Controls</span>
        <Icon name={open ? "chevron-down" : "chevron-up"} size={14} className="md-controls__chev" />
      </button>
      {open ? (
        <div className="md-controls__grid">
          {BINDINGS.map((binding) => (
            <div className="md-controls__row" key={binding.action}>
              <span className="md-keys">
                {binding.keys.map((key) => (
                  <kbd key={key} className="md-key">
                    {key}
                  </kbd>
                ))}
              </span>
              <span className="md-controls__action">{binding.action}</span>
            </div>
          ))}
        </div>
      ) : (
        <span className="md-controls__hint">Press P to pause · M mirrors</span>
      )}
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Dashboard
   ═══════════════════════════════════════════════════════════════════════ */

export default function Dashboard({ hud, actions }) {
  const snapshot = hud && typeof hud === "object" ? hud : {};
  const api = actions && typeof actions === "object" ? actions : {};
  const settings = snapshot.settings ?? {};
  const view = snapshot.view ?? {};
  const colorblind = ["protanopia", "deuteranopia", "tritanopia"].includes(settings.colorblind) ? settings.colorblind : "none";
  const scale = clamp(finite(settings.hudScale, 1), 0.7, 1.4);
  const paused = Boolean(view.paused);
  const warnings = Array.isArray(snapshot.warnings) ? snapshot.warnings : [];
  const notifications = Array.isArray(snapshot.notifications) ? snapshot.notifications : [];

  return (
    <div
      className={`md-ui md-hud${paused ? " is-paused" : ""}`}
      data-cb={colorblind}
      style={{ "--md-scale": scale }}
    >
      <div className="md-hud__scrim" aria-hidden="true" />
      <AdasStrip hud={snapshot} actions={api} />
      <StatusRail hud={snapshot} actions={api} />
      <Warnings warnings={warnings} />
      <Flags hud={snapshot} />
      <Minimap hud={snapshot} />
      <InstrumentCluster hud={snapshot} />
      <div className="md-br">
        <Toasts notifications={notifications} actions={api} />
        {settings.showControls !== false ? <ControlsCard /> : null}
      </div>
      {paused ? <div className="md-hud__dim" aria-hidden="true" /> : null}
    </div>
  );
}


