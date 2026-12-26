import type { Disposable } from '../../app/lifecycle/Disposable';
import { DisposableBag } from '../../app/lifecycle/Disposable';
import type { InputManager } from '../../core/input/InputManager';
import type { InteractionMode } from '../../game/interaction/InteractionMode';
import { installDirectTaps } from './directTaps';
import { STICK_RADIUS, stickAxes } from './stick';

/** A swipe covers far fewer pixels than a mouse does, so it turns further. */
const LOOK_SCALE = 2.4;
const PINCH_SCALE = 4;
/** A finger that moves less than this, for less than this long, is a tap. */
const TAP_PIXELS = 10;
const TAP_MS = 350;

export interface TouchControlsDeps {
  readonly canvas: HTMLElement;
  readonly input: InputManager;
  readonly mode: () => InteractionMode;
  /** True while a screen outside the interaction system covers the game. */
  readonly covered: () => boolean;
  /** Takes hold of what is on screen here; false if it cannot be moved. */
  readonly grab?: (x: number, y: number) => boolean;
  readonly dragGrabbed?: (deltaX: number, deltaY: number) => void;
  readonly releaseGrabbed?: (tapped: boolean) => void;
  readonly tap?: (x: number, y: number) => void;
  /** Adds a pause button. */
  readonly onPause?: () => void;
}

/**
 * On-screen controls for phones and tablets: a thumb stick to walk, dragging
 * to look, and buttons. Buttons press the same keys a keyboard would, so
 * everything that listens for a key works by touch without knowing about it.
 */
export class TouchControls implements Disposable {
  private readonly root = document.createElement('div');
  private readonly stick = document.createElement('div');
  private readonly knob = document.createElement('div');
  private readonly useButton: HTMLButtonElement;
  private readonly toggles = new Map<string, HTMLButtonElement>();
  private readonly held = new Map<string, HTMLElement>();
  private readonly cleanup = new DisposableBag();
  private readonly drags = new Map<number, { x: number; y: number }>();
  private readonly prompt: HTMLElement | null;
  private stickPointer: number | null = null;
  private grabPointer: number | null = null;
  private readonly touchStarts = new Map<number, { x: number; y: number; at: number }>();
  private shown = '';

  constructor(
    parent: HTMLElement,
    private readonly deps: TouchControlsDeps,
  ) {
    document.documentElement.classList.add('touch');
    this.cleanup.add(() => document.documentElement.classList.remove('touch'));
    this.root.id = 'touch-controls';

    const area = document.createElement('div');
    area.className = 'touch-stick-area';
    this.stick.className = 'touch-stick';
    this.knob.className = 'touch-stick-knob';
    this.stick.append(this.knob);
    area.append(this.stick);

    const actions = document.createElement('div');
    actions.className = 'touch-actions';
    this.useButton = this.button('USE', 'touch-use', 'Use', 'KeyE');
    actions.append(
      this.toggle('RUN', 'Run', 'ShiftLeft'),
      this.button('JUMP', 'touch-jump', 'Jump', 'Space'),
      this.toggle('CROUCH', 'Crouch', 'KeyC'),
      this.button('LIGHT', 'touch-light', 'Flashlight', 'KeyF'),
      this.useButton,
    );

    const menu = document.createElement('div');
    menu.className = 'touch-menu';
    menu.append(
      this.button('GOALS', 'touch-goals', 'Show or hide objectives', 'KeyQ'),
      this.button('NOTES', 'touch-notes', 'Field notes', 'KeyJ'),
      this.button('BAG', 'touch-bag', 'Inventory', 'Tab'),
    );
    const { onPause } = deps;
    if (onPause !== undefined) {
      const button = this.button('II', 'touch-pause', 'Pause', 'Pause');
      this.listen(button, 'pointerup', () => onPause());
      menu.append(button);
    }

    this.root.append(area, actions, menu, this.button('BACK', 'touch-back', 'Go back', 'Escape'));
    parent.append(this.root);
    this.cleanup.add(() => this.root.remove());

    this.bindStick(area);
    this.bindLook(deps.canvas);
    // The prompt itself invites a tap, so let it act as the button.
    this.prompt = parent.querySelector('#interaction-prompt');
    if (this.prompt !== null) this.bindHold(this.prompt, 'KeyE');
    this.cleanup.add(installDirectTaps());
    this.listen(window, 'blur', () => this.releaseAll());
    this.update();
  }

  /** Call once per frame. */
  update(): void {
    const mode = this.deps.covered() ? 'covered' : this.deps.mode();
    if (mode !== this.shown) {
      const walking = mode === 'gameplay' || mode === 'holding';
      const wasWalking = this.shown === 'gameplay' || this.shown === 'holding';
      if (!walking && wasWalking) this.releaseAll();
      this.shown = mode;
      this.root.dataset['mode'] = walking ? 'gameplay' : mode;
      const hiding = mode === 'hiding';
      this.useButton.textContent = hiding ? 'LEAVE' : 'USE';
      this.useButton.setAttribute('aria-label', hiding ? 'Leave hiding place' : 'Use');
    }
    const ready =
      mode === 'hiding' ||
      (this.prompt !== null &&
        !this.prompt.hidden &&
        !this.prompt.classList.contains('interaction-prompt-disabled'));
    this.useButton.classList.toggle('touch-ready', ready);
  }

  dispose(): void {
    this.releaseAll();
    this.cleanup.dispose();
  }

  private button(text: string, className: string, label: string, code: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `touch-button ${className}`;
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.tabIndex = -1;
    this.bindHold(button, code);
    return button;
  }

