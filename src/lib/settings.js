import { useCallback, useEffect, useMemo, useState } from "react";

export const STORAGE_KEY = "ny2027-romantic-settings-v2";
const LEGACY_STORAGE_KEY = "ny2027-romantic-settings-v1";

export const ACCENTS = {
  pink: { label: "Blush Pink", accent: "#f472b6", rgb: "244, 114, 182" },
  rose: { label: "Rose Gold", accent: "#e8a48a", rgb: "232, 164, 138" },
  purple: { label: "Amethyst", accent: "#c084fc", rgb: "192, 132, 252" },
  emerald: { label: "Emerald", accent: "#34d399", rgb: "52, 211, 153" },
};

export const DEFAULT_MEMORIES = [
  {
    id: "m1",
    src: "https://images.pexels.com/photos/39838823/pexels-photo-39838823.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
    caption: "Dancing at sunset ♥",
    date: "",
  },
  {
    id: "m2",
    src: "https://images.pexels.com/photos/30743882/pexels-photo-30743882.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
    caption: "Our little heart, always",
    date: "",
  },
  {
    id: "m3",
    src: "https://images.pexels.com/photos/40867394/pexels-photo-40867394.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
    caption: "Long walks by the sea",
    date: "",
  },
  {
    id: "m4",
    src: "https://images.pexels.com/photos/33807743/pexels-photo-33807743.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
    caption: "Golden hour, golden you",
    date: "",
  },
  {
    id: "m5",
    src: "https://images.pexels.com/photos/39838826/pexels-photo-39838826.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
    caption: "Quiet embrace by the water",
    date: "",
  },
  {
    id: "m6",
    src: "https://images.pexels.com/photos/21601654/pexels-photo-21601654.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
    caption: "Yes, forever",
    date: "",
  },
];

export const DEFAULT_SETTINGS = {
  // General & dates — New Year's Midnight 2027 default
  title: "Happy New Year 2027",
  subtitle: "COUNTING DOWN TO OUR FOREVER",
  countdownNote: "Waiting for Our New Beginning...",
  countdownCaption: "SOMETHING MAGICAL IS COMING...",
  targetDate: "2027-01-01T00:00",
  timezone: "Asia/Phnom_Penh",
  accent: "pink",
  glow: 60,
  surpriseMode: false,
  showNavbar: false,
  // Welcome Screen (shown to ?view=1 recipients after the passcode unlock)
  welcomeEnabled: true,
  welcomeTitle: "Welcome",
  welcomeSubtitle: "to Our New Year 2027",
  welcomeTagline: "Something magical awaits...",
  welcomeStatusPrimary: "Unlocking our memories...",
  welcomeStatusSecondary: "Entering our special place...",
  welcomeDurationMs: 2200,
  // Viewer Mode, Heart QR Card & Optional 4-Digit PIN Lock
  pinEnabled: false,
  settingsPin: "",
  unlockGateEnabled: true,
  unlockGateCode: "0101",
  unlockGatePrompt: "Enter our special code to unlock",
  qrCaption: "Scan for our 2027 surprise ♥",
  qrTargetUrl: "",
  qrCardColors: {
    cardBackground: "#1c0a24",
    heartAccent: "#f3a6c8",
    qrDots: "#fff0f6",
    quietZone: "#fff5f7",
  },
  // Midnight & messages
  midnightHeadline: "THE CLOCK STRIKES MIDNIGHT",
  midnightHappy: "HAPPY NEW YEAR",
  midnightYear: "2027",
  midnightSub: "A NEW CHAPTER BEGINS",
  midnightThanks: "Thank you for being part of my life.",
  // Memories
  memoriesEyebrow: "THE HAPPIEST CHAPTER",
  memoriesTitle: "OUR BEAUTIFUL MEMORIES",
  memories: DEFAULT_MEMORIES,
  memoriesAutoAdvanceMs: 3800,
  // Letter
  letterHeading: "+ a letter from my heart",
  letterTitle: "Happy New Year 2027, My Love!",
  letterRecipient: "My Dearest",
  letterBody:
    "As the old year fades into its last quiet hours, I find myself thinking of every moment we have shared. The laughter over small things, the quiet mornings, the way you hold my hand when the world feels loud.\n\nIn 2027 I want to keep building our little universe together: more adventures, more slow evenings, more reasons to smile at each other across a crowded room.\n\nThank you for loving me exactly as I am. Thank you for being my home, my courage and my favorite person to dream with.\n\nLet's step into this new year hand in hand, with hearts wide open.",
  letterSignoff: "With all my heart,",
  letterSender: "Yours Forever ♥",
  revealSpeed: 2.4,
  // Music & Sound Effects
  soundEnabled: true,
  volume: 0.5,
  musicUrl: "",
};

