// Luồng chính: tạo thiệp → người nhận mở link → "Chúc lại" tạo thiệp con → dashboard thấy chuỗi lan truyền.
const { test, expect } = require("@playwright/test");
const { uniqueIp, headersFor, humanContext, openPage, createCard, login } = require("./helpers");

function cardId(link) {
  return new URL(link).searchParams.get("c");
}

test("tạo thiệp, mở thiệp, chúc lại và theo dõi lan truyền", async ({ browser, request }) => {
  const suffix = Date.now().toString(36).slice(-4);
  const sender = "Tuấn " + suffix;
  const receiver = "Linh " + suffix;
  const ipA = uniqueIp();
  const ipB = uniqueIp();
  const ipC = uniqueIp();

  // A tạo thiệp gửi B
  const ctxA = await humanContext(browser, ipA);
  const pageA = await ctxA.newPage();
  await openPage(pageA, "/");
  const link1 = await createCard(pageA, { to: receiver, from: sender });
  const c1 = cardId(link1);
  expect(c1).toMatch(/^[a-f0-9]{10}$/);
  expect(link1).toContain("from=" + encodeURIComponent(sender));
  await expect(pageA.locator("#card-preview img.card-preview-img")).toBeVisible();

  // Bấm "Tạo lại thiệp" với cùng thông tin → giữ nguyên mã thiệp
  await pageA.locator("#share-gen-btn").click();
  await expect(pageA.locator("#share-link-text")).toHaveText(link1);

  // A tự xem trước link của mình → không tính là lượt mở
  const preview = await ctxA.newPage();
  await preview.goto(new URL(link1).pathname + new URL(link1).search);
  await preview.waitForTimeout(500);

  // B mở link: lời chúc có tên B, có nút "Chúc lại"
  const ctxB = await humanContext(browser, ipB);
  const pageB = await ctxB.newPage();
  const path1 = new URL(link1).pathname + new URL(link1).search;
  await openPage(pageB, path1);
  await expect(pageB).toHaveTitle(/./);
  await expect(pageB.locator("#reply-btn")).toBeVisible();

  // B bấm "Chúc lại" → panel điền sẵn tên A → tạo thiệp con
  await pageB.locator("#reply-btn").click();
  await expect(pageB.locator("#share-name-input")).toHaveValue(sender);
  await pageB.locator("#share-gen-btn").click();
  await expect(pageB.locator("#share-link-text")).toContainText("/thiep?to=");
  const link2 = (await pageB.locator("#share-link-text").textContent()).trim();
  const c2 = cardId(link2);
  expect(c2).not.toBe(c1);

  // C mở thiệp con (A mở lại cũng được — IP khác người tạo thiệp con)
  const ctxC = await humanContext(browser, ipC);
  const pageC = await ctxC.newPage();
  await openPage(pageC, new URL(link2).pathname + new URL(link2).search);

  // Chờ beacon ghi log xong
  await pageC.waitForTimeout(800);

  // Dashboard: số liệu lan truyền
  const adminIp = uniqueIp();
  await login(request, adminIp);
  const st = await (await request.get("/api/stats?range=1", { headers: headersFor(adminIp) })).json();
  const top = st.spread.top;
  const card1 = top.find((c) => c.id === c1);
  const card2 = top.find((c) => c.id === c2);
  expect(card1, "thiệp gốc có trong bảng").toBeTruthy();
  expect(card2, "thiệp con có trong bảng").toBeTruthy();
  expect(card1.from).toBe(sender);
  expect(card1.to).toBe(receiver);
  expect(card1.openers).toBe(1); // chỉ B, không tính A tự xem trước
  expect(card1.children).toBe(1);
  expect(card2.parent).toBe(c1);
  expect(card2.openers).toBe(1);
  expect(st.spread.kpi.fromReceived).toBeGreaterThanOrEqual(1);

  const chain = st.spread.chains.find((ch) => ch.some((n) => n.id === c2));
  expect(chain, "chuỗi lan truyền chứa thiệp con").toBeTruthy();
  expect(chain.map((n) => n.id).slice(-2)).toEqual([c1, c2]);

  // Giao diện dashboard hiện chuỗi
  const ctxAdmin = await humanContext(browser, adminIp);
  const dash = await ctxAdmin.newPage();
  await dash.goto("/dashboard.html");
  await dash.locator("#login-password").fill("test-pass");
  await dash.locator("#login-form button[type=submit]").click();
  await dash.locator(".range-btn[data-range='1']").click();
  await expect(dash.locator("#spread-chains")).toContainText(receiver);
  await expect(dash.locator("#spread-top-body")).toContainText(sender);
  await expect(dash.locator("#spread-kpis .stat-card")).toHaveCount(7);

  await Promise.all([ctxA.close(), ctxB.close(), ctxC.close(), ctxAdmin.close()]);
});
