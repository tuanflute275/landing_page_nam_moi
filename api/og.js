// Ảnh xem trước (Open Graph) riêng cho từng link thiệp: GET /api/og?to=Minh&from=Tuấn&rel=family&avatar=<id>
// Zalo / Messenger / Facebook đọc ảnh này khi dán link /thiep?... (xem api/thiep.js).
const { renderOgImage } = require("./_og/render");
const { getAvatar } = require("./_db");

const AVATAR_RE = /^[a-f0-9]{12}$/;
const REL = new Set(["friend", "family", "love", "boss", "teacher"]);

function param(req, key, max) {
  const v = req.query[key];
  return (Array.isArray(v) ? v[0] : v || "").toString().trim().slice(0, max);
}

module.exports = async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  try {
    const rel = param(req, "rel", 20);
    const avatarId = param(req, "avatar", 12);
    const year = parseInt(param(req, "y", 4), 10);

    let avatar = null;
    if (AVATAR_RE.test(avatarId)) {
      try {
        const row = await getAvatar(avatarId);
        if (row) avatar = Buffer.from(row.data, "base64");
      } catch (err) {
        console.error("og avatar error", err); // DB lỗi vẫn trả ảnh, chỉ không có avatar
      }
    }

    const img = await renderOgImage({
      to: param(req, "to", 40),
      from: param(req, "from", 40),
      rel: REL.has(rel) ? rel : "friend",
      avatar,
      year: year >= 2020 && year <= 2100 ? year : undefined,
    });

    res.setHeader("Content-Type", "image/jpeg");
    // Cùng tham số thì ảnh không đổi → để CDN giữ lâu, crawler gọi lại không tốn CPU
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400");
    res.status(200).send(img);
  } catch (err) {
    console.error("og error", err);
    res.status(500).json({ error: "Internal error" });
  }
};
