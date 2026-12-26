import type { Disposable } from '../../app/lifecycle/Disposable';
import { DisposableBag } from '../../app/lifecycle/Disposable';
import { usesTouch } from '../../core/input/touchDevice';

const TRIES = 9;
const RETRY_MS = 250;

export type PointerLockListener = (locked: boolean) => void;

/**
 * Owns pointer-lock acquisition for the movement scenes.
 *
 * Shows a minimal development prompt overlay; clicking the canvas (or
 * activating the prompt with Enter/Space — the prompt is keyboard-focusable)
 * requests pointer lock. Escape releases it through native browser
 * behavior; we only observe `pointerlockchange`. Errors (denied requests,
 * transient browser refusals) are swallowed into the unlocked state instead
 * of crashing.
 *
 * Touch devices have no pointer to lock, so there play is simply always on.
 *
 * A menu in charge (`onLetGo`) replaces the prompt.
 */
export class PointerLockController implements Disposable {
  private readonly canvas: HTMLCanvasElement;
  private readonly listeners = new DisposableBag();
  private readonly changeListeners = new Set<PointerLockListener>();
  private prompt: HTMLElement | null = null;
  private locked = false;
  private promptSuppressed = false;
  /** Set while the game is asking for the mouse, which can take a few tries. */
  private asking = 0;

  constructor(
    canvas: HTMLCanvasElement,
    promptParent: HTMLElement,
    promptLabel = 'Click to enter movement test',
    /**
     * With a menu in charge there is no prompt: the mouse is taken back when
     * an overlay closes, and the menu is told when the player let go of it.
     */
    private readonly onLetGo?: () => void,
  ) {
    this.canvas = canvas;
    if (usesTouch()) {
      this.locked = true;
      return;
    }
    if (onLetGo === undefined) this.buildPrompt(promptParent, promptLabel);
    else this.promptSuppressed = true; // until the menu starts the game

    const requestLock = (): void => this.requestLock();

    this.on(this.canvas, 'click', requestLock);
    if (this.prompt !== null) {
      this.on(this.prompt, 'click', requestLock);
      this.on(this.prompt, 'keydown', (event: KeyboardEvent) => {
        if (event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          requestLock();
        }
      });
    }

    this.on(document, 'pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      this.setLocked(locked);
      if (!locked && !this.promptSuppressed && this.asking === 0) this.onLetGo?.();
    });
    this.on(document, 'pointerlockerror', () => {
      this.setLocked(false);
    });
  }

  get isLocked(): boolean {
    return this.locked;
  }

  /**
   * Suppresses the prompt while an overlay owns the screen (e.g. document
   * reading releases pointer lock, but "click to enter" would be noise).
   */
  setPromptSuppressed(suppressed: boolean): void {
    this.promptSuppressed = suppressed;
    if (this.prompt !== null) {
      this.prompt.hidden = suppressed || this.locked;
    }
    if (this.onLetGo === undefined) return;
    window.clearTimeout(this.asking);
    this.asking = 0;
    if (!suppressed && !this.locked) this.ask(TRIES);
  }

  /** Browsers refuse for about a second after [Esc], so keep asking a little. */
  private ask(tries: number): void {
    if (this.locked || this.promptSuppressed) {
      this.asking = 0;
      return;
    }
    if (tries === 0) {
      this.asking = 0;
      this.onLetGo?.();
      return;
    }
    this.requestLock();
    this.asking = window.setTimeout(() => this.ask(tries - 1), RETRY_MS);
  }

  private requestLock(): void {
    if (this.locked) return;
    // requestPointerLock may return a promise (newer engines) or void;
    // failures surface via pointerlockerror, which we also handle.
    try {
      const result = this.canvas.requestPointerLock() as unknown;
      if (result instanceof Promise) {
        result.catch(() => {
          // Denied (e.g. too soon after Escape); stay unlocked.
        });
      }
    } catch {
      // Some browsers throw synchronously when unavailable; stay unlocked.
    }
  }

  onChange(listener: PointerLockListener): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  dispose(): void {
    window.clearTimeout(this.asking);
    this.listeners.dispose();
    this.changeListeners.clear();
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.prompt?.remove();
    this.prompt = null;
  }

  private setLocked(locked: boolean): void {
    if (this.locked === locked) {
      return;
    }
    this.locked = locked;
    if (this.prompt !== null) {
      this.prompt.hidden = locked || this.promptSuppressed;
    }
    for (const listener of this.changeListeners) {
      listener(locked);
    }
  }

  private buildPrompt(parent: HTMLElement, promptLabel: string): void {
    const prompt = document.createElement('div');
    prompt.id = 'pointer-lock-prompt';
    prompt.setAttribute('role', 'button');
    prompt.tabIndex = 0;
    prompt.setAttribute(
      'aria-label',
      'Enter movement test. Activating captures the mouse pointer; press Escape to release it.',
    );
    const label = document.createElement('span');
    label.textContent = promptLabel;
    const hint = document.createElement('span');
    hint.className = 'pointer-lock-hint';
    hint.textContent = 'Esc releases the mouse · WASD move · Shift sprint · C crouch · Space jump';
    prompt.append(label, hint);
    parent.append(prompt);
    this.prompt = prompt;
  }

  private on<K extends keyof DocumentEventMap>(
    target: EventTarget,
    type: K,
    handler: (event: DocumentEventMap[K]) => void,
  ): void {
    const listener = handler as EventListener;
    target.addEventListener(type, listener);
    this.listeners.add(() => target.removeEventListener(type, listener));
  }
}
