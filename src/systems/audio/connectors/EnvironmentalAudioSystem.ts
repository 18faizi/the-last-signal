/**
 * Environmental Audio System for The Last Signal.
 *
 * Binds background audio loops to facility state:
 * - Outdoor wind loop (dynamically attenuated indoor vs outdoor).
 * - 60Hz/120Hz electrical room hum (energized when facility circuits are powered).
 * - 3D spatial diesel generator rumble at generator coordinates of the generator hall.
 */
import type { AudioManager } from '../AudioManager';
import type { IAudioConnector } from '../types';

export interface EnvironmentalState {
  zoneId: string | null;
  isOutdoor: boolean;
  isGeneratorRunning: boolean;
  isFacilityPowered: boolean;
  /** 0 a still night, 1 a blizzard. */
  storm: number;
}

/** How loud the wind is, out in it or through the walls. */
const windVolume = ({ isOutdoor, storm }: EnvironmentalState): number =>
  isOutdoor ? 0.5 + 0.5 * storm : 0.12 + 0.3 * storm;

export class EnvironmentalAudioSystem implements IAudioConnector {
  private windSoundId: number | null = null;
  private humSoundId: number | null = null;
  private generatorSoundId: number | null = null;
  private wind = 0;
  private windWait = 0;
  private lastGeneratorRunning = false;
  private humAudible = false;

  /** The machine in the generator hall. */
  private readonly GENERATOR_POSITION = { x: 47, y: 1.2, z: 0 };

  constructor(
    private readonly audio: AudioManager,
    private readonly getEnvState: () => EnvironmentalState,
  ) {
    const initial = this.getEnvState();
    this.lastGeneratorRunning = initial.isGeneratorRunning;
    this.humAudible = initial.isFacilityPowered && !initial.isOutdoor;
    this.startAmbientLoops(initial);
  }

  private startAmbientLoops(initial: EnvironmentalState): void {
    // Start wind loop
    this.wind = windVolume(initial);
    this.windSoundId = this.audio.play('ambience_wind', 'ambience', {
      loop: true,
      volume: this.wind,
    });

    // Start facility hum loop
    this.humSoundId = this.audio.play('ambience_facility_hum', 'ambience', {
      loop: true,
      volume: initial.isFacilityPowered && !initial.isOutdoor ? 0.5 : 0,
    });
  }

  update(deltaSeconds: number): void {
    const state = this.getEnvState();

    // 1. The wind follows walls and gusts, one fade at a time.
    this.windWait -= deltaSeconds;
    const wind = windVolume(state);
    if (this.windWait <= 0 && Math.abs(wind - this.wind) > 0.04) {
      this.audio.fade('ambience_wind', this.wind, wind, 1.2);
      this.wind = wind;
      this.windWait = 1.25;
    }

    // 2. Facility electrical hum (powered indoors vs unpowered)
    const humAudible = state.isFacilityPowered && !state.isOutdoor;
    if (humAudible !== this.humAudible) {
      this.humAudible = humAudible;
      const targetHumVol = humAudible ? 0.5 : 0;
      this.audio.fade('ambience_facility_hum', targetHumVol > 0 ? 0 : 0.5, targetHumVol, 1.5);
    }

    // 3. Spatial Diesel Generator rumble
    if (state.isGeneratorRunning !== this.lastGeneratorRunning) {
      this.lastGeneratorRunning = state.isGeneratorRunning;
      if (state.isGeneratorRunning) {
        if (this.generatorSoundId === null) {
          this.generatorSoundId = this.audio.playSpatial(
            'generator_rumble',
            'sfx',
            this.GENERATOR_POSITION,
            {
              loop: true,
              volume: 1.0,
              refDistance: 3,
              maxDistance: 35,
              panningModel: 'HRTF',
            },
          );
        }
      } else {
        if (this.generatorSoundId !== null) {
          this.audio.stop('generator_rumble');
          this.generatorSoundId = null;
        }
      }
    }
  }

  triggerElectricalArc(position?: { x: number; y: number; z: number }): void {
    if (position) {
      this.audio.playSpatial('electrical_spark', 'sfx', position, {
        refDistance: 2,
        maxDistance: 20,
      });
    } else {
      this.audio.play('electrical_spark', 'sfx', { volume: 0.7 });
    }
  }

  dispose(): void {
    this.audio.stop('ambience_wind');
    this.audio.stop('ambience_facility_hum');
    this.audio.stop('generator_rumble');
    this.windSoundId = null;
    this.humSoundId = null;
    this.generatorSoundId = null;
  }
}
