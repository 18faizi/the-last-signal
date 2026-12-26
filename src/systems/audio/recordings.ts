import type { AudioClipId } from './types';
import table from './recordings.json';

export interface Recording {
  /** Start and length of each take in the file, in milliseconds. */
  readonly takes: ReadonlyArray<readonly [at: number, length: number]>;
  readonly loop?: boolean;
}

/** Built by `art/sound.py`, together with the files in `public/audio`. */
export const RECORDINGS = table as unknown as Readonly<Partial<Record<AudioClipId, Recording>>>;

export const recordingUrl = (clip: AudioClipId): string =>
  `${import.meta.env.BASE_URL}audio/${clip}.mp3`;

export const takeName = (index: number): string => `take${index}`;
