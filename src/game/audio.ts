import type { GameSettings } from './types';

export class ArrakisAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private dialogueGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private thopterGain: GainNode | null = null;
  private thopterOsc: OscillatorNode | null = null;
  private wormGain: GainNode | null = null;
  private wormOsc: OscillatorNode | null = null;
  private combatPulseTimer = 0;
  private ambientStarted = false;
  private settings: GameSettings;

  constructor(initialSettings: GameSettings) {
    this.settings = { ...initialSettings };
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const m = this.settings.masterVolume / 100;
    if (this.masterGain) this.masterGain.gain.setTargetAtTime(m, now, 0.08);
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(this.settings.musicVolume / 100, now, 0.08);
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume / 100, now, 0.08);
    if (this.dialogueGain) this.dialogueGain.gain.setTargetAtTime(this.settings.dialogueVolume / 100, now, 0.08);
  }

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.dialogueGain = this.ctx.createGain();

        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.dialogueGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.updateSettings(this.settings);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.ambientStarted) {
        this.startAmbientBeds();
        this.ambientStarted = true;
      }
    } catch {
      // Audio unavailable
    }
  }

  private startAmbientBeds(): void {
    if (!this.ctx || !this.musicGain || !this.sfxGain) return;

    // Continuous filtered desert wind noise buffer
    const bufferSize = this.ctx.sampleRate * 3;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      data[i] = lastOut * 2.2;
    }

    const windSource = this.ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 1.6;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.08;

    windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    windSource.start();

    // Subtle atmospheric D2 / A2 fifth desert harmonic drone (original synth composition)
    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'triangle';
    this.droneOsc1.frequency.value = 73.42; // D2

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'sine';
    this.droneOsc2.frequency.value = 110.0; // A2

    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 260;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.09;

    this.droneOsc1.connect(droneFilter);
    this.droneOsc2.connect(droneFilter);
    droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.musicGain);
    this.droneOsc1.start();
    this.droneOsc2.start();

    // Ornithopter continuous hum modulated by LFO
    this.thopterOsc = this.ctx.createOscillator();
    this.thopterOsc.type = 'sawtooth';
    this.thopterOsc.frequency.value = 48;

    const thopterFilter = this.ctx.createBiquadFilter();
    thopterFilter.type = 'lowpass';
    thopterFilter.frequency.value = 180;

    this.thopterGain = this.ctx.createGain();
    this.thopterGain.gain.value = 0;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 16;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.04;
    lfo.connect(lfoGain);
    lfoGain.connect(this.thopterGain.gain);
    lfo.start();

    this.thopterOsc.connect(thopterFilter);
    thopterFilter.connect(this.thopterGain);
    this.thopterGain.connect(this.sfxGain);
    this.thopterOsc.start();

    // Sandworm seismic bed
    this.wormOsc = this.ctx.createOscillator();
    this.wormOsc.type = 'sawtooth';
    this.wormOsc.frequency.value = 34;

    const wormFilter = this.ctx.createBiquadFilter();
    wormFilter.type = 'lowpass';
    wormFilter.frequency.value = 95;

    this.wormGain = this.ctx.createGain();
    this.wormGain.gain.value = 0;

    this.wormOsc.connect(wormFilter);
    wormFilter.connect(this.wormGain);
    this.wormGain.connect(this.sfxGain);
    this.wormOsc.start();
  }

  public updateAtmosphere(
    delta: number,
    stormIntensity: number,
    wormThreat: number,
    isThopter: boolean,
    thopterSpeed: number,
    inCombat: boolean,
    isPlaying: boolean,
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (this.windGain && this.windFilter) {
      const targetWind = isPlaying ? 0.07 + stormIntensity * 0.28 : 0.05;
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.25);
      this.windFilter.frequency.setTargetAtTime(280 + stormIntensity * 520 + Math.sin(now * 0.3) * 60, now, 0.3);
    }

    if (this.droneGain && this.droneOsc2) {
      const targetDrone = isPlaying ? 0.07 + (inCombat ? 0.05 : 0) : 0.1;
      this.droneGain.gain.setTargetAtTime(targetDrone, now, 0.4);
      // Slight haunting swell over time
      this.droneOsc2.frequency.setTargetAtTime(inCombat ? 103.83 : 110 + Math.sin(now * 0.12) * 1.4, now, 0.5);
    }

    if (this.thopterGain && this.thopterOsc) {
      const targetThopter = isPlaying && isThopter ? 0.08 + Math.min(0.1, thopterSpeed * 0.002) : 0;
      this.thopterGain.gain.setTargetAtTime(targetThopter, now, 0.12);
      this.thopterOsc.frequency.setTargetAtTime(42 + thopterSpeed * 0.55, now, 0.15);
    }

    if (this.wormGain && this.wormOsc) {
      const wormLevel = isPlaying ? (wormThreat / 100) * 0.24 : 0;
      this.wormGain.gain.setTargetAtTime(wormLevel, now, 0.2);
      this.wormOsc.frequency.setTargetAtTime(28 + (wormThreat / 100) * 20, now, 0.2);
    }

    if (isPlaying && inCombat) {
      this.combatPulseTimer -= delta;
      if (this.combatPulseTimer <= 0) {
        this.combatPulseTimer = 0.62;
        this.playCombatDrum();
      }
    } else {
      this.combatPulseTimer = 0;
    }
  }

  private playCombatDrum(): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playSfx(kind: 'click' | 'slash' | 'hit' | 'block' | 'dodge' | 'jump' | 'step' | 'collect' | 'worm_roar' | 'chapter' | 'dialogue' | 'hurt'): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.dialogueGain) return;
    const now = this.ctx.currentTime;

    if (kind === 'click') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.06);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (kind === 'slash') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (kind === 'hit') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.12);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (kind === 'hurt') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.18);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (kind === 'block') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.15);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (kind === 'dodge' || kind === 'jump') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'jump' ? 140 : 280, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'jump' ? 290 : 90, now + 0.12);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (kind === 'step') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(90 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.05);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.07);
    } else if (kind === 'collect') {
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        gain.gain.setValueAtTime(0.14, now + i * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.25);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.26);
      });
    } else if (kind === 'worm_roar') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(68, now);
      osc.frequency.exponentialRampToValueAtTime(24, now + 1.3);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 1.55);
    } else if (kind === 'chapter') {
      [146.83, 220, 293.66].forEach((freq, i) => {
        if (!this.ctx || !this.musicGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.14, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 1.1);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 1.2);
      });
    } else if (kind === 'dialogue') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240 + Math.random() * 60, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.06);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(this.dialogueGain);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.ambientStarted = false;
  }
}
