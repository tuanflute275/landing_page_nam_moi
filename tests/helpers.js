// Tiện ích dùng chung cho các bài test.
const { expect } = require("@playwright/test");
const REAL_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

let ipSeq = Math.floor(Math.random() * 200);
// Mỗi bài test một IP giả riêng (qua X-Forwarded-For) để giới hạn tần suất không ảnh hưởng nhau
function uniqueIp() {
  ipSeq += 1;
  return `198.51.${Math.floor(ipSeq / 250) % 250}.${(ipSeq % 250) + 1}`;
}

function headersFor(ip) {
  return { "x-forwarded-for": ip, "user-agent": REAL_UA };
}

// Trình duyệt giống người thật: UA thường, navigator.webdriver = false (tracker.js mới ghi log)
async function humanContext(browser, ip, extra = {}) {
  const context = await browser.newContext({
    userAgent: REAL_UA,
    timezoneId: "Asia/Ho_Chi_Minh",
    locale: "vi-VN",
    // Bỏ hiệu ứng mở cổng 3,7 giây của màn chào; chặn Service Worker để test luôn lấy file mới
    reducedMotion: "reduce",
    serviceWorkers: "block",
    ...extra,
  });
  // IP giả chỉ gắn cho request tới máy chủ thử. Gắn cho mọi request (extraHTTPHeaders) sẽ làm
  // Google Fonts lỗi CORS → thiệp vẽ bằng font dự phòng, không giống thật.
  await context.route(
    (url) => url.hostname === "localhost",
    (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } })
  );
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
  });
  return context;
}

// Mở trang, bấm "Mở Thiệp" ở màn chào
async function openPage(page, url) {
  await page.goto(url);
  await page.locator("#splash-open-btn").click();
  await page.locator("#splash-screen.splash-hide").waitFor({ state: "attached" });
}

// Tạo thiệp qua panel "Tạo thiệp chúc Tết", trả về link thiệp
async function createCard(page, { to, from }) {
  await page.evaluate(() => window.openSharePanel());
  await page.locator("#share-name-input").fill(to);
  if (from) await page.locator("#share-from-input").fill(from);
  await page.locator("#share-gen-btn").click();
  const link = page.locator("#share-link-text");
  await expect(link).toContainText("/thiep?to=");
  return (await link.textContent()).trim();
}

async function login(request, ip) {
  const res = await request.post("/api/auth/login", {
    headers: headersFor(ip),
    data: { username: "admin", password: "test-pass" },
  });
  if (res.status() !== 200) throw new Error("login failed: " + res.status());
  return res;
}

// Ảnh PNG 2×2 hợp lệ
const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==";

module.exports = { REAL_UA, uniqueIp, headersFor, humanContext, openPage, createCard, login, TINY_PNG };
