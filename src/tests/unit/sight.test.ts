import { describe, expect, it } from 'vitest';
import { inPlainView } from '../../scenes/facility-greybox/presence/sight';

const HOUSE = [23, -21, 31, -14] as const;

describe('where somebody may stand and be seen', () => {
  it('is not behind a building, nor behind its corner', () => {
    expect(inPlainView([5, -4], [40, -30], [HOUSE])).toBe(false);
    expect(inPlainView([5, -4], [30, -29], [HOUSE])).toBe(false);
  });

  it('is anywhere with nothing in between', () => {
    expect(inPlainView([5, -4], [16, -21], [HOUSE])).toBe(true);
    expect(inPlainView([5, -4], [5, -40], [HOUSE])).toBe(true);
    expect(inPlainView([40, -4], [60, -4], [HOUSE])).toBe(true);
  });

  it('is also the roof of a building', () => {
    expect(inPlainView([5, -4], [27, -17], [HOUSE])).toBe(true);
  });
});
