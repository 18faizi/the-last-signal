import { describe, expect, it } from 'vitest';
import { withoutKeyHint } from '../../core/input/touchDevice';
import { DEFAULT_BINDINGS } from '../../core/input/InputAction';
import { computeMovementIntent } from '../../game/player/MovementIntent';
import { PLACEMENTS } from '../../scenes/facility-greybox/art/placements';
import { STICK_RADIUS, stickAxes } from '../../ui/touch/stick';

describe('stickAxes', () => {
  it('ignores a resting thumb', () => {
    expect(stickAxes(0, 0)).toEqual({ x: 0, z: 0 });
    expect(stickAxes(4, -4)).toEqual({ x: 0, z: 0 });
  });

  it('walks forward when pushed up, at full speed from the rim outwards', () => {
    expect(stickAxes(0, -STICK_RADIUS).z).toBeCloseTo(1);
    expect(stickAxes(0, -STICK_RADIUS * 3).z).toBeCloseTo(1);
    expect(stickAxes(STICK_RADIUS, 0).x).toBeCloseTo(1);
  });

  it('walks slowly for a small push, and no faster diagonally', () => {
    const half = stickAxes(0, -STICK_RADIUS / 2).z;
    expect(half).toBeGreaterThan(0.2);
    expect(half).toBeLessThan(0.6);
    const { x, z } = stickAxes(200, -200);
    expect(Math.hypot(x, z)).toBeCloseTo(1);
  });
});

describe('computeMovementIntent with a stick', () => {
  it('follows the stick while it is pushed, and the keys otherwise', () => {
    const none = new Set<string>();
    const pushed = computeMovementIntent(none, none, DEFAULT_BINDINGS, { x: 0.3, z: 0.4 });
    const resting = computeMovementIntent(new Set(['KeyW']), none, DEFAULT_BINDINGS, {
      x: 0,
      z: 0,
    });
    const keys = computeMovementIntent(new Set(['KeyW']), none, DEFAULT_BINDINGS);
    expect(pushed).toMatchObject({ moveX: 0.3, moveZ: 0.4 });
    expect(resting).toEqual(keys);
  });
});

describe('withoutKeyHint', () => {
  it.each([
    ['CLOSE [ESC]', 'CLOSE'],
    ['CLOSE [J / ESC]', 'CLOSE'],
    ['[C] CONTINUE EXPLORING', 'CONTINUE EXPLORING'],
    ['Protocol [READY]', 'Protocol [READY]'],
  ])('%s', (label, expected) => {
    expect(withoutKeyHint(label)).toBe(expected);
  });
});

describe('the road barrier', () => {
  it('points across the road, where its solid part is', () => {
    const arm = PLACEMENTS.outside?.find(([model]) => model === 'barrier_arm');
    expect(arm?.[4]).toBeCloseTo(Math.PI / 2);
  });
});
