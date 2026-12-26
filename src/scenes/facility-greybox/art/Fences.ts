import { nth } from './nth';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Scene } from '@babylonjs/core/scene';
import type { LightZone } from './StationLights';
import type { SurfaceMaterials } from './Surfaces';

const BAY = 2.5;
const FABRIC_TILE = 0.9;

function chainLink(scene: Scene): StandardMaterial {
  const size = 512;
  const texture = new DynamicTexture('chain-link', size, scene, true);
  const ctx = texture.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, size, size);
  const n = 12;
  const step = size / n;
  for (const [width, color] of [
    [7, '#4c5257'],
    [3.4, '#aab2b8'],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (let i = -n; i <= n; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step + size, size);
      ctx.moveTo((i + n) * step, 0);
      ctx.lineTo((i + n) * step - size, size);
      ctx.stroke();
    }
  }
  texture.hasAlpha = true;
  texture.update(true);
  texture.anisotropicFilteringLevel = 8;
  texture.wrapU = Texture.WRAP_ADDRESSMODE;
  texture.wrapV = Texture.WRAP_ADDRESSMODE;
  const material = new StandardMaterial('chain-link-mat', scene);
  material.diffuseTexture = texture;
  material.useAlphaFromDiffuseTexture = true;
  material.backFaceCulling = false;
  material.twoSidedLighting = true;
  material.diffuseColor = new Color3(0.75, 0.8, 0.85);
  material.specularColor = new Color3(0.25, 0.25, 0.25);
  return material;
}

/** Height of the strip of wire above the fabric, leaning outwards. */
const WIRE_HIGH = 0.42;
const WIRE_LONG = 2.4;

/** Three strands with their barbs, painted: far off they fade, not flicker. */
function barbedWire(scene: Scene): StandardMaterial {
  const [w, h] = [1024, 128];
  const texture = new DynamicTexture('barbed-wire', { width: w, height: h }, scene, true);
  const ctx = texture.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, w, h);
  for (const [row, y] of [14, 62, 110].entries()) {
    for (const [width, colour] of [
      [5, '#5b6268'],
      [2.4, '#b4bcc2'],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      for (let k = 0; k < 16; k++) {
        const x = (k + 0.3 + row * 0.31) * (w / 16);
        ctx.moveTo(x - 7, y - 12);
        ctx.lineTo(x + 5, y + 12);
        ctx.moveTo(x + 8, y - 11);
        ctx.lineTo(x - 4, y + 12);
      }
      ctx.stroke();
    }
  }
  texture.hasAlpha = true;
  texture.update(true);
  texture.anisotropicFilteringLevel = 8;
  texture.wrapU = Texture.WRAP_ADDRESSMODE;
  texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  const material = new StandardMaterial('barbed-wire-mat', scene);
  material.diffuseTexture = texture;
  material.useAlphaFromDiffuseTexture = true;
  material.backFaceCulling = false;
  material.twoSidedLighting = true;
  material.diffuseColor = new Color3(0.8, 0.85, 0.9);
  material.specularColor = new Color3(0.2, 0.2, 0.2);
  return material;
}

