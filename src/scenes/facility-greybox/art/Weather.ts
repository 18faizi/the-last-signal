import { Scene } from '@babylonjs/core/scene';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Sky } from './Sky';
import type { Snowfall } from './Snowfall';
import type { SnowStreams } from './SnowStreams';
import { snowNoise } from './Terrain';

/** How bad the night is as the story goes on: arrival, power, signal. */
const STORM = [0.08, 0.38, 1] as const;
/** Seconds for the weather to turn most of the way. */
const TURN = 45;

/** One storm for everything that shows it: snow, haze, moonlight and wind. */
export class Weather {
  private level: number = STORM[0];
  private target: number = STORM[0];
  private gusts = 0;
  private forced: number | null = null;
  private readonly moonlight: number;

  constructor(
    private readonly scene: Scene,
    private readonly sky: Sky,
    private readonly snow: Snowfall,
    private readonly streams: SnowStreams,
    private readonly moon: DirectionalLight,
  ) {
    this.moonlight = moon.intensity;
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogColor = new Color3(0.19, 0.235, 0.305);
    this.update(0, 0);
  }

  /** 0 a still night, 1 a blizzard; gusts come and go around it. */
  get strength(): number {
    return this.gusts;
  }

  set act(act: 0 | 1 | 2) {
    this.target = this.forced ?? STORM[act];
  }

  /** Straight to the weather of the present act, after loading a save. */
  settle(): void {
    this.level = this.target;
  }

  /** Holds one level; for looking at it during development. */
  force(level: number): void {
    this.forced = level;
    this.level = level;
  }

  update(seconds: number, now: number): void {
    this.level += (this.target - this.level) * Math.min(1, seconds / TURN);
    const gust = snowNoise(now * 0.11, 3) * 0.65 + snowNoise(now * 0.37, 9) * 0.35;
    this.gusts = Math.min(1, this.level * (0.62 + 0.76 * gust));
    this.scene.fogDensity = 0.0012 + 0.021 * this.gusts ** 1.5;
    this.moon.intensity = this.moonlight * (1 - 0.5 * this.level);
    this.sky.haze = this.level ** 0.8 * 0.985;
    this.snow.storm = this.gusts;
    this.streams.update(seconds, this.gusts);
  }
}
