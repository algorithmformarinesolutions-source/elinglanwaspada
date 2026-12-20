const API_BASE = window.location.origin;

function getWindDirection(degree) {
    if (degree >= 337.5 || degree < 22.5) return { id: "U", en: "N" };
    if (degree < 67.5) return { id: "TL", en: "NE" };
    if (degree < 112.5) return { id: "T", en: "E" };
    if (degree < 157.5) return { id: "TG", en: "SE" };
    if (degree < 202.5) return { id: "S", en: "S" };
    if (degree < 247.5) return { id: "BD", en: "SW" };
    if (degree < 292.5) return { id: "B", en: "W" };
    return { id: "BL", en: "NW" };
}

// ============================================================
// STATUS KONEKSI BACKEND
// ============================================================

let weatherConnected = false;
let climateConnected = false;
let currentTideRange = "today";

function setTextIfExists(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
}

function setClassIfExists(id, className) {
    const el = document.getElementById(id);
    if (el) el.className = className;
}

function updateWeatherTimestamp(value) {
    const timestamp = value ? new Date(value) : null;
    if (!timestamp || Number.isNaN(timestamp.getTime())) return;

    setTextIfExists(
        "updatedAt",
        timestamp.toLocaleString("id-ID", {
            timeZone: "Asia/Jakarta",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        }) + " WIB"
    );
}

function updateConnectionStatus() {
    const connectionStatus = document.getElementById("connectionStatus");
    if (!connectionStatus) return;

    const statusText = connectionStatus.querySelector("span");
    if (!statusText) return;

    if (weatherConnected && climateConnected) {
        statusText.textContent = "Live";
        connectionStatus.classList.remove("gangguan");
    } else {
        statusText.textContent = "Gangguan";
        connectionStatus.classList.add("gangguan");
    }
}

// ============================================================
// ARAH DAN KECEPATAN ANGIN
// ============================================================

function getWindDirectionName(degree) {
    if (degree >= 337.5 || degree < 22.5) return "Utara";
    if (degree < 67.5) return "Timur Laut";
    if (degree < 112.5) return "Timur";
    if (degree < 157.5) return "Tenggara";
    if (degree < 202.5) return "Selatan";
    if (degree < 247.5) return "Barat Daya";
    if (degree < 292.5) return "Barat";
    return "Barat Laut";
}

function getOppositeWindDirection(degree) {
    const oppositeDegree = (degree + 180) % 360;
    return getWindDirectionName(oppositeDegree);
}

function getWindSpeedCategory(speed) {
    if (speed < 20) return "low";
    if (speed < 30) return "medium";
    if (speed < 38) return "high";
    return "very-high";
}

function estimateWaveHeightFromWind(speed) {
    if (!Number.isFinite(speed) || speed <= 0) return 0.5;
    if (speed < 20) return Number((0.25 + (speed / 20) * 0.95).toFixed(2));
    if (speed < 30) return Number((1.25 + ((speed - 20) / 10) * 1.20).toFixed(2));
    if (speed < 38) return Number((2.50 + ((speed - 30) / 8) * 1.45).toFixed(2));
    return Number((4.05 + Math.min(2.0, (speed - 38) * 0.08)).toFixed(2));
}

