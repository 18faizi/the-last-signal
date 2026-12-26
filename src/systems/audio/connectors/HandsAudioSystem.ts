import { DIAL_NOTCH } from '../../../ui/dial';
import type { DoorController, DoorEvent } from '../../../game/doors/DoorController';
import type { DoorRegistry } from '../../../game/doors/DoorRegistry';
import type { InventoryService } from '../../../game/inventory/InventoryService';
import type { InteractionMode } from '../../../game/interaction/InteractionMode';
import type { GeneratorController } from '../../../game/generator/GeneratorController';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AudioManager } from '../AudioManager';
import type { AudioClipId, IAudioConnector } from '../types';

const PRELOAD: readonly AudioClipId[] = [
  'door_open',
  'door_creak',
  'door_shut',
  'gate_open',
  'gate_shut',
  'door_unlock',
  'drawer_open',
  'drawer_shut',
  'torch_click',
  'key_pickup',
  'paper',
];
/** How far a door must swing, as a share of its travel, to creak again. */
const CREAK_EVERY = 0.28;

export interface HandsAudioSources {
  readonly doors: DoorRegistry;
  readonly inventory: InventoryService;
  readonly mode: () => InteractionMode;
  readonly generator: GeneratorController;
  /** Where a generator control is, for its sound. */
  readonly controlAt: (control: string) => Vector3 | null;
}

/** Generator controls: which recording, how loud and how deep. */
const CONTROLS: Readonly<Record<string, readonly [AudioClipId, number, number]>> = {
  fuelValve: ['door_unlock', 0.6, 0.8],
  starterBattery: ['gate_shut', 0.7, 1.35],
  emergencyStop: ['torch_click', 1, 0.7],
  selector: ['torch_click', 1, 0.9],
  breaker: ['gate_shut', 1, 0.75],
};

/** What the player's own hands do: doors, keys, paper. */
export class HandsAudioSystem implements IAudioConnector {
  private readonly cleanups: Array<() => void> = [];
  private readonly swung = new Map<DoorController, { fraction: number; travelled: number }>();
  private lastMode: InteractionMode = 'gameplay';

  constructor(
    private readonly audio: AudioManager,
    private readonly sources: HandsAudioSources,
  ) {
    audio.preload(PRELOAD.map((clip) => [clip, 'sfx'] as const));
    for (const door of sources.doors.getAll()) {
      this.swung.set(door, { fraction: door.doorState.openFraction, travelled: 0 });
      this.cleanups.push(door.onEvent((event) => this.onDoor(door, event)));
    }
    document.addEventListener(DIAL_NOTCH, this.onNotch);
    this.cleanups.push(() => document.removeEventListener(DIAL_NOTCH, this.onNotch));
    this.cleanups.push(
      sources.inventory.subscribe((event) => {
        if (event.kind === 'item-added') audio.play('key_pickup', 'sfx', { volume: 0.7 });
      }),
    );
    this.cleanups.push(
      sources.generator.subscribe((event) => {
        if (event.kind === 'ControlChanged') this.onControl(event.control ?? '');
        if (event.kind === 'MainBreakerClosed' || event.kind === 'MainBreakerOpened') {
          this.onControl('breaker');
        }
      }),
    );
  }

  /** Knobs click from notch to notch, however fast they are turned. */
  private readonly onNotch = (): void => {
    const now = performance.now();
    if (now - this.lastNotch < 38) return;
    this.lastNotch = now;
    this.audio.play('torch_click', 'sfx', { volume: 0.16, rate: 1.5 + Math.random() * 0.15 });
  };
  private lastNotch = 0;

  update(): void {
    const mode = this.sources.mode();
    if (mode !== this.lastMode) {
      if (mode === 'reading' || this.lastMode === 'reading') {
        this.audio.play('paper', 'sfx', { volume: 0.6 });
      }
      this.lastMode = mode;
    }
    for (const [door, swing] of this.swung) {
      const { openFraction } = door.doorState;
      swing.travelled += Math.abs(openFraction - swing.fraction);
      swing.fraction = openFraction;
      if (swing.travelled < CREAK_EVERY) continue;
      swing.travelled = 0;
      if (!isGate(door)) this.at(door, 'door_creak', 0.35, 0.85 + Math.random() * 0.2);
    }
  }

  dispose(): void {
    for (const cleanup of this.cleanups) cleanup();
  }

  private onDoor(door: DoorController, { kind }: DoorEvent): void {
    if (kind === 'door-unlocked') this.at(door, 'door_unlock', 0.9);
    if (kind === 'door-opening') this.at(door, isGate(door) ? 'gate_open' : 'door_open', 0.9);
    if (kind === 'door-closed') this.at(door, isGate(door) ? 'gate_shut' : 'door_shut', 0.9);
  }

  private onControl(control: string): void {
    const place = this.sources.controlAt(control);
    const sound = CONTROLS[control];
    if (place === null || sound === undefined) return;
    const [clip, volume, rate] = sound;
    this.audio.playSpatial(clip, 'sfx', place, { volume, rate, refDistance: 1.6, maxDistance: 40 });
  }

  private at(door: DoorController, clip: AudioClipId, volume: number, rate = 1): void {
    const place = door.motion.meshes[0]?.getAbsolutePosition();
    if (place === undefined) return;
    this.audio.playSpatial(clip, 'sfx', place, { volume, rate, refDistance: 1.6, maxDistance: 40 });
  }
}

const isGate = (door: DoorController): boolean => door.id.includes('gate');
