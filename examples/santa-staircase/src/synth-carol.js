/**
 * Fast in-browser procedural WAV arranger for Jingle Bells (1857, James Lord Pierpont, public domain).
 * Original synthesis in pure JavaScript (zero recorded samples, ~15 ms render time) producing a
 * standard `data:audio/wav;base64,...` URI accepted natively by A2UI v1.0 `sanitizeMediaUrl`.
 *
 * Three distinct musical arrangements at 120 BPM (16.0 s, 8 bars, seamless loop):
 *  - `classic`  : Warm Festive Brass & Sleigh-Bass
 *  - `musicbox` : Sparkling Celesta Music Box (FM crystalline bell overtones + airy decay)
 *  - `jazz`     : Midnight Jazz Swing (swung 8th feel, Maj7/m7/Dom7 voicings, walking bass, warm Rhodes)
 */

const SR = 16000; // 16 kHz 16-bit mono -> ~512 KB WAV, synthesises in ~15 ms, clean up to 8 kHz
const DUR = 16.0;
const N_SAMPLES = Math.floor(SR * DUR);

const MIDI_MAP = {
  C3: 48, D3: 50, E3: 52, F3: 53, G3: 55, A3: 57, B3: 59,
  C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71,
  C5: 72, D5: 74, E5: 76, F5: 77, G5: 79, A5: 81, B5: 83,
  C6: 84, D6: 86,
};

function midiHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

// Public-domain Jingle Bells chorus melody (1857) in G major: [beatStart, durBeats, midi]
const MELODY_G = [
  // Bar 1-2: B B B | B B B
  [0, 0.9, 71], [1, 0.9, 71], [2, 1.8, 71],
  [4, 0.9, 71], [5, 0.9, 71], [6, 1.8, 71],
  // Bar 3-4: B D G A | B---
  [8, 0.9, 71], [9, 0.9, 74], [10, 1.35, 67], [11.5, 0.45, 69],
  [12, 3.6, 71],
  // Bar 5-6: C C C C | C B B B B
  [16, 0.9, 72], [17, 0.9, 72], [18, 1.35, 72], [19.5, 0.45, 72],
  [20, 0.9, 72], [21, 0.9, 71], [22, 0.9, 71], [23, 0.45, 71], [23.5, 0.45, 71],
  // Bar 7-8: D D C A | G---
  [24, 0.9, 74], [25, 0.9, 74], [26, 0.9, 72], [27, 0.9, 69],
  [28, 3.8, 67],
];

// Bar chord roots & jazz 7th voicings in G major (transpose +5 for C major)
const CHORDS_G = [
  { root: 43, triad: [55, 59, 62], jazz: [55, 59, 62, 66] }, // Bar 1: G / Gmaj7
  { root: 43, triad: [55, 59, 62], jazz: [55, 59, 62, 66] }, // Bar 2: G / Gmaj7
  { root: 43, triad: [55, 59, 62], jazz: [52, 55, 59, 62] }, // Bar 3: G / Em7
  { root: 43, triad: [55, 59, 62], jazz: [57, 60, 64, 67] }, // Bar 4: G / Am7
  { root: 48, triad: [60, 64, 67], jazz: [60, 64, 67, 71] }, // Bar 5: C / Cmaj7
  { root: 43, triad: [55, 59, 62], jazz: [59, 62, 66, 69] }, // Bar 6: G / Bm7
  { root: 50, triad: [57, 62, 66], jazz: [50, 57, 60, 66] }, // Bar 7: D7
  { root: 43, triad: [55, 59, 62], jazz: [55, 59, 62, 66] }, // Bar 8: G / Gmaj7
];

const cache = new Map();