function renderWindCompass(windSpeed, windDirection) {
    const speedNum = Number(windSpeed) || 0;
    const degNum = Number(windDirection) || 0;
    const movementDirection = (degNum + 180) % 360;
    const dir = getWindDirection(degNum);
    const dirName = getWindDirectionName(degNum);
    const oppDir = getOppositeWindDirection(degNum);

    let arrowColor = "#00b4d8";
    if (speedNum >= 38) arrowColor = "#ef4444";
    else if (speedNum >= 30) arrowColor = "#f59e0b";
    else if (speedNum >= 20) arrowColor = "#10b981";

    const windChart = document.getElementById("windChart");

    if (windChart) {
        windChart.style.display = "block";

        windChart.innerHTML = `
            <div style="display:flex; flex-direction:column; align-items:center; justify-content:space-between; height:228px; padding:6px;">
                <div style="font-size:0.75rem; color:#68796d; text-align:center;">
                    Dari <strong>${dirName} (${dir.id} / ${dir.en})</strong> \u00B7 ${degNum.toFixed(0)}\u00B0 menuju ${oppDir}
                </div>

                <div style="position:relative; width:136px; height:136px; border-radius:50%; border:2px dashed #c8e6c9; background:#f4fbf5; display:flex; align-items:center; justify-content:center;">
                    <span style="position:absolute; top:4px; font-size:10px; font-weight:700; color:#15803d;">U</span>
                    <span style="position:absolute; bottom:4px; font-size:10px; font-weight:700; color:#15803d;">S</span>
                    <span style="position:absolute; left:6px; font-size:10px; font-weight:700; color:#15803d;">B</span>
                    <span style="position:absolute; right:6px; font-size:10px; font-weight:700; color:#15803d;">T</span>

                    <i data-lucide="navigation" size="34" style="color:${arrowColor}; transform: rotate(${movementDirection}deg); transition: transform 0.3s ease;"></i>
                </div>

                <div style="font-size:0.78rem; font-weight:600; color:#1a251e;">
                    Kecepatan: ${speedNum.toFixed(1)} km/j
                </div>
            </div>
        `;

        if (window.lucide) lucide.createIcons();
    }
}

// ============================================================
// WEATHER
// ============================================================

async function loadWeather() {
    try {
        const response = await fetch(`${API_BASE}/weather`, { cache: "no-store" });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();

        weatherConnected = true;
        updateConnectionStatus();
        // Timestamp global selalu mengikuti feed Weather ThingSpeak terbaru.
        updateWeatherTimestamp(data.time);

        const windSpeed = Number(data.windSpeed) || 0;
        const windDirection = Number(data.windDirection) || 0;
        const rain = Number(data.rain) || 0;

        console.log("Kategori angin:", getWindSpeedCategory(windSpeed));

        renderWindCompass(windSpeed, windDirection);

        setTextIfExists("windSpeed", windSpeed.toFixed(2));

        const direction = getWindDirection(windDirection);
        const directionName = getWindDirectionName(windDirection);
        const oppositeDirection = getOppositeWindDirection(windDirection);

        setTextIfExists("windDirection", direction.id);
        setTextIfExists("windDirectionEn", `(${direction.en})`);

        setTextIfExists(
            "windDirectionText",
            `Dari ${directionName} (${windDirection.toFixed(0)}\u00B0)`
        );

        setTextIfExists(
            "windDirectionNote",
            `Angin bertiup dari ${directionName} menuju ${oppositeDirection}.`
        );

        const windDiff = Number(data.windDifference) || 0;

        if (windDiff > 0) {
            setTextIfExists("windTrend", `\u2191 Naik ${windDiff.toFixed(2)} km/h dari 1 jam lalu`);
            setClassIfExists("windTrend", "metric-trend trend-naik");
        } else if (windDiff < 0) {
            setTextIfExists("windTrend", `\u2193 Turun ${Math.abs(windDiff).toFixed(2)} km/h dari 1 jam lalu`);
            setClassIfExists("windTrend", "metric-trend trend-turun");
        } else {
            setTextIfExists("windTrend", "\u2192 Stabil dari 1 jam terakhir");
            setClassIfExists("windTrend", "metric-trend trend-stabil");
        }

        setTextIfExists("rain", rain.toFixed(1));

        const rainDiff = Number(data.rainDifference) || 0;

        if (rainDiff > 0) {
            setTextIfExists("rainTrend", `\u2191 Naik ${rainDiff.toFixed(2)} mm dari 1 jam lalu`);
            setClassIfExists("rainTrend", "metric-trend trend-naik");
        } else if (rainDiff < 0) {
            setTextIfExists("rainTrend", `\u2193 Turun ${Math.abs(rainDiff).toFixed(2)} mm dari 1 jam lalu`);
            setClassIfExists("rainTrend", "metric-trend trend-turun");
        } else {
            setTextIfExists("rainTrend", "\u2192 Stabil dari 1 jam terakhir");
            setClassIfExists("rainTrend", "metric-trend trend-stabil");
        }

        // Data gelombang dimuat terpisah dari endpoint /wave.

    } catch (error) {
        console.error("Gagal mengambil data weather:", error);

        weatherConnected = false;
        updateConnectionStatus();

        setTextIfExists("windTrend", "Gagal memuat data angin");
        setTextIfExists("rainTrend", "Gagal memuat data hujan");
        setTextIfExists("windDirectionText", "Gagal memuat arah angin");
        setTextIfExists("windDirectionNote", "Data arah angin tidak tersedia");
    }
}

