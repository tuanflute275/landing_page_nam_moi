// Thiệp ảnh / story 9:16 / video tải về.
const { test, expect } = require("@playwright/test");
const { uniqueIp, humanContext, openPage, createCard } = require("./helpers");

async function previewSize(page) {
  const img = page.locator("#card-preview img.card-preview-img");
  await expect(img).toBeVisible();
  await page.waitForFunction(() => {
    const el = document.querySelector("#card-preview img.card-preview-img");
    return el && el.complete && el.naturalWidth > 0;
  });
  return img.evaluate((el) => [el.naturalWidth, el.naturalHeight]);
}

test("khổ thiệp 800×1120 và khổ story 1080×1920, tải ảnh đúng tên", async ({ browser }) => {
  const ctx = await humanContext(browser, uniqueIp(), { acceptDownloads: true });
  const page = await ctx.newPage();
  await openPage(page, "/");
  await createCard(page, { to: "Minh", from: "Lan" });
  expect(await previewSize(page)).toEqual([800, 1120]);
  // Thiệp phải vẽ bằng đúng font (không phải font dự phòng thiếu dấu tiếng Việt)
  expect(await page.evaluate(() => document.fonts.check("700 80px 'Dancing Script'") && document.fonts.check("600 30px 'Lora'"))).toBe(true);

  await page.locator(".card-format[data-format='story']").click();
  await expect(page.locator("#card-preview")).toHaveClass(/is-story/);
  await expect.poll(() => previewSize(page)).toEqual([1080, 1920]);

  const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#card-download-btn").click()]);
  expect(download.suggestedFilename()).toBe("thiep-tet-Minh-story.jpg");

  // Máy tính (không cảm ứng) thì không hiện nút "Gửi ảnh"
  await expect(page.locator("#card-share-img-btn")).toBeHidden();
  await ctx.close();
});

test("quay video thiệp và tải về", async ({ browser }) => {
  test.setTimeout(90_000);
  const ctx = await humanContext(browser, uniqueIp(), { acceptDownloads: true });
  const page = await ctx.newPage();
  await openPage(page, "/");
  await createCard(page, { to: "Hà" });
  await previewSize(page);
  const videoBtn = page.locator("#card-video-btn");
  await expect(videoBtn).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), videoBtn.click()]);
  expect(download.suggestedFilename()).toMatch(/^thiep-tet-Hà\.(webm|mp4)$/);
  const file = await download.path();
  expect(require("fs").statSync(file).size).toBeGreaterThan(50_000);
  await expect(videoBtn).toHaveText(/Tải video/);
  await ctx.close();
});
