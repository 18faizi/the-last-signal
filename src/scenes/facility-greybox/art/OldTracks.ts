import { nth } from './nth';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { Footprints, STRIDE, walkAlong } from './Footprints';
import { pressedSnow } from './pressedSnow';
import { SHADOWLESS, type LightZone } from './StationLights';
import { snowNoise, type SnowHeight } from './Terrain';

type Line = ReadonlyArray<readonly [x: number, z: number]>;

/**
 * Who came before. One person walked in from the truck, looked into the booth
 * and went to every building. No trail leads back out.
 */
const TRAILS: ReadonlyArray<readonly [Line, number]> = [
  // From the driver's door along the road to the small gate.
  [
    [
      [-51.8, 5.6],
      [-48, 2.6],
      [-41, 1.4],
      [-33, 1.9],
      [-26, 2.6],
      [-21.4, 3.3],
    ],
    0.8,
  ],
  // To the booth door and away from it.
  [
    [
      [-18.6, 3],
      [-14.6, 2],
      [-12.4, 2.6],
    ],
    0.75,
  ],
  [
    [
      [-11.6, 2.4],
      [-7, 0.6],
      [-1.6, 1.4],
      [0.3, 4.4],
      [0.6, 10.4],
    ],
    0.8,
  ],
  // Later, across the yard.
  [
    [
      [0.9, 10.2],
      [1.6, 4],
      [6, 0.7],
      [18, -0.4],
      [31, 0.5],
      [40.4, -1.4],
      [43, -5.4],
    ],
    0.7,
  ],
  [
    [
      [42.6, -6.8],
      [43.2, -9.4],
    ],
    0.8,
  ],
  // And once round the back of the staff quarters, not on any path.
  [
    [
      [36.6, -11],
      [34.8, -17],
      [35.6, -24.4],
      [30, -27.5],
      [21, -27],
      [12, -22],
      [7, -13],
    ],
    0.55,
  ],
];

interface Drive {
  /** Where the middle of the vehicle went. */
  readonly line: Line;
  /** How fresh the tracks are, 0 to 1. */
  readonly depth: number;
  /** Middle of the vehicle to the middle of a track, and the track's width. */
  readonly gauge: number;
  readonly width: number;
  /** The vehicle still stands at the end, so the snow there is still broken. */
  readonly parked?: true;
}

const DRIVES: readonly Drive[] = [
  {
    line: [
      [-92, 1],
      [-80, 0.4],
      [-70, 0.3],
      [-64, 1.8],
      [-60.5, 4.6],
      [-57.6, 6.7],
      [-54.6, 7.45],
      [-50.6, 7.5],
    ],
    depth: 0.95,
    gauge: 0.86,
    width: 0.42,
    parked: true,
  },
  {
    line: [
      [21, 1.6],
      [27, 1.5],
      [30.6, -0.4],
      [32.2, -4.2],
      [33.3, -7.6],
      [33.9, -9.4],
    ],
    depth: 0.95,
    gauge: 0.7,
    width: 0.62,
    parked: true,
  },
  {
    line: [
      [-92, -1.2],
      [-70, -0.9],
      [-50, -0.5],
      [-36, -0.8],
      [-21, -1.4],
      [-12, -0.6],
      [4, 0.2],
      [22, 0.3],
      [37, 0.8],
    ],
    depth: 0.6,
    gauge: 0.86,
    width: 0.42,
  },
];
const WIDTH = 0.42;
const REPEAT = 0.72;
const STEP = 0.45;
const CELLS = 2;

/** A lorry tyre's print: chevrons between two walls, and snow pushed aside. */
function tread(u: number, v: number): number {
  const x = u * 2 - 1;
  const crumble = snowNoise(u * 9, (((v % 1) + 1) % 1) * 14) * 0.16;
  const away = Math.abs(x) + crumble;
  const t = Math.min(1, Math.max(0, (away - 0.56) / 0.2));
  const wall = t * t * (3 - 2 * t);
  const lug = Math.max(0, Math.sin((v * 6 + Math.abs(x) * 1.1) * 2 * Math.PI));
  const rib = Math.abs(x) < 0.07 ? 0.18 : 0;
  const rim = 0.3 * Math.exp(-(((away - 0.86) / 0.1) ** 2));
  return wall + (0.26 * Math.min(1, lug * 1.8) + rib) * (1 - wall) + rim;
}

