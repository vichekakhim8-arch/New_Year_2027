import { useEffect, useRef, useState } from "react";

export const SECTION_LABELS = ["Countdown", "Midnight", "Memories", "Letter"];

/**
 * Top navigation pill bar across all 4 steps.
 * - Dark frosted glass (`rgba(15, 6, 18, 0.72)`, `blur(12px)`, `1px solid rgba(255,255,255,0.12)`)
 * - Mobile side spacing (`max-width: calc(100vw - 24px); margin-inline: auto;`)
 * - 40pxâ€“42px touch targets, calm inactive tabs, clear active accent highlight
 * - Smooth opacity/transform fade when Surprise Mode hides the bar before Midnight
 */
export function TopNav({ section, onGo, hidden = false, dimmed = false }) {
  const navRef = useRef(null);
  const btnRefs = useRef([]);

  useEffect(() => {
    const activeBtn = btnRefs.current[section];
    const nav = navRef.current;
    if (!activeBtn || !nav || hidden) return;
    if (nav.scrollWidth > nav.clientWidth) {
      const targetLeft = activeBtn.offsetLeft - (nav.clientWidth - activeBtn.offsetWidth) / 2;
      nav.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
    }
  }, [section, hidden]);

  const visibilityClass = hidden
    ? "pointer-events-none -translate-y-2.5 opacity-0"
    : dimmed
      ? "translate-y-0 opacity-35 hover:opacity-100"
      : "translate-y-0 opacity-100";

  return (
    <nav
      ref={navRef}
      aria-label="Section navigation"
      aria-hidden={hidden || undefined}
      className={`top-nav-bar z-40 flex items-center gap-0.5 rounded-full p-1 sm:gap-1 ${visibilityClass}`}
    >
      {SECTION_LABELS.map((label, i) => {
        const active = i === section;
        return (
          <button
            key={label}
            ref={(el) => {
              btnRefs.current[i] = el;
            }}
            type="button"
            tabIndex={hidden ? -1 : 0}
            onClick={() => onGo(i)}
            aria-current={active ? "step" : undefined}
            className={`inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-2 py-1.5 text-[9.5px] uppercase tracking-[0.025em] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:min-h-[42px] sm:px-3.5 sm:text-[11px] sm:tracking-[0.11em] ${
              active
                ? "bg-[var(--accent)] font-bold text-[#24091f] shadow-[0_0_16px_var(--accent-glow)]"
                : "font-medium text-white/65 hover:bg-white/[0.08] hover:text-white/95"
            }`}
          >
            {i + 1}. {label}
          </button>
        );
      })}
    </nav>
  );
}

const bottomPillClass =
  "frosted-pill inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:px-5";

export function SettingsPill({ onClick, locked = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${bottomPillClass} safe-bottom-left fixed z-40`}
      aria-haspopup="dialog"
      aria-label={locked ? "Unlock settings (PIN required)" : "Open settings"}
    >
      <span aria-hidden="true" className="text-sm text-[var(--accent)]">
        âš™
      </span>
      <span>Settings</span>
      {locked && (
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
          className="h-3 w-3 text-white/65"
        >
          <rect x="3.2" y="7.2" width="9.6" height="6.8" rx="1.6" />
          <path d="M5.2 7.2V5.2a2.8 2.8 0 015.6 0v2" />
        </svg>
      )}
    </button>
  );
}

export function MusicPill({ playing, onToggle, soundEnabled, onToggleSound, error }) {
  return (
    <div className="safe-bottom-right fixed z-40 flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleSound}
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? "Mute countdown & fireworks sound" : "Enable countdown & fireworks sound"}
          title={soundEnabled ? "Countdown & fireworks sound: ON" : "Countdown & fireworks sound: OFF"}
          className={`frosted-pill inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.15em] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:px-4 ${
            soundEnabled ? "text-white" : "text-white/55"
          }`}
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
          >
            <path d="M9.5 4.5L5.5 7.5H2.8v5h2.7l4 3V4.5z" fill="currentColor" fillOpacity="0.22" />
            {soundEnabled ? (
              <>
                <path d="M13.2 7.2a4.2 4.2 0 010 5.6" />
                <path d="M15.6 5a7.3 7.3 0 010 10" />
              </>
            ) : (
              <path d="M13 7.5l4.5 5M17.5 7.5l-4.5 5" />
            )}
          </svg>
          <span className="hidden sm:inline">{soundEnabled ? "Sound On" : "Sound Off"}</span>
        </button>

        <button
          type="button"
          onClick={onToggle}
          aria-pressed={playing}
          aria-label={playing ? "Pause music" : "Play music"}
          className={bottomPillClass}
        >
          <span aria-hidden="true" className="text-[var(--accent)]">
            {playing ? "âšâš" : "â–¶"}
          </span>
          <span>Music</span>
          {playing && (
            <span aria-hidden="true" className="ml-0.5 flex items-end gap-[2px]">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="w-[3px] rounded-sm bg-[var(--accent)]"
                  style={{
                    height: "10px",
                    animation: `eq 0.9s ${i * 0.15}s ease-in-out infinite alternate`,
                  }}
                />
              ))}
            </span>
          )}
        </button>
      </div>
      {error && (
        <p className="frosted-pill max-w-[230px] rounded-xl px-3 py-1.5 text-right text-[11px] text-pink-100/95">
          {error}
        </p>
      )}
      <style>{`@keyframes eq { from { transform: scaleY(0.3);} to { transform: scaleY(1.2);} }`}</style>
    </div>
  );
}

/**
 * 4-digit PIN prompt modal shown when PIN Lock is enabled and user clicks SETTINGS.
 */
export function PinUnlockModal({ open, expectedPin, onSuccess, onClose }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [shakeKey, setShakeKey] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setPin("");
    setError("");
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const verify = (candidate) => {
    if (candidate === expectedPin) {
      setError("");
      onSuccess();
    } else {
      setError("Incorrect 4-digit PIN. Try again.");
      setShakeKey((k) => k + 1);
      setPin("");
      inputRef.current?.focus();
    }
  };

  const handleChange = (e) => {
    const cleaned = e.target.value.replace(/\D/g, "").slice(0, 4);
    setPin(cleaned);
    if (error) setError("");
    if (cleaned.length === 4) {
      verify(cleaned);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (pin.length < 4) {
      setError("Please enter your 4-digit PIN.");
      setShakeKey((k) => k + 1);
      return;
    }
    verify(pin);
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center bg-[rgba(10,3,12,0.75)] p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Enter PIN to unlock Settings"
      onClick={onClose}
    >
      <form
        key={shakeKey}
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[340px] rounded-2xl border border-white/15 bg-[linear-gradient(180deg,#1f0b1e,#140615)] p-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.65)] ${
          shakeKey > 0 && error ? "pin-shake" : "section-enter"
        }`}
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
            <rect x="4" y="9" width="12" height="8.5" rx="2" />
            <path d="M6.5 9V6.5a3.5 3.5 0 017 0V9" />
          </svg>
        </div>

        <h2 className="font-serif-x mt-3 text-xl font-bold text-white">Settings Locked</h2>
        <p className="mt-1 text-xs text-pink-100/70">Enter your 4-digit PIN to open Settings.</p>

        <div className="mt-4">
          <input
            ref={inputRef}
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            maxLength={4}
            value={pin}
            onChange={handleChange}
            placeholder="â€¢â€¢â€¢â€¢"
            aria-label="4-digit PIN"
            className="w-full rounded-xl border border-pink-300/30 bg-[rgba(12,4,14,0.85)] px-4 py-3 text-center text-2xl font-bold tracking-[0.55em] text-white placeholder:tracking-[0.35em] placeholder:text-white/25 focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
          />
        </div>

        {error && <p className="mt-2.5 text-xs font-medium text-rose-300">{error}</p>}

        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white/85 transition hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#24091f] shadow-[0_0_16px_var(--accent-glow)] transition hover:brightness-110"
          >
            Unlock
          </button>
        </div>
      </form>
    </div>
  );
}

