import crypto from "node:crypto";
import {
  json,
  kvGet,
  kvSet,
  safeEqual,
  hashPin,
  makeSalt,
  publicConfig,
  isKvConfigured,
  CONFIG_KEY,
} from "./_lib.js";

function readBearerToken(req) {
  const auth = String(req.headers.authorization || "");
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

function secretsMatch(provided, expected) {
  const a = Buffer.from(String(provided || ""), "utf8");
  const b = Buffer.from(String(expected || ""), "utf8");
  // Hash to fixed length so timingSafeEqual is always usable without length leak.
  const ah = crypto.createHash("sha256").update(a).digest();
  const bh = crypto.createHash("sha256").update(b).digest();
  if (a.length === 0 || b.length === 0) return false;
  return crypto.timingSafeEqual(ah, bh);
}

export default async function handler(req, res) {
  if (req.method === "GET") {
    // Public, no-store. Never returns 401 and never exposes secrets/private text.
    try {
      const cfg = isKvConfigured() ? (await kvGet(CONFIG_KEY)) || {} : {};
      return json(res, 200, { ok: true, config: publicConfig(cfg) });
    } catch {
      return json(res, 503, { ok: false, error: "Config store unavailable" });
    }
  }

  if (req.method === "POST") {
    const adminSecret = String(process.env.ADMIN_SECRET || "").trim();
    const token = readBearerToken(req);
    if (!adminSecret) {
      return json(res, 500, { ok: false, error: "Server misconfigured: ADMIN_SECRET is not set" });
    }
    if (!secretsMatch(token, adminSecret)) {
      return json(res, 401, { ok: false, error: "Missing or invalid ADMIN_SECRET" });
    }
    if (!isKvConfigured()) {
      return json(res, 500, {
        ok: false,
        error: "Server misconfigured: KV env vars are missing (KV_REST_API_URL/KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN)",
      });
    }

    try {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
      const existing = (await kvGet(CONFIG_KEY)) || {};
      const incomingSettings = body?.settings && typeof body.settings === "object" ? body.settings : {};
      const prev = existing.settings && typeof existing.settings === "object" ? existing.settings : {};

      // Merge allowed settings (public + private)
      const nextSettings = {
        ...prev,
        ...incomingSettings,
      };

      // PIN handling: only update hash when a non-empty new PIN is provided
      let pinSalt = existing.pinSalt || "";
      let pinHash = existing.pinHash || "";
      const newPin = typeof body?.unlockGateCode === "string" ? body.unlockGateCode.trim() : "";
      if (newPin) {
        pinSalt = makeSalt();
        pinHash = hashPin(newPin, pinSalt);
      }

      // Never store plaintext PIN in settings
      delete nextSettings.unlockGateCode;
      delete nextSettings.settingsPin;
      delete nextSettings.pinEnabled;

      const sessionVersion = body?.bumpSession
        ? Number(existing.sessionVersion || 1) + 1
        : Number(existing.sessionVersion || 1);

      const next = {
        settings: nextSettings,
        pinSalt,
        pinHash,
        sessionVersion,
        updatedAt: new Date().toISOString(),
      };

      await kvSet(CONFIG_KEY, next);
      return json(res, 200, { ok: true, config: publicConfig(next) });
    } catch {
      return json(res, 500, { ok: false, error: "Could not save config" });
    }
  }

  res.setHeader("Allow", "GET, POST");
  return json(res, 405, { ok: false, error: "Method not allowed" });
}
