import type { Engine } from '@babylonjs/core/Engines/engine';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { GraphicsQualityPreset } from '../../config/performanceConfig';
import { readSettings } from '../../state/settingsStorage';
import { usesTouch } from '../input/touchDevice';

/** What each quality level switches on. */
export interface GraphicsTier {
  readonly preset: GraphicsQualityPreset;
  /** Physically based shading with normal maps; otherwise simple lit textures. */
  readonly pbr: boolean;
  readonly ambientOcclusion: boolean;
  readonly bloom: boolean;
  readonly shadowMapSize: number;
  readonly snowParticles: number;
  readonly maxLightsPerSurface: number;
  /** Shortens draw distances and coarsens the terrain below 1. */
  readonly detail: number;
  /** Screen pixels per rendered pixel, along each axis. */
  readonly pixelSize: number;
}

export const GRAPHICS_TIERS: Readonly<Record<GraphicsQualityPreset, GraphicsTier>> = {
  high: {
    preset: 'high',
    pbr: true,
    ambientOcclusion: true,
    bloom: true,
    shadowMapSize: 2048,
    snowParticles: 3500,
    maxLightsPerSurface: 6,
    detail: 1,
    pixelSize: 1,
  },
  medium: {
    preset: 'medium',
    pbr: true,
    ambientOcclusion: false,
    bloom: true,
    shadowMapSize: 1024,
    snowParticles: 1500,
    maxLightsPerSurface: 4,
    detail: 0.8,
    pixelSize: 1,
  },
  low: {
    preset: 'low',
    pbr: false,
    ambientOcclusion: false,
    bloom: false,
    shadowMapSize: 512,
    snowParticles: 300,
    maxLightsPerSurface: 3,
    detail: 0.5,
    pixelSize: 2,
  },
};

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i;
const MODEST_RENDERER = /adreno|mali|powervr|intel.*(hd|uhd) graphics|videocore/i;

/** Picks a preset from the device and GPU name; the player's own choice or `?graphics=low|medium|high` overrides it. */
export function chooseGraphicsPreset(
  renderer: string,
  search: string,
  handheld = false,
  chosen?: GraphicsQualityPreset,
): GraphicsQualityPreset {
  const requested = new URLSearchParams(search).get('graphics');
  if (requested === 'low' || requested === 'medium' || requested === 'high') return requested;
  if (handheld) return 'low'; // more than this runs a phone out of memory
  if (chosen !== undefined) return chosen;
  if (SOFTWARE_RENDERER.test(renderer)) return 'low';
  if (MODEST_RENDERER.test(renderer)) return 'medium';
  return 'high';
}

export function detectGraphicsTier(engine: AbstractEngine): GraphicsTier {
  // Both real engines report the GPU; the null engine used in tests does not.
  const info = (engine as Partial<Pick<Engine, 'getInfo'>>).getInfo?.() ?? {
    vendor: '',
    renderer: 'software',
  };
  const handheld = usesTouch();
  const tier =
    GRAPHICS_TIERS[
      chooseGraphicsPreset(
        `${info.vendor} ${info.renderer}`,
        globalThis.location?.search ?? '',
        handheld,
        readSettings().graphics,
      )
    ];
  // A phone is short of memory, not speed, and is held close to the eye.
  return handheld ? { ...tier, pixelSize: Math.min(tier.pixelSize, 1.3) } : tier;
}
