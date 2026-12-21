// Bộ test tự động: npm test  (lần đầu cần: npx playwright install chromium)
// Chạy trên máy chủ thử scripts/dev-server.js với SQLite cục bộ (.test-data/), không đụng Turso thật.
const { defineConfig, devices } = require("@playwright/test");

const PORT = 4173;

module.exports = defineConfig({
  testDir: "tests",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // Các test dùng chung một DB và bộ đếm giới hạn tần suất → chạy tuần tự cho dễ đoán
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    timezoneId: "Asia/Ho_Chi_Minh",
    locale: "vi-VN",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node scripts/dev-server.js",
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      PORT: String(PORT),
      TURSO_DATABASE_URL: "file:.test-data/test.db",
      TURSO_AUTH_TOKEN: "",
      RESET_DB: "1",
      DASHBOARD_USER: "admin",
      DASHBOARD_PASS: "test-pass",
      DASHBOARD_SESSION_SECRET: "test-secret-for-playwright",
      IS_UAT: "false",
      VERCEL_ENV: "preview",
    },
  },
});
