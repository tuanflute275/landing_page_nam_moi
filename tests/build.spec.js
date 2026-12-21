// Bản build (dist/): Service Worker có mã phiên bản theo nội dung và precache đủ file.
const { test, expect } = require("@playwright/test");
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

test("build sinh sw.js với CACHE_VERSION theo nội dung, precache trỏ đúng file", async () => {
  test.setTimeout(300_000);
  execSync("npm run build", { cwd: ROOT, stdio: "pipe" });
  const sw = fs.readFileSync(path.join(ROOT, "dist", "sw.js"), "utf8");
  const version = /const CACHE_VERSION = "([^"]+)";/.exec(sw)[1];
  expect(version).toMatch(/^b-[a-f0-9]{12}$/);

  const list = JSON.parse(/const PRECACHE_URLS = (\[[\s\S]*?\]);/.exec(sw)[1]);
  expect(list).toContain("/assets/js/share.js");
  expect(list).toContain("/assets/js/playlist.js");
  expect(list).toContain("/assets/js/vendor/lunar.min.js");
  for (const url of list) {
    if (url === "/") continue;
    expect(fs.existsSync(path.join(ROOT, "dist", url)), url).toBe(true);
  }

  // Không làm lộ mã server / file test vào bản deploy tĩnh
  for (const f of ["api", "tests", "scripts", "playwright.config.js", ".env"]) {
    expect(fs.existsSync(path.join(ROOT, "dist", f)), f).toBe(false);
  }
});
