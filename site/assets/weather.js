// Weather tab: the full picture for any district capital, town, or the visitor's own location.
import { fill, fitSoon } from "./fit.js?v=dev";
import { tr, t, addNames, LANG } from "./i18n.js?v=dev";
import { addVoice, placeFinder } from "./voicebtn.js?v=dev";
import { twins, rank } from "./twins.js?v=dev";
// Everything is fetched live in the browser from free, keyless services, and each card names its source:
//   Open-Meteo Forecast (ECMWF and other national models), Air Quality (Copernicus CAMS),
//   Flood (Copernicus GloFAS), Marine; plus our own model's chance of rain and GDACS cyclones (nightly).
import { bars } from "./charts.js?v=dev";
import { satRain, airportNear, heatIndex } from "./satrain.js?v=dev";
import { riverStatus, RIVER_RULE } from "./rivers.js?v=dev";

const OM = "https://api.open-meteo.com/v1/forecast";
const AQ = "https://air-quality-api.open-meteo.com/v1/air-quality";
const FLOOD = "https://flood-api.open-meteo.com/v1/flood";
const MARINE = "https://marine-api.open-meteo.com/v1/marine";
const ENS = "https://ensemble-api.open-meteo.com/v1/ensemble";
const TZ = "Asia/Colombo";
const $ = id => document.getElementById(id);
const pct = x => (x == null ? "–" : `${Math.round(100 * x)}%`);
const chance = x => x == null ? "–" : x >= 0.995 ? "99%+" : x > 0 && x < 0.005 ? "<1%" : pct(x);   // a forecast chance, never 100% or 0%
const r0 = x => (x == null ? "–" : Math.round(x));
const r1 = x => (x == null ? "–" : (Math.round(x * 10) / 10).toString());

// WMO weather codes -> words + a simple symbol.
const WMO = {
  0: ["Clear sky", "☀️"], 1: ["Mainly clear", "🌤️"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁️"],
  45: ["Fog", "🌫️"], 48: ["Fog", "🌫️"], 51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Heavy drizzle", "🌧️"],
  61: ["Light rain", "🌦️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"], 80: ["Light showers", "🌦️"],
  81: ["Showers", "🌧️"], 82: ["Violent showers", "⛈️"], 95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm, hail", "⛈️"], 99: ["Thunderstorm, hail", "⛈️"],
};
const wmo = c => WMO[c] || ["–", ""];
// After sunset the same words, without a sun in the picture: a clear night shows tonight's real moon (stars at new moon).
const night = icon => icon === "☀️" || icon === "🌤️" ? (moon().icon === "🌑" ? "✨" : moon().icon) : { "⛅": "☁️", "🌦️": "🌧️" }[icon] ?? icon;
const compass = d => d == null ? "" : ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(d / 45) % 8];

// Status scales (colour always comes with a label).
const STATUS = { neutral: "var(--neutral)", good: "var(--good)", warning: "var(--warning)", serious: "var(--serious)", critical: "var(--critical)" };
const badge = (level, text) => `<span class="status"><span class="dot" style="background:${STATUS[level]}"></span>${text}</span>`;

function aqiLevel(a) {  // US EPA AQI categories
  if (a == null) return ["good", "–", ""];
  if (a <= 50) return ["good", "Good", "Fine for most people over the wider area. Close to a busy road, factory or fire it can be worse."];
  if (a <= 100) return ["warning", "Moderate", "Fine for most people. Unusually sensitive people may want to cut back long or heavy outdoor exertion."];
  if (a <= 150) return ["serious", "Unhealthy for sensitive groups", "Children, older adults and people with asthma or heart or lung disease should reduce long or heavy outdoor exertion."];
  if (a <= 200) return ["critical", "Unhealthy", "Everyone should reduce long or heavy outdoor exertion; sensitive groups should avoid it."];
  if (a <= 300) return ["critical", "Very unhealthy", "Avoid long or heavy outdoor exertion. Sensitive groups should stay indoors."];
  return ["critical", "Hazardous", "Everyone should avoid outdoor exertion."];
}
function uvLevel(u) {  // WHO UV index bands
  if (u == null) return ["good", "–", ""];
  if (u < 3) return ["good", "Low", "No protection needed."];
  if (u < 6) return ["warning", "Moderate", "Shade around midday; hat and sunscreen."];
  if (u < 8) return ["serious", "High", "Shade 10am–3pm, cover up, SPF 30+."];
  if (u < 11) return ["critical", "Very high", "Avoid the midday sun; full protection."];
  return ["critical", "Extreme", "Stay out of the sun around midday."];
}
function heatLevel(t) {  // feels-like temperature, after the US NWS heat index bands
  if (t == null) return ["good", "–", ""];
  if (t < 27) return ["good", "Comfortable", ""];
  if (t < 32) return ["warning", "Caution", "Fatigue is possible with long exposure and activity. Drink water."];
  if (t < 41) return ["serious", "Extreme caution", "Heat cramps and exhaustion are possible. Rest in shade, drink often."];
  if (t < 54) return ["critical", "Danger", "Heat exhaustion likely, heatstroke possible. Limit outdoor work."];
  return ["critical", "Extreme danger", "Heatstroke likely. Avoid exertion outdoors."];
}

// Moon: mean synodic month from a known new moon (2000-01-06 18:14 UTC). Good to about a day.
const SYNODIC = 29.530588853, NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
function moon(d = new Date()) {
  const age = (((d - NEW_MOON) / 864e5) % SYNODIC + SYNODIC) % SYNODIC;
  const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
  const icons = ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"];
  const i = Math.round(age / SYNODIC * 8) % 8;
  const toFull = ((SYNODIC / 2 - age) % SYNODIC + SYNODIC) % SYNODIC;
  const nextFull = new Date(d.getTime() + toFull * 864e5);
  return { name: names[i], icon: icons[i], illum: (1 - Math.cos(2 * Math.PI * age / SYNODIC)) / 2, nextFull };
}

const fmtTime = s => s ? new Date(s).toLocaleTimeString((window.LOC || "en-GB"), { hour: "2-digit", minute: "2-digit" }) : "–";
const fmtDay = (s, i) => i === 0 ? "Today" : i === 1 ? "Tomorrow" : new Date(s + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short", day: "numeric" });
const q = (base, params) => fetch(`${base}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.json() : Promise.reject(r.status));

let state, places = [], built = false, cyclones = null, current = null;
// GDACS's words go into the page as text only, and its links only to GDACS.
const safeCyclones = c => c && { ...c, events: (c.events || []).map(e => ({ ...Object.fromEntries(Object.entries(e).map(([k, v]) => [k, typeof v === "string" && k !== "url" ? v.replace(/[<>"'`]/g, "") : v])),
  url: /^https:\/\/(www\.)?gdacs\.org\/[^\s"'<>]*$/.test(e.url) ? e.url : null })) };

const title = k => k.split("_").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");

function placeList(gaz, townList) {
  const caps = state.meta.towns.map(t => ({ id: `d:${t.key}`, name: t.name, lat: t.lat, lon: t.lon, district: t.key,
    label: `${t.name} — ${t.name} District (capital)`, alt: "" }));
  let rows = gaz?.rows || (townList || []).map(p => [p.name, "", "", p.district, "", p.lat, p.lon]);
  const seen = {}, known = new Set(gaz?.towns);
  for (const r of rows) seen[`${r[0]}|${r[3]}`] = (seen[`${r[0]}|${r[3]}`] || 0) + 1;
  const ps = rows.map(([name, si, ta, district, postcode, lat, lon, src], n) => {
    const dup = seen[`${name}|${district}`] > 1;
    return { id: `g:${name}|${district}|${postcode}|${lat}`, name, lat, lon, district, osm: src === "o" || src === "g", gn: src === "g", town1: known.has(n), si, ta,
             label: `${name}${dup ? ` (${postcode || lat.toFixed(2) + "°N"})` : ""} — ${title(district)} District`, alt: [si, ta].filter(Boolean).join(" · ") };
  });
  // A postal/OSM entry for a district capital itself (same name, within 3 km) would just duplicate it.
  const near = (a, b) => Math.abs(a.lat - b.lat) < 0.03 && Math.abs(a.lon - b.lon) < 0.03;
  const keep = ps.filter(p => !caps.some(c => c.name.toLowerCase() === p.name.toLowerCase() && near(c, p)));
  for (const c of caps) {  // lend the capital its Sinhala/Tamil names
    const twin = ps.find(p => p.name.toLowerCase() === c.name.toLowerCase() && near(c, p) && (p.si || p.ta));
    if (twin) { c.si = twin.si; c.ta = twin.ta; c.alt = twin.alt; }
  }
  // Gampaha District's forecast point is in the middle of the district, about 14 km from the town: "Gampaha" means the town.
  const main = caps.map(c => {
    if (keep.length < 1000) return c;
    const town = keep.find(p => !p.osm && p.name === c.name && p.district === c.district);
    if (!town || Math.hypot(town.lat - c.lat, town.lon - c.lon) < 0.05) return c;
    keep.splice(keep.indexOf(town), 1);
    return { ...town, label: c.label, main: true };
  });
  return [...main, ...keep];
}

const LAST = "lw-weather-place";
const remember = id => { try { localStorage.setItem(LAST, id); } catch {} };
const recall = () => { try { return localStorage.getItem(LAST); } catch { return null; } };

// Lower-case, drop Latin accents, keep letters, digits and combining marks (Sinhala/Tamil vowel signs matter).
const fold = t => (t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}\p{M}]/gu, "")
  // English spellings of Sinhala/Tamil names vary: Thudella/Tudella, Kapuwaththa/Kapuwatta, Kandy/Kandi…
  .replace(/([a-z])h/g, (m, c) => "tdkgbpc".includes(c) ? c : m).replace(/([a-z])\1+/g, "$1").replace(/v/g, "w");
