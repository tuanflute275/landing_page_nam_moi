// Trang thiệp riêng: /thiep?to=Minh&from=Tuấn&rel=...&avatar=...&c=<mã thiệp>
// (vercel.json rewrite /thiep → /api/thiep). Trả về đúng index.html nhưng thay các thẻ meta
// tiêu đề / mô tả / ảnh xem trước theo tên người nhận, vì bot của Zalo, Facebook, Messenger
// chỉ đọc HTML, không chạy JavaScript. Trình duyệt người dùng nhận trang y hệt trang chủ.
const { upcomingTetYear, canChiOf } = require("./_og/render");

const TEMPLATE_TTL_MS = 10 * 60 * 1000;
let template = null; // { html, at, origin }

function param(req, key, max) {
  const v = req.query[key];
  return (Array.isArray(v) ? v[0] : v || "").toString().trim().slice(0, max);
}

function escapeAttr(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function originOf(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() || (req.socket?.encrypted ? "https" : "http");
  return `${proto}://${req.headers["x-forwarded-host"] || req.headers.host}`;
}

async function loadTemplate(origin) {
  if (template && template.origin === origin && Date.now() - template.at < TEMPLATE_TTL_MS) return template.html;
  const res = await fetch(`${origin}/index.html`, { headers: { "user-agent": "thiep-template-fetch" } });
  if (!res.ok) throw new Error(`template HTTP ${res.status}`);
  const html = await res.text();
  if (!/<head[\s>]/i.test(html)) throw new Error("template is not HTML");
  template = { html, at: Date.now(), origin };
  return html;
}

// Thay content của <meta property|name="key"> (thêm mới nếu trang chưa có)
function setMeta(html, attr, key, value) {
  const re = new RegExp(`<meta\\s+${attr}="${key.replace(/[.:]/g, "\\$&")}"\\s+content="[^"]*"\\s*/?>`, "i");
  const tag = `<meta ${attr}="${key}" content="${escapeAttr(value)}" />`;
  return re.test(html) ? html.replace(re, tag) : html.replace(/<\/head>/i, `  ${tag}\n</head>`);
}

function buildMeta({ to, from, rel, avatar, origin, url }) {
  const year = upcomingTetYear();
  const canChi = canChiOf(year);
  const title = `🧧 Thiệp chúc Tết ${year} gửi ${to}`;
  const desc = from
    ? `${from} gửi tặng ${to} tấm thiệp chúc Tết ${canChi} ${year}. Mở thiệp để xem lời chúc, pháo hoa và nghe nhạc Tết nhé!`
    : `Gửi tặng ${to} tấm thiệp chúc Tết ${canChi} ${year}. Mở thiệp để xem lời chúc, pháo hoa và nghe nhạc Tết nhé!`;
  const q = new URLSearchParams({ to });
  if (from) q.set("from", from);
  if (rel) q.set("rel", rel);
  if (avatar) q.set("avatar", avatar);
  q.set("y", String(year));
  return { title, desc, image: `${origin}/api/og?${q.toString()}`, url };
}

function applyMeta(html, m) {
  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeAttr(m.title)}</title>`);
  out = out.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapeAttr(m.url)}" />`);
  out = setMeta(out, "name", "description", m.desc);
  out = setMeta(out, "property", "og:url", m.url);
  out = setMeta(out, "property", "og:title", m.title);
  out = setMeta(out, "property", "og:description", m.desc);
  out = setMeta(out, "property", "og:image", m.image);
  out = setMeta(out, "property", "og:image:width", "1200");
  out = setMeta(out, "property", "og:image:height", "630");
  out = setMeta(out, "property", "twitter:url", m.url);
  out = setMeta(out, "name", "twitter:title", m.title);
  out = setMeta(out, "name", "twitter:description", m.desc);
  out = setMeta(out, "name", "twitter:image", m.image);
  // Thiệp riêng mang tên người thật → không cho Google lập chỉ mục
  out = setMeta(out, "name", "robots", "noindex, nofollow");
  return out;
}

module.exports = async (req, res) => {
  const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
  const to = param(req, "to", 40);
  if (!to) {
    res.writeHead(302, { Location: "/" + qs });
    res.end();
    return;
  }
  const origin = originOf(req);
  try {
    const html = await loadTemplate(origin);
    const rel = param(req, "rel", 20);
    const avatar = param(req, "avatar", 12);
    const meta = buildMeta({
      to,
      from: param(req, "from", 40),
      rel: /^[a-z]{1,20}$/.test(rel) ? rel : "",
      avatar: /^[a-f0-9]{12}$/.test(avatar) ? avatar : "",
      origin,
      url: `${origin}/thiep${qs}`,
    });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=600, stale-while-revalidate=86400");
    res.status(200).send(applyMeta(html, meta));
  } catch (err) {
    // Không lấy được trang gốc (ví dụ bản Preview có bật bảo vệ) → vẫn mở được thiệp ở trang chủ
    console.error("thiep template error", err);
    res.writeHead(302, { Location: "/" + qs });
    res.end();
  }
};

module.exports.applyMeta = applyMeta;
module.exports.buildMeta = buildMeta;
