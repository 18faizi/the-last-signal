/**
 * Compact generator status readout — a small DOM panel shown while the
 * player is inside the generator hall, updated on generator events (never
 * per-frame). Shares the same "small, simple, event-driven" approach as
 * PowerStatusView rather than a 3D dynamic-texture panel — the in-world
 * "status panel" is instead the interaction target built in
 * GeneratorInteractionTargets that calls `controller.inspect()`.
 */
import type { Disposable } from '../../app/lifecycle/Disposable';
import type { GeneratorController } from '../../game/generator/GeneratorController';
import { renderStatusCard, STATUS_CARD_STYLE } from './statusCard';

/** 'ReadyToStart' reads as 'Ready to start'. */
function words(state: string): string {
  const spaced = state.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export class GeneratorStatusView implements Disposable {
  private readonly root: HTMLElement;
  private readonly content: HTMLElement;
  private readonly unsubscribe: () => void;
  private visible = false;

  constructor(
    parent: HTMLElement,
    private readonly controller: GeneratorController,
  ) {
    this.root = document.createElement('div');
    this.root.id = 'generator-status-view';
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-label', 'Generator status');
    this.root.hidden = true;
    Object.assign(this.root.style, {
      position: 'fixed',
      bottom: '16px',
      right: '16px',
      ...STATUS_CARD_STYLE,
    });

    this.content = document.createElement('div');
    this.root.append(this.content);
    parent.append(this.root);

    this.unsubscribe = controller.subscribe(() => this.refresh());
    this.refresh();
  }

  show(): void {
    this.visible = true;
    this.root.hidden = false;
    this.refresh();
  }

  hide(): void {
    this.visible = false;
    this.root.hidden = true;
  }

  get isVisible(): boolean {
    return this.visible;
  }

  dispose(): void {
    this.unsubscribe();
    this.root.remove();
  }

  private refresh(): void {
    if (!this.visible) return;
    const snapshot = this.controller.snapshot;
    const warming = snapshot.state === 'RunningUnstable';
    renderStatusCard(this.content, 'Generator', [
      [
        'Engine',
        warming
          ? `Warming up ${Math.round(snapshot.warmUpProgress * 100)}%`
          : words(snapshot.state),
      ],
      ['Fuel valve', snapshot.fuelValve],
      ['Battery', snapshot.starterBattery],
      ['Emergency stop', snapshot.emergencyStop],
      ['Selector', snapshot.selector],
      ['Main breaker', snapshot.mainBreaker],
    ]);
  }
}
