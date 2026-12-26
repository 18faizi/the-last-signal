import type { GraphicsQualityPreset } from '../../config/performanceConfig';
import type { SettingsStore } from '../../state/settingsStore';
import { usesTouch } from '../../core/input/touchDevice';
import { createDial } from '../dial';

export interface GraphicsChoice {
  readonly now: GraphicsQualityPreset;
  /** Left out where it cannot be changed: on phones, and during play. */
  readonly choose?: (preset: GraphicsQualityPreset) => void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  if (text !== '') made.textContent = text;
  return made;
}

/** A knob with a value under it. */
function knob(
  label: string,
  [least, most, step]: readonly [number, number, number],
  read: () => number,
  write: (value: number) => void,
  say: (value: number) => string,
): HTMLElement {
  const box = element('div', 'panel-knob');
  const value = element('output', 'panel-value');
  const turn = (steps: number): void => {
    write(Math.min(most, Math.max(least, read() + steps * step)));
    aim();
  };
  const dial = createDial({
    label,
    className: 'panel-dial',
    notch: () => (270 / (most - least)) * step,
    onTurn: turn,
    scale: [-135, 135, 20],
  });
  const aim = (): void => {
    const share = (read() - least) / (most - least);
    dial.aim(share * 270 - 135, say(read()));
    value.textContent = say(read());
  };
  dial.element.tabIndex = 0;
  dial.element.addEventListener('keydown', (event) => {
    const up = event.code === 'ArrowUp' || event.code === 'ArrowRight';
    if (!up && event.code !== 'ArrowDown' && event.code !== 'ArrowLeft') return;
    event.preventDefault();
    event.stopPropagation();
    turn(up ? 1 : -1);
  });
  aim();
  box.append(element('span', 'panel-label', label), dial.element, value);
  return box;
}

/** A two-way lever. */
function lever(label: string, read: () => boolean, write: (on: boolean) => void): HTMLElement {
  const button = element('button', 'panel-lever');
  button.type = 'button';
  button.setAttribute('role', 'switch');
  button.append(element('i', 'lever'), element('span', 'panel-label', label));
  const show = (): void => button.setAttribute('aria-checked', String(read()));
  button.addEventListener('click', () => {
    write(!read());
    show();
  });
  show();
  return button;
}

const percent = (value: number): string => `${Math.round(value * 100)} %`;

export function settingsSheet(store: SettingsStore, graphics: GraphicsChoice): HTMLElement {
  const sheet = element('section', 'sheet panel-sheet');
  sheet.setAttribute('aria-label', 'Settings');
  const get = store.getState;
  const knobs = element('div', 'panel-knobs');
  const volume = (label: string, bus: 'masterVolume' | 'musicVolume' | 'effectsVolume') =>
    knob(
      label,
      [0, 1, 0.05],
      () => get()[bus],
      (v) => get().setVolume(bus, v),
      percent,
    );
  knobs.append(
    volume('Volume', 'masterVolume'),
    volume('Wind & unease', 'musicVolume'),
    volume('Near sounds', 'effectsVolume'),
    knob(
      'Look speed',
      [0.2, 2.6, 0.1],
      () => get().mouseSensitivity,
      (v) => get().setMouseSensitivity(v),
      (v) => `× ${v.toFixed(1)}`,
    ),
    knob(
      'Brightness',
      [0.6, 1.8, 0.05],
      () => get().brightness,
      (v) => get().setBrightness(v),
      percent,
    ),
  );

  const levers = element('div', 'panel-levers');
  levers.append(
    lever(
      usesTouch() ? 'Invert look' : 'Invert mouse',
      () => get().invertYAxis,
      (on) => get().setInvertYAxis(on),
    ),
    lever(
      'Less movement',
      () => get().reducedMotion,
      (on) => get().setReducedMotion(on),
    ),
  );
  if (graphics.now !== 'low') {
    levers.append(
      lever(
        'Motion blur',
        () => get().motionBlur,
        (on) => get().setMotionBlur(on),
      ),
    );
  }
  sheet.append(knobs, levers);

  const { choose } = graphics;
  if (choose !== undefined) {
    const row = element('div', 'panel-picture');
    row.setAttribute('role', 'radiogroup');
    row.setAttribute('aria-label', 'Picture quality');
    row.append(element('span', 'panel-label', 'Picture quality'));
    for (const preset of ['low', 'medium', 'high'] as const) {
      const button = element('button', 'panel-key', preset);
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(preset === graphics.now));
      button.addEventListener('click', () => {
        if (preset !== graphics.now) choose(preset);
      });
      row.append(button);
    }
    row.append(element('small', 'panel-hint', 'Reloads the game'));
    sheet.append(row);
  }
  return sheet;
}

const KEYS: ReadonlyArray<readonly [string, string]> = [
  ['W A S D', 'Walk'],
  ['Shift', 'Run'],
  ['C', 'Crouch'],
  ['Space', 'Jump'],
  ['E', 'Use, take, open'],
  ['Mouse', 'Hold and drag doors, drawers and knobs'],
  ['F', 'Torch'],
  ['Q', 'What to do next'],
  ['J', 'Field notes'],
  ['Tab', 'Bag'],
  ['Esc', 'Pause'],
];
const TOUCHES: ReadonlyArray<readonly [string, string]> = [
  ['Left thumb', 'Walk'],
  ['Right thumb', 'Look round'],
  ['Tap a thing', 'Use, take, open'],
  ['Drag it', 'Doors, drawers and knobs'],
  ['LIGHT', 'Torch'],
  ['GOALS', 'What to do next'],
  ['NOTES', 'Field notes'],
  ['BAG', 'What you carry'],
];

function paper(title: string, className: string): HTMLElement {
  const sheet = element('section', `sheet paper-sheet ${className}`);
  sheet.setAttribute('aria-label', title);
  sheet.append(element('h2', '', title));
  return sheet;
}

export function controlsSheet(): HTMLElement {
  const sheet = paper('Operating instructions', 'paper-controls');
  const list = element('dl', '');
  for (const [key, action] of usesTouch() ? TOUCHES : KEYS) {
    const row = element('div', '');
    row.append(element('dt', '', key), element('dd', '', action));
    list.append(row);
  }
  sheet.append(list);
  return sheet;
}

export function creditsSheet(): HTMLElement {
  const sheet = paper('Acknowledgements', 'paper-credits');
  for (const line of [
    'Runs on Babylon.js, with Havok physics.',
    'Surfaces, skies and many of the things lying about: Poly Haven (CC0).',
    'Recorded sounds: Kenney, OpenGameArt and Freesound contributors (CC0).',
    'Lettering: Barlow by Jeremy Tribby (SIL OFL 1.1) and Special Elite by Astigmatic (Apache 2.0).',
  ]) {
    sheet.append(element('p', '', line));
  }
  return sheet;
}
