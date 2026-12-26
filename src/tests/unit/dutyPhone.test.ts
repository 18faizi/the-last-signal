import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { DutyPhone } from '../../scenes/facility-greybox/presence/DutyPhone';

describe('DutyPhone', () => {
  let engine: NullEngine;
  let camera: FreeCamera;
  let phone: DutyPhone;
  const audio = { play: vi.fn(() => 1), playSpatial: vi.fn(() => 1), stop: vi.fn() };
  const say = vi.fn<(words: string, seconds: number) => void>();
  const pass = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 0.05) phone.update(0.05);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    engine = new NullEngine();
    const scene = new Scene(engine);
    camera = new FreeCamera('eye', new Vector3(0, 1.6, 1), scene);
    camera.computeWorldMatrix();
    phone = new DutyPhone({
      model: {
        reach: CreateBox('reach', {}, scene),
        handset: new TransformNode('handset', scene),
        cord: new TransformNode('cord', scene),
        socket: new Vector3(0, 0.9, 0),
      },
      camera,
      audio,
      say,
    });
  });
  afterEach(() => engine.dispose());

  it('rings a while, then gives up', () => {
    expect(phone.ring()).toBe(true);
    expect(phone.ring()).toBe(false);
    expect(phone.getPrompt().verb).toBe('ANSWER');
    pass(40);
    expect(phone.ringing).toBe(false);
    expect(audio.playSpatial.mock.calls).toHaveLength(8);
  });

  it('lets the caller be heard, and stops when hung up', () => {
    phone.ring();
    phone.interact();
    expect(phone.ringing).toBe(false);
    pass(2);
    expect(say).toHaveBeenCalledWith('(Breathing.)', expect.any(Number));
    phone.interact();
    say.mockClear();
    pass(20);
    expect(say).not.toHaveBeenCalled();
    expect(audio.stop).toHaveBeenCalledWith('phone_line');
  });

  it('cannot ring while it is off its rest', () => {
    phone.interact();
    expect(phone.ring()).toBe(false);
  });

  it('drops back when the player walks out of reach of the cord', () => {
    phone.interact();
    camera.position.z = 5;
    camera.computeWorldMatrix();
    phone.update(0.05);
    expect(phone.offHook).toBe(false);
  });
});
