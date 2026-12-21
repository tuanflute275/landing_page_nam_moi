// API: ghi log, giới hạn tần suất, ảnh đại diện, đăng nhập dashboard, ảnh xem trước, trang /thiep.
const { test, expect } = require("@playwright/test");
const sharp = require("sharp");
const { uniqueIp, headersFor, login, TINY_PNG } = require("./helpers");

test.describe("/api/log", () => {
  test("nhận sự kiện hợp lệ, từ chối loại lạ và meta quá lớn", async ({ request }) => {
    const h = headersFor(uniqueIp());
    expect((await request.post("/api/log", { headers: h, data: { type: "visit", path: "/" } })).status()).toBe(204);
    expect((await request.post("/api/log", { headers: h, data: { type: "hack" } })).status()).toBe(400);
    const big = { blob: "x".repeat(2000) };
    expect((await request.post("/api/log", { headers: h, data: { type: "interaction", event: "x", meta: big } })).status()).toBe(413);
  });

  test("chặn khi một IP gửi quá 120 sự kiện / 10 phút", async ({ request }) => {
    const h = headersFor(uniqueIp());
    for (let i = 0; i < 120; i++) {
      const r = await request.post("/api/log", { headers: h, data: { type: "interaction", event: "spam" } });
      expect(r.status(), `request #${i + 1}`).toBe(204);
    }
    const blocked = await request.post("/api/log", { headers: h, data: { type: "interaction", event: "spam" } });
    expect(blocked.status()).toBe(429);
    expect(Number(blocked.headers()["retry-after"])).toBeGreaterThan(0);

    // IP khác không bị ảnh hưởng
    const other = await request.post("/api/log", { headers: headersFor(uniqueIp()), data: { type: "visit" } });
    expect(other.status()).toBe(204);
  });

  test("bot / trình duyệt tự động không được ghi", async ({ request }) => {
    const r = await request.post("/api/log", {
      headers: { "x-forwarded-for": uniqueIp(), "user-agent": "facebookexternalhit/1.1" },
      data: { type: "visit" },
    });
    expect(r.status()).toBe(204);
  });

  test("ghi thiệp: mã thiệp phải đúng định dạng", async ({ request }) => {
    const h = headersFor(uniqueIp());
    expect((await request.post("/api/log", { headers: h, data: { type: "card", card: "abc" } })).status()).toBe(400);
    expect((await request.post("/api/log", { headers: h, data: { type: "card", card: "a1b2c3d4e5", to: "Minh" } })).status()).toBe(204);
  });
});

test.describe("/api/avatar", () => {
  test("lưu ảnh hợp lệ, trả lại JPEG đã chuẩn hoá 200×200", async ({ request }) => {
    const h = headersFor(uniqueIp());
    const up = await request.post("/api/avatar", { headers: h, data: { data: TINY_PNG } });
    expect(up.status()).toBe(200);
    const { id } = await up.json();
    expect(id).toMatch(/^[a-f0-9]{12}$/);

    const img = await request.get(`/api/avatar?id=${id}`);
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toBe("image/jpeg");
    const meta = await sharp(await img.body()).metadata();
    expect([meta.width, meta.height]).toEqual([200, 200]);
  });

  test("từ chối dữ liệu không phải ảnh và ảnh quá lớn", async ({ request }) => {
    const h = headersFor(uniqueIp());
    const fake = "data:image/png;base64," + Buffer.from("not really an image").toString("base64");
    expect((await request.post("/api/avatar", { headers: h, data: { data: fake } })).status()).toBe(400);
    expect((await request.post("/api/avatar", { headers: h, data: { data: "data:text/html;base64,PGI+" } })).status()).toBe(400);
    const huge = "data:image/jpeg;base64," + "A".repeat(70000);
    expect((await request.post("/api/avatar", { headers: h, data: { data: huge } })).status()).toBe(413);
  });

  test("mỗi IP tối đa 10 ảnh / giờ", async ({ request }) => {
    const h = headersFor(uniqueIp());
    for (let i = 0; i < 10; i++) {
      expect((await request.post("/api/avatar", { headers: h, data: { data: TINY_PNG } })).status()).toBe(200);
    }
    const blocked = await request.post("/api/avatar", { headers: h, data: { data: TINY_PNG } });
    expect(blocked.status()).toBe(429);
    expect((await blocked.json()).error).toContain("đợi");
  });
});