// What people call a place when it isn't its written name: everybody says "Nuwara" and means Kandy.
export const ALSO = {
  "Kandy|kandy": ["Nuwara", "නුවර", "நுவர"],
  "Trincomalee|trincomalee": ["Trinco", "තිරිකුණාමලය", "ත්‍රිකුණාමළය", "ට්‍රින්කෝ", "திருமலை"],
  "Batticaloa|batticaloa": ["Batti", "மட்டு"],
  "Jaffna|jaffna": ["Yalpanam", "யாழ்"],
  // Other Sinhala spellings in use (post office, Ministry or everyday)
  "Kelaniya|gampaha": ["කැලණිය"], "Mutur|trincomalee": ["මුතුර්", "මුතූර්", "මුත්තූර්"], "Giriulla|kurunegala": ["ගිරිඋල්ල"],
  "Nallur|jaffna": ["නල්ලුර්"], "Vavuniya|vavuniya": ["වව්නියාව", "වවුනියා"], "Kilinochchi|kilinochchi": ["කිළිනොච්චි", "කිලිනොච්චි"],
  "Mullaitivu|mullaitivu": ["මුලතිවු"], "Arugam Bay|ampara": ["ආරුගම", "ආරුගම්බේ"], "Talpe|galle": ["තල්පේ"], "Pallekele|kandy": ["පල්ලෙකැලේ"], "Pallekele|kurunegala": ["පල්ලෙකැලේ"],
};
function populateSelect() {
  for (const p of places) { p.also = ALSO[`${p.name}|${p.district}`] || []; p._k = [p.name, p.si, p.ta, ...p.also].map(fold); }
}

function search(qs) {
  const q = fold(qs);
  if (!q) return [];
  const hits = [];
  for (const p of places) {
    let score = -1;
    for (const k of p._k) {
      if (!k) continue;
      if (k === q) score = Math.max(score, 3);
      else if (k.startsWith(q)) score = Math.max(score, 2);
      else if (k.includes(q)) score = Math.max(score, 1);
    }
    if (score < 0) continue;
    // capitals first, then known towns, postal towns and villages
    hits.push([score * 10 + rank(p), p]);
  }
  return hits.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length).slice(0, 12).map(h => h[1]);
}

