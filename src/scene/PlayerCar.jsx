import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createBodyGeometries, SHARED } from "./models.js";

const scratch = {};
const CAR_Y = 0;

const WHEEL_POSITIONS = [
  { x: 0.8, z: 1.36, front: true },
  { x: -0.8, z: 1.36, front: true },
  { x: 0.8, z: -1.4, front: false },
  { x: -0.8, z: -1.4, front: false },
];

export default function PlayerCar({ engine }) {
  const outerRef = useRef();
  const bodyRef = useRef();
  const paintRef = useRef();
  const cabinRef = useRef();
  const roofRef = useRef();
  const spoilerRef = useRef();
  const cockpitRef = useRef();
  const wheelSteerRefs = useRef([]);
  const wheelSpinRefs = useRef([]);
  const brakeMatRef = useRef();
  const leftIndRef = useRef();
  const rightIndRef = useRef();
  const headlightMats = useRef([]);
  const spotRefs = useRef([]);
  const spotTargets = useRef([]);
  const underglowRef = useRef();
  const steeringRef = useRef();
  const fillRef = useRef();
  const rimRef = useRef();
  const nightRef = useRef(0);

  const { lower, cabin } = useMemo(() => createBodyGeometries(), []);
  const paintMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#1e40af",
        metalness: 0.72,
        roughness: 0.26,
        clearcoat: 1,
        clearcoatRoughness: 0.14,
      }),
    []
  );
  const glassMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#0b1220",
        metalness: 0.35,
        roughness: 0.06,
        transparent: true,
        opacity: 0.72,
        clearcoat: 1,
      }),
    []
  );
  const trimMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#0f172a", metalness: 0.55, roughness: 0.4 }),
    []
  );
  const rimMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#e5e7eb", metalness: 0.92, roughness: 0.22 }),
    []
  );
  const tireMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#141417", roughness: 0.92 }),
    []
  );
  const lightMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#eaf6ff",
        emissive: "#dbeafe",
        emissiveIntensity: 2.6,
        roughness: 0.2,
      }),
    []
  );
  const brakeMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#7f1d1d",
        emissive: "#ef4444",
        emissiveIntensity: 0.5,
        roughness: 0.4,
      }),
    []
  );
  const indicatorMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#78350f",
        emissive: "#f59e0b",
        emissiveIntensity: 0,
        roughness: 0.4,
      }),
    []
  );
  const glassMat = glassMaterial;
  const showBeamsRef = useRef(false);
  const paintKey = useRef("");
  const rimKey = useRef("");

  useEffect(() => {
    const targets = spotTargets.current.filter(Boolean);
    spotRefs.current.forEach((light, i) => {
      if (light && targets[i]) light.target = targets[i];
    });
    return () => {
      lower.dispose();
      cabin.dispose();
    };
  }, [lower, cabin]);

  useFrame(() => {
    const v = engine.vehicle;
    const road = engine.road;
    const outer = outerRef.current;
    const body = bodyRef.current;
    if (!outer || !body) return;

    // Body proportions follow the selected vehicle class.
    const spec = v.spec || {};
    outer.scale.set(
      (spec.bodyWidth || 1.86) / 1.86,
      (spec.bodyHeight || 1.28) / 1.28,
      (spec.bodyLength || 4.36) / 4.36
    );

    const p = road.toWorld(v.s, v.t, scratch);
    outer.position.set(p.x, p.y + CAR_Y, p.z);
    outer.rotation.order = "YXZ";
    outer.rotation.y = v.heading;
    const gradePitch = -Math.atan(road.slope(v.s) * Math.cos(v.yawRel));
    outer.rotation.x = gradePitch;
    body.rotation.x = THREE.MathUtils.clamp(v.pitch - gradePitch, -0.16, 0.16);
    body.rotation.z = THREE.MathUtils.clamp(v.roll, -0.14, 0.14);

    // Paint / rims from the garage.
    if (paintKey.current !== engine.garage.paint) {
      paintKey.current = engine.garage.paint;
      paintMaterial.color.set(engine.garage.paint);
    }
    if (rimKey.current !== engine.garage.rim) {
      rimKey.current = engine.garage.rim;
      rimMaterial.color.set(engine.garage.rim);
    }
    if (spoilerRef.current) spoilerRef.current.visible = !!engine.garage.spoiler;
    if (underglowRef.current) {
      const glow = engine.garage.underglow;
      underglowRef.current.visible = !!glow;
      if (glow) underglowRef.current.color.set(glow);
    }

    // Wheels: steering + spin.
    for (let i = 0; i < 4; i++) {
      const steerGroup = wheelSteerRefs.current[i];
      const spinGroup = wheelSpinRefs.current[i];
      if (steerGroup && WHEEL_POSITIONS[i].front) steerGroup.rotation.y = v.steer;
      if (spinGroup) spinGroup.rotation.x = v.wheelRotation;
    }

    // Lights.
    const day = engine.displayTime > 7.2 && engine.displayTime < 17.8;
    const weather = engine.weather;
    const autoBeams = engine.lightsMode === "auto" && (!day || weather === "rain" || weather === "storm" || weather === "fog" || weather === "snow");
    const beams = engine.lightsMode === "low" || autoBeams;
    const high = !!engine.highBeams;
    spotRefs.current.forEach((light, i) => {
      if (!light) return;
      light.visible = beams;
      light.intensity = beams ? (high ? 2600 : 1500) : 0;
      light.angle = high ? 0.34 : 0.52;
      light.penumbra = high ? 0.25 : 0.55;
      const target = spotTargets.current[i];
      if (target) {
        const spread = high ? 4 : 11;
        target.position.set(
          (i === 0 ? -0.62 : 0.62) + v.steer * spread,
          -1.4,
          34
        );
      }
    });
    headlightMats.current.forEach((mat) => {
      if (mat) mat.emissiveIntensity = beams ? 3.2 : 0.35;
    });

    // Brake light bar.
    if (brakeMatRef.current) {
      const braking = v.brake > 0.05 || engine.input.handbrake;
      brakeMatRef.current.emissiveIntensity = braking ? 4.2 : 0.55;
    }

    // Turn indicators with a 0.55 s blink.
    const blinkOn = Math.floor(performance.now() / 275) % 2 === 0;
    const ind = engine.indicators;
    if (leftIndRef.current) {
      leftIndRef.current.emissiveIntensity = ind.left && blinkOn ? 4 : 0.05;
    }
    if (rightIndRef.current) {
      rightIndRef.current.emissiveIntensity = ind.right && blinkOn ? 4 : 0.05;
    }

    // Cockpit interior only in the first-person view.
    const cockpit = engine.camera === "cockpit";
    if (cockpitRef.current) cockpitRef.current.visible = cockpit;
    if (cabinRef.current) cabinRef.current.visible = !cockpit;
    if (roofRef.current) roofRef.current.visible = !cockpit;
    if (steeringRef.current) {
      steeringRef.current.rotation.z = -v.steerInput * 2.1;
    }

    // Night fill: a soft key/fill pair locked to the car so the bodywork, rims
    // and tyre lettering stay readable in the dark from every camera angle
    // (chase, cockpit, orbit, front and rear 360).
    const night = engine.displayTime < 7.2 || engine.displayTime > 17.8 ? 1 : 0;
    nightRef.current += (night - nightRef.current) * 0.08;
    const nightK = nightRef.current;
    if (fillRef.current) fillRef.current.intensity = nightK * 1.5;
    if (rimRef.current) rimRef.current.intensity = nightK * 2.4;

    showBeamsRef.current = beams;
    void glassMat;
  });

  return (
    <group ref={outerRef}>
      {/* ---------------------------------------------------------- body */}
      <group ref={bodyRef}>
        <mesh geometry={lower} material={paintMaterial} castShadow receiveShadow />
        <mesh ref={cabinRef} geometry={cabin} material={glassMaterial} castShadow />
        <mesh ref={roofRef} position={[0, 1.215, -0.2]} castShadow material={paintMaterial}>
          <boxGeometry args={[1.5, 0.05, 0.98]} />
        </mesh>

        {/* Front grille + splitter */}
        <mesh position={[0, 0.44, 2.19]} material={trimMaterial}>
          <boxGeometry args={[1.5, 0.18, 0.06]} />
        </mesh>
        <mesh position={[0, 0.24, 2.12]} material={trimMaterial}>
          <boxGeometry args={[1.78, 0.05, 0.28]} />
        </mesh>
        {/* Rear diffuser */}
        <mesh position={[0, 0.28, -2.12]} material={trimMaterial}>
          <boxGeometry args={[1.7, 0.08, 0.3]} />
        </mesh>
        {/* Side skirts */}
        <mesh position={[0.93, 0.28, 0]} material={trimMaterial}>
          <boxGeometry args={[0.06, 0.1, 2.2]} />
        </mesh>
        <mesh position={[-0.93, 0.28, 0]} material={trimMaterial}>
          <boxGeometry args={[0.06, 0.1, 2.2]} />
        </mesh>

        {/* Headlight lenses */}
        {[0.62, -0.62].map((x, i) => (
          <mesh key={`hl-${x}`} position={[x, 0.55, 2.185]}>
            <boxGeometry args={[0.44, 0.1, 0.05]} />
            <meshStandardMaterial
              ref={(el) => {
                headlightMats.current[i] = el;
              }}
              color="#eaf6ff"
              emissive="#dbeafe"
              emissiveIntensity={2.6}
            />
          </mesh>
        ))}
        {/* Rear light bar */}
        <mesh position={[0, 0.6, -2.185]}>
          <boxGeometry args={[1.62, 0.09, 0.05]} />
          <meshStandardMaterial
            ref={brakeMatRef}
            color="#7f1d1d"
            emissive="#ef4444"
            emissiveIntensity={0.55}
          />
        </mesh>
        {/* Turn indicators */}
        <mesh position={[0.84, 0.5, 2.16]}>
          <boxGeometry args={[0.16, 0.07, 0.05]} />
          <meshStandardMaterial
            ref={(el) => {
              leftIndRef.current = el;
            }}
            color="#78350f"
            emissive="#f59e0b"
            emissiveIntensity={0.05}
          />
        </mesh>
        <mesh position={[-0.84, 0.5, 2.16]}>
          <boxGeometry args={[0.16, 0.07, 0.05]} />
          <meshStandardMaterial
            ref={(el) => {
              rightIndRef.current = el;
            }}
            color="#78350f"
            emissive="#f59e0b"
            emissiveIntensity={0.05}
          />
        </mesh>

        {/* Wing mirrors */}
        <mesh position={[1.0, 0.82, 0.55]} material={trimMaterial} castShadow>
          <boxGeometry args={[0.22, 0.09, 0.12]} />
        </mesh>
        <mesh position={[-1.0, 0.82, 0.55]} material={trimMaterial} castShadow>
          <boxGeometry args={[0.22, 0.09, 0.12]} />
        </mesh>

        {/* Optional spoiler */}
        <group ref={spoilerRef} position={[0, 0.86, -1.96]}>
          <mesh position={[0.62, 0.1, 0]} material={trimMaterial} castShadow>
            <boxGeometry args={[0.05, 0.22, 0.14]} />
          </mesh>
          <mesh position={[-0.62, 0.1, 0]} material={trimMaterial} castShadow>
            <boxGeometry args={[0.05, 0.22, 0.14]} />
          </mesh>
          <mesh position={[0, 0.24, 0]} material={paintMaterial} castShadow>
            <boxGeometry args={[1.72, 0.05, 0.32]} />
          </mesh>
        </group>

        {/* Headlight beams */}
        {[0, 1].map((i) => (
          <spotLight
            key={`spot-${i}`}
            ref={(el) => {
              spotRefs.current[i] = el;
            }}
            position={[i === 0 ? -0.62 : 0.62, 0.58, 2.1]}
            angle={0.5}
            penumbra={0.5}
            intensity={0}
            distance={95}
            decay={1.6}
            color="#e8f4ff"
            castShadow={false}
          />
        ))}
        {[0, 1].map((i) => (
          <object3D
            key={`target-${i}`}
            ref={(el) => {
              spotTargets.current[i] = el;
            }}
            position={[i === 0 ? -0.62 : 0.62, -1.4, 32]}
          />
        ))}

        <pointLight
          ref={underglowRef}
          position={[0, 0.16, 0]}
          intensity={5}
          distance={6}
          decay={2}
          color="#22d3ee"
        />

        {/* Night visibility: a soft fill under the car and a rear rim light.
            Both are dim by day and only ramp up after dusk. */}
        <pointLight
          ref={fillRef}
          position={[0, 2.6, 0.2]}
          intensity={0}
          distance={14}
          decay={1.4}
          color="#cfe3ff"
        />
        <pointLight
          ref={rimRef}
          position={[0, 1.1, -3.4]}
          intensity={0}
          distance={12}
          decay={1.6}
          color="#9ec5ff"
        />

        {/* -------------------------------------------------- cockpit view */}
        <group ref={cockpitRef} visible={false}>
          <mesh position={[0, 0.82, 0.38]} material={trimMaterial}>
            <boxGeometry args={[1.56, 0.34, 0.5]} />
          </mesh>
          <mesh position={[0, 0.985, 0.66]} material={trimMaterial}>
            <boxGeometry args={[1.5, 0.05, 0.3]} />
          </mesh>
          <mesh position={[0.02, 0.95, 0.34]}>
            <boxGeometry args={[0.72, 0.16, 0.02]} />
            <meshStandardMaterial color="#04121f" emissive="#38bdf8" emissiveIntensity={0.9} />
          </mesh>
          <group position={[0.36, 0.94, 0.28]} rotation={[0.32, 0, 0]}>
            <group ref={steeringRef}>
              <mesh>
                <torusGeometry args={[0.185, 0.02, 10, 26]} />
                <meshStandardMaterial color="#111827" roughness={0.6} />
              </mesh>
              <mesh>
                <cylinderGeometry args={[0.055, 0.055, 0.035, 12]} />
                <meshStandardMaterial color="#1f2937" roughness={0.5} />
              </mesh>
              {[0, 1, 2].map((i) => (
                <mesh key={i} rotation={[0, 0, (i * Math.PI) / 3]}>
                  <boxGeometry args={[0.03, 0.36, 0.03]} />
                  <meshStandardMaterial color="#1f2937" roughness={0.6} />
                </mesh>
              ))}
            </group>
          </group>
          {/* A-pillars */}
          <mesh position={[0.76, 1.02, 0.5]} rotation={[0, 0, -0.3]} material={trimMaterial}>
            <boxGeometry args={[0.07, 0.5, 0.07]} />
          </mesh>
          <mesh position={[-0.76, 1.02, 0.5]} rotation={[0, 0, 0.3]} material={trimMaterial}>
            <boxGeometry args={[0.07, 0.5, 0.07]} />
          </mesh>
        </group>
      </group>

      {/* --------------------------------------------------------- wheels */}
      {WHEEL_POSITIONS.map((w, i) => (
        <group
          key={i}
          position={[w.x, 0.345, w.z]}
          ref={(el) => {
            wheelSteerRefs.current[i] = el;
          }}
        >
          <group
            ref={(el) => {
              wheelSpinRefs.current[i] = el;
            }}
          >
            <mesh geometry={SHARED.wheelTire} material={tireMaterial} rotation={[0, 0, Math.PI / 2]} castShadow />
            <mesh geometry={SHARED.wheelRim} material={rimMaterial} rotation={[0, 0, Math.PI / 2]} />
            {[0, 1, 2, 3, 4].map((s) => (
              <mesh
                key={s}
                geometry={SHARED.spoke}
                material={rimMaterial}
                rotation={[(s * Math.PI) / 2.5, 0, 0]}
              />
            ))}
          </group>
        </group>
      ))}
    </group>
  );
}
