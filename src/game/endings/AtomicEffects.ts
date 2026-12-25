/**
 * Milestone 1.0 — all-or-nothing world effects for a committed ending.
 *
 * Each effect applies itself and returns how to undo it. If any effect
 * throws, everything already applied is undone in reverse order and the
 * original error is rethrown, so a failed ending leaves the station exactly
 * as it was and the player can try again.
 */
export interface AtomicEffect {
  readonly label: string;
  /** Applies the effect; returns its undo. */
  readonly apply: () => () => void;
}

export function applyAtomically(effects: readonly AtomicEffect[]): void {
  const undos: Array<() => void> = [];
  for (const effect of effects) {
    try {
      undos.push(effect.apply());
    } catch (cause) {
      for (const undo of undos.reverse()) {
        try {
          undo();
        } catch (undoError) {
          console.error('[AtomicEffects] Undo failed:', undoError);
        }
      }
      throw new Error(`Ending effect "${effect.label}" failed`, { cause });
    }
  }
}
