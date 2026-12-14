// Public endpoint: records a visit / personalized-link-open / feature
// interaction event. No auth — anyone loading the site can log an event,
// same as any client-side analytics beacon.
const { insertLog } = require("./_db");

const ALLOWED_TYPES = new Set(["visit", "personalize_open", "interaction"]);

// Máy tự động (bot tìm kiếm, công cụ chụp ảnh / tạo link preview, trình duyệt không giao diện,
// script) — không ghi log để số liệu chỉ đếm người thật. Không chặn chung chữ "Zalo"/"FB":
// người thật mở link trong app Zalo/Facebook cũng có chữ đó; chỉ chặn đúng tên bot preview.
const BOT_UA_RE = new RegExp(
  [
    "bot\\b", "bot/", "crawl", "spider", "slurp", "headless", "lighthouse", "pagespeed", "gtmetrix",
    "facebookexternalhit", "facebookcatalog", "meta-externalagent", "zalobot", "zalo preview",
    "vercel", "prerender", "phantomjs", "puppeteer", "playwright", "selenium", "webdriver",
    "curl/", "wget", "python-requests", "python-urllib", "aiohttp", "axios/", "node-fetch",
    "undici", "go-http-client", "okhttp", "java/", "libwww", "httpclient",
    "uptime", "pingdom", "statuscake", "monitor", "preview", "embedly", "quora link",
  ].join("|"),
  "i"
);

function isBot(userAgent) {
  return !userAgent || userAgent.length < 20 || BOT_UA_RE.test(userAgent);
}

const handler = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  try {
    const body = req.body || {};
    const type = String(body.type || "").slice(0, 40);
    if (!ALLOWED_TYPES.has(type)) {
      res.status(400).json({ error: "Invalid type" });
      return;
    }
    const userAgent = req.headers["user-agent"] || "";
    if (isBot(userAgent) || body.bot === true) {
      res.status(204).end();
      return;
    }
    const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket?.remoteAddress || "";

    await insertLog({
      type,
      event: body.event ? String(body.event).slice(0, 80) : null,
      name: body.name ? String(body.name).slice(0, 60) : null,
      path: body.path ? String(body.path).slice(0, 200) : null,
      ip,
      userAgent: userAgent.slice(0, 300),
      referrer: body.referrer ? String(body.referrer).slice(0, 300) : null,
      meta: body.meta && typeof body.meta === "object" ? body.meta : undefined,
    });
    res.status(204).end();
  } catch (err) {
    console.error("log error", err);
    res.status(500).json({ error: "Internal error" });
  }
};

module.exports = handler;
module.exports.isBot = isBot;