/* ---------- URL Mode (?view=1 / ?edit=1) & Shareable Config ---------- */

const VIEWER_MODE_STORAGE_KEY = "ny2027-viewer-mode";

export function parseUrlMode() {
  if (typeof window === "undefined") {
    return { isViewerMode: false, isEditForced: false, sharedPatch: null };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const editParam = params.get("edit");
    const viewParam = params.get("view");
    const isEditForced = editParam === "1" || editParam === "true";
    let isViewerMode = !isEditForced && (viewParam === "1" || viewParam === "true");
    if (isViewerMode) {
      try {
        sessionStorage.setItem(VIEWER_MODE_STORAGE_KEY, "1");
      } catch {
        // sessionStorage unavailable; viewer mode still applies for this load.
      }
    } else if (!isEditForced) {
      try {
        if (sessionStorage.getItem(VIEWER_MODE_STORAGE_KEY) === "1") {
          isViewerMode = true;
        }
      } catch {
        // sessionStorage unavailable; ignore.
      }
    }

    let sharedPatch = null;
    const rawCfg = params.get("c");
    if (rawCfg) {
      const b64 = rawCfg.replace(/-/g, "+").replace(/_/g, "/");
      const padded = b64 + "===".slice((b64.length + 3) % 4);
      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
      const jsonStr = new TextDecoder().decode(bytes);
      const decoded = JSON.parse(jsonStr);
      if (decoded && typeof decoded === "object" && !Array.isArray(decoded)) {
        sharedPatch = decoded;
      }
    }

    return { isViewerMode, isEditForced, sharedPatch };
  } catch {
    return { isViewerMode: false, isEditForced: false, sharedPatch: null };
  }
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function getCleanBaseUrl() {
  if (typeof window === "undefined") return "/";
  const { origin, pathname } = window.location;
  if (origin && origin !== "null" && !/^file:/i.test(window.location.protocol)) {
    const hostname = window.location.hostname || "";
    const unsafeLocalHost =
      /^localhost$/i.test(hostname) ||
      /^127(?:\.\d{1,3}){3}$/.test(hostname) ||
      /^0\.0\.0\.0$/i.test(hostname) ||
      /^\[?::1\]?$/i.test(hostname);
    if (!unsafeLocalHost) return `${origin}${pathname}`;
  }
  return pathname && pathname !== "/"
    ? pathname
    : "/";
}

export function getCleanViewerUrl() {
  return `${getCleanBaseUrl()}?view=1`;
}

export function normalizeViewerUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed || /^(blob:|data:|file:)/i.test(trimmed)) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    parsed.searchParams.set("view", "1");
    parsed.searchParams.delete("edit");
    parsed.hash = "";
    const normalized = parsed.toString();
    return normalized.length <= 1500 ? normalized : "";
  } catch {
    return "";
  }
}

