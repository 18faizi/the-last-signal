import type { Disposable } from '../../app/lifecycle/Disposable';

/** One line of words for what can only be heard. */
export class CaptionView implements Disposable {
  private readonly root = document.createElement('div');
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement) {
    this.root.id = 'caption';
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-live', 'polite');
    parent.append(this.root);
  }

  say(words: string, seconds: number): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.root.textContent = words;
    this.root.classList.add('shown');
    this.timer = setTimeout(() => this.root.classList.remove('shown'), seconds * 1000);
  }

  dispose(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.root.remove();
  }
}
