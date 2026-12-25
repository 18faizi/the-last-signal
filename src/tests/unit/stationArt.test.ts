import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chooseGraphicsPreset } from '../../core/engine/graphicsTier';
import { PLACEMENTS, REPLACEMENTS } from '../../scenes/facility-greybox/art/placements';
import { SURFACES } from '../../scenes/facility-greybox/art/Surfaces';
import { groundHeight } from '../../scenes/facility-greybox/art/Terrain';
import { zoneAt } from '../../scenes/facility-greybox/art/zones';

describe('graphics preset', () => {
  it('uses the simple look on software rendering', () => {
    expect(chooseGraphicsPreset('Google SwiftShader', '')).toBe('low');
  });
  it('uses medium on integrated and high on dedicated graphics', () => {
    expect(chooseGraphicsPreset('Intel(R) UHD Graphics 620', '')).toBe('medium');
    expect(chooseGraphicsPreset('NVIDIA GeForce RTX 3060', '')).toBe('high');
  });
  it('lets the address override the choice, and ignores nonsense', () => {
    expect(chooseGraphicsPreset('Google SwiftShader', '?graphics=high')).toBe('high');
    expect(chooseGraphicsPreset('Google SwiftShader', '?graphics=ultra')).toBe('low');
  });
});

describe('terrain', () => {
  it('stays close to the level walking surface on the paths', () => {
    for (const [x, z] of [
      [-58, 0],
      [-30, 2],
      [0, 0],
      [30, 1],
      [44, -8],
    ] as const) {
      expect(Math.abs(groundHeight(x, z))).toBeLessThan(0.2);
    }
  });
  it('drops below building floors and rises into mountains', () => {
    expect(groundHeight(0, 20)).toBeLessThan(-0.2);
    expect(groundHeight(47, 0)).toBeLessThan(-0.2);
    expect(groundHeight(20, 280)).toBeGreaterThan(10);
  });
});

describe('rooms and models', () => {
  it('tells rooms from the open air', () => {
    expect(zoneAt(-5, 1, 20)).toBe('control');
    expect(zoneAt(5, 1, 23)).toBe('archive');
    expect(zoneAt(47, 1, 0)).toBe('generator');
    expect(zoneAt(0, 1, 0)).toBeUndefined();
  });
  it('has a file for every placed model and surface', () => {
    const models = [
      ...REPLACEMENTS.map(([, model]) => model),
      ...Object.values(PLACEMENTS).flatMap((list) => list.map(([model]) => model)),
    ];
    const missing = [
      ...models.map((m) => `public/art/models/${m}.glb`),
      ...Object.values(SURFACES).map((s) => `public/art/surfaces/${s.texture}_diff.webp`),
    ].filter((file) => !existsSync(file));
    expect(missing).toEqual([]);
  });
});