export function isUnsafeShareUrl(rawUrl) {
  const normalized = normalizeViewerUrl(rawUrl);
  if (!normalized) return true;
  try {
    const parsed = new URL(normalized);
    const hostname = parsed.hostname.toLowerCase();
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return true;
    if (/^localhost$/i.test(hostname) || /^127(?:\.\d{1,3}){3}$/.test(hostname)) return true;
    if (/^(0\.0\.0\.0|::1|\[::1\])$/i.test(hostname)) return true;

    const ipv4 = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const [a, b] = ipv4.slice(1).map(Number);
      if (
        a === 10 ||
        a === 127 ||
        a === 0 ||
        (a === 169 && b === 254) ||
        (a === 192 && b === 168) ||
        (a === 172 && b >= 16 && b <= 31)
      ) return true;
    }

    if (/^(fc|fd)[0-9a-f]{2}:/i.test(hostname) || /^fe80:/i.test(hostname)) return true;
    if (
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      hostname.endsWith(".test") ||
      hostname.endsWith(".invalid") ||
      hostname.includes(".preview.") ||
      hostname.endsWith(".preview") ||
      hostname.endsWith(".github.dev") ||
      hostname.endsWith(".gitpod.io") ||
      hostname.endsWith(".gitpod.dev") ||
      hostname.endsWith(".codesandbox.io") ||
      hostname.endsWith(".csb.app") ||
      hostname.endsWith(".stackblitz.io") ||
      hostname.endsWith(".webcontainer.io") ||
      hostname.endsWith(".replit.dev")
    ) return true;
    return false;
  } catch {
    return true;
  }
}

