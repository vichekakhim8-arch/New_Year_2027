import {
  json,
  kvGet,
  kvSet,
  safeEqual,
  hashPin,
  makeSalt,
  publicConfig,
  CONFIG_KEY,
} from "./_lib.js";

export default async function handler(req, res) {
  if (req.method === "GET") {
    try {
      const cfg = (await kvGet(CONFIG_KEY)) || {};
      return json(res, 200, { ok: true, config: publicConfig(cfg) });
    } catch (err) {
      return json(res, 503, { ok: false, error: "Config store unavailable" });
    }
  }

  if (req.method === "POST") {
    const adminSecret = process.env.ADMIN_SECRET || "";
    const auth = String(req.headers.authorization || "");
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!adminSecret || !safeEqual(token, adminSecret)) {
      return json(res, 401, { ok: false, error: "Unauthorized" });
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
    } catch (err) {
      return json(res, 500, { ok: false, error: "Could not save config" });
    }
  }

  res.setHeader("Allow", "GET, POST");
  return json(res, 405, { ok: false, error: "Method not allowed" });
}
