import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

/** The simple shader's own fall-off: even, down to nothing at the range. */
const EVEN_FADE = '!max\\(0\\.,1\\.0-length\\(direction\\)\\/range\\);';
/** As light does it, with the 1/pi of a matt surface included. */
const SQUARE_FADE = '(0.3183/max(0.04,dot(direction,direction)));';

/**
 * Its lamp heads stop at a hard line; real ones fade out towards the side.
 * (The new text must not match the old: matches are replaced one by one.)
 */
const HARD_CONE = '!if \\(cosAngle>=lightDirection\\.w\\)';
const SOFT_CONE =
  'attenuation*=smoothstep(lightDirection.w,lightDirection.w+0.45,cosAngle);if (lightDirection.w<=cosAngle)';

/**
 * Lets the simple materials of phones add up light as light. Left alone they
 * add display colours and cut off at white, so that moonlit snow under a
 * lamp comes out cyan and pink. With this they follow the full materials,
 * and the same lamps suit both.
 */
export class OutdoorLightPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, 'OutdoorLight', 205, undefined, true, true);
  }

  override getClassName(): string {
    return 'OutdoorLightPlugin';
  }

  override isCompatible(language: ShaderLanguage): boolean {
    return language === ShaderLanguage.GLSL || language === ShaderLanguage.WGSL;
  }

  override getCustomCode(
    shaderType: string,
    language = ShaderLanguage.GLSL,
  ): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    const v = language === ShaderLanguage.WGSL ? 'vec3f' : 'vec3';
    const light = `pow(
      pow(max(baseColor.rgb * diffuseColor, ${v}(0.0)), ${v}(2.2)) * diffuseBase +
      pow(max(emissiveColor, ${v}(0.0)), ${v}(2.2)), ${v}(1.0 / 2.2))`;
    return {
      [EVEN_FADE]: SQUARE_FADE,
      [HARD_CONE]: SOFT_CONE,
      CUSTOM_FRAGMENT_BEFORE_FOG:
        language === ShaderLanguage.WGSL
          ? `color = vec4f(${light}, color.a);`
          : `color.rgb = ${light};`,
    };
  }
}

/** Gives every simple material on these meshes the lighting above. */
export function applyOutdoorLight(meshes: readonly AbstractMesh[]): void {
  const done = new Set<Material>();
  for (const mesh of meshes) {
    const { material } = mesh;
    const parts = material instanceof MultiMaterial ? material.subMaterials : [material];
    for (const part of parts) {
      if (!(part instanceof StandardMaterial) || part.disableLighting || done.has(part)) continue;
      done.add(part);
      new OutdoorLightPlugin(part);
    }
  }
}
