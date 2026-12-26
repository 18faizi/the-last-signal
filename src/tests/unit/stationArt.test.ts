import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chooseGraphicsPreset } from '../../core/engine/graphicsTier';
import { isHandheld } from '../../core/input/touchDevice';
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

describe('phones and tablets', () => {
  const mac =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
  it('recognises them, including an iPad posing as a Mac', () => {
    expect(isHandheld('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)', 5)).toBe(true);
    expect(isHandheld('Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5)).toBe(true);
    expect(isHandheld(mac, 5)).toBe(true);
    expect(isHandheld(mac, 0)).toBe(false);
    expect(isHandheld('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10)).toBe(false);
  });
  it('gives them the light art unless the address says otherwise', () => {
    expect(chooseGraphicsPreset('Apple GPU', '', true)).toBe('low');
    expect(chooseGraphicsPreset('Apple GPU', '', false)).toBe('high');
    expect(chooseGraphicsPreset('Apple GPU', '?graphics=medium', true)).toBe('medium');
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
      ...['public/art', 'public/art/lite'].flatMap((root) => [
        ...models.map((m) => `${root}/models/${m}.glb`),
        ...Object.values(SURFACES).map((s) => `${root}/surfaces/${s.texture}_diff.webp`),
      ]),
    ].filter((file) => !existsSync(file));
    expect(missing).toEqual([]);
  });
});
