import { nth } from './nth';
import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { SHADOWLESS, type LightZone } from './StationLights';
import { SURFACES, type SurfaceMaterials } from './Surfaces';

type Rect = readonly [minX: number, minZ: number, maxX: number, maxZ: number];

/** Buildings: the ground passes below their floors. */
const FOOTPRINTS: readonly Rect[] = [
  [-10.2, 11.8, 10.2, 27.2],
  [39.8, -6.2, 54.2, 6.2],
  [37.8, -24.2, 58.2, -9.8],
  [19.8, -22.2, 34.2, -11.8],
  [-20.15, 3.85, -11.85, 11.15],
];

/** Cleared walkways; the snow is banked along their edges. */
const PATHS: readonly Rect[] = [
  [-65, -4.6, -19, 4.6],
  [-19.5, -1.6, 61, 1.6],
  [-3.6, 1, -0.4, 12],
  [41.4, -10, 44.6, 1],
  [-14, 1, -10.5, 3.9],
  [22, -26, 25, -22],
  [23, -26, 38, -24],
  [50, -28, 58, -24],
  [41.5, -7, 45, -5.8],
];

/** Snow drifts against fences as well as walls. */
const FENCES: readonly Rect[] = [
  [-19, 31.9, 81, 32.1],
  [-19, -32.1, 81, -31.9],
  [61.9, -32, 62.1, 32],
  [-20.1, 7, -19.9, 32],
  [-20.1, -32, -19.9, -7],
];

const X0 = -300;
const X1 = 320;
const Z0 = -300;
const Z1 = 300;

function distance([minX, minZ, maxX, maxZ]: Rect, x: number, z: number): number {
  const dx = Math.max(minX - x, 0, x - maxX);
  const dz = Math.max(minZ - z, 0, z - maxZ);
  return Math.hypot(dx, dz);
}

/** How far a point lies inside a rectangle; zero outside. */
function inset([minX, minZ, maxX, maxZ]: Rect, x: number, z: number): number {
  return Math.max(0, Math.min(x - minX, maxX - x, z - minZ, maxZ - z));
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function hash(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = smooth(0, 1, x - xi);
  const fz = smooth(0, 1, z - zi);
  const top = hash(xi, zi) * (1 - fx) + hash(xi + 1, zi) * fx;
  const bottom = hash(xi, zi + 1) * (1 - fx) + hash(xi + 1, zi + 1) * fx;
  return top * (1 - fz) + bottom * fz;
}

const fbm = (x: number, z: number): number =>
  noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3) * 0.17;

/** Visual ground height; the walking surface itself stays level at zero. */
export function groundHeight(x: number, z: number): number {
  const building = Math.min(...FOOTPRINTS.map((r) => distance(r, x, z)));
  if (building === 0) return -0.35;
  const wobble = (fbm(x * 0.9, z * 0.9) - 0.5) * 0.9;
  const path = Math.min(...PATHS.map((r) => distance(r, x, z))) + wobble;
  const wall = Math.min(building, ...FENCES.map((r) => distance(r, x, z)));

  // Beyond the perimeter, and beside the approach road, the land climbs.
  const east = x > -20;
  const climb = east
    ? Math.max(0, x - 64, Math.abs(z) - 34)
    : Math.max(0, Math.abs(z) - 11.2, -63.6 - x);
  const near = Math.min(climb, 50);
  const cliff = east ? near * 0.16 : 5.2 * smooth(0, 2.6, climb) + Math.max(0, near - 2) * 0.3;
  const rough = climb > 0 ? (fbm(x * 0.13, z * 0.13) - 0.35) * Math.min(climb, 30) * 0.42 : 0;

  // Mountains close off the horizon on every side.
  const ridge = 1 - Math.abs(2 * fbm(x * 0.0125 + 7, z * 0.0125 + 3) - 1);
  const spurs = 1 - Math.abs(2 * fbm(x * 0.04, z * 0.04) - 1);
  const range = climb > 25 ? smooth(25, 190, climb) * (8 + 66 * ridge ** 2.2 + 15 * spurs ** 2) : 0;

  let height = 0.015 + fbm(x * 0.35, z * 0.35) * 0.07;
  height += 0.34 * Math.exp(-wall / 0.55) * smooth(0.4, 2, path) * (0.45 + fbm(x, z));
  height += 0.12 * Math.exp(-(((path - 0.55) / 0.38) ** 2));
  height = path < 0.25 ? -0.12 + 0.12 * smooth(-0.25, 0.25, path) : height;
  return height + cliff + rough + range;
}

const TILES_X = 8;
const TILES_Z = 6;

interface Layer {
  readonly p: number[];
  readonly n: number[];
  readonly uv: number[];
  readonly c: number[];
  readonly i: number[];
  readonly seen: Map<number, number>;
}