// ============================================================
// ESTIMASI GELOMBANG SMB/CERC — DATA THINGSPEAK
// ============================================================

async function loadWave() {
    try {
        const response = await fetch(`${API_BASE}/wave`, { cache: "no-store" });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.detail || data.message || `HTTP ${response.status}`);
        }

        const hs = Number(data.hs);
        const ts = Number(data.ts);
        if (!Number.isFinite(hs) || !Number.isFinite(ts)) {
            throw new Error("Respons backend tidak memuat nilai Hs dan Ts yang valid.");
        }

        if (typeof window.updateWaveCondition === "function") {
            const windKmh = data.windSpeedKmh;
            window.updateWaveCondition({
                hs,
                ts,
                windKmh: windKmh === null || windKmh === undefined || windKmh === ""
                    ? null
                    : Number(windKmh),
                series: Array.isArray(data.series) ? data.series : []
            });
        }

        const waveTime = new Date(data.time);
        if (!Number.isNaN(waveTime.getTime())) {
            console.info("Data gelombang ThingSpeak diperbarui:", waveTime.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }));
        }
    } catch (error) {
        console.error("Gagal memuat estimasi gelombang:", error.message);
        setTextIfExists("hsValue", "—");
        setTextIfExists("tsValue", "—");
        setTextIfExists("waveStatusBadge", "Status: Tidak tersedia");
        setTextIfExists("waveSeaStateText", "Data ThingSpeak tidak tersedia");
        const statusBadge = document.getElementById("waveStatusBadge");
        const seaState = document.getElementById("waveSeaStateText");
        if (statusBadge) {
            statusBadge.style.background = "#f3f4f6";
            statusBadge.style.color = "#4b5563";
            statusBadge.style.borderColor = "#d1d5db";
        }
        if (seaState) {
            seaState.style.background = "#f3f4f6";
            seaState.style.color = "#4b5563";
            seaState.style.borderColor = "#d1d5db";
        }
        setTextIfExists("waveChartFrom", "—");
        setTextIfExists("waveChartTo", "—");
        document.querySelectorAll(".wave-legend-row").forEach(row => row.classList.remove("is-active"));
        document.querySelectorAll(".wave-legend-badge").forEach(pill => { pill.textContent = ""; });
        const line = document.getElementById("waveLinePath");
        const area = document.getElementById("waveAreaPath");
        const dot = document.getElementById("wavePeakDot");
        if (line) line.setAttribute("d", "");
        if (area) area.setAttribute("d", "");
        if (dot) dot.style.display = "none";
    }
}

// ============================================================
// CLIMATE
// ============================================================

