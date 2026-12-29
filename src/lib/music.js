import { useCallback, useEffect, useRef, useState } from "react";

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

/* ---------------- Shared Web Audio Context & Mobile Unlock ---------------- */

let sharedCtx = null;
let noiseBuffer = null;
let sfxFx = null;

// Throttle timestamps (ms) so overlapping salvos never clip or overload mobile speakers
let lastLaunchMs = 0;
let lastBoomMs = 0;
let lastCrackleMs = 0;

export function getSharedAudioContext() {
  if (typeof window === "undefined") return null;
  if (!sharedCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    sharedCtx = new Ctx();
  }
  return sharedCtx;
}

/**
 * Unlocks Web Audio on iOS Safari / Android / Desktop browsers
 * during any user gesture (pointerdown, touchstart, click, keydown).
 */
export function unlockAudioContext() {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return null;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    // Silent 1-frame buffer kick for iOS Safari WebKit unlock
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
    return ctx;
  } catch {
    return null;
  }
}

function ensureSfxBus(ctx) {
  if (sfxFx && sfxFx.ctx === ctx) return sfxFx;

  // Master compressor prevents overlapping firework bursts from clipping on mobile speakers
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 14;
  comp.ratio.value = 6;
  comp.attack.value = 0.003;
  comp.release.value = 0.18;
  comp.connect(ctx.destination);

  const dry = ctx.createGain();
  dry.gain.value = 0.95;
  dry.connect(comp);

  const delay = ctx.createDelay(1.0);
  delay.delayTime.value = 0.24;
  const fb = ctx.createGain();
  fb.gain.value = 0.24;
  const wet = ctx.createGain();
  wet.gain.value = 0.2;

  delay.connect(fb);
  fb.connect(delay);
  delay.connect(wet);
  wet.connect(comp);

  sfxFx = { ctx, dry, delay, comp };
  return sfxFx;
}

function getNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const length = Math.floor(ctx.sampleRate * 1.4);
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

/** Connects source node through a StereoPannerNode (when supported) to destination(s). */
function connectWithPan(ctx, sourceNode, panValue, dryTarget, wetTarget = null) {
  const clampedPan = Math.max(-0.88, Math.min(0.88, Number(panValue) || 0));
  if (typeof ctx.createStereoPanner === "function") {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(clampedPan, ctx.currentTime);
    sourceNode.connect(panner);
    panner.connect(dryTarget);
    if (wetTarget) panner.connect(wetTarget);
    return panner;
  }
  sourceNode.connect(dryTarget);
  if (wetTarget) sourceNode.connect(wetTarget);
  return sourceNode;
}

/* ---------------- Synthesized Fireworks Sound Effects (Page 2) ---------------- */

/**
 * 1. Launch Whistle / Whoosh:
 * Subtle upward bandpass-filtered noise sweep + soft airy whistle glide when a rocket launches.
 */
export function playFireworkLaunch({ pan = 0, fast = false, volume = 0.5 } = {}) {
  if (typeof document !== "undefined" && document.hidden) return;
  const nowWall = performance.now();
  if (nowWall - lastLaunchMs < 145) return;

  try {
    const ctx = getSharedAudioContext();
    if (!ctx || ctx.state !== "running") return;
    lastLaunchMs = nowWall;

    const bus = ensureSfxBus(ctx);
    const now = ctx.currentTime + 0.004;
    const vol = Math.max(0.08, Math.min(1, volume));
    const dur = fast ? 0.26 : 0.34;

    // Airy upward whoosh (bandpass noise sweep)
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const offset = Math.random() * 0.6;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(2.2, now);
    bp.frequency.setValueAtTime(260, now);
    bp.frequency.exponentialRampToValueAtTime(fast ? 1350 : 1080, now + dur);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.095 * vol, now + 0.035);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(bp);
    bp.connect(nGain);
    connectWithPan(ctx, nGain, pan, bus.dry);

    noise.start(now, offset, dur + 0.04);
    noise.stop(now + dur + 0.04);

    // Subtle soft whistle glide on ~45% of launches for authentic sky-rocket character
    if (Math.random() < 0.45) {
      const osc = ctx.createOscillator();
      const wGain = ctx.createGain();
      osc.type = "sine";
      const startHz = 540 + Math.random() * 110;
      osc.frequency.setValueAtTime(startHz, now + 0.01);
      osc.frequency.exponentialRampToValueAtTime(startHz * 2.05, now + dur * 0.92);

      wGain.gain.setValueAtTime(0.0001, now + 0.01);
      wGain.gain.linearRampToValueAtTime(0.022 * vol, now + 0.05);
      wGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.95);

      osc.connect(wGain);
      connectWithPan(ctx, wGain, pan, bus.dry, bus.delay);
      osc.start(now + 0.01);
      osc.stop(now + dur);
    }
  } catch {
    // Ignore Web Audio scheduling errors
  }
}

