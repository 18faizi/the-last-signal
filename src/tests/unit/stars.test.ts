import { describe, expect, it } from 'vitest';
import { faintStars, towards } from '../../scenes/facility-greybox/art/Stars';

const degrees = (radians: number): number => (radians * 180) / Math.PI;

describe('the night sky', () => {
  it('has the pole star due north, as high as the station is far north', () => {
    const pole = towards(2.53, 89.26);
    expect(Math.abs(degrees(Math.asin(pole.y)) - 78)).toBeLessThan(1);
    expect(pole.z).toBeGreaterThan(0);
    expect(Math.abs(pole.x)).toBeLessThan(0.02);
  });

  it('keeps stars of the far south below the horizon', () => {
    expect(towards(6.4, -52.7).y).toBeLessThan(0); // Canopus
  });

  it('has many more faint stars than bright ones, the same every night', () => {
    const stars = faintStars(600);
    const brighter = (m: number): number => stars.filter((s) => s.star[2] < m).length;
    expect(brighter(6)).toBe(600);
    expect(brighter(4)).toBeLessThan(brighter(5) / 2);
    expect(faintStars(600)[599]?.direction.x).toBe(stars[599]?.direction.x);
    expect(stars.every((s) => s.direction.y >= 0)).toBe(true);
  });
});
