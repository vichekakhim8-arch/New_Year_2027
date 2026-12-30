import crypto from "node:crypto";

const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
const CONFIG_KEY = "ny2027:viewer_config";

function isKvConfigured() {
  return Boolean(KV_URL && KV_TOKEN);
}

function json(res, status, body, extraHeaders = {}) {
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

async function kvFetch(command) {
  if (!KV_URL || !KV_TOKEN) throw new Error("KV not configured");
  const url = `${KV_URL.replace(/\/$/, "")}/${command.map((part) => encodeURIComponent(String(part))).join("/")}`;
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${KV_TOKEN}` },
    cache: "no-store",
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error || `KV ${r.status}`);
  return data?.result;
}

async function kvGet(key) {
  const raw = await kvFetch(["get", key]);
  if (!raw) return null;
  try {
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
}

async function kvSet(key, value) {
  await kvFetch(["set", key, JSON.stringify(value)]);
}

function safeEqual(a, b) {
  const aa = Buffer.from(String(a || ""));
  const bb = Buffer.from(String(b || ""));
  if (aa.length !== bb.length) return false;
  return crypto.timingSafeEqual(aa, bb);
}

function hashPin(pin, salt) {
  return crypto.scryptSync(String(pin), salt, 64).toString("hex");
}

function makeSalt() {
  return crypto.randomBytes(16).toString("hex");
}

function signToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(token, secret) {
  try {
    const [body, sig] = String(token || "").split(".");
    if (!body || !sig) return null;
    const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
    const ok = safeEqual(sig, expected);
    if (!ok) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload || typeof payload !== "object") return null;
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function getClientIp(req) {
  const xf = req.headers["x-forwarded-for"];
  const first = Array.isArray(xf) ? xf[0] : String(xf || "");
  return (first.split(",")[0] || req.socket?.remoteAddress || "unknown").trim().slice(0, 120);
}

function publicConfig(cfg) {
  const s = cfg?.settings || {};
  const memories = Array.isArray(s.memories) ? s.memories : [];
  return {
    unlockGateEnabled: Boolean(s.unlockGateEnabled),
    unlockPrompt: String(s.unlockGatePrompt || "Enter our special code to unlock"),
    welcomeEnabled: Boolean(s.welcomeEnabled),
    welcomeTitle: String(s.welcomeTitle || "Welcome"),
    welcomeSubtitle: String(s.welcomeSubtitle || ""),
    welcomeTagline: String(s.welcomeTagline || ""),
    welcomeStatusPrimary: String(s.welcomeStatusPrimary || ""),
    welcomeStatusSecondary: String(s.welcomeStatusSecondary || ""),
    welcomeDurationMs: Number(s.welcomeDurationMs || 2200),
    showNavbar: Boolean(s.showNavbar),
    sessionVersion: Number(cfg?.sessionVersion || 1),
    updatedAt: cfg?.updatedAt || null,
    // public-safe memory metadata (no captions before unlock)
    memories: memories.map((m, i) => ({
      id: String(m?.id || `m-${i}`),
      src: typeof m?.src === "string" ? m.src : "",
      date: typeof m?.date === "string" ? m.date : "",
      caption: "",
    })),
  };
}

function unlockedPayload(cfg) {
  const s = cfg?.settings || {};
  const memories = Array.isArray(s.memories) ? s.memories : [];
  return {
    memories: memories.map((m, i) => ({
      id: String(m?.id || `m-${i}`),
      src: typeof m?.src === "string" ? m.src : "",
      date: typeof m?.date === "string" ? m.date : "",
      caption: typeof m?.caption === "string" ? m.caption : "",
    })),
    letterHeading: String(s.letterHeading || ""),
    letterTitle: String(s.letterTitle || ""),
    letterRecipient: String(s.letterRecipient || ""),
    letterBody: String(s.letterBody || ""),
    letterSignoff: String(s.letterSignoff || ""),
    letterSender: String(s.letterSender || ""),
    midnightHeadline: String(s.midnightHeadline || ""),
    midnightHappy: String(s.midnightHappy || ""),
    midnightYear: String(s.midnightYear || ""),
    midnightSub: String(s.midnightSub || ""),
    midnightThanks: String(s.midnightThanks || ""),
  };
}

export {
  json,
  kvGet,
  kvSet,
  safeEqual,
  hashPin,
  makeSalt,
  signToken,
  verifyToken,
  getClientIp,
  publicConfig,
  unlockedPayload,
  isKvConfigured,
  CONFIG_KEY,
};
