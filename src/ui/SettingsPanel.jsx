/**
 * MasterDrive 3D — settings form.
 *
 * Reused by StartScreen (inside a modal) and PauseMenu (inside its Settings
 * tab), so it renders a panel rather than a fixed overlay. Every control maps
 * 1:1 onto a `hud.settings` key and calls `actions.setSetting(key, value)`.
 * `onClose` is optional: when omitted no close affordance is rendered.
 */
import { useId } from "react";
import Icon from "./icons.jsx";
import "./ui.css";

const TIME_PRESETS = [
  { id: "day", label: "Day", hours: 12.5, icon: "sun" },
  { id: "dusk", label: "Dusk", hours: 18.4, icon: "sun" },
  { id: "night", label: "Night", hours: 22.5, icon: "moon" },
];

const DEFAULTS = {
  units: "metric",
  gearbox: "auto",
  assists: "full",
  quality: "high",
  mirrors: true,
  mirrorQuality: "high",
  cameraShake: true,
  colorblind: "none",
  volume: 0.7,
  traffic: 0.6,
  weather: "clear",
  timeOfDay: 17.4,
  fov: 60,
  showControls: true,
  hudScale: 1,
  autopilot: false,
};

const WEATHER_OPTIONS = [
  { value: "clear", label: "Clear — dry tarmac" },
  { value: "rain", label: "Rain — reduced grip" },
  { value: "storm", label: "Storm — heavy rain" },
  { value: "fog", label: "Fog — poor visibility" },
  { value: "snow", label: "Snow — low friction" },
];

const QUALITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const ASSIST_OPTIONS = [
  { value: "full", label: "Full", title: "Traction control, stability control and gentle steering" },
  { value: "sport", label: "Sport", title: "Reduced intervention, looser stability control" },
  { value: "off", label: "Off", title: "Raw physics — no electronic help" },
];

