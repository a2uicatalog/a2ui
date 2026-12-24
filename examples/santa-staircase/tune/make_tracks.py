#!/usr/bin/env python3
"""Synthesise G-major and C-major 16-second, 120 BPM Jingle Bells (1857, public domain)
tracks in pure Python (zero recorded samples), encode 128k MP3s via ffmpeg, and emit
a motion_audio v1.1-compatible 30 fps track_g.cue.json measured from track_g.wav.
"""

import json
import math
import random
import shutil
import struct
import subprocess
import wave
from pathlib import Path

SR = 22050
BPM = 120.0
BEAT_S = 60.0 / BPM
TOTAL_BEATS = 32
DURATION_S = TOTAL_BEATS * BEAT_S
N_SAMPLES = int(SR * DURATION_S)

NOTE_MIDI = {
    "D2": 38, "F#2": 42, "G2": 43, "A2": 45, "B2": 47,
    "C3": 48, "D3": 50, "E3": 52, "F#3": 54, "G3": 55, "A3": 57, "B3": 59,
    "C4": 60, "D4": 62, "E4": 64, "F#4": 66, "G4": 67, "A4": 69, "B4": 71,
    "C5": 72, "D5": 74, "E5": 76, "F#5": 78, "G5": 79,
}


def midi_hz(note: str, semitone_shift: int = 0) -> float:
    return 440.0 * (2.0 ** ((NOTE_MIDI[note] + semitone_shift - 69) / 12.0))


def add_bell(buf, start_s, dur_s, freq, amp=0.23):
    i0 = int(start_s * SR)
    end = min(N_SAMPLES, i0 + int((dur_s + 0.35) * SR))
    twopi = 2.0 * math.pi
    for i in range(max(0, i0), end):
        t = (i - i0) / SR
        att = min(1.0, t / 0.008)
        dec = math.exp(-t / max(0.18, dur_s * 0.65))
        fm = 0.35 * math.exp(-t / 0.045) * math.sin(twopi * freq * 2.0 * t)
        s = (
            1.00 * math.sin(twopi * freq * t + fm)
            + 0.32 * math.sin(twopi * freq * 2.0 * t) * math.exp(-t / 0.25)
            + 0.14 * math.sin(twopi * freq * 3.0 * t) * math.exp(-t / 0.14)
            + 0.08 * math.sin(twopi * freq * 5.4 * t) * math.exp(-t / 0.07)
        )
        buf[i] += amp * att * dec * s


def add_bass(buf, start_s, dur_s, freq, amp=0.26):
    i0 = int(start_s * SR)
    end = min(N_SAMPLES, i0 + int((dur_s + 0.08) * SR))
    twopi = 2.0 * math.pi
    for i in range(max(0, i0), end):
        t = (i - i0) / SR
        att = min(1.0, t / 0.012)
        rel = 1.0 if t < dur_s else max(0.0, 1.0 - (t - dur_s) / 0.08)
        dec = math.exp(-t / 0.42)
        s = (
            1.00 * math.sin(twopi * freq * t)
            + 0.35 * math.sin(twopi * freq * 2.0 * t) * math.exp(-t / 0.18)
            + 0.12 * math.sin(twopi * freq * 3.0 * t) * math.exp(-t / 0.09)
        )
        buf[i] += amp * att * rel * dec * s


def add_pad(buf, start_s, dur_s, freqs, amp=0.065):
    i0 = int(start_s * SR)
    end = min(N_SAMPLES, i0 + int(dur_s * SR))
    twopi = 2.0 * math.pi
    for i in range(max(0, i0), end):
        t = (i - i0) / SR
        env = min(1.0, t / 0.15) * min(1.0, (dur_s - t) / 0.20)
        s = sum(math.sin(twopi * f * t) + 0.2 * math.sin(twopi * f * 2.0 * t) for f in freqs)
        buf[i] += amp * env * (s / len(freqs))


def add_kick(buf, start_s, amp=0.40):
    i0 = int(start_s * SR)
    end = min(N_SAMPLES, i0 + int(0.18 * SR))
    phase = 0.0
    twopi = 2.0 * math.pi
    for i in range(max(0, i0), end):
        t = (i - i0) / SR
        freq = 48.0 + 95.0 * math.exp(-t / 0.028)
        phase += twopi * freq / SR
        env = min(1.0, t / 0.003) * math.exp(-t / 0.075)
        buf[i] += amp * env * math.sin(phase)


