/**
 * MasterDrive 3D — landing page and garage-style start flow.
 *
 * A cinematic, GTA-inspired marketing page sits in front of the live 3D world:
 * hero, game modes, the current car and the fleet, a full control reference and
 * the feature set. Everything reads from the frozen HUD snapshot and calls the
 * stable `actions` object, so the page never imports engine code.
 */
import { useMemo, useRef, useState } from "react";
import Icon from "./icons.jsx";
import SettingsPanel from "./SettingsPanel.jsx";
import GaragePanel from "./GaragePanel.jsx";
import "./ui.css";
import "./landing.css";

const KMH_TO_MPH = 0.621371;
const STORAGE_KEY = "md.lastMode";

const finite = (value, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

function formatInt(value) {
  return Math.round(finite(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

const MODES = [
  {
    id: "cruise",
    name: "Free Cruise",
    tag: "Endless",
    icon: "road",
    description:
      "Open highway, live traffic and long sunset light. No clock, no pressure — just distance, near misses and a tidy driving line.",
    bestLabel: "Best distance",
    beginner: true,
  },
  {
    id: "sprint",
    name: "Time Attack",
    tag: "Challenge",
    icon: "flag",
    description:
      "Chase the clock through checkpoint gates. Every gate buys seconds; every slide through the barriers spends them.",
    bestLabel: "Best gates",
  },
  {
    id: "economy",
    name: "Economy Run",
    tag: "Efficiency",
    icon: "fuel",
    description:
      "Sip fuel, hold momentum and keep the penalty sheet clean on a long, steady haul. Smooth is fast.",
    bestLabel: "Best consumption",
  },
];

const BINDINGS = [
  { keys: ["W", "↑"], action: "Throttle" },
  { keys: ["S", "↓"], action: "Brake / reverse" },
  { keys: ["A", "D"], action: "Steer left / right" },
  { keys: ["Space"], action: "Handbrake" },
  { keys: ["Shift"], action: "Clutch (manual)" },
  { keys: ["E", "Q"], action: "Shift up / down" },
  { keys: ["1", "-", "6"], action: "Select gear (manual)" },
  { keys: ["0", "N", "B", "V"], action: "P / N / R / D" },
  { keys: ["G"], action: "Auto / manual gearbox" },
  { keys: ["U"], action: "Autopilot (lane keep + overtake)" },
  { keys: ["C"], action: "Change camera" },
  { keys: ["T"], action: "Day / dusk / night" },
  { keys: ["L", "K"], action: "Lights / high beam" },
  { keys: ["H"], action: "Horn" },
  { keys: ["Tab"], action: "Hazards" },
  { keys: ["Z", "X"], action: "Indicators" },
  { keys: ["M"], action: "Mirrors" },
  { keys: ["P", "Esc"], action: "Pause" },
  { keys: ["R"], action: "Reset car" },
];

const FEATURES = [
  {
    icon: "gauge",
    title: "A real vehicle model",
    body: "Dynamic single-track physics with load transfer, slip angles, a friction circle and a six-speed gearbox. Six cars, six distinct characters.",
  },
  {
    icon: "shield",
    title: "Working ADAS",
    body: "Adaptive cruise with follow distance, lane-keep assist, blind-spot monitoring, traffic-sign recognition and automatic emergency braking.",
  },
  {
    icon: "rain",
    title: "Weather and time",
    body: "Rain, storms, fog and snow change grip, wetness and visibility. A full day cycle rolls the light from sunrise to dusk to night.",
  },
  {
    icon: "road",
    title: "Traffic that behaves",
    body: "Lane-keeping AI drivers with sensible following gaps, braking lights and lane changes. Read the road and you can predict them.",
  },
  {
    icon: "garage",
    title: "A garage worth earning",
    body: "Bank credits from clean kilometres, near misses and checkpoints. Spend them on paint, rims, underglow and a spoiler that actually fits.",
  },
  {
    icon: "monitor",
    title: "Full telemetry",
    body: "A live instrument cluster, tyre temperatures, G-forces, fuel burn, a minimap and a post-run scorecard after every drive.",
  },
];

const HERO_TAGS = ["Real-time physics", "Live traffic", "Full ADAS suite"];

function readStoredMode() {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return MODES.some((mode) => mode.id === stored) ? stored : null;
  } catch {
    return null;
  }
}

function rememberMode(id) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* private browsing — selection simply is not remembered */
  }
}

function modeById(id) {
  return MODES.find((mode) => mode.id === id) || MODES[0];
}

function bestValue(profile, modeId, units) {
  const distanceFactor = units === "imperial" ? KMH_TO_MPH : 1;
  const distanceLabel = units === "imperial" ? "mi" : "km";
  if (modeId === "sprint") {
    const gates = Math.max(0, Math.round(finite(profile.bestSprint)));
    return gates > 0 ? `${gates} gates` : "No record yet";
  }
  if (modeId === "economy") {
    const best = finite(profile.bestEconomy);
    if (!(best > 0)) return "No record yet";
    return units === "imperial" ? `${(235.215 / best).toFixed(1)} mpg` : `${best.toFixed(1)} L/100`;
  }
  const km = Math.max(0, finite(profile.bestCruiseKm));
  return km > 0 ? `${(km * distanceFactor).toFixed(1)} ${distanceLabel}` : "No record yet";
}

function SectionHead({ index, eyebrow, title, body, tag }) {
  return (
    <header className="md-land__head">
      <span className="md-land__index" aria-hidden="true">
        {index}
      </span>
      <div className="md-land__head-copy">
        <span className="md-eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        {body ? <p>{body}</p> : null}
      </div>
      {tag ? <span className="md-tag">{tag}</span> : null}
    </header>
  );
}

function HowToDrive({ onClose }) {
  return (
    <section className="md-panel md-help" aria-label="How to drive">
      <header className="md-panel__head">
        <div className="md-panel__title">
          <span className="md-panel__icon">
            <Icon name="help" size={16} />
          </span>
          <div>
            <h2>How to drive</h2>
            <p className="md-panel__sub">Everything you need for the first kilometre</p>
          </div>
        </div>
        <button type="button" className="md-iconbtn" onClick={onClose} aria-label="Close how to drive" title="Close">
          <Icon name="close" size={16} />
        </button>
      </header>
      <div className="md-panel__body md-help__body">
        <div className="md-help__grid">
          <div className="md-help__col">
            <h3>First time out</h3>
            <ol className="md-help__list">
              <li>Press and hold <kbd className="md-key">W</kbd> to roll away. The handbrake is <kbd className="md-key">Space</kbd>.</li>
              <li>Steer with <kbd className="md-key">A</kbd> and <kbd className="md-key">D</kbd>; brake earlier than you think.</li>
              <li>On a touch screen or with a mouse, drag the wheel and hold the pedals instead.</li>
              <li>Cycle cameras with <kbd className="md-key">C</kbd>. Mirrors are rendered inside the 3D scene.</li>
              <li>Tap any chip on the ADAS strip to arm cruise, lane keep, blind-spot or emergency braking.</li>
              <li>Keep an eye on the cluster: tyre dots amber, fuel below a quarter, damage above 15%.</li>
            </ol>
            <div className="md-help__note">
              <Icon name="info" size={13} />
              Assist level can be changed any time in Settings → Driving.
            </div>
          </div>
          <div className="md-help__col">
            <h3>Key bindings</h3>
            <div className="md-help__keys">
              {BINDINGS.map((binding) => (
                <div className="md-help__key-row" key={binding.action}>
                  <span className="md-keys">
                    {binding.keys.map((key) => (
                      <kbd key={key} className="md-key">
                        {key}
                      </kbd>
                    ))}
                  </span>
                  <span>{binding.action}</span>
                </div>
              ))}
            </div>
            <div className="md-help__note">
              <Icon name="steering" size={13} />
              Any connected gamepad works too: left stick steers, triggers drive, A is the handbrake.
            </div>
          </div>
        </div>
      </div>
      <footer className="md-help__foot">
        <button type="button" className="md-btn md-btn--ghost" onClick={onClose}>
          Close
        </button>
      </footer>
    </section>
  );
}

function VehiclePicker({ vehicle, onSelect }) {
  const categories = Array.isArray(vehicle?.categories) ? vehicle.categories : [];
  const options = Array.isArray(vehicle?.options) ? vehicle.options : [];
  const current = options.find((car) => car.id === vehicle?.id) || null;
  const [category, setCategory] = useState(current?.category || categories[0]?.id || "");

  if (!current || !categories.length) return null;

  const categoryId = categories.some((cat) => cat.id === category) ? category : current.category;
  const shown = options.filter((car) => car.category === categoryId);
  const list = shown.length ? shown : options.filter((car) => car.category === current.category);
  const categoryInfo = categories.find((cat) => cat.id === categoryId);

  return (
    <div className="md-vehicles">
      <div className="md-vehicles__head">
        <span className="md-vehicles__label">Showroom · choose your car</span>
        <div className="md-vcats" role="group" aria-label="Vehicle category">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`md-vcat${cat.id === categoryId ? " is-active" : ""}`}
              aria-pressed={cat.id === categoryId}
              onClick={() => setCategory(cat.id)}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      <div className="md-vlist">
        {list.map((car) => (
          <button
            key={car.id}
            type="button"
            className={`md-vcard${car.active ? " is-active" : ""}`}
            aria-pressed={Boolean(car.active)}
            title={car.blurb}
            onClick={() => onSelect?.(car.id)}
          >
            <span className="md-vcard__top">
              <strong>{car.name}</strong>
              {car.active ? <Icon name="check" size={12} /> : null}
            </span>
            <span className="md-vcard__stats">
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

      {categoryInfo?.blurb ? <p className="md-vehicles__blurb">{categoryInfo.blurb}</p> : null}
    </div>
  );
}

function FeatureCard({ feature, index }) {
  return (
    <article className="md-land__feature">
      <span className="md-land__feature-index" aria-hidden="true">
        {String(index + 1).padStart(2, "0")}
      </span>
      <span className="md-land__feature-icon">
        <Icon name={feature.icon} size={18} />
      </span>
      <h3>{feature.title}</h3>
      <p>{feature.body}</p>
    </article>
  );
}

function ControlMock() {
  return (
    <div className="md-land__mock" aria-hidden="true">
      <div className="md-land__mock-wheel">
        <span className="md-land__mock-ring">
          <span className="md-land__mock-spoke" />
          <span className="md-land__mock-hub" />
        </span>
        <span className="md-land__mock-label">Drag to steer</span>
      </div>
      <div className="md-land__mock-pedals">
        <span className="md-land__mock-pedal md-land__mock-pedal--brake">
          <Icon name="minus" size={14} />
          Brake
        </span>
        <span className="md-land__mock-pedal md-land__mock-pedal--throttle">
          <Icon name="bolt" size={14} />
          Throttle
        </span>
      </div>
    </div>
  );
}

export default function StartScreen({ hud, actions }) {
  const snapshot = hud && typeof hud === "object" ? hud : {};
  const api = actions && typeof actions === "object" ? actions : {};
  const profile = snapshot.profile ?? {};
  const settings = snapshot.settings ?? {};
  const units = settings.units === "imperial" ? "imperial" : "metric";
  const colorblind = ["protanopia", "deuteranopia", "tritanopia"].includes(settings.colorblind) ? settings.colorblind : "none";
  const credits = Math.max(0, finite(profile.credits));
  const level = Math.max(1, Math.round(finite(profile.level, 1)));
  const vehicle = snapshot.vehicle ?? {};
  const vehicleName = vehicle.name || null;
  const options = Array.isArray(vehicle.options) ? vehicle.options : [];
  const categories = Array.isArray(vehicle.categories) ? vehicle.categories : [];
  const currentCar = options.find((car) => car.active) || null;
  const cameraCount = Array.isArray(snapshot.camera?.modes) ? snapshot.camera.modes.length : 6;
  const distanceKm = Math.max(0, finite(profile.totalKm));

  const [selected, setSelected] = useState(() => readStoredMode() || "cruise");
  const [lastMode, setLastMode] = useState(() => readStoredMode());
  const [panel, setPanel] = useState(null);
  const scrollRef = useRef(null);

  const modes = useMemo(
    () =>
      MODES.map((mode) => {
        if (snapshot.mode?.id === mode.id) {
          return {
            ...mode,
            name: snapshot.mode.name || mode.name,
            description: snapshot.mode.description || mode.description,
          };
        }
        return mode;
      }),
    [snapshot.mode]
  );

  const selectedMode = modes.find((mode) => mode.id === selected) || modes[0];

  const start = (id) => {
    rememberMode(id);
    setLastMode(id);
    setSelected(id);
    api.start?.(id);
  };

  const go = (id) => {
    const container = scrollRef.current;
    if (!container) return;
    const target = container.querySelector(`[data-section="${id}"]`);
    if (!target) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  const carCategory =
    categories.find((cat) => cat.id === currentCar?.category)?.name ||
    (vehicle.category ? String(vehicle.category).charAt(0).toUpperCase() + String(vehicle.category).slice(1) : "Sport");

  return (
    <div className="md-ui md-screen md-start md-land" data-cb={colorblind}>
      <div className="md-land__bg" aria-hidden="true" />

      <div className="md-land__scroll" ref={scrollRef}>
        <header className="md-land__nav">
          <div className="md-land__brand">
            <span className="md-brand-mark">MD</span>
            <span className="md-land__brand-name">
              MasterDrive <b>3D</b>
            </span>
            <span className="md-land__brand-rule" aria-hidden="true" />
            <span className="md-land__brand-meta">Open road edition</span>
          </div>

          <nav className="md-land__links" aria-label="Landing page sections">
            <button type="button" onClick={() => go("modes")}>
              <i aria-hidden="true">01</i>Modes
            </button>
            <button type="button" onClick={() => go("fleet")}>
              <i aria-hidden="true">02</i>Garage
            </button>
            <button type="button" onClick={() => go("controls")}>
              <i aria-hidden="true">03</i>Controls
            </button>
            <button type="button" onClick={() => go("features")}>
              <i aria-hidden="true">04</i>Systems
            </button>
          </nav>

          <div className="md-land__nav-right">
            <span className="md-chip md-chip--level">
              <Icon name="star" size={11} />
              LV {level}
            </span>
            <span className="md-chip md-chip--credits" title="Credits">
              <span className="md-land__money">$</span>
              <span className="md-num">{formatInt(credits)}</span>
            </span>
            <button type="button" className="md-btn md-btn--primary md-btn--sm" onClick={() => start(selectedMode.id)}>
              <Icon name="play" size={13} />
              Play
            </button>
          </div>
        </header>

        <main className="md-land__main">
          <section className="md-land__hero" data-section="top">
            <div className="md-land__hero-copy">
              <span className="md-land__eyebrow">
                <span className="md-land__eyebrow-star" aria-hidden="true">
                  ★
                </span>
                Browser driving simulator · no install
              </span>

              <h1 className="md-land__title">
                <span className="md-land__title-top">Masterdrive</span>
                <span className="md-land__title-bottom">
                  <b>3D</b>
                  <i>Open Road</i>
                </span>
              </h1>

              <p className="md-land__lede">
                MasterDrive 3D puts a full driving simulation in a browser tab: real vehicle
                dynamics, live traffic, a working instrument cluster and modern driver assistance
                — on an endless procedurally generated highway.
              </p>

              <div className="md-land__cta">
                <button type="button" className="md-btn md-btn--primary md-btn--xl" onClick={() => start(selectedMode.id)}>
                  <Icon name="play" size={18} />
                  Start driving
                </button>
                <button type="button" className="md-btn md-btn--ghost md-btn--xl" onClick={() => go("controls")}>
                  <Icon name="steering" size={16} />
                  How to drive
                </button>
              </div>

              <p className="md-land__launch">
                Launching <b>{selectedMode.name}</b>
                {vehicleName ? <> in <b>{vehicleName}</b></> : null}
                {selectedMode.beginner ? <span> · recommended for beginners</span> : null}
              </p>

              <ul className="md-land__hero-tags" aria-label="Simulation highlights">
                {HERO_TAGS.map((tag) => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>

              <dl className="md-land__facts">
                <div>
                  <dt>Modes</dt>
                  <dd>{modes.length}</dd>
                </div>
                <div>
                  <dt>Cars</dt>
                  <dd>{options.length || 6}</dd>
                </div>
                <div>
                  <dt>Classes</dt>
                  <dd>{categories.length || 3}</dd>
                </div>
                <div>
                  <dt>Cameras</dt>
                  <dd>{cameraCount}</dd>
                </div>
              </dl>
            </div>

            <aside className="md-land__car" aria-label="Current vehicle">
              <div className="md-land__car-head">
                <span className="md-land__car-kicker">Your ride</span>
                <span className="md-land__car-badge" aria-hidden="true">
                  {String(carCategory).slice(0, 2).toUpperCase()}
                </span>
              </div>

              <h2>{currentCar?.name || vehicleName || "Spectre GT"}</h2>
              <p className="md-land__car-blurb">
                {currentCar?.blurb || vehicle.blurb || "A balanced rear-wheel-drive coupe, quick everywhere."}
              </p>

              <div className="md-land__car-stats">
                {(currentCar?.stats || []).map((stat) => (
                  <div key={stat.label}>
                    <span>{stat.label}</span>
                    <b className="md-num">{stat.value}</b>
                  </div>
                ))}
              </div>

              <div className="md-land__car-odo">
                <span>Odometer</span>
                <b className="md-num">
                  {units === "imperial"
                    ? `${(distanceKm * KMH_TO_MPH).toFixed(0)} mi`
                    : `${distanceKm.toFixed(0)} km`}
                </b>
              </div>

              <div className="md-land__car-foot">
                <span className="md-chip md-chip--level">{carCategory}</span>
                <button
                  type="button"
                  className="md-land__link"
                  onClick={() => (api.openShowroom ? api.openShowroom() : go("fleet"))}
                >
                  Choose another car
                  <Icon name="arrow-right" size={12} />
                </button>
              </div>
            </aside>
          </section>

          <section className="md-land__section" data-section="modes">
            <SectionHead
              index="01"
              eyebrow="Game modes"
              title="Three ways to drive"
              body="Pick a run, then launch it. Your best result in each mode is kept on this device."
              tag={`${modes.length} modes`}
            />

            <div className="md-land__modes" role="group" aria-label="Select a game mode">
              {modes.map((mode, index) => {
                const active = mode.id === selectedMode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    className={`md-mode${active ? " is-active" : ""}`}
                    onClick={() => setSelected(mode.id)}
                    aria-pressed={active}
                  >
                    <span className="md-mode__index" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="md-mode__icon">
                      <Icon name={mode.icon} size={20} />
                    </span>
                    <span className="md-mode__body">
                      <span className="md-mode__top">
                        <strong>{mode.name}</strong>
                        {mode.beginner ? <span className="md-tag md-tag--ok">Beginner</span> : null}
                        <span className="md-mode__tag">{mode.tag}</span>
                      </span>
                      <span className="md-mode__desc">{mode.description}</span>
                      <span className="md-mode__best">
                        <em>{mode.bestLabel}</em>
                        <b className="md-num">{bestValue(profile, mode.id, units)}</b>
                      </span>
                    </span>
                    <span className="md-mode__select" aria-hidden="true">
                      {active ? <Icon name="check" size={14} /> : <span className="md-mode__radio" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="md-land__modebar">
              <p>
                <Icon name="info" size={13} />
                Free Cruise has no fail state — a good place to learn the ADAS strip. Time Attack
                and Economy Run both pressure you into reading the road.
              </p>
              <div className="md-land__modebar-actions">
                {lastMode ? (
                  <button type="button" className="md-land__link" onClick={() => start(lastMode)}>
                    <Icon name="refresh" size={12} />
                    Continue last run · {modeById(lastMode).name}
                  </button>
                ) : null}
                <button type="button" className="md-btn md-btn--primary" onClick={() => start(selectedMode.id)}>
                  <Icon name="play" size={13} />
                  Start {selectedMode.name}
                </button>
              </div>
            </div>
          </section>

          <section className="md-land__section" data-section="fleet">
            <SectionHead
              index="02"
              eyebrow="The garage"
              title="Six cars, three classes"
              body="Every car carries its own mass, gearing, grip and body — not just a different colour."
              tag={`${options.length || 6} vehicles`}
            />

            <div className="md-land__fleet">
              <VehiclePicker vehicle={vehicle} onSelect={api.setVehicle} />
              <div className="md-land__garage">
                <span className="md-land__garage-kicker">Custom shop</span>
                <h3>Make it yours</h3>
                <p>
                  Credits come from distance, checkpoints and clean driving. Spend them on paint,
                  rims and underglow in the garage.
                </p>
                <div className="md-land__garage-actions">
                  <button type="button" className="md-btn md-btn--glass" onClick={() => setPanel("garage")}>
                    <Icon name="garage" size={16} />
                    Open garage
                  </button>
                  <button type="button" className="md-btn md-btn--glass" onClick={() => setPanel("settings")}>
                    <Icon name="settings" size={16} />
                    Settings
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="md-land__section" data-section="controls">
            <SectionHead
              index="03"
              eyebrow="Controls"
              title="Steer, accelerate, brake"
              body="Drive with the keyboard, a gamepad, or the on-screen wheel and pedals — mouse and touch both work."
              tag="Keyboard · pad · touch"
            />

            <div className="md-land__controls">
              <div className="md-land__keys-panel">
                <h3>
                  <span className="md-land__panel-index" aria-hidden="true">
                    01
                  </span>
                  <Icon name="monitor" size={15} />
                  Keyboard
                </h3>
                <div className="md-land__keys">
                  {BINDINGS.map((binding) => (
                    <div className="md-land__key-row" key={binding.action}>
                      <span className="md-keys">
                        {binding.keys.map((key) => (
                          <kbd key={key} className="md-key">
                            {key}
                          </kbd>
                        ))}
                      </span>
                      <span>{binding.action}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="md-land__touch-panel">
                <h3>
                  <span className="md-land__panel-index" aria-hidden="true">
                    02
                  </span>
                  <Icon name="steering" size={15} />
                  On-screen wheel and pedals
                </h3>
                <p>
                  During a drive, the wheel sits at the left edge and the pedals at the right.
                  Drag the wheel left or right to steer and release to centre; hold the throttle
                  and brake pads with a mouse or finger.
                </p>
                <ControlMock />
                <div className="md-land__touch-notes">
                  <span>
                    <Icon name="bolt" size={12} />
                    Throttle is rate-limited, so the car pulls away smoothly instead of snapping.
                  </span>
                  <span>
                    <Icon name="steering" size={12} />
                    Steering returns to centre when you let go, with an analog arc while held.
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section className="md-land__section" data-section="features">
            <SectionHead
              index="04"
              eyebrow="Under the bonnet"
              title="Built like a simulator"
              body="No points for style: the systems below all run in the same loop as the car."
              tag="Simulation core"
            />
            <div className="md-land__features">
              {FEATURES.map((feature, index) => (
                <FeatureCard key={feature.title} feature={feature} index={index} />
              ))}
            </div>
          </section>

          <section className="md-land__final">
            <div className="md-land__final-copy">
              <span className="md-eyebrow">Lights are green</span>
              <h2>
                Ready to <b>ride?</b>
              </h2>
              <p>
                {selectedMode.name}
                {vehicleName ? ` in the ${vehicleName}` : ""} — the road is already generating.
              </p>
            </div>
            <div className="md-land__final-actions">
              <button type="button" className="md-btn md-btn--primary md-btn--xl" onClick={() => start(selectedMode.id)}>
                <Icon name="play" size={18} />
                Start driving
              </button>
              <button type="button" className="md-btn md-btn--ghost" onClick={() => setPanel("help")}>
                <Icon name="help" size={16} />
                How to drive
              </button>
            </div>
          </section>

          <footer className="md-land__footer">
            <span>MasterDrive 3D · React, three.js and a lot of telemetry.</span>
            <span className="md-land__footer-keys">
              <kbd className="md-key">W</kbd> throttle · <kbd className="md-key">A</kbd>/<kbd className="md-key">D</kbd> steer ·{" "}
              <kbd className="md-key">S</kbd> brake · <kbd className="md-key">Space</kbd> handbrake ·{" "}
              <kbd className="md-key">P</kbd> pause
            </span>
          </footer>
        </main>
      </div>

      {panel ? (
        <div className="md-modal" role="dialog" aria-modal="true" aria-label={panel === "settings" ? "Settings" : panel === "garage" ? "Garage" : "How to drive"}>
          <button type="button" className="md-modal__scrim" onClick={() => setPanel(null)} aria-label="Close panel" />
          <div className="md-modal__body">
            {panel === "settings" ? (
              <SettingsPanel hud={snapshot} actions={api} onClose={() => setPanel(null)} />
            ) : null}
            {panel === "garage" ? (
              <GaragePanel hud={snapshot} actions={api} onClose={() => setPanel(null)} />
            ) : null}
            {panel === "help" ? <HowToDrive onClose={() => setPanel(null)} /> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
