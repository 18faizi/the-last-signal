import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  AVAILABLE,
  type InteractionAvailability,
  type InteractionPromptSpec,
  type InteractionResult,
  type InteractionTarget,
} from '../../../game/interaction/InteractionTarget';
import type { AudioManager } from '../../../systems/audio/AudioManager';
import type { AudioClipId } from '../../../systems/audio/types';

/** The telephone as the art supplies it. */
export interface TelephoneModel {
  /** Invisible box the player aims at. */
  readonly reach: AbstractMesh;
  readonly handset: TransformNode;
  /** A coil 0.25 m long along its own +Y. */
  readonly cord: TransformNode;
  /** Where the cord leaves the body, in the world. */
  readonly socket: Vector3;
}

interface PhoneSources {
  readonly model: TelephoneModel;
  readonly camera: Camera;
  readonly audio: Pick<AudioManager, 'play' | 'playSpatial' | 'stop'>;
  readonly say: (words: string, seconds: number) => void;
}

interface Beat {
  readonly at: number;
  readonly run: () => void;
}

const RINGS = 8;
const RING_EVERY = 3.4;
/** The cord reaches this far. */
const CORD_REACH = 2.1;
/** Held at the ear: right, up and ahead of the eyes. */
const AT_EAR = new Vector3(0.21, -0.075, 0.27);
const EAR_TILT = Quaternion.FromEulerAngles(0.35, 1.25, 1.2);

/** Three knocks sound on the floor above once the last caller has knocked. */
const UPSTAIRS = new Vector3(3, 3.7, 20);

/**
 * The telephone on the duty desk. It can be lifted at any time; now and then
 * it rings, and whoever calls has something different to let the player hear.
 */
export class DutyPhone implements InteractionTarget {
  readonly id = 'fg-duty-phone';
  readonly kind = 'immediate' as const;
  readonly maxDistance = 1.9;
  readonly meshes: readonly AbstractMesh[];
  private readonly home: Vector3;
  private readonly homeTurn: Quaternion;
  private clock = 0;
  private beats: Beat[] = [];
  private ringsLeft = 0;
  private nextRing = 0;
  private lifted = false;
  /** 0 on its rest, 1 at the ear. */
  private raised = 0;
  private answered = 0;
  private idleLifts = 0;

  constructor(private readonly sources: PhoneSources) {
    const { reach, handset } = sources.model;
    this.meshes = [reach];
    this.home = handset.position.clone();
    this.homeTurn = handset.rotationQuaternion?.clone() ?? Quaternion.Identity();
    handset.rotationQuaternion = this.homeTurn.clone();
    this.layCord();
  }

  get ringing(): boolean {
    return this.ringsLeft > 0;
  }

  get offHook(): boolean {
    return this.lifted;
  }

  /** Somebody calls. False when the line is in use. */
  ring(): boolean {
    if (this.lifted || this.ringing) return false;
    this.ringsLeft = RINGS;
    this.nextRing = this.clock;
    return true;
  }

  getPrompt(): InteractionPromptSpec {
    return { verb: this.lifted ? 'HANG UP' : this.ringing ? 'ANSWER' : 'LIFT', label: 'TELEPHONE' };
  }

  getAvailability(): InteractionAvailability {
    return AVAILABLE;
  }

  interact(): InteractionResult {
    if (this.lifted) this.hangUp();
    else this.lift();
    return { status: 'completed' };
  }

  update(seconds: number): void {
    this.clock += seconds;
    if (this.ringing && this.clock >= this.nextRing) {
      this.ringsLeft -= 1;
      this.nextRing = this.clock + RING_EVERY;
      this.sound('phone_ring', 0.9, 1, 5);
    }
    const due = this.beats.filter((b) => b.at <= this.clock);
    if (due.length > 0) {
      this.beats = this.beats.filter((b) => b.at > this.clock);
      for (const beat of due) beat.run();
    }
    if (this.lifted) {
      const far = Vector3.Distance(this.sources.camera.globalPosition, this.sources.model.socket);
      if (far > CORD_REACH) this.hangUp();
    }
    this.move(seconds);
  }

  reset(): void {
    if (this.lifted) this.hangUp();
    this.beats = [];
    this.ringsLeft = 0;
    this.answered = 0;
    this.idleLifts = 0;
  }

  // ----- The call ------------------------------------------------------------

  private lift(): void {
    const called = this.ringing;
    this.ringsLeft = 0;
    this.lifted = true;
    this.sources.audio.stop('phone_ring');
    this.sound('torch_click', 0.6, 0.8);
    this.sources.audio.play('phone_line', 'sfx', { loop: true, volume: 0.3 });
    if (!called) {
      this.idleLifts += 1;
      this.after(1.4, () => this.sources.say('No dial tone. Only the line, humming.', 4));
      // Listen for long enough, more than once.
      if (this.idleLifts > 1) this.after(11, () => this.atEar('phone_breath', 0.35));
      return;
    }
    this.answered += 1;
    if (this.answered === 1) this.breathing();
    else if (this.answered === 2) this.yourSteps();
    else this.knocking();
  }

  private breathing(): void {
    this.after(1.2, () => {
      this.atEar('phone_breath', 0.8);
      this.sources.say('(Breathing.)', 3.5);
    });
    this.after(5.6, () => this.atEar('phone_breath', 1));
    this.after(10.4, () => this.goDead());
  }

