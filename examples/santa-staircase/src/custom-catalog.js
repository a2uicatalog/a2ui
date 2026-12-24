import { z } from 'zod';
import { html, css, nothing } from 'lit';
import { Catalog } from '@a2ui/web_core';
import { CommonSchemas } from '@a2ui/web_core/v1_0';
import { A2uiLitElement, registerUniversalElement } from '@a2ui/web_core/universal';
import { synthCarolDataUri } from './synth-carol.js';

export const CUSTOM_CATALOG_ID = 'https://a2uicatalog.ai/demos/santa-staircase/catalog.json';

export const SantaReactiveStageApi = {
  name: 'SantaReactiveStage',
  schema: z
    .object({
      audioUrl: CommonSchemas.DynamicString,
      mood: CommonSchemas.DynamicString.optional(),
      houseCount: CommonSchemas.DynamicNumber.optional(),
      title: CommonSchemas.DynamicString.optional(),
      accentNote: CommonSchemas.DynamicString.optional(),
      enableStressTelemetry: CommonSchemas.DynamicBoolean.optional(),
      pendingBar: CommonSchemas.DynamicNumber.optional(),
      pendingLabel: CommonSchemas.DynamicString.optional(),
      skyDrops: CommonSchemas.DynamicString.optional(),
      dropDensity: CommonSchemas.DynamicNumber.optional(),
      bannerText: CommonSchemas.DynamicString.optional(),
      arrangement: CommonSchemas.DynamicString.optional(),
      loop: CommonSchemas.DynamicBoolean.optional(),
    })
    .strict(),
};

const HOUSE_STYLES = [
  { wall: '#8f3344', wallDark: '#6b2231', roof: '#213356', gift: '#2db87a', arch: 'georgian' },
  { wall: '#285c4e', wallDark: '#1b4137', roof: '#1d2d4a', gift: '#e53e54', arch: 'tudor' },
  { wall: '#375180', wallDark: '#263a5f', roof: '#1b2b48', gift: '#f4b942', arch: 'mansard' },
  { wall: '#996733', wallDark: '#734a20', roof: '#22314f', gift: '#4594ff', arch: 'bakery' },
  { wall: '#633f73', wallDark: '#472c54', roof: '#1f2b44', gift: '#2db87a', arch: 'clock' },
  { wall: '#7f334c', wallDark: '#5b2235', roof: '#1e2d48', gift: '#f4b942', arch: 'turret' },
  { wall: '#2b5273', wallDark: '#1d3a54', roof: '#1a2942', gift: '#ff6b7b', arch: 'georgian' },
  { wall: '#5e4b2b', wallDark: '#42341c', roof: '#24304a', gift: '#4de3a4', arch: 'tudor' },
];

const SKY_PALETTES = {
  aurora:    [[5, 11, 27], [16, 36, 74], [31, 62, 110]],
  blizzard:  [[9, 21, 41], [23, 47, 82], [44, 77, 118]],
  starlight: [[3, 6, 18],  [10, 20, 46], [19, 38, 76]],
};

function lerpRgb(a, b, u) {
  const r = Math.round(a[0] + (b[0] - a[0]) * u);
  const g = Math.round(a[1] + (b[1] - a[1]) * u);
  const bl = Math.round(a[2] + (b[2] - a[2]) * u);
  return `rgb(${r},${g},${bl})`;
}

/**
 * Custom A2UI v1.0 Lit component owning a Web Audio AnalyserNode (fftSize 2048) with:
 * - Guaranteed Shadow DOM <audio>.pause() + AudioContext.close() cleanup in disconnectedCallback()
 * - Imperative audio.src management in firstUpdated()/updated() (never clobbered by Lit render())
 * - Single-stage frame-rate-independent IIR smoothing (0.02 s attack, 0.14 s release)
 *   applied uniformly to bass/mid/treble AND all 24 log-spaced spectrum bars
 * - Cached Path2D Victorian architectural craft (6 house styles, eave icicles, parlour trees,
 *   streetlamps, articulated galloping reindeer legs, 3-depth bokeh snowfall, 350 ms sky crossfade,
 *   and a golden beat-countdown HUD arc for bar-quantised agent transitions)
 */
