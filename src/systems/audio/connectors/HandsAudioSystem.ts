import type { DoorController, DoorEvent } from '../../../game/doors/DoorController';
import type { DoorRegistry } from '../../../game/doors/DoorRegistry';
import type { InventoryService } from '../../../game/inventory/InventoryService';
import type { InteractionMode } from '../../../game/interaction/InteractionMode';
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
}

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
    this.cleanups.push(
      sources.inventory.subscribe((event) => {
        if (event.kind === 'item-added') audio.play('key_pickup', 'sfx', { volume: 0.7 });
      }),
    );
  }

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

  private at(door: DoorController, clip: AudioClipId, volume: number, rate = 1): void {
    const place = door.motion.meshes[0]?.getAbsolutePosition();
    if (place === undefined) return;
    this.audio.playSpatial(clip, 'sfx', place, { volume, rate, refDistance: 1.6, maxDistance: 40 });
  }
}

const isGate = (door: DoorController): boolean => door.id.includes('gate');
