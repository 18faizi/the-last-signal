import { createStore, type StoreApi } from 'zustand/vanilla';
import type { GraphicsQualityPreset } from '../config/performanceConfig';
import type { AudioDefaults } from '../config/gameConfig';

/** Player-facing settings; `settingsStorage` keeps them between visits. */
export interface SettingsState {
  masterVolume: number;
  musicVolume: number;
  effectsVolume: number;
  mouseSensitivity: number;
  invertYAxis: boolean;
  graphicsQuality: GraphicsQualityPreset;
  reducedMotion: boolean;
  /** Multiplies the exposure; 1 is as intended. */
  brightness: number;
  /** Smears the picture on quick turns, where the machine is fast enough. */
  motionBlur: boolean;

  setVolume(bus: 'masterVolume' | 'musicVolume' | 'effectsVolume', value: number): void;
  setMouseSensitivity(value: number): void;
  setInvertYAxis(inverted: boolean): void;
  setGraphicsQuality(preset: GraphicsQualityPreset): void;
  setReducedMotion(reduced: boolean): void;
  setBrightness(value: number): void;
  setMotionBlur(on: boolean): void;
}

export type SettingsStore = StoreApi<SettingsState>;

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

export function createSettingsStore(options: {
  audioDefaults: AudioDefaults;
  initialGraphicsPreset: GraphicsQualityPreset;
  /** What an earlier visit left behind. */
  kept?: Partial<SettingsState>;
}): SettingsStore {
  return createStore<SettingsState>()((set) => ({
    masterVolume: options.audioDefaults.masterVolume,
    musicVolume: options.audioDefaults.musicVolume,
    effectsVolume: options.audioDefaults.effectsVolume,
    mouseSensitivity: 1,
    invertYAxis: false,
    graphicsQuality: options.initialGraphicsPreset,
    reducedMotion: false,
    brightness: 1,
    motionBlur: true,
    ...options.kept,

    setVolume: (bus, value) => set({ [bus]: clampVolume(value) }),
    setMouseSensitivity: (value) =>
      set({ mouseSensitivity: Number.isFinite(value) && value > 0 ? value : 1 }),
    setInvertYAxis: (invertYAxis) => set({ invertYAxis }),
    setGraphicsQuality: (graphicsQuality) => set({ graphicsQuality }),
    setReducedMotion: (reducedMotion) => set({ reducedMotion }),
    setBrightness: (value) =>
      set({ brightness: Number.isFinite(value) ? Math.min(1.8, Math.max(0.6, value)) : 1 }),
    setMotionBlur: (motionBlur) => set({ motionBlur }),
  }));
}
