import { describe, expect, it } from 'vitest';
import { keepSettings, readSettings } from '../../state/settingsStorage';
import { createSettingsStore } from '../../state/settingsStore';

function memory(first?: string): Storage {
  const kept = new Map<string, string>(first === undefined ? [] : [['tls-settings', first]]);
  return {
    get length() {
      return kept.size;
    },
    clear: () => kept.clear(),
    getItem: (key) => kept.get(key) ?? null,
    key: (index) => [...kept.keys()][index] ?? null,
    removeItem: (key) => void kept.delete(key),
    setItem: (key, value) => void kept.set(key, value),
  };
}

describe('settings kept between visits', () => {
  it('starts with nothing when there is nothing, or nothing legible', () => {
    expect(readSettings(memory())).toEqual({});
    expect(readSettings(memory('{ broken'))).toEqual({});
    expect(readSettings(memory('null'))).toEqual({});
    expect(readSettings(null)).toEqual({});
  });

  it('leaves out what it does not know and holds numbers to their range', () => {
    const kept = readSettings(
      memory(
        '{"masterVolume":7,"brightness":"bright","invertYAxis":true,"graphics":"ultra","x":1}',
      ),
    );
    expect(kept).toEqual({ masterVolume: 1, invertYAxis: true });
  });

  it('writes a change and keeps the chosen picture quality beside it', () => {
    const storage = memory('{"graphics":"medium"}');
    const settings = createSettingsStore({
      audioDefaults: {
        masterVolume: 0.8,
        musicVolume: 0.7,
        effectsVolume: 0.8,
        dialogueVolume: 1,
        ambientVolume: 1,
      },
      initialGraphicsPreset: 'medium',
    });
    const stop = keepSettings(settings, storage);
    settings.setState({ ...settings.getState(), masterVolume: 0.25, motionBlur: false });
    expect(readSettings(storage)).toMatchObject({
      graphics: 'medium',
      masterVolume: 0.25,
      motionBlur: false,
    });
    stop();
    settings.setState({ ...settings.getState(), masterVolume: 0.5 });
    expect(readSettings(storage).masterVolume).toBe(0.25);
  });
});
