import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import '@babylonjs/core/Culling/ray';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it } from 'vitest';
import { InteractionRaycaster } from '../../game/interaction/InteractionRaycaster';
import { InteractionRegistry } from '../../game/interaction/InteractionRegistry';
import { AVAILABLE } from '../../game/interaction/InteractionTarget';

function setup(aimRadius?: number) {
  const scene = new Scene(new NullEngine());
  const box = (name: string, size: number, at: Vector3) => {
    const mesh = CreateBox(name, { size }, scene);
    mesh.position.copyFrom(at);
    mesh.computeWorldMatrix(true);
    return mesh;
  };
  const key = box('key', 0.04, new Vector3(0.2, 0, 2));
  const registry = new InteractionRegistry();
  registry.register({
    id: 'key',
    kind: 'immediate',
    meshes: [key],
    ...(aimRadius !== undefined && { aimRadius }),
    getPrompt: () => ({ verb: 'PICK UP', label: 'KEY' }),
    getAvailability: () => AVAILABLE,
    interact: () => ({ status: 'completed' }),
  });
  const caster = new InteractionRaycaster(scene, registry, {
    defaultDistance: 2.6,
    probeDistance: 6,
  });
  const aim = (x = 0) => caster.cast(Vector3.Zero(), new Vector3(x, 0, 1).normalize()).target?.id;
  return { aim, box, key };
}

describe('aim help for small items', () => {
  it('focuses an item the crosshair passes close to', () => {
    expect(setup(0.3).aim()).toBe('key');
    expect(setup().aim()).toBeUndefined();
  });

  it('ignores one that is too far from the crosshair or from the player', () => {
    const { aim, key } = setup(0.3);
    expect(aim(-0.3)).toBeUndefined();
    key.position.z = 4;
    key.computeWorldMatrix(true);
    expect(aim()).toBeUndefined();
  });

  it('works against a surface behind the item, but not through one in front', () => {
    const { aim, box } = setup(0.3);
    box('desk', 1, new Vector3(0, 0, 2.6));
    expect(aim()).toBe('key');
    box('wall', 0.8, new Vector3(0, 0, 1));
    expect(aim()).toBeUndefined();
  });

  it('forgets an item once it has been collected', () => {
    const { aim, key } = setup(0.3);
    key.setEnabled(false);
    expect(aim()).toBeUndefined();
  });
});
