import { nth } from './nth';
import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { SHADOWLESS, type LightZone } from './StationLights';
import { SURFACES, type SurfaceMaterials } from './Surfaces';

export type Rect = readonly [minX: number, minZ: number, maxX: number, maxZ: number];

/** Buildings: the ground passes below their floors. */
export const FOOTPRINTS: readonly Rect[] = [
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
  [-0.9, 1, 2, 12],
  [41.4, -10, 44.6, 1],
  [-14, 1, -10.5, 3.9],
  [22, -26, 25, -22],
  [23, -26, 38, -24],
  [50, -28, 58, -24],
  [41.5, -7, 45, -5.8],
];

/** Where vehicles go, the ground shows through. */
const ROADS: readonly Rect[] = [
  [-66, -4.4, -19, 4.4],
  [-19.5, -2.2, 41, 2.2],
];

/** Dips where meltwater froze again: middle and half-widths. */
export const ICE_BASINS: ReadonlyArray<readonly [x: number, z: number, rx: number, rz: number]> = [
  [-5.6, -1.4, 5.2, 2.3],
  [1.0, 6.6, 1.5, 3.2],
  [-26.4, 0.4, 4.8, 2.5],
  [9.5, 0.2, 5.0, 1.8],
];
export const ICE_LEVEL = -0.035;

type Cover = 'snow' | 'snowTurned' | 'snowTrodden' | 'road';

/** Snow drifts against fences as well as walls. */
const FENCES: readonly Rect[] = [
  [-19, 31.9, 81, 32.1],
  [-19, -32.1, 81, -31.9],
  [61.9, -32, 62.1, 32],
  [-20.1, 7, -19.9, 32],
  [-20.1, -32, -19.9, -7],
];

const X0 = -230;
const X1 = 250;
const Z0 = -215;
const Z1 = 215;

/** Metres outside every trodden way; 0 on one. */
export const awayFromPaths = (x: number, z: number): number =>
  Math.min(...PATHS.map((r) => distance(r, x, z)));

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

/** Smooth random hills, 0 to 1. */
export function snowNoise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = smooth(0, 1, x - xi);
  const fz = smooth(0, 1, z - zi);
  const top = hash(xi, zi) * (1 - fx) + hash(xi + 1, zi) * fx;
  const bottom = hash(xi, zi + 1) * (1 - fx) + hash(xi + 1, zi + 1) * fx;
  return top * (1 - fz) + bottom * fz;
}

const fbm = (x: number, z: number): number =>
  snowNoise(x, z) * 0.55 + snowNoise(x * 2.1, z * 2.1) * 0.28 + snowNoise(x * 4.3, z * 4.3) * 0.17;

/** How far out from the nearest frozen pool: 0 in its middle, about 1 at its edge. */
export function fromIce(x: number, z: number): number {
  const nearest = Math.min(
    ...ICE_BASINS.map(([cx, cz, rx, rz]) => Math.hypot((x - cx) / rx, (z - cz) / rz)),
  );
  if (nearest > 3) return nearest;
  return nearest + (fbm(x * 0.55, z * 0.55) - 0.5) * 0.9 + (fbm(x * 1.7, z * 1.7) - 0.5) * 0.22;
}

/** Visual ground height; the walking surface itself stays level at zero. */
export function groundHeight(x: number, z: number): number {
  const building = Math.min(...FOOTPRINTS.map((r) => distance(r, x, z)));
  if (building === 0) return -0.35;
  const wobble = (fbm(x * 0.9, z * 0.9) - 0.5) * 0.9;
  const path = Math.min(...PATHS.map((r) => distance(r, x, z))) + wobble;
  const wall = Math.min(building, ...FENCES.map((r) => distance(r, x, z)));

  // Beyond the perimeter, and beside the approach road, the snow climbs.
  const east = x > -20;
  const climb = east
    ? Math.max(0, x - 64, Math.abs(z) - 34)
    : Math.max(0, Math.abs(z) - 11.2 - 22.8 * smooth(-34, -21, x), -63.6 - x);
  // The road's cutting runs out before it reaches the fence.
  const cutting = 1 - smooth(-34, -21.5, x);
  const bank = east ? Math.min(climb, 60) * 0.05 : 2.9 * smooth(0, 7.5, climb) * cutting;
  const lift = smooth(4, 130, climb);
  // Long wind-shaped swells; the mountains behind them are a picture.
  const swell = fbm(x * 0.021 + 3, z * 0.03 + 9);
  const cliff = bank + lift * (3 + 13 * swell ** 1.5);
  const rough = smooth(0, 14, climb) * (fbm(x * 0.11, z * 0.16) - 0.4) * 2.1;

  let height =
    0.015 +
    fbm(x * 0.35, z * 0.35) * 0.07 +
    (fbm(x * 0.09, z * 0.14) - 0.3) * 0.12 * smooth(1, 5, path);
  height += 0.34 * Math.exp(-wall / 0.55) * smooth(0.4, 2, path) * (0.45 + fbm(x, z));
  height += 0.085 * Math.exp(-(((path - 0.7) / 0.62) ** 2));
  height = path < 0.25 ? -0.12 + 0.12 * smooth(-0.25, 0.25, path) : height;
  const out = fromIce(x, z);
  if (out < 2.4) {
    height += (ICE_LEVEL - 0.03 - height) * (1 - smooth(1.12, 1.45, out));
    // The trodden snow around it stands a little higher, and holds it.
    const rim = smooth(1.12, 1.5, out) * (1 - smooth(1.7, 2.3, out));
    height += (Math.max(height, -0.012) - height) * rim;
  }
  return height + cliff + rough;
}

