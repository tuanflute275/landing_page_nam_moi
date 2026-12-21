// Protected endpoint: detailed usage stats for the dashboard.
// GET /api/stats?range=1|7|30&excludeMe=1  (range 1 = today in Vietnam time)
const { verifySession } = require("./_auth");
const { detailedStats, spreadStats } = require("./_db");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  if (!verifySession(req.headers.cookie)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  try {
    const range = [1, 7, 30].includes(parseInt(req.query.range, 10)) ? parseInt(req.query.range, 10) : 7;
    const myIp = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket?.remoteAddress || "";
    const excludeMe = req.query.excludeMe === "1" && !!myIp;
    const host = String(req.headers.host || "").slice(0, 120);
    const [stats, spread] = await Promise.all([
      detailedStats({ rangeDays: range, excludeIp: excludeMe ? myIp : null, host }),
      spreadStats({ rangeDays: range }),
    ]);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({ ...stats, spread, range, myIp, excludeMe });
  } catch (err) {
    console.error("stats error", err);
    res.status(500).json({ error: "Internal error" });
  }
};
