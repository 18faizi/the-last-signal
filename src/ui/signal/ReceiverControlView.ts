/**
 * The five tuning control rows (channel/frequency/gain/filter/phase) plus
 * scan/reset buttons. Renders current values, highlights the
 * keyboard-selected row, and surfaces the current limiting factor as
 * inline feedback text — one issue at a time, per SignalEvaluator's
 * limitingFactor field, not five simultaneous complaints.
 *
 * Every row also exposes +/- buttons so the control is fully mouse
 * operable, not keyboard-only.
 */
import { controlLabel } from '../../core/input/touchDevice';
import { createDial, type Dial } from '../dial';
import { createStepButton } from '../stepButton';
import type { ReceiverControllerSnapshot } from '../../game/receiver/ReceiverController';
import type { LimitingFactor } from '../../game/signal/ReceiverMetrics';

export type ControlRow = 'channel' | 'frequency' | 'gain' | 'filter' | 'phase';
export const CONTROL_ROWS: readonly ControlRow[] = [
  'channel',
  'frequency',
  'gain',
  'filter',
  'phase',
];

export interface ReceiverControlHandlers {
  readonly onCoarseAdjust: (row: ControlRow, direction: 1 | -1) => void;
  readonly onFineAdjust: (row: ControlRow, direction: 1 | -1) => void;
  readonly onSelectRow: (row: ControlRow) => void;
  readonly onScanToggle: () => void;
  readonly onReset: () => void;
}

const ROW_LABELS: Record<ControlRow, string> = {
  channel: 'CHANNEL',
  frequency: 'FREQUENCY',
  gain: 'GAIN',
  filter: 'FILTER',
  phase: 'PHASE',
};

/** How each knob sits on the front panel: scale, notches and pointer. */
const KNOBS: Record<
  ControlRow,
  {
    readonly scale: readonly [number, number, number];
    readonly notch: number;
    readonly aim: (controls: ReceiverControllerSnapshot['controls']) => number;
  }
> = {
  channel: { scale: [-75, 75, 5], notch: 24, aim: (c) => (c.channel - 3.5) * 30 },
  // Geared: many turns from one end of the band to the other.
  frequency: { scale: [0, 354, 59], notch: 6, aim: (c) => (c.frequencyMHz * 60) % 360 },
  gain: { scale: [-135, 135, 20], notch: 2.7, aim: (c) => (c.gain - 0.5) * 270 },
  filter: { scale: [-135, 135, 20], notch: 2.7, aim: (c) => (c.filter - 0.5) * 270 },
  phase: { scale: [-180, 170, 35], notch: 3, aim: (c) => c.phaseDeg },
};

const LIMITING_LABEL: Record<LimitingFactor, string> = {
  channel: 'WRONG CHANNEL',
  frequency: 'FREQUENCY OFF-TARGET',
  gain: 'ADJUST GAIN',
  filter: 'ADJUST FILTER',
  phase: 'ADJUST PHASE',
  none: '',
};

export class ReceiverControlView {
  private readonly root: HTMLElement;
  private readonly rowElements = new Map<
    ControlRow,
    { row: HTMLElement; value: HTMLElement; dial: Dial }
  >();
  private readonly limitingBanner: HTMLElement;
  private readonly actions: HTMLElement;
  private readonly scanButton: HTMLButtonElement;
  private readonly resetButton: HTMLButtonElement;