  private toggle(text: string, label: string, code: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `touch-button touch-${text.toLowerCase()}`;
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', 'false');
    button.tabIndex = -1;
    this.toggles.set(code, button);
    this.listen(button, 'pointerdown', (event) => {
      event.preventDefault();
      if (this.held.has(code)) this.release(code);
      else this.press(code, button);
    });
    return button;
  }

  /** Holding the element holds the key, which hold-to-use actions rely on. */
  private bindHold(element: HTMLElement, code: string): void {
    this.listen(element, 'pointerdown', (event) => {
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      this.press(code, element);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.listen(element, type, () => this.release(code));
    }
  }

  private bindStick(area: HTMLElement): void {
    let centreX = 0;
    let centreY = 0;
    this.listen(area, 'pointerdown', (event) => {
      if (this.stickPointer !== null) return;
      event.preventDefault();
      area.setPointerCapture(event.pointerId);
      this.stickPointer = event.pointerId;
      const bounds = area.getBoundingClientRect();
      centreX = event.clientX;
      centreY = event.clientY;
      this.stick.style.left = `${centreX - bounds.left}px`;
      this.stick.style.top = `${centreY - bounds.top}px`;
      this.stick.classList.add('touch-stick-active');
    });
    this.listen(area, 'pointermove', (event) => {
      if (event.pointerId !== this.stickPointer) return;
      const dx = event.clientX - centreX;
      const dy = event.clientY - centreY;
      const { x, z } = stickAxes(dx, dy);
      this.deps.input.setMoveAxes(x, z);
      const limit = Math.min(1, STICK_RADIUS / Math.max(1, Math.hypot(dx, dy)));
      this.knob.style.transform = `translate(${dx * limit}px, ${dy * limit}px)`;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.listen(area, type, (event) => {
        if (event.pointerId === this.stickPointer) this.releaseStick();
      });
    }
  }

  private bindLook(surface: HTMLElement): void {
    this.listen(surface, 'pointerdown', (event) => {
      surface.setPointerCapture(event.pointerId);
      this.drags.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.touchStarts.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
        at: performance.now(),
      });
      if (this.grabPointer === null && this.deps.grab?.(event.clientX, event.clientY) === true) {
        this.grabPointer = event.pointerId;
      }
    });
    this.listen(surface, 'pointermove', (event) => {
      const last = this.drags.get(event.pointerId);
      if (last === undefined) return;
      const next = { x: event.clientX, y: event.clientY };
      if (event.pointerId === this.grabPointer) {
        this.deps.dragGrabbed?.((next.x - last.x) * LOOK_SCALE, (next.y - last.y) * LOOK_SCALE);
        this.drags.set(event.pointerId, next);
        return;
      }
      const other = [...this.drags].find(([id]) => id !== event.pointerId)?.[1];
      if (other !== undefined && this.deps.mode() === 'inspecting') {
        const spread = (p: { x: number; y: number }): number =>
          Math.hypot(p.x - other.x, p.y - other.y);
        this.deps.input.addWheelDelta((spread(last) - spread(next)) * PINCH_SCALE);
      } else {
        this.deps.input.addPointerDelta(
          (next.x - last.x) * LOOK_SCALE,
          (next.y - last.y) * LOOK_SCALE,
        );
      }
      this.drags.set(event.pointerId, next);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.listen(surface, type, (event) => this.liftFinger(event));
    }
  }

  private liftFinger(event: PointerEvent): void {
    const start = this.touchStarts.get(event.pointerId);
    if (start === undefined) return; // already handled by an earlier event
    this.touchStarts.delete(event.pointerId);
    this.drags.delete(event.pointerId);
    const tapped =
      event.type === 'pointerup' &&
      performance.now() - start.at < TAP_MS &&
      Math.hypot(event.clientX - start.x, event.clientY - start.y) < TAP_PIXELS;
    if (event.pointerId === this.grabPointer) {
      this.grabPointer = null;
      this.deps.releaseGrabbed?.(tapped);
    } else if (tapped) {
      this.deps.tap?.(event.clientX, event.clientY);
    }
  }

  private press(code: string, element: HTMLElement): void {
    if (this.held.has(code)) return;
    this.held.set(code, element);
    element.classList.add('touch-held');
    this.toggles.get(code)?.setAttribute('aria-pressed', 'true');
    this.sendKey('keydown', code);
  }

  private release(code: string): void {
    const element = this.held.get(code);
    if (element === undefined) return;
    this.held.delete(code);
    element.classList.remove('touch-held');
    this.toggles.get(code)?.setAttribute('aria-pressed', 'false');
    this.sendKey('keyup', code);
  }

  private sendKey(type: 'keydown' | 'keyup', code: string): void {
    // From the document it bubbles to the window: both are listened to.
    document.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  }

  private releaseStick(): void {
    this.stickPointer = null;
    this.deps.input.setMoveAxes(0, 0);
    this.knob.style.transform = '';
    this.stick.style.left = '';
    this.stick.style.top = '';
    this.stick.classList.remove('touch-stick-active');
  }

  private releaseAll(): void {
    this.releaseStick();
    this.drags.clear();
    this.touchStarts.clear();
    if (this.grabPointer !== null) {
      this.grabPointer = null;
      this.deps.releaseGrabbed?.(false);
    }
    for (const code of [...this.held.keys()]) this.release(code);
  }

  private listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement | Window,
    type: K,
    handler: (event: HTMLElementEventMap[K]) => void,
  ): void {
    const listener = handler as EventListener;
    target.addEventListener(type, listener);
    this.cleanup.add(() => target.removeEventListener(type, listener));
  }
}
