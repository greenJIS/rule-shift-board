export type SoundKind = 'step' | 'wall' | 'ruleOn' | 'ruleOff' | 'wrap' | 'win';

export class SoundSynth {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      try {
        this.ctx = new AudioCtor();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  play(kind: SoundKind): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    switch (kind) {
      case 'step':
        this.tone(360, 220, 0.045, 'triangle', 0.08, now);
        break;
      case 'wall':
        this.tone(120, 68, 0.075, 'sawtooth', 0.09, now);
        break;
      case 'wrap':
        this.tone(340, 740, 0.09, 'sine', 0.09, now);
        break;
      case 'ruleOn':
        this.tone(523.25, 659.25, 0.11, 'triangle', 0.1, now);
        this.tone(783.99, 1046.5, 0.14, 'sine', 0.08, now + 0.03);
        break;
      case 'ruleOff':
        this.tone(440, 293.66, 0.12, 'triangle', 0.08, now);
        break;
      case 'win': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          this.tone(freq, freq * 1.02, 0.16, 'triangle', 0.11, now + idx * 0.07);
        });
        break;
      }
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
    startTime: number,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}
