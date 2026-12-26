/** Told to the document whenever a knob passes a notch, so it can be heard. */
export const DIAL_NOTCH = 'dial-notch';

export interface DialOptions {
  readonly label: string;
  readonly className: string;
  /** Degrees between two notches; asked for on every turn. */
  readonly notch: () => number;
  readonly onTurn: (direction: 1 | -1) => void;
  /** Scale round the knob: from and to in degrees, 0 pointing up. */
  readonly scale: readonly [from: number, to: number, ticks: number];
}

export interface Dial {
  readonly element: HTMLElement;
  /** Points the knob; more than one turn is fine. */
  aim(degrees: number, valueText: string): void;
  /** A pencil mark on the scale, or none. */
  mark(degrees: number | null): void;
}

const PIXELS = 240;

/** A knob to take hold of and turn round, with a mouse or a finger. */
export function createDial(options: DialOptions): Dial {
  const element = document.createElement('div');
  element.className = `dial ${options.className}`;
  element.setAttribute('role', 'slider');
  element.setAttribute('aria-label', options.label);
  const scale = canvas('dial-scale', (ctx) => drawScale(ctx, options.scale));
  const mark = document.createElement('i');
  mark.className = 'dial-mark';
  mark.hidden = true;
  const knob = canvas('dial-knob', drawKnob);
  element.append(scale, mark, knob);

  let last = 0;
  let turned = 0;
  let held: number | null = null;
  const angleOf = (event: PointerEvent): number => {
    const box = element.getBoundingClientRect();
    const [x, y] = [event.clientX - box.x - box.width / 2, event.clientY - box.y - box.height / 2];
    return (Math.atan2(x, -y) * 180) / Math.PI;
  };
  element.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    held = event.pointerId;
    element.setPointerCapture(event.pointerId);
    element.classList.add('held');
    last = angleOf(event);
    turned = 0;
  });
  element.addEventListener('pointermove', (event) => {
    if (held !== event.pointerId) return;
    const angle = angleOf(event);
    turned += ((angle - last + 540) % 360) - 180;
    last = angle;
    const notch = Math.max(0.2, options.notch());
    let steps = Math.trunc(turned / notch);
    if (steps === 0) return;
    turned -= steps * notch;
    document.dispatchEvent(new Event(DIAL_NOTCH));
    for (; steps > 0; steps--) options.onTurn(1);
    for (; steps < 0; steps++) options.onTurn(-1);
  });
  const release = (event: PointerEvent): void => {
    if (held !== event.pointerId) return;
    held = null;
    element.classList.remove('held');
  };
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);

  return {
    element,
    aim(degrees, valueText) {
      knob.style.transform = `rotate(${degrees.toFixed(1)}deg)`;
      element.setAttribute('aria-valuetext', valueText);
    },
    mark(degrees) {
      mark.hidden = degrees === null;
      if (degrees !== null) mark.style.transform = `rotate(${degrees.toFixed(1)}deg)`;
    },
  };
}

function canvas(
  className: string,
  draw: (ctx: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  const element = document.createElement('canvas');
  element.className = className;
  element.width = element.height = PIXELS;
  const ctx = element.getContext('2d');
  if (ctx !== null) {
    ctx.translate(PIXELS / 2, PIXELS / 2);
    ctx.scale(PIXELS / 200, PIXELS / 200); // drawn in a square from -100 to 100
    draw(ctx);
  }
  return element;
}

function drawScale(
  ctx: CanvasRenderingContext2D,
  [from, to, ticks]: readonly [number, number, number],
): void {
  for (let i = 0; i <= ticks; i++) {
    const angle = ((from + ((to - from) * i) / ticks) * Math.PI) / 180;
    const long = i % 5 === 0;
    const [x, y] = [Math.sin(angle), -Math.cos(angle)];
    ctx.strokeStyle = long ? '#e9e4d2' : 'rgba(233,228,210,0.6)';
    ctx.lineWidth = long ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x * 82, y * 82);
    ctx.lineTo(x * (long ? 96 : 91), y * (long ? 96 : 91));
    ctx.stroke();
  }
}

function disc(ctx: CanvasRenderingContext2D, radius: number, fill: CanvasGradient | string): void {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Black bakelite with a worn, spun metal cap; round, so it may turn freely. */
function drawKnob(ctx: CanvasRenderingContext2D): void {
  // Fluted grip.
  ctx.beginPath();
  for (let i = 0; i <= 360; i += 2) {
    const angle = (i * Math.PI) / 180;
    const radius = 73 + 3 * Math.cos(angle * 24);
    ctx.lineTo(Math.sin(angle) * radius, -Math.cos(angle) * radius);
  }
  const grip = ctx.createRadialGradient(0, 0, 40, 0, 0, 76);
  grip.addColorStop(0, '#26241f');
  grip.addColorStop(0.75, '#191815');
  grip.addColorStop(1, '#070706');
  ctx.fillStyle = grip;
  ctx.fill();
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 24; i++) {
    const angle = ((i + 0.5) * Math.PI * 2) / 24;
    ctx.strokeStyle = 'rgba(255,250,235,0.10)';
    ctx.beginPath();
    ctx.moveTo(Math.sin(angle) * 57, -Math.cos(angle) * 57);
    ctx.lineTo(Math.sin(angle) * 70, -Math.cos(angle) * 70);
    ctx.stroke();
  }
  // Spun aluminium: light falls across it in a cross, as on a real cap.
  const cap = ctx.createConicGradient(0.6, 0, 0);
  for (let i = 0; i <= 16; i++) {
    const shade = 96 + 62 * Math.abs(Math.cos((i / 16) * Math.PI * 2)) ** 1.5;
    cap.addColorStop(i / 16, `rgb(${shade},${shade * 0.98},${shade * 0.93})`);
  }
  disc(ctx, 54, '#0b0b0a');
  disc(ctx, 51, cap);
  let seed = 5;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 4; r < 51; r += 1.1) {
    ctx.strokeStyle = `rgba(${random() > 0.5 ? '255,255,250' : '0,0,0'},${0.03 + random() * 0.09})`;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, random() * 6, random() * 6 + 3);
    ctx.stroke();
  }
  // The pointer, painted long ago.
  ctx.strokeStyle = '#f3ead2';
  ctx.lineWidth = 5;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.lineTo(0, -74);
  ctx.stroke();
}
