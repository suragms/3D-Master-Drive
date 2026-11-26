import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const MAX_TRAFFIC = 24;

const cabinMaterial = new THREE.MeshStandardMaterial({
  color: "#0b1220",
  metalness: 0.5,
  roughness: 0.16,
});
const wheelMaterial = new THREE.MeshStandardMaterial({ color: "#15151a", roughness: 0.9 });

const scratch = {};

function TrafficCar({ engine, index }) {
  const group = useRef();
  const body = useRef();
  const cabin = useRef();
  const wheels = useRef([]);
  const tail = useRef();
  const bodyMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#94a3b8", metalness: 0.55, roughness: 0.4 }),
    []
  );
  const tailMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#7f1d1d",
        emissive: "#ef4444",
        emissiveIntensity: 0.7,
        roughness: 0.4,
      }),
    []
  );
  const lastColor = useRef("");

  useFrame(() => {
    const car = engine.traffic.cars[index];
    const g = group.current;
    if (!g) return;
    if (!car) {
      g.visible = false;
      return;
    }
    const player = engine.vehicle;
    const dist = Math.abs(car.s - player.s);
    if (dist > 360) {
      g.visible = false;
      return;
    }
    g.visible = true;
    const road = engine.road;
    const p = road.toWorld(car.s, car.t, scratch);
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = road.heading(car.s) + (car.dir > 0 ? 0 : Math.PI);

    if (lastColor.current !== car.color) {
      lastColor.current = car.color;
      bodyMaterial.color.set(car.color);
    }

    const width = car.width;
    const length = car.length;
    const height = car.height;
    if (body.current) {
      body.current.scale.set(width, height * 0.52, length);
      body.current.position.y = 0.26 + (height * 0.52) / 2;
    }
    if (cabin.current) {
      cabin.current.scale.set(width * 0.86, height * 0.4, length * 0.46);
      cabin.current.position.set(0, 0.26 + height * 0.52 + height * 0.16, -length * 0.04);
    }
    for (let i = 0; i < 4; i++) {
      const wheel = wheels.current[i];
      if (!wheel) continue;
      const front = i < 2;
      const side = i % 2 === 0 ? 1 : -1;
      wheel.position.set(
        side * (width / 2 - 0.03),
        0.32,
        front ? length * 0.31 : -length * 0.31
      );
    }
    if (tail.current) {
      tail.current.scale.set(width * 0.86, 0.08, 0.06);
      tail.current.position.set(0, 0.62, -length / 2 - 0.01);
      tailMaterial.emissiveIntensity = car.brake ? 4 : 0.7;
    }
  });

  return (
    <group ref={group} visible={false}>
      <mesh ref={body} material={bodyMaterial} castShadow>
        <boxGeometry args={[1, 1, 1]} />
      </mesh>
      <mesh ref={cabin} material={cabinMaterial}>
        <boxGeometry args={[1, 1, 1]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          ref={(el) => {
            wheels.current[i] = el;
          }}
          material={wheelMaterial}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.32, 0.32, 0.22, 12]} />
        </mesh>
      ))}
      <mesh ref={tail} material={tailMaterial}>
        <boxGeometry args={[1, 1, 1]} />
      </mesh>
    </group>
  );
}

export default function TrafficCars({ engine }) {
  return (
    <group>
      {Array.from({ length: MAX_TRAFFIC }).map((_, i) => (
        <TrafficCar key={i} engine={engine} index={i} />
      ))}
    </group>
  );
}
