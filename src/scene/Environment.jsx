import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const COLORS = {
  dayTop: new THREE.Color("#1c4ed8"),
  dayHorizon: new THREE.Color("#bcd7f5"),
  duskTop: new THREE.Color("#24246b"),
  duskHorizon: new THREE.Color("#f9772f"),
  nightTop: new THREE.Color("#050a14"),
  nightHorizon: new THREE.Color("#101a2c"),
  overcastTop: new THREE.Color("#3a4657"),
  overcastHorizon: new THREE.Color("#77828f"),
  sunLow: new THREE.Color("#ff9a4d"),
  sunHigh: new THREE.Color("#fff6e8"),
  moon: new THREE.Color("#c3d2ff"),
  ambNight: new THREE.Color("#2b3852"),
  ambDay: new THREE.Color("#cfe3ff"),
};

const topColor = new THREE.Color();
const horizonColor = new THREE.Color();
const lightColor = new THREE.Color();
const ambientColor = new THREE.Color();
const sunDir = new THREE.Vector3();
const carPos = new THREE.Vector3();
const forward = new THREE.Vector3();
const targetPos = new THREE.Vector3();

const SKY_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uGlow;
  varying vec3 vWorldPos;
  void main() {
    vec3 dir = normalize(vWorldPos - cameraPosition);
    float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(uHorizon, uTop, pow(h, 0.85));
    float sun = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sun, 220.0) * uGlow * 1.8;
    col += uSunColor * pow(sun, 7.0) * uGlow * 0.28;
    // Ground haze below the horizon.
    col = mix(col, uHorizon * 0.55, smoothstep(0.42, 0.2, h));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const PRECIP_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uHeight;
  uniform float uLength;
  uniform float uSlant;
  uniform vec3 uCenter;
  attribute float aSide;
  attribute float aSpeed;
  void main() {
    vec3 p = position;
    float fall = mod(p.y - uTime * uSpeed * aSpeed, uHeight);
    p.y = fall + uCenter.y - 5.0 - aSide * uLength;
    p.x += uCenter.x + aSide * uSlant;
    p.z += uCenter.z;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const PRECIP_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  void main() {
    gl_FragColor = vec4(uColor, uOpacity);
  }
`;

function makePrecipGeometry(count, spread = 72, height = 44) {
  const positions = new Float32Array(count * 2 * 3);
  const sides = new Float32Array(count * 2);
  const speeds = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * spread;
    const y = Math.random() * height;
    const z = (Math.random() - 0.5) * spread;
    const speed = 0.75 + Math.random() * 0.55;
    for (let s = 0; s < 2; s++) {
      const idx = (i * 2 + s) * 3;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;
      sides[i * 2 + s] = s;
      speeds[i * 2 + s] = speed;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSide", new THREE.BufferAttribute(sides, 1));
  geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
  return geometry;
}

function Precipitation({ engine, kind }) {
  const meshRef = useRef();
  const material = useMemo(() => {
    const rain = kind === "rain";
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: rain ? 36 : 4.2 },
        uHeight: { value: 44 },
        uLength: { value: rain ? 1.6 : 0.09 },
        uSlant: { value: rain ? 0.55 : 0.02 },
        uCenter: { value: new THREE.Vector3() },
        uColor: { value: new THREE.Color(rain ? "#9fc4ff" : "#eef4ff") },
        uOpacity: { value: 0 },
      },
      vertexShader: PRECIP_VERTEX,
      fragmentShader: PRECIP_FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
  }, [kind]);

  const geometry = useMemo(
    () => makePrecipGeometry(kind === "rain" ? 1700 : 900),
    [kind]
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );

  useFrame((state) => {
    const weather = engine.weather;
    const isRain = kind === "rain";
    const intensity = isRain
      ? weather === "storm"
        ? 1
        : weather === "rain"
          ? 0.8
          : 0
      : weather === "snow"
        ? 0.9
        : 0;
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uOpacity.value = intensity * (isRain ? 0.55 : 0.75);
    material.uniforms.uCenter.value.copy(carPos);
    if (meshRef.current) meshRef.current.visible = intensity > 0.02;
  });

  return (
    <lineSegments
      ref={meshRef}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={5}
    />
  );
}

export default function Environment({ engine }) {
  const { scene, camera } = useThree();
  const skyRef = useRef();
  const sunRef = useRef();
  const ambientRef = useRef();
  const hemiRef = useRef();
  const targetRef = useRef();

  const skyGeometry = useMemo(() => new THREE.SphereGeometry(880, 32, 20), []);
  const skyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: new THREE.Color("#1c4ed8") },
          uHorizon: { value: new THREE.Color("#bcd7f5") },
          uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
          uSunColor: { value: new THREE.Color("#fff6e8") },
          uGlow: { value: 1 },
        },
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    []
  );

  useEffect(() => {
    scene.fog = new THREE.FogExp2("#9fb6cf", 0.002);
    scene.background = new THREE.Color("#0a0f18");
    if (sunRef.current && targetRef.current) sunRef.current.target = targetRef.current;
    return () => {
      skyGeometry.dispose();
      skyMaterial.dispose();
      scene.fog = null;
    };
  }, [scene, skyGeometry, skyMaterial]);

  useFrame(() => {
    const road = engine.road;
    const v = engine.vehicle;
    const p = road.toWorld(v.s, v.t, {});
    const heading = road.heading(v.s) + v.yawRel;
    carPos.set(p.x, p.y, p.z);
    forward.set(Math.sin(heading), 0, Math.cos(heading));

    const weatherId = engine.weather;
    const weatherInfo = {
      rain: weatherId === "rain" || weatherId === "storm" ? (weatherId === "storm" ? 1 : 0.8) : 0,
      snow: weatherId === "snow" ? 1 : 0,
      fog: weatherId === "fog" ? 1 : weatherId === "snow" ? 0.4 : 0,
    };
    const hours = engine.displayTime;
    const angle = ((hours - 6) / 12) * Math.PI;
    const elev = Math.sin(angle);
    const azimuth = Math.cos(angle);
    const overcast = clamp01(
      Math.max(weatherInfo.rain * 0.85, weatherInfo.snow * 0.9, weatherInfo.fog * 0.9)
    );
    const day = smoothstep(0.02, 0.42, elev);
    const twilight = clamp01(1 - Math.abs(elev) / 0.32) * (1 - overcast * 0.7);

    topColor.copy(COLORS.nightTop).lerp(COLORS.dayTop, day);
    horizonColor
      .copy(COLORS.nightHorizon)
      .lerp(COLORS.duskHorizon, Math.max(twilight * 0.85, day * 0.15))
      .lerp(COLORS.dayHorizon, day * 0.85);
    topColor.lerp(COLORS.overcastTop, overcast * 0.75);
    horizonColor.lerp(COLORS.overcastHorizon, overcast * 0.75);

    const sunUp = elev > -0.04;
    if (sunUp) {
      sunDir.set(azimuth, Math.max(elev, 0.035), 0.38).normalize();
      lightColor.copy(COLORS.sunLow).lerp(COLORS.sunHigh, day);
    } else {
      sunDir.set(-azimuth * 0.35, 0.62, -0.5).normalize();
      lightColor.copy(COLORS.moon);
    }
    // Night is lit like a lit highway, not a black frame: the moon keeps a
    // usable key light and the ambient floor never drops to unreadable levels,
    // so the car body, wheels and lane markings stay visible from every camera.
    const lightIntensity = sunUp ? 0.18 + day * 1.5 + twilight * 0.4 : 0.52;

    const sun = sunRef.current;
    if (sun) {
      sun.color.copy(lightColor);
      sun.intensity = lightIntensity * (1 - overcast * 0.45);
      sun.position.set(
        carPos.x + sunDir.x * 110,
        carPos.y + sunDir.y * 110 + 12,
        carPos.z + sunDir.z * 110
      );
      sun.shadow.needsUpdate = true;
    }
    if (targetRef.current) {
      targetPos.copy(carPos).addScaledVector(forward, 18);
      targetPos.y = carPos.y;
      targetRef.current.position.copy(targetPos);
      targetRef.current.updateMatrixWorld();
    }

    if (ambientRef.current) {
      ambientColor.copy(COLORS.ambNight).lerp(COLORS.ambDay, day);
      ambientRef.current.color.copy(ambientColor);
      ambientRef.current.intensity = 0.42 + day * 0.4 - overcast * 0.06;
    }
    if (hemiRef.current) {
      hemiRef.current.intensity = 0.55 + day * 0.5;
      hemiRef.current.color.copy(horizonColor);
    }

    if (skyRef.current) {
      skyRef.current.position.copy(carPos);
      const uniforms = skyMaterial.uniforms;
      uniforms.uTop.value.copy(topColor);
      uniforms.uHorizon.value.copy(horizonColor);
      uniforms.uSunDir.value.copy(sunDir);
      uniforms.uSunColor.value.copy(lightColor);
      uniforms.uGlow.value = (1 - overcast * 0.92) * (0.2 + day * 0.55 + twilight * 1.1);
    }

    if (scene.fog) {
      scene.fog.color.copy(horizonColor);
      const baseDensity = weatherInfo.fog > 0.5 ? 0.02 : weatherId === "rain" ? 0.0044 : 0.0018;
      const nightBoost = sunUp ? 1 : 1.25;
      scene.fog.density = baseDensity * nightBoost;
    }
    if (scene.background && scene.background.isColor) scene.background.copy(horizonColor);

    // Keep the sky centred on the camera so the dome never ends.
    void camera;
  });

  return (
    <group>
      <ambientLight ref={ambientRef} intensity={0.45} />
      <hemisphereLight ref={hemiRef} intensity={0.6} groundColor="#1a2230" />
      <directionalLight
        ref={sunRef}
        castShadow
        position={[60, 90, 40]}
        intensity={1.4}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={320}
        shadow-camera-left={-70}
        shadow-camera-right={70}
        shadow-camera-top={70}
        shadow-camera-bottom={-70}
        shadow-bias={-0.0007}
        shadow-normalBias={0.02}
        shadow-autoUpdate={false}
      />
      <object3D ref={targetRef} />
      <mesh
        ref={skyRef}
        geometry={skyGeometry}
        material={skyMaterial}
        frustumCulled={false}
        renderOrder={-1000}
      />
      <Precipitation engine={engine} kind="rain" />
      <Precipitation engine={engine} kind="snow" />
    </group>
  );
}
