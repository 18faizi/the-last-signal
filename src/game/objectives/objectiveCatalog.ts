/**
 * Milestone 1.0 — Game Objective Catalog.
 *
 * Defines the complete progression of objectives from Arrival through Post-Completion.
 */

import type { ObjectiveDefinition } from './ObjectiveTypes';

export const OBJECTIVE_CATALOG: readonly ObjectiveDefinition[] = [
  // Chapter 1: Arrival
  {
    id: 'obj-reach-gate',
    chapterId: 'ch-arrival',
    title: 'Reach the Station Perimeter',
    description: 'Follow the access road to the main perimeter gate of Station Echo.',
    category: 'Explore',
    hintText: 'Walk down the path toward the perimeter lights.',
  },
  // Chapter 2: Compound Entry
  {
    id: 'obj-unlock-gate',
    chapterId: 'ch-compound-entry',
    title: 'Gain Entry to the Compound',
    description:
      'The gate is locked. Its key is on the desk in the security booth, left of the gate. Then cross the courtyard north to the control building.',
    category: 'Access',
    hintText: 'The gate key is on the desk in the security booth beside the gate.',
  },
  // Chapter 3: Facility Investigation
  {
    id: 'obj-enter-facility',
    chapterId: 'ch-facility-investigation',
    title: 'Investigate the Control Building',
    description:
      'The station has no main power. Search the control room for a way into the generator building.',
    category: 'Investigate',
    hintText: 'Check the duty desk in the control room.',
    steps: [
      {
        id: 'step-find-generator-key',
        description: 'Find the generator building key',
        completed: false,
      },
    ],
  },
  // Chapter 4: Power Restoration
  {
    id: 'obj-restore-power',
    chapterId: 'ch-power-restoration',
    title: 'Restore Station Power',
    description:
      'Cross the courtyard east to the generator building, start the generator, then route power to the control room.',
    category: 'Restore',
    hintText: 'The distribution panel is on the west wall of the control room.',
    steps: [
      { id: 'step-start-gen', description: 'Start the diesel generator', completed: false },
      {
        id: 'step-route-breaker',
        description: 'Energize the control room circuit at the distribution panel',
        completed: false,
      },
    ],
  },
  // Chapter 5: Signal Discovery
  {
    id: 'obj-decode-signal',
    chapterId: 'ch-signal-discovery',
    title: 'Tune and Decode Signal',
    description: 'Calibrate the receiver in the control room and decode the incoming transmission.',
    category: 'Operate',
    hintText: 'Interact with the receiver console in the control room.',
    steps: [
      {
        id: 'step-tune-freq',
        description: 'Lock the carrier frequency and filter band',
        completed: false,
      },
      {
        id: 'step-decode-packet',
        description: 'Run demodulator and decode message transcript',
        completed: false,
      },
    ],
  },
  // Chapter 6: Source Analysis
  {
    id: 'obj-analyze-source',
    chapterId: 'ch-source-analysis',
    title: 'Analyze Signal Source',
    description:
      'Power the rooftop antenna circuit, correct the waveguide, align all three arrays and compare their samples.',
    category: 'Operate',
    hintText: 'The antenna cabinet and waveguide junction are on the roof of the control building.',
    steps: [
      {
        id: 'step-align-antenna',
        description: 'Align an antenna array',
        completed: false,
      },
      {
        id: 'step-run-telemetry',
        description: 'Compare the samples from all three arrays',
        completed: false,
      },
    ],
  },
  // Chapter 7: Threat Aftermath
  {
    id: 'obj-survive-threat',
    chapterId: 'ch-threat-aftermath',
    title: 'Survive Threat Encounter',
    description:
      'Something is inside the control building. Return to the control room, stay out of sight, and get back to the lobby.',
    category: 'Survive',
    hintText: 'Hide in lockers or under the desk. If it chases you, run for the lobby.',
  },
  // Chapter 8: Final Decision
  {
    id: 'obj-execute-decision',
    chapterId: 'ch-final-decision',
    title: 'Execute Final Protocol',
    description:
      'Access the station master console and authorize the final transmission directive: Silence, Response, or Archive.',
    category: 'Decide',
    hintText: 'Interact with the master command terminal in the center of the control room.',
  },
  // Chapter 9: Ending
  {
    id: 'obj-witness-ending',
    chapterId: 'ch-ending',
    title: 'Witness Protocol Execution',
    description: 'Stand by as the station system executes your authorized protocol.',
    category: 'Explore',
  },
  // Chapter 10: Post-Completion
  {
    id: 'obj-post-summary',
    chapterId: 'ch-post-completion',
    title: 'Mission Debriefing',
    description: 'Review operational findings and transmission telemetry logs.',
    category: 'Investigate',
  },

  // Optional Objectives
  {
    id: 'obj-opt-all-documents',
    chapterId: 'ch-facility-investigation',
    title: 'Station Archives',
    description: 'Locate and read all 6 archived documents across the facility.',
    category: 'Optional',
    isOptional: true,
  },
];
