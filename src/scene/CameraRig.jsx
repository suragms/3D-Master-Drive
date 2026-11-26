import React, { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

const carPos = new THREE.Vector3();
const desired = new THREE.Vector3();
const desiredLook = new THREE.Vector3();
const smPos = new THREE.Vector3();
const smLook = new THREE.Vector3();
const scratch = {};

function localToWorld(base, heading, x, y, z, out) {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  out.set(base.x - cos * x + sin * z, base.y + y, base.z + sin * x + cos * z);
  return out;
}

export default function CameraRig({ engine }) {
  const { camera, gl } = useThree();
  const orbit = useRef({
    azimuth: 0.7,
    elevation: 0.32,
    radius: 9,
    dragging: false,
    lastX: 0,
    lastY: 0,
    menuAz: 0,
    menuElev: 0.26,
    menuRadius: 9.6,
    // Dedicated 360 views keep their own state so switching between them
    // (or back to the free orbit) does not move the other camera.
    // Angle 0 = in front of the car looking back; PI = behind it looking forward.
    frontAz: 0,
    frontElev: 0.26,
    frontRadius: 9.5,
    rearAz: Math.PI,
    rearElev: 0.26,
    rearRadius: 9.5,
  });
  const firstFrame = useRef(true);
  const currentMode = useRef("");
  const fovRef = useRef(60);

  useEffect(() => {
    const el = gl.domElement;
    const o = orbit.current;

    const canOrbit = () => engine.camera === "orbit" || engine.mode === "menu";

    const activeOrbitKeys = () => {
      if (engine.mode === "menu") return ["menuAz", "menuElev", "menuRadius"];
      if (engine.camera === "front") return ["frontAz", "frontElev", "frontRadius"];
      if (engine.camera === "rear") return ["rearAz", "rearElev", "rearRadius"];
      return ["azimuth", "elevation", "radius"];
    };

    const onPointerDown = (e) => {
      if (!canOrbit()) return;
      o.dragging = true;
      o.lastX = e.clientX;
      o.lastY = e.clientY;
      el.style.cursor = "grabbing";
      el.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e) => {
      if (!o.dragging) return;
      const dx = e.clientX - o.lastX;
      const dy = e.clientY - o.lastY;
      o.lastX = e.clientX;
      o.lastY = e.clientY;
      const [azKey, elevKey] = activeOrbitKeys();
      o[azKey] -= dx * 0.006;
      o[elevKey] = Math.min(1.25, Math.max(0.04, o[elevKey] + dy * 0.004));
    };
    const onPointerUp = (e) => {
      o.dragging = false;
      el.style.cursor = "";
      el.releasePointerCapture?.(e.pointerId);
    };
    const onWheel = (e) => {
      if (!canOrbit()) return;
      e.preventDefault();
      const [, , radiusKey] = activeOrbitKeys();
      const max = radiusKey === "menuRadius" ? 20 : 28;
      o[radiusKey] = Math.min(max, Math.max(4.5, o[radiusKey] + Math.sign(e.deltaY) * 1.2));
    };

    el.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("wheel", onWheel);
      el.style.cursor = "";
    };
  }, [gl, engine]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const v = engine.vehicle;
    const road = engine.road;
    const p = road.toWorld(v.s, v.t, scratch);
    carPos.set(p.x, p.y, p.z);
    const heading = v.heading;

    const mode = engine.mode === "menu" ? "menu" : engine.camera;
    if (mode !== currentMode.current) {
      currentMode.current = mode;
      firstFrame.current = true;
    }

    let fov = engine.settings.fov;
    let smoothness = 7;
    let snap = false;

    if (mode === "menu") {
      const o = orbit.current;
      // Slow auto-orbit when the user is not inspecting the car.
      if (!o.dragging) o.menuAz += dt * 0.16;
      const angle = o.menuAz + 1.0;
      const radius = o.menuRadius;
      const elevation = o.menuElev;
      const horizontal = Math.cos(elevation) * radius;
      desired.set(
        carPos.x + Math.cos(angle) * horizontal,
        carPos.y + 0.9 + Math.sin(elevation) * radius,
        carPos.z + Math.sin(angle) * horizontal
      );
      desiredLook.set(carPos.x, carPos.y + 0.8, carPos.z);
      smoothness = 3.4;
      fov = 48;
    } else if (mode === "chase") {
      const speed = Math.abs(v.u);
      const back = 7.2 + Math.min(2.4, speed * 0.045);
      const height = 2.75 + Math.min(0.5, speed * 0.008);
      localToWorld(carPos, heading, 0, height, -back, desired);
      localToWorld(carPos, heading, v.steerInput * 2.0, 1.0, 6.5 + speed * 0.08, desiredLook);
      fov = engine.settings.fov + Math.min(7, speed * 0.13);
      smoothness = 6.5;
    } else if (mode === "cockpit") {
      localToWorld(carPos, heading, 0.36, 1.05, 0.02, desired);
      localToWorld(carPos, heading, 0.36 + v.steerInput * 1.6, 0.9, 40, desiredLook);
      snap = true;
      smoothness = 30;
    } else if (mode === "hood") {
      localToWorld(carPos, heading, 0, 0.98, 1.15, desired);
      localToWorld(carPos, heading, v.steerInput * 2.2, 0.75, 40, desiredLook);
      snap = true;
      fov = engine.settings.fov + 4;
    } else if (mode === "bumper") {
      localToWorld(carPos, heading, 0, 0.55, 2.15, desired);
      localToWorld(carPos, heading, v.steerInput * 2.6, 0.45, 40, desiredLook);
      snap = true;
      fov = engine.settings.fov + 8;
    } else if (mode === "drone") {
      localToWorld(carPos, heading, 0, 24, -7, desired);
      localToWorld(carPos, heading, 0, 0.6, 3.5, desiredLook);
      smoothness = 4;
      fov = 55;
    } else if (mode === "orbit") {
      const o = orbit.current;
      const horizontal = Math.cos(o.elevation) * o.radius;
      desired.set(
        carPos.x + Math.cos(o.azimuth) * horizontal,
        carPos.y + 1.0 + Math.sin(o.elevation) * o.radius,
        carPos.z + Math.sin(o.azimuth) * horizontal
      );
      desiredLook.set(carPos.x, carPos.y + 0.85, carPos.z);
      smoothness = 12;
    } else if (mode === "front" || mode === "rear") {
      // Fixed-relative showcase views: a full orbit that stays locked to the
      // car, so the body, wheels and lights are always framed from the front or
      // the back no matter which way the road bends.
      const o = orbit.current;
      const azKey = mode === "front" ? "frontAz" : "rearAz";
      const elevKey = mode === "front" ? "frontElev" : "rearElev";
      const radiusKey = mode === "front" ? "frontRadius" : "rearRadius";
      const angle = heading + o[azKey];
      const horizontal = Math.cos(o[elevKey]) * o[radiusKey];
      desired.set(
        carPos.x + Math.sin(angle) * horizontal,
        carPos.y + 0.95 + Math.sin(o[elevKey]) * o[radiusKey],
        carPos.z + Math.cos(angle) * horizontal
      );
      desiredLook.set(carPos.x, carPos.y + 0.72, carPos.z);
      smoothness = 9;
      fov = 42;
    }

    if (firstFrame.current || snap) {
      smPos.copy(desired);
      smLook.copy(desiredLook);
      firstFrame.current = false;
    } else {
      const f = 1 - Math.exp(-smoothness * dt);
      smPos.lerp(desired, f);
      smLook.lerp(desiredLook, Math.min(1, f * 1.6));
    }

    camera.position.copy(smPos);

    // Shake from impacts.
    const shake = engine.shake * (engine.settings.cameraShake ? 1 : 0);
    if (shake > 0.005 && mode !== "menu") {
      const t = state.clock.elapsedTime * 55;
      camera.position.x += (Math.sin(t * 1.7) + Math.sin(t * 3.1) * 0.6) * 0.02 * shake;
      camera.position.y += Math.cos(t * 2.3) * 0.025 * shake;
      camera.position.z += Math.sin(t * 1.1) * 0.015 * shake;
    }

    camera.lookAt(smLook);

    // Subtle body roll in the cockpit makes cornering feel physical.
    if (mode === "cockpit") {
      camera.rotateZ(THREE.MathUtils.clamp(v.roll * 0.4, -0.05, 0.05));
      camera.rotateX(THREE.MathUtils.clamp(v.accelLong * 0.0012, -0.02, 0.02));
    }

    if (Math.abs(camera.fov - fov) > 0.02) {
      camera.fov = fov;
      fovRef.current = fov;
      camera.updateProjectionMatrix();
    }
  });

  return null;
}
