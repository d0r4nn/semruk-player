// Procedural Web Audio API DJ Vinyl Scratch Synthesizer
// Zero external audio dependencies — initialized lazily on user gesture.

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

class VinylScratchAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private forwardBuffer: AudioBuffer | null = null;
  private reverseBuffer: AudioBuffer | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private bufferDurationSec = 1.25;
  private activeSource: AudioBufferSourceNode | null = null;
  private scrubGain: GainNode | null = null;
  private highpassFilter: BiquadFilterNode | null = null;
  private lowpassFilter: BiquadFilterNode | null = null;
  private midPeakFilter: BiquadFilterNode | null = null;

  private frictionSource: AudioBufferSourceNode | null = null;
  private frictionFilter: BiquadFilterNode | null = null;
  private frictionGain: GainNode | null = null;

  private isRunning = false;
  private currentDir: 1 | -1 = 1;
  private cursorSec = 0.2;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.forwardBuffer || !this.reverseBuffer || !this.noiseBuffer) {
      this.buildBuffers(this.ctx);
    }
    return this.ctx;
  }

  private buildBuffers(ctx: AudioContext): void {
    const sr = ctx.sampleRate;
    const length = Math.floor(sr * this.bufferDurationSec);
    const fwd = ctx.createBuffer(1, length, sr);
    const rev = ctx.createBuffer(1, length, sr);
    const fwdData = fwd.getChannelData(0);
    const revData = rev.getChannelData(0);

    // Classic scratch-friendly "aaah / fresh" harmonic formant + 120 BPM break ticks
    const stepPeriod = 0.25; // quarter-second rhythmic hits
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < length; i++) {
      const t = i / sr;

      // Rhythmic transient pulse (gives punchy "wikka-wikka" articulation on rapid back-and-forth)
      const beatPhase = (t % stepPeriod) / stepPeriod;
      const hitEnv = Math.exp(-beatPhase * 22);
      const kick = Math.sin(2 * Math.PI * (68 + 90 * Math.exp(-beatPhase * 34)) * t) * hitEnv * 0.42;

      // Vowel-like formant harmonic bed (~132 Hz -> ~168 Hz gentle vocal inflection)
      const f0 = 134 + 28 * Math.sin(2 * Math.PI * 1.6 * t);
      const fFormant1 = 680 + 210 * Math.sin(2 * Math.PI * 2.4 * t);
      const fFormant2 = 1480 + 360 * Math.cos(2 * Math.PI * 1.2 * t);

      let harmonic = 0;
      for (let h = 1; h <= 6; h++) {
        harmonic += Math.sin(2 * Math.PI * f0 * h * t) / (h * 0.9);
      }
      const formantAccent =
        Math.sin(2 * Math.PI * fFormant1 * t) * 0.22 +
        Math.sin(2 * Math.PI * fFormant2 * t) * 0.14;

      // Subtle vinyl dust & snare crispness on beat 2 & 4
      const snarePhase = ((t + stepPeriod * 0.5) % (stepPeriod * 2)) / stepPeriod;
      const snareEnv = snarePhase < 0.3 ? Math.exp(-snarePhase * 26) : 0;
      const noise = (rand() * 2 - 1) * (0.015 + snareEnv * 0.28);

      const sample = clamp(
        (harmonic * 0.28 + formantAccent * 0.42 + kick + noise) * 0.72,
        -0.95,
        0.95,
      );
      fwdData[i] = sample;
      revData[length - 1 - i] = sample;
    }

    this.forwardBuffer = fwd;
    this.reverseBuffer = rev;

    // 1.5s pink-ish friction noise buffer for needle groove hiss
    const noiseLen = Math.floor(sr * 1.5);
    const nBuf = ctx.createBuffer(1, noiseLen, sr);
    const nData = nBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = rand() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      nData[i] = clamp((b0 + b1 + b2 + white * 0.14) * 0.6, -0.9, 0.9);
    }
    this.noiseBuffer = nBuf;
  }

  private triggerNeedleTouch(ctx: AudioContext, masterGain: GainNode, isRelease: boolean): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(isRelease ? 72 : 98, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.055);

    g.gain.setValueAtTime(isRelease ? 0.16 : 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  private spawnTrackSource(
    ctx: AudioContext,
    dir: 1 | -1,
    offsetSec: number,
    playbackRate: number,
  ): void {
    const buffer = dir === 1 ? this.forwardBuffer : this.reverseBuffer;
    if (!buffer || !this.highpassFilter) return;

    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // already stopped
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.setValueAtTime(playbackRate, ctx.currentTime);
    src.connect(this.highpassFilter);

    const safeOffset = ((offsetSec % this.bufferDurationSec) + this.bufferDurationSec) % this.bufferDurationSec;
    src.start(ctx.currentTime, safeOffset);
    this.activeSource = src;
  }

  public startScratch(masterVolume01: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.teardownActiveNodes();

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(clamp(masterVolume01, 0, 1) * 0.85, now);
    master.connect(ctx.destination);
    this.masterGain = master;

    // Warm turntable filter chain
    const hpf = ctx.createBiquadFilter();
    hpf.type = "highpass";
    hpf.frequency.setValueAtTime(260, now);

    const peak = ctx.createBiquadFilter();
    peak.type = "peaking";
    peak.frequency.setValueAtTime(1150, now);
    peak.Q.setValueAtTime(1.1, now);
    peak.gain.setValueAtTime(4.2, now);

    const lpf = ctx.createBiquadFilter();
    lpf.type = "lowpass";
    lpf.frequency.setValueAtTime(3600, now);

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.0, now);

    hpf.connect(peak);
    peak.connect(lpf);
    lpf.connect(sGain);
    sGain.connect(master);

    this.highpassFilter = hpf;
    this.midPeakFilter = peak;
    this.lowpassFilter = lpf;
    this.scrubGain = sGain;

    // Stylus groove friction layer
    const fFilter = ctx.createBiquadFilter();
    fFilter.type = "bandpass";
    fFilter.frequency.setValueAtTime(900, now);
    fFilter.Q.setValueAtTime(3.8, now);

    const fGain = ctx.createGain();
    fGain.gain.setValueAtTime(0.0, now);

    fFilter.connect(fGain);
    fGain.connect(master);

    this.frictionFilter = fFilter;
    this.frictionGain = fGain;

    if (this.noiseBuffer) {
      const fSrc = ctx.createBufferSource();
      fSrc.buffer = this.noiseBuffer;
      fSrc.loop = true;
      fSrc.connect(fFilter);
      fSrc.start(now);
      this.frictionSource = fSrc;
    }

    this.currentDir = 1;
    this.isRunning = true;
    this.spawnTrackSource(ctx, 1, this.cursorSec, 1.0);
    this.triggerNeedleTouch(ctx, master, false);
  }

  public updateScratch(
    deltaDeg: number,
    angularVelDegPerSec: number,
    masterVolume01: number,
  ): void {
    if (!this.isRunning) return;
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.scrubGain || !this.frictionGain || !this.frictionFilter) {
      return;
    }

    const now = ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(
      clamp(masterVolume01, 0, 1) * 0.85,
      now,
      0.03,
    );

    const absVel = Math.abs(angularVelDegPerSec);
    // Advance cursor in vinyl space (~0.0038s per degree rotated)
    this.cursorSec =
      (((this.cursorSec + deltaDeg * 0.0038) % this.bufferDurationSec) +
        this.bufferDurationSec) %
      this.bufferDurationSec;

    // Silence smoothly when record is held still (cueing pause)
    if (absVel < 10) {
      this.scrubGain.gain.setTargetAtTime(0, now, 0.02);
      this.frictionGain.gain.setTargetAtTime(0, now, 0.02);
      return;
    }

    const dir: 1 | -1 = angularVelDegPerSec >= 0 ? 1 : -1;
    const targetRate = clamp(absVel / 185, 0.22, 3.6);

    if (dir !== this.currentDir) {
      this.currentDir = dir;
      // Smooth mini dip across direction flip to avoid any click
      this.scrubGain.gain.setValueAtTime(this.scrubGain.gain.value * 0.35, now);
      const offset =
        dir === 1
          ? this.cursorSec
          : this.bufferDurationSec - this.cursorSec;
      this.spawnTrackSource(ctx, dir, offset, targetRate);
    } else if (this.activeSource) {
      this.activeSource.playbackRate.setTargetAtTime(targetRate, now, 0.015);
    }

    const intensity = clamp(absVel / 420, 0.12, 1);
    this.scrubGain.gain.setTargetAtTime(intensity * 0.78, now, 0.014);

    // Sweeping groove filter & stylus zip
    const frictionFreq = clamp(450 + absVel * 3.8, 450, 3100);
    this.frictionFilter.frequency.setTargetAtTime(frictionFreq, now, 0.02);
    this.frictionGain.gain.setTargetAtTime(intensity * 0.14, now, 0.018);

    if (this.lowpassFilter) {
      this.lowpassFilter.frequency.setTargetAtTime(
        clamp(1800 + absVel * 4.2, 1800, 5200),
        now,
        0.02,
      );
    }
  }

  public stopScratch(): void {
    if (!this.isRunning) return;
    this.isRunning = false;

    const ctx = this.ctx;
    if (ctx && this.scrubGain && this.frictionGain && this.masterGain) {
      const now = ctx.currentTime;
      this.scrubGain.gain.setTargetAtTime(0, now, 0.018);
      this.frictionGain.gain.setTargetAtTime(0, now, 0.018);
      this.triggerNeedleTouch(ctx, this.masterGain, true);
    }

    const srcToStop = this.activeSource;
    const fSrcToStop = this.frictionSource;
    const nodesToClean = [
      this.highpassFilter,
      this.midPeakFilter,
      this.lowpassFilter,
      this.scrubGain,
      this.frictionFilter,
      this.frictionGain,
      this.masterGain,
    ];

    this.activeSource = null;
    this.frictionSource = null;
    this.highpassFilter = null;
    this.midPeakFilter = null;
    this.lowpassFilter = null;
    this.scrubGain = null;
    this.frictionFilter = null;
    this.frictionGain = null;
    this.masterGain = null;

    window.setTimeout(() => {
      try {
        srcToStop?.stop();
        srcToStop?.disconnect();
      } catch {
        // ignore
      }
      try {
        fSrcToStop?.stop();
        fSrcToStop?.disconnect();
      } catch {
        // ignore
      }
      for (const n of nodesToClean) {
        try {
          n?.disconnect();
        } catch {
          // ignore
        }
      }
    }, 80);
  }

  private teardownActiveNodes(): void {
    try {
      this.activeSource?.stop();
      this.activeSource?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.frictionSource?.stop();
      this.frictionSource?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.masterGain?.disconnect();
    } catch {
      // ignore
    }
    this.activeSource = null;
    this.frictionSource = null;
    this.masterGain = null;
  }
}

export const vinylScratchAudio = new VinylScratchAudioEngine();
