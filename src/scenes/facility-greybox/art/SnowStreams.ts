import type { Camera } from '@babylonjs/core/Cameras/camera';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { SHADOWLESS } from './StationLights';
import { zoneAt } from './zones';

/** Direction the wind blows to, as the falling snow has it. */
const WIND = Math.atan2(-1.8, 0.9);
/** Distance of each sheet, and how fast and how large its snow looks. */
const SHEETS = [
  { radius: 2.6, speed: 0.95, across: 3, up: 2, alpha: 0.42 },
  { radius: 6, speed: 0.6, across: 4, up: 3, alpha: 0.6 },
  { radius: 13, speed: 0.38, across: 6, up: 5, alpha: 0.7 },
] as const;

/**
 * Snow in a storm is too much for single flakes: curved sheets of it stream
 * past the player on both sides, from where the wind comes to where it goes.
 */
export class SnowStreams {
  private readonly texture: DynamicTexture;
  private readonly sheets: Array<{
    mesh: Mesh;
    material: StandardMaterial;
    picture: DynamicTexture;
  }> = [];
  private shown = 0;

  constructor(
    private readonly scene: Scene,
    private readonly camera: Camera,
  ) {
    this.texture = this.paint();
    for (const [index, sheet] of SHEETS.entries()) {
      const picture = index === 0 ? this.texture : this.texture.clone();
      picture.wrapU = picture.wrapV = Texture.WRAP_ADDRESSMODE;
      picture.uScale = sheet.across;
      picture.vScale = sheet.up;
      const material = new StandardMaterial(`snow-stream-${index}`, scene);
      material.diffuseColor = Color3.Black();
      material.specularColor = Color3.Black();
      material.emissiveColor = new Color3(0.4, 0.47, 0.58);
      material.opacityTexture = picture;
      material.disableLighting = true;
      material.backFaceCulling = false;
      material.disableDepthWrite = true;
      material.fogEnabled = false;
      const mesh = this.sheet(sheet.radius);
      mesh.material = material;
      this.sheets.push({ mesh, material, picture });
    }
  }

  update(seconds: number, storm: number): void {
    const eye = this.camera.globalPosition;
    const wanted = zoneAt(eye.x, eye.y, eye.z) === undefined ? Math.max(0, storm - 0.12) : 0;
    this.shown += (wanted - this.shown) * Math.min(1, seconds * 2.5);
    for (const [index, { mesh, material, picture }] of this.sheets.entries()) {
      const { speed, alpha } = SHEETS[index] as (typeof SHEETS)[number];
      const visible = this.shown > 0.01;
      if (mesh.isEnabled() !== visible) mesh.setEnabled(visible);
      if (!visible) continue;
      mesh.position.copyFrom(eye);
      material.alpha = Math.min(0.99, this.shown * alpha);
      picture.uOffset = (picture.uOffset - seconds * speed * (0.5 + storm)) % 1;
      picture.vOffset = (picture.vOffset + seconds * speed * 0.22) % 1;
    }
  }

  dispose(): void {
    for (const { mesh, picture } of this.sheets) {
      mesh.dispose(false, true);
      picture.dispose();
    }
    this.texture.dispose();
  }

  /** Two half cylinders; u runs downwind on both, edges fade away. */
  private sheet(radius: number): Mesh {
    const [across, up] = [14, 6];
    const data = new VertexData();
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    for (const side of [-1, 1]) {
      const first = positions.length / 3;
      for (let j = 0; j <= up; j++) {
        for (let i = 0; i <= across; i++) {
          const u = i / across;
          const v = j / up;
          const angle = WIND + Math.PI + side * u * Math.PI;
          positions.push(
            Math.sin(angle) * radius,
            (v - 0.42) * radius * 2.4,
            Math.cos(angle) * radius,
          );
          uvs.push(u + (side > 0 ? 0.37 : 0), v);
          const ends = Math.min(1, Math.min(u, 1 - u) * 4.5);
          const edges = Math.min(1, Math.min(v, 1 - v) * 3.5);
          colors.push(1, 1, 1, ends * edges);
          if (i === across || j === up) continue;
          const a = first + j * (across + 1) + i;
          const b = a + across + 1;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    data.positions = positions;
    data.uvs = uvs;
    data.colors = colors;
    data.indices = indices;
    const mesh = new Mesh(`snow-stream-${radius}`, this.scene);
    data.applyToMesh(mesh);
    mesh.hasVertexAlpha = true;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    SHADOWLESS.add(mesh);
    return mesh;
  }

  /** Flakes drawn out by their speed, over faint wisps; tiles both ways. */
  private paint(): DynamicTexture {
    const size = 512;
    const texture = new DynamicTexture('snow-stream', size, this.scene, true);
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, size, size);
    let seed = 11;
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const everywhere = (draw: (x: number, y: number) => void, x: number, y: number): void => {
      for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(x + dx, y + dy);
    };
    for (let i = 0; i < 16; i++) {
      const [w, h] = [90 + random() * 130, 14 + random() * 26];
      const strength = 0.05 + random() * 0.09;
      everywhere(
        (x, y) => {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(0.18);
          ctx.scale(w, h);
          const wisp = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          wisp.addColorStop(0, `rgba(255,255,255,${strength})`);
          wisp.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = wisp;
          ctx.fillRect(-1, -1, 2, 2);
          ctx.restore();
        },
        random() * size,
        random() * size,
      );
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < 1100; i++) {
      const length = 2 + random() ** 2 * 13;
      const width = 0.8 + random() ** 4 * 2;
      const slope = 0.12 + random() * 0.14;
      ctx.strokeStyle = `rgba(255,255,255,${0.16 + random() * 0.5})`;
      ctx.lineWidth = width;
      everywhere(
        (x, y) => {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + length, y + length * slope);
          ctx.stroke();
        },
        random() * size,
        random() * size,
      );
    }
    texture.hasAlpha = true;
    texture.update();
    return texture;
  }
}
