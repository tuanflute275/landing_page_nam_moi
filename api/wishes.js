// Public guestbook ("Sổ lưu bút"): GET lists recent wishes, POST adds one.
// Anyone can post, so input is length-limited, links are rejected and each IP
// may post at most once per 30 seconds. The client renders text via textContent.
// DELETE ?id=N removes one and requires a dashboard session (moderation).
const { listWishes, recentWishFromIp, insertWish, deleteWish } = require("./_db");
const { verifySession } = require("./_auth");

const LINK_RE = /(https?:\/\/|www\.|\.(com|net|org|vn|io|xyz|me|info)\b)/i;

function clean(value, max) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

module.exports = async (req, res) => {
  try {
    if (req.method === "GET") {
      const rows = await listWishes(30);
      res.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=60");
      res.status(200).json({ wishes: rows });
      return;
    }

    if (req.method === "DELETE") {
      if (!verifySession(req.headers.cookie)) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const id = parseInt((req.query && req.query.id) || "", 10);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid id" });
        return;
      }
      const deleted = await deleteWish(id);
      res.status(deleted ? 200 : 404).json({ ok: deleted });
      return;
    }

    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed" });
      return;
    }

    const body = req.body || {};
    const name = clean(body.name, 30);
    const message = clean(body.message, 120);
    if (!name || !message) {
      res.status(400).json({ error: "Thiếu tên hoặc lời chúc" });
      return;
    }
    if (LINK_RE.test(name) || LINK_RE.test(message)) {
      res.status(400).json({ error: "Lời chúc không được chứa đường link" });
      return;
    }

    const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket?.remoteAddress || "";
    if (ip && (await recentWishFromIp(ip, 30))) {
      res.status(429).json({ error: "Bạn vừa gửi rồi, đợi một chút nhé" });
      return;
    }

    await insertWish({ name, message, ip });
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error("wishes error", err);
    res.status(500).json({ error: "Internal error" });
  }
};
