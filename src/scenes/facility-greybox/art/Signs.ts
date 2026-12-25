import { nth } from './nth';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector4 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { GraphicsTier } from '../../../core/engine/graphicsTier';
import type { StationLights } from './StationLights';
import type { ZoneId } from './zones';

interface SignSpec {
  readonly zone: ZoneId;
  readonly lines: readonly string[];
  readonly at: readonly [number, number, number];
  readonly yaw: number;
  readonly width: number;
  readonly style?: 'station' | 'notice' | 'danger';
}

const N = Math.PI;
const E = Math.PI / 2;
const W = -Math.PI / 2;

/** Enamel signs, fixed to walls and posts. */
export const SIGNS: readonly SignSpec[] = [
  {
    zone: 'outside',
    lines: ['STATION ECHO', 'ARCTIC LISTENING POST'],
    at: [-20.45, 3.1, 2.2],
    yaw: W,
    width: 1.5,
  },
  {
    zone: 'outside',
    lines: ['SECURITY CHECKPOINT', 'ALL VISITORS REPORT HERE'],
    at: [-20.17, 2.55, 9.9],
    yaw: W,
    width: 1.5,
  },
  { zone: 'outside', lines: ['CONTROL BUILDING'], at: [2.6, 2.4, 11.77], yaw: N, width: 1.7 },
  { zone: 'outside', lines: ['GENERATOR BUILDING'], at: [46.4, 2.7, -6.23], yaw: N, width: 1.8 },
  {
    zone: 'outside',
    lines: ['DANGER', 'HIGH VOLTAGE'],
    at: [48.6, 1.8, -6.23],
    yaw: N,
    width: 0.6,
    style: 'danger',
  },
  { zone: 'outside', lines: ['GENERATOR BUILDING'], at: [39.77, 2.4, 0], yaw: W, width: 1.8 },
  { zone: 'outside', lines: ['STAFF QUARTERS'], at: [45.2, 2.4, -9.77], yaw: 0, width: 1.6 },
  { zone: 'outside', lines: ["SUPERVISOR'S OFFICE"], at: [25.6, 2.3, -22.23], yaw: N, width: 1.5 },
  {
    zone: 'outside',
    lines: ['RF HAZARD', 'KEEP CLEAR OF DISHES'],
    at: [-2.6, 7.7, 17.17],
    yaw: 0,
    width: 0.8,
    style: 'danger',
  },
  { zone: 'lobby', lines: ['MAIN CONTROL ROOM'], at: [0, 2.75, 15.83], yaw: N, width: 1.5 },
  { zone: 'lobby', lines: ['ROOF ACCESS', 'STAIRS  ▸'], at: [3.1, 2.0, 15.83], yaw: N, width: 0.9 },
  {
    zone: 'control',
    lines: ['SILENCE', 'RECEIVER IN OPERATION'],
    at: [-9.78, 2.45, 22],
    yaw: E,
    width: 0.9,
    style: 'notice',
  },
  { zone: 'control', lines: ['ARCHIVE'], at: [3.6, 2.4, 19.83], yaw: N, width: 0.9 },
  {
    zone: 'generator',
    lines: ['GENERATOR CONTROLS', 'START PROCEDURE ON PANEL'],
    at: [47, 3.2, 5.78],
    yaw: N,
    width: 1.9,
  },
  {
    zone: 'generator',
    lines: ['CAUTION', 'EAR DEFENDERS MUST BE WORN'],
    at: [40.23, 2.7, -0.6],
    yaw: E,
    width: 1.0,
    style: 'notice',
  },
  { zone: 'generator', lines: ['MAINTENANCE LOCKER'], at: [40.23, 2.35, -4], yaw: E, width: 0.9 },
  { zone: 'generator', lines: ['TUNNEL ACCESS'], at: [47, 2.8, -1.83], yaw: 0, width: 1.0 },
  { zone: 'dormitory', lines: ['STORES'], at: [54.0, 2.4, -18.83], yaw: 0, width: 0.8 },
  {
    zone: 'dormitory',
    lines: ['QUIET', 'NIGHT SHIFT SLEEPING'],
    at: [48.5, 1.8, -14.17],
    yaw: N,
    width: 0.7,
    style: 'notice',
  },
  { zone: 'kitchen', lines: ['STAFF KITCHEN'], at: [43.5, 2.45, -13.83], yaw: 0, width: 1.0 },
  {
    zone: 'tunnel',
    lines: ['◂ CONTROL', 'GENERATOR ▸'],
    at: [22.6, -2.35, 1.08],
    yaw: N,
    width: 0.9,
  },
  { zone: 'tunnel', lines: ['STAFF QUARTERS'], at: [21.08, -2.35, -9], yaw: W, width: 0.9 },
];

