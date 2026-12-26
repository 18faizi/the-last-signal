import { describe, expect, it, vi } from 'vitest';
import {
  FIRST_SIGN,
  PresenceDirector,
  QUIET,
  TOO_TENSE,
  type PresenceMoment,
  type PresenceView,
} from '../../game/presence/PresenceDirector';

const VIEW: PresenceView = { x: 0, y: 0, z: 0, room: 'lobby', act: 0 };

function moment(id: string, over: Partial<PresenceMoment> = {}): PresenceMoment {
  return { id, weight: 1, tension: 0.2, limit: 9, play: () => true, ...over };
}

/** Runs for this long and lists what happened, with the time. */
function run(director: PresenceDirector, seconds: number, undisturbed = true): [string, number][] {
  const seen: [string, number][] = [];
  for (let t = 0; t < seconds; t += 0.5) {
    const id = director.update(0.5, VIEW, undisturbed);
    if (id !== null) seen.push([id, t]);
  }
  return seen;
}

describe('PresenceDirector', () => {
  it('leaves the player alone at first, then spaces its signs out', () => {
    const director = new PresenceDirector([moment('a'), moment('b')], () => 0.5);
    const seen = run(director, 600);
    expect(seen.length).toBeGreaterThan(3);
    expect(seen[0]?.[1]).toBeGreaterThanOrEqual(FIRST_SIGN[0]);
    for (let i = 1; i < seen.length; i++) {
      expect((seen[i]?.[1] ?? 0) - (seen[i - 1]?.[1] ?? 0)).toBeGreaterThanOrEqual(QUIET[0]);
      expect(seen[i]?.[0]).not.toBe(seen[i - 1]?.[0]);
    }
  });

  it('waits for frayed nerves to settle', () => {
    const director = new PresenceDirector([moment('a')], () => 0);
    director.strain(1);
    const [first] = run(director, 300);
    expect(first?.[1]).toBeGreaterThan((1 - TOO_TENSE) * 130);
  });

  it('does nothing while a menu is open or the hunt is on', () => {
    const play = vi.fn(() => true);
    const director = new PresenceDirector([moment('a', { play })], () => 0);
    run(director, 400, false);
    expect(play).not.toHaveBeenCalled();
  });

  it('tries another moment when one does not suit the place', () => {
    const director = new PresenceDirector(
      [moment('no', { play: () => false, weight: 100 }), moment('yes')],
      () => 0,
    );
    expect(run(director, 60).map(([id]) => id)).toEqual(['yes']);
  });

  it('never repeats a moment past its limit, until a new game', () => {
    const director = new PresenceDirector([moment('a', { limit: 1 }), moment('b')], () => 0.4);
    expect(run(director, 900).filter(([id]) => id === 'a')).toHaveLength(1);
    director.reset();
    expect(run(director, 900).filter(([id]) => id === 'a')).toHaveLength(1);
  });
});
