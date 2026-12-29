import { useEffect, useMemo, useRef, useState } from "react";
import { formatTargetLabel, getTargetMs } from "../lib/settings.js";
import { playCountdownBeep } from "../lib/music.js";
import { Balloons, Moon, Skyline } from "../components/Scenery.jsx";

function split(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    min: Math.floor((total % 3600) / 60),
    sec: total % 60,
  };
}

const pad = (n, len = 2) => String(n).padStart(len, "0");

/**
 * Canvas particle layer for the final 10-second focus mode:
 * - 10..4: soft ambient sparkles around center
 * - 3..1: intensified radial sparkles & rising shimmer
 * - 0: celebratory radial firework + confetti burst
 */
function FinalCountdownFx({ active, intense, bursting, reduced }) {
  const canvasRef = useRef(null);
  const stateRef = useRef({ active, intense, bursting });
  stateRef.current = { active, intense, bursting };
  const burstTriggeredRef = useRef(false);

  useEffect(() => {
    if (!bursting) burstTriggeredRef.current = false;
  }, [bursting]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reduced || (!active && !bursting)) return;
    const ctx = canvas.getContext("2d");
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

    let w = 0;
    let h = 0;
    let raf = 0;
    let last = performance.now();
    let sparkles = [];
    let sparks = [];
    let confetti = [];
    let flash = 0;

    const accentColor = () =>
      getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#f472b6";

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth || window.innerWidth;
      h = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const triggerZeroBurst = () => {
      const cx = w / 2;
      const cy = h / 2;
      const acc = accentColor();
      const palette = [acc, "#ffffff", "#fde68a", "#fbcfe8", "#fcd34d"];
      flash = 1;
      for (let i = 0; i < 95; i++) {
        const angle = (i / 95) * Math.PI * 2 + rnd(-0.05, 0.05);
        const speed = rnd(3.5, 12);
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          max: rnd(26, 48),
          size: rnd(1.6, 3.4),
          color: pick(palette),
        });
      }
      for (let i = 0; i < 70; i++) {
        const angle = rnd(0, Math.PI * 2);
        const speed = rnd(2.5, 9.2);
        confetti.push({
          x: cx + rnd(-20, 20),
          y: cy + rnd(-20, 20),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - rnd(1.5, 4),
          rot: rnd(0, Math.PI * 2),
          vr: rnd(-0.16, 0.16),
          sway: rnd(0, Math.PI * 2),
          w: rnd(5, 9),
          h: rnd(8, 13),
          color: pick(palette),
          life: 0,
          max: rnd(34, 58),
        });
      }
    };

    const drawFourPointStar = (x, y, r, alpha, color) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -r * 2.4);
      ctx.quadraticCurveTo(0, 0, r * 2.4, 0);
      ctx.quadraticCurveTo(0, 0, 0, r * 2.4);
      ctx.quadraticCurveTo(0, 0, -r * 2.4, 0);
      ctx.quadraticCurveTo(0, 0, 0, -r * 2.4);
      ctx.fill();
      ctx.restore();
    };

    const frame = (now) => {
      const dt = Math.min(3, (now - last) / 16.67);
      last = now;
      const { intense: isIntense, bursting: isBursting } = stateRef.current;

      if (isBursting && !burstTriggeredRef.current) {
        burstTriggeredRef.current = true;
        triggerZeroBurst();
      }

      ctx.clearRect(0, 0, w, h);

      if (!isBursting) {
        const maxSparkles = isIntense ? 95 : 32;
        const rate = isIntense ? 1.9 : 0.45;
        const acc = accentColor();
        if (sparkles.length < maxSparkles && Math.random() < rate * dt) {
          const count = isIntense ? 3 : 1;
          for (let k = 0; k < count; k++) {
            const angle = rnd(0, Math.PI * 2);
            const dist = rnd(65, Math.min(w, h) * (isIntense ? 0.46 : 0.38));
            sparkles.push({
              x: w / 2 + Math.cos(angle) * dist,
              y: h / 2 + Math.sin(angle) * dist,
              vx: rnd(-0.35, 0.35),
              vy: -rnd(0.35, isIntense ? 1.55 : 0.85),
              r: rnd(1.1, isIntense ? 3.1 : 2.1),
              life: 0,
              max: rnd(24, 48),
              color: Math.random() < 0.55 ? "#ffffff" : Math.random() < 0.7 ? acc : "#fde68a",
            });
          }
        }
      }

      sparkles = sparkles.filter((s) => s.life < s.max);
      for (const s of sparkles) {
        s.life += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const alpha = Math.sin((s.life / s.max) * Math.PI);
        drawFourPointStar(s.x, s.y, s.r, alpha * 0.9, s.color);
      }

      if (flash > 0.01) {
        const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.48);
        g.addColorStop(0, `rgba(255, 245, 252, ${flash * 0.58})`);
        g.addColorStop(0.45, `rgba(244, 114, 182, ${flash * 0.24})`);
        g.addColorStop(1, "rgba(244, 114, 182, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        flash *= Math.pow(0.82, dt);
      }

      ctx.globalCompositeOperation = "lighter";
      sparks = sparks.filter((p) => p.life < p.max);
      for (const p of sparks) {
        p.life += dt;
        p.vx *= Math.pow(0.96, dt);
        p.vy = p.vy * Math.pow(0.96, dt) + 0.08 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const fade = 1 - p.life / p.max;
        ctx.globalAlpha = Math.max(0, fade);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      confetti = confetti.filter((c) => c.life < c.max);
      for (const c of confetti) {
        c.life += dt;
        c.vx *= Math.pow(0.98, dt);
        c.vy = c.vy * Math.pow(0.98, dt) + 0.14 * dt;
        c.sway += 0.08 * dt;
        c.x += (c.vx + Math.sin(c.sway) * 0.5) * dt;
        c.y += c.vy * dt;
        c.rot += c.vr * dt;
        const fade = 1 - Math.max(0, (c.life - c.max * 0.65) / (c.max * 0.35));
        ctx.save();
        ctx.globalAlpha = Math.max(0, fade);
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.scale(1, Math.cos(c.sway));
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }

      raf = requestAnimationFrame(frame);
    };

    resize();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [active, bursting, reduced]);

  if (reduced || (!active && !bursting)) return null;
  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-25 h-full w-full" aria-hidden="true" />;
}

