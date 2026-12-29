import { useCallback, useEffect, useRef, useState } from "react";

const REST_TILTS = [-2.2, 1.8, -1.4, 2.3, -1.8, 1.5];
const FLOAT_DURS = [6.4, 7.2, 5.9, 6.8, 7.5, 6.1];
const INACTIVITY_RESUME_MS = 5000;

export default function Memories({ settings, reduced = false, onGo }) {
  const memories = settings.memories || [];
  const autoAdvanceMs = Math.max(1200, Number(settings.memoriesAutoAdvanceMs) || 3800);
  const count = memories.length;

  const [active, setActive] = useState(null);
  const [userPaused, setUserPaused] = useState(() => Boolean(reduced));
  const [hoverPaused, setHoverPaused] = useState(false);
  const [cooldownPaused, setCooldownPaused] = useState(false);

  const trackRef = useRef(null);
  const cardRefs = useRef([]);
  const currentIdxRef = useRef(0);
  const resumeTimerRef = useRef(null);
  const programmaticScrollRef = useRef(false);
  const progClearTimerRef = useRef(null);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  // Smart pause on manual interaction; auto-resumes after 5s of inactivity
  const triggerInactivityPause = useCallback(() => {
    setCooldownPaused(true);
    clearResumeTimer();
    resumeTimerRef.current = setTimeout(() => {
      setCooldownPaused(false);
    }, INACTIVITY_RESUME_MS);
  }, [clearResumeTimer]);

  useEffect(() => {
    return () => {
      clearResumeTimer();
      clearTimeout(progClearTimerRef.current);
    };
  }, [clearResumeTimer]);

  // Helper to get exact centered scrollLeft for a given card index
  const getTargetLeftForCard = useCallback((idx) => {
    const el = trackRef.current;
    const card = cardRefs.current[idx];
    if (!el || !card) return 0;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const centered = card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2;
    return Math.max(0, Math.min(maxScroll, centered));
  }, []);

  const scrollToCardIndex = useCallback(
    (idx) => {
      const el = trackRef.current;
      if (!el || count === 0) return;
      const safeIdx = ((idx % count) + count) % count;
      currentIdxRef.current = safeIdx;
      const targetLeft = safeIdx === 0 ? 0 : getTargetLeftForCard(safeIdx);

      programmaticScrollRef.current = true;
      clearTimeout(progClearTimerRef.current);
      el.scrollTo({ left: targetLeft, behavior: "smooth" });
      progClearTimerRef.current = setTimeout(() => {
        programmaticScrollRef.current = false;
      }, 650);
    },
    [count, getTargetLeftForCard]
  );

  // Advance smoothly to the next Polaroid card, looping cleanly back to card 0 at the end
  const advanceNextCard = useCallback(() => {
    const el = trackRef.current;
    if (!el || count <= 1) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);

    // If carousel has no overflow, cycle index quietly
    if (maxScroll <= 4) {
      currentIdxRef.current = (currentIdxRef.current + 1) % count;
      return;
    }

    // If already at the end of the track, loop cleanly back to the first card
    if (el.scrollLeft >= maxScroll - 8 || currentIdxRef.current >= count - 1) {
      scrollToCardIndex(0);
      return;
    }

    // Find next card index that produces visible forward progress
    let nextIdx = currentIdxRef.current + 1;
    while (nextIdx < count - 1 && getTargetLeftForCard(nextIdx) <= el.scrollLeft + 10) {
      nextIdx += 1;
    }
    if (getTargetLeftForCard(nextIdx) <= el.scrollLeft + 6) {
      scrollToCardIndex(0);
    } else {
      scrollToCardIndex(nextIdx);
    }
  }, [count, getTargetLeftForCard, scrollToCardIndex]);

  // Step backward/forward on `<` / `>` click and trigger smart pause + 5s auto-resume
  const handleArrowStep = (dir) => {
    triggerInactivityPause();
    const el = trackRef.current;
    if (!el || count <= 1) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);

    if (dir > 0) {
      advanceNextCard();
      return;
    }

    // Step left (wrap to last card if already at start)
    if (el.scrollLeft <= 8 || currentIdxRef.current <= 0) {
      currentIdxRef.current = count - 1;
      programmaticScrollRef.current = true;
      clearTimeout(progClearTimerRef.current);
      el.scrollTo({ left: maxScroll, behavior: "smooth" });
      progClearTimerRef.current = setTimeout(() => {
        programmaticScrollRef.current = false;
      }, 650);
      return;
    }

    let prevIdx = currentIdxRef.current - 1;
    while (prevIdx > 0 && getTargetLeftForCard(prevIdx) >= el.scrollLeft - 10) {
      prevIdx -= 1;
    }
    scrollToCardIndex(Math.max(0, prevIdx));
  };

  // Sync currentIdxRef when user swipes/scrolls manually
  const handleTrackScroll = () => {
    const el = trackRef.current;
    if (!el || programmaticScrollRef.current || count === 0) return;
    const viewCenter = el.scrollLeft + el.clientWidth / 2;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < count; i++) {
      const card = cardRefs.current[i];
      if (!card) continue;
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(cardCenter - viewCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    currentIdxRef.current = bestIdx;
  };

  const handleWheel = (e) => {
    const el = trackRef.current;
    if (!el) return;
    triggerInactivityPause();
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
    }
  };

  // Lightbox open/close handlers
  const openLightbox = (idx) => {
    clearResumeTimer();
    setCooldownPaused(false);
    setActive(idx);
  };

  const closeLightbox = useCallback(() => {
    setActive(null);
    setHoverPaused(false);
    // Resume auto-play cleanly when Lightbox closes
    clearResumeTimer();
    setCooldownPaused(false);
  }, [clearResumeTimer]);

  useEffect(() => {
    if (active === null) return;
    if (active >= count) {
      setActive(null);
      return;
    }
    const onKey = (e) => {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowRight") setActive((i) => (i + 1) % count);
      if (e.key === "ArrowLeft") setActive((i) => (i - 1 + count) % count);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, count, closeLightbox]);

  const isAutoPlaying =
    count > 1 && !userPaused && !hoverPaused && !cooldownPaused && active === null;

  useEffect(() => {
    if (!isAutoPlaying) return;
    const id = setInterval(() => {
      advanceNextCard();
    }, autoAdvanceMs);
    return () => clearInterval(id);
  }, [isAutoPlaying, advanceNextCard, autoAdvanceMs]);

  const toggleUserPause = () => {
    clearResumeTimer();
    setCooldownPaused(false);
    setHoverPaused(false);
    setUserPaused((p) => !p);
  };

  const current = active !== null ? memories[active] : null;

  return (
    <section
      aria-label="Our beautiful memories"
      style={{
        paddingTop: "max(62px, calc(env(safe-area-inset-top) + 50px))",
        paddingBottom: "max(74px, calc(env(safe-area-inset-bottom) + 60px))",
      }}
      className="step-view flex flex-col items-center justify-between"
    >
      <header className="relative z-20 max-w-5xl shrink-0 px-5 text-center">
        {settings.memoriesEyebrow && (
          <p
            style={{ fontSize: "clamp(0.65rem, 1.35vh, 0.82rem)" }}
            className="glow-text font-semibold uppercase tracking-[0.4em] text-pink-100/90"
          >
            {settings.memoriesEyebrow}
          </p>
        )}
        <h1
          style={{ fontSize: "clamp(1.65rem, min(5vw, 5.4vh), 3.1rem)" }}
          className="font-serif-x glow-text mt-1.5 font-bold uppercase leading-tight tracking-[0.08em] text-white sm:mt-2"
        >
          {settings.memoriesTitle || "OUR BEAUTIFUL MEMORIES"}{" "}
          <span className="text-[var(--accent)]" aria-hidden="true">
            ♥
          </span>
        </h1>
        <p className="mt-1.5 text-[11px] italic text-pink-100/65 sm:text-xs">
          Auto-gliding memories · hover or swipe to pause · click any Polaroid to view
        </p>
      </header>

      {/* Single-row horizontal snap carousel strictly scoped inside 100dvh */}
      <div className="relative z-20 flex min-h-0 w-full flex-1 items-center justify-center">
        {count === 0 ? (
          <div className="glow-box mx-5 max-w-md rounded-2xl border border-pink-300/25 bg-white/[0.04] px-6 py-10 text-center backdrop-blur-md">
            <p className="font-hand text-3xl text-pink-100/90">No memories added yet</p>
            <p className="mt-2 text-xs text-pink-100/65">Open Settings ⚙ → 3. Memories to upload or paste photos.</p>
          </div>
        ) : (
          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onWheel={handleWheel}
            onTouchStart={() => {
              clearResumeTimer();
              setCooldownPaused(true);
            }}
            onTouchEnd={triggerInactivityPause}
            onTouchCancel={triggerInactivityPause}
            onPointerDown={(e) => {
              if (e.pointerType !== "mouse") {
                clearResumeTimer();
                setCooldownPaused(true);
              }
            }}
            role="region"
            aria-label="Memories Polaroid carousel"
            className="memories-carousel no-scrollbar flex w-full items-center gap-7 px-[max(28px,14vw)] py-6 sm:gap-9"
          >
            {memories.map((m, idx) => {
              const tilt = REST_TILTS[idx % REST_TILTS.length];
              const dur = FLOAT_DURS[idx % FLOAT_DURS.length];
              const delay = -((idx * 1.15) % dur);
              return (
                <div
                  key={m.id || idx}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  onMouseEnter={() => {
                    clearResumeTimer();
                    setHoverPaused(true);
                  }}
                  onMouseLeave={() => {
                    setHoverPaused(false);
                    triggerInactivityPause();
                  }}
                  className="memory-float shrink-0"
                  style={{
                    width: "clamp(184px, 27.5vh, 254px)",
                    "--float-dur": `${dur}s`,
                    "--float-delay": `${delay.toFixed(2)}s`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => openLightbox(idx)}
                    aria-label={`Open photo: ${m.caption}`}
                    style={{ "--tilt": `${tilt}deg` }}
                    className="polaroid-card group block w-full rounded-[8px] p-2.5 pb-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:p-3 sm:pb-4"
                  >
                    <div className="aspect-[4/5] w-full overflow-hidden rounded-[4px] border border-[#3b2530]/12 bg-[#ded4ce]">
                      <img
                        src={m.src}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                    </div>
                    <span className="font-hand mt-2.5 block min-h-[1.6rem] truncate px-1 text-center text-[19px] leading-snug text-[#3a252d] sm:text-[21px]">
                      {m.caption}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom carousel controls (<, Pause/Play toggle, >) & manual step CTA */}
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-center gap-2 px-4 sm:gap-2.5">
        {count > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleArrowStep(-1)}
              aria-label="Previous memory card"
              className="frosted-pill inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-lg text-pink-100 transition hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              ‹
            </button>

            <button
              type="button"
              onClick={toggleUserPause}
              aria-pressed={!userPaused}
              aria-label={userPaused ? "Play carousel auto-advance" : "Pause carousel auto-advance"}
              title={
                userPaused
                  ? "Auto-play paused (click to resume)"
                  : isAutoPlaying
                    ? "Auto-playing (click to pause)"
                    : "Paused during interaction (resumes in 5s)"
              }
              className={`frosted-pill inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                userPaused ? "text-white/65 hover:text-white" : "text-[var(--accent)] hover:text-pink-200"
              }`}
            >
              {userPaused ? (
                <svg viewBox="0 0 16 16" fill="currentColor" className="ml-0.5 h-3.5 w-3.5" aria-hidden="true">
                  <path d="M4.2 2.8l8.6 5.2-8.6 5.2V2.8z" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  className={`h-3.5 w-3.5 transition-opacity ${isAutoPlaying ? "opacity-100" : "opacity-55"}`}
                  aria-hidden="true"
                >
                  <rect x="3.5" y="3" width="3" height="10" rx="0.8" />
                  <rect x="9.5" y="3" width="3" height="10" rx="0.8" />
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleArrowStep(1)}
              aria-label="Next memory card"
              className="frosted-pill inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-lg text-pink-100 transition hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              ›
            </button>
          </div>
        )}
        {onGo && (
          <button
            type="button"
            onClick={() => onGo(3)}
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[var(--accent)] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[#24091f] shadow-[0_0_22px_var(--accent-glow)] transition hover:brightness-110 sm:px-6"
          >
            Read my letter →
          </button>
        )}
      </div>

      {current && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(12,4,12,0.86)] p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={`Photo: ${current.caption}`}
          onClick={closeLightbox}
        >
          <figure
            className="section-enter relative flex max-h-full max-w-[min(92vw,660px)] flex-col items-center rounded-[10px] border border-[#5a3844]/20 bg-[#EDE4DF] p-3.5 pb-5 shadow-[0_24px_70px_rgba(0,0,0,0.6),inset_0_0_0_1px_rgba(255,255,255,0.5)] sm:p-5 sm:pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="overflow-hidden rounded-[4px] border border-[#3b2530]/12 bg-[#ded4ce]">
              <img
                src={current.src}
                alt={current.caption}
                className="max-h-[62dvh] w-auto max-w-full object-contain"
              />
            </div>
            <figcaption className="font-hand mt-3 px-2 text-center text-2xl text-[#3a252d] sm:text-3xl">
              {current.caption}
            </figcaption>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
              {count > 1 && (
                <button
                  type="button"
                  onClick={() => setActive((i) => (i - 1 + count) % count)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#5a2a45]/25 bg-white/45 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#4a2238] transition hover:bg-white/80"
                  aria-label="Previous photo"
                >
                  ← Prev
                </button>
              )}
              <button
                type="button"
                onClick={closeLightbox}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#24091f] shadow-[0_0_14px_var(--accent-glow)] transition hover:brightness-110"
              >
                Close ✕
              </button>
              {count > 1 && (
                <button
                  type="button"
                  onClick={() => setActive((i) => (i + 1) % count)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#5a2a45]/25 bg-white/45 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#4a2238] transition hover:bg-white/80"
                  aria-label="Next photo"
                >
                  Next →
                </button>
              )}
            </div>
          </figure>
        </div>
      )}
    </section>
  );
}
