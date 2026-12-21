// Build script: copies the static site into dist/, minifying CSS and
// obfuscating the author's own JS. Third-party/vendor canvas engines
// (fireworks.js, scriptWatch.js, assets/js/vendor/*) are copied as-is —
// they're adapted from external demos and obfuscating them risks breaking
// timing-sensitive animation code for no real benefit.
const fs = require("fs");
const crypto = require("crypto");
const path = require("path");
const JavaScriptObfuscator = require("javascript-obfuscator");
const CleanCSS = require("clean-css");
const sharp = require("sharp");
// Không để libvips giữ file đang mở (trên Windows sẽ không ghi đè được ảnh vừa đọc)
sharp.cache(false);

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

const SKIP_TOP_LEVEL = new Set([
  ".git",
  ".vscode",
  ".gitignore",
  "node_modules",
  "dist",
  "scripts",
  "package.json",
  "package-lock.json",
  "README.md",
  "TODO.md",
  "tests",
  "playwright.config.js",
  "test-results",
  "playwright-report",
  ".local-data",
  ".test-data",
  "build.bat",
  "test.bat",
  // Serverless functions live at the project root — Vercel resolves /api
  // independently of `outputDirectory`, so it must NOT be duplicated into dist/.
  "api",
  ".env",
  ".env.local",
  ".env.example",
]);

// Author-written JS files (relative to assets/js/) to obfuscate.
// Everything else under assets/js (fireworks.js, scriptWatch.js, vendor/) is left untouched.
const OBFUSCATE_JS = new Set([
  "avatar-crop.js",
  "banhchung.js",
  "card-gen.js",
  "caudoi.js",
  "celebrate.js",
  "count_down.js",
  "custom.js",
  "dashboard.js",
  "dashboard-chart.js",
  "extras.js",
  "firework-fab.js",
  "micro.js",
  "minigame.js",
  "name-fireworks.js",
  "parallax.js",
  "now-playing.js",
  "personalize.js",
  "playlist.js",
  "script.js",
  "season.js",
  "self.js",
  "sfx.js",
  "share.js",
  "shake.js",
  "snowflake.js",
  "splash-fx.js",
  "tracker.js",
  "wow.js",
  "wishwall.js",
  "xin-xam.js",
]);

const OBFUSCATOR_OPTIONS = {
  compact: true,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  identifierNamesGenerator: "hexadecimal",
  renameGlobals: false,
  stringArray: true,
  stringArrayEncoding: ["base64"],
  stringArrayThreshold: 0.75,
  simplify: true,
  // Cố định seed để cùng mã nguồn → cùng kết quả, mã băm cache của Service Worker
  // chỉ đổi khi nội dung thật sự đổi (không phải mỗi lần build lại).
  seed: 2027,
};

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

function walk(dir, cb) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, cb);
    else cb(full);
  }
}

function obfuscateJs(code) {
  return JavaScriptObfuscator.obfuscate(code, OBFUSCATOR_OPTIONS).getObfuscatedCode();
}

function minifyCss(code) {
  const result = new CleanCSS({}).minify(code);
  if (result.errors.length) {
    throw new Error(`CSS minify failed: ${result.errors.join("\n")}`);
  }
  return result.styles;
}

// Recompress an image in place. Only keeps the result if it's actually
// smaller — some already-optimized images (e.g. bg.jpg) can grow slightly
// when re-encoded, so this is a safe no-op for those.
async function optimizeImage(file) {
  const original = fs.readFileSync(file);
  const meta = await sharp(original).metadata();
  let optimized;
  if (meta.format === "png") {
    optimized = await sharp(original).png({ compressionLevel: 9, palette: true }).toBuffer();
  } else if (meta.format === "jpeg") {
    optimized = await sharp(original).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  } else {
    return { changed: false };
  }
  if (optimized.length < original.length) {
    fs.writeFileSync(file, optimized);
    return { changed: true, before: original.length, after: optimized.length };
  }
  return { changed: false };
}

// Obfuscate inline <script> blocks (no src attribute) in a page's HTML.
function obfuscateInlineScripts(html) {
  return html.replace(
    /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi,
    (whole, attrs, body) => {
      if (/type\s*=\s*["'](?!text\/javascript)[^"']*["']/i.test(attrs)) {
        return whole; // non-JS script blocks (e.g. ld+json) — leave alone
      }
      const trimmed = body.trim();
      if (!trimmed) return whole;
      return `<script${attrs}>${obfuscateJs(trimmed)}</script>`;
    }
  );
}

