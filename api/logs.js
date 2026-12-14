// Protected endpoint: returns paginated logs + summary counts for the
// dashboard. Requires a valid signed session cookie (see _auth.js).
const { verifySession } = require("./_auth");
const { queryLogs, queryAllLogs, deleteLogsByIds, deleteAllLogs, summaryStats } = require("./_db");

const LOG_TYPES = new Set(["visit", "personalize_open", "interaction"]);

// DELETE /api/logs  body { ids: [1,2,3] }                       → xoá các dòng đã chọn
//                   body { all: true, confirm: "XOA", type? }    → xoá tất cả (hoặc cả một loại)
async function handleDelete(req, res) {
  const body = req.body || {};
  if (Array.isArray(body.ids)) {
    const ids = body.ids.map((n) => parseInt(n, 10));
    const deleted = await deleteLogsByIds(ids);
    res.status(200).json({ deleted });
    return;
  }
  if (body.all === true) {
    if (body.confirm !== "XOA") {
      res.status(400).json({ error: "Thiếu xác nhận" });
      return;
    }
    const type = typeof body.type === "string" && LOG_TYPES.has(body.type) ? body.type : undefined;
    if (body.type && !type) {
      res.status(400).json({ error: "Loại log không hợp lệ" });
      return;
    }
    const deleted = await deleteAllLogs(type);
    res.status(200).json({ deleted });
    return;
  }
  res.status(400).json({ error: "Yêu cầu không hợp lệ" });
}

const CSV_COLUMNS = ["id", "created_at", "type", "event", "name", "path", "ip", "user_agent", "referrer"];

// Ô CSV: bọc ngoặc kép, nhân đôi dấu ngoặc kép; ô bắt đầu bằng = + - @ thì thêm ' để
// Excel không hiểu nhầm thành công thức (tên/referrer do khách gửi lên)
function csvCell(value) {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function toCsv(rows) {
  const lines = [CSV_COLUMNS.join(",")];
  for (const row of rows) lines.push(CSV_COLUMNS.map((c) => csvCell(row[c])).join(","));
  return "\uFEFF" + lines.join("\r\n"); // BOM để Excel đọc đúng tiếng Việt
}

module.exports = async (req, res) => {
  if (req.method !== "GET" && req.method !== "DELETE") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  const session = verifySession(req.headers.cookie);
  if (!session) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  if (req.method === "DELETE") {
    try {
      await handleDelete(req, res);
    } catch (err) {
      console.error("logs delete error", err);
      res.status(500).json({ error: "Internal error" });
    }
    return;
  }

  try {
    const type = typeof req.query.type === "string" && req.query.type ? req.query.type : undefined;

    if (req.query.format === "csv") {
      const rows = await queryAllLogs({ type, limit: 10000 });
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      const safeType = (type || "all").replace(/[^a-z_]/gi, "").slice(0, 30) || "all";
      res.setHeader("Content-Disposition", `attachment; filename="logs-${safeType}-${stamp}.csv"`);
      res.setHeader("Cache-Control", "no-store");
      res.status(200).send(toCsv(rows));
      return;
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(req.query.pageSize, 10) || 50));

    const [logs, summary] = await Promise.all([queryLogs({ type, page, pageSize }), summaryStats()]);
    res.status(200).json({ ...logs, summary, page, pageSize });
  } catch (err) {
    console.error("logs error", err);
    res.status(500).json({ error: "Internal error" });
  }
};
