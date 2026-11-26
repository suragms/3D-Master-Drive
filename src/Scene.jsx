import React, { useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import Environment from "./scene/Environment.jsx";
import RoadChunks from "./scene/RoadChunks.jsx";
import RoadProps from "./scene/RoadProps.jsx";
import PlayerCar from "./scene/PlayerCar.jsx";
import TrafficCars from "./scene/TrafficCars.jsx";
import CameraRig from "./scene/CameraRig.jsx";
import MirrorSystem from "./scene/MirrorSystem.jsx";

function SimLoop({ engine }) {
  // Negative priority guarantees this runs before every renderer callback,
  // without disabling R3F's automatic final render.
  useFrame((_, delta) => engine.update(delta), -1);
  return null;
}

function Scene({ engine }) {
  if (!engine) return null;

  useEffect(() => {
    document.body.classList.add("md-driving");
    return () => document.body.classList.remove("md-driving");
  }, []);

  return (
    <div className="canvas-container">
      <Canvas
        shadows="basic"
        dpr={[1, 1.75]}
        camera={{ position: [0, 6, -14], fov: 60, near: 0.15, far: 2200 }}
        gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
        }}
      >
        <SimLoop engine={engine} />
        <Environment engine={engine} />
        <RoadChunks engine={engine} />
        <RoadProps engine={engine} />
        <PlayerCar engine={engine} />
        <TrafficCars engine={engine} />
        <CameraRig engine={engine} />
        <MirrorSystem engine={engine} />
      </Canvas>
    </div>
  );
}

export default React.memo(Scene);
