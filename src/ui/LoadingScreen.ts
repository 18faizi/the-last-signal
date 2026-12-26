import type { Disposable } from '../app/lifecycle/Disposable';
import { ReceiverFront } from './title/ReceiverFront';

export type LoadingStage =
  'Initializing renderer' | 'Loading physics' | 'Preparing systems' | 'Loading scene' | 'Ready';

/** What the player reads while each stage runs. */
const WORDS: Readonly<Record<LoadingStage, string>> = {
  'Initializing renderer': 'Warming up the set.',
  'Loading physics': 'Warming up the set.',
  'Preparing systems': 'Warming up the set.',
  'Loading scene': 'Looking for Station Echo. Best heard with headphones.',
  Ready: 'Receiving.',
};

/**
 * Controls the DOM loading screen declared in index.html. The screen covers
 * the viewport from first paint (so there is no flash of empty canvas) and
 * is hidden only after the initial scene is ready. It is the start screen
 * with its lamps still off; the needle climbs the scale as things load.
 */
export class LoadingScreen implements Disposable {
  private readonly root: HTMLElement;
  private readonly stageElement: HTMLElement;
  private readonly receiver = new ReceiverFront();

  constructor(root: HTMLElement, stageElement: HTMLElement, dial: HTMLElement) {
    this.root = root;
    this.stageElement = stageElement;
    dial.replaceChildren(this.receiver.element);
  }

  setStage(stage: LoadingStage, progressFraction: number): void {
    const words = WORDS[stage];
    if (this.stageElement.textContent !== words) this.stageElement.textContent = words;
    const clamped = Math.min(1, Math.max(0, progressFraction));
    this.receiver.progress = clamped;
  }

  hide(): void {
    this.root.classList.add('loading-hidden');
    // Remove from the accessibility tree and hit-testing once faded.
    window.setTimeout(() => {
      this.dispose();
    }, 900);
  }

  dispose(): void {
    this.receiver.dispose();
    this.root.hidden = true;
  }
}
