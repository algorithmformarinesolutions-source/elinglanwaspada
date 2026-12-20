const { getWeather } = require("./thingspeakService");

const G = 9.81;
const DEFAULT_FETCH_METER = 150000;
const DEFAULT_DURATION_HOURS = 3;

function positiveSetting(name, fallback) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Nilai ${name} harus berupa angka lebih dari nol.`);
  }
  return value;
}

// Persamaan SMB/CERC (SPM 1984), konsisten dengan walhi_gelombang/smb_wave.py.
function estimateWave(windSpeedMs, fetchMeter, durationHours) {
  const u = Number(windSpeedMs);
  if (!Number.isFinite(u) || u < 0) return null;
  if (u === 0) return { hs: 0, ts: 0, condition: "calm" };

  const ua = 0.71 * Math.pow(u, 1.23);

  const gfUa2 = (G * fetchMeter) / Math.pow(ua, 2);
  const hsFetch = 0.283 * Math.tanh(0.0125 * Math.pow(gfUa2, 0.42)) * Math.pow(ua, 2) / G;
  const tsFetch = 7.54 * Math.tanh(0.077 * Math.pow(gfUa2, 0.25)) * ua / G;

  const durationSeconds = durationHours * 3600;
  const gtUa = (G * durationSeconds) / ua;
  const gfEffUa2 = Math.pow(gtUa / 68.8, 1 / 0.75);
  const hsDuration = 0.283 * Math.tanh(0.0125 * Math.pow(gfEffUa2, 0.42)) * Math.pow(ua, 2) / G;
  const tsDuration = 7.54 * Math.tanh(0.077 * Math.pow(gfEffUa2, 0.25)) * ua / G;

  const fetchLimited = hsFetch <= hsDuration;
  return {
    hs: fetchLimited ? hsFetch : hsDuration,
    ts: fetchLimited ? tsFetch : tsDuration,
    condition: fetchLimited ? "fetch-limited" : "duration-limited",
  };
}

function buildWaveSeries(feeds, fetchMeter, durationHours) {
  return (feeds || [])
    .map((feed) => {
      const rawWindSpeed = feed.field1;
      const timestamp = feed.created_at;
      if (rawWindSpeed === null || rawWindSpeed === undefined || String(rawWindSpeed).trim() === "") return null;

      const windSpeedMs = Number(rawWindSpeed);
      if (!timestamp || !Number.isFinite(windSpeedMs) || windSpeedMs < 0) return null;

      const estimate = estimateWave(windSpeedMs, fetchMeter, durationHours);
      if (!estimate) return null;

      const direction = feed.field2 == null || feed.field2 === "" ? null : Number(feed.field2);
      return {
        time: timestamp,
        windSpeedMs: Number(windSpeedMs.toFixed(3)),
        windSpeedKmh: Number((windSpeedMs * 3.6).toFixed(2)),
        windDirection: Number.isFinite(direction) ? direction : null,
        hs: Number(estimate.hs.toFixed(3)),
        ts: Number(estimate.ts.toFixed(3)),
        condition: estimate.condition,
      };
    })
    .filter(Boolean)
    .sort((a, b) => new Date(a.time) - new Date(b.time));
}

async function getWaveCondition(results = 100) {
  // Menggunakan kredensial ThingSpeak yang sama dengan fitur cuaca yang sudah aktif.
  // Tidak memerlukan THINGSPEAK_WAVE_CHANNEL_ID / API key baru.
  const weatherData = await getWeather(results);
  const fetchMeter = positiveSetting("FETCH_METER", DEFAULT_FETCH_METER);
  const durationHours = positiveSetting("DURATION_HOURS", DEFAULT_DURATION_HOURS);
  const series = buildWaveSeries(weatherData.feeds, fetchMeter, durationHours);

  if (!series.length) {
    throw new Error("Feed ThingSpeak tidak memiliki data kecepatan angin valid pada field1.");
  }

  const latest = series[series.length - 1];
  return {
    ...latest,
    series,
    count: series.length,
    method: "SMB/CERC (SPM 1984)",
    source: "ThingSpeak",
    parameters: { fetchMeter, durationHours },
  };
}

module.exports = { estimateWave, getWaveCondition };