async function loadClimate() {
    try {
        const response = await fetch(`${API_BASE}/climate`, { cache: "no-store" });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();

        climateConnected = true;
        updateConnectionStatus();

        const humidity = Number(data.humidity) || 0;

        setTextIfExists("humidity", humidity.toFixed(1));

        const humidityDiff = Number(data.humidityDifference) || 0;

        if (humidityDiff > 0) {
            setTextIfExists("humidityTrend", `\u2191 Naik ${humidityDiff.toFixed(2)}% dari 1 jam lalu`);
            setClassIfExists("humidityTrend", "metric-trend trend-naik");
        } else if (humidityDiff < 0) {
            setTextIfExists("humidityTrend", `\u2193 Turun ${Math.abs(humidityDiff).toFixed(2)}% dari 1 jam lalu`);
            setClassIfExists("humidityTrend", "metric-trend trend-turun");
        } else {
            setTextIfExists("humidityTrend", "\u2192 Stabil dari 1 jam terakhir");
            setClassIfExists("humidityTrend", "metric-trend trend-stabil");
        }

        const seaTemp = Number(data.seaTemperature ?? data.temperature) || 0;

        setTextIfExists("seaTemperature", seaTemp.toFixed(1));

        const seaTempDiff = Number(
            data.seaTemperatureDifference ?? data.temperatureDifference
        ) || 0;

        if (seaTempDiff > 0) {
            setTextIfExists("seaTemperatureTrend", `\u2191 Naik ${seaTempDiff.toFixed(2)}\u00B0C dari 1 jam lalu`);
            setClassIfExists("seaTemperatureTrend", "metric-trend trend-naik");
        } else if (seaTempDiff < 0) {
            setTextIfExists("seaTemperatureTrend", `\u2193 Turun ${Math.abs(seaTempDiff).toFixed(2)}\u00B0C dari 1 jam lalu`);
            setClassIfExists("seaTemperatureTrend", "metric-trend trend-turun");
        } else {
            setTextIfExists("seaTemperatureTrend", "\u2192 Stabil dari 1 jam terakhir");
            setClassIfExists("seaTemperatureTrend", "metric-trend trend-stabil");
        }

    } catch (error) {
        console.error("Gagal mengambil data climate:", error);

        climateConnected = false;
        updateConnectionStatus();

        setTextIfExists("humidityTrend", "Gagal memuat data kelembapan");
        setTextIfExists("seaTemperatureTrend", "Gagal memuat data suhu");
    }
}

// ============================================================
// KALENDER BANJIR ROB
// ============================================================

let robForecast = null;

const robTodayKey = () =>
    new Date().toLocaleDateString("sv-SE", {
        timeZone: "Asia/Jakarta"
    });

const [robYear, robMonth] = robTodayKey()
    .split("-")
    .map(Number);

let currentCalendarDate = new Date(
    robYear,
    robMonth - 1,
    1
);

function robDateKey(date) {
    const key = String(date || "");

    if (/^\d{2}-\d{2}-\d{4}$/.test(key)) {
        return key.split("-").reverse().join("-");
    }

    return /^\d{4}-\d{2}-\d{2}$/.test(key)
        ? key
        : "";
}

function robThreshold() {
    const value = robForecast?.threshold;

    return value == null || String(value).trim() === ""
        ? NaN
        : Number(value);
}

function robDayInfo(day) {
    const threshold = robThreshold();

    const hours = (
        Array.isArray(day?.hours) ? day.hours : []
    ).filter(h =>
        h.waterLevel != null &&
        String(h.waterLevel).trim() !== "" &&
        Number.isFinite(Number(h.waterLevel))
    );

    const levels = hours.map(h => Number(h.waterLevel));

    const available =
        levels.length > 0 &&
        Number.isFinite(threshold) &&
        threshold >= 0;

    const highHours = available
        ? hours.filter(h =>
            Number(h.waterLevel) > threshold ||
            ["TINGGI", "POTENSI_ROB"].includes(
                String(h.status || "").toUpperCase().trim()
            )
        )
        : [];

    const high = available && (
        highHours.length > 0 ||
        ["TINGGI", "POTENSI_ROB"].includes(
            String(day?.status || "").toUpperCase().trim()
        )
    );

    return {
        available,
        high,
        highHours,
        threshold,
        count: levels.length,
        max: available ? Math.max(...levels) : null,
        min: available ? Math.min(...levels) : null
    };
}

function robStatus(info) {
    if (!info.available) {
        return "Data prediksi belum tersedia";
    }

    return info.high
        ? "Potensi rob / ambang terlampaui"
        : "Tidak melampaui ambang pada data tersedia";
}

// ============================================================
// LEGENDA KALENDER
// ============================================================

