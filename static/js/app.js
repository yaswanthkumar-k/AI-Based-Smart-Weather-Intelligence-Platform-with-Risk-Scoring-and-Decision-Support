/**
 * Smart Weather Intelligence Platform - Frontend
 * Live weather, AI predictions, risk meters, advice, model comparison, explainable AI, report, map.
 */

const API_BASE = "";

let currentCoords = null;
let debounceTimer = null;

const WEATHER_CODES = {
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
    45: "Foggy", 48: "Depositing rime fog", 51: "Light drizzle", 53: "Moderate drizzle", 55: "Dense drizzle",
    61: "Slight rain", 63: "Moderate rain", 65: "Heavy rain",
    71: "Slight snow", 73: "Moderate snow", 75: "Heavy snow", 77: "Snow grains",
    80: "Slight rain showers", 81: "Moderate rain showers", 82: "Violent rain showers",
    85: "Slight snow showers", 86: "Heavy snow showers",
    95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with heavy hail",
};

function getWeatherDesc(code) {
    return WEATHER_CODES[code] || "Unknown";
}

// Search
document.getElementById("locationInput").addEventListener("input", (e) => {
    clearTimeout(debounceTimer);
    const q = e.target.value.trim();
    if (q.length < 2) { hideSearchResults(); return; }
    debounceTimer = setTimeout(() => fetchSearchResults(q), 300);
});
document.getElementById("locationInput").addEventListener("focus", () => {
    const q = document.getElementById("locationInput").value.trim();
    if (q.length >= 2) fetchSearchResults(q);
});
document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-box")) hideSearchResults();
});
document.getElementById("searchBtn").addEventListener("click", () => {
    const q = document.getElementById("locationInput").value.trim();
    if (q) performSearch(q);
});
document.getElementById("locationInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        const q = document.getElementById("locationInput").value.trim();
        if (q) performSearch(q);
    }
});

async function fetchSearchResults(q) {
    try {
        const res = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        showSearchResults(data.results || []);
    } catch (err) { hideSearchResults(); }
}

function showSearchResults(results) {
    const el = document.getElementById("searchResults");
    if (!results.length) {
        el.innerHTML = '<div class="result-item">No results found</div>';
    } else {
        el.innerHTML = results.map((r) =>
            `<div class="result-item" data-lat="${r.latitude}" data-lon="${r.longitude}" data-name="${(r.name || "")}${r.admin1 ? ", " + r.admin1 : ""}">${r.name}${r.admin1 ? ", " + r.admin1 : ""} (${r.country_code || ""})</div>`
        ).join("");
    }
    el.classList.add("visible");
    el.querySelectorAll(".result-item").forEach((item) => {
        if (item.dataset.lat) {
            item.addEventListener("click", () => {
                selectLocation(parseFloat(item.dataset.lat), parseFloat(item.dataset.lon), item.dataset.name || item.textContent);
                hideSearchResults();
            });
        }
    });
}

function hideSearchResults() {
    document.getElementById("searchResults").classList.remove("visible");
}

async function performSearch(q) {
    const numMatch = q.match(/^(-?\d+\.?\d*)\s*,?\s*(-?\d+\.?\d*)$/);
    if (numMatch) {
        const lat = parseFloat(numMatch[1]);
        const lon = parseFloat(numMatch[2]);
        if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
            selectLocation(lat, lon, `${lat.toFixed(2)}, ${lon.toFixed(2)}`);
            return;
        }
    }
    const res = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    const results = data.results || [];
    if (results.length > 0) {
        const r = results[0];
        selectLocation(r.latitude, r.longitude, `${r.name}${r.admin1 ? ", " + r.admin1 : ""}`);
    } else {
        alert("Location not found. Try a different search.");
    }
}

function selectLocation(lat, lon, name) {
    currentCoords = { lat, lon, name };
    document.getElementById("locationInput").value = name;
    loadAllData();
}

async function loadAllData() {
    if (!currentCoords) return;
    const { lat, lon, name } = currentCoords;

    document.getElementById("heroPlaceholder")?.classList?.add("hidden");
    document.getElementById("heroContent")?.classList?.remove("hidden");

    try {
        const [current, swie, analysis, climate] = await Promise.all([
            fetch(`${API_BASE}/api/current/${lat}/${lon}`).then((r) => r.json()),
            fetch(`${API_BASE}/api/swie/${lat}/${lon}`).then((r) => r.json()),
            fetch(`${API_BASE}/api/analysis/${lat}/${lon}?days=365`).then((r) => r.json()),
            fetch(`${API_BASE}/api/climate/${lat}/${lon}`).then((r) => r.json()),
        ]);

        renderCurrentWeather(current, name);
        renderSWIE(swie, name);
        renderTrendAnalysis(analysis);
        renderClimateProjections(climate);
        setReportAndMap(lat, lon, name);
    } catch (err) {
        console.error(err);
        alert("Failed to load data. Please try again.");
    }
}

