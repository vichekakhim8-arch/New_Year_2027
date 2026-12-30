import { useEffect, useRef, useState } from "react";
import {
  ACCENTS,
  DEFAULT_MEMORIES,
  DEFAULT_SETTINGS,
  buildViewerShareUrl,
  fileToCompressedDataUrl,
} from "../lib/settings.js";
import { SECTION_LABELS } from "./Controls.jsx";
import HeartQrGenerator from "./HeartQrGenerator.jsx";

const TABS = ["General", "Midnight", "Memories", "Letter"];

const TIMEZONES = [
  "Asia/Phnom_Penh",
  "Asia/Bangkok",
  "Asia/Ho_Chi_Minh",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Kolkata",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC",
];

// text-base (16px) prevents iOS Safari from auto-zooming on input focus
const field =
  "mt-1.5 w-full rounded-xl border border-pink-300/25 bg-[rgba(19,7,19,0.75)] px-3.5 py-2.5 text-base text-white placeholder:text-pink-100/30 focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]";
const label = "block text-[11px] font-semibold uppercase tracking-[0.16em] text-pink-100/75";
const cardBox = "space-y-4 rounded-2xl border border-pink-300/20 bg-white/[0.03] p-4";
const btn =
  "inline-flex min-h-[40px] items-center justify-center rounded-full border border-pink-300/35 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-pink-50 transition hover:bg-white/10 disabled:opacity-40";
