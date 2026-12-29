import crypto from "node:crypto";
import {
  json,
  kvGet,
  kvSet,
  safeEqual,
  hashPin,
  signToken,
  getClientIp,
  unlockedPayload,
  CONFIG_KEY,
} from "./_lib.js";

const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60_000;

function rateKey(ip) {
  return `ny2027:unlock_rate:${ip}`;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { ok: false, error: "Method not allowed" });
  }

  const signingSecret = process.env.UNLOCK_SIGNING_SECRET || "";
  if (!signingSecret) {
    return json(res, 503, { ok: false, error: "Unlock not configured" });
  }

  try {
    const ip = getClientIp(req);
    const rk = rateKey(ip);
    const now = Date.now();
    const rate = (await kvGet(rk)) || { count: 0, windowStart: now, lockUntil: 0 };

    if (rate.lockUntil && now < rate.lockUntil) {
      const retryAfterSec = Math.ceil((rate.lockUntil - now) / 1000);
      res.setHeader("Retry-After", String(retryAfterSec));
      return json(res, 429, { ok: false, error: "Too many attempts. Try again later.", retryAfterSec });
    }

    if (!rate.windowStart || now - rate.windowStart > WINDOW_MS) {
      rate.count = 0;
      rate.windowStart = now;
      rate.lockUntil = 0;
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const pin = String(body?.pin || "").trim().slice(0, 20);
    const sessionVersion = Number(body?.sessionVersion || 0);

    const cfg = (await kvGet(CONFIG_KEY)) || {};
    const currentVersion = Number(cfg?.sessionVersion || 1);

    if (!cfg.pinHash || !cfg.pinSalt) {
      return json(res, 400, { ok: false, error: "Passcode is not configured" });
    }

    const supplied = hashPin(pin, cfg.pinSalt);
    const ok = safeEqual(supplied, cfg.pinHash);

    if (!ok) {
      rate.count = Number(rate.count || 0) + 1;
      if (rate.count >= MAX_ATTEMPTS) {
        rate.lockUntil = now + LOCKOUT_MS;
        rate.count = 0;
        rate.windowStart = now;
      }
      await kvSet(rk, rate);
      const remaining = Math.max(0, MAX_ATTEMPTS - rate.count);
      const retryAfterSec = rate.lockUntil ? Math.ceil((rate.lockUntil - now) / 1000) : 0;
      if (rate.lockUntil) res.setHeader("Retry-After", String(retryAfterSec));
      return json(res, rate.lockUntil ? 429 : 401, {
        ok: false,
        error: rate.lockUntil ? "Too many attempts. Try again later." : "Incorrect passcode.",
        remaining,
        retryAfterSec,
      });
    }

    // success: reset rate window
    await kvSet(rk, { count: 0, windowStart: now, lockUntil: 0 });

    const payload = {
      v: currentVersion,
      iat: now,
      exp: now + 12 * 60 * 60 * 1000, // 12h
      sid: crypto.randomBytes(8).toString("hex"),
    };
    const token = signToken(payload, signingSecret);

    return json(res, 200, {
      ok: true,
      token,
      sessionVersion: currentVersion,
      unlocked: unlockedPayload(cfg),
    });
  } catch (err) {
    return json(res, 500, { ok: false, error: "Unlock failed" });
  }
}
