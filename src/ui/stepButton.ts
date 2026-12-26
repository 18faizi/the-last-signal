const REPEAT_DELAY_MS = 380;
const REPEAT_INTERVAL_MS = 85;

/** A button that steps a control once per press, and keeps going while held. */
export function createStepButton(
  text: string,
  label: string,
  className: string,
  onStep: () => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.setAttribute('aria-label', label);

  let timer: number | undefined;
  let repeated = false;
  const stop = (): void => {
    window.clearTimeout(timer);
    timer = undefined;
  };
  const repeat = (): void => {
    // The panel may close while the button is held.
    if (button.offsetParent === null) return stop();
    repeated = true;
    onStep();
    timer = window.setTimeout(repeat, REPEAT_INTERVAL_MS);
  };
  button.addEventListener('pointerdown', () => {
    stop();
    repeated = false;
    timer = window.setTimeout(repeat, REPEAT_DELAY_MS);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
    button.addEventListener(type, stop);
  }
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!repeated) onStep();
    repeated = false;
  });
  return button;
}
