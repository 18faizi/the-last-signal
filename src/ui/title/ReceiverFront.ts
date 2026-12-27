import { DIAL_NOTCH } from '../dial';

/** Places on the rendered front, as shares of its width; see art/title/receiver.py. */
const WIDTH = 6;
const SCALE = [0.82 / WIDTH, 4.52 / WIDTH] as const;
const STIFFNESS = 90;
const DAMPING = 15;

export interface Station {
  readonly id: string;
  readonly label: string;
  /** Place on the scale, 0 to 1. */
  readonly at: number;
}

export interface ReceiverFrontEvents {
  /** The needle has come to rest on another station. */
  onTune?(id: string): void;
  onPick?(id: string): void;
  /** How clear the reception is, 0 to 1, and how fast the needle moves. */
  onSignal?(signal: number, speed: number): void;
}

const place = (at: number): number => SCALE[0] + (SCALE[1] - SCALE[0]) * at;

/**
 * The station's receiver along the bottom of the screen. Its stations are the
 * menu: tune to one with the pointer, the knob or the arrow keys.
 */
export class ReceiverFront {
  readonly element = document.createElement('div');
  private readonly glass = document.createElement('div');
  private readonly needle = document.createElement('i');
  private readonly pointer = document.createElement('i');
  private readonly eye = document.createElement('canvas');
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private stations: readonly Station[] = [];
  private at = 0;
  private speed = 0;
  private target = 0;
  private tuned = '';
  private held: 'glass' | 'knob' | null = null;
  private moved = 0;
  private frame = 0;
  private last = 0;
  private notch = 0;
  private wedge = -1;
  private readonly gone = new AbortController();

  constructor(private readonly events: ReceiverFrontEvents = {}) {
    const { element, glass } = this;
    element.className = 'rx';
    for (const state of ['dark', 'lit']) {
      const picture = document.createElement('img');
      picture.src = `/ui/receiver-${state}.webp`;
      picture.alt = '';
      picture.className = `rx-${state}`;
      picture.draggable = false;
      element.append(picture);
    }
    glass.className = 'rx-glass';
    this.needle.className = 'rx-needle';
    this.eye.className = 'rx-eye';
    this.eye.width = this.eye.height = 160;
    const knob = document.createElement('div');
    knob.className = 'rx-knob';
    this.pointer.className = 'rx-pointer';
    knob.append(this.pointer);
    element.append(this.needle, glass, this.eye, knob);
    this.bindGlass();
    this.bindKnob(knob);
    this.frame = requestAnimationFrame(this.tick);
  }

  set lit(lit: boolean) {
    this.element.classList.toggle('rx-on', lit);
  }

  /** Runs the needle up the scale while the game loads. */
  set progress(share: number) {
    this.target = share;
  }

  get current(): string {
    return this.tuned;
  }

  show(stations: readonly Station[], first: string): void {
    this.stations = stations;
    this.buttons.clear();
    this.glass.replaceChildren(
      ...stations.map(({ id, label, at }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'rx-station';
        button.dataset['id'] = id;
        button.textContent = label;
        button.style.left = `${(at * 100).toFixed(2)}%`;
        button.addEventListener('pointerenter', (event) => {
          if (event.pointerType === 'mouse' && this.held === null) this.tune(id);
        });
        button.addEventListener('focus', () => this.tune(id));
        button.addEventListener('click', () => {
          if (this.moved > 10) return; // the end of a drag, not a press
          this.tune(id);
          this.events.onPick?.(id);
        });
        this.buttons.set(id, button);
        return button;
      }),
    );
    this.tuned = '';
    this.tune(first);
  }

  relabel(id: string, label: string): void {
    const button = this.buttons.get(id);
    if (button !== undefined) button.textContent = label;
  }

  tune(id: string): void {
    const station = this.stations.find((s) => s.id === id);
    if (station === undefined) return;
    this.target = station.at;
    this.glass.style.setProperty('--row', String(this.stations.indexOf(station)));
    if (id === this.tuned) return;
    this.tuned = id;
    for (const [key, button] of this.buttons) button.classList.toggle('tuned', key === id);
    this.events.onTune?.(id);
  }

  /** To the next station up or down the scale. */
  step(direction: 1 | -1): void {
    const now = this.stations.findIndex((s) => s.id === this.tuned);
    const next = this.stations[Math.max(0, Math.min(this.stations.length - 1, now + direction))];
    if (next === undefined) return;
    this.tune(next.id);
    this.buttons.get(next.id)?.focus({ preventScroll: true });
  }

  pick(): void {
    if (this.tuned !== '') this.events.onPick?.(this.tuned);
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.gone.abort();
    this.element.remove();
  }