export default function Countdown({
  settings,
  testTargetMs = null,
  onMidnight,
  onFinalStateChange,
  reduced = false,
}) {
  const realTarget = useMemo(
    () => getTargetMs(settings.targetDate, settings.timezone),
    [settings.targetDate, settings.timezone]
  );
  const target = testTargetMs ?? realTarget;

  const [now, setNow] = useState(() => Date.now());
  const [bursting, setBursting] = useState(false);

  const armedRef = useRef(false);
  const firedRef = useRef(false);
  const lastBeepSecRef = useRef(null);
  const burstTimeoutRef = useRef(null);
  const callbackRef = useRef(onMidnight);
  callbackRef.current = onMidnight;
  const finalStateCbRef = useRef(onFinalStateChange);
  finalStateCbRef.current = onFinalStateChange;
  const soundConfigRef = useRef({ soundEnabled: settings.soundEnabled, volume: settings.volume });
  soundConfigRef.current = { soundEnabled: settings.soundEnabled, volume: settings.volume };

  useEffect(() => {
    clearTimeout(burstTimeoutRef.current);
    const initialRemaining = target - Date.now();
    armedRef.current = initialRemaining > 0;
    firedRef.current = false;
    lastBeepSecRef.current = null;
    setBursting(false);
    setNow(Date.now());
  }, [target]);

  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const rem = target - t;

      if (armedRef.current && rem > 0) {
        const sec = Math.ceil(rem / 1000);
        if (sec >= 1 && sec <= 10 && lastBeepSecRef.current !== sec) {
          lastBeepSecRef.current = sec;
          if (soundConfigRef.current.soundEnabled) {
            playCountdownBeep(sec, Math.max(0.45, soundConfigRef.current.volume));
          }
        }
      }

      if (armedRef.current && !firedRef.current && rem <= 0) {
        firedRef.current = true;
        if (reduced) {
          callbackRef.current();
        } else {
          setBursting(true);
          burstTimeoutRef.current = setTimeout(() => {
            callbackRef.current();
          }, 340);
        }
      }
    };
    tick();
    const id = setInterval(tick, 60);
    return () => clearInterval(id);
  }, [target, reduced]);

  useEffect(() => {
    return () => {
      clearTimeout(burstTimeoutRef.current);
      finalStateCbRef.current?.({ isFinalTen: false, isFinalThree: false });
    };
  }, []);

  const remaining = target - now;
  const secLeft = remaining > 0 ? Math.ceil(remaining / 1000) : 0;
  const isFinalTen = armedRef.current && remaining > 0 && secLeft >= 1 && secLeft <= 10;
  const isFinalThree = isFinalTen && secLeft <= 3;
  const inFocusMode = isFinalTen || bursting;

  useEffect(() => {
    finalStateCbRef.current?.({ isFinalTen: inFocusMode, isFinalThree: isFinalThree || bursting });
  }, [inFocusMode, isFinalThree, bursting]);

  const parts = split(remaining);
  const cards = [
    { k: "DAYS", v: pad(parts.days, 2) },
    { k: "HOURS", v: pad(parts.hours) },
    { k: "MIN", v: pad(parts.min) },
    { k: "SEC", v: pad(parts.sec) },
  ];

  const fadeOutClass = inFocusMode
    ? "pointer-events-none scale-95 opacity-0"
    : "scale-100 opacity-100";

  return (
    <section
      aria-label="Countdown to New Year 2027"
      style={{
        paddingTop: "max(62px, calc(env(safe-area-inset-top) + 50px))",
        paddingBottom: "max(74px, calc(env(safe-area-inset-bottom) + 62px))",
      }}
      className="step-view flex flex-col items-center justify-center px-4"
    >
      {/* Background atmospheric layers strictly absolute & non-interactive */}
      <div className="pointer-events-none absolute right-4 top-14 z-0 h-[clamp(60px,13vh,140px)] w-[clamp(60px,13vh,140px)] sm:right-12 sm:top-16 lg:right-20">
        <Moon className="h-full w-full" />
      </div>
      <Balloons />
      <Skyline />

      {/* Centered Flexbox stack with responsive clamp() spacing so nothing overflows 100dvh */}
      <div
        style={{ gap: "clamp(10px, 2vh, 24px)" }}
        className={`relative z-10 flex w-full max-w-3xl flex-col items-center justify-center text-center transition-all duration-500 ease-out ${fadeOutClass}`}
      >
        <header className="max-w-4xl">
          <h1
            style={{ fontSize: "clamp(2.45rem, min(7vw, 8.2vh), 5.2rem)" }}
            className="font-script glow-text leading-[1.06] text-[var(--accent)]"
          >
            {settings.title}
          </h1>
          <p
            style={{ fontSize: "clamp(0.66rem, 1.45vh, 0.85rem)" }}
            className="mt-1.5 font-medium uppercase tracking-[0.38em] text-pink-100/85 sm:mt-2 sm:tracking-[0.42em]"
          >
            {settings.subtitle}
          </p>
        </header>

        <div className="grid w-full max-w-3xl grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
          {cards.map((c) => (
            <div
              key={c.k}
              style={{
                paddingTop: "clamp(12px, 2.4vh, 28px)",
                paddingBottom: "clamp(12px, 2.4vh, 28px)",
              }}
              className="glow-box flex flex-col items-center justify-center rounded-2xl border border-pink-300/35 bg-white/[0.06] px-3 text-center backdrop-blur-md"
            >
              <span
                style={{ fontSize: "clamp(1.95rem, min(5.4vw, 6.2vh), 3.65rem)" }}
                className="bloom-digit font-semibold leading-none tabular-nums text-white"
              >
                {c.v}
              </span>
              <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.28em] text-pink-100/80 sm:mt-2 sm:text-xs">
                {c.k}
              </span>
            </div>
          ))}
        </div>

        <div style={{ gap: "clamp(6px, 1.2vh, 14px)" }} className="flex flex-col items-center text-center">
          {settings.countdownNote && (
            <p
              style={{ fontSize: "clamp(1.55rem, 3.6vh, 2.35rem)" }}
              className="font-script glow-text italic leading-tight text-pink-50"
            >
              {settings.countdownNote}
            </p>
          )}
          {settings.countdownCaption && (
            <p className="text-[10.5px] font-medium uppercase tracking-[0.32em] text-pink-200/85 sm:text-[11px]">
              {settings.countdownCaption}
            </p>
          )}
          <span className="inline-flex items-center rounded-full bg-[#fdf2f8] px-4 py-1.5 text-[11.5px] font-bold tracking-wide text-[#3a0f33] shadow-[0_0_20px_rgba(255,255,255,0.35)] sm:text-[12px]">
            {formatTargetLabel(settings.targetDate, settings.timezone)}
          </span>
        </div>
      </div>

      {/* Final 10-Second Dramatic Center Focus Mode (10 → 0) */}
      <div
        aria-hidden={!inFocusMode}
        className={`pointer-events-none absolute inset-0 z-20 bg-[#0e040e]/58 backdrop-blur-[4px] transition-opacity duration-500 ${
          inFocusMode ? "opacity-100" : "opacity-0"
        }`}
      />

      <FinalCountdownFx active={isFinalTen} intense={isFinalThree} bursting={bursting} reduced={reduced} />

      {isFinalTen && !bursting && (
        <div
          role="timer"
          aria-live="assertive"
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-4"
        >
          <div key={secLeft} className="relative flex items-center justify-center">
            <span className="final-ring pointer-events-none absolute" aria-hidden="true" />
            {isFinalThree && (
              <span className="final-ring final-ring-delayed pointer-events-none absolute" aria-hidden="true" />
            )}
            <span className="final-digit font-serif-x relative select-none font-bold">{secLeft}</span>
          </div>
        </div>
      )}
    </section>
  );
}
