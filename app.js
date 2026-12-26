// Project 04: Live Weather Dashboard with Fetch API (Open-Meteo)
// Centralized API endpoints, safe textContent DOM rendering, full error & loading states

const API = {
  geocode: (name) =>
    `https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(name)}`,
  forecast: (lat, lon) =>
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=5&timezone=auto`,
};

const STORAGE_KEY = "last_weather_city";

// Emoji-free WMO weather code mapping + icon category
const WEATHER_CODES = {
  0: { label: "Clear Sky", kind: "clear" },
  1: { label: "Mainly Clear", kind: "clear" },
  2: { label: "Partly Cloudy", kind: "cloudy" },
  3: { label: "Overcast", kind: "cloudy" },
  45: { label: "Foggy", kind: "cloudy" },
  48: { label: "Rime Fog", kind: "cloudy" },
  51: { label: "Light Drizzle", kind: "rain" },
  53: { label: "Drizzle", kind: "rain" },
  55: { label: "Heavy Drizzle", kind: "rain" },
  61: { label: "Light Rain", kind: "rain" },
  63: { label: "Moderate Rain", kind: "rain" },
  65: { label: "Heavy Rain", kind: "rain" },
  71: { label: "Light Snow", kind: "cloudy" },
  73: { label: "Snow", kind: "cloudy" },
  75: { label: "Heavy Snow", kind: "cloudy" },
  80: { label: "Rain Showers", kind: "rain" },
  81: { label: "Heavy Showers", kind: "rain" },
  82: { label: "Violent Showers", kind: "rain" },
  95: { label: "Thunderstorm", kind: "rain" },
  96: { label: "Storm with Hail", kind: "rain" },
  99: { label: "Severe Storm", kind: "rain" },
};

function describeCode(code) {
  return WEATHER_CODES[code] || { label: "Variable Weather", kind: "cloudy" };
}

// DOM references
const form = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const searchBtn = document.getElementById("search-btn");
const statusEl = document.getElementById("status");
const currentSection = document.getElementById("current-section");
const forecastSection = document.getElementById("forecast-section");
const forecastGrid = document.getElementById("forecast-grid");
const weatherBuddy = document.getElementById("weather-buddy");
const buddyNote = document.getElementById("buddy-note");
const quickCities = document.querySelector(".quick-cities");

function setBuddy(mood, text) {
  weatherBuddy.className = `weather-buddy mood-${mood}`;
  buddyNote.textContent = text;
}

function setStatus(msg, type = "") {
  statusEl.textContent = msg;
  statusEl.className = `status-bar${type ? ` is-${type}` : ""}`;
}

/**
 * Creates a crisp inline SVG weather icon using SVG DOM nodes (no innerHTML).
 */
function createWeatherIcon(kind, size = 44) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("day-icon");

  if (kind === "clear") {
    const circle = document.createElementNS(ns, "circle");
    circle.setAttribute("cx", "24");
    circle.setAttribute("cy", "24");
    circle.setAttribute("r", "10");
    circle.setAttribute("fill", "#f59e0b");
    svg.append(circle);

    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", String(24 + Math.cos(angle) * 14));
      line.setAttribute("y1", String(24 + Math.sin(angle) * 14));
      line.setAttribute("x2", String(24 + Math.cos(angle) * 18));
      line.setAttribute("y2", String(24 + Math.sin(angle) * 18));
      line.setAttribute("stroke", "#f59e0b");
      line.setAttribute("stroke-width", "2.6");
      line.setAttribute("stroke-linecap", "round");
      svg.append(line);
    }
  } else if (kind === "rain") {
    const cloud = document.createElementNS(ns, "path");
    cloud.setAttribute("d", "M14 28h20a7 7 0 0 0 1-13.9A9 9 0 0 0 17.4 12a7.5 7.5 0 0 0-3.4 16z");
    cloud.setAttribute("fill", "#64748b");
    svg.append(cloud);

    [18, 25, 32].forEach((x) => {
      const drop = document.createElementNS(ns, "line");
      drop.setAttribute("x1", String(x));
      drop.setAttribute("y1", "32");
      drop.setAttribute("x2", String(x - 2));
      drop.setAttribute("y2", "39");
      drop.setAttribute("stroke", "#0284c7");
      drop.setAttribute("stroke-width", "2.6");
      drop.setAttribute("stroke-linecap", "round");
      svg.append(drop);
    });
  } else {
    const sun = document.createElementNS(ns, "circle");
    sun.setAttribute("cx", "18");
    sun.setAttribute("cy", "17");
    sun.setAttribute("r", "7");
    sun.setAttribute("fill", "#fbbf24");
    svg.append(sun);

    const cloud = document.createElementNS(ns, "path");
    cloud.setAttribute("d", "M15 33h20a7 7 0 0 0 1-13.9A9 9 0 0 0 18.4 17a7.5 7.5 0 0 0-3.4 16z");
    cloud.setAttribute("fill", "#94a3b8");
    svg.append(cloud);
  }
  return svg;
}

async function findCity(name) {
  let res;
  try {
    res = await fetch(API.geocode(name));
  } catch (err) {
    throw new Error("Network problem — please check your internet connection.");
  }
  if (!res.ok) throw new Error("The city search service is not responding.");
  const data = await res.json();
  if (!data.results || data.results.length === 0) {
    throw new Error(`City "${name}" not found. Please check the spelling.`);
  }
  const c = data.results[0];
  return {
    name: c.name,
    admin: c.admin1 || "",
    country: c.country || "",
    lat: c.latitude,
    lon: c.longitude,
  };
}

async function getWeather(lat, lon) {
  let res;
  try {
    res = await fetch(API.forecast(lat, lon));
  } catch (err) {
    throw new Error("Network problem — could not reach the weather server.");
  }
  if (!res.ok) throw new Error("Could not load forecast data right now.");
  return res.json();
}

function renderCurrent(city, weather) {
  currentSection.textContent = "";
  const cur = weather.current;
  const info = describeCode(cur.weather_code);

  const grid = document.createElement("div");
  grid.className = "current-grid";

  const left = document.createElement("div");
  const title = document.createElement("h2");
  title.id = "city-name";
  title.className = "city-title";
  title.textContent = [city.name, city.admin, city.country].filter(Boolean).join(", ");

  const sub = document.createElement("p");
  sub.className = "city-sub";
  sub.textContent = `Updated ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

  const tempRow = document.createElement("div");
  tempRow.className = "temp-row";
  const icon = createWeatherIcon(info.kind, 56);
  const temp = document.createElement("p");
  temp.className = "temp-big";
  temp.textContent = `${Math.round(cur.temperature_2m)}°C`;

  const pill = document.createElement("span");
  pill.className = "condition-pill";
  pill.textContent = info.label;

  tempRow.append(icon, temp, pill);
  left.append(title, sub, tempRow);

  const metrics = document.createElement("div");
  metrics.className = "metrics-grid";

  const items = [
    ["Feels Like", `${Math.round(cur.apparent_temperature)}°C`],
    ["Humidity", `${Math.round(cur.relative_humidity_2m)}%`],
    ["Wind", `${Math.round(cur.wind_speed_10m)} km/h`],
  ];

  items.forEach(([label, val]) => {
    const box = document.createElement("div");
    box.className = "metric-box";
    const l = document.createElement("span");
    l.className = "metric-label";
    l.textContent = label;
    const v = document.createElement("span");
    v.className = "metric-val";
    v.textContent = val;
    box.append(l, v);
    metrics.append(box);
  });

  grid.append(left, metrics);
  currentSection.append(grid);
  currentSection.hidden = false;

  if (info.kind === "clear") {
    setBuddy("clear", `${city.name} is bright and clear — sunglasses on!`);
  } else if (info.kind === "rain") {
    setBuddy("rain", `Rain expected in ${city.name} — grab an umbrella!`);
  } else {
    setBuddy("idle", `${info.label} in ${city.name} — comfortable vibes!`);
  }
}