def add_snare(buf, start_s, rng, amp=0.17):
    i0 = int(start_s * SR)
    end = min(N_SAMPLES, i0 + int(0.12 * SR))
    twopi = 2.0 * math.pi
    prev = 0.0
    for i in range(max(0, i0), end):
        t = (i - i0) / SR
        white = rng.uniform(-1.0, 1.0)
        hp = white - 0.65 * prev
        prev = white
        body = math.sin(twopi * 210.0 * t) * math.exp(-t / 0.022)
        buf[i] += amp * (0.65 * hp * math.exp(-t / 0.040) + 0.45 * body)


def add_sleigh_bell(buf, start_s, rng, amp=0.09):
    i0 = int(start_s * SR)
    end = min(N_SAMPLES, i0 + int(0.14 * SR))
    twopi = 2.0 * math.pi
    partials = (3180.0, 4690.0, 6120.0, 7940.0)
    prev = 0.0
    for i in range(max(0, i0), end):
        t = (i - i0) / SR
        att = min(1.0, t / 0.006)
        dec = math.exp(-t / 0.052)
        ring = sum(math.sin(twopi * f * t) for f in partials) / len(partials)
        white = rng.uniform(-1.0, 1.0)
        hp = white - 0.85 * prev
        prev = white
        buf[i] += amp * att * dec * (0.65 * ring + 0.35 * hp)


def synth_key(out_dir: Path, stem: str, semitone_shift: int):
    rng = random.Random(20261225 + semitone_shift)
    buf = [0.0] * N_SAMPLES

    melody = [
        (0.0, 0.9, "B4"), (1.0, 0.9, "B4"), (2.0, 1.8, "B4"),
        (4.0, 0.9, "B4"), (5.0, 0.9, "B4"), (6.0, 1.8, "B4"),
        (8.0, 0.9, "B4"), (9.0, 0.9, "D5"), (10.0, 1.4, "G4"), (11.5, 0.45, "A4"),
        (12.0, 3.2, "B4"),
        (16.0, 0.9, "C5"), (17.0, 0.9, "C5"), (18.0, 1.4, "C5"), (19.5, 0.45, "C5"),
        (20.0, 0.9, "C5"), (21.0, 0.9, "B4"), (22.0, 0.9, "B4"), (23.0, 0.45, "B4"), (23.5, 0.45, "B4"),
        (24.0, 0.9, "D5"), (25.0, 0.9, "D5"), (26.0, 0.9, "C5"), (27.0, 0.9, "A4"),
        (28.0, 2.2, "G4"), (30.0, 0.45, "B4"), (30.5, 0.45, "D5"), (31.0, 0.85, "G5"),
    ]
    for b, dur_b, note in melody:
        add_bell(buf, b * BEAT_S, dur_b * BEAT_S, midi_hz(note, semitone_shift), amp=0.23)

    chords = [
        (0, 4, ("G3", "B3", "D4")), (4, 4, ("G3", "B3", "D4")),
        (8, 4, ("G3", "B3", "D4")), (12, 4, ("G3", "B3", "D4")),
        (16, 4, ("C4", "E4", "G4")), (20, 4, ("G3", "B3", "D4")),
        (24, 4, ("D3", "F#3", "A3", "C4")), (28, 4, ("G3", "B3", "D4")),
    ]
    for b, dur_b, notes in chords:
        add_pad(buf, b * BEAT_S, dur_b * BEAT_S, [midi_hz(n, semitone_shift) for n in notes], amp=0.065)

    bass_line = [
        (0, "G2"), (2, "D3"), (4, "G2"), (6, "D3"),
        (8, "G2"), (10, "B2"), (12, "D3"), (14, "G2"),
        (16, "C3"), (18, "G2"), (20, "G2"), (22, "B2"),
        (24, "D3"), (26, "A2"), (28, "G2"), (30, "D3"),
    ]
    for b, note in bass_line:
        add_bass(buf, b * BEAT_S, 1.8 * BEAT_S, midi_hz(note, semitone_shift), amp=0.26)

    for b in range(TOTAL_BEATS):
        t = b * BEAT_S
        if b % 2 == 0:
            add_kick(buf, t, amp=0.40 if b % 4 == 0 else 0.33)
        else:
            add_snare(buf, t, rng, amp=0.17)
        add_sleigh_bell(buf, t, rng, amp=0.095 if b % 2 == 0 else 0.065)
        add_sleigh_bell(buf, t + 0.5 * BEAT_S, rng, amp=0.048)

    peak = max(abs(x) for x in buf) or 1.0
    gain = 0.84 / peak
    pcm = bytearray()
    normed = []
    for x in buf:
        y = math.tanh(x * gain * 1.15) / math.tanh(1.15)
        normed.append(y)
        pcm.extend(struct.pack("<h", max(-32767, min(32767, int(y * 32767)))))

    wav_path = out_dir / f"{stem}.wav"
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(bytes(pcm))

    ffmpeg = shutil.which("ffmpeg")
    mp3_path = out_dir / f"{stem}.mp3"
    if ffmpeg:
        subprocess.run(
            [ffmpeg, "-y", "-loglevel", "error", "-i", str(wav_path), "-b:a", "128k", str(mp3_path)],
            check=True,
        )
    print(f"Wrote {wav_path.name} ({wav_path.stat().st_size:,} B) and {mp3_path.name} ({mp3_path.stat().st_size if mp3_path.exists() else 0:,} B)")
    return normed


