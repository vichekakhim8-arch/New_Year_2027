export default function WelcomeOverlay({ settings, onDismiss, fading = false }) {
  return (
    <div
      className={`fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(10,3,12,0.82)] p-4 backdrop-blur-md transition-opacity duration-500 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
      onClick={onDismiss}
      role="dialog"
      aria-modal="true"
      aria-label={settings.welcomeTitle}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[360px] rounded-2xl border border-white/15 bg-[linear-gradient(180deg,#1f0b1e,#140615)] p-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5" aria-hidden="true">
            <path d="M10 17.2S3.2 13.3 3.2 8.1A3.8 3.8 0 0110 6.7a3.8 3.8 0 016.8 1.4c0 5.2-6.8 9.1-6.8 9.1z" />
          </svg>
        </div>
        <h2 className="font-serif-x mt-3 text-xl font-bold text-white">{settings.welcomeTitle}</h2>
        {settings.welcomeSubtitle && (
          <p className="mt-1 text-xs font-medium uppercase tracking-[0.2em] text-pink-100/80">
            {settings.welcomeSubtitle}
          </p>
        )}
        {settings.welcomeTagline && <p className="mt-4 text-sm text-pink-100/70">{settings.welcomeTagline}</p>}
        {settings.welcomeStatusPrimary && (
          <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-pink-200/70">
            {settings.welcomeStatusPrimary}
          </p>
        )}
        {settings.welcomeStatusSecondary && (
          <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-pink-200/70">
            {settings.welcomeStatusSecondary}
          </p>
        )}
        <p className="mt-5 text-[11px] text-pink-100/50">Tap anywhere to continue</p>
      </div>
    </div>
  );
}
