import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

const FROM = new Vector3(-14.6, 1.7, -14.5);
const AT = new Vector3(-3.2, 3.6, 14);
const FOV = 0.94;

/**
 * Behind the start screen: the station at night from inside the fence. The
 * player's own camera is borrowed, as snow, culling and sound follow it.
 */
export class TitleCamera {
  /** Set while the start screen is up. */
  active = false;
  private readonly fov: number;
  private clock = 0;
  private wasActive = false;
  private readonly from = FROM.clone();
  private readonly at = AT.clone();

  constructor(
    scene: Scene,
    private readonly camera: UniversalCamera,
    still: () => boolean,
  ) {
    this.fov = camera.fov;
    // Added after the player's own controller, so this has the last word.
    scene.onBeforeRenderObservable.add(() => {
      if (!this.active) {
        if (this.wasActive) camera.fov = this.fov;
        this.wasActive = false;
        return;
      }
      this.wasActive = true;
      this.clock += Math.min(0.05, scene.getEngine().getDeltaTime() / 1000);
      this.place(still() ? 0 : this.clock);
    });
  }

  /** A slow drift, as if someone stood there breathing and looking. */
  place(t: number): void {
    const { camera, from, at } = this;
    from.copyFrom(FROM);
    from.x += Math.sin(t * 0.045) * 1.5;
    from.y += Math.sin(t * 0.11) * 0.035;
    from.z += (1 - Math.cos(t * 0.038)) * 0.9;
    at.copyFrom(AT);
    at.x += Math.sin(t * 0.06 + 1) * 0.35;
    at.y += Math.sin(t * 0.083) * 0.12;
    camera.fov = FOV;
    camera.position.copyFrom(from);
    const [dx, dy, dz] = [at.x - from.x, at.y - from.y, at.z - from.z];
    camera.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0);
  }
}
