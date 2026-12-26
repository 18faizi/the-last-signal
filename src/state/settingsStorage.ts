import type { GraphicsQualityPreset } from '../config/performanceConfig';
import type { SettingsState, SettingsStore } from './settingsStore';

const KEY = 'tls-settings';

type Kept = Pick<
  SettingsState,
  | 'masterVolume'
  | 'musicVolume'
  | 'effectsVolume'
  | 'mouseSensitivity'
  | 'invertYAxis'
  | 'brightness'
  | 'motionBlur'
  | 'reducedMotion'
> & { graphics: GraphicsQualityPreset };

const NUMBERS = {
  masterVolume: [0, 1],
  musicVolume: [0, 1],
  effectsVolume: [0, 1],
  mouseSensitivity: [0.2, 3],
  brightness: [0.6, 1.8],
} as const;
const SWITCHES = ['invertYAxis', 'motionBlur', 'reducedMotion'] as const;

function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // blocked by the browser
  }
}

/** What was kept from an earlier visit; anything unreadable is left out. */
export function readSettings(from: Storage | null = store()): Partial<Kept> {
  let raw: unknown;
  try {
    raw = JSON.parse(from?.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
  if (typeof raw !== 'object' || raw === null) return {};
  const given = raw as Record<string, unknown>;
  const kept: Partial<Kept> = {};
  for (const [name, [least, most]] of Object.entries(NUMBERS)) {
    const value = given[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    kept[name as keyof typeof NUMBERS] = Math.min(most, Math.max(least, value));
  }
  for (const name of SWITCHES) {
    const value = given[name];
    if (typeof value === 'boolean') kept[name] = value;
  }
  const { graphics } = given;
  if (graphics === 'low' || graphics === 'medium' || graphics === 'high') kept.graphics = graphics;
  return kept;
}

function write(changes: Partial<Kept>, to: Storage | null): void {
  try {
    to?.setItem(KEY, JSON.stringify({ ...readSettings(to), ...changes }));
  } catch {
    // Full or blocked: the settings simply last for this visit.
  }
}

/** Keeps every change from now on. */
export function keepSettings(settings: SettingsStore, to: Storage | null = store()): () => void {
  return settings.subscribe((state) => {
    const { masterVolume, musicVolume, effectsVolume, mouseSensitivity } = state;
    const { invertYAxis, brightness, motionBlur, reducedMotion } = state;
    write(
      {
        masterVolume,
        musicVolume,
        effectsVolume,
        mouseSensitivity,
        invertYAxis,
        brightness,
        motionBlur,
        reducedMotion,
      },
      to,
    );
  });
}

/** The picture quality is chosen while loading, so it counts from the next start. */
export function keepGraphics(graphics: GraphicsQualityPreset): void {
  write({ graphics }, store());
}
