import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { PowerCircuitId } from '../../../game/power/PowerCircuitId';
import {
  CIRCUIT_CONTROL_ROOM_ID,
  CIRCUIT_GENERATOR_AUXILIARY_ID,
  CIRCUIT_ROOFTOP_ANTENNA_ID,
  CIRCUIT_STAFF_QUARTERS_ID,
  CIRCUIT_TUNNEL_ID,
} from '../power/facilityPowerDefinitions';

export type ZoneId =
  | 'outside'
  | 'booth'
  | 'lobby'
  | 'control'
  | 'archive'
  | 'relay'
  | 'roof-house'
  | 'generator'
  | 'dormitory'
  | 'kitchen'
  | 'office'
  | 'tunnel'
  | 'basement';

export interface Box {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

export interface LampSpec {
  /** Runs on the station battery, not the zone's circuit. */
  readonly battery?: boolean;
  readonly position: Vector3;
  readonly color: Color3;
  readonly intensity: number;
  readonly aim?: Vector3;
  readonly angle?: number;
  readonly range?: number;
}

export interface ZoneSpec {
  readonly id: ZoneId;
  readonly indoor: boolean;
  /** Interior volume; surfaces facing into it belong to the zone. */
  readonly volume?: Box;
  /** Strength of the image-based ambient light. */
  readonly ambient: number;
  readonly circuitId?: PowerCircuitId;
  readonly lights: readonly LampSpec[];
}

const TUBE = new Color3(0.9, 0.97, 1);
const BULB = new Color3(1, 0.78, 0.5);
const FLOOD = new Color3(1, 0.93, 0.8);
const DOWN = new Vector3(0, -1, 0);
const WIDE = 2.85;

const ceiling = (
  x: number,
  y: number,
  z: number,
  intensity: number,
  color = TUBE,
  range = 16,
): LampSpec => ({
  position: new Vector3(x, y, z),
  color,
  intensity,
  aim: DOWN,
  angle: WIDE,
  range,
});
const bulb = (x: number, y: number, z: number, intensity: number, range = 9): LampSpec => ({
  position: new Vector3(x, y, z),
  color: BULB,
  intensity,
  range,
});

/** Yard floodlight masts: position and the way the heads face. */
export const FLOOD_MASTS = [
  { x: -8.6, z: 3.5, yaw: Math.PI * 0.9 },
  { x: 10, z: 3.5, yaw: Math.PI * 0.75 },
  { x: 30, z: 3.5, yaw: Math.PI * 1.15 },
] as const;

export const ZONE_SPECS: readonly ZoneSpec[] = [
  {
    id: 'outside',
    indoor: false,
    ambient: 0.5,
    lights: [
      // Entrance of the generator building.
      { position: new Vector3(43.5, 3.1, -7.2), color: BULB, intensity: 13, range: 16 },
      // Over the door of the control building.
      { position: new Vector3(0.56, 2.75, 11.1), color: BULB, intensity: 9, range: 13 },
      ...FLOOD_MASTS.map(({ x, z, yaw }) => ({
        position: new Vector3(x, 5.05, z),
        color: FLOOD,
        intensity: 165,
        aim: new Vector3(Math.sin(yaw) * 0.62, -1, Math.cos(yaw) * 0.62).normalize(),
        angle: 2.0,
        range: 34,
      })),
    ],
  },
  {
    id: 'booth',
    indoor: true,
    volume: { min: [-20, 0, 4], max: [-12, 3, 11] },
    ambient: 0.71,
    // The desk lamp and door lamp are on the battery; the tubes need the grid.
    circuitId: CIRCUIT_CONTROL_ROOM_ID,
    lights: [ceiling(-16, 2.7, 7.6, 66), { ...bulb(-14.2, 1.55, 8.1, 2, 4), battery: true }],
  },
  {
    id: 'lobby',
    indoor: true,
    volume: { min: [-10, 0, 12], max: [10, 3, 16] },
    ambient: 0.71,
    circuitId: CIRCUIT_CONTROL_ROOM_ID,
    lights: [ceiling(-1, 2.7, 14, 76), bulb(-7, 2.3, 12.4, 8), bulb(7.5, 2.4, 15.6, 8)],
  },
  {
    id: 'archive',
    indoor: true,
    volume: { min: [0, 0, 20], max: [10, 3, 27] },
    ambient: 0.57,
    circuitId: CIRCUIT_CONTROL_ROOM_ID,
    lights: [ceiling(5, 2.7, 23.5, 66)],
  },
  {
    id: 'control',
    indoor: true,
    volume: { min: [-10, 0, 16], max: [10, 3, 27] },
    ambient: 0.71,
    circuitId: CIRCUIT_CONTROL_ROOM_ID,
    lights: [ceiling(-4.5, 2.7, 20.2, 102), ceiling(5, 2.7, 18, 45), bulb(-8.6, 2.2, 26.2, 7)],
  },
  {
    id: 'relay',
    indoor: true,
    volume: { min: [-10, 3, 12], max: [10, 6, 27] },
    ambient: 0.53,
    circuitId: CIRCUIT_ROOFTOP_ANTENNA_ID,
    lights: [ceiling(1.5, 5.7, 15, 85), ceiling(0, 5.7, 23.5, 66)],
  },
  {
    id: 'roof-house',
    indoor: true,
    volume: { min: [-6, 6, 13], max: [2, 8.8, 17] },
    ambient: 0.53,
    circuitId: CIRCUIT_ROOFTOP_ANTENNA_ID,
    lights: [bulb(-1.2, 8.3, 15, 13)],
  },
  {
    id: 'generator',
    indoor: true,
    volume: { min: [40, 0, -6], max: [54, 4, 6] },
    ambient: 0.8,
    circuitId: CIRCUIT_GENERATOR_AUXILIARY_ID,
    lights: [
      ceiling(46, 3.6, 1.2, 157, BULB, 20),
      ceiling(48, 3.6, -4, 85, TUBE, 16),
      bulb(47, 2.75, 5.3, 9),
    ],
  },
  {
    id: 'kitchen',
    indoor: true,
    volume: { min: [38, 0, -14], max: [58, 3, -10] },
    ambient: 0.71,
    circuitId: CIRCUIT_STAFF_QUARTERS_ID,
    lights: [ceiling(48, 2.7, -12, 76), bulb(41, 2.0, -11.4, 6)],
  },
  {
    id: 'dormitory',
    indoor: true,
    volume: { min: [38, 0, -24], max: [58, 3, -14] },
    ambient: 0.57,
    circuitId: CIRCUIT_STAFF_QUARTERS_ID,
    lights: [ceiling(46, 2.7, -18.5, 96), bulb(55.6, 2.3, -21.5, 9), bulb(41, 1.6, -21.4, 4)],
  },
  {
    id: 'office',
    indoor: true,
    volume: { min: [20, 0, -22], max: [34, 3, -12] },
    ambient: 0.66,
    circuitId: CIRCUIT_STAFF_QUARTERS_ID,
    lights: [ceiling(27, 2.7, -18, 66, BULB), { ...bulb(26.2, 1.45, -14.9, 5, 5), battery: true }],
  },
  {
    id: 'basement',
    indoor: true,
    volume: { min: [-6, -3, 11.5], max: [-2, 0, 16] },
    ambient: 0.35,
    lights: [bulb(-4, -0.6, 14.5, 6)],
  },
  {
    id: 'tunnel',
    indoor: true,
    volume: { min: [-12, -6, -26], max: [50, -0.4, 6] },
    ambient: 0.31,
    circuitId: CIRCUIT_TUNNEL_ID,
    lights: [
      bulb(4, -2.15, -0.7, 9, 12),
      bulb(20, -2.15, 0.7, 9, 12),
      bulb(34, -2.15, -0.7, 9, 12),
      bulb(46, -2.0, 0.6, 9, 12),
      bulb(20, -2.15, -12, 9, 12),
      bulb(20, -2.15, -21, 8, 10),
    ],
  },
];

/** Smallest matching interior volume, or undefined outdoors. */
export function zoneAt(x: number, y: number, z: number): ZoneId | undefined {
  for (const { id, volume } of ZONE_SPECS) {
    if (volume === undefined) continue;
    const { min, max } = volume;
    if (x > min[0] && x < max[0] && y > min[1] && y < max[1] && z > min[2] && z < max[2]) {
      return id;
    }
  }
  return undefined;
}