/**
 * 2.Sparkle Crackle:
 * Brief randomized high-frequency micro-crackles (`highpass` noise pops) after large bursts.
 */
export function playFireworkCrackle({ pan = 0, intensity = 1, volume = 0.5 } = {}) {
  if (typeof document !== "undefined" && document.hidden) return;
  const nowWall = performance.now();
  if (nowWall - lastCrackleMs < 210) return;

  try {
    const ctx = getSharedAudioContext();
    if (!ctx || ctx.state !== "running") return;
    lastCrackleMs = nowWall;

    const bus = ensureSfxBus(ctx);
    const baseTime = ctx.currentTime + 0.16 + Math.random() * 0.12;
    const vol = Math.max(0.08, Math.min(1, volume)) * Math.min(1.25, intensity);
    const popCount = Math.round(5 + Math.min(6, intensity * 4));
    const buf = getNoiseBuffer(ctx);

    for (let i = 0; i < popCount; i++) {
      const t = baseTime + i * (0.032 + Math.random() * 0.045) + Math.random() * 0.02;
      const grainDur = 0.012 + Math.random() * 0.016;

      const src = ctx.createBufferSource();
      src.buffer = buf;

      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(2300 + Math.random() * 2100, t);

      const g = ctx.createGain();
      const peak = (0.055 + Math.random() * 0.045) * vol * (1 - i / (popCount * 1.35));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.008, peak), t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + grainDur);

      src.connect(hp);
      hp.connect(g);
      const grainPan = pan + (Math.random() - 0.5) * 0.24;
      connectWithPan(ctx, g, grainPan, bus.dry, i % 3 === 0 ? bus.delay : null);

      src.start(t, Math.random() * 0.9, grainDur + 0.01);
      src.stop(t + grainDur + 0.01);
    }
  } catch {
    // Ignore Web Audio scheduling errors
  }
}

/**
 * 3. Explosion Boom:
 * Warm low-end thump (120Hz -> 35Hz sine/triangle drop) + lowpass-filtered white noise burst,
 * scaled in volume & pitch by `sizeScale` and panned horizontally by `pan`.
 */
export function playFireworkBoom({
  pan = 0,
  sizeScale = 1,
  withCrackle = false,
  volume = 0.5,
} = {}) {
  if (typeof document !== "undefined" && document.hidden) return;
  const nowWall = performance.now();
  const delta = nowWall - lastBoomMs;
  if (delta < 75) return;

  try {
    const ctx = getSharedAudioContext();
    if (!ctx || ctx.state !== "running") return;
    lastBoomMs = nowWall;

    const bus = ensureSfxBus(ctx);
    const now = ctx.currentTime + 0.004;
    const scale = Math.max(0.65, Math.min(1.35, sizeScale));
    // Slight attenuation when rapid salvo bursts overlap closely
    const overlapDamp = delta < 190 ? 0.72 : 1;
    const vol = Math.max(0.08, Math.min(1, volume)) * overlapDamp;

    // Larger fireworks have slightly deeper pitch & longer warm tail
    const startHz = 126 / Math.pow(scale, 0.28);
    const endHz = Math.max(30, 37 / Math.pow(scale, 0.22));
    const boomDur = 0.44 * scale;

    // Sub-bass sine + warm triangle punch
    const subSin = ctx.createOscillator();
    const subTri = ctx.createOscillator();
    const subGain = ctx.createGain();
    const triGain = ctx.createGain();

    subSin.type = "sine";
    subSin.frequency.setValueAtTime(startHz, now);
    subSin.frequency.exponentialRampToValueAtTime(endHz, now + boomDur);

    subTri.type = "triangle";
    subTri.frequency.setValueAtTime(startHz * 1.12, now);
    subTri.frequency.exponentialRampToValueAtTime(endHz * 1.05, now + boomDur * 0.75);

    const thumpPeak = 0.26 * vol * Math.min(1.2, scale);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(thumpPeak, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + boomDur + 0.08);

    triGain.gain.setValueAtTime(0.0001, now);
    triGain.gain.linearRampToValueAtTime(thumpPeak * 0.35, now + 0.009);
    triGain.gain.exponentialRampToValueAtTime(0.0001, now + boomDur * 0.65);

    subSin.connect(subGain);
    subTri.connect(triGain);
    connectWithPan(ctx, subGain, pan * 0.65, bus.dry);
    connectWithPan(ctx, triGain, pan * 0.65, bus.dry);

    subSin.start(now);
    subTri.start(now);
    subSin.stop(now + boomDur + 0.1);
    subTri.stop(now + boomDur * 0.7);

    // Lowpass-filtered white noise burst + outdoor sky tail
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(520 / Math.pow(scale, 0.15), now);
    lp.frequency.exponentialRampToValueAtTime(80, now + boomDur + 0.12);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.2 * vol * scale, now + 0.014);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + boomDur + 0.14);

    noise.connect(lp);
    lp.connect(nGain);
    connectWithPan(ctx, nGain, pan, bus.dry, bus.delay);

    noise.start(now, Math.random() * 0.4, boomDur + 0.18);
    noise.stop(now + boomDur + 0.18);

    if (withCrackle) {
      playFireworkCrackle({ pan, intensity: scale, volume: vol });
    }
  } catch {
    // Ignore Web Audio scheduling errors
  }
}

