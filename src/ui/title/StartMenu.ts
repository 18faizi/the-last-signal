import type { SettingsStore } from '../../state/settingsStore';
import { ReceiverFront, type Station } from './ReceiverFront';
import { controlsSheet, creditsSheet, settingsSheet, type GraphicsChoice } from './sheets';
import { TuningSound } from './TuningSound';
import { Wordmark } from './Wordmark';

export interface SavedGame {
  readonly chapter: string;
  readonly minutes: number;
}

export interface StartMenuDeps {
  readonly settings: SettingsStore;
  readonly graphics: GraphicsChoice;
  readonly saved: () => Promise<SavedGame | null>;
  /** The black before a new game is down; put the player at the start. */
  readonly onNew: () => void;
  /** False if the save turned out to be unreadable. */
  readonly onContinue: () => Promise<boolean>;
  readonly onResume: () => void;
  readonly onQuit: () => void;
  /** The menu has gone and the player is in control. */
  readonly onPlay: () => void;
}

type Mode = 'closed' | 'title' | 'pause' | 'leaving';

const DISPATCH = [
  'November 14, 1982.',
  'Station Echo has gone silent.',
  'You have been sent up the mountain to find out why.',
];
const LINE_MS = 1500;

/** The start screen and the pause menu: one receiver, two sets of stations. */
export class StartMenu {
  readonly root = document.createElement('div');
  private readonly note = document.createElement('p');
  private readonly shade = document.createElement('div');
  private readonly curtain = document.createElement('div');
  private readonly wordmark = new Wordmark();
  private readonly receiver: ReceiverFront;
  private readonly sound: TuningSound;
  private mode: Mode = 'closed';
  private sheet: HTMLElement | null = null;
  private saved: SavedGame | null = null;
  private notes: Record<string, string> = {};
  /** A new game has been asked for once over an existing save. */
  private warned = false;
  private skip: (() => void) | null = null;
  private readonly cleanup = new AbortController();

  constructor(
    private readonly parent: HTMLElement,
    private readonly deps: StartMenuDeps,
  ) {
    const { root, note, shade, curtain } = this;
    root.id = 'start-menu';
    root.setAttribute('role', 'dialog');
    root.hidden = true;
    shade.className = 'menu-shade';
    note.className = 'menu-note';
    note.setAttribute('aria-live', 'polite');
    curtain.className = 'menu-curtain';
    curtain.hidden = true;
    this.sound = new TuningSound(() => {
      const { masterVolume, effectsVolume } = deps.settings.getState();
      return masterVolume * effectsVolume;
    });
    this.receiver = new ReceiverFront({
      onTune: (id) => {
        this.warned = false;
        this.note.classList.remove('menu-warning');
        this.receiver.relabel('new', 'New game');
        this.say(this.notes[id] ?? '');
      },
      onPick: (id) => this.pick(id),
      onSignal: (signal, speed) => {
        if (this.mode === 'closed') return;
        const calm = deps.settings.getState().reducedMotion;
        const loose = (1 - signal) * Math.min(1, speed * 2.5);
        this.wordmark.tear(calm ? 0 : loose + (Math.random() < 0.0015 ? 0.5 : 0));
        this.sound.update(this.mode === 'leaving' ? 1 : signal, speed);
      },
    });
    const words = document.createElement('div');
    words.className = 'menu-words';
    words.append(this.wordmark.element, note);
    root.append(shade, words, this.receiver.element, curtain);
    parent.append(root);

    const { signal } = this.cleanup;
    // Keys reach the menu wherever the focus is, and never the game behind it.
    root.addEventListener('keydown', (event) => this.key(event), { signal });
    window.addEventListener(
      'keydown',
      (event) => {
        if (this.mode === 'closed' || root.contains(event.target as Node)) return;
        this.key(event);
      },
      { signal, capture: true },
    );
    for (const type of ['pointerdown', 'keydown'] as const) {
      root.addEventListener(type, () => this.sound.start(), { signal });
    }
    shade.addEventListener('click', () => this.closeSheet(), { signal });
    // With the mouse already caught, presses no longer land on the curtain.
    window.addEventListener('pointerdown', () => this.skip?.(), { signal });
  }

