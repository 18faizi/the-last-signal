import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

/** Where the station lies, and the turn of the sky above it (hours). */
const LATITUDE = (78 * Math.PI) / 180;
const SIDEREAL_TIME = 18.9;

/** Right ascension (hours), declination (degrees), brightness, warmth 0..1. */
type Star = readonly [ra: number, dec: number, magnitude: number, warmth: number];

/** The bright stars a northerner would look for, where they really stand. */
const KNOWN: readonly Star[] = [
  // The Plough, and the Little Bear with the pole star
  ...([
    [11.06, 61.75, 1.8, 0.7],
    [11.03, 56.38, 2.4, 0.2],
    [11.9, 53.69, 2.4, 0.2],
    [12.26, 57.03, 3.3, 0.2],
    [12.9, 55.96, 1.8, 0.2],
    [13.4, 54.93, 2.2, 0.2],
    [13.79, 49.31, 1.9, 0.1],
    [2.53, 89.26, 2.0, 0.5],
    [14.85, 74.16, 2.1, 0.8],
    [15.35, 71.83, 3.0, 0.2],
    [17.54, 86.59, 4.3, 0.2],
    [16.77, 82.04, 4.2, 0.6],
    [15.73, 77.79, 4.3, 0.2],
    [16.29, 75.76, 4.9, 0.3],
  ] as const),
  // Cassiopeia, Cepheus
  ...([
    [0.15, 59.15, 2.3, 0.4],
    [0.68, 56.54, 2.2, 0.7],
    [0.95, 60.72, 2.5, 0.1],
    [1.43, 60.24, 2.7, 0.2],
    [1.91, 63.67, 3.4, 0.1],
    [21.31, 62.59, 2.5, 0.2],
    [21.48, 70.56, 3.2, 0.1],
    [23.66, 77.63, 3.2, 0.7],
  ] as const),
  // The summer triangle, with the Swan and the Lyre
  ...([
    [18.62, 38.78, 0.0, 0.2],
    [20.69, 45.28, 1.3, 0.2],
    [20.37, 40.26, 2.2, 0.4],
    [19.51, 27.96, 3.1, 0.7],
    [20.77, 33.97, 2.5, 0.7],
    [19.75, 45.13, 2.9, 0.1],
    [19.85, 8.87, 0.8, 0.3],
    [18.83, 33.36, 3.5, 0.2],
    [18.98, 32.69, 3.3, 0.1],
  ] as const),
  // Perseus, Andromeda, Pegasus, the Ram
  ...([
    [3.41, 49.86, 1.8, 0.4],
    [3.14, 40.96, 2.1, 0.1],
    [0.14, 29.09, 2.1, 0.1],
    [1.16, 35.62, 2.1, 0.9],
    [2.06, 42.33, 2.2, 0.7],
    [23.06, 28.08, 2.4, 0.9],
    [23.08, 15.21, 2.5, 0.1],
    [0.22, 15.18, 2.8, 0.1],
    [2.12, 23.46, 2.0, 0.7],
  ] as const),
  // Capella, Aldebaran, the Twins, Arcturus, the Crown, the Lion, the Dragon
  ...([
    [5.28, 46.0, 0.1, 0.55],
    [5.99, 44.95, 1.9, 0.2],
    [4.6, 16.51, 0.9, 0.9],
    [7.58, 31.89, 1.6, 0.2],
    [7.76, 28.03, 1.1, 0.7],
    [14.26, 19.18, 0.0, 0.8],
    [15.58, 26.71, 2.2, 0.2],
    [10.14, 11.97, 1.4, 0.1],
    [17.94, 51.49, 2.2, 0.8],
    [17.51, 52.3, 2.8, 0.6],
    [16.4, 61.51, 2.7, 0.6],
    [5.63, 28.61, 1.7, 0.1],
  ] as const),
  // The Seven Sisters
  ...([
    [3.79, 24.11, 2.9, 0.1],
    [3.82, 24.05, 3.6, 0.1],
    [3.75, 24.11, 3.7, 0.1],
    [3.76, 24.37, 3.9, 0.1],
    [3.77, 23.95, 4.2, 0.1],
  ] as const),
];

