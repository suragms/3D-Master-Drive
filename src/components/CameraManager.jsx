import React, { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";

export const CAMERA_MODES = [
  { id: "chase", name: "Chase Cam (3rd Person)" },
  { id: "cockpit", name: "Cockpit (1st Person)" },
  { id: "hood", name: "Hood / Bumper" },
  { id: "drone", name: "Top-Down Drone" },
  { id: "orbit", name: "360° Free Orbit" },
];

export default function CameraManager({ cameraMode, carRef }) {
  const { camera } = useThree();
  const currentPos = useRef(new THREE.Vector3(0, 5, -10));
  const currentLookAt = useRef(new THREE.Vector3(0, 0, 0));

  useFrame((_, delta) => {
    if (!carRef.current) return;

    const car = carRef.current;
    const carPos = car.position.clone();
    const yaw = car.rotation.y;
    const dt = Math.min(delta, 0.1);

    // Forward vector of car
    const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));

    if (cameraMode === "orbit") {
      // OrbitControls takes over camera positioning, but we track car target
      return;
    }

    let targetCamPos = new THREE.Vector3();
    let targetLookAt = new THREE.Vector3();

    if (cameraMode === "chase") {
      // 3rd Person Chase Cam: 7 units behind, 2.8 units high
      const behindDist = 6.8;
      const height = 2.6;
      targetCamPos.set(
        carPos.x - Math.sin(yaw) * behindDist,
        carPos.y + height,
        carPos.z - Math.cos(yaw) * behindDist
      );
      targetLookAt.set(
        carPos.x + Math.sin(yaw) * 4.0,
        carPos.y + 0.8,
        carPos.z + Math.cos(yaw) * 4.0
      );

      // Smooth lag interpolation
      currentPos.current.lerp(targetCamPos, 9.0 * dt);
      currentLookAt.current.lerp(targetLookAt, 12.0 * dt);
    } else if (cameraMode === "cockpit") {
      // 1st Person Cockpit Interior: Driver seat position
      const seatOffset = new THREE.Vector3(-0.35, 0.92, -0.15);
      seatOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      targetCamPos.copy(carPos).add(seatOffset);

      // Look forward along car direction
      targetLookAt.copy(targetCamPos).addScaledVector(forward, 25);

      currentPos.current.copy(targetCamPos);
      currentLookAt.current.lerp(targetLookAt, 18.0 * dt);
    } else if (cameraMode === "hood") {
      // Low Hood / Bumper Cam
      const hoodOffset = new THREE.Vector3(0, 0.58, 2.0);
      hoodOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      targetCamPos.copy(carPos).add(hoodOffset);

      targetLookAt.copy(targetCamPos).addScaledVector(forward, 35);

      currentPos.current.copy(targetCamPos);
      currentLookAt.current.lerp(targetLookAt, 20.0 * dt);
    } else if (cameraMode === "drone") {
      // High Overhead Drone View
      targetCamPos.set(carPos.x, carPos.y + 24, carPos.z - 6);
      targetLookAt.copy(carPos);

      currentPos.current.lerp(targetCamPos, 6.0 * dt);
      currentLookAt.current.lerp(targetLookAt, 10.0 * dt);
    }

    camera.position.copy(currentPos.current);
    camera.lookAt(currentLookAt.current);
  });

  if (cameraMode === "orbit") {
    const target = carRef.current ? carRef.current.position : [0, 0, 0];
    return (
      <OrbitControls
        enablePan={false}
        target={target}
        minDistance={4}
        maxDistance={25}
        maxPolarAngle={Math.PI / 2 - 0.05}
      />
    );
  }

  return null;
}