// Năm Tết sắp tới tại thời điểm build. Tết rơi vào khoảng 21/1–20/2, trang chuyển sang
// đếm năm sau 14 ngày sau Tết, nên từ tháng 3 trở đi coi như đã sang mùa Tết năm sau.
function upcomingTetYear(now = new Date()) {
  return now.getMonth() >= 2 ? now.getFullYear() + 1 : now.getFullYear();
}

function canChiOf(year) {
  const can = ["Canh", "Tân", "Nhâm", "Quý", "Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ"];
  const chi = ["Thân", "Dậu", "Tuất", "Hợi", "Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi"];
  return `${can[year % 10]} ${chi[year % 12]}`;
}

// Thay năm/Can Chi ghi cứng (2027 / Đinh Mùi) trong meta, tiêu đề, manifest bằng năm hiện tại.
// Ảnh xem trước khi chia sẻ link đọc thẳng HTML tĩnh nên không thể dựa vào JavaScript.
function stampYear() {
  const year = upcomingTetYear();
  const canChi = canChiOf(year);
  for (const file of ["index.html", "firework.html", "manifest.json"]) {
    const full = path.join(DIST, file);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, "utf8").replace(/\b2027\b/g, String(year)).replace(/Đinh Mùi/g, canChi);
    fs.writeFileSync(full, text);
  }
  return `${canChi} ${year}`;
}

// Ảnh trang trí đổi sang WebP (nhẹ hơn, tải nhanh hơn trên 4G). Không đổi ảnh chia sẻ
// mạng xã hội (happy-new-year.jpg), icon PWA, favicon logo và mã QR lì xì.
const WEBP_IMAGES = ["bg.jpg", "den_long.png", "dragon.png", "hoa_mai.png", "hoa_dao.png", "tet_xum_vay.png", "avatar.jpg"];

async function convertImagesToWebp() {
  const imgDir = path.join(DIST, "assets", "img");
  const renamed = [];
  let before = 0;
  let after = 0;
  for (const file of WEBP_IMAGES) {
    const src = path.join(imgDir, file);
    if (!fs.existsSync(src)) continue;
    const size = fs.statSync(src).size;
    const buf = await sharp(fs.readFileSync(src)).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toBuffer();
    if (buf.length >= size) continue; // WebP không nhỏ hơn thì giữ ảnh gốc
    const webpName = file.replace(/\.(png|jpe?g)$/i, ".webp");
    fs.writeFileSync(path.join(imgDir, webpName), buf);
    renamed.push([file, webpName]);
    before += size;
    after += buf.length;
  }
  if (!renamed.length) return "no change";

  // Đổi đường dẫn "img/<tên>" trong HTML/CSS/JS. Chạy trước bước obfuscate để chuỗi còn đọc được.
  const textFiles = ["index.html", "firework.html", "dashboard.html"].map((f) => path.join(DIST, f));
  walk(path.join(DIST, "assets", "css"), (f) => f.endsWith(".css") && textFiles.push(f));
  walk(path.join(DIST, "assets", "js"), (f) => f.endsWith(".js") && !f.includes(`${path.sep}vendor${path.sep}`) && textFiles.push(f));
  for (const file of textFiles) {
    if (!fs.existsSync(file)) continue;
    let text = fs.readFileSync(file, "utf8");
    const original = text;
    for (const [from, to] of renamed) text = text.split(`img/${from}`).join(`img/${to}`);
    if (text !== original) fs.writeFileSync(file, text);
  }
  return `${renamed.length} image(s) -> WebP (${(before / 1024).toFixed(0)}KB -> ${(after / 1024).toFixed(0)}KB)`;
}

