const { getWeather } = require("./thingspeakService");

const G = 9.81;
const DEFAULT_FETCH_METER = 150000;
const DEFAULT_DURATION_HOURS = 3;
const MAX_THINGSPEAK_RESULTS = 8000;
const DEFAULT_INTERPOLATION_LIMIT_HOURS = 3;
const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;

function positiveSetting(name, fallback) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Nilai ${name} harus berupa angka lebih dari nol.`);
  }
  return value;
}

function nullableNumber(value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

// Persamaan SMB/CERC (SPM 1984), disamakan dengan walhi_gelombang/smb_wave.py.
function estimateWave(windSpeedMs, fetchMeter, durationHours) {
  const u = nullableNumber(windSpeedMs);
  if (u === null || u < 0) return null;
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

  // Gunakan kondisi pembatas dengan Hs yang lebih kecil (fetch/duration-limited).
  const fetchLimited = hsFetch <= hsDuration;
  return {
    hs: fetchLimited ? hsFetch : hsDuration,
    ts: fetchLimited ? tsFetch : tsDuration,
    condition: fetchLimited ? "fetch-limited" : "duration-limited",
  };
}

// Circular mean arah angin per jam; arah 359° dan 1° harus menghasilkan ~0°, bukan 180°.
function meanDirectionRadians(sumSin, sumCos, count) {
  if (!count) return null;
  const sinMean = sumSin / count;
  const cosMean = sumCos / count;
  if (Math.hypot(sinMean, cosMean) <= 1e-12) return null;
  return { sinMean, cosMean };
}

// Meniru pandas.Series.interpolate(method="time", limit=N, limit_area="inside"):
// hanya mengisi gap di antara dua nilai valid, maksimal N jam dari sisi kiri.
function interpolateInterior(values, limit) {
  const output = values.slice();
  let index = 0;

  while (index < output.length) {
    if (output[index] !== null && Number.isFinite(output[index])) {
      index += 1;
      continue;
    }

    const gapStart = index;
    while (index < output.length && (output[index] === null || !Number.isFinite(output[index]))) {
      index += 1;
    }
    const gapEnd = index;
    const leftIndex = gapStart - 1;
    const rightIndex = gapEnd;
    const gapLength = gapEnd - gapStart;

    if (leftIndex < 0 || rightIndex >= output.length || gapLength === 0) continue;
    const leftValue = output[leftIndex];
    const rightValue = output[rightIndex];
    if (!Number.isFinite(leftValue) || !Number.isFinite(rightValue)) continue;

    const fillCount = Math.min(limit, gapLength);
    for (let offset = 1; offset <= fillCount; offset += 1) {
      const ratio = offset / (gapLength + 1);
      output[gapStart + offset - 1] = leftValue + (rightValue - leftValue) * ratio;
    }
  }

  return output;
}

/**
 * Agregasi feed mentah menjadi rata-rata per jam sebelum menghitung gelombang.
 * Ini mengikuti pipeline Python: resample 1 jam, interpolasi gap internal pendek,
 * lalu hitung Hs/Ts dari kecepatan angin hasil agregasi.
 * Timestamp ThingSpeak berbasis UTC; batas jam UTC juga sejajar dengan Asia/Jakarta
 * karena offset lokalnya berupa bilangan jam penuh.
 */
function buildHourlyWindSeries(feeds, interpolationLimitHours = DEFAULT_INTERPOLATION_LIMIT_HOURS) {
  const grouped = new Map();

  for (const feed of Array.isArray(feeds) ? feeds : []) {
    const timestamp = Date.parse(feed && feed.created_at);
    const windSpeed = nullableNumber(feed && feed.field1);
    if (!Number.isFinite(timestamp) || windSpeed === null || windSpeed < 0) continue;

    const hourTimestamp = Math.floor(timestamp / MILLISECONDS_PER_HOUR) * MILLISECONDS_PER_HOUR;
    let bucket = grouped.get(hourTimestamp);
    if (!bucket) {
      bucket = {
        windSpeedSum: 0,
        windSpeedCount: 0,
        directionSinSum: 0,
        directionCosSum: 0,
        directionCount: 0,
      };
      grouped.set(hourTimestamp, bucket);
    }

    bucket.windSpeedSum += windSpeed;
    bucket.windSpeedCount += 1;

    const direction = nullableNumber(feed.field2);
    if (direction !== null) {
      const normalizedDirection = ((direction % 360) + 360) % 360;
      const radians = (normalizedDirection * Math.PI) / 180;
      bucket.directionSinSum += Math.sin(radians);
      bucket.directionCosSum += Math.cos(radians);
      bucket.directionCount += 1;
    }
  }

  if (grouped.size === 0) return [];

  const hourKeys = [...grouped.keys()].sort((a, b) => a - b);
  const firstHour = hourKeys[0];
  const lastHour = hourKeys[hourKeys.length - 1];
  const hourlyRows = [];

  for (let hour = firstHour; hour <= lastHour; hour += MILLISECONDS_PER_HOUR) {
    const bucket = grouped.get(hour);
    if (!bucket) {
      hourlyRows.push({ timeMs: hour, windSpeedMs: null, directionSin: null, directionCos: null });
      continue;
    }

    const direction = meanDirectionRadians(
      bucket.directionSinSum,
      bucket.directionCosSum,
      bucket.directionCount
    );

    hourlyRows.push({
      timeMs: hour,
      windSpeedMs: bucket.windSpeedCount ? bucket.windSpeedSum / bucket.windSpeedCount : null,
      directionSin: direction ? direction.sinMean : null,
      directionCos: direction ? direction.cosMean : null,
    });
  }

  const speedValues = interpolateInterior(
    hourlyRows.map((row) => row.windSpeedMs),
    interpolationLimitHours
  );
  const directionSinValues = interpolateInterior(
    hourlyRows.map((row) => row.directionSin),
    interpolationLimitHours
  );
  const directionCosValues = interpolateInterior(
    hourlyRows.map((row) => row.directionCos),
    interpolationLimitHours
  );

  return hourlyRows.map((row, index) => {
    const sinValue = directionSinValues[index];
    const cosValue = directionCosValues[index];
    let windDirection = null;

    if (Number.isFinite(sinValue) && Number.isFinite(cosValue)) {
      windDirection = (Math.atan2(sinValue, cosValue) * 180 / Math.PI + 360) % 360;
    }

    return {
      time: new Date(row.timeMs).toISOString(),
      windSpeedMs: speedValues[index],
      windDirection,
    };
  }).filter((row) => Number.isFinite(row.windSpeedMs) && row.windSpeedMs >= 0);
}

function buildWaveSeries(feeds, fetchMeter, durationHours, interpolationLimitHours = DEFAULT_INTERPOLATION_LIMIT_HOURS) {
  return buildHourlyWindSeries(feeds, interpolationLimitHours).map((hour) => {
    const estimate = estimateWave(hour.windSpeedMs, fetchMeter, durationHours);
    if (!estimate) return null;

    return {
      time: hour.time,
      windSpeedMs: Number(hour.windSpeedMs.toFixed(3)),
      windSpeedKmh: Number((hour.windSpeedMs * 3.6).toFixed(2)),
      windDirection: hour.windDirection === null ? null : Number(hour.windDirection.toFixed(2)),
      hs: Number(estimate.hs.toFixed(3)),
      ts: Number(estimate.ts.toFixed(3)),
      condition: estimate.condition,
    };
  }).filter(Boolean);
}

async function getWaveCondition() {
  // Ambil cukup banyak feed agar resampling per jam tidak hanya memakai 100 pembacaan terakhir.
  // ThingSpeak membatasi satu respons feeds.json sampai 8000 entri.
  const weatherData = await getWeather(MAX_THINGSPEAK_RESULTS);
  const feeds = Array.isArray(weatherData.feeds) ? weatherData.feeds : [];
  const fetchMeter = positiveSetting("FETCH_METER", DEFAULT_FETCH_METER);
  const durationHours = positiveSetting("DURATION_HOURS", DEFAULT_DURATION_HOURS);
  const interpolationLimitHours = positiveSetting(
    "WAVE_INTERPOLATION_LIMIT_HOURS",
    DEFAULT_INTERPOLATION_LIMIT_HOURS
  );

  const allSeries = buildWaveSeries(feeds, fetchMeter, durationHours, interpolationLimitHours);
  if (!allSeries.length) {
    throw new Error("Feed ThingSpeak tidak memiliki data kecepatan angin numerik yang valid pada field1.");
  }

  const series = allSeries.slice(-100);
  const latest = series[series.length - 1];
  const latestValidFeed = feeds
    .filter((feed) => Number.isFinite(Date.parse(feed && feed.created_at)) && nullableNumber(feed && feed.field1) !== null)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .at(-1);

  return {
    ...latest,
    // Waktu ini tetap berasal dari pembacaan weather ThingSpeak terbaru yang valid.
    time: latestValidFeed ? latestValidFeed.created_at : latest.time,
    series,
    count: series.length,
    rawFeedCount: feeds.length,
    method: "SMB/CERC (SPM 1984)",
    source: "ThingSpeak Weather",
    processing: {
      resampling: "hourly mean",
      interpolationLimitHours,
    },
    parameters: { fetchMeter, durationHours },
  };
}

module.exports = {
  estimateWave,
  buildHourlyWindSeries,
  buildWaveSeries,
  getWaveCondition,
};
