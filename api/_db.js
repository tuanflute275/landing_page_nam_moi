// Shared Turso (libSQL) client + log storage helpers used by the
// logging/dashboard API routes. One connection is reused across
// invocations within the same serverless instance.
const { createClient } = require("@libsql/client");

let client;
function getClient() {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL;
    const authToken = process.env.TURSO_AUTH_TOKEN;
    if (!url) throw new Error("Missing TURSO_DATABASE_URL env var");
    client = createClient({ url, authToken });
  }
  return client;
}

let schemaReady = false;
async function ensureSchema() {
  if (schemaReady) return;
  const db = getClient();
  await db.execute(`
    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      event TEXT,
      name TEXT,
      path TEXT,
      ip TEXT,
      user_agent TEXT,
      referrer TEXT,
      meta TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_logs_type_id ON logs (type, id)`);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS avatars (
      id TEXT PRIMARY KEY,
      mime TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS wishes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      message TEXT NOT NULL,
      ip TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_wishes_ip_time ON wishes (ip, created_at)`);
  schemaReady = true;
}

async function insertLog(entry) {
  await ensureSchema();
  const db = getClient();
  await db.execute({
    sql: `INSERT INTO logs (type, event, name, path, ip, user_agent, referrer, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      entry.type,
      entry.event || null,
      entry.name || null,
      entry.path || null,
      entry.ip || null,
      entry.userAgent || null,
      entry.referrer || null,
      entry.meta ? JSON.stringify(entry.meta) : null,
    ],
  });
}

async function queryLogs({ type, page = 1, pageSize = 50 }) {
  await ensureSchema();
  const db = getClient();
  const offset = (page - 1) * pageSize;
  const whereClause = type ? "WHERE type = ?" : "";
  const args = type ? [type] : [];

  const rowsResult = await db.execute({
    sql: `SELECT id, type, event, name, path, ip, user_agent, referrer, meta, created_at FROM logs ${whereClause} ORDER BY id DESC LIMIT ? OFFSET ?`,
    args: [...args, pageSize, offset],
  });
  const countResult = await db.execute({
    sql: `SELECT COUNT(*) as count FROM logs ${whereClause}`,
    args,
  });

  return { rows: rowsResult.rows, total: Number(countResult.rows[0].count) };
}

// Toàn bộ log (tối đa `limit` dòng, mới nhất trước) để xuất CSV
async function queryAllLogs({ type, limit = 10000 }) {
  await ensureSchema();
  const db = getClient();
  const whereClause = type ? "WHERE type = ?" : "";
  const args = type ? [type] : [];
  const result = await db.execute({
    sql: `SELECT id, type, event, name, path, ip, user_agent, referrer, created_at FROM logs ${whereClause} ORDER BY id DESC LIMIT ?`,
    args: [...args, limit],
  });
  return result.rows;
}

// Xoá log theo danh sách id (tối đa 500 id mỗi lần)
async function deleteLogsByIds(ids) {
  await ensureSchema();
  const clean = ids.filter((n) => Number.isInteger(n) && n > 0).slice(0, 500);
  if (!clean.length) return 0;
  const db = getClient();
  const result = await db.execute({
    sql: `DELETE FROM logs WHERE id IN (${clean.map(() => "?").join(",")})`,
    args: clean,
  });
  return result.rowsAffected;
}

// Xoá toàn bộ log, hoặc toàn bộ một loại (visit / personalize_open / interaction)
async function deleteAllLogs(type) {
  await ensureSchema();
  const db = getClient();
  const result = type
    ? await db.execute({ sql: `DELETE FROM logs WHERE type = ?`, args: [type] })
    : await db.execute(`DELETE FROM logs`);
  return result.rowsAffected;
}

