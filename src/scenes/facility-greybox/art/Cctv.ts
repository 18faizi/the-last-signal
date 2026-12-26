import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Constants } from '@babylonjs/core/Engines/constants';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  AVAILABLE,
  type InteractionAvailability,
  type InteractionTarget,
} from '../../../game/interaction/InteractionTarget';
import { SHADOWLESS } from './StationLights';
import { groundHeight } from './Terrain';

/** Middle of the picture tube, on the television on the control desk. */
const TUBE = new Vector3(-3.891, 1.176, 18.02);
const [WIDTH, HEIGHT] = [0.332, 0.25];

/** Name, where the camera hangs, what it watches, and where one might stand. */
const VIEWS = [
  { name: 'GATE', from: [-20.6, 4.4, 9], to: [-36, 0, -2], stand: [-28.5, 2.2] },
  { name: 'YARD', from: [-8, 5.4, 11.6], to: [14, 0, -8], stand: [7, -4] },
  { name: 'GENERATOR', from: [26, 5, -6], to: [42, 0.4, -8], stand: [37.5, -8] },
  { name: 'NORTH FENCE', from: [10.4, 6, 27], to: [30, 0, 22], stand: [23, 25] },
] as const;

/** Seconds one camera stays on, and how long the picture tears in between. */
const DWELL = 11;
const TEAR = 0.45;

interface CctvOptions {
  readonly scene: Scene;
  /** Everything out of doors, looked up again for every picture. */
  readonly outside: () => AbstractMesh[];
  readonly physical: boolean;
  /** Pictures per second with somebody watching. */
  readonly rate: number;
  readonly powered: () => boolean;
}

/** The security monitor: small, slow, grey pictures from around the station. */
export class Cctv implements InteractionTarget {
  readonly id = 'fg-security-monitor';
  readonly kind = 'immediate';
  readonly maxDistance = 2.2;
  readonly meshes: readonly AbstractMesh[];
  private readonly eye: FreeCamera;
  private readonly picture: RenderTargetTexture;
  private readonly overlay: DynamicTexture;
  private readonly screen: Mesh;
  private readonly glass: Mesh;
  private view = 0;
  private since = 0;
  private wait = 0;
  private clock = 0;

  constructor(private readonly options: CctvOptions) {
    const { scene, physical } = options;
    this.eye = new FreeCamera('cctv-eye', Vector3.Zero(), scene, false);
    this.eye.fov = 0.95;
    this.eye.minZ = 0.2;
    this.eye.maxZ = 600;
    const picture = new RenderTargetTexture(
      'cctv-picture',
      physical ? { width: 384, height: 288 } : { width: 200, height: 150 },
      scene,
      {
        generateMipMaps: false,
        type: physical ? Constants.TEXTURETYPE_HALF_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE,
      },
    );
    picture.activeCamera = this.eye;
    picture.renderList = [];
    picture.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    picture.gammaSpace = !physical;
    // The contact shadows' extra pass would leave the main picture washed out.
    picture.noPrePassRenderer = true;
    this.picture = picture;

    this.screen = tube('cctv-screen', scene, 0);
    this.screen.material = physical ? this.physicalTube(scene) : this.plainTube(scene);
    this.overlay = new DynamicTexture('cctv-overlay', { width: 384, height: 288 }, scene, false);
    this.overlay.hasAlpha = true;
    const film = new StandardMaterial('cctv-overlay', scene);
    film.diffuseColor = film.specularColor = Color3.Black();
    film.emissiveTexture = this.overlay;
    film.opacityTexture = this.overlay;
    film.disableLighting = true;
    this.glass = tube('cctv-glass', scene, 0.0015);
    this.glass.material = film;
    this.glass.isPickable = false;
    this.meshes = [this.screen];
    this.aim();
  }

  getPrompt(): { verb: string; label: string } {
    return { verb: 'SWITCH', label: 'CAMERA' };
  }

  getAvailability(): InteractionAvailability {
    return this.options.powered() ? AVAILABLE : { status: 'disabled', reason: 'NO POWER' };
  }

  interact(): { status: 'completed' } {
    this.next();
    return { status: 'completed' };
  }

  /** Where somebody would stand to be seen on the camera after this one. */
  get stage(): { x: number; z: number } {
    const { stand } = VIEWS[(this.view + 1) % VIEWS.length] ?? VIEWS[0];
    return { x: stand[0], z: stand[1] };
  }

  /** The way to look from `stage` to face this camera; ask after `next`. */
  get facing(): number {
    const { from, stand } = VIEWS[this.view] ?? VIEWS[0];
    return Math.atan2(from[0] - stand[0], from[2] - stand[1]);
  }

  /** True while the player is close enough to see the picture. */
  get watched(): boolean {
    return this.screen.isVisible;
  }

  /** Changes to the next camera. */
  next(): void {
    this.view = (this.view + 1) % VIEWS.length;
    this.since = 0;
    this.wait = 0;
    this.aim();
  }

