import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detectGraphicsTier } from '../../core/engine/graphicsTier';
import { StationLights } from '../../scenes/facility-greybox/art/StationLights';

describe('StationLights', () => {
  let engine: NullEngine;
  let scene: Scene;
  let lights: StationLights;
  let switchAll: (on: boolean) => void;
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 0.05) lights.update(0.05, t);
  };

  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
    lights = new StationLights(scene, { ...detectGraphicsTier(engine), pbr: false }, '');
    const setters: Array<(on: boolean) => void> = [];
    lights.bindPower(
      (_circuit, set) => setters.push(set),
      () => new Vector3(-16, 1.7, 7.6), // in the booth
    );
    switchAll = (on) => setters.forEach((set) => set(on));
  });

  afterEach(() => {
    lights.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('lights the nearest room first and then spreads', () => {
    const lit: number[] = [];
    lights.onLit = (place) => lit.push(Vector3.Distance(place, new Vector3(-16, 1.7, 7.6)));
    switchAll(true);
    run(0.3);
    expect(lights.isPowered('booth')).toBe(true);
    expect(lights.isPowered('control')).toBe(false);
    run(6);
    expect(lights.isPowered('control')).toBe(true);
    expect(lit.length).toBeGreaterThan(2);
    expect(lit[0]).toBeLessThan(2);
    expect(lights.mainsLevel('booth')).toBeCloseTo(1);
  });

  it('goes dark at once, and keeps the battery lamp lit', () => {
    const bulb = lights.zone('booth').lights.at(-1);
    const full = bulb?.intensity;
    switchAll(true);
    run(8);
    switchAll(false);
    expect(lights.isPowered('booth')).toBe(false);
    run(6);
    expect(lights.mainsLevel('booth')).toBeCloseTo(0);
    expect(bulb?.intensity).toBe(full);
  });
});
