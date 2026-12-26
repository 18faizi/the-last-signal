import { nth } from './nth';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { StationLights } from './StationLights';
import { SURFACES, type SurfaceId, type SurfaceMaterials } from './Surfaces';
import { ZONE_SPECS, zoneAt, type ZoneId } from './zones';

interface Solid {
  readonly name: string;
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

/** An opening in an outer wall that crosses `z` (or `x`) = `at`. */
export interface Opening {
  readonly axis: 0 | 2;
  readonly at: number;
  readonly min: readonly [across: number, y: number];
  readonly max: readonly [across: number, y: number];
}

type Side = 'wall' | 'floor' | 'ceiling';

interface RoomFinish {
  /** Lower wall, painted to `dadoHeight` above the floor, then a stripe. */
  readonly dado?: SurfaceId;
  readonly wall: SurfaceId;
  readonly floor: SurfaceId;
  readonly ceiling: SurfaceId;
}

const FINISHES: Readonly<Record<ZoneId, RoomFinish>> = {
  outside: { wall: 'concreteSlab', floor: 'snow', ceiling: 'concrete' },
  booth: { dado: 'dadoGreen', wall: 'plaster', floor: 'floorTiles', ceiling: 'ceiling' },
  lobby: { dado: 'dadoGreen', wall: 'plaster', floor: 'floorTiles', ceiling: 'ceiling' },
  control: { dado: 'dadoGreen', wall: 'plaster', floor: 'floorTiles', ceiling: 'ceiling' },
  archive: { dado: 'dadoBrown', wall: 'plaster', floor: 'floorTiles', ceiling: 'ceiling' },
  relay: { dado: 'dadoBlue', wall: 'concrete', floor: 'floorConcrete', ceiling: 'concrete' },
  'roof-house': { wall: 'concreteBlock', floor: 'treadPlate', ceiling: 'concrete' },
  generator: {
    dado: 'dadoGreen',
    wall: 'concreteBlock',
    floor: 'floorConcrete',
    ceiling: 'corrugated',
  },
  kitchen: { dado: 'dadoBlue', wall: 'plaster', floor: 'floorTiles', ceiling: 'ceiling' },
  dormitory: { dado: 'dadoBrown', wall: 'plaster', floor: 'floorWood', ceiling: 'ceiling' },
  office: { dado: 'dadoBrown', wall: 'plaster', floor: 'floorWood', ceiling: 'ceiling' },
  basement: { wall: 'concreteStained', floor: 'floorDark', ceiling: 'concreteStained' },
  tunnel: { wall: 'concreteStained', floor: 'floorDark', ceiling: 'concreteStained' },
};

/** Outer walls, by the building a mesh name belongs to. */
const EXTERIOR: ReadonlyArray<readonly [RegExp, SurfaceId]> = [
  [/^fac-wall-gen-/, 'corrugated'],
  [/^fac-(wall|ceiling)-sup-/, 'cladding'],
  [/^fac-(wall|ceiling)-staff-/, 'concreteBlock'],
  [/^fac-(wall|ceiling)-booth-/, 'corrugated'],
  [/^fac-wall-roof-door/, 'concreteBlock'],
  [/gate-pillar/, 'concrete'],
];

const DADO = 1.25;
const STRIPE = 1.3;
const CELL = 1.5;
const EPSILON = 0.03;

interface Batch {
  readonly zone: ZoneId;
  readonly surface: SurfaceId;
  readonly positions: number[];
  readonly normals: number[];
  readonly uvs: number[];
  readonly colors: number[];
  readonly indices: number[];
}

function solidOf(mesh: AbstractMesh): Solid {
  mesh.computeWorldMatrix(true);
  const { minimumWorld: a, maximumWorld: b } = mesh.getBoundingInfo().boundingBox;
  return { name: mesh.name, min: [a.x, a.y, a.z], max: [b.x, b.y, b.z] };
}

/**
 * Re-skins the station's block-out boxes. Each box face is cut into tiles;
 * every tile takes the finish of the room (or outdoors) it looks into, and
 * hidden tiles are dropped. The result is one mesh per room and finish. The
 * original boxes stay in place, unseen, as colliders and ray targets.
 */
export function skinStructure(
  scene: Scene,
  structure: readonly AbstractMesh[],
  materials: SurfaceMaterials,
  lights: StationLights,
  /** Rooms that bring their own walls. */
  finished: ReadonlySet<ZoneId> = new Set(),
  openings: readonly Opening[] = [],
): Mesh[] {
  // The banks beside the road are terrain; what holds the player stays unseen.
  const solids = structure
    .filter((m) => !/approach-(embank|cliff)|vehicle-gate-bar/.test(m.name))
    .map(solidOf);
  const batches = new Map<string, Batch>();
  const rooms = ZONE_SPECS.flatMap((z) => (z.volume ? [z.volume] : []));

  const inside = (x: number, y: number, z: number, self: Solid): boolean =>
    solids.some(
      (s) =>
        s !== self &&
        x > s.min[0] &&
        x < s.max[0] &&
        y > s.min[1] &&
        y < s.max[1] &&
        z > s.min[2] &&
        z < s.max[2],
    );

  const cuts = (axis: 0 | 1 | 2, from: number, to: number, extra: readonly number[]): number[] => {
    const list = [from, to];
    for (let v = Math.ceil(from / CELL) * CELL; v < to; v += CELL) list.push(v);
    for (const room of rooms) list.push(room.min[axis], room.max[axis]);
    list.push(...extra);
    const sorted = list.filter((v) => v >= from && v <= to).sort((a, b) => a - b);
    return sorted.filter((v, i) => i === 0 || v - nth(sorted, i - 1) > 0.004);
  };

  for (const solid of solids) {
    for (const axis of [0, 1, 2] as const) {
      for (const sign of [-1, 1] as const) {
        const u = ((axis + 1) % 3) as 0 | 1 | 2;
        const v = ((axis + 2) % 3) as 0 | 1 | 2;
        const plane = sign > 0 ? solid.max[axis] : solid.min[axis];
        const heights = (other: 0 | 1 | 2): number[] =>
          other === 1 && axis !== 1
            ? [0, 3, 6].flatMap((f) => [f + DADO, f + STRIPE, f + 2.75])
            : [];
        // Cut exactly where other boxes meet this face, so no gap is left.
        const touching = solids.filter(
          (s) =>
            s !== solid &&
            s.min[axis] < plane + EPSILON * 2 &&
            s.max[axis] > plane - EPSILON * 2 &&
            s.min[u] < solid.max[u] &&
            s.max[u] > solid.min[u] &&
            s.min[v] < solid.max[v] &&
            s.max[v] > solid.min[v],
        );
        const edges = (other: 0 | 1 | 2): number[] => [
          ...heights(other),
          ...touching.flatMap((s) => [s.min[other], s.max[other]]),
        ];
        const holes = openings.filter((o) => o.axis === axis && Math.abs(o.at - plane) < 0.5);
        // `across` is the horizontal direction along the wall.
        const holeEdges = (other: 0 | 1 | 2): number[] =>
          holes.flatMap((o) => (other === 1 ? [o.min[1], o.max[1]] : [o.min[0], o.max[0]]));
        const us = cuts(u, solid.min[u], solid.max[u], [...edges(u), ...holeEdges(u)]);
        const vs = cuts(v, solid.min[v], solid.max[v], [...edges(v), ...holeEdges(v)]);
        for (let i = 0; i + 1 < us.length; i++) {
          for (let j = 0; j + 1 < vs.length; j++) {
            const point: [number, number, number] = [0, 0, 0];
            point[axis] = plane + sign * EPSILON;
            point[u] = (nth(us, i) + nth(us, i + 1)) / 2;
            point[v] = (nth(vs, j) + nth(vs, j + 1)) / 2;
            const [x, y, z] = point;
            if (inside(x, y, z, solid)) continue;
            const across = axis === 0 ? z : x;
            if (
              holes.some(
                (o) => across > o.min[0] && across < o.max[0] && y > o.min[1] && y < o.max[1],
              )
            )
              continue;
            const zone = zoneAt(x, y, z) ?? 'outside';
            if (zone === 'outside' && y < -0.4) continue;
            if (finished.has(zone)) continue;
            if (axis !== 1 && finished.has(roomOf(solid.name))) continue;
            const side: Side = axis !== 1 ? 'wall' : sign > 0 ? 'floor' : 'ceiling';
            const surface = finishFor(zone, side, solid.name, y);
            addTile(batches, zone, surface, axis, sign, plane, u, v, [
              nth(us, i),
              nth(us, i + 1),
              nth(vs, j),
              nth(vs, j + 1),
            ]);
          }
        }
      }
    }
  }

  const meshes: Mesh[] = [];
  for (const [key, batch] of batches) {
    const mesh = new Mesh(`skin-${key}`, scene);
    const data = new VertexData();
    data.positions = batch.positions;
    data.normals = batch.normals;
    data.uvs = batch.uvs;
    data.colors = batch.colors;
    data.indices = batch.indices;
    data.applyToMesh(mesh);
    const zone = lights.zone(batch.zone);
    mesh.material = materials.get(batch.surface, zone);
    // Seen from inside through any hairline gap, it is dark and not the snow.
    if (batch.zone === 'outside' && !key.includes('snow')) mesh.material.backFaceCulling = false;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    zone.add(mesh);
    meshes.push(mesh);
  }
  for (const mesh of structure) mesh.visibility = 0;
  return meshes;
}

/** The room a wall belongs to, from its name (`fac-wall-booth-wall-n`). */
function roomOf(name: string): ZoneId {
  return (/^fac-wall-(\w+)-/.exec(name)?.[1] ?? 'outside') as ZoneId;
}

function finishFor(zone: ZoneId, side: Side, name: string, y: number): SurfaceId {
  if (/tunnel-hatch-frame|ped-gate-lintel/.test(name)) return 'galvanised';
  if (/^fac-step-/.test(name) && side === 'floor' && zone !== 'outside') return 'treadPlate';
  const finish = FINISHES[zone];
  if (zone === 'outside') {
    if (/doorstep|booth-step/.test(name)) return 'concrete'; // swept, and trodden bare
    if (side !== 'wall') return finish[side];
    return EXTERIOR.find(([pattern]) => pattern.test(name))?.[1] ?? finish.wall;
  }
  if (side !== 'wall' || finish.dado === undefined) return finish[side];
  const above = y - (y > 3 && zone === 'relay' ? 3 : 0);
  if (above < DADO) return finish.dado;
  return above < STRIPE ? 'stripe' : finish.wall;
}

/** Dirt gathers along skirtings and under ceilings. */
function shade(zone: ZoneId, axis: 0 | 1 | 2, y: number): number {
  if (axis === 1) return 1;
  if (zone === 'outside') return y < 0.35 ? 0.72 : 1;
  const storey = zone === 'generator' ? 4 : 3;
  const h = zone === 'tunnel' ? (y + 4.2) / 2.4 : (((y % storey) + storey) % storey) / storey;
  if (h < 0.1) return 0.5 + h * 4;
  if (h > 0.9) return 0.9 - (h - 0.9) * 2.5;
  return 0.95;
}

function addTile(
  batches: Map<string, Batch>,
  zone: ZoneId,
  surface: SurfaceId,
  axis: 0 | 1 | 2,
  sign: -1 | 1,
  plane: number,
  u: 0 | 1 | 2,
  v: 0 | 1 | 2,
  [u0, u1, v0, v1]: readonly [number, number, number, number],
): void {
  const key = `${zone}/${surface}`;
  let batch = batches.get(key);
  if (batch === undefined) {
    batch = { zone, surface, positions: [], normals: [], uvs: [], colors: [], indices: [] };
    batches.set(key, batch);
  }
  const base = batch.positions.length / 3;
  const { tile } = SURFACES[surface];
  for (const [a, b] of [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ] as const) {
    const p: [number, number, number] = [0, 0, 0];
    p[axis] = plane;
    p[u] = a;
    p[v] = b;
    batch.positions.push(...p);
    batch.normals.push(axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0);
    if (axis === 1) batch.uvs.push(p[0] / tile, p[2] / tile);
    else batch.uvs.push((axis === 0 ? -sign * p[2] : sign * p[0]) / tile, p[1] / tile);
    const c = shade(zone, axis, p[1]);
    batch.colors.push(c, c, c, 1);
  }
  const front = sign > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
  batch.indices.push(...front.map((k) => base + k));
}