  private readonly tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const seconds = Math.min(0.034, (now - this.last) / 1000);
    this.last = now;
    if (this.held === null) {
      this.speed += ((this.target - this.at) * STIFFNESS - this.speed * DAMPING) * seconds;
      this.at += this.speed * seconds;
    } else {
      this.speed *= 0.86;
    }
    this.needle.style.left = `${(place(this.at) * 100).toFixed(3)}%`;
    this.pointer.style.transform = `rotate(${(this.at * 620 - 140).toFixed(1)}deg)`;
    const notch = Math.round(this.at * 40);
    if (notch !== this.notch && Math.abs(this.speed) > 0.02) {
      this.notch = notch;
      document.dispatchEvent(new Event(DIAL_NOTCH));
    }
    const off = Math.min(1, ...this.stations.map((s) => Math.abs(s.at - this.at)));
    const signal = this.stations.length === 0 ? 0 : Math.max(0, 1 - off / 0.06);
    this.drawEye(signal + Math.sin(now / 90) * 0.012 + Math.sin(now / 37) * 0.008);
    this.events.onSignal?.(signal, Math.abs(this.speed));
  };

  /** The green shadow of a tuning eye closes as the station comes in. */
  private drawEye(signal: number): void {
    const wedge = this.element.classList.contains('rx-on') ? 0.12 + 1.15 * (1 - signal) : -1;
    if (Math.abs(wedge - this.wedge) < 0.004) return;
    this.wedge = wedge;
    const ctx = this.eye.getContext('2d');
    if (ctx === null) return;
    ctx.clearRect(0, 0, 160, 160);
    if (wedge < 0) return;
    const glow = ctx.createRadialGradient(80, 80, 18, 80, 80, 72);
    glow.addColorStop(0, 'rgb(150 255 190)');
    glow.addColorStop(0.55, 'rgb(62 214 128)');
    glow.addColorStop(1, 'rgb(12 96 52)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(80, 80, 72, Math.PI / 2 + wedge, Math.PI / 2 - wedge + Math.PI * 2);
    ctx.arc(80, 80, 24, Math.PI / 2 - wedge, Math.PI / 2 + wedge, true);
    ctx.fill();
    ctx.fillStyle = '#050706';
    ctx.beginPath();
    ctx.arc(80, 80, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  private moveTo(at: number): void {
    const before = this.at;
    this.at = Math.min(1, Math.max(0, at));
    this.speed = (this.at - before) * 24;
    const near = this.nearest();
    if (near !== undefined && Math.abs(near.at - this.at) < 0.05) this.tune(near.id);
  }

  private nearest(): Station | undefined {
    return [...this.stations].sort(
      (a, b) => Math.abs(a.at - this.at) - Math.abs(b.at - this.at),
    )[0];
  }

  private release(): void {
    if (this.held === null) return;
    this.held = null;
    const near = this.nearest();
    if (near !== undefined) {
      this.tuned = this.tuned === near.id ? this.tuned : '';
      this.tune(near.id);
      this.target = near.at;
    }
  }

  private bindGlass(): void {
    const { glass } = this;
    const { signal } = this.gone;
    let from: readonly [number, number] = [0, 0];
    let pressed = false;
    glass.addEventListener('pointerdown', (event) => {
      if (this.stations.length === 0) return;
      pressed = true;
      from = [event.clientX, event.clientY];
      this.moved = 0;
    });
    const move = (event: PointerEvent): void => {
      if (!pressed) return;
      const box = glass.getBoundingClientRect();
      const listed = box.height > box.width * 0.35; // held upright, one row each
      const way = listed ? event.clientY - from[1] : event.clientX - from[0];
      this.moved = Math.max(this.moved, Math.abs(way));
      if (this.moved <= 10) return;
      if (listed) {
        const row = Math.floor(((event.clientY - box.y) / box.height) * this.stations.length);
        const station = this.stations[row];
        if (station !== undefined) this.tune(station.id);
        return;
      }
      this.held = 'glass';
      this.moveTo((event.clientX - box.x) / box.width);
    };
    const up = (): void => {
      pressed = false;
      if (this.held === 'glass') this.release();
    };
    window.addEventListener('pointermove', move, { signal });
    window.addEventListener('pointerup', up, { signal });
    window.addEventListener('pointercancel', up, { signal });
  }

  private bindKnob(knob: HTMLElement): void {
    let last = 0;
    const angle = (event: PointerEvent): number => {
      const box = knob.getBoundingClientRect();
      const [x, y] = [
        event.clientX - box.x - box.width / 2,
        event.clientY - box.y - box.height / 2,
      ];
      return (Math.atan2(x, -y) * 180) / Math.PI;
    };
    knob.addEventListener('pointerdown', (event) => {
      if (this.stations.length === 0) return;
      event.preventDefault();
      knob.setPointerCapture(event.pointerId);
      this.held = 'knob';
      last = angle(event);
    });
    knob.addEventListener('pointermove', (event) => {
      if (this.held !== 'knob') return;
      const now = angle(event);
      this.moveTo(this.at + (((now - last + 540) % 360) - 180) / 420);
      last = now;
    });
    knob.addEventListener('pointerup', () => this.release());
    knob.addEventListener('pointercancel', () => this.release());
    knob.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        if (Math.abs(event.deltaY) > 4) this.step(event.deltaY > 0 ? 1 : -1);
      },
      { passive: false },
    );
  }
}