function renderCurrentWeather(data, name) {
    if (data.error) {
        document.getElementById("heroContent").innerHTML = `<p>Error: ${data.error}</p>`;
        return;
    }
    document.getElementById("locationName").textContent = name;
    const curr = data.current;
    document.getElementById("currentTemp").textContent = Math.round(curr.temperature_2m);
    document.getElementById("weatherDesc").textContent = getWeatherDesc(curr.weather_code);
    document.getElementById("humidity").textContent = curr.relative_humidity_2m;
    document.getElementById("windSpeed").textContent = curr.wind_speed_10m;
    document.getElementById("pressure").textContent = curr.pressure_msl;
    document.getElementById("rainfall").textContent = curr.precipitation != null ? curr.precipitation : (data.daily?.precipitation_sum?.[0] ?? "—");

    const week = document.getElementById("forecastWeek");
    const daily = data.daily;
    if (daily && daily.time) {
        const weekDays = daily.time.slice(0, 7);
        week.innerHTML = weekDays.map((date, i) => {
            const d = new Date(date);
            const dayName = d.toLocaleDateString("en", { weekday: "short" });
            const maxTemp = daily.temperature_2m_max?.[i] ?? "-";
            const precip = daily.precipitation_sum?.[i] ?? 0;
            return `
                <div class="forecast-day">
                    <div class="day-name">${dayName}</div>
                    <div class="day-temp">${typeof maxTemp === "number" ? Math.round(maxTemp) + "°" : maxTemp}</div>
                    <div class="day-precip">${precip > 0 ? "☔ " + precip + " mm" : ""}</div>
                </div>`;
        }).join("");
    }
}

