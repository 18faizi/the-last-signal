import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { pressedSnow } from './pressedSnow';
import { nth } from './nth';
import { SHADOWLESS, type LightZone } from './StationLights';
import { snowNoise, type SnowHeight } from './Terrain';

const COUNT = 320;
const LENGTH = 0.44;
const WIDTH = 0.25;
/** How far apart the feet land, and how far each from the middle. */
export const STRIDE = 0.74;
const APART = 0.115;
/** A print this small has several cells, so that it follows the snow. */
const CELLS = 2;

/** Uneven snow, -1 to 1, the same for every print. */
function crumbs(u: number, v: number): number {
  return snowNoise(u * 7, v * 12) * 1.2 + snowNoise(u * 17 + 5, v * 30) * 0.8 - 1;
}

/** Height of trodden snow within a boot print, 0 deep to 1 untouched. */
function sole(u: number, v: number): number {
  const [x, y] = [u * 2 - 1, v * 2 - 1];
  // Heel and ball of the foot, run together; the snow falls in round them.
  const heel = Math.hypot(x / 0.4, (y + 0.44) / 0.3);
  const ball = Math.hypot((x - 0.04) / 0.5, (y - 0.24) / 0.46);
  const joined = -0.32 * Math.log(Math.exp(-heel / 0.32) + Math.exp(-ball / 0.32));
  const away = joined + crumbs(u, v) * 0.1;
  const t = Math.min(1, Math.max(0, (away - 0.5) / 0.6));
  const wall = t * t * (3 - 2 * t);
  const tread = 0.12 * Math.max(0, Math.sin(y * 30)) * (1 - wall);
  // Snow squeezed out makes a low, broken rim round the print.
  const rim = 0.22 * Math.exp(-(((away - 1.2) / 0.16) ** 2)) * (0.6 + 0.5 * crumbs(v, u));
  return wall + tread + rim;
}

/** Evenly spaced places along a line through points. */
export function* walkAlong(
  points: ReadonlyArray<readonly [number, number]>,
  step: number,
): Generator<{ x: number; z: number; yaw: number; along: number }> {
  let along = 0;
  let next = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = nth(points, i - 1);
    const [bx, bz] = nth(points, i);
    const length = Math.hypot(bx - ax, bz - az);
    const yaw = Math.atan2(bx - ax, bz - az);
    for (; next < along + length; next += step) {
      const t = (next - along) / length;
      yield { x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw, along: next };
    }
    along += length;
  }
}

/** Boot prints pressed into the snow; the oldest are the first to fill in. */
export class Footprints {
  private readonly mesh: Mesh;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly textures: BaseTexture[] = [];
  /** Prints pressed so far; tells tests that somebody has walked. */
  count = 0;
  private next = 0;
  private side = 1;
  private lastX = Number.NaN;
  private lastZ = Number.NaN;

  constructor(
    private readonly scene: Scene,
    zone: LightZone,
    physical: boolean,
    private readonly snow: SnowHeight,
    private readonly capacity = COUNT,
  ) {
    const row = CELLS + 1;
    const corners = row * row;
    this.positions = new Float32Array(this.capacity * corners * 3);
    this.colors = new Float32Array(this.capacity * corners * 4);
    const normals = new Float32Array(this.capacity * corners * 3);
    const uvs = new Float32Array(this.capacity * corners * 2);
    const indices: number[] = [];
    for (let n = 0; n < this.capacity; n++) {
      for (let k = 0; k < corners; k++) {
        const i = n * corners + k;
        normals[i * 3 + 1] = 1;
        uvs[i * 2] = (k % row) / CELLS;
        uvs[i * 2 + 1] = Math.floor(k / row) / CELLS;
        this.positions[i * 3 + 1] = -50;
      }
      for (let r = 0; r < CELLS; r++) {
        for (let c = 0; c < CELLS; c++) {
          const a = n * corners + r * row + c;
          indices.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
        }
      }
    }
    const mesh = new Mesh('footprints', scene);
    const data = new VertexData();
    data.positions = this.positions;
    data.normals = normals;
    data.uvs = uvs;
    data.colors = this.colors;
    data.indices = indices;
    data.applyToMesh(mesh, true);
    mesh.hasVertexAlpha = true;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
    mesh.alphaIndex = 10; // over every layer of the snow
    SHADOWLESS.add(mesh);
    mesh.material = pressedSnow(
      scene,
      zone,
      physical,
      'footprint',
      sole,
      [96, 192],
      [LENGTH, WIDTH],
      this.textures,
    );
    if (mesh.material !== null) mesh.material.backFaceCulling = false; // a left print is a mirrored right one
    zone.add(mesh);
    this.mesh = mesh;
  }

