import { useCallback, useEffect, useRef, useState } from "react";
import { Background, RoseCorners } from "./components/Scenery.jsx";
import { MusicPill, PinUnlockModal, SettingsPill, TopNav, ViewerUnlockGate } from "./components/Controls.jsx";
import SettingsDrawer from "./components/SettingsDrawer.jsx";
import WelcomeOverlay from "./components/WelcomeOverlay.jsx";
import Countdown from "./sections/Countdown.jsx";
import Midnight from "./sections/Midnight.jsx";
import Memories from "./sections/Memories.jsx";
import Letter from "./sections/Letter.jsx";
import {
  ACCENTS,
  getTargetMs,
  usePrefersReducedMotion,
  useSettings,
  fetchViewerConfig,
  submitViewerUnlock,
} from "./lib/settings.js";
import {
  playCountdownBeep,
  playMidnightCelebration,
  unlockAudioContext,
  useMusic,
} from "./lib/music.js";

export default function App() {
  const {
    settings,
    update,
    replaceAll,
    reset,
    resetMusic,
    storageError,
    isViewerMode,
    isEditForced,
  } = useSettings();
  const reduced = usePrefersReducedMotion();
  const { playing, toggle, error: musicError } = useMusic(
    settings.musicUrl,
    settings.volume,
    Boolean(settings.soundEnabled)
  );

  const [midnightReached, setMidnightReached] = useState(
    () => Date.now() >= getTargetMs(settings.targetDate, settings.timezone)
  );
  // Open directly on 2. Midnight if the target countdown has already ended.
  const [section, setSection] = useState(() =>
    Date.now() >= getTargetMs(settings.targetDate, settings.timezone) ? 1 : 0
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinPromptTarget, setPinPromptTarget] = useState(null);
  const [welcomeVisible, setWelcomeVisible] = useState(false);
  const [welcomeDismissing, setWelcomeDismissing] = useState(false);
  const [testTargetMs, setTestTargetMs] = useState(null);
  const [finalState, setFinalState] = useState({ isFinalTen: false, isFinalThree: false });
  const [remoteConfig, setRemoteConfig] = useState(null);
  const [remoteLoaded, setRemoteLoaded] = useState(!isViewerMode);
  const [viewerSessionVersion, setViewerSessionVersion] = useState(1);

  useEffect(() => {
    if (!isViewerMode) return;
    let cancelled = false;
    (async () => {
      try {
        const cfg = await fetchViewerConfig();
        if (cancelled) return;
        setRemoteConfig(cfg);
        const sv = Number(cfg.sessionVersion || 1);
        setViewerSessionVersion(sv);
        // Apply public config (no secrets)
        update({
          unlockGateEnabled: Boolean(cfg.unlockGateEnabled),
          unlockGatePrompt: String(cfg.unlockPrompt || settingsRef.current.unlockGatePrompt),
          welcomeEnabled: Boolean(cfg.welcomeEnabled),
          welcomeTitle: cfg.welcomeTitle ?? settingsRef.current.welcomeTitle,
          welcomeSubtitle: cfg.welcomeSubtitle ?? settingsRef.current.welcomeSubtitle,
          welcomeTagline: cfg.welcomeTagline ?? settingsRef.current.welcomeTagline,
          welcomeStatusPrimary: cfg.welcomeStatusPrimary ?? settingsRef.current.welcomeStatusPrimary,
          welcomeStatusSecondary: cfg.welcomeStatusSecondary ?? settingsRef.current.welcomeStatusSecondary,
          welcomeDurationMs: Number(cfg.welcomeDurationMs ?? settingsRef.current.welcomeDurationMs),
          showNavbar: Boolean(cfg.showNavbar),
          memories: Array.isArray(cfg.memories) && cfg.memories.length ? cfg.memories : settingsRef.current.memories,
        });
        // Restore unlocked payload if this device already unlocked this session version.
        try {
          const raw = sessionStorage.getItem(`ny2027-viewer-unlocked:${window.location.pathname}:v${sv}`);
          if (raw && raw !== "1") {
            const saved = JSON.parse(raw);
            const unlocked = saved?.unlocked || saved;
            if (unlocked && typeof unlocked === "object") {
              if (Array.isArray(unlocked.memories) && unlocked.memories.length) {
                update({ memories: unlocked.memories });
              }
              const patch = {};
              for (const k of ["letterHeading","letterTitle","letterRecipient","letterBody","letterSignoff","letterSender","midnightHeadline","midnightHappy","midnightYear","midnightSub","midnightThanks"]) {
                if (typeof unlocked[k] === "string" && unlocked[k]) patch[k] = unlocked[k];
              }
              if (Object.keys(patch).length) update(patch);
            }
          }
        } catch {}
      } catch {
        // fall back to local settings
      } finally {
        if (!cancelled) setRemoteLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [isViewerMode, update]);

  const gateRequired = isViewerMode && Boolean(settings.unlockGateEnabled);
  const unlockKey = gateRequired
    ? `ny2027-viewer-unlocked:${window.location.pathname}:v${viewerSessionVersion}`
    : "";
  const [viewerUnlocked, setViewerUnlocked] = useState(() => {
    if (!gateRequired) return true;
    try {
      return sessionStorage.getItem(unlockKey) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!gateRequired) {
      setViewerUnlocked(true);
      return;
    }
    try {
      setViewerUnlocked(Boolean(sessionStorage.getItem(unlockKey)));
    } catch {
      setViewerUnlocked(false);
    }
  }, [gateRequired, unlockKey]);

  // Show the Welcome card in viewer mode once the passcode gate is unlocked,
  // if the welcome screen is enabled.
  useEffect(() => {
    if (isViewerMode && viewerUnlocked && settings.welcomeEnabled) {
      setWelcomeVisible(true);
    }
  }, [isViewerMode, viewerUnlocked, settings.welcomeEnabled]);

  // Auto-fade the Welcome card out after welcomeDurationMs
  // (0/null means manual tap only).
  useEffect(() => {
    if (!welcomeVisible || !settings.welcomeEnabled) return;
    if (settings.welcomeDurationMs) {
      const t = setTimeout(() => setWelcomeDismissing(true), settings.welcomeDurationMs);
      return () => clearTimeout(t);
    }
  }, [welcomeVisible, settings.welcomeEnabled, settings.welcomeDurationMs]);

  useEffect(() => {
    if (!welcomeDismissing) return;
    const t = setTimeout(() => {
      setWelcomeVisible(false);
      setWelcomeDismissing(false);
    }, 500);
    return () => clearTimeout(t);
  }, [welcomeDismissing]);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (testTargetMs !== null) return;
    setMidnightReached(Date.now() >= getTargetMs(settings.targetDate, settings.timezone));
  }, [settings.targetDate, settings.timezone, testTargetMs]);

  const triggerMidnightSound = useCallback(() => {
    if (settingsRef.current.soundEnabled) {
      playMidnightCelebration(Math.max(0.5, settingsRef.current.volume));
    }
  }, []);

  const go = useCallback(
    (i) => {
      unlockAudioContext();
      setTestTargetMs(null);
      setFinalState({ isFinalTen: false, isFinalThree: false });
      setSection(i);
      if (i === 1) {
        triggerMidnightSound();
      }
    },
    [triggerMidnightSound]
  );

  // Auto-switch ONLY once: from 1. Countdown to 2. Midnight when timer hits 0.
  const onMidnight = useCallback(() => {
    setTestTargetMs(null);
    setFinalState({ isFinalTen: false, isFinalThree: false });
    setMidnightReached(true);
    setSection(1);
    triggerMidnightSound();
  }, [triggerMidnightSound]);

  // Unlocks Web Audio & ensures beeps play immediately during 10s test preview
  const handleTestCountdown = useCallback(() => {
    unlockAudioContext();
    if (!settingsRef.current.soundEnabled) {
      update({ soundEnabled: true });
    }
    setSettingsOpen(false);
    setMidnightReached(false);
    setSection(0);
    setTestTargetMs(Date.now() + 9_980);
  }, [update]);

  const handleToggleSound = useCallback(() => {
    unlockAudioContext();
    const next = !settingsRef.current.soundEnabled;
    update({ soundEnabled: next });
    if (next) {
      playCountdownBeep(7, Math.max(0.45, settingsRef.current.volume));
    }
  }, [update]);

  const hasPinLock =
    !isEditForced &&
    Boolean(settings.pinEnabled) &&
    /^\d{4}$/.test(String(settings.settingsPin || ""));

  const handleOpenSettingsClick = useCallback(() => {
    if (isViewerMode) return;
    unlockAudioContext();
    if (hasPinLock) {
      setPinPromptOpen(true);
    } else {
      setSettingsOpen(true);
    }
  }, [isViewerMode, hasPinLock]);

  // Route & tab guardrail: when the 4-digit PIN lock is active, nav tab clicks
  // require the PIN; the pending target is executed after unlock.
  const handleNavClick = useCallback(
    (i) => {
      if (hasPinLock) {
        setPinPromptTarget(i);
        setPinPromptOpen(true);
        return;
      }
      go(i);
    },
    [hasPinLock, go]
  );

  const handlePinUnlocked = useCallback(() => {
    setPinPromptOpen(false);
    if (pinPromptTarget !== null) {
      const target = pinPromptTarget;
      setPinPromptTarget(null);
      go(target);
      return;
    }
    setSettingsOpen(true);
  }, [pinPromptTarget, go]);

  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const closePinPrompt = useCallback(() => {
    setPinPromptOpen(false);
    setPinPromptTarget(null);
  }, []);

  // Apply accent colour and glow intensity as CSS variables.
  useEffect(() => {
    const a = ACCENTS[settings.accent] || ACCENTS.pink;
    const style = document.documentElement.style;
    style.setProperty("--accent", a.accent);
    style.setProperty("--accent-rgb", a.rgb);
    style.setProperty("--accent-soft", `rgba(${a.rgb}, 0.35)`);
    style.setProperty("--accent-glow", `rgba(${a.rgb}, 0.55)`);
    style.setProperty("--glow", String(0.2 + (settings.glow / 100) * 1.2));
  }, [settings.accent, settings.glow]);

  useEffect(() => {
    document.title = settings.title || "Happy New Year 2027";
  }, [settings.title]);

  // Navbar ("TopNav") is hidden in viewer mode unless explicitly enabled after
  // unlock. It is never shown while the viewer passcode gate is locked.
  const topNavVisible =
    Boolean(settings.showNavbar) &&
    !gateLocked &&
    (!isViewerMode || viewerUnlocked);
  // The countdown/section content must not mount while the viewer passcode
  // gate is locked; it mounts only after the gate is unlocked.
  const gateLocked = (isViewerMode && !remoteLoaded) || (gateRequired && !viewerUnlocked);
  const hideTopNav = Boolean(settings.surpriseMode) && section === 0 && !midnightReached;
  const dimBotanicals = section === 2 || (section === 0 && finalState.isFinalTen);
  const handleViewerUnlock = useCallback(async (pin) => {
    const data = await submitViewerUnlock(pin, viewerSessionVersion);
    const unlocked = data?.unlocked || {};
    if (Array.isArray(unlocked.memories) && unlocked.memories.length) {
      update({ memories: unlocked.memories });
    }
    const patch = {};
    for (const k of ["letterHeading","letterTitle","letterRecipient","letterBody","letterSignoff","letterSender","midnightHeadline","midnightHappy","midnightYear","midnightSub","midnightThanks"]) {
      if (typeof unlocked[k] === "string" && unlocked[k]) patch[k] = unlocked[k];
    }
    if (Object.keys(patch).length) update(patch);

    try {
      const key = `ny2027-viewer-unlocked:${window.location.pathname}:v${Number(data?.sessionVersion || viewerSessionVersion)}`;
      sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), unlocked }));
    } catch {
      // continue
    }
    setViewerUnlocked(true);
  }, [update, viewerSessionVersion]);

  return (
    <div className="app-stage">
      <Background reduced={reduced} boost={section === 0 && finalState.isFinalThree} />
      <RoseCorners dimmed={dimBotanicals} />
      {topNavVisible && (
        <TopNav
          section={section}
          onGo={handleNavClick}
          hidden={hideTopNav}
          dimmed={section === 0 && finalState.isFinalTen}
        />
      )}

      {isViewerMode && !remoteLoaded && (
        <div className="relative z-10 flex h-full items-center justify-center p-6 text-sm text-pink-100/70">
          Loading surprise...
        </div>
      )}
      {!gateLocked && !welcomeVisible && (
        <main key={section} className="section-enter relative z-10 h-full w-full overflow-hidden">
          {section === 0 && (
            <Countdown
              settings={settings}
              testTargetMs={testTargetMs}
              onMidnight={onMidnight}
              onFinalStateChange={setFinalState}
              reduced={reduced}
            />
          )}
          {section === 1 && (
            <Midnight
              settings={settings}
              reduced={reduced}
              onGo={go}
              onCelebrateSound={triggerMidnightSound}
            />
          )}
          {section === 2 && <Memories settings={settings} reduced={reduced} onGo={go} />}
          {section === 3 && <Letter settings={settings} onGo={go} />}
        </main>
      )}

      {welcomeVisible && (
        <WelcomeOverlay
          settings={settings}
          onDismiss={() => {
            setWelcomeVisible(false);
            setWelcomeDismissing(false);
          }}
          fading={welcomeDismissing}
        />
      )}

      {!isViewerMode && <SettingsPill onClick={handleOpenSettingsClick} locked={hasPinLock} />}

      <MusicPill
        playing={playing}
        onToggle={toggle}
        soundEnabled={Boolean(settings.soundEnabled)}
        onToggleSound={handleToggleSound}
        error={musicError}
      />

      <ViewerUnlockGate
        open={gateRequired && !viewerUnlocked && (!isViewerMode || remoteLoaded)}
        prompt={settings.unlockGatePrompt}
        onSubmitPin={handleViewerUnlock}
      />

      {!isViewerMode && (
        <>
          <PinUnlockModal
            open={pinPromptOpen}
            expectedPin={String(settings.settingsPin || "")}
            onSuccess={handlePinUnlocked}
            onClose={closePinPrompt}
          />
          <SettingsDrawer
            open={settingsOpen}
            onClose={closeSettings}
            section={section}
            settings={settings}
            update={update}
            replaceAll={replaceAll}
            reset={reset}
            resetMusic={resetMusic}
            storageError={storageError}
            onGo={go}
            onTestCountdown={handleTestCountdown}
            onToggleSound={handleToggleSound}
          />
        </>
      )}
    </div>
  );
}