const COLORBLIND_OPTIONS = [
  { value: "none", label: "None — standard palette" },
  { value: "protanopia", label: "Protanopia" },
  { value: "deuteranopia", label: "Deuteranopia" },
  { value: "tritanopia", label: "Tritanopia" },
];

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const finite = (value, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

function pick(settings, key) {
  const value = settings?.[key];
  return value === undefined || value === null ? DEFAULTS[key] : value;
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

/* ── Controls ─────────────────────────────────────────────────────────── */

function FieldHead({ label, value, hint, htmlFor }) {
  const content = (
    <>
      <span className="md-field__label">{label}</span>
      {value !== undefined ? <span className="md-field__value md-num">{value}</span> : null}
      {hint ? <span className="md-field__hint">{hint}</span> : null}
    </>
  );
  if (htmlFor) {
    return (
      <label className="md-field__head" htmlFor={htmlFor}>
        {content}
      </label>
    );
  }
  return <div className="md-field__head">{content}</div>;
}

function Segmented({ label, value, options, onChange, hint, disabled }) {
  return (
    <div className="md-field md-field--inline">
      <FieldHead label={label} hint={hint} />
      <div className="md-seg" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            className={`md-seg__btn${value === option.value ? " is-active" : ""}`}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            disabled={disabled}
            title={option.title || option.label}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SliderField({ label, value, min, max, step, onChange, format, hint, disabled }) {
  const id = useId();
  const range = Number(max) - Number(min);
  const fill = clamp(((Number(value) - Number(min)) / (range > 0 ? range : 1)) * 100, 0, 100);
  return (
    <div className="md-field md-field--inline">
      <FieldHead label={label} value={format ? format(value) : value} hint={hint} htmlFor={id} />
      <input
        id={id}
        type="range"
        className="md-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={{ "--md-p": `${fill}%` }}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={label}
      />
    </div>
  );
}

function ToggleField({ label, value, onChange, hint, disabled }) {
  return (
    <div className="md-field md-field--inline">
      <FieldHead label={label} hint={hint} />
      <button
        type="button"
        role="switch"
        aria-checked={Boolean(value)}
        aria-label={label}
        className={`md-switch${value ? " is-on" : ""}`}
        onClick={() => onChange(!value)}
        disabled={disabled}
      >
        <span className="md-switch__track">
          <span className="md-switch__knob" />
        </span>
        <span className="md-switch__state">{value ? "On" : "Off"}</span>
      </button>
    </div>
  );
}

function SelectField({ label, value, options, onChange, hint }) {
  const id = useId();
  return (
    <div className="md-field md-field--inline">
      <FieldHead label={label} hint={hint} htmlFor={id} />
      <div className="md-select-wrap">
        <select id={id} className="md-select" value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => (
            <option key={String(option.value)} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon name="chevron-down" size={14} className="md-select__chev" />
      </div>
    </div>
  );
}

function TimeField({ value, onChange }) {
  const id = useId();
  const hours = clamp(finite(value, 17.4), 0, 24);
  const phase = hours < 5 ? "Night" : hours < 7.5 ? "Dawn" : hours < 17 ? "Day" : hours < 19.5 ? "Dusk" : "Night";
  return (
    <div className="md-field md-field--wide">
      <FieldHead label="Time of day" value={`${formatHours(hours)} · ${phase}`} htmlFor={id} />
      <div className="md-timebar" style={{ "--tod": `${(hours / 24) * 100}%` }}>
        <span className="md-timebar__track" aria-hidden="true" />
        <span className="md-timebar__rise" aria-hidden="true">
          <Icon name="sun" size={11} />
        </span>
        <span className="md-timebar__set" aria-hidden="true">
          <Icon name="moon" size={11} />
        </span>
        <input
          id={id}
          type="range"
          className="md-slider md-slider--time"
          min="0"
          max="24"
          step="0.25"
          value={hours}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-label="Time of day in hours"
        />
      </div>
      <div className="md-timebar__scale" aria-hidden="true">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>24</span>
      </div>
      <div className="md-tod-presets" role="group" aria-label="Lighting presets">
        {TIME_PRESETS.map((preset) => {
          const active = Math.abs(hours - preset.hours) < 0.6;
          return (
            <button
              key={preset.id}
              type="button"
              className={`md-tod-preset${active ? " is-active" : ""}`}
              aria-pressed={active}
              onClick={() => onChange(preset.hours)}
            >
              <Icon name={preset.icon} size={12} />
              {preset.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Group({ title, icon, description, children }) {
  return (
    <section className="md-settings__group">
      <header className="md-settings__group-head">
        <span className="md-settings__group-icon">
          <Icon name={icon} size={16} />
        </span>
        <div className="md-settings__group-copy">
          <h3>{title}</h3>
          {description ? <p>{description}</p> : null}
        </div>
      </header>
      <div className="md-settings__rows">{children}</div>
    </section>
  );
}

/* ── Panel ────────────────────────────────────────────────────────────── */

export default function SettingsPanel({ hud, actions, onClose }) {
  const settings = hud?.settings ?? {};
  const set = (key, value) => actions?.setSetting?.(key, value);
  const value = (key) => pick(settings, key);
  const closable = typeof onClose === "function";

  return (
    <section className="md-panel md-settings" aria-label="Settings">
      <header className="md-panel__head">
        <div className="md-panel__title">
          <span className="md-panel__icon">
            <Icon name="settings" size={16} />
          </span>
          <div>
            <h2>Settings</h2>
            <p className="md-panel__sub">Driver preferences · changes apply instantly</p>
          </div>
        </div>
        {closable ? (
          <button type="button" className="md-iconbtn" onClick={onClose} aria-label="Close settings" title="Close">
            <Icon name="close" size={16} />
          </button>
        ) : null}
      </header>

      <div className="md-panel__body md-settings__body">
        <div className="md-settings__grid">
          <Group title="Driving" icon="steering" description="Transmission, electronic aids and traffic volume.">
            <Segmented
              label="Gearbox"
              value={value("gearbox")}
              options={[
                { value: "auto", label: "Automatic" },
                { value: "manual", label: "Manual" },
              ]}
              onChange={(next) => set("gearbox", next)}
              hint="Manual uses the clutch and shift keys"
            />
            <Segmented
              label="Assists"
              value={value("assists")}
              options={ASSIST_OPTIONS}
              onChange={(next) => set("assists", next)}
              hint="Traction, stability and steering help"
            />
            <SliderField
              label="Traffic density"
              value={clamp(finite(value("traffic"), 0.6), 0, 1)}
              min="0"
              max="1"
              step="0.05"
              onChange={(next) => set("traffic", next)}
              format={(v) => `${Math.round(v * 100)}%`}
              hint="Light commuter flow → rush hour"
            />
            <ToggleField
              label="Autopilot"
              value={Boolean(value("autopilot"))}
              onChange={(next) => set("autopilot", next)}
              hint="Holds a lane, follows traffic and overtakes on the left (U)"
            />
          </Group>

          <Group title="Display & performance" icon="monitor" description="Rendering cost, field of view and HUD comfort.">
            <Segmented
              label="Graphics quality"
              value={value("quality")}
              options={QUALITY_OPTIONS}
              onChange={(next) => set("quality", next)}
            />
            <SliderField
              label="Field of view"
              value={clamp(finite(value("fov"), 60), 50, 90)}
              min="50"
              max="90"
              step="1"
              onChange={(next) => set("fov", next)}
              format={(v) => `${Math.round(v)}°`}
              hint="Wider view, stronger speed sensation"
            />
            <ToggleField
              label="Mirrors"
              value={Boolean(value("mirrors"))}
              onChange={(next) => set("mirrors", next)}
              hint="Render rear-view and wing mirrors"
            />
            <Segmented
              label="Mirror quality"
              value={value("mirrorQuality")}
              options={QUALITY_OPTIONS}
              onChange={(next) => set("mirrorQuality", next)}
              disabled={!value("mirrors")}
            />
            <SliderField
              label="HUD scale"
              value={clamp(finite(value("hudScale"), 1), 0.8, 1.3)}
              min="0.8"
              max="1.3"
              step="0.05"
              onChange={(next) => set("hudScale", next)}
              format={(v) => `${Math.round(v * 100)}%`}
              hint="Scales the instrument cluster and rails"
            />
            <ToggleField
              label="Camera shake"
              value={Boolean(value("cameraShake"))}
              onChange={(next) => set("cameraShake", next)}
              hint="Turn off for motion sensitivity"
            />
          </Group>

          <Group title="Units & accessibility" icon="eye" description="Readouts, colour palette and on-screen help.">
            <Segmented
              label="Units"
              value={value("units")}
              options={[
                { value: "metric", label: "km/h · km · L" },
                { value: "imperial", label: "mph · mi · gal" },
              ]}
              onChange={(next) => set("units", next)}
            />
            <SelectField
              label="Colour-blind palette"
              value={value("colorblind")}
              options={COLORBLIND_OPTIONS}
              onChange={(next) => set("colorblind", next)}
              hint="Swaps HUD warning colours"
            />
            <ToggleField
              label="Controls card"
              value={Boolean(value("showControls"))}
              onChange={(next) => set("showControls", next)}
              hint="Show key bindings during the drive"
            />
          </Group>

          <Group title="Environment" icon="sun" description="Weather and time of day for the next session.">
            <SelectField
              label="Weather"
              value={value("weather")}
              options={WEATHER_OPTIONS}
              onChange={(next) => set("weather", next)}
            />
            <TimeField value={value("timeOfDay")} onChange={(next) => set("timeOfDay", next)} />
          </Group>

          <Group title="Audio" icon="volume" description="Engine, tyre and ambience levels.">
            <SliderField
              label="Master volume"
              value={clamp(finite(value("volume"), 0.7), 0, 1)}
              min="0"
              max="1"
              step="0.01"
              onChange={(next) => set("volume", next)}
              format={(v) => `${Math.round(v * 100)}%`}
            />
          </Group>
        </div>

        <footer className="md-settings__foot">
          <span className="md-settings__note">
            <Icon name="info" size={13} />
            Preferences are saved to your driver profile.
          </span>
          {closable ? (
            <button type="button" className="md-btn md-btn--ghost md-btn--sm" onClick={onClose}>
              Done
            </button>
          ) : null}
        </footer>
      </div>
    </section>
  );
}