// Viewer-side gate: server-verified passcode (no client-side secret comparison).
export function ViewerUnlockGate({ open, prompt, onSubmitPin }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [retryAfterSec, setRetryAfterSec] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setCode("");
    setError("");
    setBusy(false);
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(focusTimer);
  }, [open]);

  useEffect(() => {
    if (retryAfterSec <= 0) return;
    const t = setInterval(() => {
      setRetryAfterSec((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [retryAfterSec]);

  if (!open) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy || retryAfterSec > 0) return;
    const pin = code.trim();
    if (!pin) {
      setError("Please enter the passcode.");
      setShakeKey((key) => key + 1);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmitPin(pin);
      setCode("");
    } catch (err) {
      const wait = Number(err?.retryAfterSec || 0);
      if (wait > 0) setRetryAfterSec(wait);
      setError(err?.message || "That code didn't open it. Try again.");
      setShakeKey((key) => key + 1);
      setCode("");
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(10,3,12,0.82)] p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Unlock viewer surprise"
    >
      <form
        key={shakeKey}
        onSubmit={handleSubmit}
        className={`w-full max-w-[360px] rounded-2xl border border-white/15 
bg-[linear-gradient(180deg,#1f0b1e,#140615)] p-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.65)] ${
          shakeKey > 0 && error ? "pin-shake" : "section-enter"
        }`}
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border 
border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" 
aria-hidden="true">
            <path d="M10 17.2S3.2 13.3 3.2 8.1A3.8 3.8 0 0110 6.7a3.8 3.8 0 016.8 1.4c0 5.2-6.8 9.1-6.8 9.1z" />
          </svg>
        </div>
        <h2 className="font-serif-x mt-3 text-xl font-bold text-white">
          {prompt || "Enter our special code to unlock"}
        </h2>
        <p className="mt-1 text-xs text-pink-100/70">A little surprise is waiting for you.</p>
        <input
          ref={inputRef}
          type="password"
          inputMode="text"
          autoComplete="off"
          maxLength={20}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            if (error) setError("");
          }}
          placeholder="Special code"
          aria-label="Special unlock code"
          className="mt-4 w-full rounded-xl border border-pink-300/30 bg-[rgba(12,4,14,0.85)] px-4 py-3 text-center 
text-lg font-bold tracking-[0.18em] text-white placeholder:tracking-normal placeholder:text-white/25 
focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
        />
        {error && <p className="mt-2.5 text-xs font-medium text-rose-300">{error}</p>}
        {retryAfterSec > 0 && (
          <p className="mt-1 text-[11px] text-pink-100/65">Try again in {retryAfterSec}s.</p>
        )}
        <button
          type="submit"
          disabled={busy || retryAfterSec > 0}
          className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[var(--accent)] 
px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#24091f] shadow-[0_0_16px_var(--accent-glow)] transition 
hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Checking..." : retryAfterSec > 0 ? `Locked (${retryAfterSec}s)` : "Unlock"}
        </button>
      </form>
    </div>
  );
}
