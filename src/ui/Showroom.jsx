/**
 * MasterDrive 3D — showroom.
 *
 * A full-screen vehicle picker that reveals the live 3D scene behind it: the
 * parked car orbits on the menu camera while the dock below lets the driver
 * change class, pick a car and launch straight into a run. It is purely
 * presentational and talks to the engine only through `actions`.
 */
import { useEffect, useMemo, useState } from "react";
import Icon from "./icons.jsx";
import "./ui.css";
import "./landing.css";

const finite = (value, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const STORAGE_KEY = "md.lastMode";
const MODE_IDS = ["cruise", "sprint", "economy"];

function storedMode() {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return MODE_IDS.includes(stored) ? stored : null;
  } catch {
    return null;
  }
}

function formatInt(value) {
  return Math.round(finite(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export default function Showroom({ hud, actions, onClose }) {
  const snapshot = hud && typeof hud === "object" ? hud : {};
  const api = actions && typeof actions === "object" ? actions : {};
  const vehicle = snapshot.vehicle ?? {};
  const profile = snapshot.profile ?? {};
  const options = Array.isArray(vehicle.options) ? vehicle.options : [];
  const categories = Array.isArray(vehicle.categories) ? vehicle.categories : [];
  const current = options.find((car) => car.active) || options[0] || null;

  const [category, setCategory] = useState(current?.category || categories[0]?.id || "");

  // Escape leaves the showroom without starting a run.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const categoryId = categories.some((cat) => cat.id === category)
    ? category
    : current?.category || categories[0]?.id || "";
  const shown = useMemo(
    () => (categoryId ? options.filter((car) => car.category === categoryId) : options),
    [options, categoryId]
  );
  const list = shown.length ? shown : options;
  const categoryInfo = categories.find((cat) => cat.id === categoryId);

  const pick = (id) => api.setVehicle?.(id);

  const modeId = snapshot.mode?.id || storedMode() || "cruise";
  const modeName = snapshot.mode?.name || null;

  const startRun = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, modeId);
    } catch {
      /* private browsing — the engine still remembers the mode for this session */
    }
    api.start?.(modeId);
  };

  return (
    <div className="md-showroom" role="dialog" aria-label="Vehicle showroom">
      <header className="md-showroom__top">
        <button type="button" className="md-showroom__back" onClick={onClose}>
          <Icon name="chevron-left" size={15} />
          Back
        </button>

        <div className="md-showroom__title">
          <span className="md-eyebrow">Showroom</span>
          <strong>Choose your car</strong>
        </div>

        <div className="md-showroom__wallet">
          <span className="md-chip md-chip--credits" title="Credits">
            <span className="md-land__money">$</span>
            <span className="md-num">{formatInt(profile.credits)}</span>
          </span>
        </div>
      </header>

      {/* Transparent stage: the live 3D car orbits here. */}
      <div className="md-showroom__stage" aria-hidden="true">
        <span className="md-showroom__live">
          <span className="md-showroom__live-dot" />
          Live 3D · drag in orbit view to inspect
        </span>
      </div>

      <section className="md-showroom__dock" aria-label="Vehicle selection">
        <div className="md-showroom__cats" role="group" aria-label="Vehicle class">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`md-showroom__cat${cat.id === categoryId ? " is-active" : ""}`}
              aria-pressed={cat.id === categoryId}
              onClick={() => setCategory(cat.id)}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="md-showroom__cars">
          {list.map((car) => (
            <button
              key={car.id}
              type="button"
              className={`md-showroom__car${car.active ? " is-active" : ""}`}
              aria-pressed={Boolean(car.active)}
              title={car.blurb}
              onClick={() => pick(car.id)}
            >
              <span className="md-showroom__car-name">
                {car.name}
                {car.active ? <Icon name="check" size={12} /> : null}
              </span>
              <span className="md-showroom__car-stats">
                {(car.stats || []).map((stat) => (
                  <span key={stat.label}>
                    <em>{stat.label}</em>
                    <b className="md-num">{stat.value}</b>
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>

        <div className="md-showroom__launch">
          <div className="md-showroom__info">
            <strong>{current?.name || "Your car"}</strong>
            <p>{current?.blurb || categoryInfo?.blurb || "Pick a car to inspect it in 3D."}</p>
          </div>
          <button type="button" className="md-btn md-btn--primary md-btn--xl" onClick={startRun}>
            <Icon name="play" size={18} />
            {modeName ? `Start ${modeName}` : "Start driving"}
          </button>
        </div>
      </section>
    </div>
  );
}
