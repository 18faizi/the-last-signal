import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Door motion needs a live physics plugin; the lock logic does not.
vi.mock('../../game/doors/HingedDoorMotion', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  HingedDoorMotion: class {
    meshes = [];
    applyFraction(): void {}
    dispose(): void {}
  },
}));

import { requireItem } from '../../game/access/AccessRequirement';
import { DoorController } from '../../game/doors/DoorController';
import { DoorInteractionTarget } from '../../game/doors/DoorInteractionTarget';
import { InventoryService } from '../../game/inventory/InventoryService';
import { FACILITY_ITEM_DEFS } from '../../scenes/facility-greybox/facilityItemDefinitions';
import { InventoryRegistry } from '../../game/inventory/InventoryRegistry';

const CONTEXT = { playerPosition: Vector3.Zero(), distance: 1 };
const KEY = 'fg-compound-gate-key';

describe('locked door availability', () => {
  let scene: Scene | null = null;
  afterEach(() => scene?.dispose());

  function setup(locked = true) {
    scene = new Scene(new NullEngine());
    const registry = new InventoryRegistry();
    for (const item of FACILITY_ITEM_DEFS) registry.register(item);
    const inventory = new InventoryService(registry);
    const door = new DoorController(
      {
        id: 'door',
        label: 'DOOR',
        motionConfig: { motionType: 'hinged', width: 1, height: 2 },
        ...(locked && {
          lock: { id: 'lock', requirement: requireItem(KEY), lockedReason: 'REQUIRES KEY' },
        }),
      },
      Vector3.Zero(),
      scene,
      inventory,
      registry,
    );
    return { inventory, door, target: new DoorInteractionTarget(door, scene) };
  }

  it('is disabled with a reason without the key', () => {
    const { target } = setup();
    expect(target.getAvailability(CONTEXT)).toEqual({ status: 'disabled', reason: 'REQUIRES KEY' });
  });

  it('is available while still locked once the player holds the key, then unlocks', () => {
    const { inventory, door, target } = setup();
    inventory.add(KEY);
    expect(door.isLocked).toBe(true);
    expect(target.getAvailability(CONTEXT).status).toBe('available');
    expect(target.interact(CONTEXT)).toEqual({ status: 'completed' });
    expect(door.isLocked).toBe(false);
  });

  it('never locks a door that has no lock, whatever an old save says', () => {
    const { door, target } = setup(false);
    door.forceLock();
    door.forceClosed();
    expect(door.isLocked).toBe(false);
    expect(target.getAvailability(CONTEXT).status).toBe('available');
  });

  it('locks again on reset to its initial state', () => {
    const { inventory, door, target } = setup();
    inventory.add(KEY);
    target.interact(CONTEXT);
    inventory.reset();
    door.resetToInitial();
    expect(door.doorState.physical).toBe('closed');
    expect(target.getAvailability(CONTEXT).status).toBe('disabled');
  });
});