// Thống kê chi tiết cho dashboard. rangeDays: 1 = hôm nay (giờ VN), 7, 30.
// excludeIp: bỏ lượt của chính người xem dashboard. host: tên miền trang để nhận ra lượt chuyển trang nội bộ.
async function detailedStats({ rangeDays = 7, excludeIp = null, host = "" }) {
  await ensureSchema();
  const db = getClient();
  const range =
    rangeDays === 1
      ? { sql: `date(created_at, '+7 hours') = date('now', '+7 hours')`, args: [] }
      : { sql: `created_at >= datetime('now', ?)`, args: [`-${rangeDays} days`] };
  const me = excludeIp ? { sql: ` AND (ip IS NULL OR ip != ?)`, args: [excludeIp] } : { sql: "", args: [] };
  const where = (extra) => ({ sql: `WHERE ${range.sql}${me.sql}${extra ? " AND " + extra : ""}`, args: [...range.args, ...me.args] });

  const w0 = where();
  const kpi = await db.execute({
    sql: `SELECT
        SUM(type = 'visit') AS visits,
        COUNT(DISTINCT CASE WHEN type = 'visit' THEN ip END) AS visitors,
        SUM(type = 'personalize_open') AS opens,
        COUNT(DISTINCT CASE WHEN type = 'personalize_open' THEN name END) AS recipients,
        SUM(type = 'interaction' AND event = 'share_generate_link') AS cards,
        SUM(type = 'interaction' AND event = 'reply_open') AS replies,
        SUM(type = 'interaction' AND event = 'secret_open') AS secrets
      FROM logs ${w0.sql}`,
    args: w0.args,
  });
  const wishes = await db.execute({ sql: `SELECT COUNT(*) AS count FROM wishes ${w0.sql}`, args: w0.args });

  const daily = await db.execute({
    sql: `SELECT date(created_at, '+7 hours') AS day, COUNT(DISTINCT ip) AS count FROM logs
          WHERE type = 'visit' AND created_at >= datetime('now', '-31 days')${me.sql}
          GROUP BY day ORDER BY day`,
    args: [...me.args],
  });

  const wf = where("type = 'interaction' AND event IS NOT NULL");
  const features = await db.execute({
    sql: `SELECT event AS label, COUNT(*) AS count FROM logs ${wf.sql} GROUP BY event ORDER BY count DESC LIMIT 12`,
    args: wf.args,
  });

  const wv = where("type = 'visit'");
  const devices = await db.execute({
    sql: `SELECT CASE
          WHEN user_agent LIKE '%Zalo%' THEN 'Trong app Zalo'
          WHEN user_agent LIKE '%FBAN%' OR user_agent LIKE '%FBAV%' OR user_agent LIKE '%FB_IAB%' THEN 'Trong app Facebook / Messenger'
          WHEN user_agent LIKE '%iPhone%' OR user_agent LIKE '%iPad%' THEN 'iPhone / iPad'
          WHEN user_agent LIKE '%Android%' THEN 'Điện thoại Android'
          WHEN user_agent LIKE '%Windows%' THEN 'Máy tính Windows'
          WHEN user_agent LIKE '%Macintosh%' THEN 'Máy Mac'
          ELSE 'Khác' END AS label,
        COUNT(DISTINCT ip) AS count
      FROM logs ${wv.sql} GROUP BY label ORDER BY count DESC`,
    args: wv.args,
  });

  const sources = await db.execute({
    sql: `SELECT CASE
          WHEN referrer IS NULL OR referrer = '' THEN 'Mở trực tiếp (dán link, app chat)'
          WHEN ? != '' AND referrer LIKE '%' || ? || '%' THEN 'Chuyển trang trong thiệp'
          WHEN referrer LIKE '%facebook.%' OR referrer LIKE '%fb.%' OR referrer LIKE '%messenger.%' THEN 'Facebook / Messenger'
          WHEN referrer LIKE '%zalo%' THEN 'Zalo'
          WHEN referrer LIKE '%google.%' THEN 'Google'
          WHEN referrer LIKE '%tiktok%' THEN 'TikTok'
          ELSE 'Trang web khác' END AS label,
        COUNT(*) AS count
      FROM logs ${wv.sql} GROUP BY label ORDER BY count DESC`,
    args: [host, host, ...wv.args],
  });

  const wr = where("type = 'personalize_open' AND name IS NOT NULL");
  const recipients = await db.execute({
    sql: `SELECT name AS label, COUNT(*) AS count, MAX(created_at) AS last FROM logs ${wr.sql}
          GROUP BY name ORDER BY count DESC, last DESC LIMIT 10`,
    args: wr.args,
  });

  const k = kpi.rows[0] || {};
  const num = (v) => Number(v || 0);
  return {
    kpi: {
      visitors: num(k.visitors),
      visits: num(k.visits),
      opens: num(k.opens),
      recipients: num(k.recipients),
      cards: num(k.cards),
      replies: num(k.replies),
      secrets: num(k.secrets),
      wishes: num(wishes.rows[0]?.count),
    },
    daily: daily.rows,
    features: features.rows,
    devices: devices.rows,
    sources: sources.rows,
    recipients: recipients.rows,
  };
}

