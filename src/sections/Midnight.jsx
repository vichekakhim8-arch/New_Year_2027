import { useCallback, useEffect, useRef, useState } from "react";
import { Skyline } from "../components/Scenery.jsx";
import {
  playFireworkBoom,
  playFireworkCrackle,
  playFireworkLaunch,
} from "../lib/music.js";

const PALETTE = [
  "#f472b6",
  "#fbcfe8",
  "#fde68a",
  "#fcd34d",
  "#ffffff",
  "#f9a8d4",
  "#e8a48a",
  "#d8b4fe",
];

const SHELL_THEMES = [
  { primary: "#f472b6", secondary: "#fde68a" },
  { primary: "#fcd34d", secondary: "#fbcfe8" },
  { primary: "#f9a8d4", secondary: "#ffffff" },
  { primary: "#e8a48a", secondary: "#fde68a" },
  { primary: "#d8b4fe", secondary: "#f472b6" },
];

function hexToRgb(hex) {
  const clean = String(hex || "#f472b6").replace("#", "");
  const n = parseInt(clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean, 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

function rgbaStr(rgb, a) {
  const safeA = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0;
  return `rgba(${rgb.r},${rgb.g},${rgb.b},${safeA.toFixed(3)})`;
}

/** Traces a realistic tapered Khom Loi paper sky lantern silhouette centered at (0, 0). */
function tracePaperLanternBody(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.04);
  // Crown dome to wide upper-mid right shoulder
  ctx.bezierCurveTo(s * 0.5, -s * 1.03, s * 0.84, -s * 0.72, s * 0.76, -s * 0.28);
  // Tapered right paper wall down to narrow bottom collar
  ctx.bezierCurveTo(s * 0.7, s * 0.14, s * 0.5, s * 0.62, s * 0.37, s * 0.92);
  // Bottom rim curve
  ctx.quadraticCurveTo(0, s * 1.0, -s * 0.37, s * 0.92);
  // Tapered left paper wall up to wide left shoulder
  ctx.bezierCurveTo(-s * 0.5, s * 0.62, -s * 0.7, s * 0.14, -s * 0.76, -s * 0.28);
  // Left shoulder back to crown
  ctx.bezierCurveTo(-s * 0.84, -s * 0.72, -s * 0.5, -s * 1.03, 0, -s * 1.04);
  ctx.closePath();
}

/**
 * Realistic multi-stage fireworks, sky/horizon illumination, tapered paper sky lanterns,
 * drifting embers, confetti, and synced stereo Web Audio effects.
 */
function MidnightFx({ reduced, salvoKey, yearSparkleKey, soundEnabled, volume }) {
  const ref = useRef(null);
  const apiRef = useRef({ launchSalvo: null, triggerYearSparkle: null });
  const audioCfgRef = useRef({ soundEnabled, volume });
  audioCfgRef.current = { soundEnabled, volume };

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reduced) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

    let w = 0;
    let h = 0;
    let quality = 1;
    let maxParts = 650;
    let trailLen = 8;
    let raf = 0;
    let last = performance.now();
    let time = 0;
    let rocketTimer = 35;
    let salvoTimers = [];

    let rockets = [];
    let rocketSparks = [];
    let parts = [];
    let postEmbers = [];
    let ambientEmbers = [];
    let smokes = [];
    let flashes = [];
    let skyFlashes = [];
    let clouds = [];
    let lanterns = [];
    let confetti = [];
    let yearSparkles = [];
    let hearts = [];
    let heartCfg = { cx: 0, cy: 0, hs: 0 };

    const buildHeart = () => {
      const pts = [];
      const N = 90;
      for (let i = 0; i < N; i++) {
        const t = (i / N) * Math.PI * 2;
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        pts.push({ x: x / 16, y: y / 16, ph: rnd(0, 6.28), big: i % 6 === 0 });
      }
      hearts = pts;
    };

    const layoutHeart = () => {
      if (w < 640) {
        heartCfg = { cx: w * 0.2, cy: h * 0.2, hs: Math.min(95, w * 0.28) };
      } else {
        heartCfg = { cx: w * 0.1, cy: h * 0.5, hs: Math.min(210, h * 0.36, w * 0.14) };
      }
    };

    // Depth-of-field paper lantern generator (0 = distant hazy background, 1 = crisp foreground)
    const makeLantern = (initial, depthHint) => {
      const depth = depthHint ?? Math.pow(Math.random(), 1.15);
      // Mostly rising from lower-right riverfront, with a few distant lanterns across left/mid sky
      const onRight = depth > 0.42 ? Math.random() < 0.88 : Math.random() < 0.68;
      const baseX = onRight ? w * rnd(0.68, 0.96) : w * rnd(0.05, 0.3);
      const size = (7.5 + depth * 17.5) * (w < 640 ? 0.86 : 1);
      return {
        depth,
        baseX,
        x: baseX,
        y: initial ? rnd(h * 0.08, h + 130) : h + rnd(35, 145),
        vy: -(0.16 + depth * 0.52),
        windDrift: rnd(-0.05, 0.08) * (0.4 + depth * 0.7),
        sway: rnd(0, Math.PI * 2),
        sp: rnd(0.007, 0.017),
        amp: (7 + depth * 20) * (w < 640 ? 0.8 : 1),
        rot: 0,
        rotBias: rnd(-0.03, 0.03),
        size,
        alpha: 0.24 + depth * 0.7,
        flickerSp: rnd(0.11, 0.22),
        ph: rnd(0, Math.PI * 2),
        gold: Math.random() < 0.52,
      };
    };

    const makeAmbientEmber = (initial) => ({
      x: rnd(w * 0.06, w * 0.94),
      y: initial ? rnd(h * 0.1, h * 0.95) : h + rnd(5, 40),
      vx: rnd(-0.24, 0.24),
      vy: -rnd(0.3, 1.0),
      r: rnd(0.9, 2.2),
      ph: rnd(0, Math.PI * 2),
      gold: Math.random() < 0.58,
    });

    const buildClouds = () => {
      clouds = [
        { x: w * 0.22, y: h * 0.18, rx: w * 0.24, ry: h * 0.09, vx: 0.04 },
        { x: w * 0.58, y: h * 0.14, rx: w * 0.28, ry: h * 0.1, vx: -0.03 },
        { x: w * 0.82, y: h * 0.24, rx: w * 0.22, ry: h * 0.08, vx: 0.035 },
      ];
    };

    const resize = () => {
      const cores = (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 4;
      w = canvas.clientWidth || window.innerWidth;
      h = canvas.clientHeight || window.innerHeight;
      const isCompact = w < 640;
      quality = isCompact ? (cores <= 4 ? 0.54 : 0.66) : cores <= 4 ? 0.82 : 1.0;
      maxParts = Math.round(700 * quality);
      trailLen = isCompact ? 6 : 8;

      const dpr = Math.min(window.devicePixelRatio || 1, isCompact ? 1.65 : 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      layoutHeart();
      buildClouds();

      const lc = Math.max(7, Math.min(15, Math.round((w / 100) * (isCompact ? 0.85 : 1))));
      lanterns = Array.from({ length: lc }, (_, i) => makeLantern(true, (i + Math.random() * 0.8) / lc));
      lanterns.sort((a, b) => a.depth - b.depth);

      const ec = Math.round(Math.min(40, Math.max(18, w / 36)) * quality);
      ambientEmbers = Array.from({ length: ec }, () => makeAmbientEmber(true));
    };

    const panFromX = (xPos) => {
      if (!w) return 0;
      return Math.max(-0.85, Math.min(0.85, (xPos / w) * 2 - 1));
    };

    const burst = (x, y, type, theme, sizeScale = 1, playAudio = true) => {
      const primaryRgb = hexToRgb(theme.primary);
      const secondaryRgb = hexToRgb(theme.secondary);
      const whiteRgb = { r: 255, g: 248, b: 252 };

      // Adaptive particle count capped cleanly for 60fps mobile budget
      const availBudget = Math.max(24, maxParts - parts.length);
      const rawBase =
        type === "willow"
          ? 84
          : type === "chrysanthemum"
            ? 96
            : type === "ring"
              ? 64
              : type === "crossette"
                ? 46
                : 82;
      const n = Math.min(availBudget, Math.max(22, Math.round(rawBase * quality * sizeScale)));

      for (let i = 0; i < n; i++) {
        let a;
        let sp;
        let drag = 0.982;
        let grav = 0.044;
        let maxLife = rnd(72, 118);
        let size = rnd(1.35, 2.65) * Math.pow(sizeScale, 0.35);
        let useSecondary = false;
        let splitStage = false;
        let glitter = false;

        if (type === "ring") {
          const innerRing = i % 3 === 0;
          a = (i / n) * Math.PI * 2;
          sp = (innerRing ? rnd(1.8, 2.15) : rnd(3.2, 3.65)) * sizeScale;
          // Slight 3D tilt perspective on outer ring
          useSecondary = innerRing;
          glitter = !innerRing && i % 2 === 0;
          maxLife = rnd(68, 98);
        } else if (type === "willow") {
          a = rnd(0, Math.PI * 2);
          sp = Math.pow(Math.random(), 0.42) * rnd(2.2, 4.8) * sizeScale;
          drag = 0.987;
          grav = 0.054;
          maxLife = rnd(105, 152);
          size = rnd(1.2, 2.2);
          useSecondary = Math.random() < 0.35;
          glitter = true;
        } else if (type === "crossette") {
          a = (i / n) * Math.PI * 2 + rnd(-0.08, 0.08);
          sp = rnd(2.9, 4.9) * sizeScale;
          drag = 0.985;
          maxLife = rnd(58, 82);
          size = rnd(1.8, 2.9);
          splitStage = true;
        } else if (type === "chrysanthemum") {
          a = rnd(0, Math.PI * 2);
          sp = Math.pow(Math.random(), 0.38) * rnd(2.6, 5.8) * sizeScale;
          drag = 0.984;
          grav = 0.041;
          maxLife = rnd(84, 132);
          useSecondary = sp < 3.1 * sizeScale;
          glitter = Math.random() < 0.45;
        } else {
          // Peony with contrasting inner pistil core
          a = rnd(0, Math.PI * 2);
          const isPistil = i < n * 0.24;
          sp = (isPistil ? rnd(1.2, 2.4) : Math.sqrt(Math.random()) * rnd(2.7, 5.5)) * sizeScale;
          useSecondary = isPistil || Math.random() < 0.22;
          glitter = Math.random() < 0.3;
        }

        let vx = Math.cos(a) * sp;
        let vy = Math.sin(a) * sp;
        if (type === "ring" && !useSecondary) {
          vy *= 0.76; // 3D elliptical ring tilt
        }

        parts.push({
          x,
          y,
          vx,
          vy,
          drag,
          grav,
          life: 0,
          max: maxLife,
          rgb: useSecondary ? secondaryRgb : Math.random() < 0.12 ? whiteRgb : primaryRgb,
          size,
          trail: [{ x, y }],
          splitStage,
          splitDone: false,
          glitter,
          twSp: rnd(0.35, 0.68),
          ph: rnd(0, Math.PI * 2),
        });
      }

      // Lingering volumetric smoke puffs catching burst tint
      const smokeCount = Math.max(3, Math.round(6 * quality));
      for (let i = 0; i < smokeCount; i++) {
        smokes.push({
          x: x + rnd(-24, 24),
          y: y + rnd(-14, 14),
          r: rnd(30, 64) * sizeScale,
          life: 0,
          max: rnd(165, 255),
          vx: rnd(0.04, 0.22),
          vy: -rnd(0.05, 0.15),
          rgb: primaryRgb,
        });
      }

      // Core detonation flash
      flashes.push({
        x,
        y,
        life: 0,
        max: 18,
        r: rnd(85, 145) * sizeScale,
        rgb: primaryRgb,
      });

      // Soft ambient sky & horizon/skyline illumination on medium-to-large bursts
      if (sizeScale >= 0.85) {
        skyFlashes.push({
          x,
          y,
          life: 0,
          max: rnd(26, 38),
          rgb: primaryRgb,
          strength: Math.min(1.2, sizeScale),
        });
      }

      // Synced Web Audio explosion boom + optional crackle
      if (playAudio && audioCfgRef.current.soundEnabled) {
        const withCrackle =
          sizeScale >= 0.96 ||
          type === "crossette" ||
          type === "willow" ||
          type === "chrysanthemum";
        playFireworkBoom({
          pan: panFromX(x),
          sizeScale,
          withCrackle,
          volume: audioCfgRef.current.volume,
        });
      }
    };

    const launchRocket = (customX, fast = false, playAudio = true) => {
      const rx = customX ?? rnd(w * 0.14, w * 0.86);
      const theme = pick(SHELL_THEMES);
      const type = pick(["chrysanthemum", "peony", "willow", "ring", "crossette", "peony"]);
      const sizeScale = rnd(0.86, 1.22);
      rockets.push({
        x: rx,
        y: h + 8,
        vx: rnd(-0.65, 0.65),
        vy: fast ? -rnd(13.2, 16.0) : -rnd(10.6, 13.4),
        target: rnd(h * 0.14, h * 0.4),
        theme,
        rgb: hexToRgb(theme.primary),
        type,
        sizeScale,
        trail: [{ x: rx, y: h + 8 }],
      });

      if (playAudio && audioCfgRef.current.soundEnabled) {
        playFireworkLaunch({
          pan: panFromX(rx),
          fast,
          volume: audioCfgRef.current.volume,
        });
      }
    };

    const spawnConfetti = (count, scatterTop) => {
      const scaled = Math.max(1, Math.round(count * quality));
      for (let i = 0; i < scaled; i++) {
        confetti.push({
          x: rnd(0, w),
          y: scatterTop ? rnd(-10, h * 0.16) : -12,
          vx: rnd(-0.55, 0.55),
          vy: rnd(0.65, 1.5),
          rot: rnd(0, 6.28),
          vr: rnd(-0.08, 0.08),
          sway: rnd(0, 6.28),
          w: rnd(4, 7.5),
          h: rnd(6, 10.5),
          c: pick(["#f9a8d4", "#fcd34d", "#ffffff", "#f472b6", "#fde68a"]),
        });
      }
    };

    // Multi-wave fireworks-first opening sequence (0.0s – 1.8s)
    const launchOpeningSalvo = () => {
      salvoTimers.forEach(clearTimeout);
      salvoTimers = [];
      if (!w || !h) return;

      // Wave 1 (0.0s): grand sky bursts + fast rising rockets + confetti
      burst(w * 0.3, h * 0.27, "chrysanthemum", SHELL_THEMES[0], 1.15, true);
      burst(w * 0.7, h * 0.24, "ring", SHELL_THEMES[1], 1.05, false);
      launchRocket(w * 0.5, true, true);
      launchRocket(w * 0.22, true, false);
      launchRocket(w * 0.78, true, false);
      spawnConfetti(52, true);

      // Wave 2 (~0.55s)
      salvoTimers.push(
        setTimeout(() => {
          burst(w * 0.5, h * 0.21, "willow", SHELL_THEMES[2], 1.18, true);
          launchRocket(w * 0.37, true, true);
          launchRocket(w * 0.64, true, false);
        }, 550)
      );

      // Wave 3 (~1.15s)
      salvoTimers.push(
        setTimeout(() => {
          burst(w * 0.26, h * 0.33, "crossette", SHELL_THEMES[3], 1.05, true);
          burst(w * 0.74, h * 0.3, "peony", SHELL_THEMES[4], 1.1, false);
          launchRocket(w * 0.48, false, true);
        }, 1150)
      );
    };

    // Sparkle burst around "2027 ♥" at ~2.8s
    const triggerYearSparkle = () => {
      if (!w || !h) return;
      const cx = w * 0.5;
      const cy = h * 0.48;
      const count = Math.round(44 * quality);
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + rnd(-0.08, 0.08);
        const speed = rnd(1.2, 4.4);
        yearSparkles.push({
          x: cx + rnd(-45, 45),
          y: cy + rnd(-16, 16),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: rnd(1.5, 3.2),
          life: 0,
          max: rnd(28, 52),
          color: pick(["#ffffff", "#fde68a", "#fbcfe8", "#f472b6"]),
        });
      }
      flashes.push({ x: cx, y: cy, life: 0, max: 18, r: 120, rgb: { r: 251, g: 207, b: 232 } });
      if (audioCfgRef.current.soundEnabled) {
        playFireworkCrackle({ pan: 0, intensity: 0.9, volume: audioCfgRef.current.volume });
      }
    };

    apiRef.current = { launchSalvo: launchOpeningSalvo, triggerYearSparkle };

    const drawHeart = (x, y, s, alpha) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#fbcfe8";
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.3);
      ctx.bezierCurveTo(x - s, y - s * 0.5, x - s * 0.4, y - s, x, y - s * 0.35);
      ctx.bezierCurveTo(x + s * 0.4, y - s, x + s, y - s * 0.5, x, y + s * 0.3);
      ctx.fill();
      ctx.restore();
    };

    const drawStarSparkle = (x, y, r, alpha, color) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -r * 2.2);
      ctx.quadraticCurveTo(0, 0, r * 2.2, 0);
      ctx.quadraticCurveTo(0, 0, 0, r * 2.2);
      ctx.quadraticCurveTo(0, 0, -r * 2.2, 0);
      ctx.quadraticCurveTo(0, 0, 0, -r * 2.2);
      ctx.fill();
      ctx.restore();
    };

    /** Renders a single realistic Khom Loi paper lantern with inner flame flicker & depth blur. */
    const drawPaperLantern = (L) => {
      const s = L.size;
      const flicker =
        0.84 +
        0.16 *
          (0.62 * Math.sin(time * L.flickerSp + L.ph) +
            0.38 * Math.sin(time * L.flickerSp * 2.35 + L.ph * 1.7));
      const a = L.alpha;
      const glowCol = L.gold ? "252, 198, 92" : "244, 118, 176";

      ctx.save();
      ctx.translate(L.x, L.y);
      ctx.rotate(L.rot);

      // 1. Soft atmospheric outer halo
      const haloR = s * (L.depth < 0.4 ? 3.5 : 2.95);
      const halo = ctx.createRadialGradient(0, s * 0.22, s * 0.1, 0, s * 0.15, haloR);
      halo.addColorStop(0, `rgba(${glowCol}, ${(0.34 * a * flicker).toFixed(3)})`);
      halo.addColorStop(0.45, `rgba(${glowCol}, ${(0.12 * a * flicker).toFixed(3)})`);
      halo.addColorStop(1, `rgba(${glowCol}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, s * 0.15, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Optical out-of-focus feathering pass for distant depth-of-field lanterns
      if (L.depth < 0.44) {
        ctx.save();
        ctx.scale(1.16, 1.13);
        tracePaperLanternBody(ctx, s);
        ctx.fillStyle = L.gold
          ? `rgba(246, 182, 92, ${(0.22 * a * flicker).toFixed(3)})`
          : `rgba(244, 122, 178, ${(0.22 * a * flicker).toFixed(3)})`;
        ctx.fill();
        ctx.restore();
      }

      // 3. Translucent paper lantern body lit from the lower-center flame core
      tracePaperLanternBody(ctx, s);
      const bodyGrad = ctx.createRadialGradient(
        0,
        s * 0.44,
        s * 0.05,
        0,
        s * 0.08,
        s * 1.48
      );
      if (L.gold) {
        bodyGrad.addColorStop(0, `rgba(255, 253, 238, ${(0.98 * a * flicker).toFixed(3)})`);
        bodyGrad.addColorStop(0.26, `rgba(254, 224, 138, ${(0.94 * a * flicker).toFixed(3)})`);
        bodyGrad.addColorStop(0.64, `rgba(234, 146, 48, ${(0.86 * a).toFixed(3)})`);
        bodyGrad.addColorStop(1, `rgba(132, 56, 22, ${(0.72 * a).toFixed(3)})`);
      } else {
        bodyGrad.addColorStop(0, `rgba(255, 250, 242, ${(0.98 * a * flicker).toFixed(3)})`);
        bodyGrad.addColorStop(0.24, `rgba(255, 212, 168, ${(0.93 * a * flicker).toFixed(3)})`);
        bodyGrad.addColorStop(0.62, `rgba(232, 96, 156, ${(0.86 * a).toFixed(3)})`);
        bodyGrad.addColorStop(1, `rgba(126, 28, 74, ${(0.72 * a).toFixed(3)})`);
      }
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // 4. Delicate vertical paper rib lines & upper seam on mid/foreground lanterns
      if (L.depth >= 0.3) {
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = L.gold
          ? `rgba(120, 48, 14, ${(0.26 * a).toFixed(3)})`
          : `rgba(112, 24, 62, ${(0.26 * a).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.55, s * 0.042);

        // Center vertical seam
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.04);
        ctx.lineTo(0, s * 0.96);
        // Left curved rib
        ctx.moveTo(0, -s * 1.04);
        ctx.bezierCurveTo(-s * 0.36, -s * 0.72, -s * 0.44, -s * 0.15, -s * 0.21, s * 0.94);
        // Right curved rib
        ctx.moveTo(0, -s * 1.04);
        ctx.bezierCurveTo(s * 0.36, -s * 0.72, s * 0.44, -s * 0.15, s * 0.21, s * 0.94);
        ctx.stroke();

        // Subtle horizontal bamboo hoop near upper shoulder
        ctx.beginPath();
        ctx.strokeStyle = L.gold
          ? `rgba(140, 62, 18, ${(0.18 * a).toFixed(3)})`
          : `rgba(130, 32, 74, ${(0.18 * a).toFixed(3)})`;
        ctx.moveTo(-s * 0.78, -s * 0.3);
        ctx.quadraticCurveTo(0, -s * 0.21, s * 0.78, -s * 0.3);
        ctx.stroke();
        ctx.restore();

        // Crisp translucent paper edge outline
        tracePaperLanternBody(ctx, s);
        ctx.strokeStyle = L.gold
          ? `rgba(255, 226, 168, ${(0.28 * a).toFixed(3)})`
          : `rgba(255, 204, 228, ${(0.28 * a).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.6, s * 0.038);
        ctx.stroke();
      }

      // 5. Narrow bottom rim / collar opening
      ctx.beginPath();
      ctx.ellipse(0, s * 0.92, s * 0.37, s * 0.09, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(42, 14, 24, ${(0.82 * a).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(252, 206, 138, ${(0.55 * a).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.6, s * 0.045);
      ctx.stroke();

      // 6. Flickering suspended wax-burner flame tongue inside bottom opening
      const flameH = s * (0.24 + 0.09 * flicker);
      const flameW = s * (0.11 + 0.03 * flicker);
      ctx.beginPath();
      ctx.moveTo(0, s * 0.92 - flameH);
      ctx.quadraticCurveTo(flameW, s * 0.92 - flameH * 0.3, 0, s * 0.94);
      ctx.quadraticCurveTo(-flameW, s * 0.92 - flameH * 0.3, 0, s * 0.92 - flameH);
      ctx.fillStyle = `rgba(255, 168, 76, ${(0.92 * a).toFixed(3)})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, s * 0.9 - flameH * 0.28, flameW * 0.58, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 252, 235, ${(0.96 * a).toFixed(3)})`;
      ctx.fill();

      ctx.restore();
    };

    /** Draws a continuous 3-tier tapered motion streak along a particle's position history. */
    const drawTaperedTrail = (trail, rgb, baseSize, fade) => {
      const len = trail.length;
      if (len < 2) return;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Tier 1: Thin fading outer tail along full trajectory
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < len; i++) {
        ctx.lineTo(trail[i].x, trail[i].y);
      }
      ctx.strokeStyle = rgbaStr(rgb, fade * 0.26);
      ctx.lineWidth = Math.max(0.5, baseSize * 0.55);
      ctx.stroke();

      // Tier 2: Mid-body saturated streak
      const midIdx = Math.floor(len * 0.42);
      if (len - midIdx >= 2) {
        ctx.beginPath();
        ctx.moveTo(trail[midIdx].x, trail[midIdx].y);
        for (let i = midIdx + 1; i < len; i++) {
          ctx.lineTo(trail[i].x, trail[i].y);
        }
        ctx.strokeStyle = rgbaStr(rgb, fade * 0.62);
        ctx.lineWidth = Math.max(0.8, baseSize * 1.08);
        ctx.stroke();
      }

      // Tier 3: Incandescent hot tip segment
      const tipStart = trail[len - 2];
      const tipEnd = trail[len - 1];
      ctx.beginPath();
      ctx.moveTo(tipStart.x, tipStart.y);
      ctx.lineTo(tipEnd.x, tipEnd.y);
      ctx.strokeStyle = `rgba(255,248,252,${Math.max(0, Math.min(1, fade * 0.88)).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.0, baseSize * 1.35);
      ctx.stroke();
    };

    const frame = (now) => {
      const dt = Math.min(2.6, (now - last) / 16.67);
      last = now;
      time += dt;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";

      // 1. Ambient Sky, Drifting Clouds & City Horizon Flash on Large Bursts
      skyFlashes = skyFlashes.filter((sf) => sf.life < sf.max);
      for (const c of clouds) {
        c.x += c.vx * dt;
        if (c.x - c.rx > w) c.x = -c.rx;
        if (c.x + c.rx < 0) c.x = w + c.rx;
      }
      if (skyFlashes.length > 0) {
        for (const sf of skyFlashes) {
          sf.life += dt;
          if (sf.life >= sf.max) continue;
          const p = Math.max(0, Math.min(1, sf.life / sf.max));
          // Quick attack, smooth exponential sky decay, capped gentle alpha so text stays crisp
          const env = Math.sin(Math.min(1, p * 3.2) * (Math.PI / 2)) * Math.pow(Math.max(0, 1 - p), 1.85);
          const skyAlpha = 0.13 * env * sf.strength;

          // Upper sky ambient bloom
          const skyG = ctx.createRadialGradient(sf.x, sf.y, 0, sf.x, sf.y, Math.max(w, h) * 0.65);
          skyG.addColorStop(0, rgbaStr(sf.rgb, skyAlpha));
          skyG.addColorStop(0.55, rgbaStr(sf.rgb, skyAlpha * 0.35));
          skyG.addColorStop(1, rgbaStr(sf.rgb, 0));
          ctx.fillStyle = skyG;
          ctx.fillRect(0, 0, w, h);

          // Drifting night clouds catching the burst light
          for (const c of clouds) {
            const dist = Math.hypot(c.x - sf.x, c.y - sf.y);
            const prox = Math.max(0, 1 - dist / (w * 0.7));
            if (prox > 0.05) {
              const cg = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.rx);
              cg.addColorStop(0, rgbaStr(sf.rgb, skyAlpha * prox * 0.75));
              cg.addColorStop(1, rgbaStr(sf.rgb, 0));
              ctx.save();
              ctx.translate(c.x, c.y);
              ctx.scale(1, c.ry / c.rx);
              ctx.translate(-c.x, -c.y);
              ctx.fillStyle = cg;
              ctx.beginPath();
              ctx.arc(c.x, c.y, c.rx, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          // Seamless elliptical horizon & city skyline reflection along the bottom edge
          const horRx = Math.max(260, w * 0.52);
          const horRy = Math.max(120, h * 0.28);
          const horG = ctx.createRadialGradient(0, 0, 0, 0, 0, horRx);
          horG.addColorStop(0, rgbaStr(sf.rgb, skyAlpha * 1.15));
          horG.addColorStop(0.5, rgbaStr(sf.rgb, skyAlpha * 0.42));
          horG.addColorStop(1, rgbaStr(sf.rgb, 0));
          ctx.save();
          ctx.translate(sf.x, h);
          ctx.scale(1, horRy / horRx);
          ctx.fillStyle = horG;
          ctx.beginPath();
          ctx.arc(0, 0, horRx, Math.PI, Math.PI * 2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // 2. Sparkling heart outline on left
      const { cx, cy, hs } = heartCfg;
      if (hs > 0 && hearts.length) {
        ctx.save();
        ctx.strokeStyle = "rgba(251,207,232,0.10)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        hearts.forEach((p, i) => {
          const px = cx + p.x * hs * 0.5;
          const py = cy + p.y * hs * 0.5;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
        hearts.forEach((p, i) => {
          const px = cx + p.x * hs * 0.5;
          const py = cy + p.y * hs * 0.5;
          const a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * 0.05 + p.ph));
          if (p.big) {
            drawHeart(px, py, 3.8 + (i % 2), a);
          } else {
            ctx.beginPath();
            ctx.fillStyle = `rgba(255,224,240,${a})`;
            ctx.arc(px, py, 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }

      // 3. Ambient rising sky embers
      for (const e of ambientEmbers) {
        e.y += e.vy * dt;
        e.x += (e.vx + Math.sin(time * 0.03 + e.ph) * 0.25) * dt;
        if (e.y < -20) Object.assign(e, makeAmbientEmber(false));
        const a = 0.26 + 0.52 * (0.5 + 0.5 * Math.sin(time * 0.06 + e.ph));
        ctx.beginPath();
        ctx.fillStyle = e.gold ? `rgba(253, 224, 138, ${a})` : `rgba(249, 168, 212, ${a})`;
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Realistic Tapered Paper Lanterns (sorted back-to-front for true parallax)
      for (const L of lanterns) {
        L.y += L.vy * dt;
        L.baseX += L.windDrift * dt;
        L.sway += L.sp * dt;
        L.x = L.baseX + Math.sin(L.sway) * L.amp;
        // Subtle pendulum tilt into the horizontal breeze
        L.rot = Math.cos(L.sway) * (0.045 + L.depth * 0.045) + L.rotBias;
        if (L.y < -L.size * 3.2 || L.x < -80 || L.x > w + 80) {
          const nextL = makeLantern(false, L.depth);
          Object.assign(L, nextL);
        }
        drawPaperLantern(L);
      }

      // 5. Lingering volumetric smoke wisps (catching warm ambient flash tint)
      ctx.globalCompositeOperation = "source-over";
      const activeFlashBoost = skyFlashes.length > 0 ? 1.45 : 1;
      smokes = smokes.filter((s) => s.life < s.max);
      for (const s of smokes) {
        s.life += dt;
        if (s.life >= s.max) continue;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const t = Math.max(0, Math.min(1, s.life / s.max));
        const a = Math.sin(Math.PI * t) * 0.075 * activeFlashBoost;
        const curR = s.r * (0.85 + t * 0.95);
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, curR);
        g.addColorStop(
          0,
          `rgba(${Math.round((s.rgb.r + 225) / 2)}, ${Math.round((s.rgb.g + 190) / 2)}, ${Math.round((s.rgb.b + 215) / 2)}, ${a.toFixed(3)})`
        );
        g.addColorStop(1, "rgba(210, 175, 205, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y, curR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. Ongoing rocket launches with tapered ascent streaks & propellant tail sparks
      rocketTimer -= dt;
      if (rocketTimer <= 0 && !document.hidden) {
        launchRocket();
        rocketTimer = rnd(52, 98);
      }

      ctx.globalCompositeOperation = "lighter";
      rockets = rockets.filter((r) => {
        r.x += (r.vx + Math.sin(r.y * 0.025) * 0.18) * dt;
        r.y += r.vy * dt;
        r.vy += 0.105 * dt;
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > trailLen + 2) r.trail.shift();

        // Shed golden propellant sparks downward from ascending rocket
        if (Math.random() < 0.65 * quality) {
          rocketSparks.push({
            x: r.x + rnd(-1.5, 1.5),
            y: r.y + rnd(0, 3),
            vx: -r.vx * 0.25 + rnd(-0.45, 0.45),
            vy: rnd(0.6, 1.8),
            life: 0,
            max: rnd(12, 24),
            size: rnd(0.8, 1.5),
          });
        }

        drawTaperedTrail(r.trail, { r: 255, g: 210, b: 165 }, 1.75, 0.92);
        ctx.fillStyle = "#fffdf8";
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.1, 0, Math.PI * 2);
        ctx.fill();

        if (r.vy >= -0.8 || r.y <= r.target) {
          burst(r.x, r.y, r.type, r.theme, r.sizeScale, true);
          return false;
        }
        return true;
      });

      // Ascending rocket tail sparks
      rocketSparks = rocketSparks.filter((rs) => rs.life < rs.max);
      for (const rs of rocketSparks) {
        rs.life += dt;
        if (rs.life >= rs.max) continue;
        rs.x += rs.vx * dt;
        rs.y += rs.vy * dt;
        const fade = Math.max(0, 1 - rs.life / rs.max);
        ctx.fillStyle = `rgba(253, 212, 132, ${(fade * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(rs.x, rs.y, rs.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Detonation core flashes
      flashes = flashes.filter((f) => f.life < f.max);
      for (const f of flashes) {
        f.life += dt;
        if (f.life >= f.max) continue;
        const t = Math.max(0, 1 - f.life / f.max);
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * (1 - t * 0.35));
        g.addColorStop(0, `rgba(255,248,252,${(0.42 * t).toFixed(3)})`);
        g.addColorStop(0.45, rgbaStr(f.rgb, 0.2 * t));
        g.addColorStop(1, rgbaStr(f.rgb, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Multi-stage burst stars with tapered motion trails, gravity arc & glitter decay
      parts = parts.filter((p) => p.life < p.max);
      for (const p of parts) {
        p.life += dt;
        const dragStep = Math.pow(p.drag, dt);
        p.vx *= dragStep;
        p.vy = p.vy * dragStep + p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > trailLen) p.trail.shift();

        const progress = p.life / p.max;
        const fade = Math.max(0, 1 - progress);

        // Stage 2 crossette split into 3–4 crisp sub-stars
        if (p.splitStage && !p.splitDone && progress >= 0.44) {
          p.splitDone = true;
          p.life = p.max; // terminate parent star
          if (parts.length < maxParts) {
            const subCount = quality < 0.7 ? 3 : 4;
            for (let k = 0; k < subCount; k++) {
              const a = (k / subCount) * Math.PI * 2 + rnd(-0.25, 0.25);
              const sp = rnd(1.5, 2.7);
              const sx = p.x;
              const sy = p.y;
              parts.push({
                x: sx,
                y: sy,
                vx: p.vx * 0.45 + Math.cos(a) * sp,
                vy: p.vy * 0.45 + Math.sin(a) * sp,
                drag: 0.978,
                grav: 0.046,
                life: 0,
                max: rnd(34, 54),
                rgb: { r: 255, g: 236, b: 210 },
                size: p.size * 0.72,
                trail: [{ x: sx, y: sy }],
                splitStage: false,
                splitDone: true,
                glitter: true,
                twSp: rnd(0.45, 0.8),
                ph: rnd(0, 6.28),
              });
            }
          }
          continue;
        }

        // Spawn lingering cooling embers as large trails burn down
        if (progress > 0.72 && Math.random() < 0.045 * quality && postEmbers.length < 110) {
          postEmbers.push({
            x: p.x,
            y: p.y,
            vx: p.vx * 0.3 + rnd(-0.15, 0.15),
            vy: Math.max(0.15, p.vy * 0.35),
            life: 0,
            max: rnd(38, 72),
            r: rnd(0.8, 1.5),
            ph: rnd(0, 6.28),
          });
        }

        drawTaperedTrail(p.trail, p.rgb, p.size, fade);

        // Soft bloom + incandescent star head
        ctx.fillStyle = rgbaStr(p.rgb, fade * 0.22);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.8, 0, Math.PI * 2);
        ctx.fill();

        // Secondary glitter / crackle strobe decay in final half of flight
        if (p.glitter && progress > 0.48) {
          const strobe = Math.sin(time * p.twSp + p.ph);
          if (strobe > 0.32) {
            drawStarSparkle(p.x, p.y, p.size * 1.15, fade * 0.95, "#fffef5");
          }
        } else {
          ctx.fillStyle = progress < 0.22 ? `rgba(255,252,254,${fade.toFixed(3)})` : rgbaStr(p.rgb, fade);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.65 + 0.45 * fade), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 9. Lingering cooling embers drifting slowly after detonation
      postEmbers = postEmbers.filter((pe) => pe.life < pe.max);
      for (const pe of postEmbers) {
        pe.life += dt;
        if (pe.life >= pe.max) continue;
        pe.vx *= Math.pow(0.985, dt);
        pe.vy = pe.vy * Math.pow(0.985, dt) + 0.018 * dt;
        pe.x += (pe.vx + Math.sin(time * 0.06 + pe.ph) * 0.14) * dt;
        pe.y += pe.vy * dt;
        const fade = Math.max(0, 1 - pe.life / pe.max);
        const tw = 0.55 + 0.45 * Math.sin(time * 0.35 + pe.ph);
        ctx.fillStyle = `rgba(255, ${Math.round(145 + 75 * fade)}, ${Math.round(95 + 80 * fade)}, ${(fade * tw * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pe.x, pe.y, pe.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 10. Year sparkle burst (~2.8s)
      yearSparkles = yearSparkles.filter((ys) => ys.life < ys.max);
      for (const ys of yearSparkles) {
        ys.life += dt;
        if (ys.life >= ys.max) continue;
        ys.vx *= Math.pow(0.96, dt);
        ys.vy = ys.vy * Math.pow(0.96, dt) + 0.02 * dt;
        ys.x += ys.vx * dt;
        ys.y += ys.vy * dt;
        const alpha = Math.sin((ys.life / ys.max) * Math.PI);
        drawStarSparkle(ys.x, ys.y, ys.r, alpha, ys.color);
      }

      // 11. Confetti ribbons
      if (Math.random() < 0.075 * dt * quality) spawnConfetti(1, false);
      ctx.globalCompositeOperation = "source-over";
      confetti = confetti.filter((c) => c.y < h + 20);
      for (const c of confetti) {
        c.sway += 0.03 * dt;
        c.x += (c.vx + Math.sin(c.sway) * 0.5) * dt;
        c.y += c.vy * dt;
        c.rot += c.vr * dt;
        ctx.save();
        ctx.globalAlpha = 0.88;
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.scale(1, Math.cos(c.sway));
        ctx.fillStyle = c.c;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }

      raf = requestAnimationFrame(frame);
    };

    buildHeart();
    resize();
    launchOpeningSalvo();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(frame);
    return () => {
      salvoTimers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [reduced]);

  useEffect(() => {
    if (salvoKey > 0) {
      apiRef.current.launchSalvo?.();
    }
  }, [salvoKey]);

  useEffect(() => {
    if (yearSparkleKey > 0) {
      apiRef.current.triggerYearSparkle?.();
    }
  }, [yearSparkleKey]);

  return <canvas ref={ref} className="pointer-events-none absolute inset-0 z-0 h-full w-full" aria-hidden="true" />;
}

export default function Midnight({ settings, reduced, onGo, onCelebrateSound }) {
  const [stage, setStage] = useState(() => (reduced ? 3 : 0));
  const [salvoKey, setSalvoKey] = useState(0);
  const [yearSparkleKey, setYearSparkleKey] = useState(0);
  const timersRef = useRef([]);

  const runSequence = useCallback(
    (isReplay = false) => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];

      if (reduced) {
        setStage(3);
        if (isReplay) setSalvoKey((k) => k + 1);
        return;
      }

      // 0.0s – 1.8s: Hide all text; fireworks & embers fill the sky first
      setStage(0);
      if (isReplay) {
        setSalvoKey((k) => k + 1);
      }

      // ~1.8s: Reveal HAPPY NEW YEAR
      timersRef.current.push(setTimeout(() => setStage(1), 1800));

      // ~2.8s: Reveal 2027 ♥ + subtle sparkle burst
      timersRef.current.push(
        setTimeout(() => {
          setStage(2);
          setYearSparkleKey((k) => k + 1);
        }, 2800)
      );

      // ~3.5s: Reveal subtitle/message & action buttons
      timersRef.current.push(setTimeout(() => setStage(3), 3500));
    },
    [reduced]
  );

  useEffect(() => {
    runSequence(false);
    return () => {
      timersRef.current.forEach(clearTimeout);
    };
  }, [runSequence]);

  const handleReplay = () => {
    onCelebrateSound?.();
    runSequence(true);
  };

  const seqClass = (minStage) =>
    `midnight-seq ${stage >= minStage ? "midnight-seq-visible" : "midnight-seq-hidden"}`;

  return (
    <section
      aria-label="Midnight reveal"
      style={{
        paddingTop: "max(60px, calc(env(safe-area-inset-top) + 48px))",
        paddingBottom: "max(74px, calc(env(safe-area-inset-bottom) + 60px))",
      }}
      className="step-view flex flex-col items-center justify-center px-5"
    >
      <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(244,114,182,0.16),transparent_62%)]" />
      {/* Subtle horizon city skyline catching ambient firework flashes */}
      <div className="pointer-events-none absolute inset-0 z-0 opacity-45">
        <Skyline />
      </div>

      <MidnightFx
        reduced={reduced}
        salvoKey={salvoKey}
        yearSparkleKey={yearSparkleKey}
        soundEnabled={Boolean(settings.soundEnabled)}
        volume={settings.volume}
      />

      <div
        style={{ gap: "clamp(8px, 1.8vh, 18px)" }}
        className="relative z-10 flex max-w-5xl flex-col items-center justify-center text-center"
      >
        {/* ~1.8s: Headline & HAPPY NEW YEAR */}
        <div className={seqClass(1)}>
          <p
            style={{ fontSize: "clamp(0.66rem, 1.45vh, 0.85rem)" }}
            className="glow-text font-semibold uppercase tracking-[0.38em] text-pink-100 sm:tracking-[0.42em]"
          >
            {settings.midnightHeadline}
          </p>
          <h1
            style={{ fontSize: "clamp(2.35rem, min(7.8vw, 9.5vh), 5.6rem)" }}
            className="font-serif-x glow-text mt-2 font-bold leading-[1.04] tracking-[0.04em] text-white"
          >
            {settings.midnightHappy}
          </h1>
        </div>

        {/* ~2.8s: 2027 ♥ */}
        <p
          style={{ fontSize: "clamp(2.8rem, min(9vw, 10.5vh), 5.8rem)" }}
          className={`font-serif-x glow-text italic leading-none text-[var(--accent)] ${seqClass(2)}`}
        >
          {settings.midnightYear} <span aria-hidden="true">♥</span>
        </p>

        {/* ~3.5s: Subtitle, closing message & CTA buttons + Replay Fireworks */}
        <div
          style={{ gap: "clamp(8px, 1.6vh, 16px)" }}
          className={`flex flex-col items-center ${seqClass(3)}`}
        >
          {settings.midnightSub && (
            <p className="text-[10.5px] uppercase tracking-[0.34em] text-pink-200/90 sm:text-xs">
              {settings.midnightSub}
            </p>
          )}
          {settings.midnightThanks && (
            <p
              style={{ fontSize: "clamp(1.6rem, 3.8vh, 2.45rem)" }}
              className="font-script glow-text leading-snug text-rose-50"
            >
              {settings.midnightThanks}
            </p>
          )}

          <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5 sm:mt-2 sm:gap-3">
            <button
              type="button"
              onClick={() => onGo(2)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[var(--accent)] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[#24091f] shadow-[0_0_22px_var(--accent-glow)] transition hover:brightness-110 sm:px-6"
            >
              Our memories →
            </button>
            <button
              type="button"
              onClick={() => onGo(3)}
              className="frosted-pill inline-flex min-h-[44px] items-center justify-center rounded-full px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-white transition hover:text-white sm:px-6"
            >
              Read my letter
            </button>
            <button
              type="button"
              onClick={handleReplay}
              className="frosted-pill inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-pink-100 transition hover:text-white sm:px-5"
            >
              <span aria-hidden="true">✦</span>
              <span>Replay Fireworks</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