export function isPublicViewerUrl(rawUrl) {
  const normalized = normalizeViewerUrl(rawUrl);
  if (!normalized || isUnsafeShareUrl(normalized)) return false;
  try {
    return new URL(normalized).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Builds a clean `?view=1` share link.
 * Includes a compact encoded `&c=...` diff when non-default text/URL settings exist
 * (automatically omitting PIN codes and heavy local `data:` blobs so the URL stays clean).
 */
export function buildViewerShareUrl(settings) {
  if (typeof window === "undefined") {
    return { viewerUrl: "?view=1", cleanViewerUrl: "?view=1", editUrl: "?edit=1", omittedLocalMedia: false };
  }
  const configuredUrl = normalizeViewerUrl(settings?.qrTargetUrl || "");
  const currentUrl = normalizeViewerUrl(getCleanBaseUrl());
  const usableConfiguredUrl =
    isPublicViewerUrl(configuredUrl) && !isUnsafeShareUrl(configuredUrl) ? configuredUrl : "";
  const usableCurrentUrl =
    isPublicViewerUrl(currentUrl) && !isUnsafeShareUrl(currentUrl) ? currentUrl : "";
  const base = usableConfiguredUrl || usableCurrentUrl;
  if (!base) {
    return {
      viewerUrl: "",
      cleanViewerUrl: "",
      editUrl: "",
      omittedLocalMedia: true,
    };
  }
  const cleanViewerUrl = `${base}?view=1`;
  let url;
  try {
    url = new URL(base);
    url.searchParams.set("view", "1");
  } catch {
    return {
      viewerUrl: cleanViewerUrl,
      cleanViewerUrl,
      editUrl: `${base}?edit=1`,
      omittedLocalMedia: false,
    };
  }

  let omittedLocalMedia = false;
  const diff = {};
  // Never include secrets or private surprise content in share URLs.
  const skipKeys = new Set([
    "pinEnabled",
    "settingsPin",
    "qrCaption",
    "unlockGateCode",
    "letterBody",
    "letterRecipient",
    "letterTitle",
    "letterHeading",
    "letterSignoff",
    "letterSender",
  ]);

  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (skipKeys.has(key)) continue;

    if (key === "musicUrl") {
      if (settings.musicUrl && settings.musicUrl !== DEFAULT_SETTINGS.musicUrl) {
        if (settings.musicUrl.startsWith("data:")) {
          omittedLocalMedia = true;
        } else {
          diff.musicUrl = settings.musicUrl;
        }
      }
      continue;
    }

    if (key === "memories") {
      const currentMem = Array.isArray(settings.memories) ? settings.memories : [];
      const isSameDefault = JSON.stringify(currentMem) === JSON.stringify(DEFAULT_MEMORIES);
      if (!isSameDefault) {
        const hasDataImg = currentMem.some((m) => String(m?.src || "").startsWith("data:"));
        if (hasDataImg) {
          omittedLocalMedia = true;
        } else {
          diff.memories = currentMem.map((m) => ({
            id: m.id,
            src: m.src,
            caption: m.caption,
              date: typeof m.date === "string" ? m.date : "",
          }));
        }
      }
      continue;
    }

    if (settings[key] !== DEFAULT_SETTINGS[key]) {
      diff[key] = settings[key];
    }
  }

  // Never put the viewer passcode into share URLs. The server enforces unlock.

  if (Object.keys(diff).length > 0) {
    try {
      const encoded = toBase64Url(JSON.stringify(diff));
      if (encoded.length <= 3200) {
        url.searchParams.set("c", encoded);
      }
    } catch {
      // Keep clean ?view=1 URL if encoding fails
    }
  }

  return {
    viewerUrl: url.toString(),
    cleanViewerUrl,
    editUrl: `${base}?edit=1`,
    omittedLocalMedia,
  };
}

export function sanitizeImportedSettings(parsed) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid settings JSON object.");
  }
  const merged = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (key === "memories") {
      if (Array.isArray(parsed.memories)) {
        merged.memories = parsed.memories
          .filter((m) => m && typeof m.src === "string")
          .map((m, i) => ({
            id: String(m.id || `m-${Date.now()}-${i}`),
            src: m.src,
            caption: typeof m.caption === "string" ? m.caption : "",
            date: typeof m.date === "string" ? m.date : "",
          }));
      }
      continue;
    }
    if (parsed[key] !== undefined && typeof parsed[key] === typeof DEFAULT_SETTINGS[key]) {
      merged[key] = parsed[key];
    }
  }
  if (!ACCENTS[merged.accent]) merged.accent = "pink";
  const validHex = (value, fallback) =>
    /^#[0-9a-f]{6}$/i.test(String(value || "")) ? String(value) : fallback;
  const qrDefaults = DEFAULT_SETTINGS.qrCardColors;
  const sourceQrColors =
    parsed.qrCardColors && typeof parsed.qrCardColors === "object" ? parsed.qrCardColors : {};
  merged.qrCardColors = {
    cardBackground: validHex(sourceQrColors.cardBackground, qrDefaults.cardBackground),
    heartAccent: validHex(sourceQrColors.heartAccent, qrDefaults.heartAccent),
    qrDots: validHex(sourceQrColors.qrDots, qrDefaults.qrDots),
    quietZone: validHex(sourceQrColors.quietZone, qrDefaults.quietZone),
  };
  if (typeof parsed.qrTargetUrl === "string" && isPublicViewerUrl(parsed.qrTargetUrl)) {
    merged.qrTargetUrl = normalizeViewerUrl(parsed.qrTargetUrl);
  } else {
    merged.qrTargetUrl = "";
  }
  merged.glow = Math.max(0, Math.min(100, Number(merged.glow) || 0));
  merged.volume = Math.max(0, Math.min(1, Number(merged.volume)));
  merged.revealSpeed = Math.max(1, Math.min(5, Number(merged.revealSpeed) || 2.4));
  merged.memoriesAutoAdvanceMs = Math.max(
    1200,
    Math.min(15000, Number(merged.memoriesAutoAdvanceMs) || 3800)
  );
  merged.settingsPin = /^\d{4}$/.test(String(merged.settingsPin || "")) ? String(merged.settingsPin) : "";
  if (!merged.settingsPin) merged.pinEnabled = false;
  merged.unlockGateEnabled = Boolean(parsed.unlockGateEnabled);
  const gateCode = String(parsed.unlockGateCode || "").trim().slice(0, 20);
  merged.unlockGateCode = gateCode || DEFAULT_SETTINGS.unlockGateCode;
  const gatePrompt = String(parsed.unlockGatePrompt || "").trim().slice(0, 120);
  merged.unlockGatePrompt = gatePrompt || DEFAULT_SETTINGS.unlockGatePrompt;
  return merged;
}

