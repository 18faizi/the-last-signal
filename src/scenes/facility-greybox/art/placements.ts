import type { ZoneId } from './zones';

/** [model, x, y, z, yaw, scale?, drawDistance?] */
export type Placement = readonly [
  model: string,
  x: number,
  y: number,
  z: number,
  yaw?: number,
  scale?: number,
  drawDistance?: number,
];

const N = Math.PI; // faces -Z
const E = Math.PI / 2; // faces +X
const W = -Math.PI / 2; // faces -X

/**
 * Models the game places itself. The finished rooms bring their own furniture;
 * here they have only what moves, glows or is shared with the yard.
 */
export const PLACEMENTS: Readonly<Partial<Record<ZoneId, readonly Placement[]>>> = {
  outside: [
    ['bulkhead_lamp', 43.5, 3.2, -6.21, N],
    ['bulkhead_lamp', 0.56, 2.72, 11.79, N],
    ['snow_truck', -53, -0.2, 7.5, 0],
    ['tunnel_hatch', 10, 0.02, 0, 0.2],
    ['barrier_arm', -38, 0, -4.8, E],
    ['tower', 0, 6.05, 20, 0],
    ['snow_carrier', 33.5, -0.32, -8.2, 1.25],
    ['snow_barrel', 38.9, -0.03, 3.4, 0.4],
    ['snow_barrel', 39.0, -0.06, 4.2, 1.9],
    ['snow_barrel', 38.4, -0.02, 3.8, 2.7],
    ['snow_crate', 11.2, 0, 14.6, 0.1],
    ['snow_crate', 11.25, 0.3, 14.7, 0.35],
    ['snow_crate', 11.1, 0, 16.1, 1.4],
    ['snow_tyre', 38.6, 0, 1.9, 0.3],
    ['snow_tyre', 38.72, 0.17, 1.86, 1.2],
    ['snow_aircon', 10.42, 0.5, 21, E],
    ['snow_aircon', 54.42, 0.5, 2.6, E],
    ['snow_utility', -10.45, 0, 15.2, W],
    ['prop_trash_can', -11.2, 0, 13.2, E],
    ['prop_trash_can', 36.9, 0, -13.5, W],
    ['prop_ladder', 35.2, 0.02, -15.5, E],
    // Bedrock breaking through the snow beside the road and round the yard.
    ['snow_boulder', -60, -0.5, 21, 0.4, 3.4],
    ['snow_boulder', -39, -0.6, 25, 2.4, 3.0],
    ['snow_boulder', -30.5, -0.5, -22, 3.4, 3.2],
    ['snow_boulder', -54, -0.7, -25, 5.6, 4.2],
    ['snow_boulder', -76, -0.6, 10, 1.4, 3.6],
    ['snow_boulder', -78, -0.6, -9, 4.4, 4.0],
    ['snow_boulder', -27, -0.12, 10.2, 0.7, 1.5],
    ['snow_boulder', -34.5, -0.14, -10.3, 2.3, 1.7],
    ['snow_boulder', -47, -0.2, -12.4, 4, 2.0],
    ['snow_boulder', -61.5, -0.14, 9.9, 5.2, 1.7],
    ['snow_boulder', 58, -0.18, 22, 0.4, 2.2],
    ['snow_boulder', 24, -0.16, 24, 3.1, 2.0],
    ['snow_boulder', -14, -0.15, -24, 1.1, 1.8],
    ['snow_boulders', -28.6, -0.06, 8.9, 1.7, 1.8],
    ['snow_boulders', -36.4, -0.06, -9.1, 0.3, 1.8],
    ['snow_boulders', -46, -0.06, 11.9, 2.6, 2.4],
    ['snow_boulders', 25.8, -0.06, 22.4, 2.2, 1.8],
    ['snow_boulder', 30, -0.6, 44, 0.9, 3.6],
    ['snow_boulder', 76, -0.6, -20, 2.1, 4.2],
    ['snow_boulder', 12, -0.6, -44, 4.0, 3.8],
    ['snow_boulder', 74, -0.6, 18, 5.0, 3.4],
    ['prop_security_camera', -11.8, 2.75, 5, E],
    ['prop_security_camera', 4.5, 2.95, 11.75, N],
    ['prop_security_camera', 45.2, 3.4, -6.25, N],
    ['prop_extinguisher', 45.4, 0.05, -6.45, N],
  ],

  booth: [
    ['light_strip', -16.25, 2.85, 7.6, 0],
    ['light_strip', -13.4, 2.85, 7.6, 0],
  ],
  generator: [
    ['generator', 44, 1.24, 3.3, 0],
    ['generator', 48, 1.24, 3.3, 0],
    ['switchgear', 41, 1.15, 3, E],
    ['fuel_tank', 53, 0.9, -4, 0],
  ],
  'roof-house': [
    ['bulkhead_lamp', -1.2, 8.3, 16.83, N],
    ['prop_toolbox', 1.4, 6.08, 13.6, 0.6],
    ['prop_extinguisher', 1.6, 6.08, 16.4, W],
  ],
  tunnel: [
    ['bulkhead_lamp', 4, -2.15, -1.08, 0],
    ['bulkhead_lamp', 20, -2.15, 1.08, N],
    ['bulkhead_lamp', 34, -2.15, -1.08, 0],
    ['prop_toolbox', 12.6, -4.1, -0.8, 0.4],
    ['prop_barrel', -3.6, -4.1, 0.7, 0.4],
    ['prop_wooden_crate', 31, -4.1, 0.8, E],
  ],
  basement: [['bulkhead_lamp', -4, -0.7, 15.83, N]],
};
