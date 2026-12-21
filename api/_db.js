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
  // Bộ đếm giới hạn tần suất gọi API theo IP (xem _ratelimit.js)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS rate_limits (
      k TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      reset_at INTEGER NOT NULL
    )
  `);
  // Thiệp đã tạo: mỗi link thiệp mang mã c=…; parent là thiệp mà người tạo vừa nhận được
  // (người nhận bấm "Chúc lại" / tự tạo thiệp mới) → dựng được chuỗi lan truyền.
  await db.execute(`
    CREATE TABLE IF NOT EXISTS cards (
      id TEXT PRIMARY KEY,
      parent TEXT,
      to_name TEXT,
      from_name TEXT,
      rel TEXT,
      ip TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_cards_parent ON cards (parent)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_cards_time ON cards (created_at)`);
  // Lượt mở thiệp có mã thiệp nằm trong cột card của logs (thêm cột cho DB cũ nếu chưa có)
  try {
    await db.execute(`ALTER TABLE logs ADD COLUMN card TEXT`);
  } catch (err) {
    if (!/duplicate column/i.test(String(err && err.message))) throw err;
  }
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_logs_card ON logs (card)`);
  schemaReady = true;
}

async function insertLog(entry) {
  await ensureSchema();
  const db = getClient();
  await db.execute({
    sql: `INSERT INTO logs (type, event, name, path, ip, user_agent, referrer, meta, card) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      entry.type,
      entry.event || null,
      entry.name || null,
      entry.path || null,
      entry.ip || null,
      entry.userAgent || null,
      entry.referrer || null,
      entry.meta ? JSON.stringify(entry.meta) : null,
      entry.card || null,
    ],
  });
}

// Ghi thiệp mới tạo. Bỏ qua nếu trùng mã (bấm "Tạo lại thiệp" giữ nguyên mã).
async function insertCard({ id, parent, toName, fromName, rel, ip }) {
  await ensureSchema();
  const db = getClient();
  await db.execute({
    sql: `INSERT OR IGNORE INTO cards (id, parent, to_name, from_name, rel, ip) VALUES (?, ?, ?, ?, ?, ?)`,
    args: [id, parent || null, toName || null, fromName || null, rel || null, ip || null],
  });
}

// Số liệu lan truyền thiệp cho dashboard, trong rangeDays ngày gần nhất (1 = hôm nay giờ VN).
// "Mở" chỉ tính lượt mở từ IP khác IP người tạo thiệp (bỏ lượt tự bấm xem trước).
async function spreadStats({ rangeDays = 7 }) {
  await ensureSchema();
  const db = getClient();
  const inRange = (col) =>
    rangeDays === 1
      ? { sql: `date(${col}, '+7 hours') = date('now', '+7 hours')`, args: [] }
      : { sql: `${col} >= datetime('now', ?)`, args: [`-${rangeDays} days`] };
  const cr = inRange("c.created_at");

  // Lượt mở từng thiệp (không tính IP người tạo)
  const opensCte = `
    WITH opens AS (
      SELECT l.card AS card, COUNT(*) AS opens, COUNT(DISTINCT l.ip) AS openers, MIN(l.created_at) AS first_open
      FROM logs l JOIN cards c0 ON c0.id = l.card
      WHERE l.type = 'personalize_open' AND l.card IS NOT NULL AND (c0.ip IS NULL OR l.ip IS NULL OR l.ip != c0.ip)
      GROUP BY l.card
    ),
    kids AS (SELECT parent AS card, COUNT(*) AS children FROM cards WHERE parent IS NOT NULL GROUP BY parent)`;

  const kpi = await db.execute({
    sql: `${opensCte}
      SELECT
        COUNT(*) AS cards,
        SUM(CASE WHEN o.opens > 0 THEN 1 ELSE 0 END) AS opened,
        COALESCE(SUM(o.opens), 0) AS opens,
        SUM(CASE WHEN c.parent IS NOT NULL THEN 1 ELSE 0 END) AS from_received,
        COUNT(DISTINCT c.ip) AS senders,
        AVG(CASE WHEN o.first_open IS NOT NULL THEN (julianday(o.first_open) - julianday(c.created_at)) * 1440 END) AS avg_open_min
      FROM cards c LEFT JOIN opens o ON o.card = c.id
      WHERE ${cr.sql}`,
    args: cr.args,
  });

  const top = await db.execute({
    sql: `${opensCte}
      SELECT c.id, c.from_name, c.to_name, c.rel, c.created_at, c.parent,
        COALESCE(o.opens, 0) AS opens, COALESCE(o.openers, 0) AS openers, COALESCE(k.children, 0) AS children
      FROM cards c LEFT JOIN opens o ON o.card = c.id LEFT JOIN kids k ON k.card = c.id
      WHERE ${cr.sql}
      ORDER BY (COALESCE(o.openers, 0) + 2 * COALESCE(k.children, 0)) DESC, c.created_at DESC
      LIMIT 15`,
    args: cr.args,
  });

  const senders = await db.execute({
    sql: `${opensCte}
      SELECT c.from_name AS label, COUNT(*) AS cards, COALESCE(SUM(o.opens), 0) AS count
      FROM cards c LEFT JOIN opens o ON o.card = c.id
      WHERE ${cr.sql} AND c.from_name IS NOT NULL AND c.from_name != ''
      GROUP BY c.from_name ORDER BY count DESC, cards DESC LIMIT 10`,
    args: cr.args,
  });

  // Chuỗi dài nhất: từ các thiệp trong khoảng, lần ngược lên gốc rồi đếm số đời
  const chains = await db.execute({
    sql: `WITH RECURSIVE up(start, id, parent, depth) AS (
        SELECT c.id, c.id, c.parent, 1 FROM cards c WHERE ${cr.sql}
        UNION ALL
        SELECT up.start, p.id, p.parent, up.depth + 1 FROM up JOIN cards p ON p.id = up.parent WHERE up.depth < 50
      )
      SELECT start, MAX(depth) AS depth FROM up GROUP BY start ORDER BY depth DESC LIMIT 5`,
    args: cr.args,
  });

  // Dựng sẵn chuỗi (gốc → ngọn) cho các thiệp dài nhất để dashboard vẽ
  const chainList = [];
  for (const row of chains.rows) {
    if (Number(row.depth) < 2) break;
    const path = await db.execute({
      sql: `WITH RECURSIVE up(id, parent, depth) AS (
          SELECT id, parent, 0 FROM cards WHERE id = ?
          UNION ALL
          SELECT p.id, p.parent, up.depth + 1 FROM up JOIN cards p ON p.id = up.parent WHERE up.depth < 50
        )
        SELECT c.id, c.from_name, c.to_name FROM up JOIN cards c ON c.id = up.id ORDER BY up.depth DESC`,
      args: [row.start],
    });
    chainList.push(path.rows.map((r) => ({ id: r.id, from: r.from_name, to: r.to_name })));
  }

  const k = kpi.rows[0] || {};
  const num = (v) => Number(v || 0);
  const cards = num(k.cards);
  return {
    kpi: {
      cards,
      opened: num(k.opened),
      opens: num(k.opens),
      fromReceived: num(k.from_received),
      senders: num(k.senders),
      openRate: cards ? num(k.opened) / cards : 0,
      // Hệ số lan truyền: trung bình mỗi thiệp sinh ra bao nhiêu thiệp mới từ người nhận
      viral: cards ? num(k.from_received) / cards : 0,
      avgOpenMinutes: k.avg_open_min == null ? null : Math.round(Number(k.avg_open_min)),
      longestChain: chainList.length ? chainList[0].length : cards ? 1 : 0,
    },
    top: top.rows.map((r) => ({
      id: r.id,
      from: r.from_name,
      to: r.to_name,
      rel: r.rel,
      createdAt: r.created_at,
      parent: r.parent,
      opens: num(r.opens),
      openers: num(r.openers),
      children: num(r.children),
    })),
    senders: senders.rows.map((r) => ({ label: r.label, count: num(r.count), cards: num(r.cards) })),
    chains: chainList,
  };
}

// Xoá ảnh đại diện quá cũ (link thiệp Tết hết dùng sau mùa Tết) để DB không phình mãi
async function pruneAvatars(days) {
  await ensureSchema();
  const db = getClient();
  const result = await db.execute({
    sql: `DELETE FROM avatars WHERE created_at < datetime('now', ?)`,
    args: [`-${days} days`],
  });
  return result.rowsAffected;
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
  getClient,
  ensureSchema,
  insertCard,
  spreadStats,
  pruneAvatars,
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
