import { nth } from './nth';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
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

/** Turns the solid fence blocks into chain-link bays with barbed wire. */
export function buildFences(
  scene: Scene,
  blocks: readonly AbstractMesh[],
  materials: SurfaceMaterials,
  zone: LightZone,
): Mesh[] {
  const steel: Mesh[] = [];
  const fabric: Mesh[] = [];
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
    const place = (
      along: number,
      y: number,
      len: number,
      d: number,
      dir: 'x' | 'y' | 'z',
      off = 0,
    ): void => bar(alongX ? along : cross + off, y, alongX ? cross + off : along, len, d, dir);
    place(mid, top, length, 0.042, axis);
    place(mid, 0.12, length, 0.01, axis);
    for (const [y, off] of [
      [2.62, 0.09],
      [2.78, 0.18],
      [2.94, 0.27],
    ] as const) {
      place(mid, y, length, 0.009, axis, off);
    }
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
  for (const item of merged) {
    item.isPickable = false;
    item.freezeWorldMatrix();
    zone.add(item);
  }
  return merged;
}
