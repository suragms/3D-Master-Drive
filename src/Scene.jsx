import React, { useRef, useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import Car from "./components/Car.jsx";
import World from "./components/World.jsx";
import CameraManager, { CAMERA_MODES } from "./components/CameraManager.jsx";

export default function Scene({ cameraMode, setCameraMode, onTelemetryUpdate }) {
  const carRef = useRef();

  // Listen for 'C' key globally to cycle camera modes
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.code === "KeyC") {
        setCameraMode((prevMode) => {
          const currentIndex = CAMERA_MODES.findIndex((m) => m.id === prevMode);
          const nextIndex = (currentIndex + 1) % CAMERA_MODES.length;
          return CAMERA_MODES[nextIndex].id;
        });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setCameraMode]);

  return (
    <div className="canvas-container">
      <Canvas
        shadows
        camera={{ position: [0, 4, -8], fov: 60, near: 0.1, far: 500 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <World />
        <Car carRef={carRef} onTelemetryUpdate={onTelemetryUpdate} />
        <CameraManager cameraMode={cameraMode} carRef={carRef} />
      </Canvas>
    </div>
  );
}
