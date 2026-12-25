import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { StationLights } from './StationLights';
import type { SurfaceMaterials } from './Surfaces';
import type { ZoneId } from './zones';

const N = Math.PI;
const E = Math.PI / 2;
const W = -Math.PI / 2;
const WIDTH = 1.3;
const HEIGHT = 0.95;
const WALL = 0.42;

/** Centre of the wall, the outward direction, and the room behind. */
const WINDOWS: ReadonlyArray<
  readonly [x: number, y: number, z: number, outward: number, room: ZoneId, lit: boolean]
> = [
  [-7.4, 1.75, 12, N, 'lobby', true],
  [-4.6, 1.75, 12, N, 'lobby', true],
  [6, 1.75, 12, N, 'lobby', true],
  [-7.4, 4.6, 12, N, 'relay', false],
  [-3.6, 4.6, 12, N, 'relay', true],
  [3.6, 4.6, 12, N, 'relay', false],
  [7.4, 4.6, 12, N, 'relay', false],
  [-10, 4.6, 15, W, 'relay', true],
  [10, 4.6, 15, E, 'relay', false],
  [10, 4.6, 18, E, 'relay', false],
  [42, 1.75, -10, 0, 'kitchen', true],
  [52, 1.75, -10, 0, 'kitchen', true],
  [55, 1.75, -10, 0, 'kitchen', false],
  [43, 1.75, -24, N, 'dormitory', false],
  [47, 1.75, -24, N, 'dormitory', true],
  [51, 1.75, -24, N, 'dormitory', false],
  [20, 1.75, -18.5, W, 'office', true],
];

/** Frosted glass with a blind behind it, lit from the room or dark. */
function paintGlass(scene: Scene, lit: boolean): StandardMaterial {
  const w = 256;
  const h = 192;
  const name = lit ? 'window-lit' : 'window-dark';
  const texture = new DynamicTexture(name, { width: w, height: h }, scene, true);
  const ctx = texture.getContext() as CanvasRenderingContext2D;
  const glow = ctx.createRadialGradient(w * 0.55, h * 0.3, 10, w / 2, h / 2, w * 0.7);
  glow.addColorStop(0, lit ? '#e2b26a' : '#0f1720');
  glow.addColorStop(1, lit ? '#6b4620' : '#060a10');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = lit ? 'rgba(40,22,8,0.42)' : 'rgba(150,170,190,0.07)';
  for (let y = 4; y < h * 0.72; y += 9) ctx.fillRect(0, y, w, 3);
  // Ice creeping in from the frame.
  for (const [x, y] of [
    [0, h],
    [w, h],
    [0, 0],
    [w, 0],
    [w / 2, h],
  ] as const) {
    const ice = ctx.createRadialGradient(x, y, 0, x, y, 74);
    ice.addColorStop(0, lit ? 'rgba(226,236,248,0.75)' : 'rgba(150,175,200,0.4)');
    ice.addColorStop(1, 'rgba(200,220,240,0)');
    ctx.fillStyle = ice;
    ctx.fillRect(0, 0, w, h);
  }
  texture.update();
  const material = new StandardMaterial(name, scene);
  material.emissiveTexture = texture;
  material.diffuseColor = Color3.Black();
  material.specularColor = new Color3(0.005, 0.005, 0.006);
  material.specularPower = 80;
  return material;
}

export function buildWindows(
  scene: Scene,
  lights: StationLights,
  surfaces: SurfaceMaterials,
): Mesh[] {
  const lit = paintGlass(scene, true);
  const dark = paintGlass(scene, false);
  const frames = new Map<ZoneId, Mesh[]>();
  const result: Mesh[] = [];

  for (const [x, y, z, outward, room, on] of WINDOWS) {
    for (const [side, zoneId] of [
      [1, 'outside'],
      [-1, room],
    ] as const) {
      const facing = side === 1 ? outward : outward + Math.PI;
      const out = new Vector3(Math.sin(facing), 0, Math.cos(facing));
      const across = new Vector3(Math.cos(facing), 0, -Math.sin(facing));
      const face = new Vector3(x, y, z).add(out.scale(WALL / 2));
      const pane = CreatePlane('window-glass', { width: WIDTH, height: HEIGHT }, scene);
      pane.position = face.add(out.scale(0.012));
      pane.rotation.y = facing + Math.PI;
      // From inside, the glass shows the night.
      pane.material = side === 1 && on ? lit : dark;
      lights.zone(zoneId).add(pane);
      result.push(pane);

      const bars: Mesh[] = frames.get(zoneId) ?? [];
      frames.set(zoneId, bars);
      const bar = (dx: number, dy: number, w: number, h: number, d: number): void => {
        const box = CreateBox('window-bar', { width: w, height: h, depth: d }, scene);
        box.position = face.add(across.scale(dx)).add(out.scale(d / 2 - 0.02));
        box.position.y += dy;
        box.rotation.y = facing;
        bars.push(box);
      };
      const hw = WIDTH / 2;
      const hh = HEIGHT / 2;
      bar(0, hh + 0.03, WIDTH + 0.16, 0.08, 0.09);
      bar(0, -hh - 0.03, WIDTH + 0.26, 0.07, 0.17);
      bar(-hw - 0.04, 0, 0.08, HEIGHT, 0.09);
      bar(hw + 0.04, 0, 0.08, HEIGHT, 0.09);
      bar(0, 0, 0.045, HEIGHT, 0.06);
      bar(0, hh * 0.35, WIDTH, 0.035, 0.05);
    }
  }
  for (const [zoneId, bars] of frames) {
    const zone = lights.zone(zoneId);
    const mesh = Mesh.MergeMeshes(bars, true, true);
    if (mesh === null) continue;
    mesh.name = `window-frames-${zoneId}`;
    mesh.material = surfaces.get('steel', zone);
    zone.add(mesh);
    result.push(mesh);
  }
  for (const mesh of result) {
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
  }
  return result;
}