function renderSWIE(swie, name) {
    if (swie.error) {
        document.getElementById("predictionValue").textContent = "—";
        document.getElementById("predictionProbability").textContent = "—";
        document.getElementById("probabilitiesBar").innerHTML = "";
        document.getElementById("agricultureAdvice").textContent = "—";
        document.getElementById("transportAdvice").textContent = "—";
        document.getElementById("disasterAdvice").innerHTML = "";
        if (document.getElementById("explainPrediction")) document.getElementById("explainPrediction").textContent = "—";
        if (document.getElementById("predictionReasons")) document.getElementById("predictionReasons").textContent = "—";
        return;
    }

    // AI Predictions
    document.getElementById("predictionValue").textContent = swie.prediction || "—";
    const prob = swie.probability != null ? (swie.probability * 100).toFixed(0) : "—";
    document.getElementById("predictionProbability").textContent = typeof prob === "string" ? prob + "%" : prob + "%";

    const probs = swie.probabilities || {};
    const bar = document.getElementById("probabilitiesBar");
    bar.innerHTML = Object.entries(probs).map(([k, v]) =>
        `<div class="prob-item" style="width:${(v * 100).toFixed(0)}%" title="${k}: ${(v * 100).toFixed(0)}%">${k}</div>`
    ).join("");

    // Risk meters
    const rs = swie.risk_scores || {};
    const flood = rs.flood_risk_score ?? 0;
    const transport = rs.transport_safety_score ?? 0;
    const crop = rs.crop_suitability_score ?? 0;

    document.getElementById("gaugeFlood").style.width = flood + "%";
    document.getElementById("riskFloodVal").textContent = flood + " / 100";
    document.getElementById("gaugeFlood").className = "gauge-fill " + (flood >= 60 ? "high" : flood >= 40 ? "medium" : "low");

    document.getElementById("gaugeTransport").style.width = transport + "%";
    document.getElementById("riskTransportVal").textContent = transport + " / 100";
    document.getElementById("gaugeTransport").className = "gauge-fill safety " + (transport >= 70 ? "high" : transport >= 40 ? "medium" : "low");

    document.getElementById("gaugeCrop").style.width = crop + "%";
    document.getElementById("riskCropVal").textContent = crop + " / 100";
    document.getElementById("gaugeCrop").className = "gauge-fill crop " + (crop >= 70 ? "high" : crop >= 40 ? "medium" : "low");

    // Advice
    document.getElementById("agricultureAdvice").textContent = swie.agriculture_advice || "—";
    document.getElementById("transportAdvice").textContent = swie.transport_advice || "—";

    const disaster = swie.disaster_advice || {};
    const labels = { floods: "Floods", drought: "Drought", cyclones: "Cyclones", ice_storms: "Ice Storms", earthquake: "Earthquake", tsunami: "Tsunami" };
    document.getElementById("disasterAdvice").innerHTML = Object.entries(disaster).map(([k, v]) =>
        `<div class="disaster-item"><strong>${labels[k] || k}</strong>: ${v}</div>`
    ).join("");

    // Model comparison
    const comp = swie.model_comparison || {};
    const table = document.getElementById("modelComparison");
    const rows = Object.entries(comp).map(([model, m]) =>
        `<tr><td>${model}</td><td>${(m.accuracy || 0).toFixed(1)}%</td><td>${(m.precision || 0).toFixed(1)}%</td><td>${(m.recall || 0).toFixed(1)}%</td><td>${(m.f1_score || 0).toFixed(1)}%</td></tr>`
    ).join("");
    table.innerHTML = `
        <table class="model-table">
            <thead><tr><th>Model</th><th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1-Score</th></tr></thead>
            <tbody>${rows}</tbody>
        </table>`;

    // Explainable AI - prediction, reasons, feature importance
    document.getElementById("explainPrediction").textContent = swie.prediction || "—";
    const fi = swie.feature_importance || {};
    const reasonLabels = { temp: "Temperature", rainfall: "Rainfall", wind: "Wind", humidity: "Humidity", pressure: "Pressure" };
    const sortedFi = Object.entries(fi).sort((a, b) => b[1] - a[1]);
    const reasons = sortedFi.slice(0, 3).map(([key, val]) => {
        const name = reasonLabels[key] || key;
        return val >= 0.25 ? "High " + name.toLowerCase() : "Moderate " + name.toLowerCase();
    });
    const reasonsEl = document.getElementById("predictionReasons");
    if (reasonsEl) reasonsEl.textContent = reasons.length ? reasons.join(" • ") : "—";
    const fiEl = document.getElementById("featureImportance");
    fiEl.innerHTML = Object.entries(fi).map(([k, v]) => `<div class="fi-row"><span>${k}</span><span>${(v * 100).toFixed(1)}%</span></div>`).join("");

    const names = Object.keys(fi);
    const values = Object.values(fi).map((v) => v * 100);
    const chartEl = document.getElementById("featureChart");
    if (names.length && chartEl) {
        Plotly.newPlot(chartEl, [{
            x: values,
            y: names,
            type: "bar",
            orientation: "h",
            marker: { color: "#58a6ff" },
        }], {
            margin: { t: 10, r: 20, b: 30, l: 80 },
            paper_bgcolor: "transparent",
            plot_bgcolor: "transparent",
            font: { color: "#8b949e", size: 11 },
            xaxis: { title: "Importance %", gridcolor: "#30363d" },
            yaxis: { gridcolor: "#30363d" },
        }, { responsive: true });
    }
}

function setReportAndMap(lat, lon, name) {
    const reportLink = document.getElementById("reportDownload");
    reportLink.href = `${API_BASE}/api/report/${lat}/${lon}?name=${encodeURIComponent(name)}`;
    reportLink.style.display = "inline-block";

    const mapFrame = document.getElementById("mapFrame");
    const mapContainer = document.getElementById("mapContainer");
    mapFrame.src = `${API_BASE}/api/map/${lat}/${lon}`;
}

(function initMapToggle() {
    const btn = document.getElementById("toggleMapBtn");
    const mapContainer = document.getElementById("mapContainer");
    if (btn && mapContainer) {
        btn.addEventListener("click", function () {
            mapContainer.classList.toggle("hidden");
            this.textContent = mapContainer.classList.contains("hidden") ? "Show Interactive Map" : "Hide Map";
        });
    }
})();

