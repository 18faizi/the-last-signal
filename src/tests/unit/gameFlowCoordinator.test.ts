import { describe, expect, it } from 'vitest';
import {
  furthestChapter,
  GameFlowCoordinator,
  isEarnedFact,
  type FlowMilestones,
} from '../../game/flow/GameFlowCoordinator';
import { CHAPTER_DEFINITIONS } from '../../game/flow/GameChapter';
import { GameFlowState } from '../../game/flow/GameFlowState';
import { HintController } from '../../game/hints/HintController';
import { NarrativeFactRegistry } from '../../game/narrative/NarrativeFactRegistry';
import { ObjectiveController } from '../../game/objectives/ObjectiveController';

const NONE: FlowMilestones = {
  perimeterReached: false,
  controlBuildingEntered: false,
  generatorAccessFound: false,
  generatorRunning: false,
  controlRoomPowered: false,
  signalLocked: false,
  transmissionDecoded: false,
  sourceAnalysisResolved: false,
  encounterSurvived: false,
};

function setup() {
  let milestones = NONE;
  const flow = new GameFlowState();
  const objectives = new ObjectiveController();
  const narrative = new NarrativeFactRegistry();
  const chapters: string[] = [];
  flow.subscribe((e) => {
    if (e.kind === 'ChapterChanged') chapters.push(e.chapter);
  });
  const coordinator = new GameFlowCoordinator({
    flow,
    objectives,
    narrative,
    hints: new HintController(),
    readMilestones: () => milestones,
  });
  return {
    flow,
    objectives,
    narrative,
    chapters,
    coordinator,
    reach: (next: Partial<FlowMilestones>) => {
      milestones = { ...milestones, ...next };
      coordinator.sync();
    },
  };
}

const ORDERED: ReadonlyArray<readonly [Partial<FlowMilestones>, string]> = [
  [{ perimeterReached: true }, 'CompoundEntry'],
  [{ controlBuildingEntered: true }, 'FacilityInvestigation'],
  [{ generatorAccessFound: true }, 'PowerRestoration'],
  [{ generatorRunning: true, controlRoomPowered: true }, 'SignalDiscovery'],
  [{ signalLocked: true, transmissionDecoded: true }, 'SourceAnalysis'],
  [{ sourceAnalysisResolved: true }, 'ThreatAftermath'],
  [{ encounterSurvived: true }, 'FinalDecision'],
];

describe('GameFlowCoordinator', () => {
  it('does nothing before the game starts', () => {
    const t = setup();
    t.reach({ perimeterReached: true });
    expect(t.flow.chapter).toBe('Arrival');
  });

  it('walks every chapter in order with a live objective in each', () => {
    const t = setup();
    t.flow.startGame();
    t.coordinator.sync();
    expect(t.objectives.getActiveObjective()?.definition.id).toBe('obj-reach-gate');
    for (const [milestone, chapter] of ORDERED) {
      t.reach(milestone);
      expect(t.flow.chapter).toBe(chapter);
      expect(t.objectives.getActiveObjective()?.definition.id).toBe(
        CHAPTER_DEFINITIONS[t.flow.chapter].primaryObjectiveId,
      );
    }
    expect(t.chapters).toEqual(ORDERED.map(([, chapter]) => chapter));
    expect(t.flow.isFinalDecisionUnlocked).toBe(true);
  });

  it('is idempotent', () => {
    const t = setup();
    t.flow.startGame();
    t.reach({ perimeterReached: true });
    t.coordinator.sync();
    t.coordinator.sync();
    expect(t.chapters).toEqual(['CompoundEntry']);
  });

  it('catches up through every intermediate chapter in one sync', () => {
    const t = setup();
    t.flow.startGame();
    t.reach({ sourceAnalysisResolved: true });
    expect(t.chapters).toEqual(ORDERED.slice(0, 6).map(([, chapter]) => chapter));
  });

  it('never goes backwards when a circuit is switched off again', () => {
    const t = setup();
    t.flow.startGame();
    t.reach({ controlRoomPowered: true });
    t.reach({ controlRoomPowered: false });
    expect(t.flow.chapter).toBe('SignalDiscovery');
  });

  it('records earned facts from the systems and never enters Ending by itself', () => {
    const t = setup();
    t.flow.startGame();
    t.reach({
      controlRoomPowered: true,
      transmissionDecoded: true,
      sourceAnalysisResolved: true,
      encounterSurvived: true,
    });
    for (const fact of [
      'GeneratorRestored',
      'FirstTransmissionDecoded',
      'LocalLoopResultRevealed',
      'ThreatEncounterSurvived',
    ] as const) {
      expect(t.narrative.hasFact(fact)).toBe(true);
      expect(isEarnedFact(fact)).toBe(true);
    }
    expect(isEarnedFact('SecurityLogRead')).toBe(false);
    expect(t.flow.chapter).toBe('FinalDecision');
  });

  it('starts at Arrival with nothing achieved', () => {
    expect(furthestChapter(NONE)).toBe('Arrival');
  });

  it('every chapter objective up to the decision exists in the catalog', () => {
    const objectives = new ObjectiveController();
    for (const chapter of ['Arrival', ...ORDERED.map(([, c]) => c)]) {
      const id =
        CHAPTER_DEFINITIONS[chapter as keyof typeof CHAPTER_DEFINITIONS].primaryObjectiveId;
      expect(objectives.activateObjective(id), id).toBe(true);
    }
  });
});
