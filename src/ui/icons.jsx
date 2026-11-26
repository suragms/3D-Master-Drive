/**
 * MasterDrive 3D — inline SVG icon set.
 *
 * No external icon font, no images: every glyph is a couple of paths on a
 * 24×24 grid, drawn with `currentColor` so it picks up the HUD palette.
 * Unknown names fall back to a neutral dot, which keeps the UI resilient when
 * the engine emits an icon id we have never seen.
 */

const ICONS = {
  /* ── transport / controls ─────────────────────────────────────────── */
  pause: (
    <>
      <rect x="6.6" y="4.8" width="3.6" height="14.4" rx="1.2" fill="currentColor" />
      <rect x="13.8" y="4.8" width="3.6" height="14.4" rx="1.2" fill="currentColor" />
    </>
  ),
  play: <path d="M8 4.8v14.4L19.4 12z" fill="currentColor" />,
  camera: (
    <>
      <path d="M3.4 9.1h3.2l1.6-2.4h7.6l1.6 2.4h3.2v8.4a1.8 1.8 0 0 1-1.8 1.8H5.2a1.8 1.8 0 0 1-1.8-1.8z" />
      <circle cx="12" cy="13.1" r="3.2" />
      <path d="M8.4 4.2h7.2" />
    </>
  ),
  headlight: (
    <>
      <path d="M4 8h6.2a4 4 0 0 1 0 8H4z" />
      <path d="M7.2 10.4v3.2" />
      <path d="M15.4 7.4 17.6 5.2M15.4 16.6l2.2 2.2M17 12h3.2" />
    </>
  ),
  highbeam: (
    <>
      <path d="M3.4 8h6.2a4 4 0 0 1 0 8H3.4z" />
      <path d="M6.6 10.4v3.2" />
      <path d="M13.6 8h6.6M13.6 12h7.4M13.6 16h6.6" />
    </>
  ),
  horn: (
    <>
      <path d="M4 9.8v4.4a1 1 0 0 0 1 1h2.3l4.2 3.2V5.6L7.3 8.8H5a1 1 0 0 0-1 1z" />
      <path d="M15.2 9.4a3.7 3.7 0 0 1 0 5.2" />
      <path d="M17.8 6.8a7.3 7.3 0 0 1 0 10.4" />
    </>
  ),
  steering: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M3.5 12h6M14.5 12h6" />
      <path d="M12 12v8.4" />
      <circle cx="12" cy="12" r="2.3" />
    </>
  ),
  /* ── telemetry ────────────────────────────────────────────────────── */
  speed: (
    <>
      <path d="M4.2 17.6a8.6 8.6 0 1 1 15.6 0" />
      <path d="M12 17.2 15.6 11" />
      <circle cx="12" cy="18" r="1.5" fill="currentColor" stroke="none" />
    </>
  ),
  fuel: (
    <>
      <rect x="4.6" y="3.8" width="8.8" height="16.4" rx="1.6" />
      <path d="M4.6 11.6h8.8" />
      <path d="M13.4 7.8h2.4l1.8 2.2v6.2a1.6 1.6 0 0 0 3.2 0v-4.6l-1.8-2" />
    </>
  ),
  range: (
    <>
      <path d="M4 17.4a8 8 0 1 1 16 0" />
      <path d="M12 17.4 16.4 12" />
      <path d="M7.6 14.6h1.6M14.8 14.6h1.6" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13.4" r="6.6" />
      <path d="M12 10.2v3.4l2.2 1.6" />
      <path d="M9.4 3h5.2M12 3v2.6" />
    </>
  ),
  flag: (
    <>
      <path d="M6.2 21V3.6" />
      <path d="M6.2 4.4h11.4l-2.3 4.1 2.3 4.1H6.2" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v4.2a4 4 0 0 1-8 0z" />
      <path d="M8 5.2H4.8v1.6A3.2 3.2 0 0 0 8 10M16 5.2h3.2v1.6A3.2 3.2 0 0 1 16 10" />
      <path d="M12 12.4v4.2M8.4 20h7.2M10 20v-3.4h4V20" />
    </>
  ),
  tire: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.1" />
      <path d="M12 4v3.2M12 16.8V20M4 12h3.2M16.8 12H20" />
    </>
  ),
  damage: (
    <>
      <path d="M12 3.4 5 6v5.4c0 4.3 3 7.3 7 8.6 4-1.3 7-4.3 7-8.6V6z" />
      <path d="M12 8v4.6" />
      <circle cx="12" cy="16" r=".95" fill="currentColor" stroke="none" />
    </>
  ),
  gauge: (
    <>
      <path d="M4.4 16.4a8 8 0 1 1 15.2 0" />
      <path d="M12 13.6 15 10" />
      <path d="M7 12h1.4M15.6 12H17M12 6.4V8" />
    </>
  ),
  /* ── ADAS ─────────────────────────────────────────────────────────── */
  lane: (
    <>
      <path d="M6.4 21 9 3M17.6 21 15 3" />
      <path d="M12 13v6.4" />
      <circle cx="12" cy="17" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  blindspot: (
    <>
      <path d="M5 12.4h1.8l1.2-2h8l1.2 2H19v3.2a1.6 1.6 0 0 1-1.6 1.6H6.6A1.6 1.6 0 0 1 5 15.6z" />
      <circle cx="8.4" cy="17" r="1.4" />
      <circle cx="15.6" cy="17" r="1.4" />
      <path d="M3 9.4 1.8 7.6M21 9.4l1.2-1.8" />
    </>
  ),
  sign: (
    <>
      <circle cx="12" cy="10.8" r="6.4" />
      <path d="M12 17.2V21" />
      <path d="M9.4 10.8h5.2" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3.8 3 20.2h18z" />
      <path d="M12 9.4v4.4" />
      <circle cx="12" cy="16.8" r=".95" fill="currentColor" stroke="none" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 11v5.4" />
      <circle cx="12" cy="8.1" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  disc: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 4v2.6M12 17.4V20M4 12h2.6M17.4 12H20" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.4 5 6v5.4c0 4.3 3 7.3 7 8.6 4-1.3 7-4.3 7-8.6V6z" />
      <path d="m8.8 12 2.2 2.2 4.2-4.4" />
    </>
  ),
  road: (
    <>
      <path d="M8.6 21 10.8 3M15.4 21 13.2 3" />
      <path d="M12 6.4v2.6M12 12v3.2M12 18.4v2.2" />
    </>
  ),
  offroad: (
    <>
      <path d="M3 18.4h18" />
      <path d="m4.4 18.4 4.2-8.6 3 5 3.2-7.4 5.2 11" />
    </>
  ),
  /* ── environment ──────────────────────────────────────────────────── */
  sun: (
    <>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.6v2M12 19.4v2M2.6 12h2M19.4 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" />
    </>
  ),
  moon: <path d="M20 14.8A8.4 8.4 0 0 1 9.2 4a8.5 8.5 0 1 0 10.8 10.8z" />,
  rain: (
    <>
      <path d="M7 15.2a4 4 0 0 1 .7-7.9A5 5 0 0 1 17 8.2a3.5 3.5 0 0 1 .6 7" />
      <path d="M8.2 17.6 7.2 20.4M12.2 17.6l-1 2.8M16.2 17.6l-1 2.8" />
    </>
  ),
  storm: (
    <>
      <path d="M7 14.4a4 4 0 0 1 .7-7.9A5 5 0 0 1 17 7.4a3.5 3.5 0 0 1 .6 7" />
      <path d="m13 13-3 4.4h3.2L11.6 21" />
    </>
  ),
  fog: (
    <>
      <path d="M7 12.4a4 4 0 0 1 .7-7.9A5 5 0 0 1 17 5.4a3.5 3.5 0 0 1 .6 7" />
      <path d="M4.4 15.4h15.2M6 18h12M4.6 20.6h14.2" />
    </>
  ),
  snow: (
    <>
      <path d="M7 11.4a4 4 0 0 1 .7-7.9A5 5 0 0 1 17 4.4a3.5 3.5 0 0 1 .6 7" />
      <path d="M7.4 16.6h.1M12 15.4v4.8M9.9 16.6l4.2 2.4M14.1 16.6l-4.2 2.4M16.6 16.6h.1" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 7.4V12l3.2 2" />
    </>
  ),
  /* ── arrows / navigation ──────────────────────────────────────────── */
  "turn-left": <path d="M16.4 5.6 7.2 12l9.2 6.4z" fill="currentColor" stroke="none" />,
  "turn-right": <path d="M7.6 5.6 16.8 12l-9.2 6.4z" fill="currentColor" stroke="none" />,
  "chevron-left": <path d="M14.6 5.4 8 12l6.6 6.6" />,
  "chevron-right": <path d="M9.4 5.4 16 12l-6.6 6.6" />,
  "chevron-up": <path d="M5.4 14.6 12 8l6.6 6.6" />,
  "chevron-down": <path d="M5.4 9.4 12 16l6.6-6.6" />,
  "arrow-left": <path d="M20 12H4M10 6l-6 6 6 6" />,
  "arrow-right": <path d="M4 12h16M14 6l6 6-6 6" />,
  "arrow-up": <path d="M12 20V4M6 10l6-6 6 6" />,
  "arrow-down": <path d="M12 4v16M6 14l6 6 6-6" />,
  check: <path d="m5 12.6 4.8 4.8L19 6.6" />,
  /* ── interface ────────────────────────────────────────────────────── */
  close: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  refresh: (
    <>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M20 4v5h-5" />
    </>
  ),
  home: (
    <>
      <path d="M4 11 12 4l8 7" />
      <path d="M6 9.8V20h12V9.8" />
      <path d="M10 20v-5.2h4V20" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h9M18.6 7H20M4 12h3.4M13 12h7M4 17h11M20 17h0" />
      <circle cx="15.6" cy="7" r="2.1" />
      <circle cx="10.2" cy="12" r="2.1" />
      <circle cx="17.4" cy="17" r="2.1" />
    </>
  ),
  garage: (
    <>
      <path d="M4.4 14.6 6 9.4a2.2 2.2 0 0 1 2.1-1.6h7.8A2.2 2.2 0 0 1 18 9.4l1.6 5.2" />
      <path d="M3.2 14.6h17.6v3.6h-2.4M5.6 18.2H3.2z" />
      <circle cx="7.2" cy="18.2" r="1.7" />
      <circle cx="16.8" cy="18.2" r="1.7" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M9.6 9.4a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.3 1-1.3 1.9" />
      <circle cx="12" cy="16.8" r=".95" fill="currentColor" stroke="none" />
    </>
  ),
  volume: (
    <>
      <path d="M4 9.8v4.4a1 1 0 0 0 1 1h2.3l4.2 3.2V5.6L7.3 8.8H5a1 1 0 0 0-1 1z" />
      <path d="M15.2 9.4a3.7 3.7 0 0 1 0 5.2M17.8 6.8a7.3 7.3 0 0 1 0 10.4" />
    </>
  ),
  monitor: (
    <>
      <rect x="3" y="4.6" width="18" height="11.4" rx="2" />
      <path d="M9 20h6M12 16v4" />
    </>
  ),
  mirror: (
    <>
      <rect x="3" y="5.6" width="18" height="7.6" rx="2.2" />
      <path d="M12 13.2v4.4M8.6 19.6h6.8" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.4l3.8 2.2v4.8L12 16.6l-3.8-2.2V9.6z" />
    </>
  ),
  bolt: <path d="M13.6 3 5.4 13.6h5L10 21l8.4-10.8h-5z" />,
  star: <path d="m12 3.4 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.5l5.8-.8z" />,
  lock: (
    <>
      <rect x="4.8" y="10" width="14.4" height="10" rx="2.2" />
      <path d="M8.4 10V7.8a3.6 3.6 0 0 1 7.2 0V10" />
    </>
  ),
  car: (
    <>
      <path d="M3.2 15.2 4.8 10a2.6 2.6 0 0 1 2.5-1.8h9.4a2.6 2.6 0 0 1 2.5 1.8l1.6 5.2" />
      <path d="M2.8 15.2h18.4v3.4h-2.6M5.4 18.6H2.8z" />
      <circle cx="7" cy="18.6" r="1.6" />
      <circle cx="17" cy="18.6" r="1.6" />
      <path d="M6.6 12.4h10.8" />
    </>
  ),
  paint: <path d="M12 3.4c3.1 4.1 5.6 6.6 5.6 9.3a5.6 5.6 0 1 1-11.2 0C6.4 10 8.9 7.5 12 3.4z" />,
  eye: (
    <>
      <path d="M2.8 12S6.5 6.4 12 6.4 21.2 12 21.2 12 17.5 17.6 12 17.6 2.8 12 2.8 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  wrench: (
    <>
      <path d="M15.2 4.4a4.2 4.2 0 0 0 5.1 5.1l-9.6 9.6a2.9 2.9 0 0 1-4.1-4.1z" />
      <path d="M6.2 17.2h.1" />
    </>
  ),
  rim: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M12 4v5.6M12 14.4V20M4 12h5.6M14.4 12H20" />
    </>
  ),
  spoiler: (
    <>
      <path d="M3.4 8.4h17.2l-2 3.2H5.4z" />
      <path d="M6.4 11.6V16M17.6 11.6V16" />
    </>
  ),
  glow: (
    <>
      <path d="M12 2.8v4.4M12 16.8v4.4M2.8 12h4.4M16.8 12h4.4" />
      <path d="m5.6 5.6 2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" />
    </>
  ),
  tint: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M4 14.6 17.4 5M6.6 19 20 9.4" />
    </>
  ),
  dot: <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />,
};

/**
 * Render an icon by name.
 * @param {{ name: string, size?: number, className?: string, title?: string }} props
 */
export default function Icon({ name, size = 18, className = "", title }) {
  const glyph = ICONS[name] || ICONS.dot;
  return (
    <svg
      className={`md-icon${className ? ` ${className}` : ""}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {glyph}
    </svg>
  );
}

export { ICONS };
