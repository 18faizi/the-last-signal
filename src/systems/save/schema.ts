/**
 * Persistent Save/Load Schema for The Last Signal (Milestone 1.2).
 *
 * Fully serializable JSON DTO without any Babylon.js or DOM references.
 * Includes schema versioning, validation, and migration utilities.
 */

import type { ReceiverControls } from '../../game/signal/ReceiverControls';
import type { ReceiverRuntimeSnapshot } from '../../game/receiver/ReceiverRuntimeState';
import type { AntennaRuntimeSnapshot } from '../../game/antenna/AntennaRuntimeState';
import type { SourceAnalysisSnapshot } from '../../game/source-analysis/SourceAnalysisController';
import type { GeneratorControllerSnapshot } from '../../game/generator/GeneratorController';
import type { EndingPathway } from '../../game/flow/GameChapter';

export const CURRENT_SAVE_SCHEMA_VERSION = 1;

export interface SaveMetadata {
  readonly slotId: string;
  readonly saveVersion: number;
  readonly timestamp: number;
  readonly playtimeSeconds: number;
  readonly chapterId: string;
}

export interface PlayerSaveState {
  readonly position: readonly [number, number, number];
  readonly yaw: number;
  readonly pitch: number;
  readonly crouched: boolean;
  readonly sprinting: boolean;
  readonly activeCheckpointId: string | null;
}

export interface FacilitySaveState {
  readonly progressionPhase: string;
  readonly discoveredZoneIds: readonly string[];
  readonly activeZoneId: string | null;
  readonly openedDoorIds: readonly string[];
  readonly unlockedDoorIds: readonly string[];
  readonly collectedPickupIds: readonly string[];
  readonly activatedCheckpointIds: readonly string[];
}

export interface InventorySaveState {
  readonly itemIds: readonly string[];
  readonly activeSlot: number | null;
  readonly inspectionHistory: readonly string[];
}

export interface PowerSaveState {
  readonly generatorState: string;
  readonly breakerStates: Readonly<Record<string, boolean>>;
  readonly activeCircuitIds: readonly string[];
  readonly powerPhase: string;
  /** Full control state. Absent in older saves, where it is inferred from generatorState. */
  readonly generator?: GeneratorControllerSnapshot;
}

export interface SignalSaveState {
  readonly receiverState: string;
  readonly currentFrequencyMHz: number;
  readonly bandwidth: number;
  readonly lockConfidence: number;
  readonly decodedSignalIds: readonly string[];
  readonly signalPhase: string;
  readonly controls?: Readonly<ReceiverControls>;
  readonly progression?: ReceiverRuntimeSnapshot;
}

export interface AntennaSaveState {
  readonly azimuth: number;
  readonly elevation: number;
  readonly alignmentScore: number;
  readonly waveguideRoute: string;
  readonly telemetryReport: boolean;
  readonly selectedArray: string | null;
  readonly waveguidePorts?: Readonly<Record<string, string>>;
  readonly progression?: AntennaRuntimeSnapshot;
  readonly analysis?: Pick<SourceAnalysisSnapshot, 'state' | 'samples' | 'result'>;
}

export interface ThreatSaveState {
  readonly threatPhase: string;
  readonly threatState: string;
  readonly suspicion: number;
  readonly detection: number;
  readonly completedEventIds: readonly string[];
  readonly encounterSurvivals: number;
}

export interface NarrativeSaveState {
  readonly revealedFacts: readonly string[];
  readonly readDocumentIds: readonly string[];
}

export interface InvestigationSaveState {
  readonly discoveredDocumentIds: readonly string[];
  readonly discoveredClueIds: readonly string[];
  readonly completedChainIds: readonly string[];
  readonly highlightedClueIds: readonly string[];
  readonly unlockedFrequencies: readonly number[];
  readonly unlockedDoorCodes: readonly string[];
}

export interface ObjectivesSaveState {
  readonly activeObjectiveId: string | null;
  readonly completedObjectiveIds: readonly string[];
  readonly activeStepIndex: number;
}

export interface HintsSaveState {
  readonly activeHintLevel: string;
  readonly struggleTimeSeconds: number;
}

/** Ending outcome. Absent in saves made before an ending was committed. */
export interface EndingSaveState {
  readonly chosenEndingId: EndingPathway;
}

export interface SaveSnapshot {
  readonly saveVersion: number;
  readonly metadata: SaveMetadata;
  readonly player: PlayerSaveState;
  readonly facility: FacilitySaveState;
  readonly inventory: InventorySaveState;
  readonly power: PowerSaveState;
  readonly signal: SignalSaveState;
  readonly antenna: AntennaSaveState;
  readonly threat: ThreatSaveState;
  readonly narrative: NarrativeSaveState;
  readonly investigation?: InvestigationSaveState;
  readonly objectives: ObjectivesSaveState;
  readonly hints: HintsSaveState;
  readonly ending?: EndingSaveState;
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

/**
 * Validates whether an unknown object conforms to the SaveSnapshot schema.
 */
export function validateSaveSnapshot(raw: unknown): ValidationResult {
  const errors: string[] = [];

  if (typeof raw !== 'object' || raw === null) {
    return { valid: false, errors: ['Save data is not a valid JSON object'] };
  }

  const snap = raw as Partial<SaveSnapshot>;

  if (typeof snap.saveVersion !== 'number') {
    errors.push('Missing or invalid saveVersion');
  } else if (snap.saveVersion > CURRENT_SAVE_SCHEMA_VERSION) {
    errors.push(`Save version ${snap.saveVersion} is newer than this game supports`);
  }

  if (!snap.narrative || !Array.isArray(snap.narrative.revealedFacts)) {
    errors.push('Missing or invalid narrative state');
  }

  if (!snap.objectives || !Array.isArray(snap.objectives.completedObjectiveIds)) {
    errors.push('Missing or invalid objectives state');
  }

  if (!snap.metadata || typeof snap.metadata.slotId !== 'string') {
    errors.push('Missing or invalid metadata.slotId');
  }

  if (!snap.player || !Array.isArray(snap.player.position) || snap.player.position.length !== 3) {
    errors.push('Missing or invalid player.position');
  }

  if (!snap.facility || !Array.isArray(snap.facility.discoveredZoneIds)) {
    errors.push('Missing or invalid facility state');
  }

  if (!snap.inventory || !Array.isArray(snap.inventory.itemIds)) {
    errors.push('Missing or invalid inventory state');
  }

  if (!snap.power || typeof snap.power.generatorState !== 'string') {
    errors.push('Missing or invalid power state');
  }

  if (!snap.signal || !Array.isArray(snap.signal.decodedSignalIds)) {
    errors.push('Missing or invalid signal state');
  }

  if (!snap.antenna || typeof snap.antenna.alignmentScore !== 'number') {
    errors.push('Missing or invalid antenna state');
  }

  if (!snap.threat || typeof snap.threat.suspicion !== 'number') {
    errors.push('Missing or invalid threat state');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Migrates a raw save snapshot from earlier versions up to the current schema.
 */
export function migrateSaveSnapshot(raw: unknown): SaveSnapshot {
  const validation = validateSaveSnapshot(raw);
  if (!validation.valid) {
    throw new Error(`Cannot migrate invalid save data: ${validation.errors.join('; ')}`);
  }

  const snap = raw as SaveSnapshot;

  // Schema version 1 is currently latest. If version 2+ is introduced in later milestones,
  // migration branches can be added sequentially here.
  return snap;
}
