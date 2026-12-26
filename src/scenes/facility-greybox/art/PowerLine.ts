import { nth } from './nth';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { SHADOWLESS, type LightZone } from './StationLights';
import { groundHeight, snowNoise } from './Terrain';

const STEP = 17;
/** Where the wires sit on a post: height, then places along the crossarm. */
const ARMS = [
  [7.5, [-0.6, 0.62, 0.36]],
  [6.5, [-0.36, 0.36]],
] as const;

/** Posts from the horizon, along the road and round behind the yard. */
function route(): Vector3[] {
  const posts: Array<readonly [number, number]> = [];
  for (let i = 11; i >= 0; i--) {
    const x = -25 - i * STEP;
    posts.push([x, -14.4 - Math.max(0, -x - 70) * 0.09]);
  }
  posts.push([-13, -34.5], [9, -35], [31, -35], [50, -34.5]);
  return posts.map(([x, z]) => new Vector3(x, groundHeight(x, z) - 0.25, z));
}

/** Metres from the nearest ground the player can stand on. */
function beyondReach(p: Vector3): number {
  const x = Math.max(-64 - p.x, 0, p.x - 61);
  const z = Math.max(0, Math.abs(p.z) - (p.x < -20 ? 12 : 32));
  return Math.hypot(x, z, 4);
}

/**
 * The line that once brought power up the valley. The posts are one model,
 * drawn many times over; the wires thicken with distance, so that far away
 * they stay thin lines instead of breaking into dashes. Returns what hides the
 * wires as the storm comes in.
 */
export function buildPowerLine(
  scene: Scene,
  zone: LightZone,
  post: (at: Vector3, yaw: number) => void,
): (storm: number) => void {
  const posts = route();
  const yaws = posts.map((at, i) => {
    const before = posts[i - 1] ?? at;
    const after = posts[i + 1] ?? at;
    // The crossarm halves the angle of the line.
    return Math.atan2(after.x - before.x, after.z - before.z);
  });
  const wires: Mesh[] = [];
  const string = (a: Vector3, b: Vector3, sag: number): void => {
    const path = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const at = Vector3.Lerp(a, b, t);
      at.y -= sag * 4 * t * (1 - t);
      return at;
    });
    wires.push(
      CreateTube(
        'wire',
        {
          path,
          radiusFunction: (i) => Math.max(0.009, beyondReach(nth(path, i)) * 0.00062),
          tessellation: 4,
        },
        scene,
      ),
    );
  };
  const hold = (i: number, height: number, along: number): Vector3 => {
    const yaw = nth(yaws, i);
    const side = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    return nth(posts, i).add(side.scale(along)).addInPlaceFromFloats(0, height, 0);
  };
  for (const [i, at] of posts.entries()) {
    post(at, nth(yaws, i));
    for (const [height, places] of ARMS) {
      for (const along of places) {
        // Years of ice have stretched them unevenly; one has come down.
        const slack = 0.55 + 0.5 * snowNoise(i * 3.7, along * 9 + height);
        if (i + 1 < posts.length) {
          if (i === 9 && height < 7 && along > 0) continue;
          string(hold(i, height, along), hold(i + 1, height, along), slack);
        } else if (height > 7) {
          string(hold(i, height, along), new Vector3(48 + along, 3.3, -24.1), 0.4);
        }
      }
    }
  }
  const line = Mesh.MergeMeshes(wires, true, true);
  if (line === null) return () => undefined;
  line.name = 'power-line';
  const material = new StandardMaterial('power-line-mat', scene);
  material.diffuseColor = new Color3(0.34, 0.38, 0.44);
  // White with rime.
  material.specularColor = new Color3(0.08, 0.08, 0.09);
  line.material = material;
  line.isPickable = false;
  line.freezeWorldMatrix();
  SHADOWLESS.add(line);
  zone.add(line);
  return (storm) => {
    const seen = Math.max(0, 1 - storm * 2.2);
    line.setEnabled(seen > 0.02);
    material.alpha = seen;
  };
}