const PALETTES = {
  station: { back: '#23392f', text: '#e9e4d2', rim: '#e9e4d2' },
  notice: { back: '#d9d2bb', text: '#1d2a33', rim: '#1d2a33' },
  danger: { back: '#d8ad1d', text: '#17150f', rim: '#17150f' },
} as const;

/** Deterministic 0..1 noise, so signs look the same on every visit. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function paint(texture: DynamicTexture, spec: SignSpec, w: number, h: number, seed: number): void {
  const ctx = texture.getContext() as CanvasRenderingContext2D;
  const colors = PALETTES[spec.style ?? 'station'];
  const next = random(seed * 7919 + 13);
  ctx.fillStyle = colors.back;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = colors.rim;
  ctx.lineWidth = h * 0.025;
  ctx.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
  ctx.fillStyle = colors.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const weights = spec.lines.length === 1 ? [1] : [0.6, 0.4];
  let top = h * 0.13;
  spec.lines.forEach((line, i) => {
    const row = h * 0.74 * nth(weights, i);
    let size = row * 0.78;
    do {
      ctx.font = `700 ${size}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
      size *= 0.95;
    } while (ctx.measureText(line).width > w * 0.84);
    ctx.fillText(line, w / 2, top + row / 2);
    top += row;
  });
  // Weathering: run-off stains, chips around the screws, dirt at the edges.
  for (let i = 0; i < 26; i++) {
    const x = next() * w;
    const y = next() * h;
    const run = (0.1 + next() * 0.5) * h;
    const g = ctx.createLinearGradient(0, y, 0, y + run);
    g.addColorStop(0, `rgba(74,45,24,${0.05 + next() * 0.2})`);
    g.addColorStop(1, 'rgba(74,45,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 1 + next() * h * 0.03, run);
  }
  for (const x of [h * 0.14, w - h * 0.14]) {
    for (const y of [h * 0.14, h * 0.86]) {
      ctx.fillStyle = '#5c3a20';
      ctx.beginPath();
      ctx.ellipse(x, y, h * (0.03 + next() * 0.03), h * (0.03 + next() * 0.03), 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#8d9396';
      ctx.beginPath();
      ctx.arc(x, y, h * 0.022, 0, 7);
      ctx.fill();
    }
  }
  const edge = ctx.createLinearGradient(0, 0, 0, h);
  edge.addColorStop(0, 'rgba(10,8,6,0.05)');
  edge.addColorStop(1, 'rgba(10,8,6,0.4)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  texture.update();
}

export function buildSigns(scene: Scene, lights: StationLights, tier: GraphicsTier): Mesh[] {
  return SIGNS.map((spec, index) => {
    const ratio = spec.style === 'danger' ? 1.4 : spec.lines.length === 1 ? 5.2 : 3.4;
    const w = 512;
    const h = Math.round(w / ratio);
    const texture = new DynamicTexture(`sign-${index}`, { width: w, height: h }, scene, true);
    paint(texture, spec, w, h, index + 1);
    texture.anisotropicFilteringLevel = 8;
    const zone = lights.zone(spec.zone);
    let face: PBRMaterial | StandardMaterial;
    let edge: PBRMaterial | StandardMaterial;
    if (tier.pbr) {
      face = new PBRMaterial(`sign-face-${index}`, scene);
      face.albedoTexture = texture;
      face.metallic = 0;
      face.roughness = 0.38;
      face.reflectionTexture = zone.environment;
      face.environmentIntensity = zone.environmentIntensity;
      face.maxSimultaneousLights = tier.maxLightsPerSurface;
      edge = face.clone(`sign-edge-${index}`);
      edge.albedoTexture = null;
      edge.albedoColor = new Color3(0.12, 0.12, 0.12);
    } else {
      face = new StandardMaterial(`sign-face-${index}`, scene);
      face.diffuseTexture = texture;
      face.specularColor = Color3.Black();
      edge = new StandardMaterial(`sign-edge-${index}`, scene);
      edge.diffuseColor = new Color3(0.2, 0.2, 0.2);
    }
    const materials = new MultiMaterial(`sign-${index}`, scene);
    materials.subMaterials = [face, edge];
    const full = new Vector4(1, 1, 0, 0); // box faces show pictures upside down
    const mesh = CreateBox(
      `sign-${spec.lines[0]}`,
      {
        width: spec.width,
        height: spec.width / ratio,
        depth: 0.014,
        faceUV: Array<Vector4>(6).fill(full),
      },
      scene,
    );
    const vertices = mesh.getTotalVertices();
    mesh.subMeshes = [];
    new SubMesh(0, 0, vertices, 0, 6, mesh);
    new SubMesh(1, 0, vertices, 6, 30, mesh);
    mesh.material = materials;
    mesh.position.set(...spec.at);
    mesh.rotation.y = spec.yaw;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    zone.add(mesh);
    return mesh;
  });
}
