/**
 * Milestone 1.0 — Final Decision Controller.
 *
 * Manages prerequisites, selection state, and confirmation for the three endings:
 * - SILENCE (Protocol Omega)
 * - RESPONSE (Protocol Sigma)
 * - ARCHIVE (Protocol Delta)
 */

import type { NarrativeFactRegistry } from '../narrative/NarrativeFactRegistry';
import type { EndingPathway } from '../flow/GameChapter';

/** Live world conditions an ending depends on beyond recorded facts. */
export interface EndingWorldQuery {
  isRooftopCircuitEnergized(): boolean;
  isArchiveAreaDiscovered(): boolean;
}

export type TerminalAccess =
  { readonly available: true } | { readonly available: false; readonly reason: string };

export interface DecisionOption {
  readonly id: EndingPathway;
  readonly code: string;
  readonly title: string;
  readonly summary: string;
  readonly narrativeConsequence: string;
}

export const DECISION_OPTIONS: Record<EndingPathway, DecisionOption> = {
  SILENCE: {
    id: 'SILENCE',
    code: 'PROTOCOL OMEGA',
    title: 'Total Station Silence',
    summary:
      'Sever incoming signal carrier, purge demodulation buffer, trip breaker, and seal all station transmission records.',
    narrativeConsequence:
      'The signal is silenced. Station Echo goes cold, preserving containment at the cost of answers.',
  },
  RESPONSE: {
    id: 'RESPONSE',
    code: 'PROTOCOL SIGMA',
    title: 'Broadcast Response',
    summary:
      'Route reverse telemetry pulse through rooftop array to broadcast an acknowledgment packet back to origin bearing.',
    narrativeConsequence:
      'The response is transmitted into the freezing night sky. Something out in the dark receives your coordinates.',
  },
  ARCHIVE: {
    id: 'ARCHIVE',
    code: 'PROTOCOL DELTA',
    title: 'Offline Archive Extraction',
    summary:
      'Extract full raw signal logs and telemetry data into local encrypted magnetic tape before permanently disconnecting.',
    narrativeConsequence:
      'The transmission data is safely preserved on physical magnetic tape for outside investigators.',
  },
};

export class FinalDecisionController {
  private selectedPathway: EndingPathway | null = null;
  private confirmedPathway: EndingPathway | null = null;
  private readonly listeners = new Set<
    (event: { type: 'selected' | 'confirmed' | 'cancelled'; pathway: EndingPathway | null }) => void
  >();

  constructor(
    private readonly narrativeRegistry: NarrativeFactRegistry,
    private readonly world: EndingWorldQuery,
  ) {}

  /** Whether the command terminal itself may be opened, and why not. */
  public checkTerminalAccess(): TerminalAccess {
    if (this.confirmedPathway !== null) {
      return { available: false, reason: 'PROTOCOL ALREADY EXECUTED' };
    }
    if (!this.narrativeRegistry.hasFact('LocalLoopResultRevealed')) {
      return { available: false, reason: 'LOCKED — SIGNAL SOURCE NOT IDENTIFIED' };
    }
    if (!this.narrativeRegistry.hasFact('ThreatEncounterSurvived')) {
      return { available: false, reason: 'LOCKED — BUILDING NOT SECURE' };
    }
    return { available: true };
  }

  public subscribe(
    listener: (event: {
      type: 'selected' | 'confirmed' | 'cancelled';
      pathway: EndingPathway | null;
    }) => void,
  ): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(
    type: 'selected' | 'confirmed' | 'cancelled',
    pathway: EndingPathway | null,
  ): void {
    for (const listener of this.listeners) {
      try {
        listener({ type, pathway });
      } catch (err) {
        console.error('[FinalDecisionController] Listener error:', err);
      }
    }
  }

  public getOption(pathway: EndingPathway): DecisionOption {
    return DECISION_OPTIONS[pathway];
  }

  public checkPrerequisites(pathway: EndingPathway): {
    available: boolean;
    missingPrerequisites: string[];
  } {
    const missingPrerequisites: string[] = [];

    // Every ending is a decision made at the terminal, after the encounter.
    if (!this.narrativeRegistry.hasFact('ThreatEncounterSurvived')) {
      missingPrerequisites.push('Station intrusion not resolved');
    }
    if (!this.narrativeRegistry.hasFact('FinalTerminalAccessed')) {
      missingPrerequisites.push('Command terminal not accessed');
    }

    switch (pathway) {
      case 'SILENCE':
        // Nothing further: whoever reaches the terminal can always end it.
        break;

      case 'RESPONSE':
        if (!this.narrativeRegistry.hasFact('FirstTransmissionDecoded')) {
          missingPrerequisites.push('Demodulated transmission packet not decoded');
        }
        if (!this.narrativeRegistry.hasFact('AntennaAligned')) {
          missingPrerequisites.push('Rooftop antenna waveguide array not aligned');
        }
        if (!this.narrativeRegistry.hasFact('LocalLoopResultRevealed')) {
          missingPrerequisites.push('Signal loopback source telemetry not analyzed');
        }
        if (!this.world.isRooftopCircuitEnergized()) {
          missingPrerequisites.push('Rooftop antenna circuit not energized');
        }
        break;

      case 'ARCHIVE':
        if (!this.narrativeRegistry.hasFact('LocalLoopResultRevealed')) {
          missingPrerequisites.push('Signal loopback source telemetry not analyzed');
        }
        if (!this.world.isArchiveAreaDiscovered()) {
          missingPrerequisites.push('Communications archive not located');
        }
        if (!this.narrativeRegistry.hasFact('ArchiveEvidenceDiscovered')) {
          missingPrerequisites.push('Interim anomaly archive document not inspected');
        }
        break;
    }

    return {
      available: missingPrerequisites.length === 0,
      missingPrerequisites,
    };
  }

  public selectPathway(pathway: EndingPathway): boolean {
    if (this.confirmedPathway !== null) return false;
    const check = this.checkPrerequisites(pathway);
    if (!check.available) {
      return false;
    }
    this.selectedPathway = pathway;
    this.notify('selected', pathway);
    return true;
  }

  /** One-shot: returns null when nothing valid is selected or an ending is already committed. */
  public confirmSelectedPathway(): EndingPathway | null {
    if (this.selectedPathway === null || this.confirmedPathway !== null) return null;
    const pathway = this.selectedPathway;
    // The world may have changed since selection (e.g. a breaker opened).
    if (!this.checkPrerequisites(pathway).available) return null;
    this.confirmedPathway = pathway;
    this.notify('confirmed', pathway);
    return pathway;
  }

  /** The commit failed and was rolled back: allow another attempt. */
  public revokeConfirmation(): void {
    this.confirmedPathway = null;
    this.cancelSelection();
  }

  /** Re-applies an already committed ending when a save is restored. */
  public restoreConfirmed(pathway: EndingPathway | null): void {
    this.selectedPathway = null;
    this.confirmedPathway = pathway;
  }

  public cancelSelection(): void {
    this.selectedPathway = null;
    this.notify('cancelled', null);
  }

  public getSelectedPathway(): EndingPathway | null {
    return this.selectedPathway;
  }

  public getConfirmedPathway(): EndingPathway | null {
    return this.confirmedPathway;
  }

  public reset(): void {
    this.selectedPathway = null;
    this.confirmedPathway = null;
  }
}