/** Turns the solid fence blocks into chain-link bays with barbed wire. */
export function buildFences(
  scene: Scene,
  blocks: readonly AbstractMesh[],
  materials: SurfaceMaterials,
  zone: LightZone,
): Mesh[] {
  const steel: Mesh[] = [];
  const fabric: Mesh[] = [];
  const wires: Mesh[] = [];
  const bar = (
    x: number,
    y: number,
    z: number,
    length: number,
    diameter: number,
    along: 'x' | 'y' | 'z',
  ): void => {
    const rod = CreateCylinder('rod', { height: length, diameter, tessellation: 8 }, scene);
    if (along === 'x') rod.rotation.z = Math.PI / 2;
    if (along === 'z') rod.rotation.x = Math.PI / 2;
    rod.position.set(x, y, z);
    steel.push(rod);
  };

  for (const block of blocks) {
    block.computeWorldMatrix(true);
    if (block.name.includes('vehicle-gate')) {
      const { minimumWorld: a, maximumWorld: b } = block.getBoundingInfo().boundingBox;
      swingGate((a.x + b.x) / 2, a.z + 0.1, b.z - 0.1);
      block.visibility = 0;
      continue;
    }
    const { minimumWorld: a, maximumWorld: b } = block.getBoundingInfo().boundingBox;
    const alongX = b.x - a.x > b.z - a.z;
    const [from, to] = alongX ? [a.x, b.x] : [a.z, b.z];
    const cross = alongX ? (a.z + b.z) / 2 : (a.x + b.x) / 2;
    const length = to - from;
    const mid = (from + to) / 2;
    const top = 2.45;

    const panel = CreatePlane('fabric', { width: length, height: top - 0.05 }, scene);
    const uv = panel.getVerticesData(VertexBuffer.UVKind);
    if (uv !== null) {
      for (let i = 0; i < uv.length; i += 2) {
        uv[i] = (nth(uv, i) * length) / FABRIC_TILE;
        uv[i + 1] = (nth(uv, i + 1) * top) / FABRIC_TILE;
      }
      panel.setVerticesData(VertexBuffer.UVKind, uv);
    }
    panel.position.set(alongX ? mid : cross, top / 2 + 0.02, alongX ? cross : mid);
    if (!alongX) panel.rotation.y = Math.PI / 2;
    fabric.push(panel);

    const axis = alongX ? 'x' : 'z';
    const place = (along: number, y: number, len: number, d: number, dir: 'x' | 'y' | 'z'): void =>
      bar(alongX ? along : cross, y, alongX ? cross : along, len, d, dir);
    place(mid, top, length, 0.042, axis);
    place(mid, 0.12, length, 0.01, axis);
    const strip = CreatePlane('wire', { width: length, height: WIRE_HIGH }, scene);
    strip.setVerticesData(
      VertexBuffer.UVKind,
      (strip.getVerticesData(VertexBuffer.UVKind) ?? []).map((v, i) =>
        i % 2 === 0 ? (v * length) / WIRE_LONG : v,
      ),
    );
    // It leans the way the arms do.
    strip.rotation.set(0.5, alongX ? 0 : Math.PI / 2, 0);
    strip.position.set(alongX ? mid : cross + 0.18, 2.78, alongX ? cross + 0.18 : mid);
    wires.push(strip);
    const bays = Math.max(1, Math.round(length / BAY));
    for (let i = 0; i <= bays; i++) {
      const along = from + (length * i) / bays;
      place(along, 1.25, 2.5, 0.06, 'y');
      const arm = CreateCylinder('arm', { height: 0.6, diameter: 0.035, tessellation: 6 }, scene);
      arm.position.set(alongX ? along : cross + 0.14, 2.72, alongX ? cross + 0.14 : along);
      if (alongX) arm.rotation.x = 0.5;
      else arm.rotation.z = -0.5;
      steel.push(arm);
    }
    block.visibility = 0;
  }

  /** Two chained and padlocked leaves, hung between concrete pillars. */
  function swingGate(x: number, from: number, to: number): void {
    const [low, high, rail] = [0.14, 2.35, 1.2];
    const rod = (a: Vector3, b: Vector3, d: number): void => {
      steel.push(
        CreateTube('rod', { path: [a, b], radius: d / 2, tessellation: 10, cap: 3 }, scene),
      );
    };
    const middle = (from + to) / 2;
    for (const [hinge, latch, sag] of [
      [from, middle - 0.03, 0.012],
      [to, middle + 0.03, 0.03],
    ] as const) {
      // An old gate drops a little on its hinges.
      const p = (z: number, y: number): Vector3 =>
        new Vector3(x, y - (sag * (z - hinge)) / (latch - hinge), z);
      for (const y of [low, rail, high]) rod(p(hinge, y), p(latch, y), y === rail ? 0.04 : 0.055);
      rod(p(hinge, low - 0.03), p(hinge, high + 0.55), 0.07);
      rod(p(latch, low), p(latch, high), 0.055);
      rod(p((hinge + latch) / 2, low), p((hinge + latch) / 2, high), 0.035);
      rod(p(hinge, rail), p(latch, low), 0.03);
      rod(p(hinge, high), p(latch, rail), 0.03);
      for (const y of [2.52, 2.68, 2.84]) rod(p(hinge, y), p(latch, y), 0.008);
      rod(p(latch, high), p(latch, high + 0.55), 0.03);
      const width = Math.abs(latch - hinge);
      const leaf = CreatePlane('fabric', { width, height: high - low }, scene);
      const uv = leaf.getVerticesData(VertexBuffer.UVKind);
      if (uv !== null) {
        leaf.setVerticesData(
          VertexBuffer.UVKind,
          uv.map((v, i) => (v * (i % 2 === 0 ? width : high - low)) / FABRIC_TILE),
        );
      }
      leaf.position.set(x, (low + high) / 2, (hinge + latch) / 2);
      leaf.rotation.y = Math.PI / 2;
      fabric.push(leaf);
      for (const y of [0.45, 1.95]) {
        const out = Math.sign(hinge - latch);
        rod(new Vector3(x, y, hinge), new Vector3(x, y, hinge + out * 0.35), 0.03);
      }
    }
    // The chain goes twice round both leaves, and its end hangs down.
    for (let i = 0; i < 26; i++) {
      const link = CreateTorus(
        'rod',
        { diameter: 0.045, thickness: 0.011, tessellation: 10 },
        scene,
      );
      const t = i / 26;
      if (i < 18) {
        const a = (i / 18) * Math.PI * 2;
        link.position.set(
          x + Math.cos(a) * 0.065,
          1.32 - 0.03 * Math.sin(a),
          middle + Math.sin(a) * 0.1,
        );
      } else {
        link.position.set(x - 0.07, 1.3 - (i - 18) * 0.04, middle + 0.02 + 0.01 * Math.sin(i));
      }
      link.scaling.z = 1.5;
      link.rotation.set(i % 2 ? 1.2 : 0, t * 6, i % 2 ? 1.57 : 0.3);
      steel.push(link);
    }
    const lock = CreateBox('rod', { width: 0.03, height: 0.075, depth: 0.065 }, scene);
    lock.position.set(x - 0.085, 1.22, middle - 0.03);
    steel.push(lock);
    const shackle = CreateTorus(
      'rod',
      { diameter: 0.045, thickness: 0.011, tessellation: 14 },
      scene,
    );
    shackle.position.set(x - 0.085, 1.27, middle - 0.03);
    shackle.rotation.z = Math.PI / 2;
    steel.push(shackle);
  }

  const merged: Mesh[] = [];
  const frame = Mesh.MergeMeshes(steel, true, true);
  if (frame !== null) {
    frame.name = 'fence-frame';
    frame.material = materials.get('galvanised', zone);
    merged.push(frame);
  }
  const mesh = Mesh.MergeMeshes(fabric, true, true);
  if (mesh !== null) {
    mesh.name = 'fence-fabric';
    mesh.material = chainLink(scene);
    merged.push(mesh);
  }
  const strands = Mesh.MergeMeshes(wires, true, true);
  if (strands !== null) {
    strands.name = 'fence-wire';
    strands.material = barbedWire(scene);
    merged.push(strands);
  }
  for (const item of merged) {
    item.isPickable = false;
    item.freezeWorldMatrix();
    zone.add(item);
  }
  return merged;
}
