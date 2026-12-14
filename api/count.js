// Public endpoint: total number of page visits, for the "you are visitor #N" toast.
const { countVisits } = require("./_db");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  try {
    const visits = await countVisits();
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=60");
    res.status(200).json({ visits });
  } catch (err) {
    console.error("count error", err);
    res.status(500).json({ error: "Internal error" });
  }
};
