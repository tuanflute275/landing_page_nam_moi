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
  return {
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
  summaryStats,
  insertAvatar,
  getAvatar,
  countVisits,
  listWishes,
  recentWishFromIp,
  insertWish,
  deleteWish,
};