// dist/sw.js: sinh lại danh sách precache (mọi CSS/JS) và CACHE_VERSION = mã băm nội dung
// toàn bộ trang + assets. Đổi bất kỳ file nào → phiên bản mới → người dùng cũ nhận bản mới.
function stampServiceWorker() {
  const swPath = path.join(DIST, "sw.js");
  if (!fs.existsSync(swPath)) return "no sw.js";
  const toUrl = (file) => "/" + path.relative(DIST, file).replace(/\\/g, "/");

  const precache = ["/", "/index.html", "/firework.html", "/manifest.json"];
  walk(path.join(DIST, "assets", "css"), (f) => f.endsWith(".css") && precache.push(toUrl(f)));
  walk(path.join(DIST, "assets", "js"), (f) => f.endsWith(".js") && precache.push(toUrl(f)));
  for (const icon of ["icon-192.png", "icon-512.png"]) {
    if (fs.existsSync(path.join(DIST, "assets", "img", icon))) precache.push(`/assets/img/${icon}`);
  }

  const hash = crypto.createHash("sha256");
  const hashed = [];
  for (const f of ["index.html", "firework.html", "manifest.json"]) hashed.push(path.join(DIST, f));
  walk(path.join(DIST, "assets"), (f) => hashed.push(f));
  hashed.sort();
  for (const f of hashed) {
    if (!fs.existsSync(f)) continue;
    hash.update(path.relative(DIST, f).replace(/\\/g, "/"));
    hash.update(fs.readFileSync(f));
  }
  const version = "b-" + hash.digest("hex").slice(0, 12);

  let sw = fs.readFileSync(swPath, "utf8");
  const before = sw;
  sw = sw.replace(/const CACHE_VERSION = "[^"]*";/, `const CACHE_VERSION = "${version}";`);
  sw = sw.replace(/const PRECACHE_URLS = \[[\s\S]*?\];/, `const PRECACHE_URLS = ${JSON.stringify(precache, null, 2)};`);
  if (sw === before || !sw.includes(version)) throw new Error("sw.js: không tìm thấy CACHE_VERSION / PRECACHE_URLS để thay");
  fs.writeFileSync(swPath, sw);
  return `${version}, ${precache.length} URL precache`;
}

async function main() {
  console.log("Building dist/ ...");
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  for (const entry of fs.readdirSync(ROOT)) {
    if (SKIP_TOP_LEVEL.has(entry)) continue;
    copyRecursive(path.join(ROOT, entry), path.join(DIST, entry));
  }

  console.log(`WebP: ${await convertImagesToWebp()}`);

  let cssCount = 0;
  walk(path.join(DIST, "assets", "css"), (file) => {
    if (file.endsWith(".css")) {
      fs.writeFileSync(file, minifyCss(fs.readFileSync(file, "utf8")));
      cssCount++;
    }
  });

  let jsCount = 0;
  walk(path.join(DIST, "assets", "js"), (file) => {
    const rel = path.relative(path.join(DIST, "assets", "js"), file).replace(/\\/g, "/");
    if (file.endsWith(".js") && OBFUSCATE_JS.has(rel)) {
      fs.writeFileSync(file, obfuscateJs(fs.readFileSync(file, "utf8")));
      jsCount++;
    }
  });

  console.log(`Year stamped: ${stampYear()}`);

  let htmlCount = 0;
  for (const htmlFile of ["index.html", "firework.html"]) {
    const full = path.join(DIST, htmlFile);
    if (fs.existsSync(full)) {
      fs.writeFileSync(full, obfuscateInlineScripts(fs.readFileSync(full, "utf8")));
      htmlCount++;
    }
  }

  let imgChanged = 0;
  let imgBefore = 0;
  let imgAfter = 0;
  const imageFiles = [];
  walk(path.join(DIST, "assets", "img"), (file) => {
    if (/\.(png|jpe?g)$/i.test(file)) imageFiles.push(file);
  });
  for (const file of imageFiles) {
    const result = await optimizeImage(file);
    if (result.changed) {
      imgChanged++;
      imgBefore += result.before;
      imgAfter += result.after;
    }
  }

  console.log(`Service Worker: ${stampServiceWorker()}`);
  console.log(`Done: ${cssCount} CSS file(s) minified, ${jsCount} JS file(s) obfuscated, ${htmlCount} HTML file(s) had inline scripts obfuscated.`);
  console.log(
    `Images: ${imgChanged}/${imageFiles.length} file(s) recompressed` +
      (imgChanged ? ` (${(imgBefore / 1024).toFixed(0)}KB -> ${(imgAfter / 1024).toFixed(0)}KB).` : ".")
  );
  console.log("Output -> dist/");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