function updateRobLegend() {
    const section = document
        .getElementById("calendarDays")
        ?.closest(".section-card");

    const items = section?.querySelectorAll(".legend-item");

    if (!items || items.length < 2) return;

    const legend = items[0].parentElement;

    if (legend.dataset.robLegendReady) return;

    const labels = [
        ["#10b981", "Tidak melampaui ambang (data tersedia)"],
        ["#b91c1c", "Potensi rob"],
        ["#9ca3af", "Data belum tersedia"]
    ];

    legend.replaceChildren();

    for (const [color, label] of labels) {
        const item = document.createElement("div");

        item.className = "legend-item";

        const dot = document.createElement("div");

        dot.className = "dot";
        dot.style.background = color;

        item.append(
            dot,
            document.createTextNode(" " + label)
        );

        legend.appendChild(item);
    }

    legend.dataset.robLegendReady = "1";
}

// ============================================================
// TAMPILKAN KALENDER
// ============================================================

function renderRobCalendar() {
    const host = document.getElementById("calendarDays");
    const monthText = document.getElementById("currentMonthText");

    if (!host || !monthText) return;

    host.replaceChildren();

    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth();

    monthText.textContent = currentCalendarDate.toLocaleDateString(
        "id-ID",
        {
            month: "long",
            year: "numeric"
        }
    );

    const firstDay = new Date(year, month, 1).getDay();

    const totalDays = new Date(
        year,
        month + 1,
        0
    ).getDate();

    const dayMap = new Map();

    for (const day of (robForecast?.days || [])) {
        const key = robDateKey(day.date);

        if (key) dayMap.set(key, day);
    }

    // Kotak kosong sebelum tanggal pertama.
    for (let i = 0; i < firstDay; i++) {
        const empty = document.createElement("div");

        empty.className = "cal-date empty";

        host.appendChild(empty);
    }

    // Isi tanggal kalender.
    for (let day = 1; day <= totalDays; day++) {
        const key = [
            year,
            String(month + 1).padStart(2, "0"),
            String(day).padStart(2, "0")
        ].join("-");

        const info = robDayInfo(dayMap.get(key));

        const label = new Date(
            year,
            month,
            day
        ).toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });

        const cell = document.createElement("button");

        cell.type = "button";
        cell.className = "cal-date";
        cell.style.fontFamily = "inherit";

        if (!info.available) {
            cell.classList.add("risk-unavailable");
        } else if (info.high) {
            cell.classList.add("risk-bahaya");
        } else {
            cell.classList.add("risk-aman");
        }

        cell.title = robStatus(info);

        cell.setAttribute(
            "aria-label",
            label + ": " + robStatus(info)
        );

        const number = document.createElement("span");
        number.textContent = String(day);

        const dot = document.createElement("div");
        dot.className = "risk-dot";

        cell.append(number, dot);

        // Detail prediksi ketika tanggal diklik.
        cell.addEventListener("click", () => {

            if (!info.available) {
                alert(
                    label +
                    "\nData prediksi belum tersedia."
                );

                return;
            }

            const details = info.highHours.map(h =>
                String(h.time || "--") +
                " WIB: " +
                Number(h.waterLevel).toFixed(1) +
                " cm"
            ).join("\n");

            alert(
                label +
                "\n\nStatus: " + robStatus(info) +
                "\nPasang maksimum: " + info.max.toFixed(1) + " cm" +
                "\nSurut minimum: " + info.min.toFixed(1) + " cm" +
                "\nAmbang batas: " + info.threshold.toFixed(1) + " cm" +
                "\nJumlah titik prediksi: " + info.count +
                "\n\nJam melebihi ambang:\n" +
                (details || "Tidak ada pada data tersedia.") +
                "\n\nStatus prediksi bukan jaminan bebas rob."
            );
        });

        host.appendChild(cell);
    }

    updateRobLegend();

    const threshold = robThreshold();

    setTextIfExists(
        "calendarDataNote",
        Number.isFinite(threshold) && robForecast
            ? "Prediksi pasang surut dari pipeline Python \u00B7 Ambang " +
              threshold +
              " cm \u00B7 Klik tanggal untuk detail. Status berlaku untuk titik tersedia, bukan jaminan bebas rob."
            : "Data prediksi belum tersedia \u00B7 Klik tanggal untuk detail."
    );
}

