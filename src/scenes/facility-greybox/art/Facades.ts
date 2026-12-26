import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { nth } from './nth';
import type { LightZone } from './StationLights';
import { SURFACES, type SurfaceMaterials } from './Surfaces';

interface Building {
  /** Outer faces of the walls. */
  readonly rect: readonly [minX: number, minZ: number, maxX: number, maxZ: number];
  readonly roof: number;
  readonly foot: number;
  /** Corners with a rainwater pipe: x, z, and the wall it hangs on. */
  readonly pipes: ReadonlyArray<readonly [x: number, z: number, outward: number]>;
}

/** Louvred air vents: centre, the way they face, width and height. */
const VENTS: ReadonlyArray<
  readonly [x: number, y: number, z: number, yaw: number, w: number, h: number]
> = [
  [39.8, 2.5, -3.4, -Math.PI / 2, 1.5, 1.2],
  [39.8, 2.5, 3.2, -Math.PI / 2, 1.5, 1.2],
  [47.6, 2.6, -6.2, Math.PI, 1.8, 1.0],
  [51.4, 2.6, -6.2, Math.PI, 1.8, 1.0],
  [45.5, 2.6, 6.2, 0, 1.8, 1.0],
  [49.5, 2.6, 6.2, 0, 1.8, 1.0],
  [-10.2, 2.3, 17.6, -Math.PI / 2, 0.8, 0.6],
  [-10.2, 5.3, 20.4, -Math.PI / 2, 0.8, 0.6],
  [10.2, 2.3, 17.2, Math.PI / 2, 0.8, 0.6],
  [5.4, 2.35, 27.2, 0, 1.2, 0.6],
  [-4.2, 5.3, 27.2, 0, 0.8, 0.6],
  [37.8, 2.3, -19.5, -Math.PI / 2, 0.7, 0.5],
  [19.8, 2.3, -15.2, -Math.PI / 2, 0.7, 0.5],
  [30.6, 2.4, -11.8, 0, 0.7, 0.45],
];

/** Cable conduits along the walls, with a box where they start and end. */
const CONDUITS: ReadonlyArray<
  readonly [yaw: number, ReadonlyArray<readonly [x: number, y: number, z: number]>]
> = [
  [
    -Math.PI / 2,
    [
      [-10.2, 0.9, 15.2],
      [-10.2, 2.75, 15.2],
      [-10.2, 2.75, 24.5],
      [-10.2, 5.7, 24.5],
    ],
  ],
  [
    Math.PI,
    [
      [6.6, 0.6, 11.8],
      [6.6, 2.82, 11.8],
      [1.5, 2.82, 11.8],
      [1.5, 5.6, 11.8],
    ],
  ],
  [
    Math.PI / 2,
    [
      [10.2, 1.2, 13.6],
      [10.2, 2.9, 13.6],
      [10.2, 2.9, 24.8],
      [10.2, 1.4, 24.8],
    ],
  ],
  [
    -Math.PI / 2,
    [
      [39.8, 1.3, -1.7],
      [39.8, 3.6, -1.7],
      [39.8, 3.6, -5.6],
      [39.8, 1.4, -5.6],
    ],
  ],
  [
    0,
    [
      [42.2, 1.3, -9.8],
      [42.2, 2.7, -9.8],
      [52.4, 2.7, -9.8],
      [52.4, 1.5, -9.8],
    ],
  ],
];

/** Where the generators' exhaust leaves the roof. */
export const STACKS: readonly Vector3[] = [new Vector3(44, 5.9, 3.6), new Vector3(50, 5.9, 3.6)];

const N = Math.PI;
const E = Math.PI / 2;
const W = -Math.PI / 2;

const BUILDINGS: readonly Building[] = [
  {
    rect: [-10.2, 11.8, 10.2, 27.2],
    roof: 6.15,
    foot: 0,
    pipes: [
      [-9.7, 11.8, N],
      [9.6, 11.8, N],
      [10.2, 26.6, E],
    ],
  },
  { rect: [-6.15, 12.85, 2.15, 17.15], roof: 9.0, foot: 6.1, pipes: [] },
  {
    rect: [39.8, -6.2, 54.2, 6.2],
    roof: 4.15,
    foot: 0,
    pipes: [
      [40.3, -6.2, N],
      [39.8, 5.7, W],
    ],
  },
  {
    rect: [37.8, -24.2, 58.2, -9.8],
    roof: 3.15,
    foot: 0,
    pipes: [
      [38.3, -9.8, 0],
      [57.6, -9.8, 0],
      [37.8, -23.6, W],
    ],
  },
  {
    rect: [19.8, -22.2, 34.2, -11.8],
    roof: 3.15,
    foot: 0,
    pipes: [
      [20.3, -11.8, 0],
      [33.7, -11.8, 0],
      [19.8, -21.7, W],
    ],
  },
  { rect: [-20.15, 3.85, -11.85, 11.15], roof: 3.15, foot: 0, pipes: [[-11.85, 10.7, E]] },
];

