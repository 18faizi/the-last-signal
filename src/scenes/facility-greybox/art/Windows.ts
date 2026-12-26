import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { FinishedRoomId } from './FinishedRoom';
import type { StationLights } from './StationLights';
import type { Opening } from './StructureSkin';
import type { SurfaceMaterials } from './Surfaces';
import type { ZoneId } from './zones';

const N = Math.PI;
const E = Math.PI / 2;
const W = -Math.PI / 2;
const HEIGHT = 0.95;
/** Outer face of the wall, and where the glass stands, from its centre. */
const FACE = 0.2;
const GLASS = 0.045;

interface WindowSpec {
  readonly at: Vector3;
  /** Direction the window looks out in. */
  readonly outward: number;
  readonly width: number;
  readonly room: FinishedRoomId;
  readonly zone: ZoneId;
}

const row = (
  room: FinishedRoomId,
  zone: ZoneId,
  outward: number,
  y: number,
  places: ReadonlyArray<readonly [x: number, z: number, width?: number]>,
): WindowSpec[] =>
  places.map(([x, z, width = 1.3]) => ({ at: new Vector3(x, y, z), outward, width, room, zone }));

/** The rooms' models have the matching recesses, frames and blinds. */
const WINDOWS: readonly WindowSpec[] = [
  ...row('control', 'lobby', N, 1.75, [
    [-7.4, 12],
    [-4.6, 12],
    [6, 12],
  ]),
  ...row('upper', 'relay', N, 4.6, [
    [-7.4, 12],
    [-3.6, 12],
    [3.6, 12],
    [7.4, 12],
  ]),
  ...row('upper', 'relay', W, 4.6, [[-10, 15]]),
  ...row('upper', 'relay', E, 4.6, [
    [10, 15],
    [10, 18],
  ]),
  ...row('staff', 'kitchen', 0, 1.75, [
    [42, -10],
    [52, -10],
    [55, -10],
  ]),
  ...row('staff', 'dormitory', N, 1.75, [
    [41.4, -24],
    [47, -24],
    [50.4, -24],
  ]),
  ...row('office', 'office', W, 1.75, [[20, -18.5]]),
  ...row('office', 'office', 0, 1.75, [[27, -12, 1.7]]),
];

/** Where the outer walls have to be cut. */
export const WINDOW_OPENINGS: readonly Opening[] = WINDOWS.map(({ at, outward, width }) => {
  const alongX = Math.abs(Math.sin(outward)) < 0.5;
  const across = alongX ? at.x : at.z;
  return {
    axis: alongX ? 2 : 0,
    at: alongX ? at.z : at.x,
    min: [across - width / 2, at.y - HEIGHT / 2],
    max: [across + width / 2, at.y + HEIGHT / 2],
  };
});

function paint(
  scene: Scene,
  name: string,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): DynamicTexture {
  const [w, h] = [512, 384];
  const texture = new DynamicTexture(name, { width: w, height: h }, scene, true);
  const ctx = texture.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, w, h);
  draw(ctx, w, h);
  texture.update();
  return texture;
}

/** Ice feathers growing in from the frame, thickest in the corners. */
function drawFrost(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  let seed = 7;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  ctx.lineCap = 'round';
  for (let i = 0; i < 520; i++) {
    const side = Math.floor(random() * 4);
    const t = random();
    // More of it low down, where the glass is coldest.
    const [x, y, turn] =
      side === 0
        ? [t * w, h, -Math.PI / 2]
        : side === 1
          ? [0, h * (0.25 + 0.75 * Math.sqrt(t)), 0]
          : side === 2
            ? [w, h * (0.25 + 0.75 * Math.sqrt(t)), Math.PI]
            : [t * w, 0, Math.PI / 2];
    const corner = Math.min(1, Math.abs(x / w - 0.5) * 2 * 0.7 + (y / h) * 0.5);
    let length = (side === 3 ? 14 : 34 + 78 * corner * corner) * (0.4 + random());
    let [px, py, angle] = [x, y, turn + (random() - 0.5) * 1.5];
    ctx.strokeStyle = `rgba(214,228,240,${0.05 + 0.1 * random()})`;
    while (length > 0) {
      const step = 5 + random() * 6;
      angle += (random() - 0.5) * 0.35;
      const [nx, ny] = [px + Math.cos(angle) * step, py + Math.sin(angle) * step];
      ctx.lineWidth = Math.min(4, 0.6 + length / 26);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(nx, ny);
      for (const turnOff of [0.9, -0.9]) {
        const twig = length * 0.16 * random();
        ctx.moveTo(nx, ny);
        ctx.lineTo(nx + Math.cos(angle + turnOff) * twig, ny + Math.sin(angle + turnOff) * twig);
      }
      ctx.stroke();
      [px, py] = [nx, ny];
      length -= step;
    }
  }
}