/** Bends a line gently instead of at its points (Catmull-Rom). */
function rounded(line: Line): Line {
  const out: Array<readonly [number, number]> = [];
  const at = (i: number): readonly [number, number] =>
    nth(line, Math.min(line.length - 1, Math.max(0, i)));
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const mix = (axis: 0 | 1): number =>
        0.5 *
        (2 * b[axis] +
          (c[axis] - a[axis]) * t +
          (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t +
          (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t * t * t);
      out.push([mix(0), mix(1)]);
    }
  }
  out.push(at(line.length - 1));
  return out;
}

/** Prints and wheel tracks from before the player came. Returns a disposer. */
export function layOldTracks(
  scene: Scene,
  zone: LightZone,
  physical: boolean,
  snow: SnowHeight,
): () => void {
  const trails = TRAILS.map(([line, depth]) => [rounded(line), depth] as const);
  const prints = trails.reduce((sum, [line]) => sum + [...walkAlong(line, STRIDE)].length, 0);
  // Twice the room: the older half of a full set fades.
  const boots = new Footprints(scene, zone, physical, snow, prints * 2 + 2);
  for (const [line, depth] of trails) boots.trail(line, depth);

  const textures: BaseTexture[] = [];
  const data = new VertexData();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (const [index, { line, depth, gauge, width, parked }] of DRIVES.entries()) {
    const way = [...walkAlong(rounded(line), STEP)];
    const end = way.at(-1)?.along ?? 0;
    for (const side of [-1, 1]) {
      let previous = -1;
      for (const { x, z, yaw, along } of way) {
        const [rx, rz] = [Math.cos(yaw), -Math.sin(yaw)];
        const start = positions.length / 3;
        // The wind has filled in long stretches; the far end fades away.
        const wind = snowNoise(along * 0.11 + index * 9, side * 0.35 + 5);
        const open = Math.min(1, Math.max(0, (wind - 0.24) * 3));
        const fresh = parked === true ? Math.min(1, Math.max(0, 1 - (end - along - 5) / 6)) : 0;
        const left = depth * Math.min(1, along / 14) * Math.max(open, fresh);
        for (let k = 0; k <= CELLS; k++) {
          const off = side * gauge + (k / CELLS - 0.5) * width;
          const [px, pz] = [x + rx * off, z + rz * off];
          positions.push(px, snow(px, pz) + 0.005, pz);
          normals.push(0, 1, 0);
          uvs.push(k / CELLS, along / REPEAT);
          colors.push(1, 1, 1, left);
        }
        if (previous >= 0) {
          for (let k = 0; k < CELLS; k++) {
            const [a, b] = [previous + k, start + k];
            indices.push(a, a + 1, b + 1, a, b + 1, b);
          }
        }
        previous = start;
      }
    }
  }
  data.positions = positions;
  data.normals = normals;
  data.uvs = uvs;
  data.colors = colors;
  data.indices = indices;
  const mesh = new Mesh('wheel-tracks', scene);
  data.applyToMesh(mesh);
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.receiveShadows = true;
  mesh.alphaIndex = 9; // over the snow, under fresh prints
  mesh.freezeWorldMatrix();
  SHADOWLESS.add(mesh);
  mesh.material = pressedSnow(
    scene,
    zone,
    physical,
    'wheel-track',
    tread,
    [96, 192],
    [REPEAT, WIDTH],
    textures,
    true,
  );
  mesh.material.backFaceCulling = false;
  zone.add(mesh);
  return () => {
    boots.dispose();
    mesh.dispose(false, true);
    for (const texture of textures) texture.dispose();
  };
}
