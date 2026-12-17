import fs from 'node:fs';
import path from 'node:path';

export interface ChordSegment {
  startSec: number;
  endSec: number;
  midiNotes: number[];
}

export interface ChimeCue {
  timeSec: number;
  midi: number;
  durationSec: number;
  amplitude: number;
  pan: number;
}

export interface AudioSynthesisSpec {
  durationSec: number;
  bpm?: number;
  seed?: number;
  chords: ChordSegment[];
  impactsSec: number[];
  chimes: ChimeCue[];
  pulseWindowSec?: {startSec: number; endSec: number; arpMidi: number[]};
}

const SAMPLE_RATE = 48000;
const NUM_CHANNELS = 2;

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class OnePoleLP {
  private y = 0;
  process(x: number, cutoffHz: number): number {
    const dt = 1 / SAMPLE_RATE;
    const rc = 1 / (2 * Math.PI * Math.max(20, cutoffHz));
    const alpha = dt / (rc + dt);
    this.y = this.y + alpha * (x - this.y);
    return this.y;
  }
}

/**
 * Deterministic stereo 48kHz 16-bit PCM WAV synthesizer.
 * Can be called by Gemini-generated project scripts for bespoke sound design.
 */
export function synthesizeWavFromSpec(outputPath: string, spec: AudioSynthesisSpec): void {
  const totalSamples = Math.max(1, Math.round(SAMPLE_RATE * spec.durationSec));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const rand = createRng(spec.seed ?? 0x4d4f5449);

  const lpL = new OnePoleLP();
  const lpR = new OnePoleLP();

  const noiseBuf = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    noiseBuf[i] = rand() * 2 - 1;
  }

  const bpm = spec.bpm ?? 120;
  const beatsPerSec = bpm / 60;
  const padPhases = new Float64Array(16);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;
    const masterEnv =
      smoothstep(0, 0.25, t) *
      (1 - smoothstep(Math.max(0.5, spec.durationSec - 1.4), spec.durationSec - 0.05, t));

    let activeChord = spec.chords[0];
    for (const c of spec.chords) {
      if (t >= c.startSec && t < c.endSec) {
        activeChord = c;
        break;
      }
    }

    let padL = 0;
    let padR = 0;
    const localPadT = Math.max(0, t - activeChord.startSec);
    const padAttack = smoothstep(0, 0.4, localPadT);
    const lfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.22 * t);

    const noteCount = Math.min(8, activeChord.midiNotes.length);
    for (let n = 0; n < noteCount; n++) {
      const f = mtof(activeChord.midiNotes[n]);
      const detune = n % 2 === 0 ? 1.0022 : 0.9978;
      padPhases[n * 2] += (2 * Math.PI * f) / SAMPLE_RATE;
      padPhases[n * 2 + 1] += (2 * Math.PI * f * detune) / SAMPLE_RATE;

      const oscA =
        Math.sin(padPhases[n * 2]) * 0.65 +
        Math.sin(padPhases[n * 2] * 2) * 0.22 +
        Math.sin(padPhases[n * 2] * 3) * 0.08;
      const oscB =
        Math.sin(padPhases[n * 2 + 1]) * 0.65 +
        Math.sin(padPhases[n * 2 + 1] * 2) * 0.22 +
        Math.sin(padPhases[n * 2 + 1] * 3) * 0.08;

      const pan = noteCount > 1 ? (n / (noteCount - 1)) * 2 - 1 : 0;
      const gL = Math.cos(((pan + 1) * Math.PI) / 4);
      const gR = Math.sin(((pan + 1) * Math.PI) / 4);
      padL += (oscA * gL + oscB * gR * 0.4) * 0.075;
      padR += (oscB * gR + oscA * gL * 0.4) * 0.075;
    }

    const inPulse =
      spec.pulseWindowSec &&
      t >= spec.pulseWindowSec.startSec &&
      t < spec.pulseWindowSec.endSec;

    const cutoff = 520 + lfo * 920 + (inPulse ? 580 : 0);
    let sampleL = lpL.process(padL * padAttack, cutoff);
    let sampleR = lpR.process(padR * padAttack, cutoff);

    // Sub-bass pulse
    const subFreq = mtof(activeChord.midiNotes[0] - 12);
    const beatPhase = (t * beatsPerSec) % 1;
    const subPulse = 0.55 + 0.45 * Math.exp(-beatPhase * 4.5);
    const subWave = Math.sin(2 * Math.PI * subFreq * t) * 0.18 * subPulse;
    sampleL += subWave;
    sampleR += subWave;

    // Optional rhythmic pulse section
    if (inPulse && spec.pulseWindowSec) {
      const stepSec = 0.25;
      const localT = t - spec.pulseWindowSec.startSec;
      const stepIdx = Math.floor(localT / stepSec);
      const stepOffset = localT - stepIdx * stepSec;
      const arpEnv = Math.exp(-stepOffset * 11) * smoothstep(0, 0.008, stepOffset);
      const noteFreq = mtof(
        spec.pulseWindowSec.arpMidi[stepIdx % spec.pulseWindowSec.arpMidi.length],
      );
      const arpSig =
        (Math.sin(2 * Math.PI * noteFreq * t) * 0.7 +
          Math.sin(2 * Math.PI * noteFreq * 2 * t) * 0.3) *
        arpEnv *
        0.13;
      const pan = Math.sin(stepIdx * 0.9) * 0.55;
      sampleL += arpSig * (0.5 - pan * 0.4);
      sampleR += arpSig * (0.5 + pan * 0.4);
    }

    // Scene transition impacts + risers
    for (const impT of spec.impactsSec) {
      const dtImp = t - impT;
      if (dtImp >= 0 && dtImp < 1.15) {
        const dropFreq = 96 * Math.exp(-dtImp * 4.2) + 36;
        const dropEnv = Math.exp(-dtImp * 3.8) * smoothstep(0, 0.015, dtImp);
        const drop = Math.sin(2 * Math.PI * dropFreq * dtImp) * dropEnv * 0.26;
        sampleL += drop;
        sampleR += drop;
      }
      if (impT > 0.5 && t >= impT - 0.65 && t < impT) {
        const riserProgress = (t - (impT - 0.65)) / 0.65;
        const riserSig = noiseBuf[i] * Math.pow(riserProgress, 2.2) * 0.06;
        sampleL += riserSig;
        sampleR += riserSig * 0.95;
      }
    }

    // Crystalline FM chimes
    for (const ch of spec.chimes) {
      const dtCh = t - ch.timeSec;
      if (dtCh >= 0 && dtCh < ch.durationSec) {
        const env = Math.exp(-dtCh * 2.3) * smoothstep(0, 0.006, dtCh);
        const freq = mtof(ch.midi);
        const modIdx = 2.4 * Math.exp(-dtCh * 4.5);
        const mod = Math.sin(2 * Math.PI * freq * 2.0 * dtCh) * modIdx;
        const carrier = Math.sin(2 * Math.PI * freq * dtCh + mod);
        const sig = carrier * env * ch.amplitude;
        sampleL += sig * (0.5 - ch.pan * 0.45);
        sampleR += sig * (0.5 + ch.pan * 0.45);
      }
    }

    left[i] = Math.tanh(sampleL * masterEnv * 1.15) * 0.92;
    right[i] = Math.tanh(sampleR * masterEnv * 1.15) * 0.92;
  }

  const dataBytes = totalSamples * NUM_CHANNELS * 2;
  const buffer = Buffer.alloc(44 + dataBytes);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(NUM_CHANNELS, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * NUM_CHANNELS * 2, 28);
  buffer.writeUInt16LE(NUM_CHANNELS * 2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    buffer.writeInt16LE(clamp(Math.round(left[i] * 32767), -32768, 32767), offset);
    buffer.writeInt16LE(clamp(Math.round(right[i] * 32767), -32768, 32767), offset + 2);
    offset += 4;
  }

  fs.mkdirSync(path.dirname(outputPath), {recursive: true});
  fs.writeFileSync(outputPath, buffer);
}

