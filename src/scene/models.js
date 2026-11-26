// Procedural geometry for the road, vehicles, signs and gates.
// Everything here is plain three.js — no external models or textures.

import * as THREE from "three";
import { ROAD } from "../game/constants.js";

// ---------------------------------------------------------------------------
// Road chunks
// ---------------------------------------------------------------------------

const CHUNK_SEGMENTS = 10;

function frameAt(road, s) {
  const h = road.heading(s);
  const p = road.posAt(s, {});
  return {
    x: p.x,
    y: p.y,
    z: p.z,
    rx: -Math.cos(h),
    rz: Math.sin(h),
  };
}

function pushStrip(road, s0, s1, tLeft, tRight, yOff) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= CHUNK_SEGMENTS; i++) {
    const s = s0 + ((s1 - s0) * i) / CHUNK_SEGMENTS;
    const f = frameAt(road, s);
    positions.push(
      f.x + f.rx * tLeft,
      f.y + yOff,
      f.z + f.rz * tLeft,
      f.x + f.rx * tRight,
      f.y + yOff,
      f.z + f.rz * tRight
    );
    uvs.push(0, s / 6, 1, s / 6);
  }
  for (let i = 0; i < CHUNK_SEGMENTS; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  return { positions, uvs, indices };
}

function pushDashQuads(road, positions, indices, t, width, s0, s1, yOff) {
  const period = 13;
  const dashLength = 4.5;
  let start = Math.floor(s0 / period) * period;
  while (start < s1) {
    const dashStart = Math.max(start, s0);
    const dashEnd = Math.min(start + dashLength, s1);
    if (dashEnd - dashStart > 0.4) {
      const f0 = frameAt(road, dashStart);
      const f1 = frameAt(road, dashEnd);
      const base = positions.length / 3;
      const half = width / 2;
      const corners = [
        [f0, t - half],
        [f0, t + half],
        [f1, t - half],
        [f1, t + half],
      ];
      for (const [f, tt] of corners) {
        positions.push(f.x + f.rx * tt, f.y + yOff, f.z + f.rz * tt);
      }
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    start += period;
  }
}

function buildBarrier(road, s0, s1, t, yBottom, yTop) {
  const positions = [];
  const indices = [];
  for (let i = 0; i <= CHUNK_SEGMENTS; i++) {
    const s = s0 + ((s1 - s0) * i) / CHUNK_SEGMENTS;
    const f = frameAt(road, s);
    positions.push(
      f.x + f.rx * t,
      f.y + yBottom,
      f.z + f.rz * t,
      f.x + f.rx * t,
      f.y + yTop,
      f.z + f.rz * t
    );
  }
  for (let i = 0; i < CHUNK_SEGMENTS; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  return { positions, indices };
}

function mergeGeoms(parts) {
  let vertexCount = 0;
  let indexCount = 0;
  for (const part of parts) {
    vertexCount += part.positions.length / 3;
    indexCount += part.indices.length;
  }
  const positions = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(indexCount);
  let vOffset = 0;
  let pOffset = 0;
  let iOffset = 0;
  for (const part of parts) {
    positions.set(part.positions, pOffset);
    const vBase = vOffset / 3;
    for (let i = 0; i < part.indices.length; i++) indices[iOffset + i] = part.indices[i] + vBase;
    pOffset += part.positions.length;
    vOffset += part.positions.length;
    iOffset += part.indices.length;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** Build all geometry for one road chunk, in world coordinates. */
export function buildRoadChunk(road, s0, s1) {
  const roadStrip = pushStrip(road, s0, s1, -ROAD.pavedEdge, ROAD.pavedEdge, 0);
  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute("position", new THREE.Float32BufferAttribute(roadStrip.positions, 3));
  roadGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(roadStrip.uvs, 2));
  roadGeometry.setIndex(roadStrip.indices);
  roadGeometry.computeVertexNormals();

  // Wide terrain shelf, slightly below the tarmac.
  const terrainStrip = pushStrip(road, s0, s1, -ROAD.terrainHalfWidth, ROAD.terrainHalfWidth, -0.35);
  const terrainGeometry = new THREE.BufferGeometry();
  terrainGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(terrainStrip.positions, 3)
  );
  terrainGeometry.setIndex(terrainStrip.indices);
  terrainGeometry.computeVertexNormals();

  // Solid white edge lines.
  const whiteParts = [];
  for (const side of [-1, 1]) {
    whiteParts.push(pushStrip(road, s0, s1, side * 11.32, side * 11.5, 0.012));
  }
  const white = [];
  const whiteIdx = [];
  for (const part of whiteParts) {
    const base = white.length / 3;
    white.push(...part.positions);
    for (const idx of part.indices) whiteIdx.push(idx + base);
  }
  // Dashed lane dividers.
  for (const side of [-1, 1]) {
    for (const t of [4.1, 7.7]) {
      pushDashQuads(road, white, whiteIdx, side * t, 0.14, s0, s1, 0.012);
    }
  }
  const whiteGeometry = new THREE.BufferGeometry();
  whiteGeometry.setAttribute("position", new THREE.Float32BufferAttribute(white, 3));
  whiteGeometry.setIndex(whiteIdx);
  whiteGeometry.computeVertexNormals();

  // Median double line (yellow). Our carriageway side only, on the barrier face.
  const yellowParts = [];
  for (const side of [-1, 1]) {
    yellowParts.push(pushStrip(road, s0, s1, side * 0.62, side * 0.78, 0.012));
  }
  const yellow = [];
  const yellowIdx = [];
  for (const part of yellowParts) {
    const base = yellow.length / 3;
    yellow.push(...part.positions);
    for (const idx of part.indices) yellowIdx.push(idx + base);
  }
  const yellowGeometry = new THREE.BufferGeometry();
  yellowGeometry.setAttribute("position", new THREE.Float32BufferAttribute(yellow, 3));
  yellowGeometry.setIndex(yellowIdx);
  yellowGeometry.computeVertexNormals();

  // Guard rails on both shoulders.
  const railParts = [];
  for (const side of [-1, 1]) {
    railParts.push(buildBarrier(road, s0, s1, side * ROAD.railOffset, 0.35, 1.0));
    railParts.push(buildBarrier(road, s0, s1, side * (ROAD.railOffset + 0.07), 0.35, 1.0));
  }
  const railGeometry = mergeGeoms(railParts);

  // Concrete median barrier: two faces + a top strip.
  const medianParts = [];
  for (const side of [-1, 1]) {
    medianParts.push(buildBarrier(road, s0, s1, side * ROAD.medianHalfWidth, 0.0, 0.9));
  }
  medianParts.push(pushStrip(road, s0, s1, -ROAD.medianHalfWidth, ROAD.medianHalfWidth, 0.9));
  const medianGeometry = mergeGeoms(medianParts);

  return {
    road: roadGeometry,
    terrain: terrainGeometry,
    white: whiteGeometry,
    yellow: yellowGeometry,
    rails: railGeometry,
    median: medianGeometry,
  };
}

// ---------------------------------------------------------------------------
// Cars
// ---------------------------------------------------------------------------

function extrudedProfile(points, width, bevel = 0.045) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    steps: 1,
    curveSegments: 4,
  });
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(width / 2, 0, 0);
  geometry.computeVertexNormals();
  return geometry;
}

