import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Material } from '@babylonjs/core/Materials/material';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';

/**
 * Light value stored as white in the map files (`RANGE` in art/rooms). They
 * hold its fourth root, or dark corners would break up into coloured blotches.
 */
const RANGE = 4;

/**
 * Light worked out in advance by a path tracer: bounced light, soft shadows
 * and dirt. A room has two maps, one lit by battery and moonlight and one by
 * its mains lamps; `mains` mixes in the second.
 */
export class LightMapPair {
  readonly battery: Texture;
  readonly power: Texture;
  /** 0 with the circuit dead, 1 with the lamps at full. */
  mains = 0;
  /** Brings the maps to the scale of the game's own lamps. */
  exposure = 2;

  constructor(scene: Scene, folder: string) {
    const load = (name: string): Texture => {
      const texture = new Texture(`${folder}light_${name}.webp`, scene, {
        gammaSpace: false, // the shader undoes the curve itself
        invertY: false,
      });
      texture.coordinatesIndex = 1;
      texture.wrapU = texture.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
      texture.anisotropicFilteringLevel = 4;
      return texture;
    };
    this.battery = load('battery');
    this.power = load('mains');
  }

  dispose(): void {
    this.battery.dispose();
    this.power.dispose();
  }
}

class BakedDefines {
  BAKED_LIGHT = false;
}

/**
 * Adds the baked light to a material. The engine's own light map slot adds
 * light without colouring it by the surface, so this does it properly, and
 * holds back reflections where little light falls.
 * Dim places are lifted about threefold, as eyes used to the dark would, so
 * a room stays readable on a phone in daylight without the lamps burning out.
 */
export class BakedLightPlugin extends MaterialPluginBase {
  constructor(
    material: Material,
    private readonly maps: LightMapPair,
  ) {
    super(material, 'BakedLight', 210, { BAKED_LIGHT: false }, true, true);
  }

  override getClassName(): string {
    return 'BakedLightPlugin';
  }

  override isCompatible(language: ShaderLanguage): boolean {
    return language === ShaderLanguage.GLSL || language === ShaderLanguage.WGSL;
  }

  override prepareDefines(defines: MaterialDefines): void {
    const own = defines as unknown as BakedDefines & { MAINUV2: boolean; _needUVs: boolean };
    own.BAKED_LIGHT = true;
    own._needUVs = true;
    own.MAINUV2 = true;
  }

  override getAttributes(attributes: string[]): void {
    if (!attributes.includes(VertexBuffer.UV2Kind)) attributes.push(VertexBuffer.UV2Kind);
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bakedBattery', 'bakedMains');
  }

  override getActiveTextures(textures: BaseTexture[]): void {
    textures.push(this.maps.battery, this.maps.power);
  }

  override hasTexture(texture: BaseTexture): boolean {
    return texture === this.maps.battery || texture === this.maps.power;
  }

  override isReadyForSubMesh(): boolean {
    return this.maps.battery.isReady() && this.maps.power.isReady();
  }

  override getUniforms(language = ShaderLanguage.GLSL): {
    ubo: Array<{ name: string; size: number; type: string }>;
    fragment: string;
  } {
    return {
      ubo: [{ name: 'bakedLevels', size: 2, type: 'vec2' }],
      fragment: language === ShaderLanguage.GLSL ? 'uniform vec2 bakedLevels;' : '',
    };
  }

  override bindForSubMesh(
    uniforms: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    _subMesh: SubMesh,
  ): void {
    const full = RANGE * this.maps.exposure;
    uniforms.updateFloat2('bakedLevels', full, full * this.maps.mains);
    uniforms.setTexture('bakedBattery', this.maps.battery);
    uniforms.setTexture('bakedMains', this.maps.power);
  }

  override getCustomCode(
    shaderType: string,
    language = ShaderLanguage.GLSL,
  ): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    const simple = !(this._material instanceof PBRMaterial);
    if (language === ShaderLanguage.WGSL) {
      const light = `
        var bakedLight: vec3f =
          pow(textureSample(bakedBattery, bakedBatterySampler, fragmentInputs.vMainUV2).rgb, vec3f(4.0)) * uniforms.bakedLevels.x +
          pow(textureSample(bakedMains, bakedMainsSampler, fragmentInputs.vMainUV2).rgb, vec3f(4.0)) * uniforms.bakedLevels.y;
        bakedLight = (bakedLight + vec3f(0.0035, 0.0045, 0.0065)) * (1.0 + 2.8 / (1.0 + 11.0 * dot(bakedLight, vec3f(0.333))));`;
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: `
          var bakedBatterySampler: sampler; var bakedBattery: texture_2d<f32>;
          var bakedMainsSampler: sampler; var bakedMains: texture_2d<f32>;`,
        ...(simple
          ? {
              CUSTOM_FRAGMENT_BEFORE_FOG: `${light}
                color = vec4f(pow(
                  pow(max(color.rgb, vec3f(0.0)), vec3f(2.2)) +
                  pow(baseColor.rgb * diffuseColor, vec3f(2.2)) * bakedLight, vec3f(1.0 / 2.2)), color.a);`,
            }
          : {
              CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `${light}
                finalDiffuse += bakedLight * surfaceAlbedo;
                #ifdef REFLECTION
                  finalIrradiance = vec3f(0.0);
                  finalRadianceScaled *= min(1.6, dot(bakedLight, vec3f(0.6)));
                #endif`,
            }),
      };
    }
    const light = `
      vec3 bakedLight =
        pow(texture2D(bakedBattery, vMainUV2).rgb, vec3(4.0)) * bakedLevels.x +
        pow(texture2D(bakedMains, vMainUV2).rgb, vec3(4.0)) * bakedLevels.y;
      bakedLight = (bakedLight + vec3(0.0035, 0.0045, 0.0065)) * (1.0 + 2.8 / (1.0 + 11.0 * dot(bakedLight, vec3(0.333))));`;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        uniform sampler2D bakedBattery;
        uniform sampler2D bakedMains;`,
      ...(simple
        ? {
            // The simple material works on display colours, not light values.
            CUSTOM_FRAGMENT_BEFORE_FOG: `${light}
              color.rgb = pow(
                pow(max(color.rgb, vec3(0.0)), vec3(2.2)) +
                pow(baseColor.rgb * diffuseColor, vec3(2.2)) * bakedLight, vec3(1.0 / 2.2));`,
          }
        : {
            CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `${light}
              finalDiffuse += bakedLight * surfaceAlbedo;
              #ifdef REFLECTION
                finalIrradiance = vec3(0.0);
                finalRadianceScaled *= min(1.6, dot(bakedLight, vec3(0.6)));
              #endif`,
          }),
    };
  }
}

/** Lights a room's meshes from its maps; other materials are left alone. */
export function applyBakedLight(meshes: readonly AbstractMesh[], maps: LightMapPair): void {
  const done = new Set<Material>();
  for (const mesh of meshes) {
    const { material } = mesh;
    if (material === null || done.has(material)) continue;
    if (material instanceof PBRMaterial || material instanceof StandardMaterial) {
      new BakedLightPlugin(material, maps);
      done.add(material);
    }
  }
}
