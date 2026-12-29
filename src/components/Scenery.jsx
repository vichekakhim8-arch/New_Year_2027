import { useEffect, useId, useRef } from "react";

/* ---------------- Global background: stars + petals + optional countdown boost ---------------- */

export function Background({ reduced, boost = false }) {
  const canvasRef = useRef(null);
  const boostRef = useRef(boost);
  boostRef.current = boost;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();
    let stars = [];
    let petals = [];
    let sparkles = [];

    const rand = (a, b) => a + Math.random() * (b - a);

    const makePetal = (fresh) => ({
      x: rand(0, w),
      y: fresh ? rand(-h, 0) : -20,
      s: rand(5, 10.5),
      vx: rand(-0.15, 0.32),
      vy: rand(0.35, 0.85),
      rot: rand(0, Math.PI * 2),
      vr: rand(-0.02, 0.02),
      wob: rand(0, Math.PI * 2),
      alpha: rand(0.28, 0.68),
    });

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(165, Math.floor((w * h) / 9000));
      stars = Array.from({ length: count }, () => ({
        x: rand(0, w),
        y: rand(0, h),
        r: rand(0.4, 1.6),
        tw: rand(0, Math.PI * 2),
        sp: rand(0.01, 0.04),
      }));
      const pc = reduced ? 0 : Math.min(22, Math.floor(w / 68));
      petals = Array.from({ length: pc }, () => makePetal(true));
    };

    const drawStars = (t, boosted) => {
      const speedMul = boosted ? 2.6 : 1;
      for (const s of stars) {
        const wave = 0.5 + 0.5 * Math.sin(t * s.sp * speedMul + s.tw);
        const a = boosted ? 0.5 + 0.5 * wave : 0.32 + 0.68 * wave;
        const radius = boosted ? s.r * (1 + wave * 0.35) : s.r;
        ctx.beginPath();
        ctx.fillStyle = `rgba(255, 236, 246, ${a})`;
        ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawPetal = (p) => {
      const flip = Math.abs(Math.cos(p.wob));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(0.35 + 0.65 * flip, 1);
      const g = ctx.createLinearGradient(0, -p.s, 0, p.s);
      g.addColorStop(0, `rgba(255, 210, 228, ${p.alpha})`);
      g.addColorStop(1, `rgba(219, 77, 140, ${p.alpha * 0.85})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -p.s);
      ctx.bezierCurveTo(p.s * 0.9, -p.s * 0.5, p.s * 0.8, p.s * 0.8, 0, p.s);
      ctx.bezierCurveTo(-p.s * 0.8, p.s * 0.8, -p.s * 0.9, -p.s * 0.5, 0, -p.s);
      ctx.fill();
      ctx.restore();
    };

    const frame = (now) => {
      const dt = Math.min(3, (now - last) / 16.67);
      last = now;
      const boosted = boostRef.current;
      ctx.clearRect(0, 0, w, h);
      drawStars(now, boosted);

      const speedBoost = boosted ? 1.55 : 1;
      for (const p of petals) {
        p.y += p.vy * dt * speedBoost;
        p.x += (p.vx + Math.sin(p.wob) * 0.4) * dt * speedBoost;
        p.wob += 0.02 * dt * speedBoost;
        p.rot += p.vr * dt * speedBoost;
        drawPetal(p);
        if (p.y > h + 30) Object.assign(p, makePetal(false));
      }

      if (boosted && sparkles.length < 48 && Math.random() < 0.65 * dt) {
        sparkles.push({
          x: rand(w * 0.12, w * 0.88),
          y: rand(h * 0.12, h * 0.88),
          vy: -rand(0.4, 1.2),
          r: rand(1.2, 2.8),
          life: 0,
          max: rand(26, 48),
        });
      }
      sparkles = sparkles.filter((sp) => sp.life < sp.max);
      for (const sp of sparkles) {
        sp.life += dt;
        sp.y += sp.vy * dt;
        const a = Math.sin((sp.life / sp.max) * Math.PI);
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.fillStyle = `rgba(255, 240, 248, ${a * 0.9})`;
        ctx.beginPath();
        ctx.moveTo(0, -sp.r * 2.2);
        ctx.quadraticCurveTo(0, 0, sp.r * 2.2, 0);
        ctx.quadraticCurveTo(0, 0, 0, sp.r * 2.2);
        ctx.quadraticCurveTo(0, 0, -sp.r * 2.2, 0);
        ctx.quadraticCurveTo(0, 0, 0, -sp.r * 2.2);
        ctx.fill();
        ctx.restore();
      }

      raf = requestAnimationFrame(frame);
    };

    resize();
    window.addEventListener("resize", resize);
    if (reduced) {
      drawStars(0, false);
    } else {
      raf = requestAnimationFrame(frame);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [reduced]);

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div className="mist mist-a" />
      <div className="mist mist-b" />
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-0" />
    </div>
  );
}

/* ---------------- Minimalist botanical SVG line-art + silhouette petals ---------------- */

export function BotanicalSprig({ className = "", flip = false }) {
  return (
    <svg
      viewBox="0 0 240 310"
      fill="none"
      className={className}
      style={{ transform: flip ? "scaleX(-1)" : undefined }}
      aria-hidden="true"
    >
      {/* Subtle translucent silhouette petals & leaves */}
      <g fill="currentColor" fillOpacity="0.16">
        {/* Main open botanical bloom silhouette */}
        <path d="M98 114 C72 94, 68 58, 92 44 C106 36, 120 52, 112 78 C108 92, 102 104, 98 114 Z" />
        <path d="M98 114 C106 82, 132 62, 152 74 C166 84, 154 110, 126 116 C114 118, 104 116, 98 114 Z" />
        <path d="M98 114 C70 116, 48 96, 56 74 C62 58, 84 66, 94 90 C96 98, 98 106, 98 114 Z" />
        <path d="M98 114 C118 114, 142 100, 142 122 C142 138, 116 140, 98 114 Z" />
        {/* Secondary rosebud silhouette */}
        <path d="M164 176 C156 154, 170 134, 186 140 C198 146, 190 168, 164 176 Z" />
        {/* Translucent leaves along stems */}
        <path d="M56 206 C30 194, 20 168, 34 154 C52 164, 58 186, 56 206 Z" />
        <path d="M74 174 C98 164, 114 176, 108 194 C92 194, 80 186, 74 174 Z" />
        <path d="M114 228 C100 208, 108 188, 124 190 C130 204, 124 218, 114 228 Z" />
        <path d="M136 206 C158 204, 174 216, 166 232 C150 228, 140 218, 136 206 Z" />
      </g>

      {/* Delicate minimalist botanical line-art */}
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        {/* Primary & secondary stems */}
        <path d="M12 312 C24 248, 54 182, 98 114" strokeWidth="1.25" strokeOpacity="0.85" />
        <path d="M34 312 C66 264, 112 218, 164 176" strokeWidth="1.05" strokeOpacity="0.7" />
        <path d="M6 312 C14 274, 22 246, 28 222" strokeWidth="0.9" strokeOpacity="0.45" />

        {/* Main bloom line-art */}
        <path d="M98 114 C72 94, 68 58, 92 44 C106 36, 120 52, 112 78" strokeWidth="1.15" />
        <path d="M98 114 C106 82, 132 62, 152 74 C166 84, 154 110, 126 116" strokeWidth="1.15" />
        <path d="M98 114 C70 116, 48 96, 56 74 C62 58, 84 66, 94 90" strokeWidth="1.1" />
        <path d="M84 74 C94 58, 118 58, 126 76" strokeWidth="0.95" strokeOpacity="0.75" />
        <path d="M98 114 C118 114, 142 100, 142 122 C142 138, 116 140, 98 114" strokeWidth="1.0" strokeOpacity="0.8" />
        {/* Calyx */}
        <path d="M90 118 L98 114 L106 120" strokeWidth="1.0" strokeOpacity="0.7" />

        {/* Stamen filaments */}
        <path d="M98 104 L102 84" strokeWidth="0.85" strokeOpacity="0.7" />
        <path d="M95 104 L92 86" strokeWidth="0.85" strokeOpacity="0.7" />
        <path d="M101 105 L111 90" strokeWidth="0.85" strokeOpacity="0.7" />

        {/* Secondary bud line-art */}
        <path d="M164 176 C156 154, 170 134, 186 140 C198 146, 190 168, 164 176 Z" strokeWidth="1.05" />
        <path d="M168 166 C172 152, 182 146, 188 150" strokeWidth="0.85" strokeOpacity="0.7" />

        {/* Leaves + midrib veins */}
        <path d="M56 206 C30 194, 20 168, 34 154 C52 164, 58 186, 56 206 Z" strokeWidth="1.0" strokeOpacity="0.8" />
        <path d="M55 204 C46 186, 40 172, 35 158" strokeWidth="0.75" strokeOpacity="0.55" />

        <path d="M74 174 C98 164, 114 176, 108 194 C92 194, 80 186, 74 174 Z" strokeWidth="1.0" strokeOpacity="0.75" />
        <path d="M76 175 C88 180, 98 186, 105 192" strokeWidth="0.75" strokeOpacity="0.5" />

        <path d="M114 228 C100 208, 108 188, 124 190 C130 204, 124 218, 114 228 Z" strokeWidth="0.95" strokeOpacity="0.7" />
        <path d="M136 206 C158 204, 174 216, 166 232 C150 228, 140 218, 136 206 Z" strokeWidth="0.95" strokeOpacity="0.7" />

        <path d="M28 222 C16 206, 18 188, 30 186 C36 198, 34 212, 28 222 Z" strokeWidth="0.85" strokeOpacity="0.5" />
      </g>

      {/* Tiny stamen & botanical dew dots */}
      <g fill="currentColor" fillOpacity="0.75">
        <circle cx="102" cy="82" r="1.7" />
        <circle cx="91" cy="84" r="1.5" />
        <circle cx="112" cy="89" r="1.5" />
        <circle cx="136" cy="54" r="1.2" fillOpacity="0.4" />
        <circle cx="64" cy="48" r="1.1" fillOpacity="0.35" />
      </g>
    </svg>
  );
}

/**
 * Soft minimalist botanical corner line-art blended into the dark plum background.
 * Kept strictly behind all interactive elements (z-[1], pointer-events-none)
 * and faded further on 3. Memories so it never distracts from photos.
 */
export function RoseCorners({ dimmed = false }) {
  const opacityClass = dimmed ? "opacity-[0.07]" : "opacity-[0.21]";
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div
        className={`botanical-sway pointer-events-none absolute bottom-0 left-0 z-0 h-[clamp(170px,28vh,290px)] w-[clamp(135px,22vh,225px)] text-pink-200 transition-opacity duration-700 ${opacityClass}`}
        style={{ color: "color-mix(in srgb, var(--accent) 65%, #fce7f3)" }}
      >
        <BotanicalSprig className="h-full w-full" />
      </div>
      <div
        className={`botanical-sway pointer-events-none absolute bottom-0 right-0 z-0 h-[clamp(160px,26vh,275px)] w-[clamp(128px,21vh,215px)] text-pink-200 transition-opacity duration-700 ${opacityClass}`}
        style={{
          animationDelay: "-5s",
          color: "color-mix(in srgb, var(--accent) 65%, #fce7f3)",
        }}
      >
        <BotanicalSprig flip className="h-full w-full" />
      </div>
    </div>
  );
}

/* ---------------- Luminous full moon ---------------- */

export function Moon({ className = "" }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <div className={`pointer-events-none relative ${className}`} aria-hidden="true">
      <div className="absolute -inset-[45%] rounded-full bg-[radial-gradient(circle,rgba(255,205,230,0.35)_0%,rgba(244,114,182,0.12)_40%,transparent_70%)] blur-md" />
      <div className="absolute -left-[20%] top-[30%] h-[40%] w-[90%] rounded-full bg-[rgba(255,220,240,0.14)] blur-2xl" />
      <div className="absolute -right-[15%] top-[65%] h-[25%] w-[70%] rounded-full bg-[rgba(255,200,225,0.12)] blur-xl" />
      <svg viewBox="0 0 100 100" className="relative h-full w-full drop-shadow-[0_0_30px_rgba(255,200,230,0.7)]">
        <defs>
          <radialGradient id={`moon${uid}`} cx="38%" cy="36%" r="68%">
            <stop offset="0%" stopColor="#fffdf6" />
            <stop offset="55%" stopColor="#fbeedd" />
            <stop offset="100%" stopColor="#e9cdb8" />
          </radialGradient>
          <radialGradient id={`moonshade${uid}`} cx="70%" cy="70%" r="60%">
            <stop offset="60%" stopColor="#c99c8c" stopOpacity="0" />
            <stop offset="100%" stopColor="#a7746a" stopOpacity="0.35" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="49" fill={`url(#moon${uid})`} />
        <g fill="#b98c7c" opacity="0.22">
          <circle cx="36" cy="38" r="9" />
          <circle cx="60" cy="56" r="12" />
          <circle cx="44" cy="68" r="6" />
          <circle cx="70" cy="32" r="5" />
          <circle cx="28" cy="60" r="4" />
          <circle cx="54" cy="24" r="3.5" />
        </g>
        <g fill="#a57a6b" opacity="0.14">
          <circle cx="37" cy="40" r="6" />
          <circle cx="61" cy="58" r="8" />
        </g>
        <circle cx="50" cy="50" r="49" fill={`url(#moonshade${uid})`} />
      </svg>
    </div>
  );
}

/* ---------------- Floating pink balloons ---------------- */

const BALLOONS = [
  { x: 4, y: 18, w: 44, c: "pink", dur: 9, delay: 0, dx: 10 },
  { x: 12, y: 52, w: 32, c: "rose", dur: 11, delay: -3, dx: -8 },
  { x: 3, y: 68, w: 26, c: "white", dur: 8, delay: -5, dx: 6 },
  { x: 86, y: 22, w: 36, c: "gold", dur: 10, delay: -2, dx: -10 },
  { x: 91, y: 54, w: 46, c: "pink", dur: 12, delay: -6, dx: 8 },
  { x: 81, y: 71, w: 28, c: "white", dur: 9, delay: -4, dx: -6 },
];

export function Balloons() {
  return (
    <div className="pointer-events-none absolute inset-0 hidden overflow-hidden md:block" aria-hidden="true">
      <svg width="0" height="0" className="absolute">
        <defs>
          {[
            ["pink", "#ffc2e0", "#f472b6", "#9d2663"],
            ["rose", "#ffd9c7", "#e8a48a", "#8a4a38"],
            ["gold", "#fff1cc", "#f6c46b", "#8a5a1c"],
            ["white", "#ffffff", "#f7d9ea", "#b38aa2"],
          ].map(([name, a, b, c]) => (
            <radialGradient key={name} id={`balloon-${name}`} cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor={a} />
              <stop offset="45%" stopColor={b} />
              <stop offset="100%" stopColor={c} />
            </radialGradient>
          ))}
        </defs>
      </svg>
      {BALLOONS.map((b, i) => (
        <div
          key={i}
          className="balloon-float absolute"
          style={{
            left: `${b.x}%`,
            top: `${b.y}%`,
            width: `${b.w}px`,
            "--dur": `${b.dur}s`,
            "--delay": `${b.delay}s`,
            "--dx": `${b.dx}px`,
          }}
        >
          <svg viewBox="0 0 60 150" className="h-auto w-full overflow-visible drop-shadow-[0_8px_14px_rgba(0,0,0,0.35)]">
            <path
              className="balloon-sway"
              d="M30 84 C 18 104, 44 118, 30 150"
              fill="none"
              stroke="rgba(255,235,245,0.55)"
              strokeWidth="1.2"
            />
            <ellipse cx="30" cy="50" rx="26" ry="33" fill={`url(#balloon-${b.c})`} />
            <ellipse cx="30" cy="50" rx="26" ry="33" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="0.8" />
            <ellipse cx="20" cy="34" rx="6" ry="11" fill="#fff" opacity="0.7" transform="rotate(20 20 34)" />
            <ellipse cx="38" cy="62" rx="3" ry="5" fill="#fff" opacity="0.25" />
            <path d="M26 82 L34 82 L30 88 Z" fill={b.c === "gold" ? "#c8902e" : "#b03a7a"} />
          </svg>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Phnom Penh skyline (seamless, edge-to-edge) ---------------- */

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildSkyline() {
  const rnd = seeded(2027);
  const W = 1440;
  const GROUND = 200;
  const parts = [];
  const windows = [];
  let x = 0;
  const spireStart = 600;
  const spireEnd = 800;
  while (x < W) {
    let w = 26 + rnd() * 54;
    if (x + w > W - 10) w = W - x;
    if (x > spireStart - 30 && x < spireEnd) {
      x = spireEnd;
      continue;
    }
    const tall = rnd();
    const h = tall > 0.82 ? 110 + rnd() * 60 : 36 + rnd() * 70;
    parts.push({ x, w, y: GROUND - h, h });
    for (let wy = GROUND - h + 8; wy < GROUND - 8; wy += 11) {
      for (let wx = x + 5; wx < x + w - 6; wx += 8) {
        if (rnd() > 0.55) {
          windows.push({ x: wx, y: wy, c: rnd() > 0.5 ? "#ffd88a" : "#ffb36b" });
        }
      }
    }
    x += w + rnd() * 3;
  }
  return { parts, windows, GROUND, W };
}

const SKY = buildSkyline();

export function Skyline() {
  const { parts, windows, GROUND, W } = SKY;
  return (
    <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-0 h-[clamp(115px,21vh,215px)] overflow-hidden" aria-hidden="true">
      <div className="absolute inset-x-0 bottom-0 h-[60%] bg-[radial-gradient(ellipse_at_50%_100%,rgba(244,114,182,0.28),transparent_70%)] blur-md" />
      <div className="absolute inset-x-[-5%] bottom-[-10%] h-[45%] rounded-[50%] bg-[rgba(255,214,235,0.12)] blur-2xl" />
      <svg
        viewBox={`0 0 ${W} 230`}
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 h-full w-full"
      >
        <defs>
          <linearGradient id="skyFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6a2468" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#2e0f2c" stopOpacity="1" />
          </linearGradient>
        </defs>
        <g fill="url(#skyFade)">
          {parts.map((b, i) => (
            <rect key={i} x={b.x} y={b.y + 30} width={b.w} height={b.h} />
          ))}
        </g>
        <g fill="#2a0e2a">
          <rect x="650" y="110" width="100" height="120" />
          <rect x="662" y="88" width="76" height="26" />
          <rect x="672" y="70" width="56" height="20" />
          <path d="M680 70 L700 24 L720 70 Z" />
          <rect x="690" y="10" width="20" height="16" />
          <path d="M636 130 L650 112 L650 140 Z" />
          <path d="M764 130 L750 112 L750 140 Z" />
          <rect x="610" y="150" width="40" height="80" />
          <rect x="750" y="150" width="40" height="80" />
          <path d="M600 150 L630 138 L660 150 Z" />
          <path d="M780 150 L810 138 L840 150 Z" />
        </g>
        <g>
          {windows
            .filter((w) => w.x < 600 || w.x > 800)
            .map((w, i) => (
              <rect
                key={i}
                x={w.x}
                y={w.y + 30}
                width="3.5"
                height="5"
                fill={w.c}
                className="window-flicker"
                style={{ animationDelay: `${(i % 9) * -0.7}s` }}
              />
            ))}
          {[700, 683, 716, 672, 728].map((x, i) => (
            <rect key={"s" + i} x={x} y={130 + (i % 2) * 14} width="3" height="5" fill="#ffd88a" className="window-flicker" />
          ))}
        </g>
        <rect x="0" y={GROUND + 28} width={W} height="12" fill="#170716" />
      </svg>
    </div>
  );
}
