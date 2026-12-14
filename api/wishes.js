// Public guestbook ("Sổ lưu bút"): GET lists recent wishes, POST adds one.
// Anyone can post, so input is length-limited, links are rejected and each IP
// may post at most once per 30 seconds. The client renders text via textContent.
// DELETE ?id=N removes one and requires a dashboard session (moderation).
const { listWishes, recentWishFromIp, insertWish, deleteWish } = require("./_db");
const { verifySession } = require("./_auth");

const LINK_RE = /(https?:\/\/|www\.|\.(com|net|org|vn|io|xyz|me|info)\b)/i;

// Từ ngữ cấm. So khớp theo NGUYÊN TỪ và GIỮ DẤU, vì bỏ dấu tiếng Việt sẽ chặn nhầm
// từ thường (đụ → "du" trùng "du xuân", cặc → "cac" trùng "các"). Chỉ các viết tắt
// không có nghĩa khác mới được so khớp không dấu.
const BANNED_WORDS = new Set([
  "địt", "đụ", "lồn", "buồi", "cặc", "đéo", "đĩ", "đcm", "dcm", "đcmm", "dcmm", "đmm", "dmm",
  "đm", "dm", "vcl", "vkl", "vcc", "clgt", "cmm", "đjt", "djt", "loz", "lol",
  "fuck", "fucking", "fucker", "shit", "bitch", "dick", "cunt", "asshole", "bastard",
]);
const BANNED_PHRASES = [
  "óc chó", "chó chết", "súc vật", "mẹ mày", "bố mày", "con đĩ", "thằng chó", "đồ chó", "ngu như chó", "cút đi",
];

// Chuẩn hoá: chữ thường, gộp chữ lặp ("địttt" → "địt"), bỏ dấu chấm/gạch chen giữa chữ ("đ.ị.t")
function normalizeForFilter(text) {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/(\p{L})[.\-_*~]+(?=\p{L})/gu, "$1")
    .replace(/(\p{L})\1{2,}/gu, "$1");
}

function hasBannedWords(text) {
  const norm = normalizeForFilter(text);
  const words = norm.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.some((w) => BANNED_WORDS.has(w))) return true;
  const spaced = " " + words.join(" ") + " ";
  return BANNED_PHRASES.some((p) => spaced.includes(" " + p + " "));
}

function clean(value, max) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const handler = async (req, res) => {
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
    if (hasBannedWords(name) || hasBannedWords(message)) {
      res.status(400).json({ error: "Lời chúc có từ ngữ chưa phù hợp, bạn sửa lại giúp nhé" });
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

module.exports = handler;
module.exports.hasBannedWords = hasBannedWords;
