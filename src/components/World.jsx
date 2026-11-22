import React from "react";
import * as THREE from "three";

export default function World() {
  return (
    <group>
      {/* Sun Light & Environment */}
      <ambientLight intensity={0.45} />
      <directionalLight
        position={[40, 60, 30]}
        intensity={1.4}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.5}
        shadow-camera-far={250}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-bias={-0.0005}
      />

      {/* Atmospheric Fog */}
      <fog attach="fog" args={["#090d16", 40, 220]} />

      {/* Main Ground Plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial color="#0f172a" roughness={0.9} metalness={0.1} />
      </mesh>

      {/* Highway Asphalt Strip (Z-axis highway) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[24, 600]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>

      {/* Road Shoulder Barriers / Curbs */}
      <mesh position={[-12.2, 0.25, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.4, 0.5, 600]} />
        <meshStandardMaterial color="#64748b" roughness={0.7} />
      </mesh>
      <mesh position={[12.2, 0.25, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.4, 0.5, 600]} />
        <meshStandardMaterial color="#64748b" roughness={0.7} />
      </mesh>

      {/* Center Double Yellow Lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.15, 0.01, 0]}>
        <planeGeometry args={[0.15, 600]} />
        <meshBasicMaterial color="#eab308" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.15, 0.01, 0]}>
        <planeGeometry args={[0.15, 600]} />
        <meshBasicMaterial color="#eab308" />
      </mesh>

      {/* Outer White Edge Lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-11.5, 0.01, 0]}>
        <planeGeometry args={[0.25, 600]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[11.5, 0.01, 0]}>
        <planeGeometry args={[0.25, 600]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>

      {/* Dashed Lane Markings along Highway */}
      {Array.from({ length: 40 }).map((_, i) => {
        const z = -280 + i * 15;
        return (
          <group key={i}>
            {/* Left lane dash */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-5.8, 0.01, z]}>
              <planeGeometry args={[0.2, 5]} />
              <meshBasicMaterial color="#f8fafc" />
            </mesh>
            {/* Right lane dash */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[5.8, 0.01, z]}>
              <planeGeometry args={[0.2, 5]} />
              <meshBasicMaterial color="#f8fafc" />
            </mesh>
          </group>
        );
      })}

      {/* Periodic Street Lamp Posts */}
      {Array.from({ length: 16 }).map((_, i) => {
        const z = -260 + i * 36;
        return (
          <group key={i}>
            {/* Left Lamp Post */}
            <group position={[-13.5, 0, z]}>
              <mesh position={[0, 4, 0]} castShadow>
                <cylinderGeometry args={[0.12, 0.16, 8, 8]} />
                <meshStandardMaterial color="#475569" metalness={0.7} />
              </mesh>
              {/* Lamp arm */}
              <mesh position={[0.8, 7.8, 0]} rotation={[0, 0, -Math.PI / 6]}>
                <cylinderGeometry args={[0.08, 0.08, 2, 8]} />
                <meshStandardMaterial color="#475569" />
              </mesh>
              {/* Lamp head */}
              <mesh position={[1.6, 7.6, 0]}>
                <sphereGeometry args={[0.28, 12, 12]} />
                <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={2} />
              </mesh>
            </group>

            {/* Right Lamp Post */}
            <group position={[13.5, 0, z]}>
              <mesh position={[0, 4, 0]} castShadow>
                <cylinderGeometry args={[0.12, 0.16, 8, 8]} />
                <meshStandardMaterial color="#475569" metalness={0.7} />
              </mesh>
              {/* Lamp arm */}
              <mesh position={[-0.8, 7.8, 0]} rotation={[0, 0, Math.PI / 6]}>
                <cylinderGeometry args={[0.08, 0.08, 2, 8]} />
                <meshStandardMaterial color="#475569" />
              </mesh>
              {/* Lamp head */}
              <mesh position={[-1.6, 7.6, 0]}>
                <sphereGeometry args={[0.28, 12, 12]} />
                <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={2} />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* Distant mountains / skyline backdrop cubes */}
      {Array.from({ length: 18 }).map((_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        const dist = 180;
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        const height = 20 + Math.sin(i * 1.5) * 15;
        return (
          <mesh key={i} position={[x, height / 2, z]}>
            <boxGeometry args={[30, height, 30]} />
            <meshStandardMaterial color="#1e293b" roughness={1.0} />
          </mesh>
        );
      })}
    </group>
  );
}