function encodeWavBase64(buf) {
  const numSamples = buf.length;
  const byteLen = 44 + numSamples * 2;
  const out = new Uint8Array(byteLen);
  const view = new DataView(out.buffer);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) out[off + i] = s.charCodeAt(i); };

  writeStr(0, 'RIFF');
  view.setUint32(4, byteLen - 8, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SR, true);
  view.setUint32(28, SR * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let peak = 0.001;
  for (let i = 0; i < numSamples; i++) {
    const a = Math.abs(buf[i]);
    if (a > peak) peak = a;
  }
  const norm = 0.86 / peak;
  for (let i = 0; i < numSamples; i++) {
    const v = Math.max(-1, Math.min(1, buf[i] * norm));
    view.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }

  // Fast chunked base64 encode (works in browser & Node 20)
  if (typeof Buffer !== 'undefined') {
    return 'data:audio/wav;base64,' + Buffer.from(out.buffer).toString('base64');
  }
  let bin = '';
  const CHUNK = 8192;
  for (let i = 0; i < out.length; i += CHUNK) {
    bin += String.fromCharCode(...out.subarray(i, i + CHUNK));
  }
  return 'data:audio/wav;base64,' + btoa(bin);
}

/**
 * Synthesises a 16.0 s, 120 BPM arrangement of Jingle Bells (1857, public domain)
 * and returns a cached `data:audio/wav;base64,...` URI.
 */
