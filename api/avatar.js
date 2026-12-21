// Public endpoint: stores/serves a small personalized avatar image so it can
// travel with a shared ?to=Tên&avatar=id link across devices (same trust
// model as /api/log — no auth, but uploads are capped in size/type and
// served back with a long-lived cache header since content at a given id
// never changes).
const crypto = require("crypto");
const sharp = require("sharp");
const { insertAvatar, getAvatar, pruneAvatars } = require("./_db");
const { clientIp, rateLimit, sendTooMany } = require("./_ratelimit");

const ALLOWED_MIME = new Set(["image/webp", "image/jpeg", "image/png"]);
// Ảnh crop phía client là JPEG 200×200 (~10–30KB) → 60K ký tự base64 (~45KB) là dư
const MAX_BASE64_LEN = 60000;
const ID_RE = /^[a-f0-9]{12}$/;
// Mỗi IP: 10 ảnh / giờ. Toàn trang: 1500 ảnh / ngày (chặn bị dội ảnh làm đầy DB)
const IP_LIMIT = 10;
const IP_WINDOW_SEC = 3600;
const GLOBAL_LIMIT = 1500;
const GLOBAL_WINDOW_SEC = 86400;
// Ảnh cũ hơn 120 ngày bị xoá (thiệp Tết hết mùa), dọn tối đa 1 lần / 6 giờ / instance
const KEEP_DAYS = 120;
let lastPrune = 0;

// Giải mã + vẽ lại thành JPEG 200×200: chắc chắn là ảnh thật, bỏ EXIF (vị trí GPS...)
async function normalizeImage(base64) {
  const out = await sharp(Buffer.from(base64, "base64"), { limitInputPixels: 2000 * 2000 })
    .rotate()
    .resize(200, 200, { fit: "cover" })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
  return out.toString("base64");
}

module.exports = async (req, res) => {
  if (req.method === "POST") {
    try {
      const body = req.body || {};
      const dataUrl = String(body.data || "");
      const match = /^data:(image\/(?:webp|jpeg|png));base64,(.+)$/.exec(dataUrl);
      if (!match || !ALLOWED_MIME.has(match[1])) {
        res.status(400).json({ error: "Invalid image data" });
        return;
      }
      const [, , base64] = match;
      if (base64.length > MAX_BASE64_LEN) {
        res.status(413).json({ error: "Image too large" });
        return;
      }

      const ip = clientIp(req);
      const perIp = await rateLimit(`avatar:${ip}`, IP_LIMIT, IP_WINDOW_SEC);
      if (!perIp.ok) {
        sendTooMany(res, perIp, "Bạn tải ảnh nhiều quá, đợi một lúc rồi thử lại nhé");
        return;
      }
      const global = await rateLimit("avatar:*", GLOBAL_LIMIT, GLOBAL_WINDOW_SEC);
      if (!global.ok) {
        sendTooMany(res, global, "Hôm nay hệ thống nhận đủ ảnh rồi, bạn tạo thiệp không kèm ảnh nhé");
        return;
      }

      let data;
      try {
        data = await normalizeImage(base64);
      } catch {
        res.status(400).json({ error: "Invalid image data" });
        return;
      }

      const id = crypto.randomBytes(6).toString("hex");
      await insertAvatar({ id, mime: "image/jpeg", data });

      if (Date.now() - lastPrune > 6 * 3600 * 1000) {
        lastPrune = Date.now();
        pruneAvatars(KEEP_DAYS).catch((err) => console.error("prune avatars error", err));
      }
      res.status(200).json({ id });
    } catch (err) {
      console.error("avatar upload error", err);
      res.status(500).json({ error: "Internal error" });
    }
    return;
  }

  if (req.method === "GET") {
    try {
      const id = String(req.query.id || "");
      if (!ID_RE.test(id)) {
        res.status(400).json({ error: "Invalid id" });
        return;
      }
      const row = await getAvatar(id);
      if (!row) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      res.setHeader("Content-Type", row.mime);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.status(200).send(Buffer.from(row.data, "base64"));
    } catch (err) {
      console.error("avatar fetch error", err);
      res.status(500).json({ error: "Internal error" });
    }
    return;
  }

  res.status(405).json({ error: "Method not allowed" });
};
