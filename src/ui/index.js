/**
 * MasterDrive 3D — UI barrel.
 *
 * The engine/App layer imports every screen from here. Each screen is a pure
 * function of the frozen HUD snapshot plus the stable actions object.
 */
export { default as Dashboard } from "./Dashboard.jsx";
export { default as DriveControls } from "./DriveControls.jsx";
export { default as StartScreen } from "./StartScreen.jsx";
export { default as Showroom } from "./Showroom.jsx";
export { default as PauseMenu } from "./PauseMenu.jsx";
export { default as SettingsPanel } from "./SettingsPanel.jsx";
export { default as GaragePanel } from "./GaragePanel.jsx";
export { default as ResultsScreen } from "./ResultsScreen.jsx";

/* Shared primitives, exported for reuse by the app shell. */
export { default as Icon, ICONS } from "./icons.jsx";
