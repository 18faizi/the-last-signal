/**
 * Array-selection row + azimuth/elevation/polarization control rows.
 * Mirrors src/ui/signal/ReceiverControlView.ts's row-based construction and
 * render(snapshot, selectedRow) contract exactly.
 */
import { createDial, type Dial } from '../dial';
import { createStepButton } from '../stepButton';
import type { AntennaArrayDefinition } from '../../game/antenna/AntennaArrayDefinition';
import type { AntennaArrayId } from '../../game/antenna/AntennaArrayId';
import type { AntennaControllerSnapshot } from '../../game/antenna/AntennaSnapshot';

export type AntennaControlRow = 'array' | 'azimuth' | 'elevation' | 'polarization';

export const ANTENNA_CONTROL_ROWS: readonly AntennaControlRow[] = [
  'array',
  'azimuth',
  'elevation',
  'polarization',
];

interface RowElements {
  readonly root: HTMLElement;
  readonly label: HTMLElement;
  readonly value: HTMLElement;
  readonly dial: Dial | null;
}

const deg = (value: number): string => `${value.toFixed(1)}°`;

export class AntennaControlView {
  private readonly root: HTMLElement;
  private selected: AntennaArrayDefinition | undefined;
  private readonly rows: Record<AntennaControlRow, RowElements>;

  constructor(
    parent: HTMLElement,
    private readonly getArrayDefinition: (id: AntennaArrayId) => AntennaArrayDefinition | undefined,
    private readonly onAdjust: (row: AntennaControlRow, direction: 1 | -1, fine: boolean) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'antenna-control-rows';

    this.rows = {
      array: this.buildRow('array', 'ARRAY'),
      azimuth: this.buildRow('azimuth', 'AZIMUTH'),
      elevation: this.buildRow('elevation', 'ELEVATION'),
      polarization: this.buildRow('polarization', 'POLARIZATION'),
    };

    for (const row of ANTENNA_CONTROL_ROWS) {
      this.root.append(this.rows[row].root);
    }
    parent.append(this.root);
  }

  render(
    snapshot: AntennaControllerSnapshot,
    selectedRow: AntennaControlRow,
    selectedArrayId: AntennaArrayId | null,
  ): void {
    for (const row of ANTENNA_CONTROL_ROWS) {
      this.rows[row].root.classList.toggle('selected', row === selectedRow);
    }

    const def = selectedArrayId !== null ? this.getArrayDefinition(selectedArrayId) : undefined;
    const entry = snapshot.arrays.find((a) => a.id === selectedArrayId);

    this.rows.array.value.textContent =
      def !== undefined
        ? `${def.displayName.toUpperCase()} (${entry?.controlState ?? 'Offline'})`
        : 'NONE SELECTED';

    this.selected = def;
    if (def === undefined || entry === undefined) {
      for (const row of ['azimuth', 'elevation', 'polarization'] as const) {
        this.rows[row].value.textContent = '—';
        this.rows[row].dial?.mark(null);
      }
      return;
    }

    // The wheel follows the hand at once, the dish and its number follow slowly.
    const mech = entry.mechanical;
    const show = (
      row: 'azimuth' | 'elevation' | 'polarization',
      current: number,
      ordered: number | null,
      wanted: number,
    ): void => {
      const { value, dial } = this.rows[row];
      const moving = ordered !== null && Math.abs(ordered - current) > 0.05;
      const text = moving ? `${deg(current)} → ${deg(ordered)}` : deg(current);
      value.textContent = text;
      dial?.aim(ordered ?? current, text);
      dial?.mark(wanted);
    };
    show('azimuth', mech.currentAzimuthDeg, mech.targetAzimuthDeg, def.targetAzimuthDeg);
    show('elevation', mech.currentElevationDeg, mech.targetElevationDeg, def.targetElevationDeg);
    show(
      'polarization',
      mech.currentPolarizationDeg,
      mech.targetPolarizationDeg,
      def.targetPolarizationDeg,
    );
  }

  dispose(): void {
    this.root.remove();
  }

  private buildRow(kind: AntennaControlRow, labelText: string): RowElements {
    const root = document.createElement('div');
    root.className = 'antenna-control-row';
    root.dataset['row'] = kind;
    const label = document.createElement('span');
    label.className = 'antenna-control-label';
    label.textContent = labelText;
    const value = document.createElement('span');
    value.className = 'antenna-control-value';
    const step = (
      text: string,
      name: string,
      direction: 1 | -1,
      fine: boolean,
    ): HTMLButtonElement =>
      createStepButton(text, `${name} ${labelText}`, 'antenna-control-btn', () =>
        this.onAdjust(kind, direction, fine),
      );
    const down = [step('−', 'Decrease', -1, false)];
    const up = [step('+', 'Increase', 1, false)];
    if (kind !== 'array') {
      down.push(step('‹', 'Nudge down', -1, true));
      up.unshift(step('›', 'Nudge up', 1, true));
    }
    const dial =
      kind === 'array'
        ? null
        : createDial({
            label: labelText,
            className: `dial-${kind}`,
            scale: kind === 'elevation' ? [0, 90, 18] : [0, 350, 35],
            notch: () => this.selected?.[`${kind}StepFineDeg`] ?? 1,
            onTurn: (direction) => this.onAdjust(kind, direction, true),
          });
    const steps = document.createElement('div');
    steps.className = 'control-steps';
    steps.append(...down, value, ...up);
    root.append(label, ...(dial === null ? [] : [dial.element]), steps);
    return { root, label, value, dial };
  }
}
