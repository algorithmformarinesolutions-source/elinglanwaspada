const { getWaveCondition } = require("../services/waveService");

async function waveController(req, res) {
  try {
    const result = await getWaveCondition(100);
    res.set("Cache-Control", "no-store");
    res.json(result);
  } catch (error) {
    // Jangan kirim konfigurasi rahasia/API key ke browser.
    console.error("[WAVE] Gagal memuat data:", error.message);
    res.status(502).json({
      message: "Data estimasi gelombang belum tersedia.",
      detail: error.message,
    });
  }
}

module.exports = { waveController };