let sugg = [], sel = -1;
function showSuggestions(list) {
  const tw = twins(list, places); list = tw.list;
  sugg = list; sel = list.length ? 0 : -1;
  const box = $("wx-suggest");
  box.innerHTML = list.map((p, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${i === sel}">
    <span>${p.name}</span> <span class="muted small">${title(p.district)} District${p.alt ? " · " + p.alt : ""}${p.gn ? " · GN division" : p.osm && !p.town1 ? " · village" : ""}</span>${tw.note(p) ? ` <span class="muted small">· ${tw.note(p)}</span>` : ""}</button>`).join("")
    || ($("wx-place").value.trim() ? `<div class="muted small" style="padding:8px 10px">No match. Try another spelling, or use your location.</div>` : "");
  box.style.display = box.innerHTML ? "" : "none";
}
function highlight(i) {
  sel = i;
  [...$("wx-suggest").children].forEach((b, j) => b.setAttribute?.("aria-selected", j === i));
}

// What the search box shows. The English label stays the stored one, so a remembered place still opens in any language.
const shown = p => {
  if (LANG !== "si") return p.label;
  const extra = p.label.match(/ \(([^)]*)\) — /);   // postcode or latitude, when two places share a name
  return `${p.si || t(p.name)}${extra ? ` (${extra[1]})` : ""} — ${t(title(p.district))} දිස්ත්‍රික්කය${p.label.endsWith("(capital)") ? " (ප්‍රධාන නගරය)" : ""}`;
};
const byLabel = label => places.find(p => p.label === label);
// A place remembered from last time whose district was corrected since: the same name, if only one town has it.
const byOldLabel = label => {
  const name = (label || "").split(" — ")[0].replace(/ \([\d.°N]+\)$/, ""), same = places.filter(p => p.name === name), towns = same.filter(p => !p.osm);
  const here = same.filter(p => (label || "").includes(` — ${title(p.district)} District`));   // listed twice before, once now
  return here.length === 1 ? here[0] : same.length === 1 ? same[0] : towns.length === 1 ? towns[0] : null;
};

function nearestDistrict(lat, lon) {
  let best = null, bd = 1e9;
  for (const p of places.filter(p => p.id.startsWith("d:") || p.id.startsWith("g:"))) { const d = (p.lat - lat) ** 2 + ((p.lon - lon) * Math.cos(lat * Math.PI / 180)) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}

// Every village's own square (0.1°, about 11 km; experiments/village_rain): tonight's file, used only when it is for the
// same day as the main forecast. The square's name is worked out exactly as in lankaweather/village_rain.py.
let villages = null, villagesReady = null;
const squareOf = (lat, lon) => `${Math.floor(lat * 10 + 1e-9)}_${Math.floor(lon * 10 + 1e-9)}`;

function ourForecast(place) {
  const f = state.forecast;
  if (!f || f.target_date < new Date().toLocaleDateString("en-CA", { timeZone: TZ })) return null;   // an evening was missed: never show a day that is over
  const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 111 * Math.cos(a.lat * Math.PI / 180));
  const own = (place.id || "").startsWith("d:") && f.towns.find(t => t.town === place.district);   // a district's main town: its own saved forecast, as on the front page
  if (own) return { row: own, p: own.p_rain, ph: own.p_heavy, clim: own.p_clim, target: f.target_date, label: own.name };
  const sq = squareOf(place.lat, place.lon), v = villages?.target_date === f.target_date ? villages.squares[sq] : null;
  if (v) { const row = { p_rain: v[0], p_10: v[1], p_25: v[2], p_heavy: v[3] };
    return { row, square: true, p: row.p_rain, ph: row.p_heavy, target: f.target_date, label: `${place.name} (11 km)` }; }
  let best = null, bd = 8;
  for (const p of f.places || []) { const d = km(place, p); if (d < bd) { bd = d; best = p; } }
  // a forecast town in the village's own square, even if it is a little over 8 km away
  if (!best) for (const p of [...f.places || [], ...state.meta.towns.map(t => ({ ...t, ...f.towns.find(x => x.town === t.key) }))]) if (squareOf(p.lat, p.lon) === sq) { const d = km(place, p); if (p.p_rain != null && (!best || d < bd)) { bd = d; best = p; } }
  if (best) return { row: best, from: best.name === place.name ? null : best.name, km: Math.max(1, Math.round(bd)), p: best.p_rain, ph: best.p_heavy, target: f.target_date,
    label: best.name === place.name ? best.name : `${best.name} (${bd < 1 ? "<1" : Math.round(bd)} km)` };
  const d = f.towns.find(t => t.town === place.district);
  return d ? { row: d, district: d.name, p: d.p_rain, ph: d.p_heavy, clim: d.p_clim, target: f.target_date, label: `${d.name} district` } : null;
}

// "Feels like" is the US heat index everywhere on this tab, the same as for the airport reading and the heat labels,
// worked out here from temperature and humidity (experiments/feels_like_v2). Open-Meteo's own figure stays only if humidity is missing.
function oneRecipe(f) {
  if (!f) return;
  const c = f.current, h = f.hourly, d = f.daily;
  if (c?.temperature_2m != null && c.dew_point_2m != null) c.apparent_temperature = heatIndex(c.temperature_2m, c.dew_point_2m);
  if (!h?.dew_point_2m) return;
  h.apparent_temperature = h.time.map((_, i) => h.temperature_2m[i] == null || h.dew_point_2m[i] == null ? h.apparent_temperature[i] : heatIndex(h.temperature_2m[i], h.dew_point_2m[i]));
  if (d?.time) d.apparent_temperature_max = d.time.map((day, j) => {
    const v = h.apparent_temperature.filter((x, i) => x != null && h.time[i].slice(0, 10) === day);
    return v.length >= 20 ? Math.max(...v) : d.apparent_temperature_max[j];
  });
}

// quiet: the same place again with fresh numbers (page left open). Nothing is blanked, and a part whose service fails
// keeps what it shows: the card always says the time its numbers are for.
async function load(place, quiet = false) {
  await villagesReady;
  addNames([place.name, place.name?.split(" · ")[0], place.name?.split(",")[0]]);   // so sentences naming this place still match their translation
  current = place;
  const panels = ["wx-now", "wx-times", "wx-farm", "wx-hourly", "wx-daily", "wx-air", "wx-health", "wx-sun", "wx-sea", "wx-river"];
  if (!quiet) panels.forEach(id => $(id).innerHTML = `<p class="muted small">Loading…</p>`);
  const open = quiet ? panels.filter(id => $(id).querySelector("details")?.open) : [];
  const common = { latitude: place.lat, longitude: place.lon, timezone: TZ };
  const here = () => current === place;   // false once the visitor has picked another place
  const ok = p => p.catch(() => undefined);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // Each part appears as soon as its own service answers: one slow service must not hold up the whole page.
  const [fcP, aqP, flP, mrP] = [
    q(OM, { ...common, forecast_days: 7,
      current: "temperature_2m,dew_point_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,is_day",
      hourly: "temperature_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,uv_index,cape",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_sum,precipitation_probability_max,uv_index_max,sunrise,sunset,daylight_duration,sunshine_duration,shortwave_radiation_sum,wind_speed_10m_max" }),
    q(AQ, { ...common, forecast_days: 4, current: "us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,dust", hourly: "us_aqi" }),
    q(FLOOD, { latitude: place.lat, longitude: place.lon, forecast_days: 10, past_days: 7,
      daily: "river_discharge,river_discharge_mean,river_discharge_p75,river_discharge_max" }),
    q(MARINE, { ...common, forecast_days: 3, current: "wave_height,wave_direction,wave_period,sea_surface_temperature", daily: "wave_height_max" }),
  ].map(ok);
  // ECMWF's 51-member ensemble: share of members with >= 1 mm over the whole day, the same question ours answers.
  const ens = () => q(ENS, { ...common, models: "ecmwf_ifs025", hourly: "precipitation", forecast_days: 3 });
  const enP = ok(ens().catch(() => wait(1500).then(ens)));   // it sometimes fails: one more try
  const fc = { value: await fcP };
  if (!here() || (quiet && !fc.value)) return false;
  oneRecipe(fc.value);
  // Start every box at today's Sri Lankan date: just after midnight the service has been seen to answer with a
  // list that still begins on yesterday, and the boxes call their first day "Today" (20 Dec 2026, 00:20).
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const d0 = fc.value?.daily?.time?.indexOf(today) ?? -1;
  if (d0 > 0) for (const k of Object.keys(fc.value.daily)) if (Array.isArray(fc.value.daily[k])) fc.value.daily[k] = fc.value.daily[k].slice(d0);
  renderNow(place, fc.value);
  renderHourly(fc.value);
  renderDaily(fc.value);
  renderFarm(fc.value);
  renderSun(fc.value, place);
  renderCyclones();
  const reopen = () => open.forEach(id => { const d = $(id).querySelector("details"); if (d) d.open = true; });
  reopen();
  enP.then(en => { if (here()) { showEnsemble(place, en); renderTimes(fc.value, en); reopen(); } });
  aqP.then(aq => { if (here() && (aq || !quiet)) { renderAir(aq); renderHealth(fc.value, aq); } });
  mrP.then(mr => { if (here() && (mr || !quiet)) renderSea(mr); });
  flP.then(fl => { if (here() && (fl || !quiet)) renderRiver(fl, place); });
  return !!fc.value;
}

const fail = (id, what) => { $(id).innerHTML = `<p class="muted small">Couldn't load ${what} right now. Try again in a minute.</p>`; };

// Share of ensemble members whose total for the local day reaches the threshold (needs a near-full day of hours).
function ensChance(e, date, mm) {
  const h = e?.hourly; if (!h) return null;
  const idx = h.time.map((t, i) => t.startsWith(date) ? i : -1).filter(i => i >= 0);
  const mem = Object.keys(h).filter(k => k.startsWith("precipitation"));
  const tots = mem.map(k => idx.map(i => h[k][i])).filter(v => v.filter(x => x != null).length >= 20).map(v => v.reduce((a, x) => a + (x || 0), 0));
  return tots.length >= 20 ? { p: tots.filter(t => t >= mm).length / tots.length, n: tots.length } : null;
}

// Our chance is fixed once a day, in the evening; ECMWF's is read live. Say so, because the two can be hours apart.
function issuedNote() {
  const at = state.forecast?.issued_at; if (!at) return "";
  const part = o => new Date(at).toLocaleString("en-GB", { timeZone: TZ, ...o });
  return `<div class="muted small" style="margin-top:4px">${tr("wx_ours_age", "Ours was saved at {t} on {d} {m} and doesn't change; ECMWF's comes from its newest run, so it may know more.",
    { t: part({ hour: "2-digit", minute: "2-digit", hour12: false }), d: part({ day: "numeric" }), m: part({ month: "long" }) })}</div>`;
}

// ECMWF's own chance, beside ours. Left out when its service doesn't answer.
function showEnsemble(place, ens) {
  const ours = ourForecast(place), mm = state.meta?.targets?.rain_mm ?? 1;
  const E = ensChance(ens, ours?.target ?? new Date().toLocaleDateString("en-CA", { timeZone: TZ }), mm);
  if (!ours && $("wx-ecbig")) $("wx-ecbig").textContent = E ? pct(E.p) : "–";
  const line = $("wx-ec"), more = $("wx-ens");
  if (line) line.innerHTML = E ? tr("wx_ec", "ECMWF (Europe) says {b}", { b: pct(E.p) }) : "";
  if (more) more.innerHTML = E ? `the ECMWF ensemble's chance of the same is <b>${pct(E.p)}</b> (${Math.round(E.p * E.n)} of ${E.n} runs reach ${mm} mm).` : tr("wx_ens_none", "ECMWF's own chance isn't available right now.");
}

function renderNow(place, f) {
  if (!f) return fail("wx-now", "the forecast");
  // "Now" shows the model's most likely state (e.g. overcast); this adds the risk for the current hour, as phone
  // weather apps do: the professional forecast's chance of rain this hour, and storms when its signals say so.
  const nowRisk = f => {
    const h = f.hourly, i = h?.time?.indexOf(String(f.current?.time || "").slice(0, 13) + ":00");
    if (!(i >= 0)) return "";
    const pp = h.precipitation_probability?.[i], code = h.weather_code?.[i] ?? 0, cape = h.cape?.[i] ?? 0;
    if (pp == null) return "";
    const storm = code >= 95 || (cape >= 1000 && pp >= 30);
    return `<div class="small" style="margin-top:4px"><span>Chance of rain this hour: <b>${pp}%</b></span>${storm ? ` <span>· ⚡ thunderstorms possible</span>` : ""}</div>`;
  };
  const c = f.current, [word, sunny] = wmo(c.weather_code), icon = c.is_day === 0 ? night(sunny) : sunny, ours = ourForecast(place);
  // Look up the professional forecast for the same date as ours, never by position ("tomorrow").
  const todayISO = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const di = f.daily.time.indexOf(ours ? ours.target : todayISO);
  const proP = di >= 0 ? f.daily.precipitation_probability_max?.[di] : null, proMM = di >= 0 ? f.daily.precipitation_sum?.[di] : null;
  const mm = state.meta?.targets?.rain_mm ?? 1;
  const tomISO = new Date(Date.now() + 864e5).toLocaleDateString("en-CA", { timeZone: TZ });
  const rel = ours ? (ours.target === todayISO ? "today" : ours.target === tomISO ? "tomorrow" : "") : "today";
  const hot = feelsChecked(c.time) && c.apparent_temperature >= 27;
  const hotLine = tr("feels_short", "⚠️ <b>It may feel hotter than this.</b> Keep cool and drink water.");
  // The two things people come for: rain and heat on the forecast day. Rain is our own saved forecast (and says which
  // place it was made for); the temperature is for this very spot.
  const dayWord = rel ? tr("fp_" + rel, rel) : ours ? new Date(ours.target + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short", day: "numeric", month: "short" }) : "";
  const A = state.forecast?.amounts, R = ours?.row;
  let most = "";
  if (R?.p_10 != null && R.p_25 != null && A?.["10"]?.show && A?.["25"]?.show) {
    const a = R.p_rain, b10 = Math.min(R.p_10, a), b50 = Math.min(R.p_heavy, R.p_25, b10);
    most = [[1 - a, tr("fp_dry", "dry")], [a - b10, "1–9.9 mm"], [b10 - b50, "10–49.9 mm"]].sort((x, y) => y[0] - x[0])[0][1];
  }
  const from = !ours ? "" : ours.square ? tr("wx_square", "Our forecast for the 11 km around here · <a href=\"#about\">new, test running</a>") : ours.from ? tr("wx_from", "Our forecast for {name}, {km} km away", { name: ours.from, km: ours.km })
    : ours.district ? tr("wx_from_d", "Our forecast for {name} District's main town: we don't have one for this place yet", { name: ours.district }) : "";
  const hi = di >= 0 ? f.daily.temperature_2m_max?.[di] : null, hiF = di >= 0 ? f.daily.apparent_temperature_max?.[di] : null;
  const boxes = `<div class="fp-two">
      <div class="fp-stat fp-rain"><div class="fp-h">🌧️ ${tr("fp_rain", "Chance of rain {day}", { day: dayWord })}</div><div class="fp-big"${ours ? "" : ' id="wx-ecbig"'}>${ours ? chance(ours.p) : "…"}</div>
        <div class="fp-s">${most ? tr("fp_most", "Most likely: <b>{x}</b>", { x: most }) : ""}</div><div class="fp-n">${ours ? `<div id="wx-ec">&nbsp;</div>` : `<div>${tr("wx_stale", "This is ECMWF's number (Europe). Our own forecast for today didn't arrive; the next one comes this evening.")}</div>`}${from ? `<div>${from}</div>` : ""}</div></div>
      <div class="fp-stat fp-heat"><div class="fp-h">🌡️ ${tr("fp_heat", "Hottest {day}", { day: dayWord })}</div><div class="fp-big">${r0(hi)}°C</div>
        <div class="fp-s">${hiF == null ? "" : tr("fp_feels", "Feels like <b>about {n}°C</b>", { n: r0(hiF) })}</div>${hiF >= 27 ? `<div class="fp-n">${tr("fp_hotter", "It can feel hotter in the sun.")}</div>` : ""}</div>
    </div>`;
  // On top: only what someone needs at a glance. How each number is made, and its limits, are one tap away.
  $("wx-now").innerHTML = `
    <div class="wx-top">
      <div><div class="muted small">${place.name} · now (${fmtTime(c.time)})</div>
        <div style="display:flex;align-items:center;gap:10px"><span style="font-size:46px" aria-hidden="true">${icon}</span>
          <span style="font-size:48px;font-weight:650;letter-spacing:-0.03em">${r0(c.temperature_2m)}°C</span></div>
        <div>${word} · feels like <b>${tr("about_c", "about {n}°C", { n: r0(c.apparent_temperature) })}</b></div><div class="small" id="wx-hotnote" style="margin-top:2px">${hot ? hotLine : ""}</div>${nowRisk(f)}</div>
      ${boxes}
    </div>
    <div class="wx-checks"><div class="small" id="wx-raincheck"></div><div id="wx-measured" class="small"></div><div id="wx-satrain" class="small"></div><div id="wx-airport-top" class="small"></div></div>
    <div class="grid kpis wx-kpis">
        <div class="kpi"><div class="label">Humidity</div><div class="value" style="font-size:20px">${r0(c.relative_humidity_2m)}%</div></div>
        <div class="kpi"><div class="label">Wind</div><div class="value" style="font-size:${LANG === "en" ? "20px" : `${LANG === "ta" ? 12.5 : 15}px;letter-spacing:0;line-height:1.35;overflow-wrap:anywhere`}">${r0(c.wind_speed_10m)} km/h ${compass(c.wind_direction_10m)}</div><div class="note">gusts ${r0(c.wind_gusts_10m)} km/h</div></div>
        <div class="kpi"><div class="label">Cloud cover</div><div class="value" style="font-size:20px">${r0(c.cloud_cover)}%</div></div>
        <div class="kpi"><div class="label">UV index</div><div class="value" style="font-size:20px">${r1(c.uv_index)}</div><div class="note">${uvLevel(c.uv_index)[1]}</div></div>
    </div>
    <details class="small" id="wx-more" style="margin-top:12px"><summary>${tr("wx_more", "About these numbers")}</summary>
    <p style="margin:8px 0 0"><span id="wx-feels-vs">${feelsVs(c)} ${tr("feels_how", "\"Feels like\" is worked out from heat and humidity, not measured.")}</span></p>
    ${hot ? feelsNote(c.apparent_temperature) : ""}
    <p id="wx-airport" style="margin:8px 0 0"></p>
    <p id="wx-satnote" style="margin:8px 0 0;display:none">🛰️ <span>An estimate from space, not radar: light showers are often missed.</span></p>
    ${ours ? `<p style="margin:8px 0 0">🌧️ <span>our model's chance of at least ${mm} mm over the day is <b>${chance(ours.p)}</b>${ours.clim != null ? ` (normal for the date ${pct(ours.clim)})` : ""}</span>;
      <span id="wx-ens">…</span></p>
      <div class="muted" style="margin-top:4px">The 7-day table's “chance of rain” (${proP == null ? "–" : proP + "%"} for this day, with ${proMM == null ? "–" : r1(proMM) + " mm"} expected) measures something else: the highest chance of any rain, even 0.1 mm, in any single hour, so it runs higher and isn't comparable.</div>
      ${issuedNote()}<span class="muted small">${tr("ours_for", "Ours is for {x}. The How Reliable Are We? tab shows how it is tested.", { x: ours.label })}</span>` : ""}
    <p class="muted small" style="margin:8px 0 0">Conditions and forecast: <a href="https://open-meteo.com">Open-Meteo</a> (ECMWF and other national weather models). The model uses its own grid, so "now" means the model's latest estimate, not a station reading.</p></details>`;
  // What the satellite sees right now near this place (EUMETSAT H SAF, as on the Live sky map).
  const sid = place.lat + "," + place.lon;
  $("wx-satrain").dataset.for = sid;
  // A real observation, when an airport that reports the weather is within 25 km.
  airportNear(place.lat, place.lon).then(a => {
    const el = $("wx-airport");
    if (!el || el.dataset.for === "x" || !a || $("wx-satrain")?.dataset.for !== sid) return;
    const at = a.time.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
    // What was really measured there: air temperature and the heat index. Our own "feels like" runs too low.
    // Our own number can be cool while the airport beside it measures real heat (32 = the "extreme caution" label).
    if (a.feels >= 32 && a.feels - c.apparent_temperature >= 2) $("wx-hotnote").innerHTML = hotLine;
    const m = $("wx-measured");
    if (m && a.feels != null) m.innerHTML = tr("measured_heat", "🌡️ <b>Measured at {name}, {at}: {temp}°C, feels like {feels}°C</b> <span class=\"muted small\">({km} km away, in the shade)</span>",
      { name: a.name, at, temp: r0(a.temp), feels: r0(a.feels), km: a.dist });
    el.innerHTML = `✈️ <span>${a.name}</span> (${a.dist} km), ${at}: ` +
      (a.words.length ? a.words.map(w => `<b><span>${w}</span></b>`).join(", ") : a.blank ? `<span>this report leaves out rain and storms</span>` : `<span>no rain or storm reported</span>`) +
      `. <span class="muted">A measured report from the airport.</span>`;
    // Rain or a storm seen at the airport belongs on top; "nothing reported" does not.
    if (a.words.length) $("wx-airport-top").innerHTML = `✈️ <span>${a.name}</span> (${a.dist} km), ${at}: ` + a.words.map(w => `<b><span>${w}</span></b>`).join(", ");
  });
  satRain(place.lat, place.lon).then(s => {
    const el = $("wx-satrain");
    if (!el || el.dataset.for !== sid || !s) return;
    const at = s.time.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
    const mmTxt = v => v < 1 ? v.toFixed(1) : String(Math.round(v));
    const map = ` <a href="#live" id="wx-satmap"><span>See it on the map</span> →</a>`;
    // The forecast model often puts a shower on the wrong village. The satellite can miss light rain, so never "it's dry".
    const check = c.weather_code >= 51 && s.near < 0.2;
    if (check) $("wx-raincheck").innerHTML = `🛰️ <b>${tr("rain_check", "The forecast expects rain now, but the satellite doesn't see it over you yet.")}</b> <span class="muted">(EUMETSAT, ${at})</span>` + map;
    el.innerHTML = check ? "" : (s.near >= 0.2 ? `<span>🛰️ Satellite (EUMETSAT, ${at}): <b>rain near you</b>, up to about ${mmTxt(s.near)} mm/h within 10 km.</span>`
      : s.area >= 0.2 ? `<span>🛰️ Satellite (EUMETSAT, ${at}): <b>rain nearby</b> (within 25 km), not over this spot.</span>`
      : `<span>🛰️ Satellite (EUMETSAT, ${at}): no rain seen within 25 km.</span>`) + map;
    $("wx-satnote").style.display = "";
    // Hand the place to the Live sky tab: it zooms in and marks the 25 km the card checks.
    $("wx-satmap")?.addEventListener("click", () => {
      window.__lwFocus = { lat: place.lat, lon: place.lon, name: (place.name || "").split(" · ")[0] };
    });
  });
}

// Today and tomorrow in four blocks. Rain chance: share of the 51 ECMWF ensemble runs with ≥ 1 mm in the block.
// Thunderstorms: the forecast's own thunderstorm code (95–99) or high storm energy (CAPE) with rain likely.
// There is no free lightning record over Sri Lanka to test this against, so it is labelled as model guidance.
// Hours from the start of the day; the night is the one that follows the evening (00–06 of the next date).
const BLOCKS = [["Morning", 6, 12, "🌅"], ["Afternoon", 12, 18, "☀️"], ["Evening", 18, 24, "🌇"], ["Overnight", 24, 30, "🌙"]];
const hourOf = (t, day) => (Date.parse(t.slice(0, 16) + ":00Z") - Date.parse(day + "T00:00:00Z")) / 3600e3;
function renderTimes(f, e) {
  if (!f) return fail("wx-times", "the forecast by time of day");
  const h = f.hourly, days = f.daily.time.slice(0, 2), now = Date.now();
  const members = e ? Object.keys(e.hourly).filter(k => k.startsWith("precipitation")) : [];
  const cell = (day, [name, a, b, icon]) => {
    const inBlock = t => { const x = hourOf(t, day); return x >= a && x < b; };
    const hrs = h.time.map((t, i) => [t, i]).filter(([t]) => inBlock(t)).map(([, i]) => i);
    const past = Date.parse(`${day}T00:00:00+05:30`) + b * 3600e3 <= now;   // block already over
    const mm = h.time.map((t, i) => [t, i]).filter(([t]) => { const x = hourOf(t, day); return x > a && x <= b; })
      .reduce((s, [, i]) => s + (h.precipitation[i] || 0), 0);
    let p = null, mmE = null;
    if (members.length) {
      // Rain is stamped at the END of its hour ("sum of the preceding hour"): 07:00 holds 06:00–07:00, so a block a–b
      // takes the stamps after a, up to and including b.
      const inRainBlock = t => { const x = hourOf(t, day); return x > a && x <= b; };
      const eh = e.hourly.time.map((t, i) => [t, i]).filter(([t]) => inRainBlock(t)).map(([, i]) => i);
      if (eh.length) {
        const sums = members.map(m => eh.reduce((s, i) => s + (e.hourly[m][i] || 0), 0));
        p = sums.filter(v => v >= 1).length / sums.length;
        mmE = sums.reduce((s, v) => s + v, 0) / sums.length;   // average over the runs: matches the chance
      }
    }
    const code = Math.max(...hrs.map(i => h.weather_code[i] ?? 0)), cape = Math.max(...hrs.map(i => h.cape?.[i] ?? 0));
    const pp = p ?? Math.max(...hrs.map(i => h.precipitation_probability[i] ?? 0)) / 100;
    const thunder = code >= 95 && pp >= 0.5 ? "likely" : (code >= 95 || (cape >= 1000 && pp >= 0.3)) ? "possible" : null;
    const hh = x => String(x % 24).padStart(2, "0") + ":00";
    return { name, icon, span: `${hh(a)}–${hh(b)}`, past, p, mm: mmE ?? mm, thunder };
  };
  const grid = days.map(d => ({ d, cells: BLOCKS.map(B => cell(d, B)) }));
  const anyThunder = grid.flatMap(g => g.cells).some(c => c.thunder && !c.past);
  const col = p => p == null ? "var(--surface-2)" : `color-mix(in oklab, var(--series-1) ${Math.round(8 + 70 * p)}%, var(--surface-2))`;
  $("wx-times").innerHTML = grid.map((g, k) => `<div class="tod-row"><div class="tod-day">${k === 0 ? "Today" : "Tomorrow"}<span class="muted small">${new Date(g.d + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short", day: "numeric", month: "short" })}</span></div>
      ${g.cells.map(c => `<div class="tod-cell${c.past ? " past" : ""}" style="background:${c.past ? "transparent" : col(c.p)}">
        <div class="tod-name">${c.icon} ${c.name}</div>
        <div class="tod-span">${c.span}</div>
        <div class="tod-p">${c.past ? "–" : c.p == null ? "–" : pct(c.p)}</div>
        <div class="tod-mm muted small">${c.past ? "past" : `${r1(c.mm)} mm`}</div>
        ${c.thunder && !c.past ? `<div class="tod-th ${c.thunder}">⚡ Lightning ${c.thunder}</div>` : ""}</div>`).join("")}</div>`).join("") +
    (members.length ? "" : `<p class="small" style="margin:8px 0 0">${tr("tod_backup", "ECMWF's runs aren't available right now, so these chances come from Open-Meteo's hourly forecast (any rain, even 0.1 mm) and run a little high.")}</p>`) +
    (anyThunder ? `<p class="notice" style="margin:10px 0 0;border-left-color:var(--serious)">${tr("lightning", `<b>Lightning safety:</b> when you hear thunder, get inside a building or a closed car. Stay off open paddy fields, beaches and water, away from lone trees and metal fences, and wait 30 minutes after the last thunder. Sri Lanka has one of the world's highest lightning death rates; most victims are outdoors working or walking.`)}</p>` : "") +
    `<details class="small" style="margin-top:8px"><summary>${tr("wx_more", "About these numbers")}</summary><p class="muted small" style="margin:8px 0 0">Chance of at least 1 mm in each block: the share of the 51 ECMWF ensemble runs that give it. Amount: the average over those runs. Lightning: the forecast's thunderstorm signal (thunderstorm weather code, or high storm energy with rain likely); this is model guidance, not tested here, because there's no free lightning record over Sri Lanka to check it against.</p></details>`;
}

function renderHourly(f) {
  if (!f) return fail("wx-hourly", "the hourly forecast");
  const now = Date.now(), h = f.hourly;
  let start = h.time.findIndex(t => new Date(t).getTime() >= now - 3600e3);
  if (start < 0) start = 0;
  const idx = [...Array(48).keys()].map(i => start + i).filter(i => i < h.time.length);
  const cats = idx.map(i => { const d = new Date(h.time[i]); return d.getHours() === 0 ? d.toLocaleDateString((window.LOC || "en-GB"), { weekday: "short" }) : `${d.getHours()}:00`; });
  const tip = i => new Date(h.time[idx[i]]).toLocaleString((window.LOC || "en-GB"), { weekday: "short", hour: "2-digit", minute: "2-digit" });
  $("wx-hourly").innerHTML = `<h3 style="margin:0 0 4px;font-size:15px">Temperature (°C)</h3><div id="wx-h-t"></div>
    <h3 style="margin:14px 0 4px;font-size:15px">Chance of rain (%)</h3><div id="wx-h-p"></div>`;
  // Start compact; fit.js grows both charts to fill the box when the Air quality box beside it is taller.
  fill($("wx-h-t"), ht => bars($("wx-h-t"), { categories: cats, height: ht, fmt: v => v.toFixed(0), tipTitle: tip,
    min: Math.floor(Math.min(...idx.map(i => h.temperature_2m[i])) - 2),
    series: [{ name: "Temperature", color: "var(--series-2)", kind: "line", values: idx.map(i => h.temperature_2m[i]) },
             { name: "Feels like", color: "var(--series-3)", kind: "line", values: idx.map(i => h.apparent_temperature[i]) }] }),
    { base: 130, max: 320, weight: 1.3 });
  fill($("wx-h-p"), hp => bars($("wx-h-p"), { categories: cats, height: hp, fmt: v => v.toFixed(0), min: 0, max: 100, tipTitle: tip,
    series: [{ name: "Chance of rain", color: "var(--series-1)", values: idx.map(i => h.precipitation_probability[i]) }] }),
    { base: 96, max: 260, weight: 1 });
  fitSoon();
}

function renderDaily(f) {
  if (!f) return fail("wx-daily", "the 7-day forecast");
  const d = f.daily;
  $("wx-daily").innerHTML = `<div class="table-scroll"><table class="data"><thead><tr><th>Day</th><th>Sky</th><th class="num">High / low</th><th class="num">Feels like</th>
    <th class="num">Chance of rain</th><th class="num">Rain</th><th class="num">Max wind</th><th class="num">UV</th></tr></thead><tbody>
    ${d.time.map((t, i) => `<tr><td>${fmtDay(t, i)}</td><td>${wmo(d.weather_code[i])[1]} ${wmo(d.weather_code[i])[0]}</td>
      <td class="num"><b>${r0(d.temperature_2m_max[i])}°</b> / ${r0(d.temperature_2m_min[i])}°</td><td class="num">${r0(d.apparent_temperature_max[i])}°</td>
      <td class="num">${d.precipitation_probability_max[i] ?? "–"}%</td><td class="num">${r1(d.precipitation_sum[i])} mm</td>
      <td class="num">${r0(d.wind_speed_10m_max[i])} km/h</td><td class="num">${r1(d.uv_index_max[i])}</td></tr>`).join("")}
    </tbody></table></div><p class="muted small" style="margin:8px 0 0">Source: Open-Meteo (ECMWF and other national weather models). “Chance of rain” is the highest hourly chance of any rain (0.1 mm or more) during the day, not the chance of a wet day.</p>`;
}

// Farming: the week's dry spells (harvesting, drying paddy), calm dry days (spraying) and heavy rain to plan around
// (fertiliser washes off). Simple stated rules on the 7-day forecast, not tested here.
// Seasons: Maha, the main season, with the northeast monsoon (sown about Sept–Oct, harvested Jan–Mar);
// Yala, the minor season, with the southwest monsoon (sown about Apr–May, harvested Aug–Sept).
function renderFarm(f) {
  if (!f) return fail("wx-farm", "the farming outlook");
  const d = f.daily, n = d.time.length;
  const day = i => fmtDay(d.time[i], i);
  const dry = i => (d.precipitation_sum[i] ?? 0) < 1 && (d.precipitation_probability_max[i] ?? 0) < 50;
  const spray = i => dry(i) && (d.wind_speed_10m_max[i] ?? 99) < 15;
  // dry spells of 2+ days
  const spells = [];
  for (let i = 0; i < n;) { if (!dry(i)) { i++; continue; } let j = i; while (j + 1 < n && dry(j + 1)) j++; if (j > i) spells.push([i, j]); i = j + 1; }
  const heavy = d.time.map((_, i) => i).filter(i => (d.precipitation_sum[i] ?? 0) >= 25);
  const m = +new Date().toLocaleDateString("en-GB", { timeZone: TZ, month: "numeric" }) - 1;   // fixed format: read as a number
  const season = m >= 8 || m <= 2
    ? ["Maha", "The main season, with the northeast monsoon. Paddy is usually sown in September–October and harvested from January to March."]
    : ["Yala", "The minor season, with the southwest monsoon. Paddy is usually sown in April–May and harvested in August–September."];
  const line = (icon, title, body) => `<div class="farm-line"><span class="farm-ic" aria-hidden="true">${icon}</span><div><b>${title}</b><div>${body}</div></div></div>`;
  $("wx-farm").innerHTML =
    line("🌾", "Harvesting and drying paddy", spells.length
      ? `Dry spell${spells.length > 1 ? "s" : ""}: ${spells.map(([a, b]) => `<b>${day(a)} – ${day(b)}</b> <span>(${b - a + 1} days)</span>`).join(", ")}.`
      : "No run of two or more dry days in the next week. Keep cut paddy covered.") +
    line("💨", "Spraying", d.time.some((_, i) => spray(i))
      ? `Calm, dry days: <b>${d.time.map((_, i) => i).filter(spray).map(day).join(", ")}</b>. Spray early morning, when winds are lightest.`
      : "No day that's both dry and calm (wind under 15 km/h) in the next week. Spray drift and wash-off are likely.") +
    line("🌧️", "Heavy rain to plan around", heavy.length
      ? `<b>${heavy.map(i => `${day(i)} (${r0(d.precipitation_sum[i])} mm)`).join(", ")}</b>. Avoid applying fertiliser or pesticide in the day or two before; check field drainage.`
      : "No day with 25 mm or more in the next week.") +
    line("📅", `${season[0]} season`, season[1]) +
    `<p class="muted small" style="margin:8px 0 0">Dry day: under 1 mm forecast and under 50% chance of rain in any hour. Calm: maximum wind under 15 km/h. Simple rules on Open-Meteo's 7-day forecast, not tested here; days 5–7 are much less certain. For crop advice, the Department of Agriculture's local officers know your area.</p>`;
}

function renderAir(a) {
  if (!a) return fail("wx-air", "air quality");
  const c = a.current, [lvl, label, advice] = aqiLevel(c.us_aqi);
  // daily max AQI for the next 4 days
  const days = {};
  a.hourly.time.forEach((t, i) => { const k = t.slice(0, 10); days[k] = Math.max(days[k] ?? 0, a.hourly.us_aqi[i] ?? 0); });
  const todayAQ = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const keys = Object.keys(days).filter(k => k >= todayAQ).slice(0, 4);
  $("wx-air").innerHTML = `
    <div style="display:flex;gap:20px;flex-wrap:wrap;align-items:center">
      <div><div class="muted small">US AQI now</div><div style="font-size:40px;font-weight:650">${r0(c.us_aqi)}</div>${badge(lvl, label)}</div>
      <p style="flex:1;min-width:220px;margin:0">${advice}</p>
    </div>
    <p class="small" style="margin:10px 0">${tr("air_local", "🚗 <b>Our number can't see smoke close to you.</b> It is an average over a wide area, so it misses one busy road, factory or rubbish fire. <b>If you can see or smell smoke, trust that, not our number.</b> For sport, keep to the side away from the road and avoid rush hour if you can.")}</p>
    <div class="pairs">
      <div><span>PM2.5 (fine particles)</span><b>${r1(c.pm2_5)} µg/m³</b></div><div><span>PM10</span><b>${r1(c.pm10)} µg/m³</b></div>
      <div><span>Ozone (O₃)</span><b>${r0(c.ozone)} µg/m³</b></div><div><span>Nitrogen dioxide (NO₂)</span><b>${r1(c.nitrogen_dioxide)} µg/m³</b></div>
      <div><span>Sulphur dioxide (SO₂)</span><b>${r1(c.sulphur_dioxide)} µg/m³</b></div><div><span>Carbon monoxide (CO)</span><b>${r0(c.carbon_monoxide)} µg/m³</b></div>
    </div>
    <div class="chips">${keys.map((k, i) => { const [l, n] = aqiLevel(days[k]); return `<div class="card"><div class="muted small">${fmtDay(k, i)}</div><b>${days[k]}</b> ${badge(l, n)}</div>`; }).join("")}</div>
    <p class="muted small" style="margin:8px 0 0">Model estimate from <a href="https://atmosphere.copernicus.eu">Copernicus CAMS</a> (~10–40 km grid) via Open-Meteo, not a ground monitor. City-street pollution can be higher than shown.</p>`;
}

// Checked 29 Dec 2026 (experiments/feels_like_v2): about 3 degrees too low by day against four airports.
// Our own two numbers compared, as shown (whole degrees).
const feelsVs = c => { const d = Math.round(c.apparent_temperature) - Math.round(c.temperature_2m);
  return d > 0 ? tr("feels_warmer", "It feels warmer than the actual temperature.") : d < 0 ? tr("feels_cooler", "It feels cooler than the actual temperature.") : tr("feels_same", "It feels about the same as the actual temperature."); };
// The measured value was higher on at least 7 days in 10 from 07:30 to 20:30, so the "now" card says it only then.
const feelsChecked = time => { const h = +String(time).slice(11, 13); return h >= 8 && h <= 20; };
// Only where it is warm (now, or today's highest in the health table): the four airports checked are all in the lowlands, so there is no evidence for cool hill towns.
const feelsNote = feels => !(feels >= 27) ? "" : `<p class="small" style="margin:10px 0 0">⚠️ <span>${tr("feels_low", "<b>It may feel hotter than the \"feels like\" number above.</b> At four lowland airports the measured heat was about 3 degrees higher by day, on average (2025–26). Take extra care from late morning to mid-afternoon.")}</span> (<a href="https://github.com/X-355/lanka-weather/blob/main/experiments/feels_like_v2/RESULT.md" rel="noopener">details</a>)</p>`;

function renderHealth(f, a) {
  if (!f) return fail("wx-health", "health indices");
  const d = f.daily, c = f.current;
  const heat = heatLevel(d.apparent_temperature_max[0]), uv = uvLevel(d.uv_index_max[0]);
  const aqi = a ? aqiLevel(Math.max(...a.hourly.us_aqi.slice(0, 24).filter(v => v != null))) : null;
  const rainP = d.precipitation_probability_max[0] ?? 0;
  const outdoor = rainP >= 70 || (aqi && aqi[0] === "critical") || heat[0] === "critical" ? ["serious", "Poor"]
    : rainP >= 40 || (aqi && aqi[0] === "serious") || heat[0] === "serious" || d.apparent_temperature_max[0] >= 29 ? ["warning", "Fair"] : ["good", "Good"];   // 29: about 3 more puts it in the hot band
  const laundry = rainP < 30 && c.relative_humidity_2m < 80 ? ["good", "Good"] : rainP < 60 ? ["warning", "Fair"] : ["serious", "Poor"];
  // Mosquito activity rises with warmth, humidity and recent rain (rough guide; relevant to dengue prevention).
  const wetWeek = (f.hourly.precipitation.slice(0, 24).reduce((s, v) => s + (v || 0), 0)) > 1 || rainP >= 50;
  const mosq = d.temperature_2m_max[0] >= 25 && c.relative_humidity_2m >= 70 && wetWeek ? ["serious", "High"]
    : d.temperature_2m_max[0] >= 22 && c.relative_humidity_2m >= 60 ? ["warning", "Moderate"] : ["good", "Low"];
  const rows = [
    ["Heat stress (feels like " + r0(d.apparent_temperature_max[0]) + "°C)", heat],
    ["UV (max " + r1(d.uv_index_max[0]) + ")", uv],
    ["Air quality (worst hour today)", aqi || ["good", "–", ""]],
    ["Outdoor activities", [...outdoor, `Based on rain chance (${rainP}%), heat and air quality.`]],
    ["Drying clothes outside", [...laundry, "Based on rain chance and humidity."]],
    ["Mosquito activity", [...mosq, "Rough guide from warmth, humidity and rain. Clear standing water to help prevent dengue."]],
  ];
  $("wx-health").innerHTML = `<table class="data"><tbody>${rows.map(([n, [l, label, adv]]) =>
    `<tr><td>${n}</td><td style="white-space:nowrap">${badge(l, label)}</td><td class="small muted">${adv || ""}</td></tr>`).join("")}</tbody></table>
    <p class="muted small" style="margin:8px 0 0">Today. These are rules of thumb from the forecast (US NWS heat bands, WHO UV bands, US EPA AQI), not medical advice.</p>${feelsNote(f.daily.apparent_temperature_max[0])}`;
}

// Sunlight on a flat surface tomorrow against a normal day this month (NASA POWER, 2000→, nearest district point):
// the same ratio applies to rooftop solar panels.
function solarVsNormal(f, place) {
  const S = state?.solar, towns = state?.meta?.towns, mj = f?.daily?.shortwave_radiation_sum?.[1];
  if (!S || !towns || mj == null) return null;
  let best = null, bd = 1e9;
  for (const t of towns) { if (!S[t.key]) continue; const d = (t.lat - place.lat) ** 2 + ((t.lon - place.lon) * Math.cos(place.lat * Math.PI / 180)) ** 2; if (d < bd) { bd = d; best = t; } }
  if (!best) return null;
  const month = new Date(f.daily.time[1] + "T00:00").getMonth(), normal = S[best.key].ghi_month[month];
  return { ratio: mj / 3.6 / normal, kwh: mj / 3.6, normal, district: best.name };
}
function renderSun(f, place) {
  const m = moon();
  const d = f?.daily;
  const dl = d ? d.daylight_duration[0] : null;
  const sun = d?.sunshine_duration?.[1], uv = d?.uv_index_max?.[1] == null ? null : Math.round(d.uv_index_max[1]), [uvk, uvl, uvadv] = uvLevel(uv), sv = solarVsNormal(f, place);
  const solarWord = r => r >= 1.05 ? "a sunnier day than normal" : r >= 0.9 ? "about a normal day" : r >= 0.6 ? "a duller day than normal" : "a very dull day";
  $("wx-sun").innerHTML = `<div class="grid kpis">
    <div class="kpi"><div class="label">Sunshine tomorrow</div><div class="value" style="font-size:22px">${sun == null ? "–" : tr("hours_n", "{n} h", { n: (sun / 3600).toFixed(1) })}</div><div class="note">${sun == null || !d.daylight_duration?.[1] ? "" : `of ${(d.daylight_duration[1] / 3600).toFixed(1)} h daylight`}</div></div>
    <div class="kpi"><div class="label">UV tomorrow</div><div class="value" style="font-size:22px">${uv == null ? "–" : `${Math.round(uv)}`}</div><div class="note">${uv == null ? "" : `${badge(uvk, uvl)} <span>${uvadv}</span>`}</div></div>
    <div class="kpi"><div class="label">Solar panels tomorrow</div><div class="value" style="font-size:22px">${sv ? `${Math.round(100 * sv.ratio)}%` : "–"}</div><div class="note">${sv ? `of a normal ${new Date(d.time[1] + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { month: "long" })} day: ${solarWord(sv.ratio)} (${sv.kwh.toFixed(1)} vs ${sv.normal.toFixed(1)} kWh/m² sunlight)` : ""}</div></div>
    <div class="kpi"><div class="label">Sunrise</div><div class="value" style="font-size:22px">${d ? fmtTime(d.sunrise[0]) : "–"}</div></div>
    <div class="kpi"><div class="label">Sunset</div><div class="value" style="font-size:22px">${d ? fmtTime(d.sunset[0]) : "–"}</div><div class="note">${dl ? `${Math.floor(dl / 3600)} h ${Math.round(dl % 3600 / 60)} min of daylight` : ""}</div></div>
    <div class="kpi"><div class="label">Moon</div><div class="value" style="font-size:22px">${m.icon} ${m.name}</div><div class="note">${Math.round(m.illum * 100)}% lit</div></div>
    <div class="kpi"><div class="label">Next full moon (Poya)</div><div class="value" style="font-size:22px">${m.nextFull.toLocaleDateString((window.LOC || "en-GB"), { timeZone: TZ, weekday: "short", day: "numeric", month: "short" })}</div><div class="note">Astronomical estimate; the official Poya holiday can differ by a day.</div></div>
  </div><div id="wx-sun-uv" class="fill-bottom"></div>`;
  // Spare height in this box: the week's peak UV index (WHO: 8–10 very high, 11+ extreme). Hidden if there's no room.
  if (d?.uv_index_max) {
    const days = d.time.map(t => new Date(t + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short" }));
    fill($("wx-sun-uv"), hh => {
      if (hh < 1) return;
      $("wx-sun-uv").innerHTML = `<h3 style="margin:12px 0 2px;font-size:14px">Peak UV index, next 7 days</h3>`;
      const box = document.createElement("div"); $("wx-sun-uv").appendChild(box);
      bars(box, { categories: days, height: Math.max(80, hh - 64), min: 0, fmt: v => v.toFixed(0),
        series: [{ name: "Peak UV index (8–10 very high, 11+ extreme)", color: "var(--series-2)", values: d.uv_index_max }] });
    }, { base: 0, min: 0, max: 320, hideBelow: 150 });
    fitSoon();
  }
}

function renderSea(m) {
  const c = m?.current;
  if (!c || c.wave_height == null) { $("wx-sea-card").style.display = "none"; return; }
  $("wx-sea-card").style.display = "";
  const maxW = Math.max(...(m.daily.wave_height_max || []).filter(v => v != null));
  const lvl = maxW >= 3.5 ? ["critical", "Very rough"] : maxW >= 2.5 ? ["serious", "Rough"] : maxW >= 1.5 ? ["warning", "Moderate"] : ["good", "Calm to slight"];
  $("wx-sea").innerHTML = `<div class="grid kpis">
    <div class="kpi"><div class="label">Waves now</div><div class="value" style="font-size:22px">${r1(c.wave_height)} m</div><div class="note">every ${r0(c.wave_period)} s from the ${compass(c.wave_direction)}</div></div>
    <div class="kpi"><div class="label">Highest waves, next 3 days</div><div class="value" style="font-size:22px">${(Math.floor(maxW * 10 + 1e-9) / 10)} m</div><div class="note">${badge(...lvl)}</div></div>
    <div class="kpi"><div class="label">Sea temperature</div><div class="value" style="font-size:22px">${r1(c.sea_surface_temperature)}°C</div></div>
  </div><p class="muted small" style="margin:8px 0 0">Open-sea wave model (Open-Meteo Marine), not surf at the beach. Fishermen: follow the Department of Meteorology's sea-area warnings.</p>`;
}

function renderRiver(fl, place) {
  const d = fl?.daily;
  if (!d || !d.river_discharge?.some(v => v != null)) {
    $("wx-river").innerHTML = `<p class="muted small">No river data for this spot.</p>`; return;
  }
  const todayIdx = d.time.indexOf(new Date().toLocaleDateString("en-CA", { timeZone: TZ }));
  const i0 = todayIdx >= 0 ? todayIdx : 7;
  const fut = d.river_discharge.slice(i0), peak = Math.max(...fut.filter(v => v != null)), pi = i0 + fut.indexOf(peak);
  const ratio = d.river_discharge_mean[pi] ? peak / d.river_discharge_mean[pi] : null;
  const lvl = riverStatus(peak, d.river_discharge_mean[pi], d.river_discharge_max[pi]);
  $("wx-river").innerHTML = `<p style="margin:0 0 8px">${badge(...lvl)} Peak flow in the next 10 days: <b>${r0(peak)} m³/s</b> on ${new Date(d.time[pi] + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short", day: "numeric", month: "short" })}${ratio ? ` (${ratio.toFixed(1)}× the long-term average for the date)` : ""}.</p><div id="wx-river-chart"></div>
    <p class="muted small" style="margin:8px 0 0">Copernicus <a href="https://global-flood.emergency.copernicus.eu">GloFAS</a> river model, nearest ~5 km river cell to ${place.name}. It may be a small stream rather than the main river, and it is a model, not a gauge. ${RIVER_RULE} For flood warnings, follow the Irrigation Department and the Disaster Management Centre.</p>`;
  fill($("wx-river-chart"), hr => bars($("wx-river-chart"), { categories: d.time.map(t => t.slice(5)), height: hr, fmt: v => v.toFixed(0), yTitle: "m³/s", min: 0,
    series: [{ name: "River flow (past week + forecast)", color: "var(--series-1)", values: d.river_discharge },
             { name: "Long-term average", color: "var(--neutral)", kind: "line", values: d.river_discharge_mean },
             { name: "Wettest year on record", color: "var(--critical)", kind: "line", values: d.river_discharge_max }] }), { base: 220, max: 480 });
  fitSoon();
}

function renderCyclones() {
  const c = cyclones;
  if (!c) { $("wx-cyclone").innerHTML = `<p class="muted small">Cyclone check runs nightly; no data yet.</p>`; return; }
  const when = t => new Date(t).toLocaleString((window.LOC || "en-GB"), { timeZone: TZ, dateStyle: "medium", timeStyle: "short" });
  if (!c.ok && !c.last_ok_at) { $("wx-cyclone").innerHTML = `<p class="muted small">The cyclone check couldn't reach GDACS yet. It retries every 3 hours.</p>`; return; }
  for (const e of c.events) if (/^Tropical Cyclone \d+-\d+(-\d+)?$/.test(e.name || "")) e.name = "Unnamed tropical system";
  // GDACS gives e.g. "Tropical Storm (maximum wind speed of 120 km/h)": the kind of storm goes through the translator.
  const sev = s => { const m = String(s || "").match(/^\s*([^()]*?)\s*(?:\(maximum wind speed of (\d+) km\/h\))?\s*$/i);
    return m && m[1] ? t(m[1].toLowerCase()) + (m[2] ? ` (${t("maximum wind")} ${m[2]} km/h)` : "") : (s || ""); };
  const active = c.events.filter(e => e.ongoing);
  $("wx-cyclone").innerHTML = active.length
    ? active.map(e => `<p style="margin:0 0 6px">${badge(e.alert === "Red" ? "critical" : e.alert === "Orange" ? "serious" : "warning", `${e.alert} alert`)} <b>${e.name}</b>, ${sev(e.severity)}. ${e.url ? `<a href="${e.url}" rel="noopener">GDACS report</a>` : ""}</p>`).join("")
    : `<p style="margin:0">${badge("good", "None active")} No tropical cyclone is active in the region around Sri Lanka right now.</p>`;
  // Systems from the last two weeks that have ended, so the record is complete (newest first).
  const past = c.events.filter(e => !e.ongoing).sort((a, b) => String(b.to).localeCompare(String(a.to)));
  const day = t => t ? new Date(t + "Z").toLocaleDateString((window.LOC || "en-GB"), { timeZone: TZ, day: "numeric", month: "short" }) : "";
  if (past.length) $("wx-cyclone").innerHTML += `<p class="small" style="margin:8px 0 2px">Ended in the last two weeks:</p><ul class="small" style="margin:0">${past.map(e =>
    `<li>${e.url ? `<a href="${e.url}" rel="noopener">${e.name}</a>` : e.name}, ${day(e.from)}${e.to && e.to !== e.from ? `–${day(e.to)}` : ""}${e.countries ? ` (${e.countries})` : ""}: ${t((e.severity || "").replace(/\s*\(.*\)/, "").toLowerCase() || "system")}.</li>`).join("")}</ul>`;
  $("wx-cyclone").innerHTML += `<p class="muted small" style="margin:8px 0 0">${c.ok ? `Checked ${when(c.fetched_at)}` : `Last successful check ${when(c.last_ok_at)}; the latest try (${when(c.fetched_at)}) couldn't reach GDACS and is retried every 3 hours`} from <a href="https://www.gdacs.org">GDACS</a>, which compiles agency advisories. Official cyclone warnings come from the Department of Meteorology.</p>`;
}

const LOCATE_HELP = {
  1: "Location permission is blocked for this site. Allow it via the padlock or site-settings icon in the address bar, then try again. On Windows, also check Settings → Privacy & security → Location. (The browser inside the Claude app doesn't share location at all; open the site in Chrome, Edge or Safari.)",
  2: "Your device couldn't work out where it is. On a computer, turn on location services (Windows: Settings → Privacy & security → Location); on a phone, turn on Location.",
  3: "Finding your location took too long. Try again, ideally with Wi-Fi or location services on.",
};

function locateMsg(text) {
  $("wx-locate-msg").textContent = text;
  $("wx-locate-msg").style.display = text ? "" : "none";
}

function locate() {
  const btn = $("wx-locate");
  locateMsg("");
  if (!("geolocation" in navigator) || !window.isSecureContext) {
    locateMsg("This browser can't share your location. Pick the nearest town from the list instead.");
    return;
  }
  btn.textContent = "Locating…";
  btn.disabled = true;
  const done = () => { btn.textContent = "📍 Use my location"; btn.disabled = false; };
  const ok = pos => {
    done();
    const { latitude: lat, longitude: lon } = pos.coords;
    const near = nearestDistrict(lat, lon);
    const inLanka = lat > 5.7 && lat < 10.1 && lon > 79.4 && lon < 82.1;
    if (!inLanka) locateMsg("You seem to be outside Sri Lanka. Showing your location anyway; the rain-model comparison uses the nearest district.");
    $("wx-place").value = "📍 Your location";
    load({ id: near.id, name: inLanka ? `Your location (near ${near.name})` : "Your location", lat, lon, district: near.district });
  };
  // A quick, low-accuracy fix is plenty for weather; retry once more patiently if it times out.
  navigator.geolocation.getCurrentPosition(ok, err => {
    if (err.code === 3) {
      navigator.geolocation.getCurrentPosition(ok, e2 => { done(); locateMsg(LOCATE_HELP[e2.code] || "Couldn't get your location."); },
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 600000 });
    } else { done(); locateMsg(LOCATE_HELP[err.code] || "Couldn't get your location."); }
  }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 });
}

/** The page was left open: tonight's village file again, then fresh numbers for the place on screen. */
export async function refreshWeather() {
  if (!current) return true;
  const v = await fetch("data/villages.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (v) villages = v;
  return load(current, true);   // true when the weather came
}

export async function renderWeather(appState) {
  state = appState;
  if (built) return;
  built = true;
  // Don't make the tab wait for the full place list (~0.35 MB): start with the 25 district capitals, show the
  // weather straight away, and add every village and town for the search box when the list arrives.
  const json = u => fetch(u, { cache: "no-cache" }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const fullList = json("data/gazetteer.json").then(async gaz => gaz ? placeList(gaz, null) : placeList(null, await json("data/places.json")));
  villagesReady = Promise.race([json("data/villages.json").then(v => { villages = v; }), new Promise(r => setTimeout(r, 4000))]);   // a slow line never holds the page up
  json("data/cyclones.json").then(c => { cyclones = safeCyclones(c); if (current) renderCyclones(); });
  places = placeList(null, []);
  populateSelect();
  let full = false;
  const useFull = async () => { if (full) return; const ps = await fullList; if (ps?.length) { places = ps; populateSelect(); } full = true; };
  useFull();
  const choose = p => {
    if (!p) return;
    $("wx-place").value = shown(p);
    $("wx-suggest").style.display = "none";
    remember(p.label);
    $("wx-place").blur();
    load(p);
  };
  const inp = $("wx-place");
  inp.addEventListener("input", () => showSuggestions(search(inp.value)));
  inp.addEventListener("focus", () => inp.select());
  inp.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" && sugg.length) { e.preventDefault(); highlight((sel + 1) % sugg.length); }
    else if (e.key === "ArrowUp" && sugg.length) { e.preventDefault(); highlight((sel - 1 + sugg.length) % sugg.length); }
    else if (e.key === "Enter") { e.preventDefault(); choose(sugg[sel] || search(inp.value)[0]); }
    else if (e.key === "Escape") $("wx-suggest").style.display = "none";
  });
  $("wx-suggest").addEventListener("mousedown", e => { const b = e.target.closest("button"); if (b) { e.preventDefault(); choose(sugg[+b.dataset.i]); } });
  inp.addEventListener("blur", () => setTimeout(() => { $("wx-suggest").style.display = "none"; }, 150));
  addVoice($("wx-locate"), "🎤 Say the place", async () => {
    await useFull();
    const find = await placeFinder(places, p => [p.name, p.si, p.ta, p.district, "", p.lat, p.lon, p.osm ? "o" : "p", p.also], k => `${t(title(k))} ${t("District")}`);
    return { ready: async () => {}, find, choose };
  });
  $("wx-locate").addEventListener("click", () => { remember("here"); locate(); });
  // Open where the visitor was last time: their own location if they chose it (and already allowed it), else their last place.
  const last = recall();
  const geo = await navigator.permissions?.query({ name: "geolocation" }).then(p => p.state).catch(() => null);
  if (last === "here" && geo === "granted") return locate();
  let start = byLabel(last);
  if (!start && last && last !== "here") { await useFull(); start = byLabel(last) || byOldLabel(last); if (start) remember(start.label); }   // a village chosen last time
  start ||= places.find(p => p.id === "d:colombo");
  $("wx-place").value = shown(start);
  load(start);
}
