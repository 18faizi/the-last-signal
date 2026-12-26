import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Material } from '@babylonjs/core/Materials/material';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import type { LightZone } from './StationLights';

/** Height of the snow, 0 pressed down to 1 untouched, over a patch 0..1 by 0..1. */
export type Relief = (u: number, v: number) => number;

/** Deepest a boot or a wheel goes, in the units a slope is worked out in. */
const DEPTH = 0.055;

/**
 * Snow that something has pressed on, laid over the snow around it, with
 * the shape of what pressed it. `size` is that of the patch in metres, along v and across u.
 */
export function pressedSnow(
  scene: Scene,
  zone: LightZone,
  physical: boolean,
  name: string,
  relief: Relief,
  [w, h]: readonly [number, number],
  [along, across]: readonly [number, number],
  textures: BaseTexture[],
  repeats = false,
): Material {
  const paint = (
    kind: string,
    colour: (u: number, v: number) => readonly [number, number, number, number],
  ): DynamicTexture => {
    const texture = new DynamicTexture(`${name}-${kind}`, { width: w, height: h }, scene, true);
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    const image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = colour((x + 0.5) / w, 1 - (y + 0.5) / h);
        for (let k = 0; k < 4; k++) image.data[(y * w + x) * 4 + k] = (c[k] ?? 0) * 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    texture.hasAlpha = kind === 'mask';
    texture.wrapU = Texture.CLAMP_ADDRESSMODE;
    texture.wrapV = repeats ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
    texture.anisotropicFilteringLevel = 4;
    texture.update(true);
    textures.push(texture);
    return texture;
  };
  const border = (u: number, v: number): number =>
    Math.min(u, 1 - u, repeats ? 1 : Math.min(v, 1 - v)) * 14;

  // Less of the sky reaches the bottom of a hollow.
  const shade = paint('shade', (u, v) => {
    const open = Math.min(1, 0.7 + 0.3 * relief(u, v));
    return [open, open, Math.min(1, open * 1.03), 1];
  });
  const bumps = paint('relief', (u, v) => {
    const step = 1 / 96;
    const slope = DEPTH / (2 * step);
    const x = ((relief(u + step, v) - relief(u - step, v)) * slope) / across;
    const y = ((relief(u, v + step) - relief(u, v - step)) * slope) / along;
    const length = Math.hypot(x, y, 1);
    return [0.5 - x / length / 2, 0.5 - y / length / 2, 0.5 + 0.5 / length, 1];
  });
  const mask = paint('mask', (u, v) => [
    1,
    1,
    1,
    Math.min(1, border(u, v), Math.abs(relief(u, v) - 1) * 5),
  ]);
  if (!physical) {
    const simple = new StandardMaterial(name, scene);
    simple.diffuseColor = new Color3(0.9, 0.92, 0.96);
    simple.diffuseTexture = shade;
    simple.bumpTexture = bumps;
    simple.opacityTexture = mask;
    simple.specularColor = Color3.Black();
    simple.zOffset = -4;
    simple.maxSimultaneousLights = 3;
    return simple;
  }
  const material = new PBRMaterial(name, scene);
  material.albedoColor = new Color3(0.72, 0.75, 0.8);
  material.albedoTexture = shade;
  material.metallic = 0;
  material.roughness = 0.9;
  material.environmentIntensity = zone.environmentIntensity * 0.75;
  if (zone.environment !== null) material.reflectionTexture = zone.environment;
  material.bumpTexture = bumps;
  material.opacityTexture = mask;
  material.zOffset = -4;
  material.maxSimultaneousLights = 4;
  return material;
}
