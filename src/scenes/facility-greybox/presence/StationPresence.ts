import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { DoorRegistry } from '../../../game/doors/DoorRegistry';
import type { DoorController } from '../../../game/doors/DoorController';
import {
  PresenceDirector,
  type PresenceMoment,
  type PresenceView,
} from '../../../game/presence/PresenceDirector';
import type { AudioManager } from '../../../systems/audio/AudioManager';
import type { AudioClipId } from '../../../systems/audio/types';
import { FOOTPRINTS, groundHeight } from '../art/Terrain';
import { zoneAt, type ZoneId } from '../art/zones';
import type { Footprints } from '../art/Footprints';
import { inPlainView } from './sight';

/** What the art lends to the presence. */
export interface PresenceStage {
  readonly footprints: Footprints;
  /** The watcher's body; hidden until it is placed. */
  readonly watcher: Watcher;
  /** The security monitor on the control desk. */
  readonly monitor: {
    readonly watched: boolean;
    /** Where one would stand to be on its next picture. */
    readonly stage: { readonly x: number; readonly z: number };
    /** Which way to look to face that camera. */
    readonly facing: number;
    next(): void;
  };
  /** A room's lamps stumble and recover. False if they are off. */
  falter(zone: ZoneId, seconds: number): boolean;
}

export interface Watcher {
  show(at: Vector3, facing: number): void;
  hide(): void;
  readonly visible: boolean;
}

interface PresenceSources {
  readonly camera: Camera;
  readonly audio: AudioManager;
  readonly doors: DoorRegistry;
  readonly stage: PresenceStage;
  /** Feet of the player. */
  readonly feet: () => Vector3;
  readonly act: () => 0 | 1 | 2;
  /** False in menus, documents and hiding places. */
  readonly inPlay: () => boolean;
  /** Makes the duty telephone ring; false when it cannot. */
  readonly ring?: () => boolean;
  /** 0 when nothing hunts the player, 1 when it has them. */
  readonly danger: () => number;
}

/** Places where somebody might stand and look: x, z and height above snow. */
const WATCH_POSTS: ReadonlyArray<readonly [x: number, z: number, y?: number]> = [
  [-44, 21],
  [-58, -20],
  [-33, -17],
  [-9.2, 13, 6.12],
  [8.8, 26, 6.12],
  [56, 14],
  [36.4, 9.4],
  [59.4, -12],
  [16, -21],
  [18.2, 25],
  [-14, -20],
  [30, -29],
];

/** Doors that nobody else may touch: they gate the story. */
const LEAVE_ALONE = /compound-gate|tunnel|shortcut/;

/** One sound after another at places of their own. */
interface Beat {
  readonly at: number;
  readonly run: () => void;
}

export class StationPresence {
  readonly director: PresenceDirector;
  private clock = 0;
  private beats: Beat[] = [];
  private readonly ahead = new Vector3();
  private seenFor = 0;
  /** Seconds left of standing in front of a camera. */
  private filmed = 0;
  private watcherAt = Vector3.Zero();

  constructor(private readonly sources: PresenceSources) {
    const moment = (
      id: string,
      weight: number,
      tension: number,
      limit: number,
      play: (view: PresenceView) => boolean,
    ): PresenceMoment => ({ id, weight, tension, limit, play });
    this.director = new PresenceDirector([
      moment('steps-above', 3, 0.35, 3, (view) => this.stepsAbove(view)),
      moment('door-shuts', 3, 0.4, 4, () => this.doorShuts()),
      moment('door-ajar', 2, 0.35, 3, () => this.doorAjar()),
      moment('knocks', 2, 0.4, 2, (view) => this.knocks(view)),
      moment('lights-falter', 2, 0.25, 4, (view) => this.lightsFalter(view)),
      moment('watcher', 4, 0.45, 4, (view) => this.watch(view)),
      moment('on-camera', 9, 0.4, 3, () => this.onCamera()),
      moment('telephone', 5, 0.3, 3, (view) => this.telephone(view)),
      moment('steps-behind', 1.5, 0.45, 2, (view) => this.stepsBehind(view)),
    ]);
  }

