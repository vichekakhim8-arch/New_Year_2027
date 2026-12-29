import { useEffect, useRef, useState } from "react";

function Seal({ onClick, opened }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={opened}
      aria-label="Break the wax seal to open the letter"
      className="wax-seal relative flex h-[80px] w-[80px] items-center justify-center rounded-full text-white focus:outline-none focus-visible:ring-4 focus-visible:ring-pink-300/60 disabled:cursor-default sm:h-[90px] sm:w-[90px]"
    >
      <svg viewBox="0 0 48 48" className="h-[48%] w-[48%] drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)]" aria-hidden="true">
        <path
          d="M24 41 C 10 31, 4 23, 4 16 C 4 9, 10 5, 16 5 C 20 5, 23 7.5, 24 10 C 25 7.5, 28 5, 32 5 C 38 5, 44 9, 44 16 C 44 23, 38 31, 24 41 Z"
          fill="#ffd1dc"
          opacity="0.9"
        />
      </svg>
      <span className="pointer-events-none absolute inset-2 rounded-full border border-white/20" />
    </button>
  );
}

export default function Letter({ settings, onGo }) {
  const [opened, setOpened] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const timer = useRef(null);
  const speed = settings.revealSpeed;
  const stagger = Math.min(0.24, Math.max(0.14, speed * 0.11));
  const paragraphs = settings.letterBody
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  useEffect(() => () => clearTimeout(timer.current), []);

  const open = () => setOpened(true);
  const replay = () => {
    clearTimeout(timer.current);
    setOpened(false);
    setRunKey((k) => k + 1);
    timer.current = setTimeout(() => setOpened(true), 450);
  };

  let idx = 0;
  const delay = () => {
    const d = speed * 0.35 + idx * stagger;
    idx += 1;
    return { animationDelay: `${d.toFixed(2)}s` };
  };
  const lineCls = (extra = "") => (opened ? `reveal-line ${extra}` : `opacity-0 ${extra}`);

  return (
    <section
      aria-label="A letter from my heart"
      style={{
        paddingTop: "max(60px, calc(env(safe-area-inset-top) + 48px))",
        paddingBottom: "max(74px, calc(env(safe-area-inset-bottom) + 60px))",
        gap: "clamp(8px, 1.5vh, 14px)",
      }}
      className="step-view flex flex-col items-center justify-center px-5 sm:px-7"
    >
      <header className="relative z-10 shrink-0 text-center">
        <p
          style={{ fontSize: "clamp(2.05rem, min(7.2vw, 5.8vh), 3.75rem)" }}
          className="font-script glow-text leading-tight text-[var(--accent)]"
        >
          {settings.letterHeading || "+ a letter from my heart"}
        </p>
      </header>

      <div className="relative z-10 flex min-h-0 w-full max-w-[650px] flex-col items-stretch" key={runKey}>
        {/* Top rose-gold roller pinned cleanly above the scrollable parchment */}
        <div
          className="relative z-20 mx-[-10px] h-6 shrink-0 rounded-full bg-[linear-gradient(180deg,#fbd4bd,#e0a184_45%,#9a5b43)] shadow-[0_8px_18px_rgba(0,0,0,0.45),inset_0_2px_3px_rgba(255,255,255,0.5)] sm:mx-[-18px] sm:h-7"
          aria-hidden="true"
        >
          <span className="absolute left-[-5px] top-[-3px] h-8 w-3.5 rounded-full bg-[linear-gradient(90deg,#f7c7aa,#b5715a)] sm:h-9 sm:w-4" />
          <span className="absolute right-[-5px] top-[-3px] h-8 w-3.5 rounded-full bg-[linear-gradient(90deg,#b5715a,#f7c7aa)] sm:h-9 sm:w-4" />
        </div>

        {/* Scrollable parchment body strictly between top & bottom rollers */}
        <div className="relative min-h-0 overflow-hidden">
          <div
            className={`scroll-unroll parchment relative text-[#4a2a24] shadow-[0_24px_50px_rgba(0,0,0,0.5)] ${
              opened ? "open" : ""
            }`}
            style={{ "--unroll": `${speed}s` }}
          >
            <div className="scroll-paper thin-scroll px-5 pt-6 pb-12 sm:px-10 sm:pt-8 sm:pb-12">
              <h2 className="font-serif-x text-center text-xl font-bold leading-snug text-[#5a1f2e] sm:text-3xl">
                <span className={lineCls()} style={delay()}>
                  {settings.letterTitle}
                </span>
              </h2>
              <div className="mx-auto my-3.5 h-px w-24 bg-gradient-to-r from-transparent via-[#9d2663]/60 to-transparent" />
              <p className="font-script text-2xl text-[#7a2a4a] sm:text-3xl">
                <span className={lineCls()} style={delay()}>
                  {settings.letterRecipient},
                </span>
              </p>
              <div className="mt-3.5 space-y-3.5 font-serif-x text-[14.5px] leading-[1.8] text-[#3f2620] sm:text-[16px]">
                {paragraphs.map((p, i) => (
                  <p key={i}>
                    <span className={lineCls()} style={delay()}>
                      {p}
                    </span>
                  </p>
                ))}
              </div>
              <div className="mt-7 text-right">
                <p className="font-serif-x italic text-[#5a2a3a]">
                  <span className={lineCls()} style={delay()}>
                    {settings.letterSignoff}
                  </span>
                </p>
                <p className="font-script mt-1 text-3xl text-[#9d2663] sm:text-4xl">
                  <span className={lineCls()} style={delay()}>
                    {settings.letterSender}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Sealed state overlay with clickable red wax heart seal */}
          <div
            className={`absolute inset-0 z-10 flex flex-col items-center justify-center bg-[linear-gradient(90deg,#c9a06f,#f6e7c8_18%,#f1dcb2_50%,#f6e7c8_82%,#c9a06f)] shadow-[0_18px_40px_rgba(0,0,0,0.5)] transition-opacity duration-700 ${
              opened ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
          >
            <Seal onClick={open} opened={opened} />
            <p className="mt-3.5 text-[11px] font-semibold uppercase tracking-[0.28em] text-[#6b3a2a]">
              Tap the seal to read
            </p>
          </div>
        </div>

        {/* Bottom roller pinned cleanly outside .scroll-paper with zero overlap */}
        <div
          className="relative z-20 mx-[-10px] h-6 shrink-0 rounded-full bg-[linear-gradient(180deg,#9a5b43,#e0a184_55%,#fbd4bd)] shadow-[0_12px_20px_rgba(0,0,0,0.45),inset_0_-2px_3px_rgba(255,255,255,0.35)] sm:mx-[-18px] sm:h-7"
          aria-hidden="true"
        />

        {/* Comfortable 18px–20px breathing room below the bottom roller */}
        <div className="mt-[18px] flex shrink-0 flex-wrap items-center justify-center gap-2.5 sm:mt-5 sm:gap-3">
          {onGo && (
            <button
              type="button"
              onClick={() => onGo(2)}
              className="frosted-pill inline-flex min-h-[44px] items-center justify-center rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-pink-50 transition hover:text-white sm:px-5 sm:text-xs sm:tracking-[0.18em]"
            >
              ← Our memories
            </button>
          )}
          <button
            type="button"
            onClick={replay}
            className="frosted-pill inline-flex min-h-[44px] items-center justify-center rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-white transition sm:px-5 sm:text-xs sm:tracking-[0.18em]"
          >
            ↻ Replay the unrolling
          </button>
        </div>
      </div>
    </section>
  );
}