export function loadSettings(sharedPatch = null) {
  let base = { ...DEFAULT_SETTINGS };
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      base = sanitizeImportedSettings(JSON.parse(rawV2));
    } else {
      const rawLegacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (rawLegacy) {
        const migrated = sanitizeImportedSettings(JSON.parse(rawLegacy));
        base = migrated;
      }
    }
  } catch {
    base = { ...DEFAULT_SETTINGS };
  }

  if (sharedPatch) {
    try {
      return sanitizeImportedSettings({ ...base, ...sharedPatch, pinEnabled: base.pinEnabled, settingsPin: base.settingsPin });
    } catch {
      return base;
    }
  }
  return base;
}

/** Persist settings; returns false when the browser storage quota is exceeded. */
export function persistSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function useSettings() {
  const urlMode = useMemo(() => parseUrlMode(), []);
  const [settings, setSettings] = useState(() => loadSettings(urlMode.sharedPatch));
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    // Do not overwrite creator localStorage when a viewer opens a ?view=1&c=... shared link
    if (urlMode.isViewerMode && urlMode.sharedPatch) return;
    setStorageError(!persistSettings(settings));
  }, [settings, urlMode.isViewerMode, urlMode.sharedPatch]);

  const update = useCallback((patch) => {
    setSettings((s) => ({ ...s, ...patch }));
  }, []);

  const replaceAll = useCallback((nextSettings) => {
    setSettings(sanitizeImportedSettings(nextSettings));
  }, []);

  const reset = useCallback(() => {
    setSettings({ ...DEFAULT_SETTINGS, memories: DEFAULT_MEMORIES });
  }, []);

  const resetMusic = useCallback(() => {
    setSettings((s) => ({ ...s, musicUrl: "", volume: DEFAULT_SETTINGS.volume }));
  }, []);

  return {
    settings,
    update,
    replaceAll,
    reset,
    resetMusic,
    storageError,
    isViewerMode: urlMode.isViewerMode,
    isEditForced: urlMode.isEditForced,
  };
}

/* ---------- Timezone helpers ---------- */

function tzOffsetMs(utcMs, timeZone) {
  try {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    const p = {};
    for (const part of dtf.formatToParts(new Date(utcMs))) p[part.type] = part.value;
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    return asUtc - Math.floor(utcMs / 1000) * 1000;
  } catch {
    return 0;
  }
}

/** Converts a wall-clock "YYYY-MM-DDTHH:mm" in an IANA timezone to epoch ms. */
export function getTargetMs(localValue, timeZone) {
  const [d, t = "00:00"] = String(localValue || "2027-01-01T00:00").split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm = 0] = t.split(":").map(Number);
  const wall = Date.UTC(y, (m || 1) - 1, day || 1, hh || 0, mm || 0);
  let guess = wall - tzOffsetMs(wall, timeZone);
  guess = wall - tzOffsetMs(guess, timeZone);
  return guess;
}

export function formatTargetLabel(localValue, timeZone) {
  const [d, t = "00:00"] = String(localValue || "2027-01-01T00:00").split("T");
  const [y, m, day] = d.split("-").map(Number);
  const dateText = new Date(Date.UTC(y, (m || 1) - 1, day || 1)).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${dateText} · ${t.slice(0, 5)} ${timeZone}`;
}

export function fileToCompressedDataUrl(file, maxSize = 900) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Not a valid image"));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => setReduced(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return reduced;
}
export async function fetchViewerConfig() {
  const res = await fetch(`/api/config?t=${Date.now()}`, {
    method: "GET",
    cache: "no-store",
    headers: { "Cache-Control": "no-store" },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) throw new Error(data?.error || "Could not load config");
  return data.config || {};
}

export async function submitViewerUnlock(pin, sessionVersion) {
  const res = await fetch("/api/unlock", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pin, sessionVersion }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || "Incorrect passcode.");
    err.retryAfterSec = Number(data?.retryAfterSec || 0);
    err.remaining = typeof data?.remaining === "number" ? data.remaining : null;
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function publishViewerConfig({ settings, adminSecret, bumpSession = false }) {
  const res = await fetch("/api/config", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${String(adminSecret || "").trim()}`,
    },
    body: JSON.stringify({
      settings,
      unlockGateCode: settings.unlockGateCode,
      bumpSession,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || `Publish failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data.config || {};
}