  /** What the microphone at the gate heard when the player arrived. */
  private yourSteps(): void {
    this.after(1, () => this.sources.say('(A gate swings open. Footsteps in snow.)', 4.5));
    this.after(1, () => this.atEar('gate_open', 0.5));
    for (let i = 0; i < 9; i++) {
      this.after(2.6 + i * 0.56, () => this.atEar('footstep_snow', 0.7));
    }
    // One pair stops. The other takes two more steps.
    this.after(8.4, () => this.atEar('footstep_snow', 0.9, 0.74));
    this.after(9.3, () => this.atEar('footstep_snow', 1, 0.7));
    this.after(9.6, () => this.sources.say('(One pair stops. The other does not.)', 4.5));
    this.after(13.5, () => this.goDead());
  }

  private knocking(): void {
    for (const t of [1.4, 2.3, 3.2]) this.after(t, () => this.atEar('landing_thud', 0.8, 0.8));
    this.after(1.4, () => this.sources.say('(Three knocks.)', 3));
    this.after(6.4, () => this.goDead());
    // Then the same again, and not on the telephone.
    for (const t of [8.2, 9.1, 10]) {
      this.after(t, () => {
        this.sources.audio.playSpatial('landing_thud', 'threat', UPSTAIRS, {
          volume: 1,
          rate: 0.55,
          refDistance: 5,
          maxDistance: 60,
        });
      });
    }
    this.after(8.4, () => this.sources.say('(Three knocks, upstairs.)', 4));
  }

  private goDead(): void {
    this.sources.audio.stop('phone_line');
    this.atEar('torch_click', 0.8, 0.7);
    this.sources.say('(The line goes dead.)', 3);
  }

  private hangUp(): void {
    this.lifted = false;
    this.sources.audio.stop('phone_line');
    this.sources.audio.stop('phone_breath');
    // What was still to come from the line does not; what comes from upstairs does.
    this.beats = this.answered >= 3 ? this.beats.filter((b) => b.at > this.clock + 1.5) : [];
    this.sound('drawer_shut', 0.3, 1.7);
  }

  // ----- Means ---------------------------------------------------------------

  private after(seconds: number, run: () => void): void {
    this.beats.push({ at: this.clock + seconds, run });
  }

  private atEar(clip: AudioClipId, volume: number, rate = 1): void {
    if (this.lifted) this.sources.audio.play(clip, 'sfx', { volume, rate });
  }

  private sound(clip: AudioClipId, volume: number, rate = 1, refDistance = 1.5): void {
    this.sources.audio.playSpatial(clip, 'sfx', this.sources.model.socket, {
      volume,
      rate,
      refDistance,
      maxDistance: 60,
    });
  }

  private move(seconds: number): void {
    const { model, camera } = this.sources;
    const goal = this.lifted ? 1 : 0;
    if (this.raised === goal && !this.lifted && !this.ringing) return;
    this.raised +=
      Math.sign(goal - this.raised) * Math.min(Math.abs(goal - this.raised), seconds * 2.6);
    const t = this.raised * this.raised * (3 - 2 * this.raised);
    const { handset } = model;
    const parent = handset.parent as TransformNode | null;
    const ear = Vector3.TransformCoordinates(AT_EAR, camera.getWorldMatrix());
    const held = camera.absoluteRotation.multiply(EAR_TILT);
    if (parent !== null) {
      parent.computeWorldMatrix(true);
      Vector3.TransformCoordinatesToRef(ear, parent.getWorldMatrix().clone().invert(), ear);
      Quaternion.Inverse(parent.absoluteRotationQuaternion).multiplyToRef(held, held);
    }
    Vector3.LerpToRef(this.home, ear, t, handset.position);
    handset.position.y += 0.12 * Math.sin(Math.PI * t);
    const turn = handset.rotationQuaternion ?? new Quaternion();
    Quaternion.SlerpToRef(this.homeTurn, held, t, turn);
    // The bell shakes it on its rest.
    const since = this.clock - (this.nextRing - RING_EVERY);
    if (t === 0 && this.ringing && since < 1.2) {
      handset.position.y += 0.0012 * Math.abs(Math.sin(this.clock * 140));
    }
    handset.rotationQuaternion = turn;
    this.layCord();
  }

  /** Stretches the coil from the body to the mouthpiece. */
  private layCord(): void {
    const { handset, cord, socket } = this.sources.model;
    handset.computeWorldMatrix(true);
    const end = Vector3.TransformCoordinates(
      new Vector3(-0.098, -0.03, 0),
      handset.getWorldMatrix(),
    );
    const parent = cord.parent as TransformNode | null;
    const from = socket.clone();
    if (parent !== null) {
      const into = parent.getWorldMatrix().clone().invert();
      Vector3.TransformCoordinatesToRef(from, into, from);
      Vector3.TransformCoordinatesToRef(end, into, end);
    }
    const along = end.subtract(from);
    const length = along.length();
    cord.position.copyFrom(from);
    cord.scaling.set(1, Math.max(0.3, length / 0.25), 1);
    const turn = cord.rotationQuaternion ?? new Quaternion();
    Quaternion.FromUnitVectorsToRef(Vector3.Up(), along.scaleInPlace(1 / length), turn);
    cord.rotationQuaternion = turn;
  }
}
