/**
 * generate-ad-audio.ts
 * Generates a 26.0s upbeat 120 BPM modern electronic soundtrack + transition impacts
 * synced to the 7 scene beats of Explore Pune's vertical ad video.
 */
import * as fs from 'fs';
import * as path from 'path';

const SAMPLE_RATE = 44100;
const DURATION_SEC = 26.0;
const TOTAL_SAMPLES = Math.floor(SAMPLE_RATE * DURATION_SEC);
const BPM = 120;
const BEAT_SEC = 60 / BPM; // 0.5s per beat

const TRANSITIONS = [3.0, 7.5, 12.0, 16.5, 21.0, 23.5];

// Uplifting modern chord progression (Em -> C -> G -> D)
const CHORDS = [
  [164.81, 196.0, 246.94, 329.63], // Em7
  [130.81, 196.0, 246.94, 329.63], // Cmaj7
  [196.0, 246.94, 293.66, 392.0],  // G
  [146.83, 220.0, 293.66, 369.99], // D
];
const BASS_NOTES = [82.41, 65.41, 98.0, 73.42];

function clamp(v: number, min = -1, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

function main() {
  const outDir = path.resolve(__dirname, '..', 'audio');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'ad-soundtrack.wav');

  const left = new Float32Array(TOTAL_SAMPLES);
  const right = new Float32Array(TOTAL_SAMPLES);

  // Deterministic pseudo-random for crisp hi-hats & risers
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646 * 2 - 1;
  };

  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const t = i / SAMPLE_RATE;
    const beatPos = (t % BEAT_SEC) / BEAT_SEC;
    const halfBeatPos = (t % (BEAT_SEC / 2)) / (BEAT_SEC / 2);
    const barIndex = Math.floor(t / (BEAT_SEC * 4)) % CHORDS.length;

    // 1. Punchy 120 BPM Kick
    const kickEnv = Math.exp(-beatPos * 14);
    const kickFreq = 48 + 110 * Math.exp(-beatPos * 28);
    const kick = Math.sin(2 * Math.PI * kickFreq * (t % BEAT_SEC)) * kickEnv * 0.42;

    // 2. Crisp off-beat Hi-Hat
    const hatEnv = halfBeatPos > 0.5 ? Math.exp(-(halfBeatPos - 0.5) * 32) : 0;
    const hat = rand() * hatEnv * 0.08;

    // 3. Rhythmic Sidechained Synth Bass
    const bassFreq = BASS_NOTES[barIndex];
    const sidechain = 0.25 + 0.75 * Math.min(1, beatPos * 3.5);
    const bassWave =
      0.65 * Math.sin(2 * Math.PI * bassFreq * t) +
      0.35 * Math.sin(2 * Math.PI * bassFreq * 2 * t);
    const bass = bassWave * sidechain * 0.22;

    // 4. Warm Plucked Pad Chords (stereo width)
    const chord = CHORDS[barIndex];
    const chordPulse = 0.4 + 0.6 * Math.exp(-halfBeatPos * 5);
    let padL = 0;
    let padR = 0;
    for (let c = 0; c < chord.length; c++) {
      const f = chord[c];
      padL += Math.sin(2 * Math.PI * f * t + c * 0.2) * 0.055;
      padR += Math.sin(2 * Math.PI * (f * 1.003) * t + c * 0.5) * 0.055;
    }
    padL *= chordPulse * sidechain;
    padR *= chordPulse * sidechain;

    // 5. Transition Whoosh & Sub-Impact at Scene Cuts
    let fxL = 0;
    let fxR = 0;
    for (const tr of TRANSITIONS) {
      const dt = t - tr;
      if (dt >= -0.35 && dt <= 0.45) {
        if (dt < 0) {
          // Pre-cut riser
          const p = (dt + 0.35) / 0.35;
          const whoosh = rand() * p * p * 0.14;
          fxL += whoosh;
          fxR += whoosh;
        } else {
          // Beat impact
          const impEnv = Math.exp(-dt * 12);
          const imp = Math.sin(2 * Math.PI * (72 * Math.exp(-dt * 6)) * dt) * impEnv * 0.28;
          fxL += imp;
          fxR += imp;
        }
      }
    }

    // Master envelope (fade in 0.2s, fade out 0.9s)
    const fadeIn = Math.min(1, t / 0.2);
    const fadeOut = t > DURATION_SEC - 0.9 ? Math.max(0, (DURATION_SEC - t) / 0.9) : 1;
    const master = fadeIn * fadeOut;

    left[i] = clamp((kick + hat + bass + padL + fxL) * master);
    right[i] = clamp((kick + hat + bass + padR + fxR) * master);
  }

  // Write 16-bit PCM Stereo WAV
  const dataBytes = TOTAL_SAMPLES * 4;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(2, 22); // Stereo
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    buffer.writeInt16LE(Math.round(left[i] * 32767), offset);
    buffer.writeInt16LE(Math.round(right[i] * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(outPath, buffer);
  console.log(`✅ Generated 26s upbeat ad soundtrack: ${outPath}`);
}

main();
