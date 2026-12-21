// Giới hạn số lần gọi API theo IP (fixed window), lưu trong Turso để đúng cả khi
// Vercel chạy nhiều instance cùng lúc. Mỗi lần kiểm tra chỉ tốn 1 câu lệnh ghi 1 dòng.
//
//   const r = await rateLimit(`log:${ip}`, 120, 600);  // 120 lần / 10 phút
//   if (!r.ok) → trả 429, header Retry-After = r.retryAfter
//
// Nếu DB lỗi thì cho qua (fail-open): thà để lọt vài request còn hơn chặn người thật.
const { getClient, ensureSchema } = require("./_db");

function clientIp(req) {
  const real = String(req.headers["x-real-ip"] || "").trim();
  if (real) return real;
  const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return fwd || req.socket?.remoteAddress || "";
}

let lastCleanup = 0;

async function rateLimit(key, limit, windowSec) {
  try {
    await ensureSchema();
    const db = getClient();
    const now = Math.floor(Date.now() / 1000);
    const resetAt = now + windowSec;
    const result = await db.execute({
      sql: `INSERT INTO rate_limits (k, count, reset_at) VALUES (?, 1, ?)
            ON CONFLICT(k) DO UPDATE SET
              count = CASE WHEN rate_limits.reset_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
              reset_at = CASE WHEN rate_limits.reset_at <= ? THEN excluded.reset_at ELSE rate_limits.reset_at END
            RETURNING count, reset_at`,
      args: [String(key).slice(0, 120), resetAt, now, now],
    });
    const row = result.rows[0] || {};
    const count = Number(row.count || 1);
    const reset = Number(row.reset_at || resetAt);

    // Dọn các khoá đã hết hạn, tối đa 1 lần / giờ / instance
    if (now - lastCleanup > 3600) {
      lastCleanup = now;
      db.execute({ sql: `DELETE FROM rate_limits WHERE reset_at < ?`, args: [now - 86400] }).catch(() => {});
    }

    return { ok: count <= limit, count, retryAfter: Math.max(1, reset - now) };
  } catch (err) {
    console.error("rateLimit error", err);
    return { ok: true, count: 0, retryAfter: 0 };
  }
}

function sendTooMany(res, r, message) {
  res.setHeader("Retry-After", String(r.retryAfter));
  res.status(429).json({ error: message || "Bạn thao tác nhanh quá, đợi một chút nhé", retryAfter: r.retryAfter });
}

module.exports = { clientIp, rateLimit, sendTooMany };