let seed = 11;
const random = (): number => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** The same route with its corners bent round a radius. */
function rounded(path: readonly Vector3[], radius: number): Vector3[] {
  const out: Vector3[] = [nth(path, 0)];
  for (let i = 1; i + 1 < path.length; i++) {
    const [before, corner, after] = [nth(path, i - 1), nth(path, i), nth(path, i + 1)];
    const a = corner.add(before.subtract(corner).normalize().scale(radius));
    const b = corner.add(after.subtract(corner).normalize().scale(radius));
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      out.push(Vector3.Lerp(Vector3.Lerp(a, corner, t), Vector3.Lerp(corner, b, t), t));
    }
  }
  out.push(nth(path, path.length - 1));
  return out;
}

/** Smooth noise along a line, 0 to 1. */
function wave(t: number, phase: number): number {
  return (
    0.5 +
    0.24 * Math.sin(t * 0.9 + phase) +
    0.16 * Math.sin(t * 2.3 + phase * 2.7) +
    0.1 * Math.sin(t * 5.9 + phase * 5.1)
  );
}

/**
 * What makes a box look like a building in winter: metal eaves, a lip of
 * wind-packed snow hanging over them, icicles, rainwater pipes and a plinth.
 */
export function buildFacades(scene: Scene, surfaces: SurfaceMaterials, outside: LightZone): void {
  const metal: Mesh[] = [];
  const pipes: Mesh[] = [];
  const dark: Mesh[] = [];
  const snow = { p: [] as number[], uv: [] as number[], i: [] as number[] };
  const ice = { p: [] as number[], i: [] as number[] };
  const tile = SURFACES.snow.tile;

  const box = (into: Mesh[], w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = CreateBox('facade', { width: w, height: h, depth: d }, scene);
    mesh.position.set(x, y, z);
    into.push(mesh);
  };

  BUILDINGS.forEach(({ rect: [x0, z0, x1, z1], roof, foot, pipes: down }, number) => {
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const [w, d] = [x1 - x0, z1 - z0];
    for (const [side, z] of [
      [-1, z0],
      [1, z1],
    ] as const) {
      box(metal, w + 0.16, 0.2, 0.09, cx, roof - 0.03, z + side * 0.045);
      box(metal, w + 0.06, 0.34, 0.03, cx, foot + 0.12, z + side * 0.015);
    }
    for (const [side, x] of [
      [-1, x0],
      [1, x1],
    ] as const) {
      box(metal, 0.09, 0.2, d + 0.16, x + side * 0.045, roof - 0.03, cz);
      box(metal, 0.03, 0.34, d + 0.06, x + side * 0.015, foot + 0.12, cz);
    }

    // The snow lip runs once round the roof, thicker on the lee side.
    const ring = [
      [x0 - 0.09, z0 - 0.09],
      [x1 + 0.09, z0 - 0.09],
      [x1 + 0.09, z1 + 0.09],
      [x0 - 0.09, z1 + 0.09],
    ] as const;
    const stations: Array<{ x: number; z: number; ox: number; oz: number; t: number }> = [];
    let travelled = 0;
    ring.forEach(([ax, az], k) => {
      const [bx, bz] = nth(ring, (k + 1) % 4);
      const length = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
      const steps = Math.round(length / 0.35);
      for (let i = 0; i < steps; i++) {
        const f = (i / steps) * length;
        // Turn the outward direction gently at the corners.
        const near = Math.min(f, length - f);
        const lean = near < 0.4 ? (1 - near / 0.4) * 0.7 * (f < length / 2 ? -1 : 1) : 0;
        stations.push({
          x: ax + dx * f,
          z: az + dz * f,
          ox: dz + dx * lean,
          oz: -dx + dz * lean,
          t: travelled + f,
        });
      }
      travelled += length;
    });
    const base = snow.p.length / 3;
    const across = 7;
    for (const { x, z, ox, oz, t } of stations) {
      const lee = 0.65 + 0.5 * Math.max(0, ox * 0.75 + oz * -0.45);
      const h = (0.07 + 0.2 * wave(t, number * 1.7)) * lee;
      const out = (0.02 + 0.15 * wave(t * 1.3, number * 2.9 + 2)) * lee;
      const profile = [
        [-0.95, 0.02],
        [-0.5, h * 0.8],
        [-0.14, h],
        [out * 0.7, h * 0.86],
        [out, h * 0.42],
        [out * 0.72, -0.02 - out * 0.25],
        [-0.02, 0.0],
      ] as const;
      for (const [o, y] of profile) {
        snow.p.push(x + ox * o, roof + 0.07 + y, z + oz * o);
        snow.uv.push(t / tile, (o + y * 1.3) / tile);
      }
      // Meltwater freezes where warmth leaks out: in clusters.
      if (wave(t * 0.7, number * 4.1 + 1) > 0.6) {
        const count = 1 + Math.floor(random() * 3);
        for (let c = 0; c < count; c++) {
          const slip = (random() - 0.5) * 0.35;
          const o = out * 0.6 * random();
          icicle(
            x - oz * slip + ox * o,
            roof + 0.05,
            z + ox * slip + oz * o,
            0.05 + 0.42 * random() ** 2.4,
          );
        }
      }
    }
    for (let i = 0; i < stations.length; i++) {
      const [a, b] = [base + i * across, base + ((i + 1) % stations.length) * across];
      for (let j = 0; j < across - 1; j++) {
        snow.i.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1);
      }
    }

    for (const [x, z, outward] of down) {
      const [ox, oz] = [Math.sin(outward), Math.cos(outward)];
      const at = (o: number, y: number): Vector3 => new Vector3(x + ox * o, y, z + oz * o);
      pipes.push(
        CreateTube(
          'downpipe',
          {
            path: [
              at(0.13, roof - 0.12),
              at(0.13, roof - 0.3),
              at(0.08, roof - 0.42),
              at(0.08, foot + 0.34),
              at(0.12, foot + 0.24),
              at(0.24, foot + 0.17),
            ],
            radius: 0.045,
            tessellation: 10,
          },
          scene,
        ),
      );
      for (let y = foot + 0.9; y < roof - 0.6; y += 1.1) {
        box(pipes, 0.13, 0.03, 0.13, x + ox * 0.07, y, z + oz * 0.07);
      }
    }
  });

  for (const [x, y, z, yaw, w, h] of VENTS) {
    const at = (right: number, up: number, out: number): Vector3 =>
      new Vector3(
        x + Math.cos(yaw) * right + Math.sin(yaw) * out,
        y + up,
        z - Math.sin(yaw) * right + Math.cos(yaw) * out,
      );
    const part = (
      into: Mesh[],
      pw: number,
      ph: number,
      pd: number,
      at_: Vector3,
      tilt = 0,
    ): void => {
      const mesh = CreateBox('facade', { width: pw, height: ph, depth: pd }, scene);
      mesh.position.copyFrom(at_);
      mesh.rotation.set(tilt, yaw, 0);
      into.push(mesh);
    };
    part(dark, w, h, 0.02, at(0, 0, 0.012));
    for (const s of [-1, 1]) {
      part(metal, 0.07, h + 0.14, 0.1, at((s * w) / 2, 0, 0.05));
      part(metal, w + 0.14, 0.07, 0.1, at(0, (s * h) / 2, 0.05));
    }
    part(metal, w + 0.24, 0.03, 0.2, at(0, h / 2 + 0.08, 0.09), 0.25);
    const slats = Math.round(h / 0.11);
    for (let i = 0; i < slats; i++) {
      part(metal, w, 0.012, 0.11, at(0, -h / 2 + (h * (i + 0.5)) / slats, 0.05), 0.7);
    }
  }
  for (const [yaw, route] of CONDUITS) {
    const [ox, oz] = [Math.sin(yaw), Math.cos(yaw)];
    const path = route.map(([x, y, z]) => new Vector3(x + ox * 0.07, y, z + oz * 0.07));
    pipes.push(
      CreateTube('conduit', { path: rounded(path, 0.14), radius: 0.026, tessellation: 8 }, scene),
    );
    for (const end of [nth(path, 0), nth(path, path.length - 1)]) {
      const mesh = CreateBox('facade', { width: 0.24, height: 0.32, depth: 0.14 }, scene);
      mesh.position.copyFrom(end);
      mesh.rotation.y = yaw;
      metal.push(mesh);
    }
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [nth(path, i), nth(path, i + 1)];
      const length = Vector3.Distance(a, b);
      for (let d = 0.6; d < length - 0.3; d += 1.2) {
        const p = Vector3.Lerp(a, b, d / length);
        box(metal, 0.07, 0.07, 0.07, p.x, p.y, p.z);
      }
    }
  }
  for (const { x, y, z } of STACKS) {
    const pipe = (radius: number, from: number, to: number): void => {
      pipes.push(
        CreateTube(
          'stack',
          {
            path: [new Vector3(x, from, z), new Vector3(x, to, z)],
            radius,
            tessellation: 18,
            cap: 3,
          },
          scene,
        ),
      );
    };
    pipe(0.15, 4.0, y - 0.14);
    pipe(0.3, 4.12, 4.3);
    pipe(0.185, 4.9, 4.98);
    pipe(0.27, y, y + 0.03);
    for (const a of [0, 2.1, 4.2]) {
      box(metal, 0.02, 0.22, 0.02, x + Math.cos(a) * 0.15, y - 0.06, z + Math.sin(a) * 0.15);
    }
  }
  // Paint and rust keep the same size on every pipe, whatever its length.
  for (const pipe of pipes) {
    const uv = pipe.getVerticesData(VertexBuffer.UVKind);
    if (uv === null || pipe.name === 'facade') continue;
    const size = pipe.getBoundingInfo().boundingBox.extendSize;
    const length = Math.max(size.x, size.y, size.z) * 2;
    pipe.setVerticesData(
      VertexBuffer.UVKind,
      uv.map((v, i) => (i % 2 === 0 ? v * length : v * 0.4) / 1.6),
    );
  }

  function icicle(x: number, y: number, z: number, length: number): void {
    const r = 0.006 + length * 0.045;
    const start = ice.p.length / 3;
    const sides = 6;
    for (const [f, k] of [
      [0, 1],
      [0.3, 0.68],
      [0.72, 0.3],
    ] as const) {
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        ice.p.push(x + Math.cos(a) * r * k, y - length * f, z + Math.sin(a) * r * k);
      }
    }
    ice.p.push(x, y - length, z);
    for (let row = 0; row < 2; row++) {
      for (let s = 0; s < sides; s++) {
        const [a, b] = [start + row * sides + s, start + row * sides + ((s + 1) % sides)];
        ice.i.push(a, a + sides, b, b, a + sides, b + sides);
      }
    }
    for (let s = 0; s < sides; s++) {
      ice.i.push(start + 2 * sides + s, start + 3 * sides, start + 2 * sides + ((s + 1) % sides));
    }
  }

  const finish = (mesh: Mesh | null, name: string): Mesh | null => {
    if (mesh === null) return null;
    mesh.name = name;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    outside.add(mesh);
    return mesh;
  };
  const raw = (name: string, data: { p: number[]; uv?: number[]; i: number[] }): Mesh => {
    const mesh = new Mesh(name, scene);
    const vertices = new VertexData();
    const normals: number[] = [];
    VertexData.ComputeNormals(data.p, data.i, normals);
    vertices.positions = data.p;
    vertices.indices = data.i;
    vertices.normals = normals;
    if (data.uv) vertices.uvs = data.uv;
    vertices.applyToMesh(mesh);
    return mesh;
  };

  const eaves = finish(Mesh.MergeMeshes(metal, true, true), 'facade-eaves');
  if (eaves) eaves.material = surfaces.get('steel', outside);
  const runs = finish(Mesh.MergeMeshes(pipes, true, true), 'facade-pipes');
  if (runs) runs.material = surfaces.get('steel', outside);
  const holes = finish(Mesh.MergeMeshes(dark, true, true), 'facade-holes');
  if (holes) {
    const material = new StandardMaterial('facade-holes', scene);
    material.diffuseColor = new Color3(0.02, 0.02, 0.022);
    material.specularColor = Color3.Black();
    holes.material = material;
  }
  const lip = finish(raw('facade-snow', snow), 'facade-snow');
  if (lip) {
    const material = surfaces.get('snow', outside).clone('facade-snow');
    if (material) material.backFaceCulling = false;
    lip.material = material;
  }
  const hanging = finish(raw('facade-ice', ice), 'facade-ice');
  if (hanging) {
    const material = new StandardMaterial('facade-ice', scene);
    material.diffuseColor = new Color3(0.5, 0.54, 0.58);
    material.emissiveColor = new Color3(0.012, 0.015, 0.018);
    material.specularColor = new Color3(0.2, 0.22, 0.24);
    material.specularPower = 90;
    material.alpha = 0.55;
    material.backFaceCulling = false;
    material.maxSimultaneousLights = 2;
    hanging.material = material;
  }
}
