const SLICES = 9;

/** The game's name, torn sideways like a picture on a badly tuned set. */
export class Wordmark {
  readonly element = document.createElement('h1');
  private readonly slices: HTMLElement[] = [];
  private torn = false;

  constructor() {
    this.element.className = 'wordmark';
    this.element.setAttribute('aria-label', 'The Last Signal');
    for (let i = 0; i < SLICES; i++) {
      const slice = document.createElement('span');
      slice.setAttribute('aria-hidden', 'true');
      slice.innerHTML = '<b>The last</b><b>Signal</b>';
      const [top, bottom] = [(i / SLICES) * 100, 100 - ((i + 1) / SLICES) * 100];
      slice.style.clipPath = `inset(${top.toFixed(2)}% -20% ${Math.max(0, bottom - 0.9).toFixed(2)}% -20%)`;
      this.slices.push(slice);
      this.element.append(slice);
    }
  }

  /** `amount` 0 is a clear picture, 1 the noise between two stations. */
  tear(amount: number): void {
    if (amount < 0.03) {
      if (!this.torn) return;
      this.torn = false;
      for (const slice of this.slices) slice.style.transform = '';
      this.element.style.opacity = '';
      return;
    }
    this.torn = true;
    for (const slice of this.slices) {
      const shift = (Math.random() - 0.5) * Math.random() * 0.5 * amount;
      slice.style.transform = `translateX(${shift.toFixed(3)}em)`;
    }
    this.element.style.opacity = (1 - Math.random() * 0.45 * amount).toFixed(2);
  }
}