/** Snowfield with trodden paths, banks, drifts and the surrounding hills. */
export function buildTerrain(
  scene: Scene,
  materials: SurfaceMaterials,
  zone: LightZone,
  detail: number,
): Mesh[] {
  const axis = (from: number, to: number, fineFrom: number, fineTo: number): number[] => {
    const values: number[] = [];
    for (let v = from; v < to;) {
      values.push(v);
      const away = Math.max(fineFrom - v, v - fineTo);
      v += (away < 0 ? 0.5 : 1.6 + away * 0.028) / detail;
    }
    values.push(to);
    return values;
  };
  const xs = axis(X0, X1, -67, 63);
  const zs = axis(Z0, Z1, -33, 33);
  const heights = xs.map((x) => zs.map((z) => groundHeight(x, z)));
  const at = (i: number, j: number): number =>
    nth(
      nth(heights, Math.min(xs.length - 1, Math.max(0, i))),
      Math.min(zs.length - 1, Math.max(0, j)),
    );
  const slopeX = (i: number, j: number): number =>
    (at(i + 1, j) - at(i - 1, j)) /
    Math.max(0.5, (xs[i + 1] ?? nth(xs, i)) - (xs[i - 1] ?? nth(xs, i)));
  const slopeZ = (i: number, j: number): number =>
    (at(i, j + 1) - at(i, j - 1)) /
    Math.max(0.5, (zs[j + 1] ?? nth(zs, j)) - (zs[j - 1] ?? nth(zs, j)));

  // Snow covers everything; bare road and rock are blended over it.
  const cover: Readonly<Record<'snow' | 'road' | 'rock', (i: number, j: number) => number>> = {
    snow: () => 1,
    road: (i, j) => {
      const x = nth(xs, i);
      const z = nth(zs, j);
      if (at(i, j) < -0.3) return 0;
      const edge = Math.min(...PATHS.map((r) => distance(r, x, z)));
      const core = Math.max(...PATHS.map((r) => inset(r, x, z)));
      const patchy = fbm(x * 0.8 + 40, z * 0.8);
      return edge > 0 ? 0 : smooth(0, 1.5, core) * smooth(0.22, 0.62, patchy + core * 0.09);
    },
    rock: (i, j) => {
      if (at(i, j) < 0.35) return 0;
      const slope = Math.hypot(slopeX(i, j), slopeZ(i, j));
      const far = Math.max(0, Math.hypot(nth(xs, i) - 20, nth(zs, j)) - 90) * 0.012;
      return smooth(
        0.62 + far,
        1.15 + far,
        slope + (fbm(nth(xs, i) * 0.5, nth(zs, j) * 0.5) - 0.5) * 0.9,
      );
    },
  };

  const meshes: Mesh[] = [];
  for (const surface of ['snow', 'rock', 'road'] as const) {
    const weights = xs.map((_, i) => zs.map((_z, j) => cover[surface](i, j)));
    let material = materials.get(surface, zone);
    if (surface !== 'snow') {
      material = material.clone(`${material.name}-overlay`) ?? material;
      material.zOffset = -1;
    }
    // Tiles let the engine skip whatever is behind the player.
    for (let ci = 0; ci < TILES_X; ci++) {
      for (let cj = 0; cj < TILES_Z; cj++) {
        const from = (n: number, count: number, tiles: number): number =>
          Math.round((n * (count - 1)) / tiles);
        buildTile(
          surface,
          weights,
          material,
          from(ci, xs.length, TILES_X),
          from(ci + 1, xs.length, TILES_X),
          from(cj, zs.length, TILES_Z),
          from(cj + 1, zs.length, TILES_Z),
        );
      }
    }
  }
  return meshes;

  function buildTile(
    surface: 'snow' | 'rock' | 'road',
    weights: readonly (readonly number[])[],
    material: Material,
    i0: number,
    i1: number,
    j0: number,
    j1: number,
  ): void {
    const layer: Layer = { p: [], n: [], uv: [], c: [], i: [], seen: new Map() };
    const vertex = (i: number, j: number): number => {
      const id = i * zs.length + j;
      const known = layer.seen.get(id);
      if (known !== undefined) return known;
      const x = nth(xs, i);
      const z = nth(zs, j);
      const y = at(i, j);
      const nx = -slopeX(i, j);
      const nz = -slopeZ(i, j);
      const length = Math.hypot(nx, 1, nz);
      const index = layer.p.length / 3;
      const { tile } = SURFACES[surface];
      layer.p.push(x, y, z);
      layer.n.push(nx / length, 1 / length, nz / length);
      // Rock faces are steep, so their texture runs up the slope.
      if (surface === 'rock') layer.uv.push((x + z * 0.6) / tile, (y * 1.7 + z * 0.8) / tile);
      else layer.uv.push(x / tile, z / tile);
      const shade = 0.82 + fbm(x * 0.2, z * 0.2) * 0.3;
      layer.c.push(shade, shade, shade, nth(nth(weights, i), j));
      layer.seen.set(id, index);
      return index;
    };
    for (let i = i0; i < i1; i++) {
      for (let j = j0; j < j1; j++) {
        const corners = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ] as const;
        if (corners.every(([a, b]) => nth(nth(weights, a), b) < 0.01)) continue;
        if (corners.every(([a, b]) => at(a, b) < -0.3)) continue;
        const [a, b, c, d] = corners.map(([k, l]) => vertex(k, l)) as [
          number,
          number,
          number,
          number,
        ];
        layer.i.push(a, b, c, a, c, d);
      }
    }
    if (layer.i.length === 0) return;
    const mesh = new Mesh(`terrain-${surface}-${i0}-${j0}`, scene);
    const data = new VertexData();
    data.positions = layer.p;
    data.normals = layer.n;
    data.uvs = layer.uv;
    data.colors = layer.c;
    data.indices = layer.i;
    data.applyToMesh(mesh);
    if (surface !== 'snow') {
      mesh.hasVertexAlpha = true;
      mesh.receiveShadows = true;
      SHADOWLESS.add(mesh);
    }
    mesh.material = material;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    zone.add(mesh);
    meshes.push(mesh);
  }
}