async function summaryStats() {
  await ensureSchema();
  const db = getClient();
  const byType = await db.execute(`SELECT type, COUNT(*) as count FROM logs GROUP BY type`);
  const uniqueNames = await db.execute(
    `SELECT COUNT(DISTINCT name) as count FROM logs WHERE type = 'personalize_open' AND name IS NOT NULL`
  );
  const byEvent = await db.execute(
    `SELECT event, COUNT(*) as count FROM logs WHERE type = 'interaction' AND event IS NOT NULL GROUP BY event`
  );
  const wishCount = await db.execute(`SELECT COUNT(*) as count FROM wishes`);
  // Lượt truy cập theo ngày (giờ Việt Nam, UTC+7) trong 30 ngày gần nhất
  const visitsByDay = await db.execute(
    `SELECT date(created_at, '+7 hours') as day, COUNT(*) as count FROM logs
     WHERE type = 'visit' AND created_at >= datetime('now', '-31 days')
     GROUP BY day ORDER BY day`
  );
  return {
    visitsByDay: visitsByDay.rows,
    byType: byType.rows,
    byEvent: byEvent.rows,
    uniquePersonalizedNames: Number(uniqueNames.rows[0]?.count || 0),
    wishCount: Number(wishCount.rows[0]?.count || 0),
  };
}

async function insertAvatar({ id, mime, data }) {
  await ensureSchema();
  const db = getClient();
  await db.execute({
    sql: `INSERT INTO avatars (id, mime, data) VALUES (?, ?, ?)`,
    args: [id, mime, data],
  });
}

async function getAvatar(id) {
  await ensureSchema();
  const db = getClient();
  const result = await db.execute({
    sql: `SELECT mime, data FROM avatars WHERE id = ?`,
    args: [id],
  });
  return result.rows[0] || null;
}

async function countVisits() {
  await ensureSchema();
  const db = getClient();
  const result = await db.execute(`SELECT COUNT(*) as count FROM logs WHERE type = 'visit'`);
  return Number(result.rows[0]?.count || 0);
}

async function listWishes(limit = 30) {
  await ensureSchema();
  const db = getClient();
  const result = await db.execute({
    sql: `SELECT id, name, message, created_at FROM wishes ORDER BY id DESC LIMIT ?`,
    args: [limit],
  });
  return result.rows;
}

async function recentWishFromIp(ip, seconds) {
  await ensureSchema();
  const db = getClient();
  const result = await db.execute({
    sql: `SELECT COUNT(*) as count FROM wishes WHERE ip = ? AND created_at > datetime('now', ?)`,
    args: [ip, `-${seconds} seconds`],
  });
  return Number(result.rows[0]?.count || 0) > 0;
}

async function deleteWish(id) {
  await ensureSchema();
  const db = getClient();
  const result = await db.execute({ sql: `DELETE FROM wishes WHERE id = ?`, args: [id] });
  return result.rowsAffected > 0;
}

async function insertWish({ name, message, ip }) {
  await ensureSchema();
  const db = getClient();
  await db.execute({
    sql: `INSERT INTO wishes (name, message, ip) VALUES (?, ?, ?)`,
    args: [name, message, ip || null],
  });
}

module.exports = {
  insertLog,
  queryLogs,
  queryAllLogs,
  deleteLogsByIds,
  deleteAllLogs,
  summaryStats,
  detailedStats,
  insertAvatar,
  getAvatar,
  countVisits,
  listWishes,
  recentWishFromIp,
  insertWish,
  deleteWish,
};