  constructor(parent: HTMLElement, footer: HTMLElement, handlers: ReceiverControlHandlers) {
    this.root = document.createElement('div');
    this.root.className = 'receiver-control-list';
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', 'Receiver tuning controls');

    for (const row of CONTROL_ROWS) {
      const rowEl = document.createElement('div');
      rowEl.className = 'receiver-control-row';
      rowEl.dataset['row'] = row;
      rowEl.addEventListener('click', () => handlers.onSelectRow(row));

      const label = document.createElement('span');
      label.className = 'receiver-control-label';
      label.textContent = ROW_LABELS[row];

      const name = ROW_LABELS[row];
      const step = (
        text: string,
        label: string,
        adjust: ReceiverControlHandlers['onFineAdjust'],
        direction: 1 | -1,
      ): HTMLButtonElement =>
        createStepButton(text, label, 'receiver-control-btn', () => {
          handlers.onSelectRow(row);
          adjust(row, direction);
        });
      const { onCoarseAdjust, onFineAdjust } = handlers;
      const down = [step('−', `Decrease ${name}`, onCoarseAdjust, -1)];
      const up = [step('+', `Increase ${name}`, onCoarseAdjust, 1)];
      if (row !== 'channel') {
        down.push(step('‹', `Nudge ${name} down`, onFineAdjust, -1));
        up.unshift(step('›', `Nudge ${name} up`, onFineAdjust, 1));
      }

      const value = document.createElement('span');
      value.className = 'receiver-control-value';

      const dial = createDial({
        label: name,
        className: `dial-${row}`,
        scale: KNOBS[row].scale,
        notch: () => KNOBS[row].notch,
        onTurn: (direction) => {
          handlers.onSelectRow(row);
          (row === 'channel' ? onCoarseAdjust : onFineAdjust)(row, direction);
        },
      });
      const steps = document.createElement('div');
      steps.className = 'control-steps';
      steps.append(...down, value, ...up);
      rowEl.append(label, dial.element, steps);
      this.root.append(rowEl);
      this.rowElements.set(row, { row: rowEl, value, dial });
    }

    this.limitingBanner = document.createElement('div');
    this.limitingBanner.className = 'receiver-limiting-banner';

    this.actions = document.createElement('div');
    this.actions.className = 'receiver-control-actions';
    this.scanButton = document.createElement('button');
    this.scanButton.type = 'button';
    this.scanButton.className = 'receiver-action-btn';
    this.scanButton.textContent = 'SCAN';
    this.scanButton.addEventListener('click', () => handlers.onScanToggle());
    this.resetButton = document.createElement('button');
    this.resetButton.type = 'button';
    this.resetButton.className = 'receiver-action-btn';
    this.resetButton.textContent = controlLabel('RESET [R]');
    this.resetButton.addEventListener('click', () => handlers.onReset());
    this.actions.append(this.scanButton, this.resetButton);

    parent.append(this.root);
    // Beside the screens, where a phone shows them without scrolling.
    footer.append(this.limitingBanner, this.actions);
  }

  render(snapshot: ReceiverControllerSnapshot, selectedRow: ControlRow): void {
    for (const [row, els] of this.rowElements) {
      els.row.classList.toggle('selected', row === selectedRow);
      els.row.setAttribute('aria-selected', row === selectedRow ? 'true' : 'false');
      const text = this.formatValue(row, snapshot);
      els.value.textContent = text;
      els.dial.aim(KNOBS[row].aim(snapshot.controls), text);
    }
    const limiting = snapshot.metrics?.limitingFactor ?? 'none';
    this.limitingBanner.textContent = LIMITING_LABEL[limiting];
    this.limitingBanner.hidden = limiting === 'none';
    this.scanButton.textContent = snapshot.scanning ? 'STOP SCAN' : 'SCAN';
    this.scanButton.disabled = snapshot.mode !== 'Tuning' && !snapshot.scanning;
  }

  private formatValue(row: ControlRow, snapshot: ReceiverControllerSnapshot): string {
    const c = snapshot.controls;
    switch (row) {
      case 'channel':
        return String(c.channel);
      case 'frequency':
        return `${c.frequencyMHz.toFixed(1)} MHz`;
      case 'gain':
        return `${Math.round(c.gain * 100)}%`;
      case 'filter':
        return `${Math.round(c.filter * 100)}%`;
      case 'phase':
        return `${c.phaseDeg.toFixed(0)}°`;
    }
  }

  dispose(): void {
    this.root.remove();
    this.limitingBanner.remove();
    this.actions.remove();
  }
}