  update(seconds: number): void {
    this.clock += seconds;
    const due = this.beats.filter((b) => b.at <= this.clock);
    if (due.length > 0) {
      this.beats = this.beats.filter((b) => b.at > this.clock);
      for (const beat of due) beat.run();
    }
    this.sources.camera.getDirectionToRef(Vector3.Forward(), this.ahead);
    this.followWatcher(seconds);
    const danger = this.sources.danger();
    if (danger > 0) this.director.strain(danger);
    this.director.update(seconds, this.view(), this.sources.inPlay() && danger === 0);
  }

  /** Plays one by name; for development and tests. */
  force(id: string): boolean {
    return this.director.force(id, this.view());
  }

  /** Where the watcher last stood. */
  get watcherPlace(): { x: number; y: number; z: number } {
    const { x, y, z } = this.watcherAt;
    return { x, y, z };
  }

  reset(): void {
    this.director.reset();
    this.beats = [];
    this.sources.stage.watcher.hide();
    this.filmed = 0;
    this.sources.stage.footprints.clear();
  }

  private view(): PresenceView {
    const { x, y, z } = this.sources.feet();
    const act = this.sources.act();
    return { x, y, z, room: zoneAt(x, y + 0.5, z), act };
  }

  // ----- What may happen -----------------------------------------------------