/** Direction of a place in the sky: north is +Z, east is +X. */
export function towards(ra: number, dec: number): Vector3 {
  const hour = ((SIDEREAL_TIME - ra) * Math.PI) / 12;
  const d = (dec * Math.PI) / 180;
  const [sl, cl] = [Math.sin(LATITUDE), Math.cos(LATITUDE)];
  return new Vector3(
    -Math.cos(d) * Math.sin(hour),
    sl * Math.sin(d) + cl * Math.cos(d) * Math.cos(hour),
    cl * Math.sin(d) - sl * Math.cos(d) * Math.cos(hour),
  );
}

/** The same faint stars every night: numbers from 0 to 1 in a fixed order. */
function chance(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Faint stars: each magnitude has three times as many as the one before. */
export function faintStars(count: number): { direction: Vector3; star: Star }[] {
  const random = chance(1977);
  const galaxy = towards(12.857, 27.13);
  const found: { direction: Vector3; star: Star }[] = [];
  while (found.length < count) {
    const y = random();
    const turn = random() * Math.PI * 2;
    const flat = Math.sqrt(1 - y * y);
    const direction = new Vector3(Math.sin(turn) * flat, y, Math.cos(turn) * flat);
    const off = Vector3.Dot(direction, galaxy) / 0.24;
    if (random() > 0.32 + 0.68 * Math.exp(-off * off)) continue;
    const magnitude = 6 + Math.log10(1 - random() * (1 - 10 ** (-0.48 * 3.6))) / 0.48;
    found.push({ direction, star: [0, 0, magnitude, random() ** 1.3] });
  }
  return found;
}

/** Every star as its own point of light: sharp at any size, true overhead. */
export function buildStars(scene: Scene, radius: number, faint: number, scale = 1): Mesh {
  const data = new VertexData();
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const all = [
    ...KNOWN.map((star) => ({ direction: towards(star[0], star[1]), star })),
    ...faintStars(faint),
  ];
  for (const {
    direction,
    star: [, , magnitude, warmth],
  } of all) {
    if (direction.y < 0.015) continue;
    // Low stars shine through more air: dimmer and yellower.
    const air = Math.exp(-0.13 / Math.max(0.04, direction.y));
    const light = 10 ** (-0.4 * (magnitude - 1)) * air;
    const level = Math.min(1, 0.2 + 0.85 * light ** 0.5);
    const size = scale * radius * (0.0021 + 0.0021 * Math.min(1.6, light) ** 0.5);
    const side = Vector3.Cross(Vector3.Up(), direction).normalize().scale(size);
    const up = Vector3.Cross(direction, side.clone().normalize()).scale(size);
    const middle = direction.scale(radius);
    const start = positions.length / 3;
    const warm = warmth * 0.55 + (1 - air) * 0.35;
    const tone = [
      0.74 + 0.26 * Math.min(1, warm * 2),
      0.86 + 0.06 * Math.min(1, warm * 2) - 0.2 * Math.max(0, warm - 0.4),
      1 - 0.62 * Math.max(0, warm - 0.12),
    ];
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      positions.push(
        middle.x + side.x * a + up.x * b,
        middle.y + side.y * a + up.y * b,
        middle.z + side.z * a + up.z * b,
      );
      uvs.push((a + 1) / 2, (b + 1) / 2);
      colors.push(...tone.map((c) => c * level), 1);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  data.positions = positions;
  data.uvs = uvs;
  data.colors = colors;
  data.indices = indices;
  const mesh = new Mesh('sky-stars', scene);
  data.applyToMesh(mesh);

  const point = new DynamicTexture('sky-star', 32, scene, true);
  const ctx = point.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 32, 32);
  const glow = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  for (const [at, level] of [
    [0, 1],
    [0.25, 0.86],
    [0.45, 0.42],
    [0.7, 0.09],
    [1, 0],
  ] as const) {
    const v = Math.round(level * 255);
    glow.addColorStop(at, `rgb(${v} ${v} ${v})`);
  }
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 32, 32);
  point.update();

  const material = new StandardMaterial('sky-stars', scene);
  material.diffuseTexture = point;
  material.emissiveColor = Color3.White();
  material.specularColor = Color3.Black();
  material.disableLighting = true;
  material.disableDepthWrite = true;
  material.backFaceCulling = false;
  material.alphaMode = Constants.ALPHA_ADD;
  material.alpha = 0.999;
  mesh.material = material;
  return mesh;
}
