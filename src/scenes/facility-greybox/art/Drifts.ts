import { nth } from './nth';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { SHADOWLESS, type LightZone } from './StationLights';
import { SURFACES, type SurfaceMaterials } from './Surfaces';
import { awayFromPaths, FOOTPRINTS, snowNoise, type Rect, type SnowHeight } from './Terrain';

const RINGS = 5;

/**
 * Snow packed against the foot of walls and piers, so that nothing stands on
 * the snow with a clean edge. It thins out where people have walked.
 */
export function buildDrifts(
  scene: Scene,
  materials: SurfaceMaterials,
  zone: LightZone,
  snow: SnowHeight,
  piers: readonly Rect[],
  detail: number,
): void {
  const p: number[] = [];
  const uv: number[] = [];
  const c: number[] = [];
  const t: number[] = [];
  const indices: number[] = [];
  const { tile } = SURFACES.snow;

  const around = ([x0, z0, x1, z1]: Rect, small: boolean): void => {
    const step = (small ? 0.2 : 0.4) / detail;
    // Points on the wall with the way the drift runs out from there.
    const outline: Array<readonly [x: number, z: number, ox: number, oz: number, corner: number]> =
      [];
    const corners = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ] as const;
    for (let k = 0; k < 4; k++) {
      const [ax, az] = nth(corners, k);
      const [bx, bz] = nth(corners, (k + 1) % 4);
      const length = Math.hypot(bx - ax, bz - az);
      const [ox, oz] = [(bz - az) / length, -(bx - ax) / length];
      const count = Math.max(1, Math.round(length / step));
      for (let i = 0; i <= count; i++) {
        const corner = (length * Math.min(i, count - i)) / count;
        outline.push([ax + ((bx - ax) * i) / count, az + ((bz - az) * i) / count, ox, oz, corner]);
      }
      // Round the corner to the next wall's direction.
      const turn = Math.atan2(oz, ox);
      for (let i = 1; i < 4; i++) {
        const angle = turn + (i / 4) * (Math.PI / 2);
        outline.push([bx, bz, Math.cos(angle), Math.sin(angle), 0]);
      }
    }
    outline.push(nth(outline, 0));
    const first = p.length / 3;
    for (const [x, z, ox, oz, corner] of outline) {
      const trodden = Math.min(1, Math.max(0, (awayFromPaths(x, z) - 0.1) / 1.3));
      // The wind comes over the road: more lies behind the buildings.
      const lee = 0.75 + 0.35 * ox + 0.1 * oz;
      const swell =
        snowNoise(x * 0.32 + 11, z * 0.32) * 0.7 + snowNoise(x * 1.1, z * 1.1 + 7) * 0.3;
      // Around a corner it blows hardest, and little stays.
      const scour = small ? 1 : 0.16 + 0.84 * Math.min(1, corner / 2.2) ** 1.5;
      const height =
        (small ? 0.05 + 0.22 * swell : 0.05 + 0.75 * swell ** 1.6) *
        lee *
        scour *
        (0.12 + 0.88 * trodden);
      const reach = (small ? 0.3 : 0.45) + height * 2.4;
      for (let r = 0; r <= RINGS; r++) {
        const f = r / RINGS;
        const [px, pz] = [x + ox * (reach * f - 0.03), z + oz * (reach * f - 0.03)];
        // Beside the wall the ground dips under the building; go by the snow
        // a little way out.
        const out = Math.max(0.7, reach * f);
        const ground = snow(x + ox * out, z + oz * out);
        const own = snow(px, pz);
        const level = own + (Math.max(own, ground) - own) * (1 - f);
        p.push(px, level + height * (1 - f) ** 2.1 - 0.025 * f, pz);
        uv.push(px / tile, pz / tile);
        t.push(1, 0, 0, -1);
        const shade = 0.9 - 0.14 * (1 - f);
        c.push(shade, shade, shade, 1);
      }
    }
    for (let i = 0; i < outline.length - 1; i++) {
      for (let r = 0; r < RINGS; r++) {
        const a = first + i * (RINGS + 1) + r;
        const b = a + RINGS + 1;
        indices.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
  };
  for (const rect of FOOTPRINTS) around(rect, false);
  for (const rect of piers) around(rect, true);

  const n: number[] = [];
  VertexData.ComputeNormals(p, indices, n);
  for (let i = 0; i < n.length; i += 3) {
    // Facing up whichever way round the triangles are, and level at the rim.
    const flip = nth(n, i + 1) < 0 ? -1 : 1;
    const rim = (i / 3) % (RINGS + 1) === RINGS;
    n[i] = rim ? 0 : nth(n, i) * flip;
    n[i + 1] = rim ? 1 : nth(n, i + 1) * flip;
    n[i + 2] = rim ? 0 : nth(n, i + 2) * flip;
  }
  const data = new VertexData();
  data.positions = p;
  data.normals = n;
  data.uvs = uv;
  data.tangents = t;
  data.colors = c;
  data.indices = indices;
  const mesh = new Mesh('drifts', scene);
  data.applyToMesh(mesh);
  const material = materials.get('snow', zone);
  mesh.material = material.clone('drift-snow') ?? material;
  mesh.material.backFaceCulling = false;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  SHADOWLESS.add(mesh);
  zone.add(mesh);
}