const TILES_X = 8;
const TILES_Z = 6;

interface Layer {
  readonly p: number[];
  readonly n: number[];
  readonly uv: number[];
  readonly t: number[];
  readonly c: number[];
  readonly i: number[];
  readonly seen: Map<number, number>;
}

/** Height of the snow as it is drawn, which is flatter than the formula. */
export type SnowHeight = (x: number, z: number) => number;

/** Snowfield with trodden paths, banks, drifts and the swells around it. */
export function buildTerrain(
  scene: Scene,
  materials: SurfaceMaterials,
  zone: LightZone,
  detail: number,
): SnowHeight {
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

  // Snow covers everything. Over it lie the same snow turned another way, so
  // that no pattern repeats, then trodden paths and the scraped road.
  const cover: Readonly<Record<Cover, (i: number, j: number) => number>> = {
    snow: () => 1,
    snowTurned: (i, j) => smooth(0.4, 0.62, fbm(nth(xs, i) * 0.16 + 20, nth(zs, j) * 0.16 + 5)),
    snowTrodden: (i, j) => {
      const x = nth(xs, i);
      const z = nth(zs, j);
      if (at(i, j) < -0.3) return 0;
      const edge = Math.min(...PATHS.map((r) => distance(r, x, z)));
      return 1 - smooth(-0.2, 0.75, edge + (fbm(x * 0.7, z * 0.7) - 0.5) * 1.6);
    },
    road: (i, j) => {
      const x = nth(xs, i);
      const z = nth(zs, j);
      if (at(i, j) < -0.3) return 0;
      const core = Math.max(...ROADS.map((r) => inset(r, x, z)));
      if (core <= 0) return 0;
      // Blown bare here and there.
      const patchy = fbm(x * 0.23 + 40, z * 0.45);
      return 0.55 * smooth(0, 1.4, core) * smooth(0.66, 0.9, patchy);
    },
  };
  const layers: readonly Cover[] =
    detail < 0.8 ? ['snow', 'snowTrodden', 'road'] : ['snow', 'snowTurned', 'snowTrodden', 'road'];

  for (const [order, surface] of layers.entries()) {
    const weights = xs.map((_, i) => zs.map((_z, j) => cover[surface](i, j)));
    let material = materials.get(surface === 'snowTurned' ? 'snow' : surface, zone);
    if (surface !== 'snow') {
      material = material.clone(`${material.name}-${surface}`) ?? material;
      material.zOffset = -order;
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
  const cell = (values: readonly number[], v: number): number => {
    let [low, high] = [0, values.length - 2];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (nth(values, middle) <= v) low = middle;
      else high = middle - 1;
    }
    return low;
  };
  return (x, z) => {
    const [i, j] = [cell(xs, x), cell(zs, z)];
    const fx = (x - nth(xs, i)) / (nth(xs, i + 1) - nth(xs, i));
    const fz = (z - nth(zs, j)) / (nth(zs, j + 1) - nth(zs, j));
    const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    return fx > fz ? a + (b - a) * fx + (c - b) * fz : a + (c - d) * fx + (d - a) * fz;
  };

  function buildTile(
    surface: Cover,
    weights: readonly (readonly number[])[],
    material: Material,
    i0: number,
    i1: number,
    j0: number,
    j1: number,
  ): void {
    const layer: Layer = { p: [], n: [], uv: [], t: [], c: [], i: [], seen: new Map() };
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
      layer.p.push(x, y, z);
      layer.n.push(nx / length, 1 / length, nz / length);
      // Tangents of its own: worked out per triangle, every cell would show.
      const [ux, uz] = surface === 'snowTurned' ? [0.882, 0.471] : [1, 0];
      const lean = ux * nx + uz * nz;
      const tangent = Math.hypot(ux, lean, uz);
      layer.t.push(ux / tangent, -lean / tangent, uz / tangent, -1);
      if (surface === 'snowTurned') {
        const tile = SURFACES.snow.tile * 1.37;
        layer.uv.push((x * 0.88 + z * 0.47) / tile, (z * 0.88 - x * 0.47) / tile);
      } else {
        const { tile } = SURFACES[surface];
        layer.uv.push(x / tile, z / tile);
      }
      const shade = 0.84 + fbm(x * 0.13, z * 0.17) * 0.26;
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
    data.tangents = layer.t;
    data.colors = layer.c;
    data.indices = layer.i;
    data.applyToMesh(mesh);
    if (surface !== 'snow') {
      mesh.hasVertexAlpha = true;
      mesh.alphaIndex = layers.indexOf(surface); // always in this order
      mesh.receiveShadows = true;
      SHADOWLESS.add(mesh);
    }
    mesh.material = material;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    zone.add(mesh);
  }
}