  get isOpen(): boolean {
    return this.mode !== 'closed';
  }

  /** The title is up, over the view of the station. */
  get showsStation(): boolean {
    return this.mode === 'title';
  }

  get isPaused(): boolean {
    return this.mode === 'pause';
  }

  async openTitle(): Promise<void> {
    this.open('title', 'The Last Signal');
    this.show([], '');
    this.saved = await this.deps.saved().catch(() => null);
    if (this.mode === 'title') this.showTitle();
  }

  openPause(): void {
    if (this.mode !== 'closed') return;
    this.open('pause', 'Paused');
    this.notes = {
      resume: 'Paused.',
      settings: 'Sound, picture and mouse.',
      controls: 'What the keys do.',
      quit: 'Progress is kept from the last checkpoint.',
    };
    this.show(
      [
        { id: 'resume', label: 'Resume', at: 0.1 },
        { id: 'settings', label: 'Settings', at: 0.36 },
        { id: 'controls', label: 'Controls', at: 0.62 },
        { id: 'quit', label: 'Leave', at: 0.88 },
      ],
      'resume',
    );
  }

  dispose(): void {
    this.cleanup.abort();
    this.receiver.dispose();
    this.sound.dispose();
    this.parent.classList.remove('menu-open');
    this.root.remove();
  }

  private showTitle(): void {
    const { saved } = this;
    this.notes = {
      continue:
        saved === null
          ? ''
          : `${saved.chapter}. ${saved.minutes < 1 ? 'Just begun.' : `${saved.minutes} minutes in.`}`,
      new: DISPATCH[0] ?? '',
      settings: 'Sound, picture and mouse.',
      controls: 'What the keys do.',
      credits: 'Who made the parts.',
    };
    const stations: Station[] =
      saved === null
        ? [
            { id: 'new', label: 'New game', at: 0.1 },
            { id: 'settings', label: 'Settings', at: 0.37 },
            { id: 'controls', label: 'Controls', at: 0.64 },
            { id: 'credits', label: 'Credits', at: 0.9 },
          ]
        : [
            { id: 'continue', label: 'Continue', at: 0.08 },
            { id: 'new', label: 'New game', at: 0.29 },
            { id: 'settings', label: 'Settings', at: 0.51 },
            { id: 'controls', label: 'Controls', at: 0.72 },
            { id: 'credits', label: 'Credits', at: 0.92 },
          ];
    this.show(stations, saved === null ? 'new' : 'continue');
  }

  private show(stations: readonly Station[], first: string): void {
    this.receiver.show(stations, first);
    this.root.querySelector<HTMLElement>('.rx-station.tuned')?.focus({ preventScroll: true });
  }

  private open(mode: 'title' | 'pause', label: string): void {
    this.mode = mode;
    this.root.hidden = false;
    this.root.dataset['mode'] = mode;
    this.root.setAttribute('aria-label', label);
    this.root.classList.remove('menu-leaving');
    this.parent.classList.add('menu-open');
    this.receiver.lit = true;
  }

  private close(): void {
    this.closeSheet();
    this.mode = 'closed';
    this.root.hidden = true;
    this.parent.classList.remove('menu-open');
    this.sound.update(1, 0);
  }

  private say(words: string): void {
    this.note.textContent = words;
  }

