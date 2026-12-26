/**
 * Milestone 1.0 — Progression Recovery & Soft-Lock Validator.
 *
 * Inspects runtime snapshots and game state to detect soft-locks or inconsistencies
 * before or during checkpoint restore operations.
 */

import type { GameChapter } from '../flow/GameChapter';
import type { RuntimeCheckpointSnapshot } from './RuntimeCheckpointSnapshot';

const GATE_DOOR_ID = 'fg-door-compound-gate';
const GATE_KEY_PICKUP_ID = 'fg-pickup-compound-gate-key';
const GATE_KEY_ITEM_ID = 'fg-compound-gate-key';

export interface ValidationIssue {
  readonly severity: 'warning' | 'error';
  readonly code: string;
  readonly message: string;
  readonly suggestedFix?: string;
}

export interface ValidationResult {
  readonly isValid: boolean;
  readonly issues: readonly ValidationIssue[];
  readonly recommendedAction?: 'allow' | 'repair' | 'abort';
}

export class ProgressionRecoveryValidator {
  /**
   * Validates a saved runtime snapshot against critical progression rules.
   */
  public static validateSnapshot(snapshot: RuntimeCheckpointSnapshot): ValidationResult {
    const issues: ValidationIssue[] = [];

    // Rule 1: Schema version check
    if ((snapshot as { schemaVersion?: unknown }).schemaVersion !== 1) {
      issues.push({
        severity: 'error',
        code: 'INVALID_SCHEMA_VERSION',
        message: `Snapshot schema version ${String(snapshot.schemaVersion)} is unsupported. Expected version 1.`,
        suggestedFix: 'Re-initialize state from default initial chapter.',
      });
    }

    // Rule 2: Checkpoint ID presence
    if (!snapshot.checkpointId) {
      issues.push({
        severity: 'error',
        code: 'MISSING_CHECKPOINT_ID',
        message: 'Snapshot does not specify a checkpoint ID.',
        suggestedFix: 'Fallback to fg-cp-spawn.',
      });
    }

    // Rule 3: the gate key is the only way in, so it may never be lost
    const gateOpen = snapshot.facility.openedDoorIds.includes(GATE_DOOR_ID);
    if (
      !gateOpen &&
      snapshot.facility.collectedPickupIds.includes(GATE_KEY_PICKUP_ID) &&
      !snapshot.inventory.itemIds.includes(GATE_KEY_ITEM_ID)
    ) {
      issues.push({
        severity: 'error',
        code: 'LOST_GATE_KEY',
        message: 'Perimeter gate is locked, key was collected but missing from inventory.',
        suggestedFix: 'Restore gate key to inventory or mark gate unlocked.',
      });
    }

    // Rule 4: Power state consistency for Chapter 5+
    const chaptersRequiringPower: readonly string[] = [
      'SignalDiscovery',
      'SourceAnalysis',
      'ThreatAftermath',
      'FinalDecision',
    ] satisfies GameChapter[];
    if (chaptersRequiringPower.includes(snapshot.chapterId)) {
      const isGenRunning = snapshot.power.generatorState.toLowerCase() === 'running';
      if (!isGenRunning) {
        issues.push({
          severity: 'warning',
          code: 'POWER_OFFLINE_FOR_ADVANCED_CHAPTER',
          message: `Chapter ${snapshot.chapterId} reached but generator is marked ${snapshot.power.generatorState}.`,
          suggestedFix: 'Allow restore but prompt generator restart if needed.',
        });
      }
    }

    // Rule 5: Threat recovery check
    // If restoring into threat encounter, ensure player is not immediately trapped at lethal
    // detection. Escaping mid-pursuit leaves detection full for a moment, which is
    // harmless: a survived encounter cannot be failed any more.
    if (snapshot.threat.detectionScore >= 1.0 && snapshot.threat.encounterSurvivals === 0) {
      issues.push({
        severity: 'warning',
        code: 'RESTORE_AT_MAX_DETECTION',
        message:
          'Snapshot has detectionScore >= 1.0. Player would instantly suffer encounter failure.',
        suggestedFix: 'Reset detectionScore to 0.0 on restore.',
      });
    }

    const hasErrors = issues.some((i) => i.severity === 'error');
    return {
      isValid: !hasErrors,
      issues,
      recommendedAction: hasErrors ? 'repair' : 'allow',
    };
  }

  /**
   * Applies non-destructive repairs to a snapshot if recoverable issues exist.
   */
  public static sanitizeSnapshot(snapshot: RuntimeCheckpointSnapshot): RuntimeCheckpointSnapshot {
    let sanitized = { ...snapshot };

    // Fix lethal detection score on restore
    if (sanitized.threat.detectionScore >= 1.0) {
      sanitized = {
        ...sanitized,
        threat: {
          ...sanitized.threat,
          detectionScore: 0.0,
        },
      };
    }

    return sanitized;
  }
}
