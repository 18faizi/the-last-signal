import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { PlacedArt } from './ArtLibrary';

/** Runs every frame; `seconds` is the frame time, `now` the running clock. */
export type Tick = (seconds: number, now: number) => void;

function emissiveOf(material: Material): Color3 | null {
  if (material instanceof PBRMaterial || material instanceof StandardMaterial) {
    return material.emissiveColor;
  }
  return null;
}

/** An indicator lamp: a dark jewel until it is switched on. */
export class Lamp {
  private readonly colors: Array<{ live: Color3; full: Color3 }> = [];
  private level = -1;

  constructor(art: PlacedArt, part: string) {
    for (const material of art.materials(part)) {
      const live = emissiveOf(material);
      if (live !== null) this.colors.push({ live, full: live.clone() });
    }
    this.set(0);
  }

  set(level: number): void {
    if (level === this.level) return;
    this.level = level;
    for (const { live, full } of this.colors) {
      full.scaleToRef(0.03 + level, live);
    }
  }
}

/** Eases one rotation axis of a moving part towards a target angle. */
export class Hinge {
  private current: number;
  private target: number;

  constructor(
    private readonly node: TransformNode | undefined,
    private readonly axis: 'x' | 'y' | 'z',
    initial = 0,
    private readonly speed = 7,
  ) {
    this.current = initial;
    this.target = initial;
    this.apply();
  }

  aim(angle: number, immediate = false): void {
    this.target = angle;
    if (immediate) {
      this.current = angle;
      this.apply();
    }
  }

  update(seconds: number): void {
    const gap = this.target - this.current;
    if (gap === 0) return;
    this.current =
      Math.abs(gap) < 0.0008 ? this.target : this.current + gap * Math.min(1, seconds * this.speed);
    this.apply();
  }

  private apply(): void {
    if (this.node) this.node.rotation[this.axis] = this.current;
  }
}

/** Gauge sweep: needles rest at the zero mark, lower left. */
const SWEEP = (270 * Math.PI) / 180;

export class Gauge {
  private readonly hinge: Hinge;

  constructor(art: PlacedArt, part: string) {
    this.hinge = new Hinge(art.part(part), 'z', 0, 2.6);
  }

  /** `fraction` of full scale, 0 to 1. */
  show(fraction: number): void {
    this.hinge.aim(Math.min(1, Math.max(0, fraction)) * SWEEP);
  }

  update(seconds: number): void {
    this.hinge.update(seconds);
  }
}

/** Presses a button in along the panel's depth and lets it spring back. */
export class PushButton {
  private readonly rest: number;
  private depth = 0;
  private target = 0;

  constructor(
    private readonly node: TransformNode | undefined,
    private readonly travel: number,
  ) {
    this.rest = node?.position.z ?? 0;
  }

  hold(pressed: boolean): void {
    this.target = pressed ? this.travel : 0;
  }

  update(seconds: number): void {
    if (this.node === undefined || this.depth === this.target) return;
    const gap = this.target - this.depth;
    this.depth =
      Math.abs(gap) < 0.0002 ? this.target : this.depth + gap * Math.min(1, seconds * 16);
    this.node.position.z = this.rest - this.depth;
  }
}
