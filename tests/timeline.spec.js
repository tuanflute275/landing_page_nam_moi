// Các mốc thời gian quanh Tết 2027 (Mùng 1 = 06/02/2027), giờ Việt Nam.
// Giả lập đồng hồ trình duyệt để xem trang tự đổi chế độ đúng lúc.
const { test, expect } = require("@playwright/test");

test.use({ reducedMotion: "reduce", serviceWorkers: "block" });

const at = (iso) => new Date(iso + "+07:00");

async function openAt(page, iso) {
  await page.clock.setFixedTime(at(iso));
  await page.goto("/");
  await page.waitForFunction(() => typeof window.__tetTarget === "number" && !!window.__canChi);
}

test("trước Tết: đếm ngược tới 06/02/2027, chưa vào chế độ Tết", async ({ page }) => {
  await openAt(page, "2026-12-21T10:00:00");
  const info = await page.evaluate(() => ({ target: window.__tetTarget, year: window.__tetYear, canChi: window.__canChi }));
  expect(new Date(info.target).toISOString()).toBe(at("2027-02-06T00:00:00").toISOString());
  expect(info.year).toBe(2027);
  expect(info.canChi).toBe("Đinh Mùi");
  await expect(page.locator("body")).not.toHaveClass(/tet-mode/);
  await expect(page.locator("#tet-banner")).toHaveCount(0);
});

test("23 tháng Chạp: hiện dải Tiễn Ông Công Ông Táo", async ({ page }) => {
  await openAt(page, "2026-12-21T10:00:00");
  const ymd = await page.evaluate(() => Lunar.fromYmd(2026, 12, 23).getSolar().toYmd());
  await openAt(page, ymd + "T10:00:00");
  await expect(page.locator("#tet-ribbon")).toContainText("Ông Táo");
});

test("Tất niên (05/02/2027): hiện dải Tất niên", async ({ page }) => {
  await openAt(page, "2027-02-05T10:00:00");
  await expect(page.locator("#tet-ribbon")).toContainText("Tất niên");
  await expect(page.locator("body")).not.toHaveClass(/tet-mode/);
});

test("Giao thừa: đếm về 0 thì bắn pháo hoa + banner, rồi chuyển sang Mùng Một", async ({ page }) => {
  await page.clock.install({ time: at("2027-02-05T23:59:57") });
  await page.goto("/");
  await page.waitForFunction(() => typeof window.__tetTarget === "number");
  expect(await page.evaluate(() => !!window.__newYearArrived)).toBe(false);

  await page.clock.runFor(5000);
  await expect.poll(() => page.evaluate(() => !!window.__newYearArrived)).toBe(true);
  await expect(page.locator("#newyear-banner")).toContainText("2027");

  // season.js vẽ lại 1,5 giây sau giao thừa
  await page.clock.runFor(2000);
  await expect(page.locator("body")).toHaveClass(/tet-mode/);
  await expect(page.locator("#tet-banner")).toContainText("Mùng Một Tết Đinh Mùi");
});

test("Mùng 1, Mùng 3, ngày 14: banner đúng ngày", async ({ page }) => {
  await openAt(page, "2027-02-06T10:00:00");
  await expect(page.locator("#tet-banner")).toContainText("Mùng Một Tết Đinh Mùi");
  await expect(page.locator("#tet-banner")).toContainText("Tết Cha");

  await openAt(page, "2027-02-08T10:00:00");
  await expect(page.locator("#tet-banner")).toContainText("Mùng Ba");
  await expect(page.locator("#tet-banner")).toContainText("Tết Thầy");

  await openAt(page, "2027-02-19T10:00:00");
  await expect(page.locator("#tet-banner")).toContainText("Ngày 14 tháng Giêng");
});

test("Sau 14 ngày: thôi chế độ Tết, đếm ngược sang Tết 2028 (Mậu Thân)", async ({ page }) => {
  await openAt(page, "2027-02-21T10:00:00");
  await expect(page.locator("body")).not.toHaveClass(/tet-mode/);
  const info = await page.evaluate(() => ({ target: window.__tetTarget, year: window.__tetYear, canChi: window.__canChi }));
  expect(info.year).toBe(2028);
  expect(new Date(info.target).toISOString()).toBe(at("2028-01-26T00:00:00").toISOString());
  expect(info.canChi).toBe("Mậu Thân");
});
