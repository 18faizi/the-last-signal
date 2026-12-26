import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DrawerTarget } from '../../game/interaction/DrawerTarget';
import { Coast, dragToTravel } from '../../game/interaction/Grab';

const NORTH = new Vector3(0, 0, 1);

describe('dragToTravel', () => {
  it('pulls something toward the player with a downward drag', () => {
    // Looking south at a drawer that opens north, toward the player.
    expect(dragToTravel(NORTH, new Vector3(0, 0, -1), 0, 100)).toBeGreaterThan(0.1);
    expect(dragToTravel(NORTH, new Vector3(0, 0, -1), 0, -100)).toBeLessThan(-0.1);
  });

  it('pushes something away with an upward drag', () => {
    expect(dragToTravel(NORTH, new Vector3(0, 0, 1), 0, -100)).toBeGreaterThan(0.1);
  });

  it('follows a sideways drag for something that moves sideways', () => {
    // Looking east, north is on the left.
    expect(dragToTravel(NORTH, new Vector3(1, 0, 0), -100, 0)).toBeGreaterThan(0.1);
    expect(dragToTravel(NORTH, new Vector3(1, 0, 0), 0, 100)).toBeCloseTo(0, 5);
  });

  it('gives nothing when looking straight down', () => {
    expect(dragToTravel(NORTH, new Vector3(0, -1, 0), 50, 50)).toBe(0);
  });
});

describe('Coast', () => {
  it('moves exactly as far as it is pulled while held, then slows to a stop', () => {
    const coast = new Coast();
    for (let i = 0; i < 20; i++) {
      coast.push(0.02);
      expect(coast.step(1 / 60, true)).toBeCloseTo(0.02);
    }
    const first = coast.step(1 / 60, false);
    expect(first).toBeGreaterThan(0);
    let last = first;
    for (let i = 0; i < 180; i++) last = coast.step(1 / 60, false);
    expect(last).toBe(0);
  });
});

describe('DrawerTarget', () => {
  let engine: NullEngine;
  let scene: Scene;
  let drawer: DrawerTarget;
  let node: TransformNode;
  const run = (frames: number): void => {
    for (let i = 0; i < frames; i++) scene.onBeforeRenderObservable.notifyObservers(scene);
  };

  beforeEach(() => {
    engine = new NullEngine();
    vi.spyOn(engine, 'getDeltaTime').mockReturnValue(16);
    scene = new Scene(engine);
    const front = CreateBox('front', {}, scene);
    front.position.set(1, 2, 3);
    node = new TransformNode('tray', scene);
    node.position.set(5, 0, 0);
    drawer = new DrawerTarget(scene, {
      id: 'd',
      label: 'DRAWER',
      front,
      direction: NORTH,
      travel: 0.36,
    });
    drawer.carry(node);
  });

  afterEach(() => {
    drawer.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('opens and shuts with the use key, carrying its contents', () => {
    expect(drawer.getPrompt().verb).toBe('OPEN');
    drawer.interact();
    run(120);
    expect(drawer.fraction).toBe(1);
    expect(node.position.z).toBeCloseTo(0.36);
    expect(drawer.getPrompt().verb).toBe('CLOSE');
    drawer.interact();
    run(120);
    expect(drawer.fraction).toBe(0);
    expect(node.position.z).toBeCloseTo(0);
  });

  it('stays where it is left, and never leaves its rails', () => {
    drawer.grab.pull(0.2);
    run(1);
    expect(node.position.z).toBeCloseTo(0.2);
    drawer.grab.pull(5);
    run(1);
    drawer.grab.release();
    run(60);
    expect(drawer.fraction).toBe(1);
  });

  it('shuts itself when left just ajar, and says so', () => {
    const sounds: string[] = [];
    drawer.onSound = (sound) => sounds.push(sound);
    drawer.grab.pull(0.01);
    run(1);
    drawer.grab.pull(0);
    run(30);
    drawer.grab.release();
    run(200);
    expect(drawer.fraction).toBe(0);
    expect(sounds).toEqual(['open', 'shut']);
  });
});