export function synthCarolDataUri({ key = 'G', arrangement = 'classic' } = {}) {
  const k = key === 'C' ? 'C' : 'G';
  const arr = ['classic', 'musicbox', 'jazz'].includes(arrangement) ? arrangement : 'classic';
  const cacheKey = `${k}:${arr}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  const transpose = k === 'C' ? 5 : 0;
  const buf = new Float32Array(N_SAMPLES);
  const beatSec = 0.5; // 120 BPM

  // Deterministic PRNG for crisp sleigh-bell / brushed-snare shimmer
  let seed = 1857;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  // 1. Melody voice
  for (const [bStart, bDur, midi] of MELODY_G) {
    // Jazz swing delays off-beat 8th notes slightly for authentic swing groove
    const isOffEighth = Math.abs((bStart % 1) - 0.5) < 0.05;
    const swungStart = arr === 'jazz' && isOffEighth ? bStart + 0.14 : bStart;
    const t0 = swungStart * beatSec;
    const dur = Math.min(DUR - t0, bDur * beatSec + (arr === 'musicbox' ? 0.55 : 0.15));
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const i1 = Math.min(N_SAMPLES, Math.floor((t0 + dur) * SR));
    const f0 = midiHz(midi + transpose + (arr === 'musicbox' ? 12 : 0));

    for (let i = i0; i < i1; i++) {
      const t = (i - i0) / SR;
      let s = 0;
      if (arr === 'musicbox') {
        // Crystalline FM celesta bell: fast pluck, glassy 3.01x overtone shimmer, long delicate tail
        const env = Math.min(1, t / 0.005) * Math.exp(-t * 3.8);
        const mod = Math.sin(2 * Math.PI * f0 * 3.01 * t) * Math.exp(-t * 9.0) * 1.6;
        s = (Math.sin(2 * Math.PI * f0 * t + mod) * 0.72 + Math.sin(2 * Math.PI * f0 * 2 * t) * 0.25 * Math.exp(-t * 6.5)) * env * 0.52;
      } else if (arr === 'jazz') {
        // Warm Rhodes electric piano tine + gentle tremolo
        const env = Math.min(1, t / 0.012) * Math.exp(-t * 2.4);
        const trem = 0.9 + 0.1 * Math.sin(2 * Math.PI * 5.2 * t);
        const tine = Math.sin(2 * Math.PI * f0 * 7 * t) * Math.exp(-t * 26) * 0.18;
        s = (Math.sin(2 * Math.PI * f0 * t) * 0.78 + Math.sin(2 * Math.PI * f0 * 2 * t) * 0.22 + tine) * env * trem * 0.48;
      } else {
        // Classic festive brass + bright bell lead
        const env = Math.min(1, t / 0.014) * Math.exp(-t * 2.9);
        const brass = Math.sin(2 * Math.PI * f0 * t) * 0.62
          + Math.sin(2 * Math.PI * f0 * 2 * t) * 0.28
          + Math.sin(2 * Math.PI * f0 * 3 * t) * 0.14;
        s = brass * env * 0.48;
      }
      buf[i] += s;
    }
  }

  // 2. Harmony chords + Bass line (8 bars)
  for (let bar = 0; bar < 8; bar++) {
    const ch = CHORDS_G[bar];
    const barT0 = bar * 2.0;

    // Warm chord pad / jazz comping
    const chordNotes = arr === 'jazz' ? ch.jazz : ch.triad;
    const hits = arr === 'jazz' ? [0, 1.33, 2.66] : arr === 'musicbox' ? [0, 2.0] : [0, 2.0];
    for (const h of hits) {
      const t0 = barT0 + h * beatSec;
      const dur = arr === 'jazz' ? 0.55 : 0.95;
      const i0 = Math.floor(t0 * SR);
      const i1 = Math.min(N_SAMPLES, Math.floor((t0 + dur) * SR));
      for (const m of chordNotes) {
        const f = midiHz(m + transpose + (arr === 'musicbox' ? 12 : 0));
        for (let i = i0; i < i1; i++) {
          const t = (i - i0) / SR;
          const env = Math.min(1, t / 0.018) * Math.exp(-t * (arr === 'jazz' ? 4.2 : 2.6));
          buf[i] += Math.sin(2 * Math.PI * f * t) * env * (arr === 'musicbox' ? 0.08 : 0.11);
        }
      }
    }

    // Bass line: walking jazz bass vs festive oom-pah vs delicate musicbox pizzicato
    const bassSteps = arr === 'jazz'
      ? [ch.root, ch.root + 4, ch.root + 7, ch.root + 5]
      : [ch.root, ch.root + 7, ch.root, ch.root + 7];
    for (let b = 0; b < 4; b++) {
      const t0 = barT0 + b * beatSec;
      const dur = arr === 'musicbox' ? 0.25 : 0.46;
      const i0 = Math.floor(t0 * SR);
      const i1 = Math.min(N_SAMPLES, Math.floor((t0 + dur) * SR));
      const fb = midiHz(bassSteps[b] + transpose + (arr === 'musicbox' ? 12 : 0));
      for (let i = i0; i < i1; i++) {
        const t = (i - i0) / SR;
        const env = Math.min(1, t / 0.008) * Math.exp(-t * (arr === 'jazz' ? 5.2 : 6.0));
        const amp = arr === 'musicbox' ? 0.14 : arr === 'jazz' ? 0.34 : 0.32;
        buf[i] += (Math.sin(2 * Math.PI * fb * t) * 0.85 + Math.sin(2 * Math.PI * fb * 2 * t) * 0.15) * env * amp;
      }
    }
  }

  // 3. Percussion: kick on downbeats + sleigh bells / brushed jazz ride
  for (let beat = 0; beat < 32; beat++) {
    const t0 = beat * beatSec;
    const isDown = beat % 4 === 0;
    const isBack = beat % 2 === 1;

    // Kick drum (soft on musicbox, punchy on classic/jazz)
    if (isDown || (arr === 'classic' && beat % 2 === 0)) {
      const i0 = Math.floor(t0 * SR);
      const i1 = Math.min(N_SAMPLES, i0 + Math.floor(0.16 * SR));
      const kAmp = arr === 'musicbox' ? 0.09 : 0.38;
      for (let i = i0; i < i1; i++) {
        const t = (i - i0) / SR;
        const fKick = 125 * Math.exp(-t * 28) + 46;
        buf[i] += Math.sin(2 * Math.PI * fKick * t) * Math.exp(-t * 18) * kAmp;
      }
    }

    // Sleigh bells / jazz ride shimmer
    if (isBack || arr === 'jazz') {
      const off = arr === 'jazz' && isBack ? 0.05 : 0;
      const i0 = Math.floor((t0 + off) * SR);
      const i1 = Math.min(N_SAMPLES, i0 + Math.floor(0.085 * SR));
      const sAmp = arr === 'musicbox' ? 0.06 : arr === 'jazz' ? 0.11 : 0.14;
      for (let i = i0; i < i1; i++) {
        const t = (i - i0) / SR;
        const env = Math.exp(-t * 42);
        const jingle = (rand() * 0.55 + Math.sin(2 * Math.PI * 5200 * t) * 0.25 + Math.sin(2 * Math.PI * 6800 * t) * 0.20);
        buf[i] += jingle * env * sAmp;
      }
    }
  }

  const uri = encodeWavBase64(buf);
  cache.set(cacheKey, uri);
  return uri;
}
