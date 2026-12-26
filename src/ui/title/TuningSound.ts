/**
 * What is heard between two stations: hiss, and the whistle of a carrier that
 * is not quite tuned in. Silent until the browser allows sound.
 */
export class TuningSound {
  private context: AudioContext | null = null;
  private hiss: GainNode | null = null;
  private whistle: GainNode | null = null;
  private tone: OscillatorNode | null = null;

  constructor(private readonly volume: () => number) {}

  /** Call from a click or key press. */
  start(): void {
    if (this.context !== null || typeof AudioContext === 'undefined') return;
    const context = (this.context = new AudioContext());
    void context.resume().catch(() => {});
    const length = context.sampleRate * 2;
    const noise = context.createBuffer(1, length, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1900;
    band.Q.value = 0.55;
    const hiss = (this.hiss = context.createGain());
    hiss.gain.value = 0;
    source.connect(band).connect(hiss).connect(context.destination);
    source.start();
    const tone = (this.tone = context.createOscillator());
    const whistle = (this.whistle = context.createGain());
    whistle.gain.value = 0;
    tone.connect(whistle).connect(context.destination);
    tone.start();
  }

  update(signal: number, speed: number): void {
    const { context, hiss, whistle, tone } = this;
    if (context === null || hiss === null || whistle === null || tone === null) return;
    const level = this.volume();
    const moving = Math.min(1, speed * 3);
    const now = context.currentTime;
    hiss.gain.setTargetAtTime(level * (0.006 + 0.11 * (1 - signal) * (0.3 + moving)), now, 0.03);
    const near = signal > 0.02 && signal < 0.97 ? signal : 0;
    whistle.gain.setTargetAtTime(level * 0.02 * near * moving, now, 0.03);
    tone.frequency.setTargetAtTime(160 + 2300 * (1 - signal), now, 0.02);
  }

  dispose(): void {
    void this.context?.close().catch(() => {});
    this.context = null;
  }
}