def build_motion_audio_cue(samples: list[float], out_path: Path):
    fps = 30
    n_frames = int(DURATION_S * fps)  # 480
    step = len(samples) // n_frames
    lp_a = 1.0 - math.exp(-2.0 * math.pi * 150.0 / SR)
    hp_a = math.exp(-2.0 * math.pi * 3600.0 / SR)
    lp = hp = prev_x = 0.0
    bass_env, mid_env, treb_env = [], [], []
    for f in range(n_frames):
        a = f * step
        b = min(len(samples), a + step)
        sb = sm = st = 0.0
        cnt = max(1, b - a)
        for i in range(a, b):
            x = samples[i]
            lp += lp_a * (x - lp)
            hp = hp_a * (hp + x - prev_x)
            prev_x = x
            md = x - lp - hp
            sb += lp * lp
            sm += md * md
            st += hp * hp
        bass_env.append(math.sqrt(sb / cnt))
        mid_env.append(math.sqrt(sm / cnt))
        treb_env.append(math.sqrt(st / cnt))

    def norm(arr):
        mx = max(arr) or 1.0
        return [round(v / mx, 4) for v in arr]

    cues = []
    snare_idx = 0
    hat_idx = 0
    for b in range(TOTAL_BEATS):
        t = round(b * BEAT_S, 4)
        if b % 4 == 0:
            cues.append({"name": "bar", "time": t, "index": b // 4})
        cues.append({"name": "beat", "time": t, "index": b, "beatInBar": (b % 4) + 1})
        if b % 2 == 1:
            cues.append({"name": "snare", "time": t, "index": snare_idx})
            snare_idx += 1
        cues.append({"name": "hat", "time": round(t + 0.25, 4), "index": hat_idx, "ghost": False})
        hat_idx += 1

    cue_doc = {
        "meta": {
            "duration": DURATION_S,
            "bpm": int(BPM),
            "fps": fps,
            "bands": {"bass": "<150 Hz", "mid": "150-3600 Hz", "treble": ">3600 Hz"},
            "envelopeIndexIsTime": "value at t = envelopes[band][round(t*fps)]",
            "source": "track_g.wav (Jingle Bells 1857 public domain, original Python synthesis)",
        },
        "cues": cues,
        "envelopes": {
            "bass": norm(bass_env),
            "mid": norm(mid_env),
            "treble": norm(treb_env),
        },
    }
    out_path.write_text(json.dumps(cue_doc, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {out_path.name} ({out_path.stat().st_size:,} B)")


if __name__ == "__main__":
    out_dir = Path(__file__).resolve().parent / "out"
    out_dir.mkdir(exist_ok=True)
    samples_g = synth_key(out_dir, "track_g", semitone_shift=0)   # G major
    synth_key(out_dir, "track_c", semitone_shift=5)               # C major (+5 semitones)
    build_motion_audio_cue(samples_g, out_dir / "track_g.cue.json")