export class SantaReactiveStageElement extends A2uiLitElement {
  constructor() {
    super();
    this.api = SantaReactiveStageApi;
    this._raf = 0;
    this._audioCtx = null;
    this._analyser = null;
    this._sourceNode = null;
    this._freqBuf = null;
    this._bass = 0;
    this._mid = 0;
    this._high = 0;
    this._bars = new Float32Array(24).fill(0.08);
    this._lastFrameMs = 0;
    this._clock = 0;
    this._lastBarReported = -1;
    this._lastAudioUrl = null;
    this._lastArrangementKey = null;
    this._pendingMetaHandler = null;
    this._paths = null;
    this._sparks = [];
    this._landedHouseBits = 0;
    this._prevAudioT = 0;

    // Smooth 350 ms sky crossfade state
    this._skyFrom = SKY_PALETTES.aurora;
    this._skyTo = SKY_PALETTES.aurora;
    this._skyMood = 'aurora';
    this._skyFade = 1;

    // Twinkling stars
    this._stars = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 97 + 23) % 810) + 15,
      y: ((i * 53 + 11) % 155) + 12,
      r: 0.9 + (i % 3) * 0.55,
      phase: i * 0.77,
      sparkle: i % 7 === 0,
    }));

    // 3-depth bokeh snowfall
    this._snow = Array.from({ length: 68 }, (_, i) => {
      const layer = i < 28 ? 0 : i < 54 ? 1 : 2;
      return {
        layer,
        x: (i * 73) % 840,
        y: (i * 47) % 340,
        r: layer === 0 ? 1.1 + (i % 2) * 0.4 : layer === 1 ? 2.1 + (i % 3) * 0.5 : 4.2 + (i % 3) * 1.1,
        vy: layer === 0 ? 16 + (i % 4) * 5 : layer === 1 ? 30 + (i % 4) * 7 : 48 + (i % 3) * 9,
        vx: -7 + (i % 5) * 3,
        alpha: layer === 0 ? 0.48 : layer === 1 ? 0.78 : 0.24,
      };
    });
  }

  static styles = css`
    :host { display: block; width: 100%; }
    .santa-wrap { display: flex; flex-direction: column; gap: 10px; }
    canvas {
      width: 100%;
      height: auto;
      aspect-ratio: 840 / 366;
      min-height: 0;
      flex: none;
      display: block;
      border-radius: 14px;
      background: #060d1f;
      border: 1px solid #2b487d;
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.45), 0 0 var(--stage-glow-blur, 18px) rgba(245, 198, 92, var(--stage-glow-alpha, 0.14));
      transition: box-shadow 0.08s linear;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 8px;
      font-size: 0.82rem;
      color: #9eb4db;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    audio { width: 100%; }
  `;

  pauseAudio() {
    this._wantPlay = false;
    const audio = this.renderRoot?.querySelector('audio');
    if (audio) {
      try { audio.pause(); } catch {}
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
    const audio = this.renderRoot?.querySelector('audio');
    if (audio) {
      if (this._pendingMetaHandler) {
        audio.removeEventListener('loadedmetadata', this._pendingMetaHandler);
        this._pendingMetaHandler = null;
      }
      try { audio.pause(); } catch {}
    }
    if (this._audioCtx) {
      const ctx = this._audioCtx;
      this._audioCtx = null;
      this._analyser = null;
      this._sourceNode = null;
      ctx.close().catch(() => {});
    }
  }

  _buildCachedPaths() {
    if (typeof Path2D === 'undefined') return null;
    // Far snowy hills silhouette
    const hillsBack = new Path2D();
    hillsBack.moveTo(0, 340);
    hillsBack.lineTo(0, 265);
    hillsBack.quadraticCurveTo(130, 212, 270, 250);
    hillsBack.quadraticCurveTo(430, 290, 595, 226);
    hillsBack.quadraticCurveTo(735, 198, 840, 248);
    hillsBack.lineTo(840, 340);
    hillsBack.closePath();

    const hillsMid = new Path2D();
    hillsMid.moveTo(0, 340);
    hillsMid.lineTo(0, 290);
    hillsMid.quadraticCurveTo(185, 254, 375, 286);
    hillsMid.quadraticCurveTo(610, 316, 840, 266);
    hillsMid.lineTo(840, 340);
    hillsMid.closePath();

    // Ornate sleigh body silhouette (local origin at sleigh centre)
    const sleighBody = new Path2D();
    sleighBody.moveTo(-26, 15);
    sleighBody.quadraticCurveTo(-28, -4, -15, -6);
    sleighBody.lineTo(-8, 1);
    sleighBody.lineTo(28, 1);
    sleighBody.quadraticCurveTo(44, 0, 48, -9);
    sleighBody.quadraticCurveTo(50, 14, 35, 16);
    sleighBody.lineTo(-26, 15);
    sleighBody.closePath();

    // Curved sleigh runner
    const sleighRunner = new Path2D();
    sleighRunner.moveTo(-30, 21);
    sleighRunner.quadraticCurveTo(8, 25, 48, 19);
    sleighRunner.quadraticCurveTo(58, 17, 56, 9);

    // Mini parlour Christmas tree silhouette (centered at 0,0, height ~16)
    const miniTree = new Path2D();
    miniTree.moveTo(0, -14);
    miniTree.lineTo(-6, -5);
    miniTree.lineTo(-3.5, -5);
    miniTree.lineTo(-7.5, 2);
    miniTree.lineTo(-4.5, 2);
    miniTree.lineTo(-8.5, 8);
    miniTree.lineTo(8.5, 8);
    miniTree.lineTo(4.5, 2);
    miniTree.lineTo(7.5, 2);
    miniTree.lineTo(3.5, -5);
    miniTree.lineTo(6, -5);
    miniTree.closePath();

    // Foreground framing pine silhouette
    const pine = new Path2D();
    pine.moveTo(0, -96);
    pine.lineTo(-24, -52);
    pine.lineTo(-14, -52);
    pine.lineTo(-32, -16);
    pine.lineTo(-18, -16);
    pine.lineTo(-38, 24);
    pine.lineTo(38, 24);
    pine.lineTo(18, -16);
    pine.lineTo(32, -16);
    pine.lineTo(14, -52);
    pine.lineTo(24, -52);
    pine.closePath();

    return { hillsBack, hillsMid, sleighBody, sleighRunner, miniTree, pine };
  }

  _resolveEffectiveAudioUrl() {
    const rawUrl = this.controller?.props?.audioUrl || './track_g.mp3';
    const arr = String(this.controller?.props?.arrangement || 'classic');
    if (arr === 'musicbox' || arr === 'jazz') {
      const key = rawUrl.includes('track_c') ? 'C' : 'G';
      return { url: synthCarolDataUri({ key, arrangement: arr }), keyId: `${key}:${arr}` };
    }
    // The data model holds the logical name; the file sits next to the script.
    const file = String(rawUrl).includes('track_c') ? 'track_c.mp3' : 'track_g.mp3';
    return { url: new URL(file, import.meta.url).href, keyId: `${rawUrl}:classic` };
  }

  _spawnChimneySparks(cx, cy, color) {
    for (let k = 0; k < 14; k++) {
      const ang = -Math.PI * (0.12 + 0.76 * (((k * 17) % 14) / 14));
      const spd = 48 + (k % 5) * 24;
      this._sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        life: 0.85,
        maxLife: 0.85,
        r: 1.8 + (k % 3) * 0.9,
        color: k % 2 === 0 ? '#ffd86b' : color,
      });
    }
    if (this._sparks.length > 90) this._sparks.splice(0, this._sparks.length - 90);
  }

  firstUpdated() {
    this._paths = this._buildCachedPaths();
    const { url, keyId } = this._resolveEffectiveAudioUrl();
    this._lastAudioUrl = url;
    this._lastArrangementKey = keyId;
    const audio = this.renderRoot?.querySelector('audio');
    if (audio) {
      audio.src = url;
      audio.loop = Boolean(this.controller?.props?.loop);
    }
    this._startLoop();
  }

  updated() {
    const { url: nextUrl, keyId: nextKey } = this._resolveEffectiveAudioUrl();
    const audio = this.renderRoot?.querySelector('audio');
    if (audio) {
      audio.loop = Boolean(this.controller?.props?.loop);
    }
    if (audio && this._lastArrangementKey && nextKey !== this._lastArrangementKey) {
      const wasPlaying = !audio.paused || Boolean(this._pendingMetaHandler && this._wantPlay);
      this._wantPlay = wasPlaying;
      const savedT = audio.currentTime || 0;
      this._lastAudioUrl = nextUrl;
      this._lastArrangementKey = nextKey;
      if (this._pendingMetaHandler) {
        audio.removeEventListener('loadedmetadata', this._pendingMetaHandler);
        this._pendingMetaHandler = null;
      }
      const onMeta = () => {
        this._pendingMetaHandler = null;
        audio.currentTime = Math.min(savedT, Math.max(0, (audio.duration || 16) - 0.05));
        if (this._wantPlay) audio.play().catch(() => {});
      };
      this._pendingMetaHandler = onMeta;
      audio.addEventListener('loadedmetadata', onMeta, { once: true });
      audio.src = nextUrl;
      audio.load();
    } else if (audio && !this._lastArrangementKey) {
      this._lastAudioUrl = nextUrl;
      this._lastArrangementKey = nextKey;
      audio.src = nextUrl;
    }
  }

  _ensureAudioGraph(audioEl) {
    if (this._audioCtx) {
      if (this._audioCtx.state === 'suspended') {
        this._audioCtx.resume().catch(() => {});
      }
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this._audioCtx = new Ctx();
      this._analyser = this._audioCtx.createAnalyser();
      // 2048 FFT gives ~23.4 Hz/bin at 48 kHz so log bars 40..160 Hz resolve independently
      this._analyser.fftSize = 2048;
      // Zero hardware per-frame smoothing: our dt-based _iir() is frame-rate independent (60/120 Hz)
      this._analyser.smoothingTimeConstant = 0.0;
      this._sourceNode = this._audioCtx.createMediaElementSource(audioEl);
      this._sourceNode.connect(this._analyser);
      this._analyser.connect(this._audioCtx.destination);
      this._freqBuf = new Uint8Array(this._analyser.frequencyBinCount);
    } catch {
      // MediaElementSource may fail if element already connected
    }
  }

  _iir(cur, target, dt) {
    const tau = target > cur ? 0.02 : 0.14; // exact 0.02 s attack, 0.14 s release floors
    const alpha = 1 - Math.exp(-dt / tau);
    return cur + alpha * (target - cur);
  }

  _bandAvg(minHz, maxHz) {
    if (!this._audioCtx || !this._freqBuf) return 0;
    const nyquist = this._audioCtx.sampleRate / 2;
    const hzPerBin = nyquist / this._freqBuf.length;
    const i0 = Math.max(0, Math.floor(minHz / hzPerBin));
    const i1 = Math.min(this._freqBuf.length - 1, Math.max(i0, Math.ceil(maxHz / hzPerBin)));
    let sum = 0;
    for (let i = i0; i <= i1; i++) sum += this._freqBuf[i];
    return sum / ((i1 - i0 + 1) * 255);
  }

  _startLoop() {
    const draw = (nowMs) => {
      this._raf = requestAnimationFrame(draw);
      const dt = this._lastFrameMs ? Math.min(0.05, (nowMs - this._lastFrameMs) / 1000) : 0.016;
      this._lastFrameMs = nowMs;

      const canvas = this.renderRoot?.querySelector('canvas');
      const audio = this.renderRoot?.querySelector('audio');
      const props = this.controller?.props;
      if (!canvas || !props) return;

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let rawBass = 0, rawMid = 0, rawHigh = 0;
      const t = audio ? audio.currentTime || 0 : 0;
      const playing = Boolean(audio && !audio.paused);
      // Nothing moves unless the music is playing.
      if (playing) this._clock += dt;

      if (playing && this._analyser && this._freqBuf) {
        this._analyser.getByteFrequencyData(this._freqBuf);
        rawBass = this._bandAvg(35, 210);
        rawMid = this._bandAvg(210, 2200);
        rawHigh = this._bandAvg(2200, 9000);
        for (let i = 0; i < 24; i++) {
          const f0 = 40 * Math.pow(225, i / 24);
          const f1 = 40 * Math.pow(225, (i + 1) / 24);
          const rawBin = Math.max(0.05, this._bandAvg(f0, f1));
          this._bars[i] = this._iir(this._bars[i], rawBin, dt);
        }
      } else {
        for (let i = 0; i < 24; i++) {
          this._bars[i] = this._iir(this._bars[i], reduced ? 0.16 : 0.07, dt);
        }
      }

      this._bass = this._iir(this._bass, rawBass, dt);
      this._mid = this._iir(this._mid, rawMid, dt);
      this._high = this._iir(this._high, rawHigh, dt);

      const mood = String(props.mood || 'aurora');
      if (mood !== this._skyMood) {
        const curSnap = [0, 1, 2].map((k) => [
          this._skyFrom[k][0] + (this._skyTo[k][0] - this._skyFrom[k][0]) * this._skyFade,
          this._skyFrom[k][1] + (this._skyTo[k][1] - this._skyFrom[k][1]) * this._skyFade,
          this._skyFrom[k][2] + (this._skyTo[k][2] - this._skyFrom[k][2]) * this._skyFade,
        ]);
        this._skyFrom = curSnap;
        this._skyTo = SKY_PALETTES[mood] || SKY_PALETTES.aurora;
        this._skyMood = mood;
        this._skyFade = reduced ? 1 : 0;
      } else if (this._skyFade < 1) {
        this._skyFade = Math.min(1, this._skyFade + dt / 0.35);
      }

      const bar = Math.min(8, Math.floor(t / 2.0) + (playing || t > 0 ? 1 : 0));
      if (bar !== this._lastBarReported) {
        this._lastBarReported = bar;
        this.dispatchEvent(new CustomEvent('santa-bar-change', {
          bubbles: true, composed: true, detail: { bar, t },
        }));
      }

      if (props.enableStressTelemetry && playing) {
        this.dispatchEvent(new CustomEvent('santa-fft-sample', {
          bubbles: true,
          composed: true,
          detail: { t, bass: this._bass, mid: this._mid, high: this._high, nowMs },
        }));
      }

      // Subtle ambient bass glow on the cinema canvas frame (safe, smoothed via 20ms/140ms IIR)
      if (!reduced) {
        canvas.style.setProperty('--stage-glow-blur', `${(18 + this._bass * 32).toFixed(1)}px`);
        canvas.style.setProperty('--stage-glow-alpha', `${(0.12 + this._bass * 0.34).toFixed(3)}`);
      }

      // Reset landed-house spark bitmask when track loops back to 0
      if (t < this._prevAudioT - 1.0) {
        this._landedHouseBits = 0;
      }
      this._prevAudioT = t;

      this._paint(canvas, {
        t,
        nowSec: this._clock,
        playing,
        reduced,
        mood,
        houseCount: Math.max(3, Math.min(8, Math.round(Number(props.houseCount ?? 6)))),
        pendingBar: Math.round(Number(props.pendingBar ?? 0)),
        pendingLabel: String(props.pendingLabel || ''),
        skyDrops: String(props.skyDrops || 'snow'),
        dropDensity: Math.max(0.5, Math.min(3.0, Number(props.dropDensity ?? 1.0))),
        bannerText: String(props.bannerText || ''),
        arrangement: String(props.arrangement || 'classic'),
        bass: reduced ? 0.22 : this._bass,
        mid: reduced ? 0.22 : this._mid,
        high: reduced ? 0.22 : this._high,
        sr: this._audioCtx?.sampleRate || 0,
        dt: playing ? dt : 0,
      });
    };
    this._raf = requestAnimationFrame(draw);
  }

  _drawHouse(ctx, style, cx, x0, hw, lit, st, idx) {
    const baseY = 342;
    const wallY = 252;
    const wallH = baseY - wallY;

    // Chimney + gentle hearth smoke puffs when lit
    const chimX = style.arch === 'turret' ? cx + hw * 0.22 : cx - 10;
    const chimTop = style.arch === 'mansard' ? 198 : 204;
    if (lit && !st.reduced) {
      for (let p = 0; p < 3; p++) {
        const age = (st.nowSec * 0.45 + p * 0.33 + idx * 0.17) % 1;
        const sx = chimX + 10 + Math.sin(age * 4 + idx) * 6 + age * 10;
        const sy = chimTop - 6 - age * 34;
        const sr = 4 + age * 8;
        ctx.fillStyle = `rgba(218, 234, 255, ${(0.22 * (1 - age)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#5c3c4c';
    ctx.fillRect(chimX, chimTop, 20, 36);
    ctx.fillStyle = '#472c3a';
    ctx.fillRect(chimX + 13, chimTop, 7, 36);
    ctx.fillStyle = '#eef6ff';
    ctx.fillRect(chimX - 3, chimTop - 3, 26, 6);

    // Wall gradient for depth
    const wg = ctx.createLinearGradient(x0, wallY, x0 + hw, wallY);
    wg.addColorStop(0, style.wall);
    wg.addColorStop(0.75, style.wall);
    wg.addColorStop(1, style.wallDark);
    ctx.fillStyle = wg;
    ctx.fillRect(x0, wallY, hw, wallH);
    ctx.strokeStyle = '#0e182d';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x0, wallY, hw, wallH);

    // Architectural roof + signature Victorian trim
    ctx.fillStyle = style.roof;
    if (style.arch === 'mansard') {
      ctx.beginPath();
      ctx.moveTo(x0 - 6, wallY + 2);
      ctx.lineTo(x0 + 8, 220);
      ctx.lineTo(x0 + hw - 8, 220);
      ctx.lineTo(x0 + hw + 6, wallY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#eef6ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x0 - 6, wallY + 2);
      ctx.lineTo(x0 + 8, 220);
      ctx.lineTo(x0 + hw - 8, 220);
      ctx.lineTo(x0 + hw + 6, wallY + 2);
      ctx.stroke();
      // Arched dormer
      ctx.fillStyle = '#2d4570';
      ctx.beginPath();
      ctx.arc(cx, 236, 11, Math.PI, 0);
      ctx.lineTo(cx + 11, 246);
      ctx.lineTo(cx - 11, 246);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = lit ? '#ffdc80' : '#152542';
      ctx.beginPath();
      ctx.arc(cx, 237, 7, Math.PI, 0);
      ctx.lineTo(cx + 7, 245);
      ctx.lineTo(cx - 7, 245);
      ctx.closePath();
      ctx.fill();
    } else if (style.arch === 'turret') {
      // Main gable + corner spire turret
      ctx.beginPath();
      ctx.moveTo(x0 - 5, wallY + 2);
      ctx.lineTo(cx + 6, 222);
      ctx.lineTo(x0 + hw + 5, wallY + 2);
      ctx.closePath();
      ctx.fill();
      // Turret tower on left corner
      const tx = x0 + 13;
      ctx.fillStyle = style.wallDark;
      ctx.fillRect(x0 - 2, 228, 28, wallH + 24);
      ctx.fillStyle = '#182847';
      ctx.beginPath();
      ctx.moveTo(x0 - 6, 230);
      ctx.lineTo(tx, 192);
      ctx.lineTo(x0 + 30, 230);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#eef6ff';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x0 - 6, 230);
      ctx.lineTo(tx, 192);
      ctx.lineTo(x0 + 30, 230);
      ctx.stroke();
      ctx.fillStyle = lit ? '#ffda78' : '#14233e';
      ctx.fillRect(tx - 4, 238, 8, 13);
    } else {
      const peakY = style.arch === 'tudor' ? 214 : 220;
      ctx.beginPath();
      ctx.moveTo(x0 - 6, wallY + 2);
      ctx.lineTo(cx, peakY);
      ctx.lineTo(x0 + hw + 6, wallY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#eef6ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x0 - 6, wallY + 2);
      ctx.lineTo(cx, peakY);
      ctx.lineTo(x0 + hw + 6, wallY + 2);
      ctx.stroke();

      if (style.arch === 'tudor') {
        // Dark timber cross-beams
        ctx.strokeStyle = '#241a15';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(x0 + 3, wallY + 34);
        ctx.lineTo(x0 + hw - 3, wallY + 34);
        ctx.moveTo(cx, wallY + 2);
        ctx.lineTo(cx, wallY + 34);
        ctx.moveTo(x0 + 8, wallY + 4);
        ctx.lineTo(cx - 2, wallY + 34);
        ctx.moveTo(x0 + hw - 8, wallY + 4);
        ctx.lineTo(cx + 2, wallY + 34);
        ctx.stroke();
      } else if (style.arch === 'clock') {
        // Illuminated brass gable clock
        ctx.fillStyle = lit ? '#fff0bd' : '#253759';
        ctx.strokeStyle = '#d4a346';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, 239, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#1d2740';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, 239);
        ctx.lineTo(cx, 233);
        ctx.moveTo(cx, 239);
        ctx.lineTo(cx + 4.5, 240);
        ctx.stroke();
      } else if (style.arch === 'georgian') {
        // Classic dormer roundel
        ctx.fillStyle = lit ? '#ffd978' : '#162745';
        ctx.strokeStyle = '#dcebff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, 239, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Glinting eave icicles along roofline
    ctx.fillStyle = 'rgba(218, 240, 255, 0.85)';
    const icicleCount = Math.max(5, Math.floor(hw / 14));
    for (let k = 0; k < icicleCount; k++) {
      const ix = x0 + 4 + (k * (hw - 8)) / (icicleCount - 1);
      const ih = 5 + ((k + idx) % 3) * 2.5;
      ctx.beginPath();
      ctx.moveTo(ix - 2.2, wallY + 2);
      ctx.lineTo(ix + 2.2, wallY + 2);
      ctx.lineTo(ix, wallY + 2 + ih);
      ctx.closePath();
      ctx.fill();
    }

    // Windows with warm glow & miniature parlour Christmas tree!
    const winW = Math.min(25, hw * 0.24);
    const winH = 26;
    const winPositions = [cx - hw * 0.34, cx + hw * 0.10];
    for (let wIdx = 0; wIdx < 2; wIdx++) {
      const wx = winPositions[wIdx];
      const wy = 268;
      if (lit) {
        const wgGlow = ctx.createRadialGradient(wx + winW / 2, wy + winH / 2, 2, wx + winW / 2, wy + winH / 2, 24);
        wgGlow.addColorStop(0, '#fff2b5');
        wgGlow.addColorStop(0.55, '#ffb84d');
        wgGlow.addColorStop(1, 'rgba(255, 174, 66, 0)');
        ctx.fillStyle = wgGlow;
        ctx.fillRect(wx - 8, wy - 8, winW + 16, winH + 16);
      }
      ctx.fillStyle = lit ? '#ffda79' : '#122038';
      ctx.fillRect(wx, wy, winW, winH);
      // Parlour tree silhouette in right window when lit
      if (lit && wIdx === 1 && this._paths) {
        ctx.save();
        ctx.translate(wx + winW / 2, wy + winH - 9);
        ctx.fillStyle = '#1d5738';
        ctx.fill(this._paths.miniTree);
        ctx.fillStyle = '#fff5b8';
        ctx.beginPath();
        ctx.arc(0, -14, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Window mullions + snowy sill
      ctx.strokeStyle = '#1b2b4a';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(wx, wy, winW, winH);
      ctx.beginPath();
      ctx.moveTo(wx + winW / 2, wy);
      ctx.lineTo(wx + winW / 2, wy + winH);
      ctx.moveTo(wx, wy + winH / 2);
      ctx.lineTo(wx + winW, wy + winH / 2);
      ctx.stroke();
      ctx.fillStyle = '#e8f3ff';
      ctx.fillRect(wx - 2, wy + winH, winW + 4, 3);
    }

    // Baker's scalloped awning OR panelled Victorian door with festive wreath
    if (style.arch === 'bakery') {
      const awY = 304;
      const stripes = 6;
      const sw = (hw - 12) / stripes;
      for (let s = 0; s < stripes; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#cf2b3e' : '#f5ebd6';
        ctx.fillRect(x0 + 6 + s * sw, awY, sw + 0.5, 9);
        ctx.beginPath();
        ctx.arc(x0 + 6 + s * sw + sw / 2, awY + 9, sw / 2, 0, Math.PI);
        ctx.fill();
      }
      ctx.fillStyle = lit ? '#ffd470' : '#182845';
      ctx.fillRect(x0 + 10, awY + 13, hw - 20, 22);
    } else {
      const dw = 18, dh = 30;
      ctx.fillStyle = '#331c1a';
      ctx.fillRect(cx - dw / 2, baseY - dh, dw, dh);
      ctx.strokeStyle = '#d4a652';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(cx - dw / 2, baseY - dh, dw, dh);
      // Tiny green wreath + red bow
      ctx.strokeStyle = '#2db87a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, baseY - dh + 11, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e53e54';
      ctx.fillRect(cx - 1.5, baseY - dh + 14.5, 3, 2.5);
    }

    // Warm radial snow light spill + wet-cobble shimmer reflections beneath lit windows
    if (lit) {
      const glowA = 0.24 + st.high * 0.16;
      const sg = ctx.createRadialGradient(cx, baseY + 4, 4, cx, baseY + 4, hw * 0.65);
      sg.addColorStop(0, `rgba(255, 214, 120, ${glowA.toFixed(3)})`);
      sg.addColorStop(1, 'rgba(255, 214, 120, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 6, hw * 0.65, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle shimmering cobble reflection streaks
      ctx.fillStyle = `rgba(255, 232, 162, ${(0.18 + st.high * 0.14).toFixed(3)})`;
      for (let r = 0; r < 3; r++) {
        const rx = cx - hw * 0.28 + r * hw * 0.24 + (st.reduced ? 0 : Math.sin(st.nowSec * 2.4 + idx + r) * 2.5);
        ctx.fillRect(rx, baseY + 5 + r * 4, hw * 0.14, 1.8);
      }
    }
  }

  _drawStreetlamp(ctx, x, bass) {
    const baseY = 344;
    ctx.strokeStyle = '#18243b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - 54);
    ctx.stroke();
    ctx.fillStyle = '#18243b';
    ctx.fillRect(x - 5, baseY - 4, 10, 5);
    // Lantern halo breathing with bass
    const r = 20 + bass * 13;
    const lg = ctx.createRadialGradient(x, baseY - 58, 2, x, baseY - 58, r);
    lg.addColorStop(0, 'rgba(255, 232, 152, 0.85)');
    lg.addColorStop(0.5, 'rgba(255, 198, 92, 0.26)');
    lg.addColorStop(1, 'rgba(255, 198, 92, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(x, baseY - 58, r, 0, Math.PI * 2);
    ctx.fill();
    // Lantern glass & cap
    ctx.fillStyle = '#fff0b3';
    ctx.fillRect(x - 3.5, baseY - 63, 7, 9);
    ctx.fillStyle = '#18243b';
    ctx.beginPath();
    ctx.moveTo(x - 6, baseY - 63);
    ctx.lineTo(x, baseY - 70);
    ctx.lineTo(x + 6, baseY - 63);
    ctx.closePath();
    ctx.fill();
  }

  _paint(canvas, st) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = 840, H = 400;

    // 1. Smoothly cross-faded 3-stop winter sky gradient
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, lerpRgb(this._skyFrom[0], this._skyTo[0], this._skyFade));
    g.addColorStop(0.55, lerpRgb(this._skyFrom[1], this._skyTo[1], this._skyFade));
    g.addColorStop(1, lerpRgb(this._skyFrom[2], this._skyTo[2], this._skyFade));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 2. Twinkling starfield
    for (const s of this._stars) {
      const tw = st.reduced ? 0.72 : 0.45 + 0.45 * Math.sin(st.nowSec * 1.8 + s.phase);
      ctx.fillStyle = `rgba(255, 248, 224, ${(tw * (st.mood === 'starlight' ? 1.0 : 0.82)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.sparkle) {
        const sp = 3.5 + st.high * 3;
        ctx.strokeStyle = `rgba(255, 245, 200, ${(tw * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(s.x - sp, s.y); ctx.lineTo(s.x + sp, s.y);
        ctx.moveTo(s.x, s.y - sp); ctx.lineTo(s.x, s.y + sp);
        ctx.stroke();
      }
    }

    // 3. Dual Northern Lights aurora ribbons
    if (st.mood !== 'starlight') {
      ctx.save();
      const aurAlpha = (st.mood === 'blizzard' ? 0.11 : 0.16) + st.mid * 0.22;
      const ag = ctx.createLinearGradient(20, 0, 820, 0);
      ag.addColorStop(0, 'rgba(46,240,180,0)');
      ag.addColorStop(0.32, `rgba(46,240,180,${aurAlpha.toFixed(3)})`);
      ag.addColorStop(0.65, `rgba(105,184,255,${(aurAlpha * 0.92).toFixed(3)})`);
      ag.addColorStop(1, 'rgba(166,125,255,0)');
      ctx.fillStyle = ag;
      const lift = st.bass * 18;
      ctx.beginPath();
      ctx.moveTo(15, 74 - lift);
      ctx.quadraticCurveTo(220, 12 - lift, 430, 58);
      ctx.quadraticCurveTo(640, 96, 825, 36 - lift * 0.5);
      ctx.lineTo(825, 108);
      ctx.quadraticCurveTo(580, 134, 420, 96);
      ctx.quadraticCurveTo(200, 124, 15, 110);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4. Crescent moon with bass-reactive halo + golden Beat-Countdown Ring on pending transitions!
    const moonR = 40 + st.bass * 16;
    const mg = ctx.createRadialGradient(744, 54, 10, 744, 54, moonR);
    mg.addColorStop(0, 'rgba(255,246,209,0.68)');
    mg.addColorStop(1, 'rgba(255,246,209,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(744, 54, moonR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6d1';
    ctx.beginPath();
    ctx.arc(744, 54, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lerpRgb(this._skyFrom[0], this._skyTo[0], this._skyFade);
    ctx.beginPath();
    ctx.arc(753, 47, 18, 0, Math.PI * 2);
    ctx.fill();

    if (st.pendingBar > 0 && st.playing) {
      const targetSecM = (st.pendingBar - 1) * 2.0;
      const remSecM = targetSecM >= st.t ? targetSecM - st.t : (16.0 - st.t) + targetSecM;
      const fracM = Math.max(0, Math.min(1, 1 - remSecM / 2.0));
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 198, 92, 0.25)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(744, 54, 29, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffd86b';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(744, 54, 29, -Math.PI / 2, -Math.PI / 2 + fracM * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Distant snowy hills (cached Path2D)
    if (this._paths) {
      ctx.fillStyle = '#14284d';
      ctx.fill(this._paths.hillsBack);
      ctx.fillStyle = '#1b3563';
      ctx.fill(this._paths.hillsMid);
    }

    // 6. 24-bar IIR-smoothed log-spaced live FFT backdrop
    const bars = 24;
    const bw = (W - 60) / bars;
    for (let i = 0; i < bars; i++) {
      const bh = this._bars[i] * 86;
      ctx.fillStyle = i < 8 ? 'rgba(45,184,122,0.26)' : i < 16 ? 'rgba(245,198,92,0.26)' : 'rgba(105,184,255,0.26)';
      ctx.fillRect(30 + i * bw + 2, 266 - bh, bw - 4, bh);
    }

    // 7. Victorian street of 3..8 distinct architectural houses + falling parcels
    const count = st.houseCount;
    const padX = 28;
    const slotW = (W - padX * 2) / count;
    const hw = Math.min(112, slotW - 14);
    for (let i = 0; i < count; i++) {
      const style = HOUSE_STYLES[i % HOUSE_STYLES.length];
      const cx = padX + slotW * (i + 0.5);
      const x0 = cx - hw / 2;
      const tLand = 2.0 + (12.0 / count) * i;
      const lit = st.reduced || st.t >= tLand;
      this._drawHouse(ctx, style, cx, x0, hw, lit, st, i);

      // Parabolic parcel drop + landing squash + chimney firework spark burst!
      const tDrop = tLand - 0.50;
      if (!st.reduced && st.playing && st.t >= tLand && !(this._landedHouseBits & (1 << i))) {
        this._landedHouseBits |= (1 << i);
        this._spawnChimneySparks(cx, 202, style.gift);
      }
      if (!st.reduced && st.t >= tDrop && st.t <= tLand + 0.22) {
        if (st.t <= tLand + 0.08) {
          const u = Math.min(1, (st.t - tDrop) / 0.50);
          const py = 108 + u * u * 96;
          const sx = u > 0.88 ? 1.38 : 1.0;
          const sy = u > 0.88 ? 0.62 : 1.0;
          ctx.save();
          ctx.translate(cx, py);
          ctx.scale(sx, sy);
          ctx.fillStyle = style.gift;
          ctx.fillRect(-11, -9, 22, 18);
          ctx.strokeStyle = '#0a1224';
          ctx.lineWidth = 1.3;
          ctx.strokeRect(-11, -9, 22, 18);
          ctx.fillStyle = '#ffd452';
          ctx.fillRect(-2.2, -9, 4.4, 18);
          ctx.fillRect(-11, -2.2, 22, 4.4);
          ctx.restore();
        }
        if (st.t >= tLand - 0.04) {
          const ringU = Math.min(1, (st.t - (tLand - 0.04)) / 0.26);
          ctx.strokeStyle = `rgba(255, 224, 128, ${(0.85 * (1 - ringU)).toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(cx, 204, 8 + ringU * 26, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Render & step Chimney Impact Fireworks particles (wind-driven by mood!)
    if (this._sparks.length > 0) {
      const windX = st.mood === 'blizzard' ? 75 : st.mood === 'starlight' ? 6 : 22;
      for (let sIdx = this._sparks.length - 1; sIdx >= 0; sIdx--) {
        const sp = this._sparks[sIdx];
        sp.life -= st.dt;
        if (sp.life <= 0) {
          this._sparks.splice(sIdx, 1);
          continue;
        }
        sp.vx += windX * st.dt;
        sp.vy += 125 * st.dt; // gentle gravity arc
        sp.x += sp.vx * st.dt;
        sp.y += sp.vy * st.dt;
        const alpha = Math.max(0, sp.life / sp.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 8. Snowy cobblestone terrace + 3 Victorian streetlamps + foreground framing pines
    const snowG = ctx.createLinearGradient(0, 340, 0, 368);
    snowG.addColorStop(0, '#eef6ff');
    snowG.addColorStop(1, '#bfd7f5');
    ctx.fillStyle = snowG;
    ctx.fillRect(0, 342, W, 24);

    for (const lx of [146, 420, 694]) {
      this._drawStreetlamp(ctx, lx, st.bass);
    }

    if (this._paths) {
      ctx.save();
      ctx.translate(16, 336);
      ctx.fillStyle = '#0d2238';
      ctx.fill(this._paths.pine);
      ctx.restore();
      ctx.save();
      ctx.translate(824, 336);
      ctx.fillStyle = '#0d2238';
      ctx.fill(this._paths.pine);
      ctx.restore();
    }

    // 9. Santa's ornate sleigh + 3 articulated galloping reindeer
    const prog = st.reduced ? 0.35 : Math.min(1, st.t / 16.0);
    const sx = 34 + prog * 776;
    const sy = 108 - st.bass * 15 - (prog > 0.82 ? (prog - 0.82) * 250 : 0);
    ctx.save();
    ctx.translate(sx, sy);

    // Glowing sine-wave stardust ribbon trailing behind sleigh (ripples with live treble!)
    const tg = ctx.createLinearGradient(-130, 0, -10, 0);
    tg.addColorStop(0, 'rgba(255,216,107,0)');
    tg.addColorStop(0.55, 'rgba(130,235,255,0.48)');
    tg.addColorStop(1, 'rgba(255,216,107,0.88)');
    ctx.strokeStyle = tg;
    ctx.lineWidth = 4.2 + st.high * 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const ribAmp = st.reduced ? 2 : 3.5 + st.high * 11;
    for (let rx = -130; rx <= -12; rx += 6) {
      const u = (rx + 130) / 118;
      const ry = 13 + Math.sin(rx * 0.11 + st.nowSec * 9.5) * ribAmp * (1 - u * 0.45);
      if (rx === -130) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();

    // Reins to reindeer
    ctx.strokeStyle = 'rgba(245, 198, 92, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(30, -2);
    ctx.lineTo(148, 2);
    ctx.stroke();

    // Sleigh runner & body (cached Path2D)
    if (this._paths) {
      ctx.strokeStyle = '#f5c65c';
      ctx.lineWidth = 3;
      ctx.stroke(this._paths.sleighRunner);
      ctx.fillStyle = '#cf2038';
      ctx.fill(this._paths.sleighBody);
      ctx.strokeStyle = '#f5c65c';
      ctx.lineWidth = 1.4;
      ctx.stroke(this._paths.sleighBody);
    }
    // Toy sack + Santa
    ctx.fillStyle = '#8b5733';
    ctx.beginPath();
    ctx.ellipse(-6, -3, 11, 9, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd8bc';
    ctx.beginPath();
    ctx.arc(17, -10, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(18, -6, 4.5, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#d4243b';
    ctx.beginPath();
    ctx.moveTo(11, -13);
    ctx.lineTo(18, -24);
    ctx.lineTo(24, -13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(18, -24, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // 3 articulated galloping reindeer
    for (let r = 0; r < 3; r++) {
      const rx = 68 + r * 38;
      const phase = st.reduced ? 0 : st.t * Math.PI * 4 + r * 1.15;
      const gallopY = st.reduced ? 0 : Math.sin(phase) * 3.8;
      const legSwing = st.reduced ? 0.25 : Math.sin(phase) * 0.65;

      ctx.save();
      ctx.translate(rx, 4 + gallopY);
      // Articulated front & back legs
      ctx.strokeStyle = '#8c5834';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      // Rear legs
      ctx.moveTo(-7, 3); ctx.lineTo(-9 - legSwing * 7, 13);
      ctx.moveTo(-5, 3); ctx.lineTo(-6 + legSwing * 6, 13);
      // Front legs
      ctx.moveTo(6, 3); ctx.lineTo(8 + legSwing * 8, 12);
      ctx.moveTo(8, 3); ctx.lineTo(10 - legSwing * 6, 12);
      ctx.stroke();
      // Body & head
      ctx.fillStyle = '#ab7147';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(12, -5.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      // Antlers
      ctx.strokeStyle = '#6e4527';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(11, -9); ctx.lineTo(9, -16);
      ctx.moveTo(10, -13); ctx.lineTo(6, -15);
      ctx.moveTo(13, -9); ctx.lineTo(15, -16);
      ctx.stroke();
      // Rudolph's glowing red nose on lead reindeer
      if (r === 2) {
        const nr = 3 + st.high * 2.5;
        const ng = ctx.createRadialGradient(17, -5, 1, 17, -5, nr * 2.4);
        ng.addColorStop(0, 'rgba(255, 70, 92, 0.95)');
        ng.addColorStop(1, 'rgba(255, 70, 92, 0)');
        ctx.fillStyle = ng;
        ctx.beginPath();
        ctx.arc(17, -5, nr * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff3b4e';
        ctx.beginPath();
        ctx.arc(17, -5, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    // 10. 3-depth snowfall OR agent-choreographed sky drops (chocolates, candy canes, sweets, stars, gifts, gingerbread!)
    const snowSpeed = (st.mood === 'blizzard' ? 2.15 : 1.0) * Math.min(1.6, 0.7 + st.dropDensity * 0.35);
    const dropKind = st.skyDrops || 'snow';
    const activeCount = Math.min(this._snow.length, Math.max(24, Math.round(this._snow.length * Math.min(1.0, 0.55 + st.dropDensity * 0.25))));
    for (let idx = 0; idx < activeCount; idx++) {
      const f = this._snow[idx];
      if (!st.reduced && st.playing) {
        f.y = (f.y + f.vy * snowSpeed * st.dt) % 344;
        f.x = (f.x + f.vx * snowSpeed * st.dt + W) % W;
      } else if (!st.reduced && dropKind !== 'snow') {
        // Keep festive sky treats gently drifting even when audio is paused so the viewer sees them instantly!
        f.y = (f.y + f.vy * 0.55 * st.dt) % 344;
        f.x = (f.x + f.vx * 0.55 * st.dt + W) % W;
      }

      if (dropKind === 'snow') {
        ctx.fillStyle = `rgba(238, 246, 255, ${f.alpha})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Keep distant layer as subtle snow for depth; layers 1 & 2 render crisp vector treats!
        if (f.layer === 0) {
          ctx.fillStyle = `rgba(238, 246, 255, ${f.alpha * 0.7})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        const treat = dropKind === 'sweets'
          ? (idx % 3 === 0 ? 'chocolates' : idx % 3 === 1 ? 'candycane' : 'candy')
          : dropKind;
        const rot = st.reduced ? (idx * 0.6) : (idx * 0.6 + st.nowSec * (idx % 2 === 0 ? 1.1 : -0.9));
        const sc = f.layer === 2 ? 1.25 : 0.92;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(rot);
        ctx.scale(sc, sc);
        if (treat === 'chocolates') {
          // Foil-wrapped milk chocolate bar / truffle square
          ctx.fillStyle = '#4e2715';
          ctx.strokeStyle = '#d4a346';
          ctx.lineWidth = 1.2;
          ctx.fillRect(-7, -5, 14, 10);
          ctx.strokeRect(-7, -5, 14, 10);
          ctx.fillStyle = '#6d381e';
          ctx.fillRect(-5, -3.2, 4, 2.8);
          ctx.fillRect(1, -3.2, 4, 2.8);
          ctx.fillRect(-5, 0.6, 4, 2.8);
          ctx.fillRect(1, 0.6, 4, 2.8);
          // Gold foil wrapper corner
          ctx.fillStyle = '#f5c65c';
          ctx.beginPath();
          ctx.moveTo(2, -5); ctx.lineTo(7, -5); ctx.lineTo(7, 0); ctx.closePath();
          ctx.fill();
        } else if (treat === 'candycane') {
          // Striped red & white candy cane
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 7); ctx.lineTo(0, -3);
          ctx.arc(3.5, -3, 3.5, Math.PI, 0, false);
          ctx.stroke();
          ctx.strokeStyle = '#e53147';
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(0, 7); ctx.lineTo(0, -3);
          ctx.arc(3.5, -3, 3.5, Math.PI, 0, false);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (treat === 'candy') {
          // Wrapped peppermint sweet
          const cCol = idx % 2 === 0 ? '#e53e54' : '#2db87a';
          ctx.fillStyle = cCol;
          ctx.beginPath();
          ctx.moveTo(-10, -4); ctx.lineTo(-5, 0); ctx.lineTo(-10, 4); ctx.closePath();
          ctx.moveTo(10, -4); ctx.lineTo(5, 0); ctx.lineTo(10, 4); ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fff5f7';
          ctx.beginPath();
          ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = cCol;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-4, -2); ctx.lineTo(4, 2);
          ctx.moveTo(-2, 4); ctx.lineTo(2, -4);
          ctx.stroke();
        } else if (treat === 'stars') {
          ctx.fillStyle = '#ffe078';
          ctx.beginPath();
          for (let p = 0; p < 5; p++) {
            const a1 = (p * 4 * Math.PI) / 5 - Math.PI / 2;
            const px = Math.cos(a1) * 6.5, py = Math.sin(a1) * 6.5;
            if (p === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else if (treat === 'gingerbread') {
          ctx.fillStyle = '#b86b35';
          ctx.beginPath();
          ctx.arc(0, -4.5, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(-3.5, -1.5, 7, 6.5);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-1, 0, 2, 1.5);
          ctx.fillRect(-1, 2.5, 2, 1.5);
        } else {
          // Mini wrapped gift boxes
          ctx.fillStyle = idx % 2 === 0 ? '#e53e54' : '#2db87a';
          ctx.fillRect(-5.5, -5, 11, 10);
          ctx.fillStyle = '#f5c65c';
          ctx.fillRect(-1.2, -5, 2.4, 10);
          ctx.fillRect(-5.5, -1.2, 11, 2.4);
        }
        ctx.restore();
      }
    }

    // Optional agent-authored sky banner pill (top-right, away from countdown HUD)
    if (st.bannerText) {
      ctx.save();
      ctx.font = '700 11.5px ui-monospace, monospace';
      const tw = Math.min(340, ctx.measureText(st.bannerText).width + 26);
      ctx.fillStyle = 'rgba(12, 24, 52, 0.86)';
      ctx.strokeStyle = '#79f2b8';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(W - tw - 16, 14, tw, 28, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d4ffea';
      ctx.textAlign = 'center';
      ctx.fillText(st.bannerText.slice(0, 44), W - tw / 2 - 16, 32);
      ctx.restore();
    }

    // 11. Golden Bar-Quantisation Countdown HUD (when an agent Express plan is queued)
    if (st.pendingBar > 0 && st.playing) {
      const targetSec = (st.pendingBar - 1) * 2.0;
      const remSec = targetSec >= st.t ? targetSec - st.t : (16.0 - st.t) + targetSec;
      const remBeats = Math.max(1, Math.ceil(remSec / 0.5));
      const frac = Math.max(0, Math.min(1, 1 - remSec / 2.0));
      ctx.save();
      ctx.fillStyle = 'rgba(8, 17, 36, 0.86)';
      ctx.strokeStyle = '#f5c65c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(14, 14, 312, 42, 10);
      ctx.fill();
      ctx.stroke();

      // Countdown ring
      ctx.strokeStyle = 'rgba(245, 198, 92, 0.25)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(36, 35, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#f5c65c';
      ctx.beginPath();
      ctx.arc(36, 35, 12, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff3c4';
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(remBeats), 36, 39);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#f5c65c';
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText(`Change coming at bar ${st.pendingBar}`, 56, 31);
      ctx.fillStyle = '#d4e4ff';
      ctx.font = '500 10.5px ui-monospace, monospace';
      ctx.fillText(`In ${remSec.toFixed(1)} seconds`, 56, 46);
      ctx.restore();
    }

  }

  render() {
    const props = this.controller?.props;
    if (!props) return nothing;
    return html`
      <div class="santa-wrap">
        <canvas
          width="840"
          height="366"
          role="img"
          aria-label=${props.title || 'Santa flying over Victorian rooftops, moving with the music'}
        ></canvas>
        <audio
          controls
          crossorigin="anonymous"
          @play=${(e) => this._ensureAudioGraph(e.currentTarget)}
        ></audio>
      </div>
    `;
  }
}

export const SantaReactiveStageImpl = {
  ...SantaReactiveStageApi,
  tagName: 'a2ui-santa-reactive-stage',
  element: SantaReactiveStageElement,
};

registerUniversalElement(SantaReactiveStageImpl);

export const santaCustomCatalog = new Catalog(
  CUSTOM_CATALOG_ID,
  '1.0',
  [SantaReactiveStageImpl],
  []
);