/** Player car body geometry: lower hull and greenhouse. */
export function createBodyGeometries() {
  const lower = extrudedProfile(
    [
      [2.18, 0.26],
      [2.2, 0.5],
      [2.08, 0.62],
      [1.58, 0.7],
      [0.98, 0.76],
      [-1.1, 0.8],
      [-1.95, 0.8],
      [-2.16, 0.66],
      [-2.18, 0.42],
      [-2.1, 0.26],
    ],
    1.78,
    0.06
  );
  const cabin = extrudedProfile(
    [
      [0.98, 0.76],
      [0.34, 1.2],
      [-0.72, 1.22],
      [-1.32, 0.8],
    ],
    1.56,
    0.04
  );
  return { lower, cabin };
}

export const SHARED = {
  wheelTire: new THREE.CylinderGeometry(0.345, 0.345, 0.25, 22),
  wheelRim: new THREE.CylinderGeometry(0.225, 0.225, 0.26, 18),
  spoke: new THREE.BoxGeometry(0.05, 0.38, 0.06),
  trafficBody: new THREE.BoxGeometry(1, 1, 1),
  trafficWheel: new THREE.CylinderGeometry(0.33, 0.33, 0.22, 14),
  pole: new THREE.CylinderGeometry(0.09, 0.12, 1, 7),
  lampArm: new THREE.BoxGeometry(2.2, 0.12, 0.12),
  lampHead: new THREE.BoxGeometry(0.55, 0.14, 0.3),
  treeTrunk: new THREE.CylinderGeometry(0.18, 0.26, 2.4, 6),
  treeCrown: new THREE.ConeGeometry(1.7, 4.2, 7),
  gatePost: new THREE.BoxGeometry(0.22, 1, 0.22),
  gateBeam: new THREE.BoxGeometry(1, 0.5, 0.22),
};

export const signTextureCache = new Map();

export function makeSignTexture(limit) {
  if (signTextureCache.has(limit)) return signTextureCache.get(limit);
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.47, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = size * 0.085;
  ctx.strokeStyle = "#dc2626";
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#0f172a";
  ctx.font = `bold ${size * 0.4}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(limit), size / 2, size / 2 + size * 0.02);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  signTextureCache.set(limit, texture);
  return texture;
}

/** Procedural asphalt roughness texture (shared by every road chunk). */
export function makeAsphaltTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#6b7280";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 26000; i++) {
    const v = 70 + Math.random() * 110;
    ctx.fillStyle = `rgba(${v},${v},${v},${0.16 + Math.random() * 0.22})`;
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 8);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
