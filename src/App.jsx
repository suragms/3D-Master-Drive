import React, { useState, useCallback } from "react";
import Scene from "./Scene.jsx";
import Dashboard from "./components/Dashboard.jsx";
import "./index.css";

export default function App() {
  const [cameraMode, setCameraMode] = useState("chase");
  const [telemetry, setTelemetry] = useState({
    speed: 0,
    rpm: 800,
    gear: "P",
    isBraking: false,
  });
  const [adasState, setAdasState] = useState({
    acc: false,
    lka: true,
    bsm: true,
  });

  const handleTelemetry = useCallback((data) => {
    setTelemetry({
      speed: data.speed,
      rpm: data.rpm,
      gear: data.gear,
      isBraking: data.isBraking,
    });
  }, []);

  return (
    <div className="game-root">
      <Scene
        cameraMode={cameraMode}
        setCameraMode={setCameraMode}
        onTelemetryUpdate={handleTelemetry}
      />
      <Dashboard
        telemetry={telemetry}
        cameraMode={cameraMode}
        setCameraMode={setCameraMode}
        adasState={adasState}
        setAdasState={setAdasState}
      />
    </div>
  );
}
