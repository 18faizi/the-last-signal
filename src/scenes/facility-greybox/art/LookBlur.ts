import type { Camera } from '@babylonjs/core/Cameras/camera';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import type { Scene } from '@babylonjs/core/scene';

const NAME = 'lookBlur';

ShaderStore.ShadersStore[`${NAME}FragmentShader`] = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform mat4 before;
uniform vec2 lens;
uniform float shutter;
uniform vec2 dots;
void main(void) {
  vec4 here = texture2D(textureSampler, vUV);
  vec3 ray = vec3((vUV * 2.0 - 1.0) * lens, 1.0);
  vec3 was = mat3(before) * ray;
  vec2 from = (was.xy / max(was.z, 0.2)) / lens * 0.5 + 0.5;
  vec2 smear = (vUV - from) * shutter;
  float far = length(smear * dots);
  if (far < 0.75) {
    // Standing still the picture is crisped a little instead, but never past
    // what lies around it: a flake keeps no dark ring.
    vec2 d = 1.0 / dots;
    vec3 n = texture2D(textureSampler, vUV + vec2(0.0, d.y)).rgb;
    vec3 s = texture2D(textureSampler, vUV - vec2(0.0, d.y)).rgb;
    vec3 e = texture2D(textureSampler, vUV + vec2(d.x, 0.0)).rgb;
    vec3 w = texture2D(textureSampler, vUV - vec2(d.x, 0.0)).rgb;
    vec3 low = min(here.rgb, min(min(n, s), min(e, w)));
    vec3 high = max(here.rgb, max(max(n, s), max(e, w)));
    vec3 crisp = here.rgb + (here.rgb * 4.0 - n - s - e - w) * 0.16;
    gl_FragColor = vec4(clamp(crisp, low, high), here.a);
    return;
  }
  smear *= min(1.0, 42.0 / far);
  // Every dot starts at another place along the smear, which hides the steps.
  float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    float t = (float(i) + start) / 9.0 - 0.5;
    sum += texture2D(textureSampler, clamp(vUV + smear * t, 0.001, 0.999)).rgb;
  }
  gl_FragColor = vec4(sum / 9.0, here.a);
}`;

/** How long the shutter stays open, whatever the frame rate. */
const EXPOSURE = 1 / 70;

/**
 * The smear of a quick turn of the head. Turning moves everything alike, near
 * or far, so it needs neither depth nor a second drawing of the scene.
 */
export class LookBlur {
  private readonly pass: PostProcess;
  private readonly before = new Matrix();
  private readonly now = new Matrix();
  private readonly change = new Matrix();
  private fresh = true;
  private open = 0;
  enabled = true;

  constructor(
    private readonly scene: Scene,
    private readonly camera: Camera,
  ) {
    const pass = new PostProcess(NAME, NAME, {
      uniforms: ['before', 'lens', 'shutter', 'dots'],
      size: 1,
      camera,
      engine: scene.getEngine(),
      samplingMode: 2,
    });
    pass.onApplyObservable.add((effect) => {
      const tall = Math.tan(camera.fov / 2);
      const wide = tall * scene.getEngine().getAspectRatio(camera);
      effect.setMatrix('before', this.change);
      effect.setFloat2('lens', wide, tall);
      effect.setFloat('shutter', this.open);
      effect.setFloat2('dots', pass.width, pass.height);
    });
    this.pass = pass;
  }

  /** Once per frame, when the camera stands as it will be drawn. */
  update(seconds: number): void {
    const { before, now, change } = this;
    now.copyFrom(this.camera.getViewMatrix(true)).setTranslationFromFloats(0, 0, 0);
    if (this.fresh) before.copyFrom(now);
    this.fresh = false;
    // From this frame's view, back to the world, into the last frame's view.
    now.transposeToRef(change);
    change.multiplyToRef(before, change);
    const turn = Math.acos(Math.min(1, Math.max(-1, change.m[10] ?? 1)));
    // A jump to another place is a cut, not a movement.
    this.open = this.enabled && turn < 0.5 && seconds > 0 ? Math.min(0.9, EXPOSURE / seconds) : 0;
    before.copyFrom(now);
  }

  dispose(): void {
    this.pass.dispose(this.camera);
  }
}