  /** Follows somebody walking; `grounded` is false in the air or indoors. */
  walk(x: number, z: number, grounded: boolean): void {
    if (!grounded) {
      this.lastX = Number.NaN;
      return;
    }
    if (Number.isNaN(this.lastX)) {
      this.lastX = x;
      this.lastZ = z;
      return;
    }
    const [dx, dz] = [x - this.lastX, z - this.lastZ];
    const far = Math.hypot(dx, dz);
    if (far < STRIDE) return;
    this.lastX = x;
    this.lastZ = z;
    if (far < 3) this.press(x, z, Math.atan2(dx, dz), 0.85);
  }

  /** One print; they alternate between left and right. */
  press(x: number, z: number, yaw: number, depth: number): void {
    this.side = -this.side;
    this.count++;
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const [cx, cz] = [x + fz * APART * this.side, z - fx * APART * this.side];
    const turn = yaw + 0.12 * this.side;
    const [tx, tz] = [Math.sin(turn), Math.cos(turn)];
    const row = CELLS + 1;
    const first = this.next * row * row;
    for (let k = 0; k < row * row; k++) {
      const across = ((k % row) / CELLS - 0.5) * WIDTH * this.side;
      const along = (Math.floor(k / row) / CELLS - 0.5) * LENGTH;
      const [px, pz] = [cx + tx * along + tz * across, cz + tz * along - tx * across];
      const i = first + k;
      this.positions.set([px, this.snow(px, pz) + 0.006, pz], i * 3);
      this.colors.set([1, 1, 1, depth], i * 4);
    }
    // The older half fades, so that prints never vanish at once.
    for (let n = 0; n < this.capacity / 2; n++) {
      const old = ((this.next + 1 + n) % this.capacity) * row * row;
      const alpha = Math.min(this.colors[old * 4 + 3] ?? 0, (n / (this.capacity / 2)) * 0.85);
      for (let k = 0; k < row * row; k++) this.colors[(old + k) * 4 + 3] = alpha;
    }
    this.next = (this.next + 1) % this.capacity;
    this.mesh.updateVerticesData(VertexBuffer.PositionKind, this.positions);
    this.mesh.updateVerticesData(VertexBuffer.ColorKind, this.colors);
  }

  /** Tracks that were here before: along a line, filled in here and there. */
  trail(points: ReadonlyArray<readonly [number, number]>, depth: number): void {
    for (const { x, z, yaw, along } of walkAlong(points, STRIDE)) {
      const wander = 0.16 * Math.sin(along * 0.41) + 0.09 * Math.sin(along * 1.3 + 2);
      const drifted = snowNoise(along * 0.13, points.length * 7.7);
      const left = depth * Math.min(1, Math.max(0, (drifted - 0.2) * 3.2));
      this.press(x + Math.cos(yaw) * wander, z - Math.sin(yaw) * wander, yaw, left);
    }
  }

  clear(): void {
    this.colors.fill(0);
    this.mesh.updateVerticesData(VertexBuffer.ColorKind, this.colors);
    this.lastX = Number.NaN;
  }

  dispose(): void {
    this.mesh.dispose(false, true);
    for (const texture of this.textures) texture.dispose();
  }
}