// ============================================================
// NOTIFIKASI PERINGATAN ROB
// ============================================================

function robUpcoming() {
    return (robForecast?.days || [])
        .map(day => ({
            key: robDateKey(day.date),
            info: robDayInfo(day)
        }))
        .filter(day =>
            day.key &&
            day.key >= robTodayKey() &&
            day.info.available
        )
        .sort((a, b) => a.key.localeCompare(b.key));
}

function updateRobAlert() {
    const days = robUpcoming();

    const high = days.filter(
        day => day.info.high
    );

    const banner = document.getElementById("robAlertBanner");

    if (banner) {
        banner.classList.toggle(
            "high",
            high.length > 0
        );
    }

    if (!days.length) {
        setTextIfExists(
            "robAlertTitle",
            "Prediksi rob belum tersedia"
        );

        setTextIfExists(
            "robAlertDetail",
            "Periksa data prediksi terbaru dari pipeline Python."
        );

    } else if (high.length) {

        setTextIfExists(
            "robAlertTitle",
            "WASPADA ROB: " +
            high.length +
            " tanggal berpotensi rob"
        );

        setTextIfExists(
            "robAlertDetail",
            "Tanggal terdekat: " +
            high[0].key +
            " \u00B7 Maksimum prediksi " +
            high[0].info.max.toFixed(1) +
            " cm."
        );

    } else {

        setTextIfExists(
            "robAlertTitle",
            "Tidak ada ambang terlampaui pada prediksi tersedia"
        );

        setTextIfExists(
            "robAlertDetail",
            "Ambang " +
            robThreshold() +
            " cm \u00B7 " +
            days.length +
            " tanggal dengan data. Bukan jaminan bebas rob."
        );
    }
}

window.showRobAlert = function () {
    const days = robUpcoming();

    if (!days.length) {
        alert(
            "Prediksi rob belum tersedia. Periksa backend dan pipeline Python."
        );

        return;
    }

    const high = days.filter(day => day.info.high);

    alert(
        high.length
            ? "Tanggal berpotensi rob:\n" +
              high.map(day =>
                  day.key +
                  " \u00B7 maksimum " +
                  day.info.max.toFixed(1) +
                  " cm"
              ).join("\n")
            : "Tidak ada ambang terlampaui pada prediksi tersedia. Ini bukan jaminan bebas rob."
    );
};

// ============================================================
// NAVIGASI BULAN KALENDER
// ============================================================

document.getElementById("btnPrevMonth")
    ?.addEventListener("click", () => {

        currentCalendarDate.setMonth(
            currentCalendarDate.getMonth() - 1
        );

        renderRobCalendar();
    });

document.getElementById("btnNextMonth")
    ?.addEventListener("click", () => {

        currentCalendarDate.setMonth(
            currentCalendarDate.getMonth() + 1
        );

        renderRobCalendar();
    });

renderRobCalendar();
updateRobAlert();

// ============================================================
// PREDIKSI PASANG SURUT DARI PIPELINE PYTHON
// ============================================================

