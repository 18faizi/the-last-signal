/**
 * Milestone 1.0 — Game Flow Coordinator.
 *
 * The one place chapters, objectives, hints and progression facts are derived
 * from the REAL domain systems. Domain controllers never know about chapters;
 * the scene asks this class to `sync()` whenever something meaningful changes
 * (zone entered, circuit energized, signal decoded, encounter resolved, state
 * restored).
 *
 * Deriving from live state rather than reacting to single events makes the
 * flow order-tolerant: if the player starts the generator before finishing
 * the investigation, or a save is restored, the next sync catches up through
 * every chapter in between using only legal transitions. It never moves
 * backwards and never advances past FinalDecision — Ending is entered only by
 * committing a protocol.
 *
 * Babylon/DOM-free.
 */
import type { HintController } from '../hints/HintController';
import type { NarrativeFactId, NarrativeFactRegistry } from '../narrative/NarrativeFactRegistry';
import type { ObjectiveController } from '../objectives/ObjectiveController';
import { CHAPTER_DEFINITIONS, CHAPTER_ORDER, type GameChapter } from './GameChapter';
import type { GameFlowState } from './GameFlowState';

/** What the real systems currently report. Each flag is read live, never stored. */
export interface FlowMilestones {
  readonly perimeterReached: boolean;
  readonly controlBuildingEntered: boolean;
  readonly generatorAccessFound: boolean;
  readonly generatorRunning: boolean;
  readonly controlRoomPowered: boolean;
  readonly signalLocked: boolean;
  readonly transmissionDecoded: boolean;
  readonly sourceAnalysisResolved: boolean;
  readonly encounterSurvived: boolean;
}

export interface GameFlowCoordinatorDeps {
  readonly flow: GameFlowState;
  readonly objectives: ObjectiveController;
  readonly hints: HintController;
  readonly narrative: NarrativeFactRegistry;
  readonly readMilestones: () => FlowMilestones;
}

/** Milestone that ends each playable chapter, in chapter order. */
const CHAPTER_EXITS: ReadonlyArray<readonly [GameChapter, keyof FlowMilestones]> = [
  ['Arrival', 'perimeterReached'],
  ['CompoundEntry', 'controlBuildingEntered'],
  ['FacilityInvestigation', 'generatorAccessFound'],
  ['PowerRestoration', 'controlRoomPowered'],
  ['SignalDiscovery', 'transmissionDecoded'],
  ['SourceAnalysis', 'sourceAnalysisResolved'],
  ['ThreatAftermath', 'encounterSurvived'],
];

const FACT_SOURCES: ReadonlyArray<readonly [keyof FlowMilestones, NarrativeFactId]> = [
  ['controlRoomPowered', 'GeneratorRestored'],
  ['transmissionDecoded', 'FirstTransmissionDecoded'],
  ['sourceAnalysisResolved', 'LocalLoopResultRevealed'],
  ['encounterSurvived', 'ThreatEncounterSurvived'],
];

const STEP_SOURCES: ReadonlyArray<readonly [keyof FlowMilestones, string, string]> = [
  ['generatorRunning', 'obj-restore-power', 'step-start-gen'],
  ['controlRoomPowered', 'obj-restore-power', 'step-route-breaker'],
  ['signalLocked', 'obj-decode-signal', 'step-tune-freq'],
  ['transmissionDecoded', 'obj-decode-signal', 'step-decode-packet'],
  ['sourceAnalysisResolved', 'obj-analyze-source', 'step-run-telemetry'],
];

/**
 * Facts that record something the player DID. Only the system that saw it
 * happen may unlock them; clue/document discoveries must not, or reading a
 * report about an intrusion would count as having survived one.
 */
const EARNED_FACTS: ReadonlySet<NarrativeFactId> = new Set<NarrativeFactId>([
  'GeneratorRestored',
  'FirstTransmissionDecoded',
  'AntennaAligned',
  'LocalLoopResultRevealed',
  'ThreatEncounterSurvived',
  'FinalTerminalAccessed',
]);

export function isEarnedFact(id: NarrativeFactId): boolean {
  return EARNED_FACTS.has(id);
}

const chapterIndex = (chapter: GameChapter): number => CHAPTER_ORDER.indexOf(chapter);

/** Furthest chapter the milestones justify (an earlier unmet exit is implied by a later met one). */
export function furthestChapter(milestones: FlowMilestones): GameChapter {
  let furthest: GameChapter = 'Arrival';
  for (const [chapter, exit] of CHAPTER_EXITS) {
    if (milestones[exit]) {
      furthest = CHAPTER_ORDER[chapterIndex(chapter) + 1] ?? furthest;
    }
  }
  return furthest;
}

export class GameFlowCoordinator {
  private syncing = false;

  constructor(private readonly deps: GameFlowCoordinatorDeps) {}

  /** Idempotent: call after any meaningful change. Re-entrant calls are ignored. */
  sync(): void {
    const { flow, objectives, hints, narrative } = this.deps;
    if (!flow.isGameStarted || this.syncing) return;
    this.syncing = true;
    try {
      const milestones = this.deps.readMilestones();
      for (const [milestone, fact] of FACT_SOURCES) {
        if (milestones[milestone] && narrative.unlockFact(fact)) hints.notifyProgress();
      }
      for (const [milestone, objectiveId, stepId] of STEP_SOURCES) {
        if (milestones[milestone] && objectives.completeStep(objectiveId, stepId)) {
          hints.notifyProgress();
        }
      }

      const target = chapterIndex(furthestChapter(milestones));
      while (chapterIndex(flow.chapter) < target) {
        const next = CHAPTER_ORDER[chapterIndex(flow.chapter) + 1];
        if (next === undefined) break;
        objectives.completeObjective(CHAPTER_DEFINITIONS[flow.chapter].primaryObjectiveId);
        flow.advanceToChapter(next);
      }

      if (chapterIndex(flow.chapter) <= chapterIndex('FinalDecision')) {
        if (flow.chapter === 'FinalDecision') flow.unlockFinalDecision();
        const objectiveId = CHAPTER_DEFINITIONS[flow.chapter].primaryObjectiveId;
        objectives.activateObjective(objectiveId);
        hints.setActiveObjective(objectiveId);
      }
      this.mirrorObjectives();
    } finally {
      this.syncing = false;
    }
  }

  /** Called once a protocol is committed: no objective or hint remains outstanding. */
  onEndingCommitted(): void {
    this.deps.objectives.completeObjective(CHAPTER_DEFINITIONS.FinalDecision.primaryObjectiveId);
    this.deps.hints.setActiveObjective(null);
    this.mirrorObjectives();
  }

  private mirrorObjectives(): void {
    const { flow, objectives } = this.deps;
    const active = objectives.getActiveObjective();
    flow.syncObjectives(
      active === null ? [] : [active.definition.id],
      objectives.getCompletedObjectives().map((o) => o.definition.id),
    );
  }
}
