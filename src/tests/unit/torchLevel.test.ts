import { describe, expect, it } from 'vitest';
import { torchLevel } from '../../game/player/Flashlight';

describe('torchLevel', () => {
  it('is full across a room and gentler up close, without going out', () => {
    expect(torchLevel(12)).toBe(1);
    expect(torchLevel(2)).toBeLessThan(torchLevel(4));
    expect(torchLevel(0)).toBeGreaterThan(0.01);
  });
});
