import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';

const TEXTURE_SIZE = 64;
const RANGE = 16;

/**
 * A soft pulsing light on every item still to be picked up. A key is a few
 * dark centimetres in an unlit room: without this, players walk past it.
 */
export class PickupGlint {
  private readonly material: StandardMaterial;
  private readonly glints: Mesh[] = [];
  private seconds = 0;

  constructor(
    private readonly scene: Scene,
    private readonly camera: Camera,
  ) {
    const texture = new DynamicTexture('pickup-glint', TEXTURE_SIZE, scene, false);
    const ctx = texture.getContext();
    const half = TEXTURE_SIZE / 2;
    const glow = ctx.createRadialGradient(half, half, 0, half, half, half);
    glow.addColorStop(0, 'rgb(255 236 190)');
    glow.addColorStop(0.14, 'rgb(190 140 60)');
    glow.addColorStop(0.45, 'rgb(52 34 12)');
    glow.addColorStop(1, 'rgb(0 0 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    texture.update();

    this.material = new StandardMaterial('pickup-glint', scene);
    this.material.emissiveTexture = texture;
    this.material.diffuseColor = Color3.Black();
    this.material.specularColor = Color3.Black();
    this.material.disableLighting = true;
    this.material.disableDepthWrite = true;
    this.material.fogEnabled = false;
    this.material.backFaceCulling = false;
    this.material.alphaMode = Constants.ALPHA_ADD;
    this.material.alpha = 0.99;
  }

  /** Attached to the pickup, so it goes out when the item is collected. */
  add(pickup: AbstractMesh): void {
    const glint = CreatePlane(`${pickup.name}-glint`, { size: 0.3 }, this.scene);
    glint.material = this.material;
    glint.parent = pickup;
    glint.billboardMode = AbstractMesh.BILLBOARDMODE_ALL;
    glint.isPickable = false;
    glint.checkCollisions = false;
    this.glints.push(glint);
  }

  update(deltaSeconds: number): void {
    this.seconds += deltaSeconds;
    // A glint now and then, as if something caught the light: not a lamp.
    const beat = (this.seconds % 3.4) / 3.4;
    const pulse = 0.14 + 0.86 * Math.exp(-(((beat - 0.5) / 0.09) ** 2));
    for (const glint of this.glints) {
      if (glint.parent?.isEnabled() !== true) continue;
      const distance = Vector3.Distance(this.camera.globalPosition, glint.getAbsolutePosition());
      glint.isVisible = distance < RANGE;
      // Dimmer up close, so it never hides what it points out.
      glint.visibility = pulse * Math.min(0.85, 0.15 + distance / 7);
      glint.scaling.setAll(0.8 + distance / 12);
    }
  }

  dispose(): void {
    for (const glint of this.glints) glint.dispose();
    this.material.dispose(false, true);
  }
}