  update(seconds: number, viewer: Vector3): void {
    const on = this.options.powered();
    const near = Vector3.DistanceSquared(viewer, TUBE) < 64 && viewer.z > 17.6;
    const shown = on && near;
    if (this.screen.isVisible !== shown) {
      this.screen.isVisible = this.glass.isVisible = shown;
      // The engine draws only the pictures on this list.
      const pictures = this.options.scene.customRenderTargets;
      if (shown) pictures.push(this.picture);
      else pictures.splice(pictures.indexOf(this.picture), 1);
    }
    if (!shown) return;
    this.clock += seconds;
    this.since += seconds;
    this.wait -= seconds;
    if (this.since > DWELL) this.next();
    if (this.wait > 0) return;
    this.wait = 1 / this.options.rate;
    this.picture.renderList = this.options.outside();
    this.picture.resetRefreshCounter();
    this.drawOverlay();
  }

  dispose(): void {
    const pictures = this.options.scene.customRenderTargets;
    if (pictures.includes(this.picture)) pictures.splice(pictures.indexOf(this.picture), 1);
    this.picture.dispose();
    this.overlay.dispose();
    this.screen.dispose(false, true);
    this.glass.dispose(false, true);
    this.eye.dispose();
  }

  private aim(): void {
    const { from, to } = VIEWS[this.view] ?? VIEWS[0];
    this.eye.position.set(from[0], from[1], from[2]);
    this.eye.setTarget(new Vector3(to[0], groundHeight(to[0], to[2]) + to[1], to[2]));
  }

  private physicalTube(scene: Scene): PBRMaterial {
    const material = new PBRMaterial('cctv-screen', scene);
    material.albedoColor = Color3.Black();
    material.metallic = 0;
    material.roughness = 1;
    material.environmentIntensity = 0;
    material.disableLighting = true;
    material.emissiveTexture = this.picture;
    material.emissiveColor = new Color3(0.86, 1, 0.9);
    material.emissiveIntensity = 0.8;
    return material;
  }

  private plainTube(scene: Scene): StandardMaterial {
    const material = new StandardMaterial('cctv-screen', scene);
    material.diffuseColor = material.specularColor = Color3.Black();
    material.emissiveTexture = this.picture;
    material.disableLighting = true;
    return material;
  }

  /** Lines, dust and lettering that old tape puts over everything. */
  private drawOverlay(): void {
    const ctx = this.overlay.getContext() as CanvasRenderingContext2D;
    const [w, h] = [384, 288];
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    const tearing = this.since < TEAR;
    for (let i = 0; i < (tearing ? 900 : 260); i++) {
      const shade = Math.random() > 0.5 ? 210 : 10;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},${tearing ? 0.5 : 0.16})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 9, 1.5);
    }
    // A band of bad tracking wanders up the picture.
    const band = h - ((this.clock * 23) % (h * 1.6));
    ctx.fillStyle = 'rgba(200,215,205,0.10)';
    ctx.fillRect(0, band, w, 16);
    const rim = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.86);
    rim.addColorStop(0, 'rgba(0,0,0,0)');
    rim.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(225,240,230,0.92)';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(`CAM ${this.view + 1}  ${VIEWS[this.view]?.name ?? ''}`, 22, 34);
    const time = 3 * 3600 + 12 * 60 + Math.floor(this.clock);
    const two = (n: number): string => String(Math.floor(n) % 60).padStart(2, '0');
    ctx.fillText(`0${Math.floor(time / 3600)}:${two(time / 60)}:${two(time)}`, w - 108, h - 22);
    this.overlay.update();
  }
}

/** The bulging front of a picture tube, seen from the desk (looking to -Z). */
function tube(name: string, scene: Scene, forward: number): Mesh {
  const [across, up] = [12, 9];
  const data = new VertexData();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= up; j++) {
    for (let i = 0; i <= across; i++) {
      const [u, v] = [i / across, j / up];
      const [x, y] = [u * 2 - 1, v * 2 - 1];
      // Rounded corners, and the middle nearest to the viewer.
      const pinch = 1 - 0.045 * x * x * y * y;
      positions.push(
        TUBE.x - (x * pinch * WIDTH) / 2,
        TUBE.y + (y * pinch * HEIGHT) / 2,
        TUBE.z + forward + 0.006 * (1 - (x * x + y * y) / 2),
      );
      uvs.push(u, v);
      if (i === across || j === up) continue;
      const a = j * (across + 1) + i;
      const b = a + across + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  data.positions = positions;
  data.uvs = uvs;
  data.indices = indices;
  const normals: number[] = [];
  for (let i = 0; i < positions.length; i += 3) normals.push(0, 0, 1);
  data.normals = normals;
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  mesh.freezeWorldMatrix();
  mesh.isVisible = false;
  SHADOWLESS.add(mesh);
  return mesh;
}