function renderTrendAnalysis(data) {
    const statsEl = document.getElementById("trendStats");
    const chartEl = document.getElementById("trendChart");

    if (data.error) {
        statsEl.innerHTML = `<p>${data.error}</p>`;
        chartEl.innerHTML = "";
        const rainfallEl = document.getElementById("rainfallChart");
        if (rainfallEl) rainfallEl.innerHTML = "";
        return;
    }

    const s = data.stats || {};
    const dir = data.trend_direction || "neutral";
    const dirClass = dir === "warming" ? "warming" : dir === "cooling" ? "cooling" : "neutral";

    statsEl.innerHTML = `
        <div class="stat-badge">
            <span class="label">Mean temp</span><br><span class="value">${s.mean_temp?.toFixed(1) ?? "-"}°C</span>
        </div>
        <div class="stat-badge">
            <span class="label">Trend (per decade)</span><br><span class="value ${dirClass}">${s.temp_trend_per_decade_c ?? "-"}°C</span>
        </div>
        <div class="stat-badge">
            <span class="label">Total precipitation</span><br><span class="value">${s.total_precipitation?.toFixed(0) ?? "-"} mm</span>
        </div>
        <div class="stat-badge">
            <span class="label">Days ≥30°C</span><br><span class="value">${s.hot_days_30c ?? "-"}</span>
        </div>`;

    const td = data.trend_data;
    if (td && td.dates && td.temp_mean) {
        Plotly.newPlot(chartEl, [
            { x: td.dates, y: td.temp_mean, type: "scatter", mode: "lines", name: "Mean temp", line: { color: "#58a6ff", width: 1.5 } },
            { x: td.dates, y: td.trend, type: "scatter", mode: "lines", name: "Trend", line: { color: "#f85149", width: 2, dash: "dash" } },
        ], {
            margin: { t: 20, r: 20, b: 40, l: 50 },
            paper_bgcolor: "transparent",
            plot_bgcolor: "transparent",
            font: { color: "#8b949e", size: 11 },
            xaxis: { gridcolor: "#30363d", tickformat: "%b %Y" },
            yaxis: { gridcolor: "#30363d", title: "°C" },
            showlegend: true,
            legend: { x: 0, y: 1.1, orientation: "h" },
        }, { responsive: true });
    }
    if (td && td.dates && td.precipitation) {
        const rainfallEl = document.getElementById("rainfallChart");
        if (rainfallEl) {
            Plotly.newPlot(rainfallEl, [{
                x: td.dates, y: td.precipitation, type: "scatter", mode: "lines",
                name: "Rainfall", line: { color: "#3fb950", width: 1.5 },
            }], {
                margin: { t: 20, r: 20, b: 40, l: 50 },
                paper_bgcolor: "transparent",
                plot_bgcolor: "transparent",
                font: { color: "#8b949e", size: 11 },
                xaxis: { gridcolor: "#30363d", tickformat: "%b %Y" },
                yaxis: { gridcolor: "#30363d", title: "mm" },
                showlegend: false,
            }, { responsive: true });
        }
    }

    const fc = data.forecast;
    if (fc && fc.dates && fc.temp) {
        const forecastEl = document.getElementById("forecastChart");
        Plotly.newPlot(forecastEl, [{
            x: fc.dates, y: fc.temp, type: "scatter", mode: "lines+markers",
            name: "Forecast", line: { color: "#3fb950", width: 2 }, marker: { size: 4 },
        }], {
            margin: { t: 20, r: 20, b: 40, l: 50 },
            paper_bgcolor: "transparent",
            plot_bgcolor: "transparent",
            font: { color: "#8b949e", size: 11 },
            xaxis: { gridcolor: "#30363d", tickformat: "%d %b" },
            yaxis: { gridcolor: "#30363d", title: "°C" },
            showlegend: false,
        }, { responsive: true });
    }
}

function renderClimateProjections(data) {
    const chartEl = document.getElementById("climateChart");
    if (data.error || !data.daily) {
        chartEl.innerHTML = "<p>Climate projection data not available for this location.</p>";
        return;
    }
    const daily = data.daily;
    const years = daily.time || [];
    const models = Object.keys(daily).filter((k) => k !== "time");
    if (models.length === 0) {
        chartEl.innerHTML = "<p>No climate model data available.</p>";
        return;
    }
    const colors = ["#58a6ff", "#3fb950", "#d29922", "#f85149"];
    const traces = models.map((model, i) => {
        const vals = daily[model];
        if (!vals || !Array.isArray(vals)) return null;
        return {
            x: years, y: vals, type: "scatter", mode: "lines",
            name: model.replace(/_/g, " "), line: { color: colors[i % colors.length], width: 2 },
        };
    }).filter(Boolean);
    if (traces.length === 0) { chartEl.innerHTML = "<p>No valid climate data.</p>"; return; }
    Plotly.newPlot(chartEl, traces, {
        margin: { t: 20, r: 20, b: 40, l: 50 },
        paper_bgcolor: "transparent",
        plot_bgcolor: "transparent",
        font: { color: "#8b949e", size: 11 },
        xaxis: { gridcolor: "#30363d", title: "Year" },
        yaxis: { gridcolor: "#30363d", title: "°C (mean)" },
        showlegend: true,
        legend: { x: 0, y: 1.05, orientation: "h" },
    }, { responsive: true });
}
