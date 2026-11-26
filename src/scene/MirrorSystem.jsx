import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

const scratch = {};
const local = new THREE.Vector3();

function placeCamera(camera, carWorld, heading, x, y, z, lookX, lookY, lookZ) {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  camera.position.set(
    carWorld.x - cos * x + sin * z,
    carWorld.y + y,
    carWorld.z + sin * x + cos * z
  );
  local.set(
    carWorld.x - cos * lookX + sin * lookZ,
    carWorld.y + lookY,
    carWorld.z + sin * lookX + cos * lookZ
  );
  camera.lookAt(local);
  camera.updateMatrixWorld();
}

export default function MirrorSystem({ engine }) {
  const { gl, scene, camera } = useThree();
  const [quality, setQuality] = useState(engine.settings.mirrorQuality);
  const groupRef = useRef();
  const quadRefs = useRef({});
  const frame = useRef(0);

  useEffect(
    () =>
      engine.subscribeHud(() => {
        setQuality(engine.settings.mirrorQuality);
      }),
    [engine]
  );

  const targets = useMemo(() => {
    const high = quality !== "low";
    const make = (w, h) =>
      new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
      });
    const rear = make(high ? 512 : 320, high ? 160 : 96);
    const left = make(high ? 256 : 160, high ? 128 : 80);
    const right = make(high ? 256 : 160, high ? 128 : 80);
    for (const rt of [rear, left, right]) {
      rt.texture.wrapS = THREE.RepeatWrapping;
      rt.texture.repeat.x = -1;
      rt.texture.offset.x = 1;
    }
    return { rear, left, right };
  }, [quality]);

  const cameras = useMemo(() => {
    return {
      rear: new THREE.PerspectiveCamera(38, targets.rear.width / targets.rear.height, 0.3, 700),
      left: new THREE.PerspectiveCamera(52, targets.left.width / targets.left.height, 0.2, 400),
      right: new THREE.PerspectiveCamera(52, targets.right.width / targets.right.height, 0.2, 400),
    };
  }, [targets]);

  useEffect(
    () => () => {
      targets.rear.dispose();
      targets.left.dispose();
      targets.right.dispose();
    },
    [targets]
  );

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const show =
      engine.settings.mirrors &&
      engine.mode !== "menu" &&
      engine.camera === "cockpit";
    group.visible = show;
    if (!show) return;

    frame.current += 1;
    const v = engine.vehicle;
    const road = engine.road;
    const carWorld = road.toWorld(v.s, v.t, scratch);
    const heading = v.heading;

    // Screen-space placement of the mirror displays.
    const dist = 1;
    const H = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const W = H * camera.aspect;
    group.position.copy(camera.position);
    group.quaternion.copy(camera.quaternion);

    const place = (key, x, y, width, height) => {
      const mesh = quadRefs.current[key];
      if (!mesh) return;
      mesh.position.set(x, y, -dist);
      mesh.scale.set(width, height, 1);
    };
    place("rear", 0, H * 0.3, W * 0.26, H * 0.088);
    place("left", -W * 0.335, H * 0.17, W * 0.165, H * 0.058);
    place("right", W * 0.335, H * 0.17, W * 0.165, H * 0.058);

    // Render: rear every frame, sides alternating.
    const overlayWasVisible = group.visible;
    group.visible = false;

    const renderTo = (rt, cam) => {
      gl.setRenderTarget(rt);
      gl.render(scene, cam);
      gl.setRenderTarget(null);
    };

    placeCamera(cameras.rear, carWorld, heading, 0, 1.45, -0.2, 0, 1.1, -24);
    renderTo(targets.rear, cameras.rear);

    if (frame.current % 2 === 0) {
      placeCamera(cameras.left, carWorld, heading, 1.12, 0.86, 0.35, 3.2, 0.5, -16);
      renderTo(targets.left, cameras.left);
    } else {
      placeCamera(cameras.right, carWorld, heading, -1.12, 0.86, 0.35, -3.2, 0.5, -16);
      renderTo(targets.right, cameras.right);
    }

    group.visible = overlayWasVisible;
    void delta;
    void state;
  });

  const materialFor = (rt) =>
    new THREE.MeshBasicMaterial({
      map: rt.texture,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });

  const materials = useMemo(
    () => ({
      rear: materialFor(targets.rear),
      left: materialFor(targets.left),
      right: materialFor(targets.right),
    }),
    [targets]
  );

  useEffect(
    () => () => {
      materials.rear.dispose();
      materials.left.dispose();
      materials.right.dispose();
    },
    [materials]
  );

  return (
    <group ref={groupRef} visible={false}>
      <mesh
        ref={(el) => {
          quadRefs.current.rear = el;
        }}
        material={materials.rear}
        renderOrder={1000}
        frustumCulled={false}
      >
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh
        ref={(el) => {
          quadRefs.current.left = el;
        }}
        material={materials.left}
        renderOrder={1000}
        frustumCulled={false}
      >
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh
        ref={(el) => {
          quadRefs.current.right = el;
        }}
        material={materials.right}
        renderOrder={1000}
        frustumCulled={false}
      >
        <planeGeometry args={[1, 1]} />
      </mesh>
    </group>
  );
}