  /** Slow steps cross the upper floor, and stop above the player. */
  private stepsAbove({ x, y, z }: PresenceView): boolean {
    if (y > 1.5 || x < -10 || x > 10 || z < 12 || z > 27) return false;
    const from = x > 0 ? x - 7 : x + 7;
    const steps = 9;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const px = Math.min(9, Math.max(-9, from + (x - from) * t));
      this.step(i * 0.74 + 0.05 * Math.sin(i * 2.1), px, 3.6, z + 0.6, 0.55, 0.62);
    }
    // Then nothing. Then one more.
    this.step(steps * 0.74 + 3.4, x, 3.6, z + 0.3, 0.6, 0.58);
    return true;
  }

  /** Heard through the whole building, never right beside the player. */
  private telephone({ x, y, z }: PresenceView): boolean {
    if (y > 6 || x < -10 || x > 10 || z < 12 || z > 27) return false;
    if (y < 2 && Math.hypot(x - 3, z - 17.3) < 3) return false;
    return this.sources.ring?.() ?? false;
  }

  /** The same steps, close, and gone when the player turns round. */
  private stepsBehind({ room }: PresenceView): boolean {
    if (room !== undefined) return false;
    const back = this.ahead.scale(-1);
    for (let i = 0; i < 5; i++) {
      this.after(i * 0.58, () => {
        const { x, y, z } = this.sources.camera.globalPosition;
        const away = 6.5 - i * 0.55;
        this.sound('footstep_snow', x + back.x * away, y - 1.5, z + back.z * away, 0.75, 0.8);
      });
    }
    return true;
  }

  private doorShuts(): boolean {
    const door = this.unwatched((d) => d.isOpen);
    if (door === undefined) return false;
    door.interact();
    return true;
  }

  private doorAjar(): boolean {
    const door = this.unwatched((d) => d.doorState.physical === 'closed' && !d.isLocked);
    if (door === undefined) return false;
    // By hand, a little at a time.
    for (let i = 0; i < 8; i++) this.after(i * 0.16, () => door.pull(0.05));
    this.after(1.4, () => door.letGo());
    return true;
  }

  /** From under the hatch in the generator hall, or behind the basement wall. */
  private knocks({ x, z }: PresenceView): boolean {
    const places: ReadonlyArray<readonly [number, number, number]> = [
      [47, -0.6, 0.9],
      [-4, -1.2, 13.5],
    ];
    const near = places.find(([px, , pz]) => Math.hypot(px - x, pz - z) < 9);
    if (near === undefined) return false;
    const [px, py, pz] = near;
    for (const [i, t] of [0, 1.05, 2.1, 6.2].entries()) {
      this.after(t, () => this.sound('landing_thud', px, py, pz, i === 3 ? 1 : 0.85, 0.52));
      this.after(t + 0.02, () => this.sound('gate_shut', px, py, pz, 0.22, 0.5));
    }
    return true;
  }

  private lightsFalter({ room }: PresenceView): boolean {
    return room !== undefined && this.sources.stage.falter(room as ZoneId, 2.6);
  }

  /** Somebody stands far off and looks this way. */
  private watch({ x, z, room }: PresenceView): boolean {
    const { watcher } = this.sources.stage;
    if (room !== undefined || watcher.visible) return false;
    const eye = this.sources.camera.globalPosition;
    const posts = WATCH_POSTS.filter(([px, pz]) => {
      const [dx, dz] = [px - x, pz - z];
      const far = Math.hypot(dx, dz);
      if (far < 22 || far > 46) return false;
      // Just outside the view, where a glance will find it.
      const facing = (dx * this.ahead.x + dz * this.ahead.z) / far;
      if (facing >= 0.45 || facing <= -0.6) return false;
      return inPlainView([x, z], [px, pz], FOOTPRINTS);
    });
    const post = posts[Math.floor(Math.random() * posts.length)];
    if (post === undefined) return false;
    const [px, pz, height] = post;
    this.watcherAt.set(px, height ?? groundHeight(px, pz) - 0.03, pz);
    this.seenFor = 0;
    watcher.show(this.watcherAt, Math.atan2(eye.x - px, eye.z - pz));
    return true;
  }

  /** The next picture on the monitor has somebody in it, looking up. */
  private onCamera(): boolean {
    const { monitor, watcher } = this.sources.stage;
    if (!monitor.watched || watcher.visible) return false;
    const { x, z } = monitor.stage;
    this.watcherAt.set(x, groundHeight(x, z) - 0.03, z);
    this.filmed = 8.5;
    monitor.next();
    watcher.show(this.watcherAt, monitor.facing);
    return true;
  }

  /** It leaves when nobody looks, and never lets anyone come close. */
  private followWatcher(seconds: number): void {
    const { watcher } = this.sources.stage;
    if (!watcher.visible) return;
    if (this.filmed > 0) {
      this.filmed -= seconds;
      if (this.filmed > 0) return;
      watcher.hide();
      this.leaveTracks(0.8);
      return;
    }
    const eye = this.sources.camera.globalPosition;
    const to = this.watcherAt.subtract(eye);
    const far = to.length();
    const facing = Vector3.Dot(to, this.ahead) / Math.max(0.01, far);
    if (facing > 0.93) {
      if (this.seenFor === 0) {
        const { x, y, z } = this.watcherAt;
        this.sound('threat_distortion', x, y + 1.5, z, 0.35, 0.7, 14);
      }
      this.seenFor += seconds;
      this.director.strain(0.6);
    }
    const lookedAway = this.seenFor > 0.5 && facing < 0.62;
    if (!lookedAway && far > 15 && far < 60) return;
    watcher.hide();
    this.seenFor = 0;
    // Its tracks stay: they lead away from the station, and stop.
    if (this.watcherAt.y > 4) return;
    this.leaveTracks(Math.atan2(this.watcherAt.x - eye.x, this.watcherAt.z - eye.z) + 0.4);
  }

  private leaveTracks(yaw: number): void {
    const { footprints } = this.sources.stage;
    for (let i = 0; i < 11; i++) {
      footprints.press(
        this.watcherAt.x + Math.sin(yaw) * 0.95 * i,
        this.watcherAt.z + Math.cos(yaw) * 0.95 * i,
        yaw,
        1,
      );
    }
  }

  // ----- Means ---------------------------------------------------------------

  /** A door the player has used, near enough to hear but out of sight. */
  private unwatched(suits: (door: DoorController) => boolean): DoorController | undefined {
    const eye = this.sources.camera.globalPosition;
    const doors = this.sources.doors.getAll().filter((door) => {
      if (LEAVE_ALONE.test(door.id) || !suits(door)) return false;
      const at = door.motion.meshes[0]?.getAbsolutePosition();
      if (at === undefined) return false;
      const to = at.subtract(eye);
      const far = to.length();
      return far > 6 && far < 22 && Vector3.Dot(to, this.ahead) / far < 0.5;
    });
    return doors[Math.floor(Math.random() * doors.length)];
  }

  private after(seconds: number, run: () => void): void {
    this.beats.push({ at: this.clock + seconds, run });
  }

  private step(wait: number, x: number, y: number, z: number, volume: number, rate: number): void {
    this.after(wait, () => this.sound('footstep_wood', x, y, z, volume, rate));
  }

  private sound(
    clip: AudioClipId,
    x: number,
    y: number,
    z: number,
    volume: number,
    rate: number,
    refDistance = 3.5,
  ): void {
    this.sources.audio.playSpatial(
      clip,
      'threat',
      { x, y, z },
      {
        volume,
        rate,
        refDistance,
        maxDistance: 60,
      },
    );
  }
}