test.describe("Đăng nhập dashboard", () => {
  test("API thống kê cần đăng nhập", async ({ request }) => {
    expect((await request.get("/api/stats")).status()).toBe(401);
  });

  test("sai mật khẩu 10 lần thì bị khoá tạm", async ({ request }) => {
    const h = headersFor(uniqueIp());
    for (let i = 0; i < 10; i++) {
      const r = await request.post("/api/auth/login", { headers: h, data: { username: "admin", password: "sai" } });
      expect(r.status()).toBe(401);
    }
    const blocked = await request.post("/api/auth/login", { headers: h, data: { username: "admin", password: "test-pass" } });
    expect(blocked.status()).toBe(429);
  });

  test("đăng nhập đúng thì xem được thống kê, có mục lan truyền", async ({ request }) => {
    const ip = uniqueIp();
    await login(request, ip);
    const st = await request.get("/api/stats?range=7", { headers: headersFor(ip) });
    expect(st.status()).toBe(200);
    const json = await st.json();
    expect(json.spread).toBeTruthy();
    expect(json.spread.kpi).toHaveProperty("viral");
  });
});

test.describe("Ảnh xem trước & trang /thiep", () => {
  test("/api/og trả JPEG 1200×630, cache lâu", async ({ request }) => {
    const r = await request.get("/api/og?to=" + encodeURIComponent("Nguyễn Thị Hằng") + "&from=" + encodeURIComponent("Đức") + "&rel=family");
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toBe("image/jpeg");
    expect(r.headers()["cache-control"]).toContain("s-maxage");
    const meta = await sharp(await r.body()).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([1200, 630, "jpeg"]);
  });

  test("/api/og vẫn chạy khi tên có emoji, avatar không tồn tại", async ({ request }) => {
    const r = await request.get("/api/og?to=" + encodeURIComponent("Mẹ ❤️") + "&avatar=000000000000");
    expect(r.status()).toBe(200);
  });

  test("/thiep thay thẻ meta theo người nhận và escape HTML", async ({ request }) => {
    const r = await request.get("/thiep?to=" + encodeURIComponent('Linh"><script>x</script>') + "&from=Tu%E1%BA%A5n&msg=bi-mat&c=0a1b2c3d4e");
    expect(r.status()).toBe(200);
    const html = await r.text();
    expect(html).toContain('<meta property="og:title" content="🧧 Thiệp chúc Tết');
    expect(html).toContain("gửi Linh&quot;&gt;&lt;script&gt;");
    expect(html).not.toContain("<script>x</script>");
    expect(html).toMatch(/<meta property="og:image" content="http:\/\/localhost:\d+\/api\/og\?to=/);
    expect(html).toContain('content="noindex, nofollow"');
    // Lời nhắn bí mật (msg) không được lộ ra ảnh / mô tả xem trước
    for (const key of ["og:title", "og:description", "og:image", "twitter:description"]) {
      const tag = html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`));
      expect(tag, key).toBeTruthy();
      expect(tag[1], key).not.toContain("bi-mat");
    }
    // Vẫn là trang thiệp đầy đủ
    expect(html).toContain('id="splash-screen"');
  });

  test("/thiep thiếu tên người nhận thì về trang chủ", async ({ request }) => {
    const r = await request.get("/thiep?from=Tuan", { maxRedirects: 0 });
    expect(r.status()).toBe(302);
    expect(r.headers()["location"]).toBe("/?from=Tuan");
  });
});