function renderForecast(weather) {
  forecastGrid.textContent = "";
  const d = weather.daily;
  const frag = document.createDocumentFragment();

  d.time.forEach((dateStr, idx) => {
    const info = describeCode(d.weather_code[idx]);
    const card = document.createElement("article");
    card.className = "day-card";

    const dayLabel = document.createElement("p");
    dayLabel.className = "day-name";
    const parsedDate = new Date(`${dateStr}T00:00:00`);
    dayLabel.textContent =
      idx === 0
        ? "Today"
        : parsedDate.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

    const icon = createWeatherIcon(info.kind, 42);

    const cond = document.createElement("p");
    cond.className = "day-cond";
    cond.textContent = info.label;

    const temps = document.createElement("p");
    temps.className = "day-temps";
    const maxSpan = document.createElement("span");
    maxSpan.textContent = `${Math.round(d.temperature_2m_max[idx])}°`;
    const minSpan = document.createElement("span");
    minSpan.className = "temp-min";
    minSpan.textContent = `/ ${Math.round(d.temperature_2m_min[idx])}°`;
    temps.append(maxSpan, minSpan);

    card.append(dayLabel, icon, cond, temps);
    frag.append(card);
  });

  forecastGrid.append(frag);
  forecastSection.hidden = false;
}

async function searchWeather(cityName) {
  const cleanName = cityName.trim();
  if (!cleanName) {
    setStatus("Please type a city name before searching.", "error");
    setBuddy("error", "Oops! Enter a city name first.");
    cityInput.focus();
    return;
  }

  searchBtn.disabled = true;
  searchBtn.textContent = "Loading...";
  setStatus(`Fetching live weather for ${cleanName}...`, "loading");
  setBuddy("idle", `Scanning live skies over ${cleanName}...`);

  try {
    const city = await findCity(cleanName);
    const weather = await getWeather(city.lat, city.lon);
    renderCurrent(city, weather);
    renderForecast(weather);
    setStatus(`Showing live weather for ${city.name}, ${city.country}.`);
    try {
      localStorage.setItem(STORAGE_KEY, city.name);
    } catch (e) {
      // Ignore storage quota errors
    }
  } catch (err) {
    currentSection.hidden = true;
    forecastSection.hidden = true;
    setStatus(err.message || "Something went wrong.", "error");
    setBuddy("error", "Could not find that city — try another name!");
  } finally {
    searchBtn.disabled = false;
    searchBtn.textContent = "Search Weather";
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  searchWeather(cityInput.value);
});

quickCities.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-city]");
  if (!btn) return;
  cityInput.value = btn.dataset.city;
  searchWeather(btn.dataset.city);
});

// Load last remembered city on startup
try {
  const savedCity = localStorage.getItem(STORAGE_KEY);
  if (savedCity && savedCity.trim()) {
    cityInput.value = savedCity;
    searchWeather(savedCity);
  }
} catch (e) {
  // Safe fallback if localStorage is blocked
}