export const MOTION_MAKER_REEL_AUDIO_SPEC: AudioSynthesisSpec = {
  durationSec: 15,
  bpm: 120,
  seed: 0x4d4d5231,
  chords: [
    {startSec: 0, endSec: 3.5, midiNotes: [45, 52, 57, 60, 64, 67]}, // Am7
    {startSec: 3.5, endSec: 7.5, midiNotes: [41, 48, 53, 60, 64, 69]}, // Fmaj9
    {startSec: 7.5, endSec: 11.5, midiNotes: [43, 50, 55, 62, 67, 71]}, // Gadd9
    {startSec: 11.5, endSec: 15.0, midiNotes: [45, 52, 57, 64, 69, 71]}, // Am9
  ],
  impactsSec: [0.06, 3.5, 7.5, 11.5],
  pulseWindowSec: {
    startSec: 7.5,
    endSec: 11.5,
    arpMidi: [64, 67, 71, 76, 71, 67, 64, 59],
  },
  chimes: [
    {timeSec: 0.45, midi: 76, durationSec: 2.0, amplitude: 0.14, pan: -0.2},
    {timeSec: 3.65, midi: 77, durationSec: 2.4, amplitude: 0.18, pan: 0.15},
    {timeSec: 7.6, midi: 79, durationSec: 1.4, amplitude: 0.16, pan: -0.3},
    {timeSec: 8.95, midi: 83, durationSec: 1.4, amplitude: 0.16, pan: 0.0},
    {timeSec: 10.3, midi: 86, durationSec: 1.5, amplitude: 0.18, pan: 0.3},
    {timeSec: 11.65, midi: 81, durationSec: 2.6, amplitude: 0.2, pan: 0.0},
  ],
};

if (process.argv[1] && process.argv[1].endsWith('generate-audio.ts')) {
  const out = path.resolve(process.cwd(), 'public/audio/motion_maker_reel.wav');
  synthesizeWavFromSpec(out, MOTION_MAKER_REEL_AUDIO_SPEC);
  console.log(`Generated procedural audio: ${out}`);
}
