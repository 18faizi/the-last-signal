/**
 * Milestone 1.0 — Hint Catalog.
 *
 * Tiered contextual hints for each main objective:
 * Subtle (environmental observation), Directional (room/vector guidance),
 * Specific (precise interaction instructions).
 */

import type { ObjectiveHintDefinition } from './HintTypes';

export const HINT_CATALOG: readonly ObjectiveHintDefinition[] = [
  {
    objectiveId: 'obj-reach-gate',
    subtle: 'The wind is howling from the north along the perimeter fence.',
    directional: 'Follow the roadway lights towards the security checkpoint guard booth.',
    specific: 'Walk forward to the metal gate at the end of the access road.',
  },
  {
    objectiveId: 'obj-unlock-gate',
    subtle: 'The compound gate is secured with a physical padlock.',
    directional: 'The guard kiosk by the gate might hold an access key or mechanism.',
    specific:
      'Check the guard booth table or nearby locker to find the perimeter gate key, then interact with the gate.',
  },
  {
    objectiveId: 'obj-enter-facility',
    subtle: 'The building is running on emergency lighting only.',
    directional: 'Someone must have kept the generator building key near the duty station.',
    specific: 'Take the generator key from the duty desk in the control room, just past the lobby.',
  },
  {
    objectiveId: 'obj-restore-power',
    subtle: 'The circuits are cold. The station generator is in its own building.',
    directional: 'The generator building is on the east side of the courtyard.',
    specific:
      'Open the fuel valve, connect the battery, release the emergency stop, set the selector to manual, hold the starter, close the main breaker, then energize the control room circuit at the distribution panel.',
  },
  {
    objectiveId: 'obj-decode-signal',
    subtle: 'Static hiss comes from the receiver in the control room.',
    directional: 'Use the receiver console on the west wall of the control room.',
    specific:
      'Scan the channels for activity, tune the frequency until the signal peaks, then adjust gain, filter and phase until it locks and decodes.',
  },
  {
    objectiveId: 'obj-analyze-source',
    subtle: 'The antennas on the roof are not pointing at anything useful.',
    directional:
      'Energize the rooftop circuit, then use the antenna cabinet and waveguide junction on the roof.',
    specific:
      'Route the east relay waveguide to Receiver Input B, align and sample each of the three arrays, then run the comparison.',
  },
  {
    objectiveId: 'obj-survive-threat',
    subtle: 'You are not alone in the control building.',
    directional:
      'Stay low, break line of sight, and hide in lockers or shadowed alcoves if detected.',
    specific:
      'If it chases you, sprint through the control room doorway into the lobby. It will not follow you there.',
  },
  {
    objectiveId: 'obj-execute-decision',
    subtle: 'The station central command terminal is blinking, awaiting final protocol entry.',
    directional: 'Examine the options on the master console in the control room.',
    specific:
      'Select one of the three final protocols (Silence, Response, or Archive) and confirm authorization.',
  },
];
