/**
 * MasterDrive 3D — pause menu.
 *
 * Frosted full-screen overlay with a session overview and embedded Settings
 * and Garage panels. Resume / Restart / Quit map directly onto the engine
 * actions; Esc is handled by the engine, the hint simply documents it.
 */
import { useState } from "react";
import Icon from "./icons.jsx";
import SettingsPanel from "./SettingsPanel.jsx";
import GaragePanel from "./GaragePanel.jsx";
import "./ui.css";

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const finite = (value, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const frac = (value) => clamp(finite(value), 0, 1);
const isNum = (value) => typeof value === "number" && Number.isFinite(value);

const KMH_TO_MPH = 0.621371;

function formatInt(value) {
  return Math.round(finite(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function formatClock(seconds) {
  const total = Math.max(0, Math.floor(finite(seconds)));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function Tile({ label, value, unit, tone = "neutral", sub }) {
  return (
    <div className={`md-tile md-tile--${tone}`}>
      <span className="md-eyebrow">{label}</span>
      <span className="md-tile__value md-num">
        {value}
        {unit ? <em>{unit}</em> : null}
      </span>
      {sub ? <span className="md-tile__sub">{sub}</span> : null}
    </div>
  );
}

function Meter({ label, value, display, tone = "accent" }) {
  return (
    <div className="md-meter">
      <div className="md-meter__head">
        <span className="md-eyebrow">{label}</span>
        <span className="md-meter__value md-num">{display}</span>
      </div>
      <span className={`md-bar md-bar--${tone}`} aria-hidden="true">
        <span className="md-bar__fill" style={{ width: `${frac(value) * 100}%` }} />
      </span>
    </div>
  );
}

function Overview({ hud }) {
  const mode = hud?.mode ?? {};
  const score = hud?.score ?? {};
  const distance = hud?.distance ?? {};
  const fuel = hud?.fuel ?? {};
  const chassis = hud?.chassis ?? {};
  const settings = hud?.settings ?? {};

  const units = settings.units === "imperial" ? "imperial" : "metric";
  const factor = units === "imperial" ? KMH_TO_MPH : 1;
  const unitLabel = units === "imperial" ? "mi" : "km";

  const elapsed = finite(mode.elapsed);
  const km = finite(distance.sessionKm, finite(distance.tripKm));
  const gates = Math.max(0, finite(mode.gates));
  const target = isNum(mode.gatesTarget) ? Math.max(1, mode.gatesTarget) : null;
  const penalty = Math.max(0, finite(score.penalty));
  const total = finite(score.total);
  const combo = Math.max(1, finite(score.combo, 1));
  const fuelPct = frac(fuel.pct);
  const damage = frac(chassis.damage);

  const wearValues = ["fl", "fr", "rl", "rr"].map((key) => frac(chassis.tireWear?.[key]));
  const tyreWear = wearValues.reduce((sum, value) => sum + value, 0) / wearValues.length;
  const tyreTone = tyreWear > 0.8 ? "danger" : tyreWear > 0.55 ? "warn" : "ok";
  const damageTone = damage > 0.5 ? "danger" : damage > 0.15 ? "warn" : "ok";
  const fuelTone = fuelPct <= 0.15 ? "danger" : fuelPct <= 0.3 ? "warn" : "ok";

  const breakdown = [
    { label: "Distance bonus", value: finite(score.distance), tone: "accent" },
    { label: "Safe driving", value: finite(score.safe), tone: "ok" },
    { label: "Near misses", value: finite(score.nearMiss), tone: "warn" },
    { label: "Penalties", value: -penalty, tone: penalty > 0 ? "danger" : "muted" },
  ];

  return (
    <div className="md-overview">
      <div className="md-overview__hero">
        <div>
          <span className="md-eyebrow">Current session</span>
          <h3 className="md-overview__title">{mode.name || "Free Cruise"}</h3>
          <p className="md-overview__meta">
            {formatClock(elapsed)} elapsed · {gates} {gates === 1 ? "gate" : "gates"} passed
            {target ? ` of ${target}` : ""}
          </p>
        </div>
        <div className="md-overview__score">
          <span className="md-eyebrow">Score</span>
          <strong className="md-num">{formatInt(total)}</strong>
          <span className={`md-overview__combo${combo > 1.01 ? " is-hot" : ""}`}>×{combo.toFixed(1)} combo</span>
        </div>
      </div>

      <div className="md-stat-grid">
        <Tile label="Distance" value={(km * factor).toFixed(2)} unit={unitLabel} />
        <Tile label="Score" value={formatInt(total)} unit="pts" tone="accent" />
        <Tile label="Drive time" value={formatClock(elapsed)} />
        <Tile label="Checkpoints" value={target ? `${gates}/${target}` : gates} sub={target ? "gate progress" : "endless"} />
        <Tile
          label="Infractions"
          value={`−${Math.round(penalty)}`}
          unit="pts"
          tone={penalty > 0 ? "danger" : "ok"}
          sub={penalty > 0 ? "score penalty" : "clean sheet"}
        />
        <Tile label="Tyre wear" value={`${Math.round(tyreWear * 100)}%`} tone={tyreTone} />
        <Tile label="Damage" value={`${Math.round(damage * 100)}%`} tone={damageTone} />
        <Tile label="Fuel" value={`${Math.round(fuelPct * 100)}%`} tone={fuelTone} />
      </div>

      <div className="md-overview__lower">
        <div className="md-overview__meters">
          <Meter label="Fuel" value={fuelPct} display={`${Math.round(fuelPct * 100)}%`} tone={fuelTone} />
          <Meter label="Tyre wear" value={tyreWear} display={`${Math.round(tyreWear * 100)}%`} tone={tyreTone} />
          <Meter label="Bodywork" value={damage} display={`${Math.round(damage * 100)}%`} tone={damageTone} />
        </div>

        <div className="md-breakdown">
          <span className="md-eyebrow">Score breakdown</span>
          {breakdown.map((row) => (
            <div className="md-breakdown__row" key={row.label}>
              <span className="md-breakdown__label">{row.label}</span>
              <span className={`md-breakdown__value md-num md-tone--${row.tone}`}>
                {row.value > 0 ? "+" : ""}
                {formatInt(row.value)}
              </span>
            </div>
          ))}
          <div className="md-breakdown__row md-breakdown__row--total">
            <span className="md-breakdown__label">Combined</span>
            <span className="md-breakdown__value md-num">{formatInt(total)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const TABS = [
  { id: "overview", label: "Overview", icon: "gauge" },
  { id: "settings", label: "Settings", icon: "settings" },
  { id: "garage", label: "Garage", icon: "garage" },
];

export default function PauseMenu({ hud, actions }) {
  const [tab, setTab] = useState("overview");
  const snapshot = hud && typeof hud === "object" ? hud : {};
  const api = actions && typeof actions === "object" ? actions : {};
  const mode = snapshot.mode ?? {};
  const settings = snapshot.settings ?? {};
  const distance = snapshot.distance ?? {};
  const colorblind = ["protanopia", "deuteranopia", "tritanopia"].includes(settings.colorblind) ? settings.colorblind : "none";
  const units = settings.units === "imperial" ? "imperial" : "metric";
  const km = finite(distance.sessionKm, finite(distance.tripKm)) * (units === "imperial" ? KMH_TO_MPH : 1);

  return (
    <div
      className="md-ui md-screen md-pause"
      data-cb={colorblind}
      role="dialog"
      aria-modal="true"
      aria-labelledby="md-pause-title"
    >
      <div className="md-screen__backdrop" aria-hidden="true" />
      <div className="md-pause__panel md-panel">
        <header className="md-pause__head">
          <div className="md-pause__head-copy">
            <span className="md-eyebrow">Session paused</span>
            <h2 id="md-pause-title">Paused</h2>
            <p className="md-pause__sub">
              {mode.name || "Free Cruise"} · {km.toFixed(2)} {units === "imperial" ? "mi" : "km"} ·{" "}
              {formatClock(mode.elapsed)}
            </p>
          </div>
          <div className="md-pause__status">
            <span className="md-chip">
              <Icon name="timer" size={12} />
              <span className="md-num">{formatClock(mode.elapsed)}</span>
            </span>
            <span className="md-chip md-chip--credits">
              <Icon name="coin" size={12} />
              <span className="md-num">{formatInt(snapshot.profile?.credits)}</span>
            </span>
          </div>
        </header>

        <div className="md-pause__tabs" role="tablist" aria-label="Pause menu sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`md-pause-tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={`md-pause-panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              className={`md-tab${tab === item.id ? " is-active" : ""}`}
              onClick={() => setTab(item.id)}
            >
              <Icon name={item.icon} size={15} />
              {item.label}
            </button>
          ))}
        </div>

        <div
          className="md-pause__content"
          role="tabpanel"
          id={`md-pause-panel-${tab}`}
          aria-labelledby={`md-pause-tab-${tab}`}
          tabIndex={-1}
        >
          {tab === "overview" ? <Overview hud={snapshot} /> : null}
          {tab === "settings" ? <SettingsPanel hud={snapshot} actions={api} /> : null}
          {tab === "garage" ? <GaragePanel hud={snapshot} actions={api} /> : null}
        </div>

        <footer className="md-pause__foot">
          <span className="md-pause__hint">
            <kbd className="md-key">Esc</kbd> resume · <kbd className="md-key">R</kbd> restart ·{" "}
            <kbd className="md-key">Q</kbd> quit
          </span>
          <div className="md-pause__actions">
            <button type="button" className="md-btn md-btn--ghost" onClick={() => api.quitToMenu?.()}>
              <Icon name="home" size={15} />
              Quit to menu
            </button>
            <button type="button" className="md-btn md-btn--ghost" onClick={() => api.restart?.()}>
              <Icon name="refresh" size={15} />
              Restart
            </button>
            <button type="button" className="md-btn md-btn--primary" onClick={() => api.resume?.()}>
              <Icon name="play" size={15} />
              Resume
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
