import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ROAD } from "../game/constants.js";
import { buildRoadChunk, makeAsphaltTexture } from "./models.js";

function chunkIndexFor(s) {
  return Math.max(0, Math.floor(s / ROAD.chunkLength));
}

const DRY_TARMAC = new THREE.Color("#23262d");
const WET_TARMAC = new THREE.Color("#12151a");

function rebuildSlot(slot, index, road, materials) {
  const s0 = index * ROAD.chunkLength;
  const s1 = s0 + ROAD.chunkLength;
  road.ensure(s1 + 60);
  const geoms = buildRoadChunk(road, s0, s1);
  const keys = ["road", "terrain", "white", "yellow", "rails", "median"];
  for (const key of keys) {
    const mesh = slot.meshes[key];
    mesh.geometry.dispose();
    mesh.geometry = geoms[key];
  }
  slot.group.visible = true;
  slot.index = index;
}

export default function RoadChunks({ engine }) {
  const rootRef = useRef();
  const slotsRef = useRef([]);
  const asphalt = useMemo(() => makeAsphaltTexture(), []);

  const materials = useMemo(
    () => ({
      road: new THREE.MeshStandardMaterial({
        color: "#23262d",
        roughness: 0.95,
        metalness: 0.02,
        bumpMap: asphalt,
        bumpScale: 0.035,
      }),
      terrain: new THREE.MeshStandardMaterial({ color: "#26332c", roughness: 1 }),
      white: new THREE.MeshStandardMaterial({
        color: "#dbe4ee",
        roughness: 0.55,
        emissive: "#ffffff",
        emissiveIntensity: 0.04,
      }),
      yellow: new THREE.MeshStandardMaterial({
        color: "#eab308",
        roughness: 0.6,
        emissive: "#eab308",
        emissiveIntensity: 0.04,
      }),
      rails: new THREE.MeshStandardMaterial({
        color: "#8b96a5",
        roughness: 0.42,
        metalness: 0.7,
        side: THREE.DoubleSide,
      }),
      median: new THREE.MeshStandardMaterial({
        color: "#6b7280",
        roughness: 0.95,
        side: THREE.DoubleSide,
      }),
    }),
    [asphalt]
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const slots = [];
    const keys = ["road", "terrain", "white", "yellow", "rails", "median"];
    for (let i = 0; i < ROAD.chunkCount; i++) {
      const group = new THREE.Group();
      const meshes = {};
      for (const key of keys) {
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), materials[key]);
        mesh.receiveShadow = key === "road" || key === "terrain" || key === "median";
        mesh.castShadow = key === "rails" || key === "median";
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        group.add(mesh);
        meshes[key] = mesh;
      }
      group.visible = false;
      root.add(group);
      slots.push({ group, meshes, index: -1 });
    }
    slotsRef.current = slots;

    const start = chunkIndexFor(engine.vehicle.s - 90);
    for (let i = 0; i < slots.length; i++) {
      rebuildSlot(slots[i], start + i, engine.road, materials);
    }

    return () => {
      for (const slot of slots) {
        for (const key of keys) {
          slot.meshes[key].geometry.dispose();
        }
        root.remove(slot.group);
      }
      slotsRef.current = [];
    };
  }, [engine, materials]);

  useEffect(
    () => () => {
      for (const mat of Object.values(materials)) mat.dispose();
    },
    [materials]
  );

  useFrame(() => {
    const slots = slotsRef.current;
    if (!slots.length) return;
    const start = chunkIndexFor(engine.vehicle.s - 90);
    for (let i = 0; i < slots.length; i++) {
      const target = start + i;
      if (slots[i].index !== target) rebuildSlot(slots[i], target, engine.road, materials);
    }

    // Wet tarmac darkens and gains sheen.
    const wet = engine.wetness || 0;
    const roadMat = materials.road;
    const day = engine.displayTime > 6.5 && engine.displayTime < 18.5;
    roadMat.roughness = 0.95 - wet * 0.55;
    roadMat.color.copy(DRY_TARMAC).lerp(WET_TARMAC, wet);
    const paintGlow = day ? 0.04 : 0.16;
    materials.white.emissiveIntensity = paintGlow;
    materials.yellow.emissiveIntensity = paintGlow;
  });

  return <group ref={rootRef} />;
}
