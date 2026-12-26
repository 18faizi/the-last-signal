import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { describe, expect, it } from 'vitest';
import { HandControl, type HandControlOptions } from '../../game/interaction/HandControl';

function setup(options: Partial<HandControlOptions> = {}) {
  const state = { value: 0, writes: 0 };
  const control = new HandControl({
    direction: new Vector3(1, 0, 0),
    travel: 1,
    read: () => state.value,
    write: (position) => {
      state.value = position;
      state.writes++;
    },
    ...options,
  });
  return { state, control };
}

describe('HandControl', () => {
  it('sets only once moved all the way, and only once', () => {
    const { state, control } = setup();
    control.pull(0.6);
    expect(state.value).toBe(0);
    control.pull(0.3);
    control.pull(0.3);
    expect(state).toEqual({ value: 1, writes: 1 });
    expect(control.fraction).toBe(1);
  });

  it('springs back when let go early', () => {
    const { control } = setup();
    control.pull(0.6);
    control.release();
    expect(control.fraction).toBe(0);
  });

  it('can stay where it is left, so a wheel takes several turns', () => {
    const { state, control } = setup({ stays: true });
    control.pull(0.5);
    control.release();
    expect(control.fraction).toBeCloseTo(0.5);
    control.pull(0.5);
    control.release();
    expect(state.value).toBe(1);
  });

  it('clicks through every position of a selector', () => {
    const { state, control } = setup({ positions: 3 });
    control.pull(0.5);
    expect(state.value).toBe(1);
    control.pull(0.5);
    expect(state.value).toBe(2);
    control.pull(-1);
    expect(state.value).toBe(0);
  });

  it('follows when something else sets it', () => {
    const { state, control } = setup({ stays: true });
    control.pull(0.4);
    control.release();
    state.value = 1;
    expect(control.fraction).toBe(1);
  });

  it('stays put when the change is refused', () => {
    const { control } = setup({ write: () => undefined });
    control.pull(1);
    control.release();
    expect(control.fraction).toBe(0);
  });
});