/** Glass one can see through, with frost at its edges. */
function clearGlass(scene: Scene): StandardMaterial {
  const frost = paint(scene, 'window-frost', (ctx, w, h) => {
    ctx.fillStyle = 'rgba(20,30,40,0.16)';
    ctx.fillRect(0, 0, w, h);
    drawFrost(ctx, w, h);
  });
  frost.hasAlpha = true;
  const material = new StandardMaterial('window-clear', scene);
  material.diffuseTexture = frost;
  material.useAlphaFromDiffuseTexture = true;
  material.emissiveColor = new Color3(0.06, 0.075, 0.1);
  // Frost catches some of a torch beam, but must not flare white.
  material.diffuseColor = new Color3(0.22, 0.24, 0.27);
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  return material;
}

/** What a window looks like from too far off to draw the room behind it. */
function paintedGlass(scene: Scene, lit: boolean): StandardMaterial {
  const name = lit ? 'window-lit' : 'window-dark';
  const texture = paint(scene, name, (ctx, w, h) => {
    const glow = ctx.createLinearGradient(0, 0, 0, h);
    glow.addColorStop(0, lit ? '#8f8a70' : '#070a0e');
    glow.addColorStop(0.55, lit ? '#7a7660' : '#0a0f15');
    glow.addColorStop(1, lit ? '#3a4a40' : '#05070a');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = lit ? 'rgba(30,26,18,0.5)' : 'rgba(150,170,190,0.05)';
    for (let y = 6; y < h * 0.4; y += 16) ctx.fillRect(0, y, w, 6);
    drawFrost(ctx, w, h);
  });
  const material = new StandardMaterial(name, scene);
  material.emissiveTexture = texture;
  material.diffuseColor = Color3.Black();
  material.specularColor = Color3.Black();
  return material;
}

/** Hangs the glass and outer frames; returns what to call as the player moves. */
export function buildWindows(
  scene: Scene,
  lights: StationLights,
  surfaces: SurfaceMaterials,
  isShown: (room: FinishedRoomId) => boolean,
): () => void {
  const outside = lights.zone('outside');
  const clear = clearGlass(scene);
  const lit = paintedGlass(scene, true);
  const dark = paintedGlass(scene, false);
  const frames: Mesh[] = [];
  const sills: Mesh[] = [];
  const panes: Array<{ spec: WindowSpec; pane: Mesh }> = [];

  for (const spec of WINDOWS) {
    const { at, outward, width } = spec;
    const out = new Vector3(Math.sin(outward), 0, Math.cos(outward));
    const across = new Vector3(Math.cos(outward), 0, -Math.sin(outward));
    const pane = CreatePlane('window-glass', { width, height: HEIGHT }, scene);
    pane.position = at.add(out.scale(GLASS));
    pane.rotation.y = outward + Math.PI;
    pane.isPickable = false;
    pane.freezeWorldMatrix();
    outside.add(pane);
    panes.push({ spec, pane });

    const bar = (
      into: Mesh[],
      dx: number,
      dy: number,
      w: number,
      h: number,
      from: number,
      to: number,
    ): void => {
      const box = CreateBox('window-bar', { width: w, height: h, depth: to - from }, scene);
      box.position = at.add(across.scale(dx)).add(out.scale((from + to) / 2));
      box.position.y += dy;
      box.rotation.y = outward;
      into.push(box);
    };
    const hw = width / 2;
    const hh = HEIGHT / 2;
    // The reveal through the wall, a frame round it and a sill to shed snow.
    bar(frames, 0, hh + 0.02, width + 0.12, 0.05, 0, FACE + 0.025);
    bar(frames, -hw - 0.03, 0, 0.06, HEIGHT + 0.06, 0, FACE + 0.025);
    bar(frames, hw + 0.03, 0, 0.06, HEIGHT + 0.06, 0, FACE + 0.025);
    bar(frames, 0, -hh - 0.03, width + 0.22, 0.06, 0, FACE + 0.1);
    for (const x of [-hw + 0.02, 0, hw - 0.02]) bar(frames, x, 0, 0.045, HEIGHT, GLASS, 0.085);
    for (const y of [-hh + 0.02, HEIGHT * 0.175, hh - 0.02]) {
      bar(frames, 0, y, width, 0.04, GLASS, 0.085);
    }
    // Snow lying on the sill, deeper at one end.
    bar(sills, 0.04, -hh + 0.012, width + 0.12, 0.035, 0.09, FACE + 0.085);
    bar(sills, -hw * 0.45, -hh + 0.035, width * 0.5, 0.04, 0.09, FACE + 0.055);
  }
  for (const [name, list, surface] of [
    ['window-frames', frames, 'steel'],
    ['window-snow', sills, 'snow'],
  ] as const) {
    const mesh = Mesh.MergeMeshes(list, true, true);
    if (mesh === null) continue;
    mesh.name = name;
    mesh.material = surfaces.get(surface, outside);
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    outside.add(mesh);
  }
  return () => {
    for (const { spec, pane } of panes) {
      pane.material = isShown(spec.room) ? clear : lights.isPowered(spec.zone) ? lit : dark;
    }
  };
}
