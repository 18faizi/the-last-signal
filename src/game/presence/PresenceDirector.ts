/**
 * Decides when the station lets the player notice that somebody else is
 * there. The rules are the player's nerves: an unseen `tension` rises with
 * every sign and with real danger, and nothing more happens until it has
 * faded. The player never sees any of this.
 */

/** What a moment may look at before it agrees to happen. */
export interface PresenceView {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The room the player is in, or undefined out in the snow. */
  readonly room: string | undefined;
  /** 0 at the start, 1 once the generator runs, 2 after the antennas. */
  readonly act: 0 | 1 | 2;
}

export interface PresenceMoment {
  readonly id: string;
  /** Larger is likelier among the moments that fit. */
  readonly weight: number;
  /** How much it frightens, 0 to 1. */
  readonly tension: number;
  /** Most times it may happen in one game. */
  readonly limit: number;
  /** Tries to happen here and now; false if the place does not suit it. */
  play(view: PresenceView): boolean;
}

/** Quiet seconds before the first sign, and between later ones. */
export const FIRST_SIGN = [35, 60] as const;
export const QUIET = [55, 120] as const;
/** Tension at which the player is left alone, and how fast it fades. */
export const TOO_TENSE = 0.35;
const FADE_PER_SECOND = 1 / 140;
/** After a moment that did not suit, the next try. */
const RETRY = 3;

export class PresenceDirector {
  private readonly played = new Map<string, number>();
  private wait: number;
  private lastId = '';
  private nerves = 0;

  constructor(
    private readonly moments: readonly PresenceMoment[],
    private readonly random: () => number = Math.random,
  ) {
    this.wait = this.between(FIRST_SIGN);
  }

  /** 0 calm, 1 terrified. */
  get tension(): number {
    return this.nerves;
  }

  /** Real danger, such as being hunted, keeps the player's nerves up. */
  strain(amount: number): void {
    this.nerves = Math.min(1, Math.max(this.nerves, amount));
  }

  /** `undisturbed` is false in menus, documents and while being hunted. */
  update(seconds: number, view: PresenceView, undisturbed: boolean): string | null {
    this.nerves = Math.max(0, this.nerves - seconds * FADE_PER_SECOND);
    if (!undisturbed) return null;
    this.wait -= seconds;
    if (this.wait > 0 || this.nerves > TOO_TENSE) return null;

    const open = this.moments.filter(
      ({ id, limit }) => id !== this.lastId && (this.played.get(id) ?? 0) < limit,
    );
    while (open.length > 0) {
      const moment = this.pick(open);
      open.splice(open.indexOf(moment), 1);
      if (moment.play(view)) {
        this.happened(moment);
        return moment.id;
      }
    }
    this.wait = RETRY;
    return null;
  }

  /** Plays one by name, whatever the tension. */
  force(id: string, view: PresenceView): boolean {
    const moment = this.moments.find((m) => m.id === id);
    if (moment?.play(view) !== true) return false;
    this.happened(moment);
    return true;
  }

  reset(): void {
    this.played.clear();
    this.nerves = 0;
    this.lastId = '';
    this.wait = this.between(FIRST_SIGN);
  }

  private happened(moment: PresenceMoment): void {
    this.played.set(moment.id, (this.played.get(moment.id) ?? 0) + 1);
    this.lastId = moment.id;
    this.strain(Math.min(1, this.nerves + moment.tension));
    this.wait = this.between(QUIET);
  }

  /** What has been seen least comes first, then chance decides. */
  private pick(open: readonly PresenceMoment[]): PresenceMoment {
    const share = open.map((m) => m.weight / (1 + 2 * (this.played.get(m.id) ?? 0)));
    let left = this.random() * share.reduce((a, b) => a + b, 0);
    for (const [i, moment] of open.entries()) {
      left -= share[i] ?? 0;
      if (left <= 0) return moment;
    }
    return open[open.length - 1] as PresenceMoment;
  }

  private between([from, to]: readonly [number, number]): number {
    return from + (to - from) * this.random();
  }
}
