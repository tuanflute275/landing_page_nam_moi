// Máy chủ chạy thử ở máy: phục vụ trang tĩnh + chạy các hàm trong api/ giống Vercel
// (req.query, req.body, res.status().json()...) và rewrite /thiep → api/thiep.js như vercel.json.
// Dùng cho dev và cho bộ test Playwright (tests/).
//
//   node scripts/dev-server.js                 # phục vụ mã nguồn, cổng 3000
//   PORT=4173 SERVE_DIR=dist node scripts/dev-server.js   # phục vụ bản build
//
// Không có TURSO_DATABASE_URL thì dùng SQLite file cục bộ .local-data/dev.db.
// RESET_DB=1 → xoá file DB cục bộ lúc khởi động (bộ test dùng để bắt đầu sạch).
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

// Đọc .env (nếu có) mà không ghi đè biến đã đặt sẵn
const envFile = path.join(ROOT, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

if (!process.env.TURSO_DATABASE_URL) {
  const dbFile = path.join(ROOT, ".local-data", "dev.db");
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  process.env.TURSO_DATABASE_URL = "file:" + dbFile.replace(/\\/g, "/");
}
if (process.env.TURSO_DATABASE_URL.startsWith("file:")) {
  const file = path.resolve(ROOT, process.env.TURSO_DATABASE_URL.slice(5));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (process.env.RESET_DB === "1") {
    for (const f of [file, file + "-wal", file + "-shm"]) fs.rmSync(f, { force: true });
  }
  process.env.TURSO_DATABASE_URL = "file:" + file.replace(/\\/g, "/");
}
process.env.VERCEL_ENV = process.env.VERCEL_ENV || "development";

const PORT = Number(process.env.PORT || 3000);
const STATIC_ROOT = path.resolve(ROOT, process.env.SERVE_DIR || ".");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

const REWRITES = { "/thiep": "/api/thiep" };

function withVercelHelpers(req, res, url) {
  const query = {};
  for (const [k, v] of url.searchParams) {
    if (k in query) query[k] = [].concat(query[k], v);
    else query[k] = v;
  }
  req.query = query;
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (obj) => {
    if (!res.getHeader("Content-Type")) res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(obj));
    return res;
  };
  res.send = (body) => {
    if (Buffer.isBuffer(body)) res.end(body);
    else if (typeof body === "object" && body !== null) res.json(body);
    else {
      if (!res.getHeader("Content-Type")) res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(String(body));
    }
    return res;
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > 4.5 * 1024 * 1024) {
        reject(Object.assign(new Error("Body too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function handleApi(req, res, pathname, url) {
  // Chỉ cho gọi hàm thật trong api/, không cho file bắt đầu bằng "_" (thư viện dùng chung)
  const rel = pathname.replace(/^\/api\//, "").replace(/\/$/, "");
  if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/i.test(rel)) return false;
  const file = path.join(ROOT, "api", rel + ".js");
  if (!fs.existsSync(file)) return false;

  withVercelHelpers(req, res, url);
  const raw = await readBody(req);
  const type = String(req.headers["content-type"] || "");
  if (raw.length && type.includes("application/json")) {
    try {
      req.body = JSON.parse(raw.toString("utf8"));
    } catch {
      res.status(400).json({ error: "Invalid JSON" });
      return true;
    }
  } else {
    req.body = raw.length ? raw.toString("utf8") : undefined;
  }

  const handler = require(file);
  await handler(req, res);
  return true;
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.resolve(STATIC_ROOT, "." + rel);
  if (!file.startsWith(STATIC_ROOT + path.sep) && file !== STATIC_ROOT) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  // Không phục vụ mã server / bí mật khi chạy từ mã nguồn
  const top = path.relative(STATIC_ROOT, file).split(path.sep)[0];
  if (["api", "node_modules", ".env", ".git", "scripts", "tests", ".local-data", ".test-data"].includes(top)) {
    res.writeHead(404).end("Not found");
    return;
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Content-Length": st.size,
      "Cache-Control": "no-cache",
    });
    if (req.method === "HEAD") res.end();
    else fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  let pathname = url.pathname;
  if (REWRITES[pathname]) pathname = REWRITES[pathname];
  try {
    if (pathname.startsWith("/api/")) {
      if (await handleApi(req, res, pathname, url)) return;
      res.writeHead(404, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Not found" }));
      return;
    }
    serveStatic(req, res, pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.writeHead(err.status || 500, { "Content-Type": "application/json" });
    }
    res.end(JSON.stringify({ error: err.message || "Internal error" }));
  }
});

server.listen(PORT, () => {
  console.log(`Dev server: http://localhost:${PORT}  (static: ${path.relative(ROOT, STATIC_ROOT) || "."}, db: ${process.env.TURSO_DATABASE_URL})`);
});
