import { json, verifyToken, kvGet, unlockedPayload, CONFIG_KEY } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { ok: false, error: "Method not allowed" });
  }
  const signingSecret = process.env.UNLOCK_SIGNING_SECRET || "";
  const auth = String(req.headers.authorization || "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const payload = verifyToken(token, signingSecret);
  if (!payload) return json(res, 401, { ok: false, error: "Unauthorized" });

  try {
    const cfg = (await kvGet(CONFIG_KEY)) || {};
    const currentVersion = Number(cfg?.sessionVersion || 1);
    if (Number(payload.v || 0) !== currentVersion) {
      return json(res, 401, { ok: false, error: "Session revoked" });
    }
    return json(res, 200, { ok: true, unlocked: unlockedPayload(cfg) });
  } catch {
    return json(res, 503, { ok: false, error: "Config store unavailable" });
  }
}
