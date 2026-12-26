export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private thrusterOsc: OscillatorNode | null = null;
  private thrusterGain: GainNode | null = null;
  private ambientOscA: OscillatorNode | null = null;
  private ambientOscB: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;

  private soundEnabled = true;
  private musicEnabled = true;
  private unlocked = false;

  public unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.soundEnabled ? 0.45 : 0;
      this.masterGain.connect(this.ctx.destination);

      // Continuous thruster hum
      this.thrusterOsc = this.ctx.createOscillator();
      this.thrusterOsc.type = 'sawtooth';
      this.thrusterOsc.frequency.value = 62;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 210;
      this.thrusterGain = this.ctx.createGain();
      this.thrusterGain.gain.value = 0;
      this.thrusterOsc.connect(filter);
      filter.connect(this.thrusterGain);
      this.thrusterGain.connect(this.masterGain);
      this.thrusterOsc.start();

      // Subtle atmospheric synth pad
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0;
      const padFilter = this.ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 420;
      this.ambientOscA = this.ctx.createOscillator();
      this.ambientOscB = this.ctx.createOscillator();
      this.ambientOscA.type = 'triangle';
      this.ambientOscB.type = 'sine';
      this.ambientOscA.frequency.value = 110;
      this.ambientOscB.frequency.value = 164.81;
      this.ambientOscA.connect(padFilter);
      this.ambientOscB.connect(padFilter);
      padFilter.connect(this.ambientGain);
      this.ambientGain.connect(this.masterGain);
      this.ambientOscA.start();
      this.ambientOscB.start();

      this.unlocked = true;
    } catch {
      // Ignore if audio is blocked
    }
  }

  public setEnabled(sound: boolean, music: boolean) {
    this.soundEnabled = sound;
    this.musicEnabled = music;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(sound ? 0.45 : 0, this.ctx.currentTime, 0.05);
    }
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(sound && music ? 0.09 : 0, this.ctx.currentTime, 0.25);
    }
  }

  public updateContinuous(isPlaying: boolean, speedRatio: number, isBoosting: boolean, progress01: number) {
    if (!this.ctx || !this.thrusterOsc || !this.thrusterGain || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    if (isPlaying && this.soundEnabled) {
      const targetFreq = 58 + speedRatio * 55 + (isBoosting ? 62 : 0);
      const targetGain = 0.08 + speedRatio * 0.07 + (isBoosting ? 0.1 : 0);
      this.thrusterOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
      this.thrusterGain.gain.setTargetAtTime(targetGain, now, 0.08);
      if (this.musicEnabled) {
        this.ambientGain.gain.setTargetAtTime(0.085, now, 0.3);
        this.ambientOscB?.frequency.setTargetAtTime(164.81 + progress01 * 55, now, 0.5);
      } else {
        this.ambientGain.gain.setTargetAtTime(0, now, 0.15);
      }
    } else {
      this.thrusterGain.gain.setTargetAtTime(0, now, 0.12);
      this.ambientGain.gain.setTargetAtTime(this.soundEnabled && this.musicEnabled ? 0.04 : 0, now, 0.2);
    }
  }

  public playNearMiss(combo: number) {
    if (!this.ctx || !this.masterGain || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5, 1174.66];
    const freq = notes[Math.min(notes.length - 1, Math.max(0, combo - 1))];
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.14);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playBoost() {
    if (!this.ctx || !this.masterGain || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.26);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(320, now);
    f.frequency.exponentialRampToValueAtTime(1600, now + 0.28);
    osc.connect(f);
    f.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playHit() {
    if (!this.ctx || !this.masterGain || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playPickup() {
    if (!this.ctx || !this.masterGain || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    [659.25, 880, 1174.66].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      g.gain.setValueAtTime(0.18, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.2);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.22);
    });
  }

  public playZoneChange() {
    if (!this.ctx || !this.masterGain || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    [392, 523.25, 783.99].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      g.gain.setValueAtTime(0.16, now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.45);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.48);
    });
  }

  public playVictory() {
    if (!this.ctx || !this.masterGain || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      g.gain.setValueAtTime(0.24, now + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.85);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.9);
    });
  }

  public dispose() {
    this.ctx?.close().catch(() => {});
  }
}
