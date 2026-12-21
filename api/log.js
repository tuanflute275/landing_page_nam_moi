// Public endpoint: records a visit / personalized-link-open / feature
// interaction event. No auth — anyone loading the site can log an event,
// same as any client-side analytics beacon.
const { insertLog, insertCard } = require("./_db");
const { clientIp, rateLimit, sendTooMany } = require("./_ratelimit");

const ALLOWED_TYPES = new Set(["visit", "personalize_open", "interaction", "card"]);
const CARD_ID_RE = /^[a-f0-9]{10}$/;
const MAX_META_JSON = 1000;
// Mỗi IP tối đa 120 sự kiện / 10 phút: người thật chơi hết các tính năng cũng chỉ vài chục
const LOG_LIMIT = 120;
const LOG_WINDOW_SEC = 600;
// Tạo thiệp: tối đa 30 thiệp / giờ / IP
const CARD_LIMIT = 30;
const CARD_WINDOW_SEC = 3600;

function cleanCardId(v) {
  const s = String(v || "");
  return CARD_ID_RE.test(s) ? s : null;
}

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
    const ip = clientIp(req);

    const limit = await rateLimit(`log:${ip}`, LOG_LIMIT, LOG_WINDOW_SEC);
    if (!limit.ok) {
      sendTooMany(res, limit);
      return;
    }

    if (type === "card") {
      const id = cleanCardId(body.card);
      if (!id) {
        res.status(400).json({ error: "Invalid card id" });
        return;
      }
      const cardLimit = await rateLimit(`card:${ip}`, CARD_LIMIT, CARD_WINDOW_SEC);
      if (!cardLimit.ok) {
        sendTooMany(res, cardLimit);
        return;
      }
      await insertCard({
        id,
        parent: cleanCardId(body.parent),
        toName: body.to ? String(body.to).slice(0, 40) : null,
        fromName: body.from ? String(body.from).slice(0, 40) : null,
        rel: body.rel ? String(body.rel).slice(0, 20) : null,
        ip,
      });
      res.status(204).end();
      return;
    }

    let meta;
    if (body.meta && typeof body.meta === "object" && !Array.isArray(body.meta)) {
      const json = JSON.stringify(body.meta);
      if (json.length > MAX_META_JSON) {
        res.status(413).json({ error: "Meta too large" });
        return;
      }
      meta = body.meta;
    }

    await insertLog({
      type,
      event: body.event ? String(body.event).slice(0, 80) : null,
      name: body.name ? String(body.name).slice(0, 60) : null,
      path: body.path ? String(body.path).slice(0, 200) : null,
      ip,
      userAgent: userAgent.slice(0, 300),
      referrer: body.referrer ? String(body.referrer).slice(0, 300) : null,
      meta,
      card: cleanCardId(body.card),
    });
    res.status(204).end();
  } catch (err) {
    console.error("log error", err);
    res.status(500).json({ error: "Internal error" });
  }
};

module.exports = handler;
module.exports.isBot = isBot;
