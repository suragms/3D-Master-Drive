/**
 * MasterDrive 3D — garage & career panel.
 *
 * Vehicle customisation is item-driven: `hud.garage.items` is the single
 * purchasable catalogue, and owned items are selected through `applyItem`.
 * Spoiler / tint / underglow also respond locally as a live preview when the
 * engine snapshot does not expose a matching item, so the silhouette always
 * reacts to the control the player just moved.
 */
import { useEffect, useId, useState } from "react";
import Icon from "./icons.jsx";
import "./ui.css";

const KMH_TO_MPH = 0.621371;
const L_TO_GAL = 0.264172052;

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const finite = (value, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const frac = (value) => clamp(finite(value), 0, 1);

const isHex = (value) => typeof value === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value);
const asColor = (value, fallback) => (isHex(value) ? value : fallback);

function formatInt(value) {
  return Math.round(finite(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

const KIND_LABELS = {
  paint: "Paint",
  accent: "Accent",
  rim: "Rims",
  spoiler: "Aero",
  underglow: "Underglow",
  tint: "Glass",
  wheel: "Wheels",
  wheels: "Wheels",
  kit: "Body kit",
};

const GLOW_PRESETS = [
  { id: "glow-cyan", name: "Cyan", value: "#22d3ee", preview: true },
  { id: "glow-magenta", name: "Magenta", value: "#e879f9", preview: true },
  { id: "glow-amber", name: "Amber", value: "#fbbf24", preview: true },
  { id: "glow-lime", name: "Lime", value: "#a3e635", preview: true },
];

/* ═══════════════════════════════════════════════════════════════════════
   Car preview — pure SVG, recolours live from the customisation state
   ═══════════════════════════════════════════════════════════════════════ */

function CarPreview({ paint, accent, rim, spoiler, tint, underglow }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const glowId = `md-glow-${uid}`;
  const bodyId = `md-body-${uid}`;
  const glassAlpha = 0.5 + frac(tint) * 0.45;

  return (
    <svg className="md-car" viewBox="0 0 460 214" role="img" aria-label="Vehicle preview">
      <defs>
        <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={paint} />
          <stop offset="55%" stopColor={paint} />
          <stop offset="100%" stopColor="#05070c" stopOpacity="0.65" />
        </linearGradient>
        <filter id={glowId} x="-40%" y="-120%" width="180%" height="340%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>

      {underglow ? (
        <ellipse cx="236" cy="196" rx="168" ry="12" fill={underglow} opacity="0.55" filter={`url(#${glowId})`} />
      ) : null}

      <ellipse cx="236" cy="194" rx="196" ry="12" fill="#02040a" opacity="0.75" />

      <path
        className="md-car__body"
        d="M26 132c1-16 18-24 44-28l48-6c22-22 56-34 98-35h72c34 2 60 15 80 35l46 7c22 4 34 12 34 27v14c0 6-4 10-10 10H36c-6 0-10-4-10-10z"
        fill={`url(#${bodyId})`}
      />
      <path
        className="md-car__highlight"
        d="M48 112c38-9 96-13 154-14h72c38 1 68 6 92 14l-8 6c-30-7-58-11-86-12h-72c-34 1-64 4-92 10z"
        fill="#ffffff"
        opacity="0.14"
      />

      <path className="md-car__glass" d="M150 96c18-18 44-27 68-28h28v28z" fill={`rgba(9, 20, 34, ${glassAlpha})`} />
      <path className="md-car__glass" d="M254 68h32c20 3 34 12 46 26l-78 2z" fill={`rgba(9, 20, 34, ${glassAlpha})`} />
      <path className="md-car__pillar" d="M250 68v28" />

      <path className="md-car__stripe" d="M40 143c86-9 236-11 382-1" stroke={accent} />
      <path className="md-car__stripe md-car__stripe--soft" d="M64 121c92-8 224-9 344 0" stroke={accent} />

      <path className="md-car__door" d="M228 98v40" />
      <path className="md-car__handle" d="M244 116h18" stroke={rim} />
      <path className="md-car__mirror" d="M152 99l-12-4 3 10z" fill={accent} />

      <path className="md-car__headlamp" d="M424 111l20 4v9l-20-3z" fill="#e6f6ff" />
      <path className="md-car__taillamp" d="M26 118l12 2v8l-12-2z" fill="#ff4d5a" />

      <text className="md-car__badge" x="236" y="128" textAnchor="middle">
        MASTERDRIVE
      </text>

      {spoiler ? (
        <g className="md-car__wing">
          <path d="M32 92h74l6 8H38z" fill={paint} />
          <path d="M42 100l-4 10M96 100l4 10" stroke={paint} strokeWidth="5" />
        </g>
      ) : null}

      <g className="md-car__wheel">
        <circle cx="112" cy="160" r="33" fill="#070b12" />
        <circle cx="112" cy="160" r="30" fill="none" stroke="#1c2735" strokeWidth="4" />
        <circle cx="112" cy="160" r="20" fill={rim} opacity="0.92" />
        {[0, 72, 144, 216, 288].map((angle) => {
          const radians = (angle * Math.PI) / 180;
          return (
            <line
              key={angle}
              x1={112 + Math.cos(radians) * 5}
              y1={160 + Math.sin(radians) * 5}
              x2={112 + Math.cos(radians) * 19}
              y2={160 + Math.sin(radians) * 19}
              stroke="#0a1018"
              strokeWidth="2.6"
            />
          );
        })}
        <circle cx="112" cy="160" r="5.4" fill="#0a1018" />
        <circle cx="112" cy="160" r="2.2" fill={rim} />
      </g>

      <g className="md-car__wheel">
        <circle cx="350" cy="160" r="33" fill="#070b12" />
        <circle cx="350" cy="160" r="30" fill="none" stroke="#1c2735" strokeWidth="4" />
        <circle cx="350" cy="160" r="20" fill={rim} opacity="0.92" />
        {[0, 72, 144, 216, 288].map((angle) => {
          const radians = (angle * Math.PI) / 180;
          return (
            <line
              key={angle}
              x1={350 + Math.cos(radians) * 5}
              y1={160 + Math.sin(radians) * 5}
              x2={350 + Math.cos(radians) * 19}
              y2={160 + Math.sin(radians) * 19}
              stroke="#0a1018"
              strokeWidth="2.6"
            />
          );
        })}
        <circle cx="350" cy="160" r="5.4" fill="#0a1018" />
        <circle cx="350" cy="160" r="2.2" fill={rim} />
      </g>
    </svg>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Small building blocks
   ═══════════════════════════════════════════════════════════════════════ */

function Bar({ value, tone = "accent" }) {
  return (
    <span className={`md-bar md-bar--${tone}`} aria-hidden="true">
      <span className="md-bar__fill" style={{ width: `${frac(value) * 100}%` }} />
    </span>
  );
}

function SwatchRow({ title, icon, kind, items, current, credits, actions }) {
  const list = items.filter((item) => item && item.kind === kind);
  const currentColour = asColor(current, "#334155");

  return (
    <div className="md-swatch-row">
      <header className="md-swatch-row__head">
        <Icon name={icon} size={12} />
        <span>{title}</span>
      </header>
      <div className="md-swatches">
        {list.length ? (
          list.map((item, index) => {
            const owned = Boolean(item.owned);
            const cost = Math.max(0, finite(item.cost));
            const affordable = credits >= cost;
            const active =
              item.active === true ||
              (typeof item.value === "string" && item.value.toLowerCase() === String(current ?? "").toLowerCase());
            return (
              <button
                key={`${item.id ?? kind}-${index}`}
                type="button"
                className={`md-swatch${active ? " is-active" : ""}${owned ? "" : " is-locked"}`}
                style={{ "--sw": asColor(item.value, currentColour) }}
                onClick={() => (owned ? actions?.applyItem?.(item.id) : actions?.buyItem?.(item.id))}
                disabled={!owned && !affordable}
                aria-pressed={active}
                title={`${item.name || title}${owned ? "" : ` · ${formatInt(cost)} credits`}`}
              >
                <span className="md-swatch__chip" aria-hidden="true" />
                <span className="md-swatch__name">{item.name || title}</span>
                {active ? (
                  <span className="md-swatch__check">
                    <Icon name="check" size={11} />
                  </span>
                ) : owned ? null : (
                  <span className="md-swatch__price md-num">
                    <Icon name={affordable ? "coin" : "lock"} size={10} />
                    {formatInt(cost)}
                  </span>
                )}
              </button>
            );
          })
        ) : (
          <span className="md-swatch md-swatch--static" style={{ "--sw": currentColour }}>
            <span className="md-swatch__chip" aria-hidden="true" />
            <span className="md-swatch__name">Current</span>
          </span>
        )}
      </div>
    </div>
  );
}

function CareerBlock({ profile, units }) {
  const level = Math.max(1, Math.round(finite(profile.level, 1)));
  const levelPct = frac(profile.levelPct);
  const levelXp = Math.max(0, finite(profile.levelXp));
  const levelNext = Math.max(1, finite(profile.levelNext, 1000));
  const totalKm = finite(profile.totalKm);
  const totalDistance = units === "imperial" ? totalKm * KMH_TO_MPH : totalKm;
  const bestEconomy = finite(profile.bestEconomy);
  const economyDisplay =
    bestEconomy > 0 ? (units === "imperial" ? 235.215 / bestEconomy : bestEconomy).toFixed(1) : "–";

  return (
    <section className="md-career" aria-label="Career statistics">
      <header className="md-career__head">
        <span className="md-eyebrow">Career</span>
        <span className="md-career__level">LEVEL {level}</span>
      </header>
      <div className="md-career__xp">
        <div className="md-career__xp-top">
          <span>{formatInt(levelXp)} XP</span>
          <span className="md-num">{formatInt(levelNext)} XP TO NEXT</span>
        </div>
        <Bar value={levelPct} tone="accent" />
      </div>
      <div className="md-career__grid">
        <div className="md-career__stat">
          <span className="md-career__k">Distance</span>
          <span className="md-career__v md-num">
            {totalDistance.toFixed(0)}
            <em>{units === "imperial" ? "mi" : "km"}</em>
          </span>
        </div>
        <div className="md-career__stat">
          <span className="md-career__k">Best sprint</span>
          <span className="md-career__v md-num">
            {Math.max(0, Math.round(finite(profile.bestSprint)))}
            <em>gates</em>
          </span>
        </div>
        <div className="md-career__stat">
          <span className="md-career__k">Best economy</span>
          <span className="md-career__v md-num">
            {economyDisplay}
            <em>{units === "imperial" ? "mpg" : "L/100"}</em>
          </span>
        </div>
        <div className="md-career__stat">
          <span className="md-career__k">Best cruise</span>
          <span className="md-career__v md-num">
            {Math.max(0, finite(profile.bestCruiseKm)).toFixed(1)}
            <em>{units === "imperial" ? "mi" : "km"}</em>
          </span>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Garage panel
   ═══════════════════════════════════════════════════════════════════════ */

export default function GaragePanel({ hud, actions, onClose }) {
  const garage = hud?.garage ?? {};
  const profile = hud?.profile ?? {};
  const fuel = hud?.fuel ?? {};
  const chassis = hud?.chassis ?? {};
  const settings = hud?.settings ?? {};
  const units = settings.units === "imperial" ? "imperial" : "metric";
  const items = Array.isArray(garage.items) ? garage.items.filter(Boolean) : [];
  const credits = Math.max(0, finite(profile.credits));

  const [spoilerPreview, setSpoilerPreview] = useState(null);
  const [tintPreview, setTintPreview] = useState(null);
  const [glowPreview, setGlowPreview] = useState(undefined);

  const engineSpoiler = Boolean(garage.spoiler);
  const engineTint = clamp(finite(garage.tint, 0.35), 0, 1);
  const engineGlow = typeof garage.underglow === "string" ? garage.underglow : null;

  // Drop previews whenever the engine reports a new committed value.
  useEffect(() => {
    setSpoilerPreview(null);
  }, [engineSpoiler]);
  useEffect(() => {
    setTintPreview(null);
  }, [engineTint]);
  useEffect(() => {
    setGlowPreview(undefined);
  }, [engineGlow]);

  const spoiler = spoilerPreview === null ? engineSpoiler : spoilerPreview;
  const tint = tintPreview === null ? engineTint : tintPreview;
  const underglow = glowPreview === undefined ? engineGlow : glowPreview;

  const paint = asColor(garage.paint, "#1e40af");
  const accent = asColor(garage.accent, "#0ea5e9");
  const rim = asColor(garage.rim, "#e5e7eb");

  const spoilerItems = items.filter((item) => item.kind === "spoiler");
  const tintItems = items.filter((item) => item.kind === "tint" && Number.isFinite(item.value));
  const glowItems = items.filter((item) => item.kind === "underglow");
  const glowChoices = glowItems.length ? glowItems : GLOW_PRESETS;

  const applyOrBuy = (item) => {
    if (!item) return false;
    if (item.owned) {
      actions?.applyItem?.(item.id);
      return true;
    }
    if (credits >= Math.max(0, finite(item.cost))) {
      actions?.buyItem?.(item.id);
      return true;
    }
    return false;
  };

  const toggleSpoiler = () => {
    const next = !spoiler;
    if (spoilerItems.length) {
      const candidate =
        spoilerItems.find((item) => Boolean(item.value) === next && item.owned) ||
        spoilerItems.find((item) => Boolean(item.value) === next && credits >= finite(item.cost));
      if (applyOrBuy(candidate)) return;
      return;
    }
    setSpoilerPreview(next);
  };

  const changeTint = (value) => {
    setTintPreview(value);
    if (!tintItems.length) return;
    const nearest = tintItems.reduce((best, item) =>
      Math.abs(finite(item.value) - value) < Math.abs(finite(best.value) - value) ? item : best
    );
    if (nearest.owned) actions?.applyItem?.(nearest.id);
  };

  const chooseGlow = (choice, off = false) => {
    if (off) {
      const offItem = glowItems.find((item) => !item.value);
      if (applyOrBuy(offItem)) return;
      setGlowPreview(null);
      return;
    }
    if (choice?.preview) {
      setGlowPreview(choice.value);
      return;
    }
    if (applyOrBuy(choice)) return;
    if (isHex(choice?.value)) setGlowPreview(choice.value);
  };

  const fuelPct = frac(fuel.pct);
  const fuelLitres = Math.max(0, finite(fuel.liters));
  const capacity = Math.max(1, finite(fuel.capacity, 55));
  const volume = units === "imperial" ? fuelLitres * L_TO_GAL : fuelLitres;
  const capacityShown = units === "imperial" ? capacity * L_TO_GAL : capacity;
  const damage = frac(chassis.damage);
  const closable = typeof onClose === "function";
  const previewTag = !spoilerItems.length || !tintItems.length || !glowItems.length;

  return (
    <section className="md-panel md-garage" aria-label="Garage">
      <header className="md-panel__head">
        <div className="md-panel__title">
          <span className="md-panel__icon">
            <Icon name="garage" size={16} />
          </span>
          <div>
            <h2>Garage</h2>
            <p className="md-panel__sub">Paint, aero, glass and maintenance</p>
          </div>
        </div>
        <div className="md-garage__wallet">
          <span className="md-chip md-chip--credits">
            <Icon name="coin" size={12} />
            <span className="md-num">{formatInt(credits)}</span>
          </span>
          {closable ? (
            <button type="button" className="md-iconbtn" onClick={onClose} aria-label="Close garage" title="Close">
              <Icon name="close" size={16} />
            </button>
          ) : null}
        </div>
      </header>

      <div className="md-panel__body md-garage__body">
        <div className="md-garage__top">
          <div className="md-garage__preview">
            <CarPreview paint={paint} accent={accent} rim={rim} spoiler={spoiler} tint={tint} underglow={underglow} />
            <div className="md-garage__preview-meta">
              <span className="md-eyebrow">Current build</span>
              <div className="md-garage__specs">
                <span>
                  <em>Paint</em> {paint.toUpperCase()}
                </span>
                <span>
                  <em>Accent</em> {accent.toUpperCase()}
                </span>
                <span>
                  <em>Rims</em> {rim.toUpperCase()}
                </span>
                <span>
                  <em>Aero</em> {spoiler ? "Spoiler" : "Stock"}
                </span>
                <span>
                  <em>Glass</em> {Math.round(tint * 100)}%
                </span>
                <span>
                  <em>Glow</em> {underglow ? underglow.toUpperCase() : "Off"}
                </span>
              </div>
            </div>
          </div>

          <div className="md-garage__side">
            <CareerBlock profile={profile} units={units} />

            <section className="md-maint" aria-label="Maintenance">
              <header className="md-maint__head">
                <span className="md-eyebrow">Service bay</span>
                <Icon name="wrench" size={13} />
              </header>
              <div className="md-maint__row">
                <div className="md-maint__info">
                  <span className="md-maint__label">
                    <Icon name="fuel" size={12} /> Fuel
                  </span>
                  <span className="md-maint__value md-num">
                    {volume.toFixed(1)} / {capacityShown.toFixed(0)} {units === "imperial" ? "gal" : "L"}
                  </span>
                </div>
                <Bar value={fuelPct} tone={fuelPct <= 0.15 ? "danger" : fuelPct <= 0.3 ? "warn" : "ok"} />
                <button
                  type="button"
                  className="md-btn md-btn--sm"
                  onClick={() => actions?.refuel?.()}
                  disabled={fuelPct >= 0.995}
                >
                  <Icon name="fuel" size={13} /> Refuel
                </button>
              </div>
              <div className="md-maint__row">
                <div className="md-maint__info">
                  <span className="md-maint__label">
                    <Icon name="damage" size={12} /> Bodywork
                  </span>
                  <span className={`md-maint__value md-num${damage > 0.15 ? " is-warn" : ""}`}>
                    {Math.round(damage * 100)}% damaged
                  </span>
                </div>
                <Bar value={damage} tone={damage > 0.5 ? "danger" : damage > 0.15 ? "warn" : "ok"} />
                <button
                  type="button"
                  className="md-btn md-btn--sm"
                  onClick={() => actions?.repair?.()}
                  disabled={damage <= 0.005}
                >
                  <Icon name="wrench" size={13} /> Repair
                </button>
              </div>
            </section>
          </div>
        </div>

        <div className="md-garage__custom">
          <header className="md-garage__custom-head">
            <h3>Customisation</h3>
            {previewTag ? (
              <span className="md-tag" title="Some options are shown as a live preview until an item is available">
                PREVIEW
              </span>
            ) : null}
          </header>

          <div className="md-garage__swatches">
            <SwatchRow
              title="Body paint"
              icon="paint"
              kind="paint"
              items={items}
              current={paint}
              credits={credits}
              actions={actions}
            />
            <SwatchRow
              title="Accent"
              icon="star"
              kind="accent"
              items={items}
              current={accent}
              credits={credits}
              actions={actions}
            />
            <SwatchRow title="Rims" icon="rim" kind="rim" items={items} current={rim} credits={credits} actions={actions} />
          </div>

          <div className="md-garage__tune">
            <div className="md-field md-field--inline">
              <div className="md-field__head">
                <span className="md-field__label">Rear spoiler</span>
                <span className="md-field__hint">{spoiler ? "Aero kit fitted" : "Stock deck lid"}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={spoiler}
                aria-label="Rear spoiler"
                className={`md-switch${spoiler ? " is-on" : ""}`}
                onClick={toggleSpoiler}
              >
                <span className="md-switch__track">
                  <span className="md-switch__knob" />
                </span>
                <span className="md-switch__state">{spoiler ? "On" : "Off"}</span>
              </button>
            </div>

            <div className="md-field md-field--wide">
              <div className="md-field__head">
                <span className="md-field__label">Window tint</span>
                <span className="md-field__value md-num">{Math.round(tint * 100)}%</span>
              </div>
              <input
                type="range"
                className="md-slider"
                min="0"
                max="1"
                step="0.05"
                value={tint}
                style={{ "--md-p": `${frac(tint) * 100}%` }}
                onChange={(event) => changeTint(Number(event.target.value))}
                aria-label="Window tint"
              />
            </div>

            <div className="md-field md-field--wide">
              <div className="md-field__head">
                <span className="md-field__label">Underglow</span>
                <span className="md-field__value">{underglow ? "On" : "Off"}</span>
              </div>
              <div className="md-glows" role="group" aria-label="Underglow colour">
                <button
                  type="button"
                  className={`md-glow${underglow ? "" : " is-active"}`}
                  onClick={() => chooseGlow(null, true)}
                >
                  Off
                </button>
                {glowChoices.map((choice, index) => (
                  <button
                    key={`${choice.id ?? "glow"}-${index}`}
                    type="button"
                    className={`md-glow${underglow && choice.value === underglow ? " is-active" : ""}${
                      choice.owned === false ? " is-locked" : ""
                    }`}
                    style={{ "--sw": asColor(choice.value, "#38bdf8") }}
                    onClick={() => chooseGlow(choice)}
                    disabled={choice.owned === false && credits < Math.max(0, finite(choice.cost))}
                    title={choice.owned === false ? `${formatInt(choice.cost)} credits` : choice.name || "Underglow"}
                    aria-pressed={underglow === choice.value}
                  >
                    <span className="md-glow__dot" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <section className="md-garage__items" aria-label="Upgrade catalogue">
          <header className="md-garage__custom-head">
            <h3>Upgrades</h3>
            <span className="md-eyebrow">{items.length} available</span>
          </header>
          {items.length ? (
            <div className="md-items">
              {items.map((item, index) => {
                const owned = Boolean(item.owned);
                const cost = Math.max(0, finite(item.cost));
                const affordable = credits >= cost;
                const active = item.active === true;
                return (
                  <article
                    key={`${item.id ?? "item"}-${index}`}
                    className={`md-item${owned ? " is-owned" : " is-locked"}${active ? " is-active" : ""}`}
                  >
                    <div className="md-item__top">
                      <span className="md-item__kind">{KIND_LABELS[item.kind] || "Upgrade"}</span>
                      {active ? <span className="md-item__badge">FITTED</span> : null}
                    </div>
                    <h4 className="md-item__name">{item.name || item.id || "Upgrade"}</h4>
                    <div className="md-item__foot">
                      <span className={`md-item__price md-num${owned ? " is-owned" : affordable ? "" : " is-short"}`}>
                        {owned ? (active ? "Equipped" : "Owned") : (
                          <>
                            <Icon name="coin" size={12} />
                            {formatInt(cost)}
                          </>
                        )}
                      </span>
                      <button
                        type="button"
                        className={`md-btn md-btn--sm${active ? " md-btn--ghost" : ""}`}
                        disabled={active || (!owned && !affordable)}
                        onClick={() => (owned ? actions?.applyItem?.(item.id) : actions?.buyItem?.(item.id))}
                      >
                        {active ? "Applied" : owned ? "Apply" : affordable ? "Buy" : "Need credits"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="md-empty">
              <Icon name="garage" size={22} />
              <p>No upgrades available for this vehicle yet.</p>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