const btnPrimary =
  "inline-flex min-h-[40px] items-center justify-center rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#24091f] shadow-[0_0_14px_var(--accent-glow)] transition hover:brightness-110";

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export default function SettingsDrawer({
  open,
  onClose,
  section,
  settings,
  update,
  replaceAll,
  reset,
  resetMusic,
  storageError,
  onGo,
  onTestCountdown,
  onToggleSound,
}) {
  const [tab, setTab] = useState(0);
  const [musicInput, setMusicInput] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [musicError, setMusicError] = useState("");
  const [jsonStatus, setJsonStatus] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const [pinDraft, setPinDraft] = useState(() => settings.settingsPin || "");
  const [pinFeedback, setPinFeedback] = useState("");
  const [gateCodeDraft, setGateCodeDraft] = useState(() => settings.unlockGateCode || "");
  const [gatePromptDraft, setGatePromptDraft] = useState(
    () => settings.unlockGatePrompt || ""
  );
  const [gateFeedback, setGateFeedback] = useState("");
  const panelRef = useRef(null);
  const importInputRef = useRef(null);

  useEffect(() => {
    setPinDraft(settings.settingsPin || "");
  }, [settings.settingsPin]);

  useEffect(() => {
    setGateCodeDraft(settings.unlockGateCode || "");
    setGatePromptDraft(settings.unlockGatePrompt || "");
  }, [settings.unlockGateCode, settings.unlockGatePrompt]);

  useEffect(() => {
    if (!open) return;
    setShareStatus("");
    setPinFeedback("");
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const set = (key) => (e) => update({ [key]: e.target.value });
  const setNum = (key) => (e) => update({ [key]: Number(e.target.value) });

  /* ---- Viewer Link & PIN Lock ---- */
  const handleCopyViewerLink = async () => {
    const { viewerUrl, omittedLocalMedia } = buildViewerShareUrl(settings);
    if (!viewerUrl) {
      setShareStatus("Deploy to a public URL (e.g., Vercel/GitHub Pages) first so your partner's phone can connect.");
      return;
    }
    const copied = await copyTextToClipboard(viewerUrl);
    if (copied) {
      setShareStatus(
        omittedLocalMedia
          ? "âœ“ Viewer link copied! (Settings hidden for viewers; uploaded local files stay on this device.)"
          : "âœ“ Viewer link copied! Partners opening ?view=1 won't see Settings."
      );
    } else {
      setShareStatus(`Viewer URL: ${viewerUrl}`);
    }
  };

  const handleCopyEditLink = async () => {
    const { editUrl } = buildViewerShareUrl(settings);
    if (!editUrl) {
      setShareStatus("Deploy to a public URL (e.g., Vercel/GitHub Pages) first so your partner's phone can connect.");
      return;
    }
    const copied = await copyTextToClipboard(editUrl);
    setShareStatus(copied ? "âœ“ Creator Edit Link (?edit=1) copied!" : `Edit URL: ${editUrl}`);
  };


  const [publishBusy, setPublishBusy] = useState(false);

  const handlePublishLive = async (bumpSession = false) => {
    if (publishBusy) return; // prevent double-click / accidental retry loops
    setPublishBusy(true);
    try {
      const stored = String(sessionStorage.getItem("ny2027-admin-secret") || "").trim();
      const entered = stored || String(window.prompt("Enter ADMIN_SECRET to publish (stored in session only):") || "").trim();
      if (!entered) {
        setShareStatus("Publish canceled: ADMIN_SECRET is required.");
        return;
      }
      sessionStorage.setItem("ny2027-admin-secret", entered);
      const { publishViewerConfig } = await import("../lib/settings.js");
      await publishViewerConfig({ settings, adminSecret: entered, bumpSession });
      setShareStatus(bumpSession ? "Live config published and viewer sessions revoked." : "Live config published. Existing ?view=1 QR now uses this config.");
    } catch (err) {
      const msg = String(err?.message || "Publish failed.");
      const status = Number(err?.status || 0);
      if (status === 401) {
        // Clear bad secret so the next click prompts once.
        try { sessionStorage.removeItem("ny2027-admin-secret"); } catch {}
        setShareStatus(`${msg} (saved secret cleared; click Publish to re-enter)`);
      } else {
        setShareStatus(msg);
      }
    } finally {
      setPublishBusy(false);
    }
  };
  const handleSavePin = () => {
    const cleaned = pinDraft.replace(/\D/g, "").slice(0, 4);
    if (cleaned.length !== 4) {
      setPinFeedback("Enter an exact 4-digit PIN (e.g. 2027) to enable PIN Lock.");
      return;
    }
    update({ settingsPin: cleaned, pinEnabled: true });
    setPinFeedback("âœ“ 4-digit PIN Lock enabled. Clicking Settings will now require your PIN.");
  };

  const handleClearPin = () => {
    setPinDraft("");
    update({ settingsPin: "", pinEnabled: false });
    setPinFeedback("PIN Lock disabled.");
  };

  const handleTogglePinSwitch = () => {
    if (settings.pinEnabled) {
      update({ pinEnabled: false });
      setPinFeedback("PIN Lock paused.");
      return;
    }
    const cleaned = pinDraft.replace(/\D/g, "").slice(0, 4);
    if (cleaned.length === 4) {
      update({ settingsPin: cleaned, pinEnabled: true });
      setPinFeedback("âœ“ 4-digit PIN Lock enabled.");
    } else {
      setPinFeedback("Type a 4-digit PIN below first, then enable PIN Lock.");
    }
  };

  const handleToggleViewerGate = () => {
    if (settings.unlockGateEnabled) {
      update({ unlockGateEnabled: false });
      setGateFeedback("Viewer unlock gate disabled. QR opening is now instant.");
      return;
    }
    const code = gateCodeDraft.trim().slice(0, 20);
    if (!code) {
      setGateFeedback("Enter a special code or date before enabling the gate.");
      return;
    }
    update({
      unlockGateEnabled: true,
      unlockGateCode: code,
      unlockGatePrompt: gatePromptDraft.trim().slice(0, 120) || "Enter our special code to unlock",
    });
    setGateFeedback("âœ“ Viewer unlock gate enabled.");
  };

  const handleSaveViewerGate = () => {
    const code = gateCodeDraft.trim().slice(0, 20);
    if (!code) {
      setGateFeedback("Enter a special code or date.");
      return;
    }
    update({
      unlockGateCode: code,
      unlockGatePrompt: gatePromptDraft.trim().slice(0, 120) || "Enter our special code to unlock",
    });
    setGateFeedback("âœ“ Unlock code and prompt saved.");
  };

  /* ---- memories ---- */
  const memories = settings.memories || [];
  const setMemories = (list) => update({ memories: list });
  const moveMemory = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= memories.length) return;
    const next = [...memories];
    [next[i], next[j]] = [next[j], next[i]];
    setMemories(next);
  };
  const addMemoryUrl = () => {
    const url = photoUrl.trim();
    if (!/^(https?:\/\/|data:image\/)/i.test(url)) {
      setPhotoError("Please paste a valid http(s) image URL.");
      return;
    }
    setPhotoError("");
    setMemories([...memories, { id: "m" + Date.now(), src: url, caption: "A favourite moment" }]);
    setPhotoUrl("");
  };
  const addMemoryFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      setMemories([
        ...memories,
        { id: "m" + Date.now(), src: dataUrl, caption: file.name.replace(/\.[^.]+$/, "") },
      ]);
      setPhotoError("");
    } catch (err) {
      setPhotoError(err.message || "Upload failed");
    }
  };

  /* ---- music ---- */
  const onAudioFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/")) {
      setMusicError("Please choose an audio file (MP3, OGG, WAV, M4A).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setMusicError("");
      update({ musicUrl: reader.result });
    };
    reader.onerror = () => setMusicError("Could not read that audio file.");
    reader.readAsDataURL(file);
  };
  const applyMusicUrl = () => {
    const url = musicInput.trim();
    if (!/^(https?:\/\/|data:audio\/)/i.test(url)) {
      setMusicError("Paste a direct audio link starting with http(s)://");
      return;
    }
    setMusicError("");
    update({ musicUrl: url });
    setMusicInput("");
  };

  /* ---- JSON Export / Import ---- */
  const handleExportJson = () => {
    try {
      const exportData = { ...settings };
      delete exportData.settingsPin;
      delete exportData.pinEnabled;
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "happy-new-year-2027-settings.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setJsonStatus("Settings exported to JSON.");
    } catch {
      setJsonStatus("Could not export JSON.");
    }
  };

  const handleImportJson = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        replaceAll(parsed);
        setJsonStatus("Settings imported successfully!");
      } catch {
        setJsonStatus("Invalid JSON file. Please select a valid exported settings file.");
      }
    };
    reader.onerror = () => setJsonStatus("Could not read the selected JSON file.");
    reader.readAsText(file);
  };

  const handleReset = () => {
    if (window.confirm("Reset all customizations back to their default settings?")) {
      reset();
      setJsonStatus("Restored default settings.");
    }
  };

  return (
    <div className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-[rgba(10,3,10,0.65)] backdrop-blur-sm transition-opacity duration-300 ${
          open ? "opacity-100" : "opacity-0"
        }`}
      />
      <aside
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Customize your New Year experience"
        style={{
          paddingTop: "env(safe-area-inset-top)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
        className={`absolute right-0 top-0 flex h-full w-full max-w-[520px] flex-col border-l border-white/15 bg-[linear-gradient(180deg,#1d0a1c,#140614)] shadow-[-20px_0_60px_rgba(0,0,0,0.55)] outline-none transition-transform duration-500 ease-out ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <header className="flex items-center justify-between border-b border-pink-300/15 px-5 py-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.3em] text-pink-200/70">Customize</p>
            <h2 className="font-serif-x text-xl text-white">Settings</h2>
          </div>
          <button type="button" onClick={onClose} className={btn + " min-h-[44px] px-4"} aria-label="Close settings">
            âœ• Close
          </button>
        </header>

        {/* Single-row aligned pill tab bar matching TopNav without right-edge clipping */}
        <div className="border-b border-pink-300/15 px-3 py-3 sm:px-4">
          <div
            role="tablist"
            aria-label="Settings sections"
            className="no-scrollbar flex w-full items-center gap-0.5 overflow-x-auto rounded-full border border-white/12 bg-[rgba(15,6,18,0.72)] p-1 shadow-[0_0_20px_rgba(244,114,182,0.12)] sm:gap-1"
          >
            {TABS.map((t, i) => {
              const active = tab === i;
              return (
                <button
                  key={t}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setTab(i)}
                  className={`min-h-[40px] flex-1 shrink-0 whitespace-nowrap rounded-full px-1.5 py-1.5 text-center text-[10px] uppercase tracking-[0.04em] transition sm:px-3 sm:text-[11px] sm:tracking-[0.11em] ${
                    active
                      ? "bg-[var(--accent)] font-bold text-[#24091f] shadow-[0_0_16px_var(--accent-glow)]"
                      : "font-medium text-white/65 hover:bg-white/[0.08] hover:text-white/95"
                  }`}
                >
                  {i + 1}. {t}
                </button>
              );
            })}
          </div>
        </div>

        <div className="thin-scroll flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5" role="tabpanel">
          {storageError && (
            <p className="rounded-xl border border-amber-300/40 bg-amber-200/10 p-3 text-xs text-amber-100">
              Browser storage is full, so the latest changes may not survive a refresh. Try smaller photos or an audio URL.
            </p>
          )}

          {tab === 0 && (
            <div className="space-y-5">
              {/* Step preview, Test 10s Countdown & Surprise Mode */}
              <div className={cardBox}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={label}>Preview &amp; Navigation</span>
                  <button type="button" onClick={onTestCountdown} className={btnPrimary + " min-h-[44px]"}>
                    â± Test 10s Countdown
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {SECTION_LABELS.map((s, i) => {
                    const isCurrent = section === i;
                    return (
                      <button
                        key={s}
                        type="button"
                        aria-current={isCurrent ? "step" : undefined}
                        onClick={() => {
                          onGo(i);
                          onClose();
                        }}
                        className={`min-h-[42px] rounded-full border px-3 py-2 text-xs font-semibold uppercase tracking-wider transition ${
                          isCurrent
                            ? "border-[var(--accent)] bg-[var(--accent)]/20 text-white shadow-[0_0_12px_var(--accent-soft)]"
                            : "border-pink-300/30 bg-white/5 text-pink-50/85 hover:bg-white/10"
                        }`}
                      >
                        {i + 1}. {s}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-start justify-between gap-3 border-t border-pink-300/15 pt-3.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-pink-50">
                      Hide Top Pill Bar Before Midnight
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-pink-100/60">
                      Surprise Mode: smoothly fades out the top step bar on 1. Countdown and reveals it once 2. Midnight begins.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(settings.surpriseMode)}
                    aria-label="Hide Top Pill Bar Before Midnight"
                    onClick={() => update({ surpriseMode: !settings.surpriseMode })}
                    className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition ${
                      settings.surpriseMode
                        ? "border-[var(--accent)] bg-[var(--accent)]"
                        : "border-pink-300/35 bg-white/10"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full transition-transform ${
                        settings.surpriseMode ? "translate-x-5 bg-[#24091f]" : "translate-x-1 bg-pink-100"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-start justify-between gap-3 border-t border-pink-300/15 pt-3.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-pink-50">
                      Show Top Nav Bar
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-pink-100/60">
                      Show the top step navigation bar. It is always hidden in <code className="whitespace-nowrap text-pink-200">?view=1</code> mode or when the viewer passcode gate is locked.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(settings.showNavbar)}
                    aria-label="Show Top Nav Bar"
                    onClick={() => update({ showNavbar: !settings.showNavbar })}
                    className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition ${
                      settings.showNavbar
                        ? "border-[var(--accent)] bg-[var(--accent)]"
                        : "border-pink-300/35 bg-white/10"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full transition-transform ${
                        settings.showNavbar ? "translate-x-5 bg-[#24091f]" : "translate-x-1 bg-pink-100"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Welcome Screen */}
              <div className={cardBox}>
                <div>
                  <span className={label}>Welcome Screen</span>
                  <p className="mt-1 text-[11px] leading-relaxed text-pink-100/65">
                    Shown to <code className="whitespace-nowrap text-pink-200">?view=1</code> recipients right after the passcode unlock, before the sections. Clicking the card skips it immediately.
                  </p>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-pink-50">
                      Enable Welcome Screen
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-pink-100/60">
                      When on, ?view=1 recipients see a welcome card for welcomeDurationMs before the countdown appears.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(settings.welcomeEnabled)}
                    aria-label="Enable Welcome Screen"
                    onClick={() => update({ welcomeEnabled: !settings.welcomeEnabled })}
                    className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition ${
                      settings.welcomeEnabled
                        ? "border-[var(--accent)] bg-[var(--accent)]"
                        : "border-pink-300/35 bg-white/10"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full transition-transform ${
                        settings.welcomeEnabled ? "translate-x-5 bg-[#24091f]" : "translate-x-1 bg-pink-100"
                      }`}
                    />
                  </button>
                </div>

                <label className="block">
                  <span className={label}>Welcome title</span>
                  <input className={field} value={settings.welcomeTitle} onChange={set("welcomeTitle")} maxLength={40} />
                </label>
                <label className="block">
                  <span className={label}>Welcome subtitle</span>
                  <input className={field} value={settings.welcomeSubtitle} onChange={set("welcomeSubtitle")} maxLength={60} />
                </label>
                <label className="block">
                  <span className={label}>Welcome tagline</span>
                  <input className={field} value={settings.welcomeTagline} onChange={set("welcomeTagline")} maxLength={80} />
                </label>
                <label className="block">
                  <span className={label}>Welcome status line 1</span>
                  <input className={field} value={settings.welcomeStatusPrimary} onChange={set("welcomeStatusPrimary")} maxLength={80} />
                </label>
                <label className="block">
                  <span className={label}>Welcome status line 2</span>
                  <input className={field} value={settings.welcomeStatusSecondary} onChange={set("welcomeStatusSecondary")} maxLength={80} />
                </label>
                <div>
                  <span className={label}>Welcome duration (ms)</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {[1500, 2200, 3500, 0].map((ms) => (
                      <button key={ms} type="button" className={btn} onClick={() => update({ welcomeDurationMs: ms })}>
                        {ms === 0 ? "Manual tap" : `${ms / 1000}s`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Share / Viewer Link, Heart QR Code Generator & Optional 4-Digit PIN Lock */}
              <div className={cardBox}>
                <div>
                  <span className={label}>Share / Viewer Link &amp; Lock Settings</span>
                  <p className="mt-1 text-[11px] leading-relaxed text-pink-100/65">
                    Share a <code className="whitespace-nowrap text-pink-200">?view=1</code> gift link that hides Settings for your partner, while <code className="whitespace-nowrap text-pink-200">?edit=1</code> restores full creator access.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={handleCopyViewerLink} className={btnPrimary + " min-h-[44px] gap-1.5"}>
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5" aria-hidden="true">
                        <path d="M6.8 9.2l2.4-2.4M5.4 10.6l-1.1 1.1a2.2 2.2 0 01-3.1-3.1l1.8-1.8a2.2 2.2 0 013.1 0M10.6 5.4l1.1-1.1a2.2 2.2 0 013.1 3.1l-1.8 1.8a2.2 2.2 0 01-3.1 0" strokeLinecap="round" />
                      </svg>
                      <span>Copy Viewer Link (?view=1)</span>
                    </button>
                    <button type="button" onClick={handleCopyEditLink} className={btn + " min-h-[44px]"}>
                      Copy Edit Link (?edit=1)
                    </button>
                  </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => handlePublishLive(false)} disabled={publishBusy} className={btnPrimary + " min-h-[44px]"}>
                        {publishBusy ? "Publishing..." : "Publish Live (Same QR)"}
                      </button>
                      <button type="button" onClick={() => handlePublishLive(true)} disabled={publishBusy} className={btn + " min-h-[44px]"}>
                        Revoke Viewer Sessions
                      </button>
                    </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-pink-100/55">
                    Publish stores viewer config + passcode hash in server KV and keeps the existing <code className="whitespace-nowrap text-pink-200">?view=1</code> QR valid. ADMIN_SECRET is kept in sessionStorage only.
                  </p>
                  {shareStatus && <p className="mt-2 text-xs text-pink-200/95">{shareStatus}</p>}
                </div>

                <HeartQrGenerator
                  settings={settings}
                  update={update}
                  onCopyText={copyTextToClipboard}
                />

                <div className="space-y-3 border-t border-pink-300/15 pt-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-pink-50">
                        4-Digit PIN Lock
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-pink-100/60">
                        When enabled, clicking Settings prompts for your 4-digit passcode before opening this drawer.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(settings.pinEnabled)}
                      aria-label="Enable 4-Digit PIN Lock"
                      onClick={handleTogglePinSwitch}
                      className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition ${
                        settings.pinEnabled
                          ? "border-[var(--accent)] bg-[var(--accent)]"
                          : "border-pink-300/35 bg-white/10"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 rounded-full transition-transform ${
                          settings.pinEnabled ? "translate-x-5 bg-[#24091f]" : "translate-x-1 bg-pink-100"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={4}
                      placeholder="4-digit PIN (e.g. 2027)"
                      aria-label="Set 4-digit PIN"
                      value={pinDraft}
                      onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, "").slice(0, 4))}
                      className={field + " mt-0 min-w-[160px] flex-1 tracking-[0.22em] placeholder:tracking-normal"}
                    />
                    <button type="button" onClick={handleSavePin} className={btnPrimary}>
                      Save PIN
                    </button>
                    {(settings.pinEnabled || settings.settingsPin) && (
                      <button type="button" onClick={handleClearPin} className={btn}>
                        Clear
                      </button>
                    )}
                  </div>
                  {pinFeedback && <p className="text-xs text-pink-200/90">{pinFeedback}</p>}
                </div>

                <div className="space-y-3 border-t border-pink-300/15 pt-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-pink-50">
                        Require Passcode for Viewers
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-pink-100/60">
                        In <code className="whitespace-nowrap text-pink-200">?view=1</code> mode, viewers must enter a special code or date before the surprise appears.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(settings.unlockGateEnabled)}
                      aria-label="Require passcode for viewers"
                      onClick={handleToggleViewerGate}
                      className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition ${
                        settings.unlockGateEnabled
                          ? "border-[var(--accent)] bg-[var(--accent)]"
                          : "border-pink-300/35 bg-white/10"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 rounded-full transition-transform ${
                          settings.unlockGateEnabled ? "translate-x-5 bg-[#24091f]" : "translate-x-1 bg-pink-100"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-[180px_minmax(0,1fr)_auto]">
                    <input
                      type="text"
                      inputMode="text"
                      maxLength={20}
                      placeholder="Special code (e.g. 0101)"
                      aria-label="Viewer unlock code or special date"
                      value={gateCodeDraft}
                      onChange={(event) => setGateCodeDraft(event.target.value.slice(0, 20))}
                      className={field + " mt-0 tracking-[0.12em]"}
                    />
                    <input
                      type="text"
                      maxLength={120}
                      placeholder="Enter our special code to unlock"
                      aria-label="Viewer unlock prompt"
                      value={gatePromptDraft}
                      onChange={(event) => setGatePromptDraft(event.target.value.slice(0, 120))}
                      className={field + " mt-0"}
                    />
                    <button type="button" onClick={handleSaveViewerGate} className={btnPrimary + " self-end"}>
                      Save Gate
                    </button>
                  </div>
                  {gateFeedback && <p className="text-xs text-pink-200/90">{gateFeedback}</p>}
                </div>
              </div>

              {/* Countdown copy & date */}
              <div className={cardBox}>
                <label className="block">
                  <span className={label}>Main title</span>
                  <input className={field} value={settings.title} onChange={set("title")} maxLength={60} />
                </label>
                <label className="block">
                  <span className={label}>Countdown subtitle</span>
                  <input className={field} value={settings.subtitle} onChange={set("subtitle")} maxLength={70} />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <div className="flex items-center justify-between gap-2">
                      <span className={label}>Target date &amp; time</span>
                      {settings.targetDate !== DEFAULT_SETTINGS.targetDate && (
                        <button
                          type="button"
                          onClick={() => update({ targetDate: DEFAULT_SETTINGS.targetDate })}
                          className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)] hover:underline"
                        >
                          Reset 2027
                        </button>
                      )}
                    </div>
                    <input type="datetime-local" className={field} value={settings.targetDate} onChange={set("targetDate")} />
                  </label>
                  <label className="block">
                    <span className={label}>Timezone</span>
                    <input className={field} list="tz-list" value={settings.timezone} onChange={set("timezone")} />
                    <datalist id="tz-list">
                      {TIMEZONES.map((z) => (
                        <option key={z} value={z} />
                      ))}
                    </datalist>
                  </label>
                </div>
                <label className="block">
                  <span className={label}>Secondary script line</span>
                  <input className={field} value={settings.countdownNote} onChange={set("countdownNote")} maxLength={80} />
                </label>
                <label className="block">
                  <span className={label}>Secondary caption</span>
                  <input className={field} value={settings.countdownCaption} onChange={set("countdownCaption")} maxLength={80} />
                </label>
              </div>

              {/* Theme & Glow */}
              <div className={cardBox}>
                <div>
                  <span className={label}>Theme accent</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Object.entries(ACCENTS).map(([key, a]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => update({ accent: key })}
                        aria-pressed={settings.accent === key}
                        className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs transition ${
                          settings.accent === key ? "border-white/70 bg-white/10" : "border-pink-300/25 hover:bg-white/5"
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ background: a.accent, boxShadow: `0 0 10px ${a.accent}` }}
                        />
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block">
                  <span className={label}>Glow intensity Â· {settings.glow}%</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={settings.glow}
                    onChange={setNum("glow")}
                    className="mt-3 w-full accent-[var(--accent)]"
                  />
                </label>
              </div>

              {/* Sound Effects & Background Music */}
              <div className={cardBox}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-pink-50">
                      Countdown Beeps &amp; Fireworks Sound
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-pink-100/60">
                      Web Audio synthesized 10â†’1 countdown ticks, rocket whistles, stereo firework booms, sparkle crackles, and midnight chime.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(settings.soundEnabled)}
                    aria-label="Countdown Beeps and Midnight Chime"
                    onClick={onToggleSound}
                    className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition ${
                      settings.soundEnabled
                        ? "border-[var(--accent)] bg-[var(--accent)]"
                        : "border-pink-300/35 bg-white/10"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full transition-transform ${
                        settings.soundEnabled ? "translate-x-5 bg-[#24091f]" : "translate-x-1 bg-pink-100"
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-3 border-t border-pink-300/15 pt-3.5">
                  <p className={label}>Background music</p>
                  <p className="text-xs text-pink-100/60">
                    Currently:{" "}
                    {settings.musicUrl
                      ? settings.musicUrl.startsWith("data:")
                        ? "Uploaded audio file"
                        : settings.musicUrl
                      : "Built-in gentle melody (generated)"}
                  </p>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={onAudioFile}
                    className="block w-full text-xs text-pink-100/80 file:mr-3 file:rounded-full file:border-0 file:bg-[var(--accent)] file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-[#24091f]"
                  />
                  <div className="flex gap-2">
                    <input
                      className={field + " mt-0"}
                      placeholder="https://â€¦/song.mp3"
                      value={musicInput}
                      onChange={(e) => setMusicInput(e.target.value)}
                    />
                    <button type="button" onClick={applyMusicUrl} className={btnPrimary}>
                      Use
                    </button>
                  </div>
                  {musicError && <p className="text-xs text-rose-200">{musicError}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={btn} onClick={resetMusic}>
                      Use built-in melody
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className={label}>Master volume Â· {Math.round(settings.volume * 100)}%</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={settings.volume}
                    onChange={setNum("volume")}
                    className="mt-3 w-full accent-[var(--accent)]"
                  />
                </label>
              </div>

              {/* Backup / Restore JSON & Reset */}
              <div className={cardBox}>
                <span className={label}>Backup, Share &amp; Reset</span>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={handleExportJson} className={btn}>
                    â¬‡ Export JSON
                  </button>
                  <button type="button" onClick={() => importInputRef.current?.click()} className={btn}>
                    â¬† Import JSON
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportJson}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={handleReset}
                    className={btn + " text-rose-200 hover:bg-rose-400/10"}
                  >
                    Reset to Default
                  </button>
                </div>
                {jsonStatus && <p className="text-xs text-pink-200/90">{jsonStatus}</p>}
              </div>
            </div>
          )}

          {tab === 1 && (
            <div className="space-y-4">
              <label className="block">
                <span className={label}>Midnight headline</span>
                <input className={field} value={settings.midnightHeadline} onChange={set("midnightHeadline")} maxLength={70} />
              </label>
              <label className="block">
                <span className={label}>Bold serif line</span>
                <input className={field} value={settings.midnightHappy} onChange={set("midnightHappy")} maxLength={40} />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className={label}>Year</span>
                  <input className={field} value={settings.midnightYear} onChange={set("midnightYear")} maxLength={8} />
                </label>
                <label className="block">
                  <span className={label}>Small subtext</span>
                  <input className={field} value={settings.midnightSub} onChange={set("midnightSub")} maxLength={60} />
                </label>
              </div>
              <label className="block">
                <span className={label}>Closing message</span>
                <textarea rows={3} className={field} value={settings.midnightThanks} onChange={set("midnightThanks")} />
              </label>
              <div className="pt-2">
                <button
                  type="button"
                  className={btn}
                  onClick={() => {
                    onGo(1);
                    onClose();
                  }}
                >
                  Preview 2. Midnight â†’
                </button>
              </div>
            </div>
          )}

          {tab === 2 && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className={label}>Section eyebrow</span>
                  <input className={field} value={settings.memoriesEyebrow} onChange={set("memoriesEyebrow")} maxLength={50} />
                </label>
                <label className="block">
                  <span className={label}>Section title</span>
                  <input className={field} value={settings.memoriesTitle} onChange={set("memoriesTitle")} maxLength={50} />
                </label>
              </div>

              <label className="block">
                <span className={label}>Memories auto-play interval</span>
                <input
                  type="range"
                  min="1200"
                  max="15000"
                  step="100"
                  value={settings.memoriesAutoAdvanceMs || 3800}
                  onChange={setNum("memoriesAutoAdvanceMs")}
                  className="mt-2 w-full accent-[var(--accent)]"
                />
                <p className="mt-1 text-[11px] text-pink-100/60">
                  {Math.round((settings.memoriesAutoAdvanceMs || 3800) / 100) / 10}s per memory
                </p>
              </label>

              <div className={cardBox}>
                <p className={label}>Add a photo from your device</p>
                <input
                  type="file"
                  accept="image/*"
                  onChange={addMemoryFile}
                  className="mt-2 block w-full text-xs text-pink-100/80 file:mr-3 file:rounded-full file:border-0 file:bg-[var(--accent)] file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-[#24091f]"
                />
                <p className="mt-3 text-[11px] uppercase tracking-wider text-pink-100/60">â€¦or paste an image URL</p>
                <div className="mt-2 flex gap-2">
                  <input
                    className={field + " mt-0"}
                    placeholder="https://â€¦/photo.jpg"
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                  />
                  <button type="button" onClick={addMemoryUrl} className={btnPrimary}>
                    Add
                  </button>
                </div>
                {photoError && <p className="mt-2 text-xs text-rose-200">{photoError}</p>}
              </div>

              <ul className="space-y-3">
                {memories.map((m, i) => (
                  <li key={m.id} className="flex gap-3 rounded-2xl border border-pink-300/20 bg-white/[0.03] p-3">
                    <img src={m.src} alt="" className="h-20 w-16 shrink-0 rounded-md bg-pink-100/10 object-cover" />
                    <div className="min-w-0 flex-1">
                      <input
                        aria-label={`Caption for photo ${i + 1}`}
                        className={field + " mt-0"}
                        value={m.caption}
                        maxLength={60}
                        onChange={(e) =>
                          setMemories(memories.map((x) => (x.id === m.id ? { ...x, caption: e.target.value } : x)))
                        }
                      />
                      <input
                        aria-label={`Date for photo ${i + 1}`}
                        type="text"
                        className={field + " mt-2"}
                        value={m.date || ""}
                        maxLength={40}
                        placeholder="Optional date"
                        onChange={(e) =>
                          setMemories(memories.map((x) => (x.id === m.id ? { ...x, date: e.target.value } : x)))
                        }
                      />
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={btn}
                          onClick={() => moveMemory(i, -1)}
                          disabled={i === 0}
                          aria-label="Move up"
                        >
                          â†‘ Up
                        </button>
                        <button
                          type="button"
                          className={btn}
                          onClick={() => moveMemory(i, 1)}
                          disabled={i === memories.length - 1}
                          aria-label="Move down"
                        >
                          â†“ Down
                        </button>
                        <button
                          type="button"
                          className={btn + " text-rose-200 hover:bg-rose-400/10"}
                          onClick={() => setMemories(memories.filter((x) => x.id !== m.id))}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
                {memories.length === 0 && (
                  <p className="text-sm text-pink-100/60">No photos yet. Add your first memory above.</p>
                )}
              </ul>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btn} onClick={() => setMemories(DEFAULT_MEMORIES)}>
                  Restore sample photos
                </button>
                <button
                  type="button"
                  className={btn}
                  onClick={() => {
                    onGo(2);
                    onClose();
                  }}
                >
                  Preview 3. Memories â†’
                </button>
              </div>
            </div>
          )}

          {tab === 3 && (
            <div className="space-y-4">
              <label className="block">
                <span className={label}>Section script heading</span>
                <input className={field} value={settings.letterHeading} onChange={set("letterHeading")} maxLength={60} />
              </label>
              <label className="block">
                <span className={label}>Letter title</span>
                <input className={field} value={settings.letterTitle} onChange={set("letterTitle")} maxLength={80} />
              </label>
              <label className="block">
                <span className={label}>Greeting</span>
                <input className={field} value={settings.letterRecipient} onChange={set("letterRecipient")} maxLength={40} />
              </label>
              <label className="block">
                <span className={label}>Letter body (blank line = new paragraph)</span>
                <textarea rows={8} className={field} value={settings.letterBody} onChange={set("letterBody")} />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className={label}>Sign-off line</span>
                  <input className={field} value={settings.letterSignoff} onChange={set("letterSignoff")} maxLength={60} />
                </label>
                <label className="block">
                  <span className={label}>Sender name</span>
                  <input className={field} value={settings.letterSender} onChange={set("letterSender")} maxLength={60} />
                </label>
              </div>
              <label className="block">
                <span className={label}>Scroll reveal speed Â· {settings.revealSpeed.toFixed(1)}s unroll</span>
                <input
                  type="range"
                  min="1"
                  max="5"
                  step="0.1"
                  value={settings.revealSpeed}
                  onChange={setNum("revealSpeed")}
                  className="mt-3 w-full accent-[var(--accent)]"
                />
              </label>
              <div className="pt-2">
                <button
                  type="button"
                  className={btn}
                  onClick={() => {
                    onGo(3);
                    onClose();
                  }}
                >
                  Preview 4. Letter â†’
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}


