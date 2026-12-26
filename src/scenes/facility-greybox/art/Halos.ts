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

const SIZE = 64;

interface Halo {
  readonly mesh: Mesh;
  readonly at: Vector3;
  readonly range: number;
  level: number;
}

/**
 * The shine around a bare lamp for machines without bloom: one small picture
 * each, where a glow effect would have to draw the whole station twice.
 */
export class Halos {
  private readonly halos: Halo[] = [];
  private readonly material: StandardMaterial;

  constructor(private readonly scene: Scene) {
    const texture = new DynamicTexture('halo', SIZE, scene, false);
    const ctx = texture.getContext();
    const half = SIZE / 2;
    const shine = ctx.createRadialGradient(half, half, 0, half, half, half);
    shine.addColorStop(0, 'rgb(170 160 140)');
    shine.addColorStop(0.18, 'rgb(84 78 66)');
    shine.addColorStop(0.5, 'rgb(20 18 15)');
    shine.addColorStop(1, 'rgb(0 0 0)');
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, SIZE, SIZE);
    texture.update();
    const material = new StandardMaterial('halo', scene);
    material.emissiveTexture = texture;
    material.diffuseColor = Color3.Black();
    material.specularColor = Color3.Black();
    material.disableLighting = true;
    material.disableDepthWrite = true;
    material.fogEnabled = false;
    material.alphaMode = Constants.ALPHA_ADD;
    material.alpha = 0.99;
    this.material = material;
  }

  /** Returns a dimmer for the new halo, 0 to 1. */
  add(at: Vector3, size: number, range: number): (level: number) => void {
    const mesh = CreatePlane(`halo-${this.halos.length}`, { size }, this.scene);
    mesh.material = this.material;
    mesh.position.copyFrom(at);
    mesh.billboardMode = AbstractMesh.BILLBOARDMODE_ALL;
    mesh.isPickable = false;
    mesh.checkCollisions = false;
    const halo: Halo = { mesh, at: at.clone(), range, level: 1 };
    this.halos.push(halo);
    return (level) => {
      halo.level = level;
    };
  }

  update(camera: Camera): void {
    for (const { mesh, at, range, level } of this.halos) {
      const shown = Vector3.DistanceSquared(camera.globalPosition, at) < range * range;
      mesh.isVisible = shown && level > 0.01;
      mesh.visibility = level;
    }
  }

  dispose(): void {
    for (const { mesh } of this.halos) mesh.dispose();
    this.material.dispose(false, true);
  }
}
