/**
 * Unit tests for FinalDecisionController, EndingSequenceController, and RestartController.
 */

import { describe, expect, it, vi } from 'vitest';
import { FinalDecisionController } from '../../game/decision/FinalDecisionController';
import { applyAtomically } from '../../game/endings/AtomicEffects';
import { EndingSequenceController } from '../../game/endings/EndingSequenceController';
import { RestartController } from '../../game/flow/RestartController';
import { NarrativeFactRegistry } from '../../game/narrative/NarrativeFactRegistry';

type FactId = Parameters<NarrativeFactRegistry['unlockFact']>[0];

/** Everything true once the encounter is over and the terminal has been opened. */
const AT_TERMINAL: FactId[] = [
  'LocalLoopResultRevealed',
  'ThreatEncounterSurvived',
  'FinalTerminalAccessed',
];

function setup(facts: FactId[], world = { rooftop: false, archive: false }) {
  const narrative = new NarrativeFactRegistry();
  for (const fact of facts) narrative.unlockFact(fact);
  const decision = new FinalDecisionController(narrative, {
    isRooftopCircuitEnergized: () => world.rooftop,
    isArchiveAreaDiscovered: () => world.archive,
  });
  return { narrative, decision, world };
}

describe('FinalDecisionController', () => {
  it('keeps the terminal locked until the source is known and the encounter survived', () => {
    const { narrative, decision } = setup([]);
    expect(decision.checkTerminalAccess()).toMatchObject({ available: false });
    narrative.unlockFact('LocalLoopResultRevealed');
    expect(decision.checkTerminalAccess()).toMatchObject({ available: false });
    narrative.unlockFact('ThreatEncounterSurvived');
    expect(decision.checkTerminalAccess()).toEqual({ available: true });
  });

  it('SILENCE needs the encounter survived and the terminal accessed', () => {
    const { narrative, decision } = setup([]);
    expect(decision.checkPrerequisites('SILENCE').missingPrerequisites).toHaveLength(2);
    expect(decision.selectPathway('SILENCE')).toBe(false);

    narrative.unlockFact('ThreatEncounterSurvived');
    expect(decision.selectPathway('SILENCE')).toBe(false);

    narrative.unlockFact('FinalTerminalAccessed');
    expect(decision.selectPathway('SILENCE')).toBe(true);
    expect(decision.confirmSelectedPathway()).toBe('SILENCE');
  });

  it('RESPONSE lists exactly what is missing, including a dark rooftop circuit', () => {
    const { narrative, decision, world } = setup(AT_TERMINAL);
    expect(decision.checkPrerequisites('RESPONSE').missingPrerequisites).toHaveLength(3);
    narrative.unlockFact('FirstTransmissionDecoded');
    narrative.unlockFact('AntennaAligned');
    expect(decision.checkPrerequisites('RESPONSE').missingPrerequisites).toEqual([
      'Rooftop antenna circuit not energized',
    ]);
    world.rooftop = true;
    expect(decision.selectPathway('RESPONSE')).toBe(true);
  });

  it('ARCHIVE needs the archive located and its evidence read', () => {
    const { narrative, decision, world } = setup(AT_TERMINAL);
    expect(decision.checkPrerequisites('ARCHIVE').missingPrerequisites).toHaveLength(2);
    world.archive = true;
    expect(decision.selectPathway('ARCHIVE')).toBe(false);
    narrative.unlockFact('ArchiveEvidenceDiscovered');
    expect(decision.selectPathway('ARCHIVE')).toBe(true);
  });

  it('re-checks the world at confirmation time', () => {
    const { decision, world } = setup(
      [...AT_TERMINAL, 'FirstTransmissionDecoded', 'AntennaAligned'],
      { rooftop: true, archive: false },
    );
    decision.selectPathway('RESPONSE');
    world.rooftop = false;
    expect(decision.confirmSelectedPathway()).toBeNull();
    expect(decision.getConfirmedPathway()).toBeNull();
  });

  it('commits once: no duplicate confirm, no reselection, terminal locked', () => {
    const { decision } = setup(AT_TERMINAL);
    decision.selectPathway('SILENCE');
    expect(decision.confirmSelectedPathway()).toBe('SILENCE');
    expect(decision.confirmSelectedPathway()).toBeNull();
    expect(decision.selectPathway('SILENCE')).toBe(false);
    expect(decision.checkTerminalAccess()).toMatchObject({ available: false });
  });

  it('allows another attempt after a revoked confirmation', () => {
    const { decision } = setup(AT_TERMINAL);
    decision.selectPathway('SILENCE');
    decision.confirmSelectedPathway();
    decision.revokeConfirmation();
    expect(decision.selectPathway('SILENCE')).toBe(true);
    expect(decision.confirmSelectedPathway()).toBe('SILENCE');
  });

  it('cancels a selection', () => {
    const { decision } = setup(AT_TERMINAL);
    decision.selectPathway('SILENCE');
    decision.cancelSelection();
    expect(decision.getSelectedPathway()).toBeNull();
  });
});

describe('applyAtomically', () => {
  it('undoes applied effects in reverse order when a later one throws', () => {
    const log: string[] = [];
    const effect = (label: string) => ({
      label,
      apply: () => {
        log.push(`+${label}`);
        return () => log.push(`-${label}`);
      },
    });
    const bad = {
      label: 'bad',
      apply: () => {
        throw new Error('boom');
      },
    };
    expect(() => applyAtomically([effect('a'), effect('b'), bad, effect('c')])).toThrow('bad');
    expect(log).toEqual(['+a', '+b', '-b', '-a']);
  });
});

describe('EndingSequenceController', () => {
  it('progresses through sequence phases and finishes on skip', () => {
    const sequence = new EndingSequenceController({
      initiatingDurationMs: 100,
      executionDurationMs: 100,
      epilogueDurationMs: 100,
    });
    const listener = vi.fn();
    sequence.subscribe(listener);

    expect(sequence.getCurrentPhase()).toBe('idle');
    sequence.startEnding('RESPONSE');

    expect(sequence.getCurrentPhase()).toBe('initiating');
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ phase: 'initiating', pathway: 'RESPONSE' }),
    );

    sequence.skipToCompletion();
    expect(sequence.getCurrentPhase()).toBe('completed');
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ phase: 'completed', pathway: 'RESPONSE', progress: 1.0 }),
    );
  });
});

describe('RestartController', () => {
  it('resets all registered systems and fires restart callback', () => {
    const restartCtrl = new RestartController();
    const mockSystem1 = { reset: vi.fn() };
    const mockSystem2 = { reset: vi.fn() };
    const onRestart = vi.fn();

    restartCtrl.registerSystem(mockSystem1);
    restartCtrl.registerSystem(mockSystem2);
    restartCtrl.setRestartCallback(onRestart);

    restartCtrl.restart();

    expect(mockSystem1.reset).toHaveBeenCalledTimes(1);
    expect(mockSystem2.reset).toHaveBeenCalledTimes(1);
    expect(onRestart).toHaveBeenCalledTimes(1);
  });
});