/* ---------------- Countdown Beeps & Midnight Celebration ---------------- */

/**
 * Synthesized Final 10-Second Countdown Beep:
 * - 10 → 4s: crisp, gentle soft beep (~660Hz–740Hz, sine/triangle blend, ~120ms, smooth fade-out)
 * - 3, 2, 1s: escalating pitch & intensity (880Hz, 988Hz, 1046Hz) to build suspense
 */
export function playCountdownBeep(secLeft, volume = 0.65) {
  if (secLeft < 1 || secLeft > 10) return;
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});

    const bus = ensureSfxBus(ctx);
    const now = ctx.currentTime + 0.005;
    const vol = Math.max(0.12, Math.min(1, volume));

    let freq = 660;
    let dur = 0.12;
    let peak = 0.16 * vol;
    let shimmerGain = 0;

    if (secLeft >= 4) {
      freq = 660 + ((10 - secLeft) / 6) * 80;
      dur = 0.12;
      peak = 0.15 * vol;
    } else if (secLeft === 3) {
      freq = 880;
      dur = 0.145;
      peak = 0.22 * vol;
      shimmerGain = 0.045 * vol;
    } else if (secLeft === 2) {
      freq = 988;
      dur = 0.155;
      peak = 0.27 * vol;
      shimmerGain = 0.06 * vol;
    } else if (secLeft === 1) {
      freq = 1046;
      dur = 0.175;
      peak = 0.33 * vol;
      shimmerGain = 0.08 * vol;
    }

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g1 = ctx.createGain();
    const g2 = ctx.createGain();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq, now);

    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(peak, now + 0.008);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(peak * 0.35, now + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.9);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(bus.dry);
    g2.connect(bus.dry);

    if (secLeft <= 3) {
      g1.connect(bus.delay);
    }

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);

    if (shimmerGain > 0) {
      const hi = ctx.createOscillator();
      const gh = ctx.createGain();
      hi.type = "sine";
      hi.frequency.setValueAtTime(freq * 2, now);
      gh.gain.setValueAtTime(0.0001, now);
      gh.gain.linearRampToValueAtTime(shimmerGain, now + 0.006);
      gh.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.85);
      hi.connect(gh);
      gh.connect(bus.dry);
      gh.connect(bus.delay);
      hi.start(now);
      hi.stop(now + dur + 0.02);
    }
  } catch {
    // Ignore audio context errors when blocked
  }
}

/**
 * Celebratory Midnight (0s) Audio:
 * Low warm firework boom + sparkling high chime chord synced with Page 2 fireworks.
 */
export function playMidnightCelebration(volume = 0.7) {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});

    const bus = ensureSfxBus(ctx);
    const now = ctx.currentTime + 0.01;
    const vol = Math.max(0.15, Math.min(1, volume));

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.62);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.38 * vol, now + 0.018);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
    sub.connect(subGain);
    subGain.connect(bus.dry);
    sub.start(now);
    sub.stop(now + 0.78);

    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(75, now + 0.65);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.24 * vol, now + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(bus.dry);
    noise.start(now);
    noise.stop(now + 0.72);

    const chimeNotes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98, 2093.0];
    chimeNotes.forEach((hz, i) => {
      const t = now + 0.03 + i * 0.045;
      const dur = 1.65 - i * 0.08;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      const go = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, t);

      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(hz * 2, t);

      const notePeak = (0.13 - i * 0.01) * vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.028, notePeak), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      go.gain.setValueAtTime(0.0001, t);
      go.gain.linearRampToValueAtTime(Math.max(0.01, notePeak * 0.25), t + 0.008);
      go.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.45);

      osc.connect(g);
      overtone.connect(go);
      g.connect(bus.dry);
      g.connect(bus.delay);
      go.connect(bus.dry);
      go.connect(bus.delay);

      osc.start(t);
      overtone.start(t);
      osc.stop(t + dur + 0.05);
      overtone.stop(t + dur * 0.5 + 0.05);
    });
  } catch {
    // Ignore audio context errors when blocked
  }
}

/* ---------------- Procedural Romantic Background Melody ---------------- */

