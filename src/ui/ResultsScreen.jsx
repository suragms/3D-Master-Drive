/**
 * MasterDrive 3D — post-run results.
 *
 * The engine only exposes the finished snapshot, so the grade and the reward
 * payout are derived here with a documented heuristic (score efficiency and
 * penalties, or gates versus target for Time Attack). Nothing is invented in
 * the snapshot itself — every number below is computed from contract fields.
 */
import Icon from "./icons.jsx";
import "./ui.css";

const KMH_TO_MPH = 0.621371;

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const finite = (value, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const frac = (value) => clamp(finite(value), 0, 1);
const isNum = (value) => typeof value === "number" && Number.isFinite(value);

function formatInt(value) {
  return Math.round(finite(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function formatClock(seconds) {
  const total = Math.max(0, Math.floor(finite(seconds)));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * S/A/B/C/D from a 0–4 score.
 *  - Time Attack: gates reached vs. target, with a small bonus for a clean run.
 *  - Endless modes: score points per kilometre, penalised for penalties/repairs.
 */
function computeGrade(hud) {
  const mode = hud?.mode ?? {};
  const score = hud?.score ?? {};
  const distance = hud?.distance ?? {};
  const chassis = hud?.chassis ?? {};

  const km = Math.max(0.15, finite(distance.sessionKm, finite(distance.tripKm)));
  const total = Math.max(0, finite(score.total));
  const penalty = Math.max(0, finite(score.penalty));
  const penaltyShare = penalty / Math.max(1, total + penalty);
  const damage = frac(chassis.damage);

  let points = 0;
  if (mode.id === "sprint") {
    const target = isNum(mode.gatesTarget) ? Math.max(1, mode.gatesTarget) : null;
    const ratio = target ? clamp(finite(mode.gates) / target, 0, 1.5) : clamp(finite(mode.gates) / 12, 0, 1.5);
    points = ratio >= 1 ? 4 : ratio >= 0.8 ? 3 : ratio >= 0.6 ? 2 : ratio >= 0.35 ? 1 : 0;
  } else {
    const efficiency = total / km;
    points = efficiency >= 600 ? 4 : efficiency >= 350 ? 3 : efficiency >= 180 ? 2 : efficiency >= 80 ? 1 : 0;
    if (mode.id === "economy" && km >= 8 && penaltyShare < 0.05 && points < 4) points += 1;
  }

  if (penaltyShare > 0.35) points -= 2;
  else if (penaltyShare > 0.15) points -= 1;
  if (damage > 0.5) points -= 1;

  const grades = ["D", "C", "B", "A", "S"];
  return grades[clamp(points, 0, 4)];
}

function gradeCopy(grade, modeId) {
  if (grade === "S") return "Flawless. The kind of run the telemetry engineers frame.";
  if (grade === "A") return "Excellent — quick, clean and under control.";
  if (grade === "B") return "Solid run. A little more smoothness finds the next tenth.";
  if (grade === "C") return modeId === "sprint" ? "Gates left on the table. Brake later, power earlier." : "Clean enough to bank. Watch the penalties next time.";
  return "Rough one. Short-shift, look further ahead and keep the paint clean.";
}

function GradeBadge({ grade, score }) {
  return (
    <div className={`md-grade md-grade--${grade.toLowerCase()}`} role="img" aria-label={`Grade ${grade}`}>
      <svg className="md-grade__svg" viewBox="0 0 120 120" aria-hidden="true">
        <circle className="md-grade__ring-bg" cx="60" cy="60" r="52" />
        <circle className="md-grade__ring" cx="60" cy="60" r="52" pathLength="100" />
      </svg>
      <span className="md-grade__letter">{grade}</span>
      <span className="md-grade__caption md-num">{formatInt(score)} PTS</span>
    </div>
  );
}

function ResultTile({ label, value, unit, tone = "neutral", sub }) {
  return (
    <div className={`md-result-tile md-result-tile--${tone}`}>
      <span className="md-eyebrow">{label}</span>
      <span className="md-result-tile__value md-num">
        {value}
        {unit ? <em>{unit}</em> : null}
      </span>
      {sub ? <span className="md-result-tile__sub">{sub}</span> : null}
    </div>
  );
}

export default function ResultsScreen({ hud, actions }) {
  const snapshot = hud && typeof hud === "object" ? hud : {};
  const api = actions && typeof actions === "object" ? actions : {};
  const mode = snapshot.mode ?? {};
  const score = snapshot.score ?? {};
  const distance = snapshot.distance ?? {};
  const chassis = snapshot.chassis ?? {};
  const fuel = snapshot.fuel ?? {};
  const settings = snapshot.settings ?? {};
  const profile = snapshot.profile ?? {};

  const units = settings.units === "imperial" ? "imperial" : "metric";
  const factor = units === "imperial" ? KMH_TO_MPH : 1;
  const unitLabel = units === "imperial" ? "mi" : "km";
  const colorblind = ["protanopia", "deuteranopia", "tritanopia"].includes(settings.colorblind) ? settings.colorblind : "none";

  const km = Math.max(0, finite(distance.sessionKm, finite(distance.tripKm)));
  const elapsed = Math.max(0, finite(mode.elapsed));
  const total = Math.max(0, finite(score.total));
  const penalty = Math.max(0, finite(score.penalty));
  const gates = Math.max(0, finite(mode.gates));
  const gatesTarget = isNum(mode.gatesTarget) ? Math.max(1, mode.gatesTarget) : null;
  const damage = frac(chassis.damage);
  const fuelLeft = frac(fuel.pct);
  const wearValues = ["fl", "fr", "rl", "rr"].map((key) => frac(chassis.tireWear?.[key]));
  const tyreWear = wearValues.reduce((sum, value) => sum + value, 0) / wearValues.length;
  const avgSpeed = elapsed > 1 ? (km / (elapsed / 3600)) * factor : 0;

  const grade = computeGrade(snapshot);
  const isSprint = mode.id === "sprint";
  const headlineValue = isSprint ? (gatesTarget ? `${gates}/${gatesTarget}` : `${gates}`) : ((km * factor).toFixed(2));
  const headlineUnit = isSprint ? "gates" : unitLabel;
  const headlineLabel = isSprint ? "Checkpoints cleared" : "Distance driven";
  const headlineSub = isSprint
    ? `${formatClock(elapsed)} on the clock · ${formatInt(total)} points`
    : `${formatClock(elapsed)} driving time · ${formatInt(gates)} gates`;

  // Rewards are a deterministic function of the run, shown as "earned".
  const creditsEarned = Math.max(0, Math.round(total * 0.35 + gates * 15 - penalty * 1.5));
  const xpEarned = Math.max(0, Math.round(total * 0.2 + gates * 5 - penalty));
  const bestEconomy = finite(profile.bestEconomy);
  const economyBest =
    bestEconomy > 0
      ? units === "imperial"
        ? `${(235.215 / bestEconomy).toFixed(1)} mpg`
        : `${bestEconomy.toFixed(1)} L/100 km`
      : "–";
  const bestLine = isSprint
    ? `Personal best · ${Math.max(0, Math.round(finite(profile.bestSprint)))} gates`
    : mode.id === "economy"
      ? `Personal best · ${economyBest}`
      : `Personal best · ${(Math.max(0, finite(profile.bestCruiseKm)) * factor).toFixed(1)} ${unitLabel}`;

  const breakdown = [
    { label: "Distance", value: finite(score.distance), tone: "accent" },
    { label: "Safe driving", value: finite(score.safe), tone: "ok" },
    { label: "Near misses", value: finite(score.nearMiss), tone: "warn" },
    { label: "Penalties", value: -penalty, tone: penalty > 0 ? "danger" : "muted" },
  ];

  return (
    <div className="md-ui md-screen md-results" data-cb={colorblind}>
      <div className="md-screen__backdrop" aria-hidden="true" />
      <div className="md-results__panel md-panel" role="dialog" aria-modal="true" aria-labelledby="md-results-title">
        <header className="md-results__head">
          <div className="md-results__head-copy">
            <span className="md-eyebrow">
              <Icon name="flag" size={12} /> Run complete
            </span>
            <h2 id="md-results-title">{mode.name || "Free Cruise"}</h2>
            <p>{gradeCopy(grade, mode.id)}</p>
          </div>
          <span className="md-results__best">
            <Icon name="star" size={13} />
            {bestLine}
          </span>
        </header>

        <div className="md-results__hero">
          <div className="md-results__headline">
            <span className="md-eyebrow">{headlineLabel}</span>
            <strong className="md-results__number md-num">
              {headlineValue}
              <em>{headlineUnit}</em>
            </strong>
            <span className="md-results__sub">{headlineSub}</span>
            <div className="md-results__rewards">
              <span className="md-reward">
                <Icon name="coin" size={15} />
                <b className="md-num">+{formatInt(creditsEarned)}</b>
                <em>credits</em>
              </span>
              <span className="md-reward">
                <Icon name="bolt" size={15} />
                <b className="md-num">+{formatInt(xpEarned)}</b>
                <em>XP</em>
              </span>
            </div>
          </div>
          <GradeBadge grade={grade} score={total} />
        </div>

        <div className="md-results__stats">
          <ResultTile label="Score" value={formatInt(total)} unit="pts" tone="accent" />
          <ResultTile label="Distance" value={(km * factor).toFixed(2)} unit={unitLabel} />
          <ResultTile label="Time" value={formatClock(elapsed)} />
          <ResultTile label="Avg speed" value={Math.round(avgSpeed)} unit={units === "imperial" ? "mph" : "km/h"} />
          <ResultTile
            label="Checkpoints"
            value={gatesTarget ? `${gates}/${gatesTarget}` : gates}
            tone={gatesTarget && gates >= gatesTarget ? "ok" : "neutral"}
          />
          <ResultTile
            label="Infractions"
            value={`−${Math.round(penalty)}`}
            unit="pts"
            tone={penalty > 0 ? "danger" : "ok"}
            sub={penalty > 0 ? "score penalty" : "clean sheet"}
          />
          <ResultTile label="Tyre wear" value={`${Math.round(tyreWear * 100)}%`} tone={tyreWear > 0.7 ? "warn" : "neutral"} />
          <ResultTile label="Fuel left" value={`${Math.round(fuelLeft * 100)}%`} tone={fuelLeft < 0.15 ? "danger" : "neutral"} />
        </div>

        <div className="md-results__lower">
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
          </div>

          <div className="md-results__condition">
            <span className="md-eyebrow">Vehicle condition</span>
            <div className="md-results__condition-row">
              <span>Bodywork</span>
              <span className="md-bar md-bar--accent" aria-hidden="true">
                <span className="md-bar__fill" style={{ width: `${damage * 100}%`, background: "var(--md-danger)" }} />
              </span>
              <b className="md-num">{Math.round(damage * 100)}%</b>
            </div>
            <div className="md-results__condition-row">
              <span>Fuel</span>
              <span className="md-bar md-bar--accent" aria-hidden="true">
                <span className="md-bar__fill" style={{ width: `${fuelLeft * 100}%` }} />
              </span>
              <b className="md-num">{Math.round(fuelLeft * 100)}%</b>
            </div>
            <p className="md-results__condition-note">
              Visit the garage to refuel and repair before the next run.
            </p>
          </div>
        </div>

        <footer className="md-results__actions">
          <button type="button" className="md-btn md-btn--ghost" onClick={() => api.quitToMenu?.()}>
            <Icon name="home" size={15} />
            Back to menu
          </button>
          <button type="button" className="md-btn md-btn--primary" onClick={() => api.restart?.()}>
            <Icon name="refresh" size={15} />
            DRIVE AGAIN
          </button>
        </footer>
      </div>
    </div>
  );
}