async function loadTide(range = currentTideRange) {

    currentTideRange = range;

    try {
        const response = await fetch(
            `${API_BASE}/tide/forecast`,
            { cache: "no-store" }
        );

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        if (!Array.isArray(data?.days)) {
            throw new Error(
                "Format prediksi tidak valid: days tidak tersedia."
            );
        }

        // Hubungkan kalender dan notifikasi dengan forecast.
        robForecast = data;

        renderRobCalendar();
        updateRobAlert();

        const today = new Date().toLocaleDateString(
            "sv-SE",
            { timeZone: "Asia/Jakarta" }
        );

        const end = new Date(`${today}T00:00:00Z`);

        end.setUTCDate(
            end.getUTCDate() + (range === "7d" ? 6 : 0)
        );

        const endDate = end.toISOString().slice(0, 10);

        const points = [];

        for (const day of (data.days || [])) {

            let date = day.date;

            // Ubah DD-MM-YYYY menjadi YYYY-MM-DD.
            if (/^\d{2}-\d{2}-\d{4}$/.test(date)) {
                date = date.split("-").reverse().join("-");
            }

            if (date < today || date > endDate) continue;

            for (const hour of (day.hours || [])) {

                if (
                    hour.waterLevel == null ||
                    String(hour.waterLevel).trim() === ""
                ) continue;

                const value = Number(hour.waterLevel);

                if (!Number.isFinite(value)) continue;

                const match = String(hour.time || "")
                    .match(/^(\d{1,2}):(\d{2})/);

                if (!match) continue;

                const time =
                    `${match[1].padStart(2, "0")}:${match[2]}`;

                const timestamp = new Date(
                    `${date}T${time}:00+07:00`
                );

                if (!Number.isFinite(timestamp.getTime())) {
                    continue;
                }

                points.push({
                    timestamp: timestamp.getTime(),
                    value: value,

                    label: range === "7d"
                        ? date.slice(8, 10) + "/" + date.slice(5, 7)
                        : time,

                    timeText: range === "7d"
                        ? `${date} ${time} WIB`
                        : `${time} WIB`
                });
            }
        }

        points.sort(
            (a, b) => a.timestamp - b.timestamp
        );

        // ====================================================
        // GRAFIK 7 HARI: PASANG TERTINGGI HARIAN
        // ====================================================

        if (range === "7d") {

            const dailyMax = new Map();

            for (const point of points) {

                const date = new Date(point.timestamp);

                const dayKey = date.toLocaleDateString(
                    "sv-SE",
                    { timeZone: "Asia/Jakarta" }
                );

                const existing = dailyMax.get(dayKey);

                if (!existing || point.value > existing.value) {

                    dailyMax.set(dayKey, {
                        ...point,

                        label: date.toLocaleDateString(
                            "id-ID",
                            {
                                timeZone: "Asia/Jakarta",
                                weekday: "short",
                                day: "numeric",
                                month: "short"
                            }
                        )
                    });
                }
            }

            const dailyPoints = Array.from(
                dailyMax.values()
            );

            window.renderTideChart(
                dailyPoints,
                range,
                points
            );

        } else {

            // Grafik Hari Ini: seluruh prediksi per jam.
            window.renderTideChart(
                points,
                range,
                points
            );
        }

    } catch (error) {

        console.error(
            "Gagal memuat prediksi pasut:",
            error
        );

        robForecast = null;

        renderRobCalendar();
        updateRobAlert();

        window.renderTideChart([], range);
    }
}

// ============================================================
// JALANKAN SEMUA FUNGSI
// ============================================================

loadWeather();
loadClimate();
loadTide("today");
loadWave();

// Tombol Hari Ini dan 7 Hari.

const btnHariIni = document.getElementById("btnHariIni");
const btn7Hari = document.getElementById("btn7Hari");

if (btnHariIni) {

    btnHariIni.addEventListener("click", () => {

        btnHariIni.classList.add("active");

        if (btn7Hari) {
            btn7Hari.classList.remove("active");
        }

        loadTide("today");
    });
}

if (btn7Hari) {

    btn7Hari.addEventListener("click", () => {

        btn7Hari.classList.add("active");

        if (btnHariIni) {
            btnHariIni.classList.remove("active");
        }

        loadTide("7d");
    });
}

// Tombol refresh.

const refreshButton = document.getElementById("refreshButton");

if (refreshButton) {

    refreshButton.addEventListener("click", async () => {

        const originalHtml = refreshButton.innerHTML;

        refreshButton.textContent = "Memuat...";
        refreshButton.style.pointerEvents = "none";

        try {

            await Promise.all([
                loadWeather(),
                loadClimate(),
                loadTide(currentTideRange),
                loadWave()
            ]);

        } finally {

            refreshButton.innerHTML = originalHtml;
            refreshButton.style.pointerEvents = "auto";

            if (window.lucide) {
                lucide.createIcons();
            }
        }
    });
}

// Pembaruan data frontend setiap 1 menit.

setInterval(() => {

    loadWeather();
    loadClimate();
    loadTide(currentTideRange);
    loadWave();

}, 60000);