const PROGRESSION = [
  [60, 64, 67, 71],
  [57, 60, 64, 67],
  [53, 57, 60, 64],
  [55, 59, 62, 67],
];
const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 1];
const BEAT = 0.62;
const BARS_AHEAD = 0.25;

class SynthPlayer {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.timer = null;
    this.nextTime = 0;
    this.bar = 0;
  }

  ensure() {
    const ctx = getSharedAudioContext();
    if (!ctx) return null;
    if (!this.master || this.ctx !== ctx) {
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      const delay = ctx.createDelay(1.5);
      delay.delayTime.value = 0.38;
      const fb = ctx.createGain();
      fb.gain.value = 0.28;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      this.master.connect(ctx.destination);
      this.master.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(wet);
      wet.connect(ctx.destination);
    }
    return this.ctx;
  }

  note(freq, time, dur, vol, type = "sine") {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(vol, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  scheduleBar(startTime) {
    const chord = PROGRESSION[this.bar % PROGRESSION.length];
    const barLen = BEAT * 4;
    chord.slice(0, 3).forEach((m) => {
      this.note(mtof(m - 12), startTime, barLen * 1.1, 0.035, "triangle");
    });
    ARP_ORDER.forEach((idx, i) => {
      const t = startTime + i * (BEAT / 2);
      const m = chord[idx] + (i % 4 === 3 ? 12 : 0);
      this.note(mtof(m), t, 1.6, 0.085, "sine");
      if (i === 0 || i === 4) this.note(mtof(m + 12), t, 1.2, 0.02, "sine");
    });
    this.bar += 1;
  }

  tick() {
    if (!this.ctx) return;
    while (this.nextTime < this.ctx.currentTime + BARS_AHEAD) {
      this.scheduleBar(this.nextTime);
      this.nextTime += BEAT * 4;
    }
  }

  start(volume) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    this.setVolume(volume);
    if (!this.timer) {
      this.nextTime = ctx.currentTime + 0.1;
      this.tick();
      this.timer = setInterval(() => this.tick(), 120);
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.ctx && this.master) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    }
  }

  setVolume(v) {
    if (this.ctx && this.master) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(v * 0.9, this.ctx.currentTime, 0.05);
    }
  }
}

/**
 * Music controller hook + automatic first-interaction AudioContext unlock.
 */
export function useMusic(musicUrl, volume, soundEnabled = true) {
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const synthRef = useRef(null);
  const audioRef = useRef(null);
  const playingRef = useRef(false);

  if (!synthRef.current) synthRef.current = new SynthPlayer();

  // Unlock shared Web Audio context on first user tap/click/key anywhere on the page
  useEffect(() => {
    const handleGesture = () => {
      unlockAudioContext();
    };
    const events = ["pointerdown", "touchstart", "keydown", "click"];
    events.forEach((ev) => window.addEventListener(ev, handleGesture, { passive: true, once: true }));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleGesture));
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (musicUrl) {
      const a = new Audio(musicUrl);
      a.loop = true;
      a.preload = "auto";
      a.onerror = () => {
        setError("Audio could not be loaded. Check the URL or file.");
        playingRef.current = false;
        setPlaying(false);
      };
      audioRef.current = a;
    }
    if (playingRef.current) {
      synthRef.current.stop();
      if (audioRef.current) {
        audioRef.current.volume = volume;
        audioRef.current.play().catch(() => setError("Playback was blocked. Press play again."));
      } else {
        synthRef.current.start(volume);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicUrl]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
    synthRef.current.setVolume(soundEnabled ? volume : 0);
  }, [volume, soundEnabled]);

  useEffect(() => {
    if (!soundEnabled) {
      synthRef.current.stop();
      if (audioRef.current) audioRef.current.pause();
      return;
    }
    if (!playingRef.current) return;
    unlockAudioContext();
    if (audioRef.current) {
      audioRef.current.volume = volume;
      audioRef.current.play().catch(() => setError("Playback was blocked. Press play again."));
    } else {
      synthRef.current.start(volume);
    }
  }, [soundEnabled, volume]);

  useEffect(() => {
    const synth = synthRef.current;
    return () => {
      synth.stop();
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const toggle = useCallback(() => {
    setError("");
    unlockAudioContext();
    if (playingRef.current) {
      synthRef.current.stop();
      if (audioRef.current) audioRef.current.pause();
      playingRef.current = false;
      setPlaying(false);
      return;
    }
    try {
      if (audioRef.current) {
        audioRef.current.volume = volume;
        const p = audioRef.current.play();
        if (p && p.catch) p.catch(() => setError("Playback was blocked. Press play again."));
      } else {
        synthRef.current.start(volume);
      }
      playingRef.current = true;
      setPlaying(true);
    } catch {
      setError("Audio is not supported in this browser.");
    }
  }, [volume]);

  return { playing, toggle, error };
}
