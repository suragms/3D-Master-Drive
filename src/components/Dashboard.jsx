import React from "react";
import { CAMERA_MODES } from "./CameraManager.jsx";

export default function Dashboard({
  telemetry = { speed: 0, rpm: 800, gear: "P", isBraking: false },
  cameraMode,
  setCameraMode,
  adasState = { acc: false, lka: true, bsm: true },
  setAdasState,
}) {
  const toggleAdas = (key) => {
    if (setAdasState) {
      setAdasState((prev) => ({ ...prev, [key]: !prev[key] }));
    }
  };

  return (
    <div className="dashboard-overlay">
      {/* Top Bar: Title & Camera Switcher */}
      <header className="dash-header">
        <div className="dash-brand">
          <span className="brand-badge">SIM</span>
          <span className="brand-title">3D MASTER DRIVE</span>
        </div>

        {/* Camera Selector Pills */}
        <div className="camera-selector">
          <span className="cam-label">CAM [C]:</span>
          {CAMERA_MODES.map((cam) => (
            <button
              key={cam.id}
              className={`cam-btn ${cameraMode === cam.id ? "active" : ""}`}
              onClick={() => setCameraMode(cam.id)}
            >
              {cam.id.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      {/* ADAS Status Indicator Strip */}
      <div className="adas-bar">
        <button
          className={`adas-badge ${adasState.acc ? "on" : "off"}`}
          onClick={() => toggleAdas("acc")}
          title="Adaptive Cruise Control"
        >
          <span className="adas-icon">⚡</span>
          <span>ACC {adasState.acc ? "ACTIVE" : "STANDBY"}</span>
        </button>

        <button
          className={`adas-badge ${adasState.lka ? "on" : "off"}`}
          onClick={() => toggleAdas("lka")}
          title="Lane Keep Assist"
        >
          <span className="adas-icon">🛣️</span>
          <span>LKA {adasState.lka ? "ON" : "OFF"}</span>
        </button>

        <button
          className={`adas-badge ${adasState.bsm ? "on" : "off"}`}
          onClick={() => toggleAdas("bsm")}
          title="Blind Spot Monitoring"
        >
          <span className="adas-icon">📡</span>
          <span>BSM {adasState.bsm ? "READY" : "OFF"}</span>
        </button>
      </div>

      {/* Bottom Center: Speedometer & Gauge Cluster */}
      <div className="telemetry-cluster">
        {/* Gear Box */}
        <div className="gear-selector">
          {["P", "R", "N", "D"].map((g) => (
            <div
              key={g}
              className={`gear-pill ${telemetry.gear === g ? "active" : ""}`}
            >
              {g}
            </div>
          ))}
        </div>

        {/* Speedometer Readout */}
        <div className="speedometer">
          <div className="speed-number">
            {telemetry.speed}
            <span className="speed-unit">KM/H</span>
          </div>
          <div className="rpm-bar-container">
            <div
              className="rpm-bar"
              style={{
                width: `${Math.min(100, (telemetry.rpm / 7500) * 100)}%`,
                backgroundColor: telemetry.rpm > 6500 ? "#ef4444" : "#38bdf8",
              }}
            />
          </div>
          <div className="rpm-readout">{telemetry.rpm} RPM</div>
        </div>

        {/* Brake Alert Indicator */}
        <div className={`brake-indicator ${telemetry.isBraking ? "active" : ""}`}>
          {telemetry.isBraking ? "BRAKE" : ""}
        </div>
      </div>

      {/* Bottom Right: Controls Help Panel */}
      <div className="controls-card">
        <div className="controls-title">CONTROLS</div>
        <div className="controls-grid">
          <span className="key-pill">W / ↑</span>
          <span>Throttle</span>

          <span className="key-pill">S / ↓</span>
          <span>Brake / Reverse</span>

          <span className="key-pill">A / D</span>
          <span>Steer Left / Right</span>

          <span className="key-pill">Space</span>
          <span>Handbrake</span>

          <span className="key-pill">C</span>
          <span>Cycle Camera</span>

          <span className="key-pill">R</span>
          <span>Reset Vehicle</span>
        </div>
      </div>
    </div>
  );
}
