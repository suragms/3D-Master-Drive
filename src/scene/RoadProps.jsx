import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ROAD } from "../game/constants.js";
import { makeSignTexture, SHARED } from "./models.js";

const LAMP_SPACING = 46;
const LAMP_COUNT = 14;
const TREE_SPACING = 24;
const TREE_COUNT = 36;
const SKYLINE_COUNT = 18;

const hash2 = (a, b) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const matrix = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const vecPos = new THREE.Vector3();
const vecScale = new THREE.Vector3();
const scratchA = {};
const scratchB = {};

export default function RoadProps({ engine }) {
  const lampPoles = useRef();
  const lampHeads = useRef();
  const trunks = useRef();
  const crowns = useRef();
  const skyline = useRef();
  const signGroup = useRef();
  const signMaterial = useRef();
  const signLimit = useRef(0);
  const gatesRef = useRef([]);

  const lampMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#475569", roughness: 0.5, metalness: 0.6 }),
    []
  );
  const lampHeadMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#fde68a",
        emissive: "#fbbf24",
        emissiveIntensity: 1.6,
        roughness: 0.4,
      }),
    []
  );
  const trunkMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#3f3226", roughness: 0.95 }),
    []
  );
  const crownMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#1f3d2b", roughness: 0.95 }),
    []
  );
  const skylineMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#17202e", roughness: 1 }),
    []
  );
  const signPostMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#94a3b8", metalness: 0.6, roughness: 0.4 }),
    []
  );
  const gateMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#0e7490",
        emissive: "#22d3ee",
        emissiveIntensity: 1.4,
        metalness: 0.4,
        roughness: 0.35,
      }),
    []
  );

  useFrame(() => {
    const road = engine.road;
    const v = engine.vehicle;
    const night = engine.displayTime < 6.6 || engine.displayTime > 18.2;
    lampHeadMaterial.emissiveIntensity = night ? 3.2 : 0.25;
    lampHeadMaterial.color.set(night ? "#fef9c3" : "#cbd5e1");

    // ---- Street lamps ----------------------------------------------------
    const poles = lampPoles.current;
    const heads = lampHeads.current;
    if (poles && heads) {
      const baseK = Math.floor((v.s - 70) / LAMP_SPACING);
      for (let i = 0; i < LAMP_COUNT; i++) {
        const k = baseK + i;
        const s = k * LAMP_SPACING;
        const side = k % 2 === 0 ? 1 : -1;
        const p = road.toWorld(s, side * 13.7, scratchA);
        const heading = road.heading(s);
        quat.setFromEuler(euler.set(0, heading, 0));
        vecPos.set(p.x, p.y + 4, p.z);
        vecScale.set(1, 8, 1);
        matrix.compose(vecPos, quat, vecScale);
        poles.setMatrixAt(i, matrix);

        const hp = road.toWorld(s, side * 12.3, scratchB);
        vecPos.set(hp.x, hp.y + 7.75, hp.z);
        vecScale.set(1, 1, 1);
        matrix.compose(vecPos, quat, vecScale);
        heads.setMatrixAt(i, matrix);
      }
      poles.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
    }

    // ---- Roadside trees --------------------------------------------------
    const trunkMesh = trunks.current;
    const crownMesh = crowns.current;
    if (trunkMesh && crownMesh) {
      const baseK = Math.floor((v.s - 70) / TREE_SPACING);
      for (let i = 0; i < TREE_COUNT; i++) {
        const k = baseK + i;
        const side = k % 2 === 0 ? 1 : -1;
        const r1 = hash2(k, 1);
        const r2 = hash2(k, 2);
        const s = k * TREE_SPACING + r1 * 10;
        const t = side * (19 + r2 * 48);
        const p = road.toWorld(s, t, scratchA);
        const scale = 0.75 + hash2(k, 3) * 0.9;
        quat.setFromEuler(euler.set(0, hash2(k, 4) * Math.PI * 2, 0));
        vecPos.set(p.x, p.y + 1.2 * scale - 0.2, p.z);
        vecScale.set(scale, scale, scale);
        matrix.compose(vecPos, quat, vecScale);
        trunkMesh.setMatrixAt(i, matrix);

        vecPos.set(p.x, p.y + 3.9 * scale - 0.2, p.z);
        matrix.compose(vecPos, quat, vecScale);
        crownMesh.setMatrixAt(i, matrix);
      }
      trunkMesh.instanceMatrix.needsUpdate = true;
      crownMesh.instanceMatrix.needsUpdate = true;
    }

    // ---- Distant skyline -------------------------------------------------
    const sky = skyline.current;
    if (sky) {
      const carPos = road.toWorld(v.s, v.t, scratchA);
      for (let i = 0; i < SKYLINE_COUNT; i++) {
        const angle = (i / SKYLINE_COUNT) * Math.PI * 2 + 0.4;
        const radius = 300 + hash2(i, 11) * 90;
        const height = 22 + hash2(i, 13) * 55;
        const width = 26 + hash2(i, 17) * 34;
        vecPos.set(
          carPos.x + Math.cos(angle) * radius,
          carPos.y + height / 2 - 3,
          carPos.z + Math.sin(angle) * radius
        );
        quat.setFromEuler(euler.set(0, angle, 0));
        vecScale.set(width, height, width);
        matrix.compose(vecPos, quat, vecScale);
        sky.setMatrixAt(i, matrix);
      }
      sky.instanceMatrix.needsUpdate = true;
    }

    // ---- Speed limit sign ------------------------------------------------
    const sign = signGroup.current;
    if (sign && signMaterial.current) {
      const limit = road.speedLimitAt(v.s);
      if (limit !== signLimit.current) {
        signLimit.current = limit;
        signMaterial.current.map = makeSignTexture(limit);
        signMaterial.current.needsUpdate = true;
      }
      const zoneStart = road.nextZoneStart(v.s);
      const signS = zoneStart - 22;
      const p = road.toWorld(signS, 12.5, scratchA);
      sign.position.set(p.x, p.y, p.z);
      sign.rotation.y = road.heading(signS) + Math.PI;
      sign.visible = signS > 20;
    }

    // ---- Sprint gates ----------------------------------------------------
    const gates = engine.gates();
    const pulse = 0.9 + Math.sin(performance.now() * 0.004) * 0.35;
    gateMaterial.emissiveIntensity = 1.1 + pulse;
    for (let i = 0; i < gatesRef.current.length; i++) {
      const group = gatesRef.current[i];
      if (!group) continue;
      const gate = gates[i];
      if (!gate) {
        group.visible = false;
        continue;
      }
      group.visible = true;
      const p = road.toWorld(gate.s, 5.9, scratchA);
      group.position.set(p.x, p.y, p.z);
      group.rotation.y = road.heading(gate.s);
    }
  });

  return (
    <group>
      <instancedMesh
        ref={lampPoles}
        args={[undefined, undefined, LAMP_COUNT]}
        geometry={SHARED.pole}
        material={lampMaterial}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={lampHeads}
        args={[undefined, undefined, LAMP_COUNT]}
        geometry={SHARED.lampHead}
        material={lampHeadMaterial}
        frustumCulled={false}
      />
      <instancedMesh
        ref={trunks}
        args={[undefined, undefined, TREE_COUNT]}
        geometry={SHARED.treeTrunk}
        material={trunkMaterial}
        frustumCulled={false}
      />
      <instancedMesh
        ref={crowns}
        args={[undefined, undefined, TREE_COUNT]}
        geometry={SHARED.treeCrown}
        material={crownMaterial}
        frustumCulled={false}
      />
      <instancedMesh
        ref={skyline}
        args={[undefined, undefined, SKYLINE_COUNT]}
        geometry={SHARED.trafficBody}
        material={skylineMaterial}
        frustumCulled={false}
      />

      {/* Speed limit sign facing oncoming traffic */}
      <group ref={signGroup} visible={false}>
        <mesh position={[0, 1.35, 0]} geometry={SHARED.pole} material={signPostMaterial} scale={[0.55, 2.7, 0.55]} />
        <mesh position={[0, 2.35, 0.05]} rotation={[0, 0, 0]}>
          <planeGeometry args={[1.0, 1.0]} />
          <meshBasicMaterial ref={signMaterial} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Sprint checkpoint gates */}
      {[0, 1, 2, 3].map((i) => (
        <group
          key={i}
          ref={(el) => {
            gatesRef.current[i] = el;
          }}
          visible={false}
        >
          <mesh
            position={[-5, 2.7, 0]}
            geometry={SHARED.gatePost}
            material={gateMaterial}
            scale={[1, 5.4, 1]}
            userData={{ emissive: true }}
          />
          <mesh
            position={[5, 2.7, 0]}
            geometry={SHARED.gatePost}
            material={gateMaterial}
            scale={[1, 5.4, 1]}
            userData={{ emissive: true }}
          />
          <mesh
            position={[0, 5.45, 0]}
            geometry={SHARED.gateBeam}
            material={gateMaterial}
            scale={[10.2, 1, 1]}
            userData={{ emissive: true }}
          />
        </group>
      ))}
    </group>
  );
}
