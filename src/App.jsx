import React, { useEffect, useMemo, useState } from "react";
import Scene from "./Scene.jsx";
import { GameEngine } from "./game/engine.js";
import { Dashboard, DriveControls, PauseMenu, ResultsScreen, Showroom, StartScreen } from "./ui/index.js";
import "./index.css";

export default function App() {
  // One engine for the whole app lifetime; it owns the simulation.
  const [engine] = useState(() => new GameEngine());
  const [hud, setHud] = useState(() => engine.hud);
  const [showroom, setShowroom] = useState(false);

  useEffect(() => {
    engine.attach();
    const unsubscribe = engine.subscribeHud(setHud);
    return () => {
      unsubscribe();
      engine.detach();
    };
  }, [engine]);

  // Stable action surface: the UI never talks to the engine directly.
  const actions = useMemo(
    () => ({
      start: (modeId) => {
        setShowroom(false);
        engine.start(modeId);
      },
      pause: () => engine.pause(),
      resume: () => engine.resume(),
      restart: () => engine.restart(),
      quitToMenu: () => {
        setShowroom(false);
        engine.quitToMenu();
      },
      setSetting: (key, value) => engine.setSetting(key, value),
      setVehicle: (id) => engine.setVehicle(id),
      openShowroom: () => setShowroom(true),
      closeShowroom: () => setShowroom(false),
      setDriveInput: (input) => engine.setDriveInput(input),
      setCamera: (modeId) => engine.setCamera(modeId),
      cycleCamera: () => engine.cycleCamera(),
      toggleAdas: (key) => engine.toggleAdas(key),
      toggleAutopilot: () => engine.toggleAutopilot(),
      cycleTimeOfDay: () => engine.cycleTimeOfDay(),
      setTimeOfDay: (presetId) => engine.setTimeOfDay(presetId),
      accGap: () => engine.accGap(),
      accSpeed: (deltaKmh) => engine.accSpeed(deltaKmh),
      toggleGearbox: () => engine.toggleGearbox(),
      setRange: (range) => engine.setRange(range),
      shiftUp: () => engine.shiftUp(),
      shiftDown: () => engine.shiftDown(),
      toggleLights: () => engine.toggleLights(),
      toggleHighBeam: () => engine.toggleHighBeam(),
      toggleIndicator: (side) => engine.toggleIndicator(side),
      toggleHazard: () => engine.toggleHazard(),
      horn: () => engine.horn(),
      refuel: () => engine.refuel(),
      repair: () => engine.repair(),
      buyItem: (id) => engine.buyItem(id),
      applyItem: (id) => engine.applyItem(id),
      dismissNotification: (id) => engine.dismissNotification(id),
    }),
    [engine]
  );

  const snapshot = hud || engine.hud;
  const view = (snapshot && snapshot.view) || {};
  const mode = (snapshot && snapshot.mode) || {};
  const finished = Boolean(mode.finished) || Boolean(view.finished);
  const paused = Boolean(mode.paused) || Boolean(view.paused);
  const inMenu = Boolean(view.menu) && !finished;
  const showroomOpen = inMenu && showroom;

  return (
    <div className="game-root">
      <Scene engine={engine} />
      {!inMenu && !finished ? <Dashboard hud={snapshot} actions={actions} /> : null}
      {!inMenu && !finished && !paused ? <DriveControls actions={actions} /> : null}
      {inMenu && !showroomOpen ? <StartScreen hud={snapshot} actions={actions} /> : null}
      {showroomOpen ? (
        <Showroom hud={snapshot} actions={actions} onClose={actions.closeShowroom} />
      ) : null}
      {paused && !inMenu && !finished ? <PauseMenu hud={snapshot} actions={actions} /> : null}
      {finished ? <ResultsScreen hud={snapshot} actions={actions} /> : null}
    </div>
  );
}
