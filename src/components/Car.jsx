import React, { useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useKeyboard } from "../hooks/useKeyboard.js";

export default function Car({ onTelemetryUpdate, carRef }) {
  const keys = useKeyboard();
  const internalRef = useRef();
  const group = carRef || internalRef;

  // Wheel refs for animation
  const frontLeftWheelRef = useRef();
  const frontRightWheelRef = useRef();
  const rearLeftWheelRef = useRef();
  const rearRightWheelRef = useRef();
  const frontLeftSteerRef = useRef();
  const frontRightSteerRef = useRef();
  const brakeLightRef = useRef();

  // Physics state
  const physics = useRef({
    speed: 0, // current speed in m/s
    maxForwardSpeed: 45, // ~162 km/h
    maxReverseSpeed: -12, // ~43 km/h
    accel: 18, // acceleration rate (m/s^2)
    brakeDecel: 30, // braking rate (m/s^2)
    naturalDecel: 7, // drag / friction
    yaw: 0, // heading angle in radians
    steerAngle: 0, // current steer angle
    maxSteer: 0.55, // ~31 degrees
    steerSpeed: 3.5, // responsiveness
    wheelRotation: 0, // wheel spin angle
    isBraking: false,
    gear: "P",
  });

  useFrame((_, delta) => {
    if (!group.current) return;
    const p = physics.current;
    const k = keys.current;
    const dt = Math.min(delta, 0.1);

    // Reset position if 'R' pressed
    if (k.reset) {
      group.current.position.set(0, 0, 0);
      p.speed = 0;
      p.yaw = 0;
      p.steerAngle = 0;
      group.current.rotation.set(0, 0, 0);
      k.reset = false;
      return;
    }

    // Steering input with speed-sensitive attenuation
    let targetSteer = 0;
    if (k.left) targetSteer += p.maxSteer;
    if (k.right) targetSteer -= p.maxSteer;

    // Attenuate steering at high speeds for stability
    const speedRatio = Math.min(Math.abs(p.speed) / p.maxForwardSpeed, 1);
    const effectiveMaxSteer = p.maxSteer * (1 - speedRatio * 0.45);
    targetSteer = Math.max(-effectiveMaxSteer, Math.min(effectiveMaxSteer, targetSteer));

    // Smooth steer interpolation
    p.steerAngle = THREE.MathUtils.lerp(p.steerAngle, targetSteer, p.steerSpeed * dt);

    // Acceleration & Braking
    p.isBraking = false;
    if (k.brake) {
      p.isBraking = true;
      if (p.speed > 0) {
        p.speed = Math.max(0, p.speed - p.brakeDecel * dt);
      } else if (p.speed < 0) {
        p.speed = Math.min(0, p.speed + p.brakeDecel * dt);
      }
    } else if (k.forward) {
      if (p.speed < 0) {
        // Braking reverse motion before moving forward
        p.isBraking = true;
        p.speed = Math.min(0, p.speed + p.brakeDecel * dt);
      } else {
        p.speed = Math.min(p.maxForwardSpeed, p.speed + p.accel * dt);
      }
    } else if (k.backward) {
      if (p.speed > 0) {
        // Braking forward motion before reversing
        p.isBraking = true;
        p.speed = Math.max(0, p.speed - p.brakeDecel * dt);
      } else {
        p.speed = Math.max(p.maxReverseSpeed, p.speed - (p.accel * 0.6) * dt);
      }
    } else {
      // Natural coasting deceleration
      if (p.speed > 0) {
        p.speed = Math.max(0, p.speed - p.naturalDecel * dt);
      } else if (p.speed < 0) {
        p.speed = Math.min(0, p.speed + p.naturalDecel * dt);
      }
    }

    // Determine Gear
    if (Math.abs(p.speed) < 0.2 && !k.forward && !k.backward) {
      p.gear = "P";
    } else if (p.speed < -0.1) {
      p.gear = "R";
    } else if (Math.abs(p.speed) < 0.5) {
      p.gear = "N";
    } else {
      p.gear = "D";
    }

    // Vehicle kinematic heading update: bicycle model approximation
    if (Math.abs(p.speed) > 0.05) {
      const turnRadiusSign = p.speed >= 0 ? 1 : -1;
      const yawDelta = (p.speed / 2.6) * Math.tan(p.steerAngle) * dt * turnRadiusSign;
      p.yaw += yawDelta;
    }

    // Update 3D car position & orientation
    const headingVector = new THREE.Vector3(
      Math.sin(p.yaw),
      0,
      Math.cos(p.yaw)
    );
    group.current.position.addScaledVector(headingVector, p.speed * dt);
    group.current.rotation.y = p.yaw;

    // Wheel spin (rolling along road)
    const wheelRadius = 0.36;
    const rollDelta = (p.speed * dt) / wheelRadius;
    p.wheelRotation += rollDelta;

    if (frontLeftWheelRef.current) frontLeftWheelRef.current.rotation.x = p.wheelRotation;
    if (frontRightWheelRef.current) frontRightWheelRef.current.rotation.x = p.wheelRotation;
    if (rearLeftWheelRef.current) rearLeftWheelRef.current.rotation.x = p.wheelRotation;
    if (rearRightWheelRef.current) rearRightWheelRef.current.rotation.x = p.wheelRotation;

    // Wheel steering angle
    if (frontLeftSteerRef.current) frontLeftSteerRef.current.rotation.y = p.steerAngle;
    if (frontRightSteerRef.current) frontRightSteerRef.current.rotation.y = p.steerAngle;

    // Brake lights glow
    if (brakeLightRef.current) {
      brakeLightRef.current.material.emissiveIntensity = p.isBraking ? 2.5 : 0.4;
    }

    // Send Telemetry to Parent / HUD
    if (onTelemetryUpdate) {
      const speedKmH = Math.round(Math.abs(p.speed) * 3.6);
      const rpm = p.gear === "P" ? 800 : Math.min(7500, Math.round(900 + (speedKmH / 160) * 6000));
      onTelemetryUpdate({
        speed: speedKmH,
        speedMps: p.speed,
        rpm,
        gear: p.gear,
        steerAngle: p.steerAngle,
        isBraking: p.isBraking,
        position: group.current.position,
        rotation: group.current.rotation,
      });
    }
  });

  return (
    <group ref={group} position={[0, 0, 0]} castShadow>
      {/* --- CAR BODY CHASSIS --- */}
      {/* Lower Main Hull */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.9, 0.45, 4.3]} />
        <meshStandardMaterial
          color="#1e40af"
          metalness={0.85}
          roughness={0.25}
          envMapIntensity={1.2}
        />
      </mesh>

      {/* Aerodynamic Front Bumper / Nose */}
      <mesh position={[0, 0.34, 2.15]} castShadow receiveShadow>
        <boxGeometry args={[1.82, 0.3, 0.4]} />
        <meshStandardMaterial color="#0f172a" roughness={0.4} />
      </mesh>

      {/* Cabin / Greenhouse */}
      <mesh position={[0, 0.88, -0.2]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.55, 2.1]} />
        <meshStandardMaterial
          color="#0f172a"
          metalness={0.2}
          roughness={0.1}
          transparent
          opacity={0.88}
        />
      </mesh>

      {/* Front Windshield Tint */}
      <mesh position={[0, 0.88, 0.86]} rotation={[-0.45, 0, 0]}>
        <boxGeometry args={[1.45, 0.04, 0.7]} />
        <meshStandardMaterial
          color="#38bdf8"
          metalness={0.9}
          roughness={0.1}
          transparent
          opacity={0.65}
        />
      </mesh>

      {/* Rear Spoiler */}
      <group position={[0, 0.78, -2.0]}>
        {/* Left upright */}
        <mesh position={[-0.7, 0.15, 0]} castShadow>
          <boxGeometry args={[0.06, 0.3, 0.12]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        {/* Right upright */}
        <mesh position={[0.7, 0.15, 0]} castShadow>
          <boxGeometry args={[0.06, 0.3, 0.12]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        {/* Wing blade */}
        <mesh position={[0, 0.32, 0]} castShadow>
          <boxGeometry args={[1.8, 0.05, 0.35]} />
          <meshStandardMaterial color="#1d4ed8" metalness={0.7} roughness={0.3} />
        </mesh>
      </group>

      {/* Side Mirrors */}
      <mesh position={[-1.02, 0.75, 0.65]} castShadow>
        <boxGeometry args={[0.15, 0.1, 0.2]} />
        <meshStandardMaterial color="#1e40af" metalness={0.8} />
      </mesh>
      <mesh position={[1.02, 0.75, 0.65]} castShadow>
        <boxGeometry args={[0.15, 0.1, 0.2]} />
        <meshStandardMaterial color="#1e40af" metalness={0.8} />
      </mesh>

      {/* --- LIGHTS --- */}
      {/* Headlights (Front) */}
      <mesh position={[-0.65, 0.45, 2.16]}>
        <boxGeometry args={[0.35, 0.12, 0.06]} />
        <meshStandardMaterial color="#e0f2fe" emissive="#38bdf8" emissiveIntensity={2.5} />
      </mesh>
      <mesh position={[0.65, 0.45, 2.16]}>
        <boxGeometry args={[0.35, 0.12, 0.06]} />
        <meshStandardMaterial color="#e0f2fe" emissive="#38bdf8" emissiveIntensity={2.5} />
      </mesh>

      {/* Headlight Forward Spotlight beams */}
      <spotLight
        position={[-0.65, 0.45, 2.2]}
        target-position={[-0.65, 0, 18]}
        angle={0.45}
        penumbra={0.6}
        intensity={2.5}
        distance={35}
        color="#e0f2fe"
        castShadow
      />
      <spotLight
        position={[0.65, 0.45, 2.2]}
        target-position={[0.65, 0, 18]}
        angle={0.45}
        penumbra={0.6}
        intensity={2.5}
        distance={35}
        color="#e0f2fe"
        castShadow
      />

      {/* Taillights / Brake Lights (Rear) */}
      <mesh ref={brakeLightRef} position={[0, 0.52, -2.16]}>
        <boxGeometry args={[1.65, 0.1, 0.06]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive="#ef4444"
          emissiveIntensity={0.6}
        />
      </mesh>

      {/* --- WHEELS --- */}
      {/* Front Left Wheel with Steering Knuckle */}
      <group position={[-1.0, 0.35, 1.35]} ref={frontLeftSteerRef}>
        <group ref={frontLeftWheelRef}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.36, 0.36, 0.26, 24]} />
            <meshStandardMaterial color="#18181b" roughness={0.8} />
          </mesh>
          {/* Rim */}
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.22, 0.22, 0.27, 12]} />
            <meshStandardMaterial color="#d4d4d8" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      </group>

      {/* Front Right Wheel with Steering Knuckle */}
      <group position={[1.0, 0.35, 1.35]} ref={frontRightSteerRef}>
        <group ref={frontRightWheelRef}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.36, 0.36, 0.26, 24]} />
            <meshStandardMaterial color="#18181b" roughness={0.8} />
          </mesh>
          {/* Rim */}
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.22, 0.22, 0.27, 12]} />
            <meshStandardMaterial color="#d4d4d8" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      </group>

      {/* Rear Left Wheel */}
      <group position={[-1.0, 0.35, -1.35]} ref={rearLeftWheelRef}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.36, 0.36, 0.26, 24]} />
          <meshStandardMaterial color="#18181b" roughness={0.8} />
        </mesh>
        {/* Rim */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.22, 0.22, 0.27, 12]} />
          <meshStandardMaterial color="#d4d4d8" metalness={0.9} roughness={0.2} />
        </mesh>
      </group>

      {/* Rear Right Wheel */}
      <group position={[1.0, 0.35, -1.35]} ref={rearRightWheelRef}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.36, 0.36, 0.26, 24]} />
          <meshStandardMaterial color="#18181b" roughness={0.8} />
        </mesh>
        {/* Rim */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.22, 0.22, 0.27, 12]} />
          <meshStandardMaterial color="#d4d4d8" metalness={0.9} roughness={0.2} />
        </mesh>
      </group>
    </group>
  );
}