  private pick(id: string): void {
    if (this.mode !== 'title' && this.mode !== 'pause') return;
    if (this.sheet?.dataset['id'] === id) {
      this.closeSheet();
      return;
    }
    this.closeSheet();
    switch (id) {
      case 'resume':
        this.close();
        this.deps.onResume();
        this.deps.onPlay();
        break;
      case 'quit':
        this.close();
        this.deps.onQuit();
        break;
      case 'continue':
        void this.continue();
        break;
      case 'new':
        if (this.saved !== null && !this.warned) {
          this.warned = true;
          this.say('This replaces your saved game. Press again to start over.');
          this.note.classList.add('menu-warning');
          this.receiver.relabel('new', 'Start over');
          return;
        }
        void this.begin();
        break;
      case 'settings':
        this.openSheet(
          id,
          settingsSheet(
            this.deps.settings,
            this.mode === 'pause' ? { now: this.deps.graphics.now } : this.deps.graphics,
          ),
        );
        break;
      case 'controls':
        this.openSheet(id, controlsSheet());
        break;
      case 'credits':
        this.openSheet(id, creditsSheet());
        break;
    }
  }

  private async continue(): Promise<void> {
    this.mode = 'leaving';
    this.root.classList.add('menu-leaving');
    const [loaded] = await Promise.all([this.deps.onContinue(), pause(700)]);
    if (!loaded) {
      this.saved = null;
      this.open('title', 'The Last Signal');
      this.showTitle();
      this.say('That recording cannot be read any more.');
      return;
    }
    this.close();
    this.deps.onPlay();
  }

  /** Black, a few typed lines, and then the road up to the gate. */
  private async begin(): Promise<void> {
    this.mode = 'leaving';
    const { curtain } = this;
    curtain.replaceChildren(
      ...DISPATCH.map((line, i) => {
        const words = document.createElement('p');
        words.textContent = line;
        words.style.animationDelay = `${0.9 + (i * LINE_MS) / 1000}s`;
        return words;
      }),
    );
    curtain.hidden = false;
    curtain.classList.remove('lifting');
    await pause(900);
    this.deps.onNew();
    await Promise.race([
      pause(DISPATCH.length * LINE_MS + 1100),
      new Promise<void>((resolve) => (this.skip = resolve)),
    ]);
    this.skip = null;
    this.root.classList.add('menu-gone');
    curtain.classList.add('lifting');
    this.deps.onPlay();
    this.parent.classList.remove('menu-open');
    this.mode = 'closed';
    await pause(1100);
    curtain.hidden = true;
    this.root.classList.remove('menu-gone');
    if (!this.isOpen) this.close();
  }

  private openSheet(id: string, sheet: HTMLElement): void {
    sheet.dataset['id'] = id;
    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'sheet-close';
    done.setAttribute('aria-label', 'Close');
    done.addEventListener('click', () => this.closeSheet());
    sheet.append(done);
    this.sheet = sheet;
    this.root.classList.add('menu-sheet');
    this.root.insertBefore(sheet, this.receiver.element);
  }

  private closeSheet(): void {
    this.sheet?.remove();
    this.sheet = null;
    this.root.classList.remove('menu-sheet');
  }

  private key(event: KeyboardEvent): void {
    event.stopImmediatePropagation();
    if (event.code === 'Tab') return;
    if (this.mode === 'leaving') {
      event.preventDefault();
      if (event.code !== 'Escape' && !event.repeat) this.skip?.();
      return;
    }
    const target = event.target as HTMLElement;
    const inSheet = this.sheet?.contains(target) === true;
    switch (event.code) {
      case 'ArrowLeft':
      case 'ArrowUp':
      case 'KeyA':
      case 'KeyW':
        if (!inSheet) this.receiver.step(-1);
        break;
      case 'ArrowRight':
      case 'ArrowDown':
      case 'KeyD':
      case 'KeyS':
        if (!inSheet) this.receiver.step(1);
        break;
      case 'Enter':
      case 'Space':
        if (inSheet) return; // the button under the focus answers
        if (!event.repeat) this.receiver.pick();
        break;
      case 'Escape':
        if (this.sheet !== null) this.closeSheet();
        else if (this.mode === 'pause' && !event.repeat) this.pick('resume');
        break;
      default:
        return;
    }
    event.preventDefault();
  }
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
