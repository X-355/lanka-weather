// Around the island: where the weather is good this week, and the sea for fishermen along each stretch of coast.
// Fetched live in the browser from Open-Meteo (forecast + marine), many places per request. Both views are simple,
// stated rules on professional forecasts; neither is tested here, and each says so.

import { tr, t, LANG } from "./i18n.js?v=dev";
import { METAR_URL } from "./satrain.js?v=dev";
const OM = "https://api.open-meteo.com/v1/forecast";
const MARINE = "https://marine-api.open-meteo.com/v1/marine";
const TZ = "Asia/Colombo";
const $ = id => document.getElementById(id);
const r0 = x => (x == null ? "–" : Math.round(x));
const r1 = x => (x == null ? "–" : (Math.round(x * 10) / 10).toString());
// Waves and gusts are shown rounded DOWN, so the printed number always agrees with the warning next to it
// (1.46 m is below the 1.5 m "Take care" line; rounded normally it would print as "1.5 m · No warning").
const w1 = x => (x == null ? "–" : (Math.floor(x * 10 + 1e-9) / 10).toString());
const g0 = x => (x == null ? "–" : Math.floor(x + 1e-9));
const STATUS = { good: "var(--good)", warning: "var(--warning)", serious: "var(--serious)", critical: "var(--critical)", neutral: "var(--neutral)" };
const badge = (l, t) => `<span class="status"><span class="dot" style="background:${STATUS[l]}"></span>${t}</span>`;
const dayName = (iso, i) => i === 0 ? "Today" : i === 1 ? "Tomorrow" : new Date(iso + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short", day: "numeric" });

// Destinations, grouped by area. sea: a point just offshore for the marine forecast (beach places only).
const PLACES = [
  { name: "Negombo", area: "West coast", lat: 7.21, lon: 79.84, sea: [7.21, 79.74] },
  { name: "Colombo", area: "West coast", lat: 6.93, lon: 79.85, sea: [6.93, 79.75] },
  { name: "Bentota", area: "West coast", lat: 6.42, lon: 80.00, sea: [6.42, 79.90] },
  { name: "Galle & Unawatuna", area: "South coast", lat: 6.03, lon: 80.22, sea: [5.95, 80.22] },
  { name: "Mirissa", area: "South coast", lat: 5.95, lon: 80.46, sea: [5.87, 80.46] },
  { name: "Tangalle", area: "South coast", lat: 6.02, lon: 80.79, sea: [5.94, 80.79] },
  { name: "Arugam Bay", area: "East coast", lat: 6.84, lon: 81.83, sea: [6.84, 81.93] },
  { name: "Pasikudah", area: "East coast", lat: 7.93, lon: 81.56, sea: [7.93, 81.66] },
  { name: "Trincomalee & Nilaveli", area: "East coast", lat: 8.65, lon: 81.20, sea: [8.65, 81.30] },
  { name: "Jaffna", area: "North", lat: 9.66, lon: 80.02, sea: null },
  { name: "Kandy", area: "Hill country", lat: 7.29, lon: 80.63, sea: null, hill: true },
  { name: "Nuwara Eliya", area: "Hill country", lat: 6.97, lon: 80.78, sea: null, hill: true },
  { name: "Ella", area: "Hill country", lat: 6.87, lon: 81.05, sea: null, hill: true },
  { name: "Sigiriya & Dambulla", area: "Cultural triangle", lat: 7.96, lon: 80.76, sea: null },
  { name: "Anuradhapura", area: "Cultural triangle", lat: 8.31, lon: 80.40, sea: null },
  { name: "Yala", area: "Wildlife", lat: 6.37, lon: 81.52, sea: null },
];

// Fishing coast: points a few km offshore, roughly a stretch each.
const COAST = [
  ["Kalpitiya", 8.23, 79.62], ["Chilaw", 7.58, 79.70], ["Negombo", 7.21, 79.74], ["Colombo", 6.93, 79.75],
  ["Beruwala", 6.47, 79.88], ["Galle", 5.95, 80.20], ["Matara", 5.87, 80.55], ["Hambantota", 6.05, 81.15],
  ["Arugam Bay", 6.84, 81.93], ["Batticaloa", 7.72, 81.82], ["Trincomalee", 8.58, 81.33], ["Mullaitivu", 9.27, 80.95],
  ["Point Pedro", 9.87, 80.25], ["Mannar", 8.98, 79.80],
];

const q = (url, params) => fetch(`${url}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(25000) })
  .then(r => r.ok ? r.json() : Promise.reject(r.status)).then(j => Array.isArray(j) ? j : [j]);

// Quantile map (experiments/sea_fix): value x of the raw forecast -> the corrected value at the same rank.
function qmapAt(mp, x) {
  if (!mp || x == null) return x;
  const f = mp.f, t = mp.t;
  if (x <= f[0]) return t[0];
  if (x >= f[100]) return t[100];
  let i = 0; while (i < 99 && f[i + 1] <= x) i++;
  const a = f[i], b = f[i + 1]; return t[i] + (b > a ? (x - a) / (b - a) : 0) * (t[i + 1] - t[i]);
}
// The nearest of the sea card's 14 coast points to a beach (its wave correction is used for that beach).
const nearestCoast = (lat, lon) => COAST.reduce((best, c) => {
  const d = (c[1] - lat) ** 2 + ((c[2] - lon) * Math.cos(lat * Math.PI / 180)) ** 2;
  return !best || d < best.d ? { name: c[0], d } : best;
}, null).name;

// ---------------------------------------------------------------- where's good this week
// A "good day": under 5 mm of rain (a short shower doesn't spoil a day). Beaches also need waves under 1.5 m to count as
// good for swimming. Hill places: mornings with visibility under 1 km count as misty.
function goodDay(f, i, sea) {
  const d = f.daily, wet = (d.precipitation_sum[i] ?? 0) >= 5;
  const rough = sea && (sea.daily.wave_height_max?.[i] ?? 0) >= 1.5;
  return { wet, rough, good: !wet && !rough, sun: (d.sunshine_duration?.[i] ?? 0) / 3600, mm: d.precipitation_sum[i] ?? 0,
           wave: sea ? sea.daily.wave_height_max?.[i] ?? null : null };
}
function mistyMornings(f) {
  const h = f.hourly; if (!h?.visibility) return 0;
  const days = new Set();
  h.time.forEach((t, i) => { const hr = +t.slice(11, 13); if (hr >= 6 && hr <= 9 && h.visibility[i] != null && h.visibility[i] < 1000) days.add(t.slice(0, 10)); });
  return days.size;
}
async function renderGood() {
  const box = $("is-good");
  box.innerHTML = `<p class="muted small">Loading…</p>`;
  let F, M, WC = null;
  try {
    WC = await fetch("data/sea_wave_corr.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null);
    [F, M] = await Promise.all([
      q(OM, { latitude: PLACES.map(p => p.lat).join(","), longitude: PLACES.map(p => p.lon).join(","), timezone: TZ, forecast_days: 7,
        daily: "weather_code,precipitation_sum,precipitation_hours,sunshine_duration,temperature_2m_max", hourly: "visibility" }),
      q(MARINE, { latitude: PLACES.filter(p => p.sea).map(p => p.sea[0]).join(","), longitude: PLACES.filter(p => p.sea).map(p => p.sea[1]).join(","),
        timezone: TZ, forecast_days: 7, daily: "wave_height_max" }).catch(() => null),
    ]);
  } catch (e) { box.innerHTML = `<p class="muted small">Couldn't load the week's forecast right now. Try again in a minute.</p>`; return; }
  let k = 0;
  const rows = PLACES.map((p, i) => {
    const f = F[i], raw = p.sea && M ? M[k++] : null;
    // Beach waves corrected with the nearest coast point's tested correction (today, 1 day, 2+ days ahead).
    let sea = raw;
    if (raw && WC) {
      const c = nearestCoast(p.sea[0], p.sea[1]);
      sea = { ...raw, daily: { ...raw.daily, wave_height_max: (raw.daily.wave_height_max || []).map((v, j) =>
        qmapAt(WC.maps[j === 0 ? "today" : j === 1 ? "d1" : "d2"]?.[c], v)) } };
    }
    const days = f.daily.time.map((t, j) => goodDay(f, j, sea));
    return { ...p, f, sea, days, good: days.filter(d => d.good).length, sun: days.reduce((s, d) => s + d.sun, 0) / days.length,
             mm: days.reduce((s, d) => s + d.mm, 0), misty: p.hill ? mistyMornings(f) : 0,
             wmax: sea ? Math.max(...days.map(d => d.wave ?? 0)) : null };
  }).sort((a, b) => b.good - a.good || b.sun - a.sun);
  const dates = F[0].daily.time;
  const sunDay = t("Sun a day");   // translated here: "Sun" alone would read as Sunday
  const cl = x => `<span class="cl">${x}</span>`;
  const dow = dates.map(t => new Date(t + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short" }));
  const chip = (d, j) => `<span class="wk-1"><span class="wk-l">${dow[j]}</span><span class="wk-d ${d.good ? "good" : d.wet ? "wet" : "rough"}" title="${d.good ? "Good day" : d.wet ? `Rain (${r1(d.mm)} mm)` : "Dry but rough sea"}${d.wave != null ? ` · waves ${w1(d.wave)} m` : ""}">${d.good ? "☀" : d.wet ? "☂" : "🌊"}</span></span>`;
  const best = rows.filter(r => r.good === rows[0].good).map(r => r.name);
  box.innerHTML = `<p style="margin:0 0 10px"><span>Best this week:</span> <b>${best.slice(0, 4).join(", ")}</b> <span>(${rows[0].good} good day${rows[0].good === 1 ? "" : "s"} of 7).</span></p>
    <div class="table-scroll"><table class="data compact cards good-cards"><thead><tr><th class="sticky">Place</th><th>Area</th><th class="num">Good days</th>
      <th>${dates.map((t, j) => `<span class="wk-h" title="${new Date(t + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "long", day: "numeric", month: "short" })}"${j === 0 ? ' style="font-weight:700;color:var(--text-primary)"' : ""}>${new Date(t + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: document.documentElement.lang === "en" ? "narrow" : "short" })}</span>`).join("")}</th>
      <th class="num">${sunDay}</th><th class="num">Rain, week</th><th class="num" title="Highest corrected wave height over the week (beaches only)">Waves, max</th><th>Notes</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td class="sticky"><b>${r.name}</b></td><td class="muted c-area">${r.area}</td><td class="num c-good"><b>${r.good}</b>/7<span class="cl"> ${tr("good_days", "good days")}</span></td>
        <td class="c-week">${r.days.map(chip).join("")}</td><td class="num">${cl(sunDay)}${r1(r.sun)} h</td><td class="num">${cl("Rain, week")}${r0(r.mm)} mm</td><td class="num${r.wmax == null ? " c-none" : ""}">${cl("Waves, max")}${r.wmax != null ? `<span style="${r.wmax >= 1.5 ? "color:var(--serious);font-weight:600" : ""}">${w1(r.wmax)} m</span>` : `<span class="muted">–</span>`}</td>
        <td class="small c-note">${[r.misty ? `misty mornings on ${r.misty} day${r.misty > 1 ? "s" : ""}` : "", r.sea && r.days.some(d => d.rough) ? "rough sea some days" : ""].filter(Boolean).map(x => `<span>${x}</span>`).join("; ")}</td></tr>`).join("")}
    </tbody></table></div>
    <details class="small" style="margin-top:8px"><summary>${tr("how_tested", "What the signs mean, and how this was tested")}</summary><p class="muted small" style="margin:8px 0 0">☀ good day: under 5 mm of rain, so at most a short shower (beaches: also waves under 1.5 m). ☂ rain. 🌊 dry but rough sea. Misty: a morning (06–09) with visibility under 1 km, which matters on hill-country roads. A simple rule on Open-Meteo's forecasts (ECMWF and other models), tested below; days 5–7 are much less certain than the first few. Broadly, the west and south coasts have their fine season from December to April, the east coast from May to September.</p>
    <p class="small" style="margin:6px 0 0"><span><b>Checked against results:</b> over nearly 3 years at these 16 places (2024–2026, rules fixed in advance), the rain call was right on 79% of days 1–3 days ahead and 75% of days 4–7 days ahead, against 70% for the calendar alone, so it passed. Days it called good were really dry 82% of the time (1–3 days ahead). </span> <span>Beach waves are corrected per place with the sea card's wave correction, which passed its test for 1–2 days ahead; days 3–7 use the 2-day correction (not tested that far ahead).</span> <a href="https://github.com/X-355/lanka-weather/blob/main/experiments/good_days_test/RULES.md" rel="noopener">Details</a></p></details>`;
}

// ---------------------------------------------------------------- sea for fishermen
// Rule (ours, stated; not the official forecast): the Department of Meteorology warns fishing and naval communities
// when wind reaches about 50–60 km/h and the sea gets rough, and advises against going out above that.
//   Don't go out: gusts ≥ 60 km/h or waves ≥ 2.5 m (very rough)
//   Take care:   gusts ≥ 50 km/h or waves ≥ 1.5 m (rough)
//   Fine:        otherwise
// The storm-season record is shown October–May (rules: experiments/sea_fix_v3/RULES.md).
function stormSeason() {
  const m = +new Date().toLocaleString("en-GB", { timeZone: "Asia/Colombo", month: "numeric" });
  return m >= 10 || m <= 5;
}
function seaLevel(gust, wave) {
  if (gust == null && wave == null) return ["neutral", "–"];
  if ((gust ?? 0) >= 60 || (wave ?? 0) >= 2.5) return ["critical", "Don't go out"];
  if ((gust ?? 0) >= 50 || (wave ?? 0) >= 1.5) return ["warning", "Take care"];
  return ["neutral", "No warning"];   // not "Fine": the test showed it misses most very rough days (experiments/sea_test)
}
// The Department of Meteorology's own marine warnings, shown first and exactly as issued (via our Cloudflare Worker,
// which keeps a 5-minute copy: their feed can't be read by other sites directly). Inserted as text only, never as HTML.
async function renderMetWarn() {
  const box = $("is-metwarn"); if (!box) return;
  const link = `<a href="https://meteo.gov.lk/marine" rel="noopener">meteo.gov.lk/marine</a>`;
  let j = null;
  try { j = await fetch(`${METAR_URL}warnings`, { signal: AbortSignal.timeout(12000) }).then(r => r.ok ? r.json() : null); } catch (e) { j = null; }
  if (!j || !Array.isArray(j.warnings)) {
    box.innerHTML = `<p class="small muted" style="margin:0 0 10px">${tr("met_warn_fail", "Couldn't reach the Department of Meteorology's warnings just now. Check their marine page:")} ${link}</p>`;
    return;
  }
  const fmt = d => d ? new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) : "";
  const marine = j.warnings.filter(w => /marine|sea|fish|naval/i.test(w.type));
  if (!marine.length) {
    box.innerHTML = `<p class="small" style="margin:0 0 10px">✅ ${tr("met_warn_none", "No marine warning from the Department of Meteorology right now (checked {time}).", { time: fmt(j.fetched) })} ${link}</p>`;
    return;
  }
  const L = LANG === "si" ? "Sinhala" : LANG === "ta" ? "Tamil" : "English";
  box.innerHTML = "";
  for (const w of marine) {
    const own = w.content?.[L] || {}, en = w.content?.English || {};
    const useOwn = !!(own.title || own.details);
    const c = useOwn ? own : en;
    const lv = /amber|orange/i.test(w.level) ? "#ef6c00" : /yellow/i.test(w.level) ? "#f9a825" : /\bred\b/i.test(w.level) ? "#c62828" : "#546e7a";
    const div = document.createElement("div");
    div.className = "notice";
    div.style.cssText = `margin:0 0 10px;border-left:6px solid ${lv}`;
    const h = document.createElement("p"); h.style.margin = "0";
    h.innerHTML = `<b>⚠️ ${/^no\b.*\bthreat\b/i.test(w.level || "") ? tr("met_notice_head", "Official warning from the Department of Meteorology") : tr("met_warn_head", "Official warning from the Department of Meteorology")}</b> · `;
    const lvl = document.createElement("b"); lvl.style.color = lv; lvl.textContent = w.level; h.appendChild(lvl);
    div.appendChild(h);
    const ti = document.createElement("p"); ti.style.margin = "6px 0 0"; ti.innerHTML = "<b></b>"; ti.firstChild.textContent = c.title || en.title || ""; div.appendChild(ti);
    const ar = document.createElement("p"); ar.className = "small"; ar.style.margin = "4px 0 0";
    ar.textContent = `${c.area || w.area}${w.validTo ? " · " + tr("met_warn_valid", "Valid until {until}", { until: fmt(w.validTo) }) : ""}`;
    div.appendChild(ar);
    if (c.details) {
      const d = document.createElement("details"); d.style.marginTop = "6px";
      const sm = document.createElement("summary"); sm.textContent = t("Details"); d.appendChild(sm);
      const body = document.createElement("p"); body.className = "small"; body.style.cssText = "white-space:pre-line;margin:6px 0 0"; body.textContent = c.details; d.appendChild(body);
      div.appendChild(d);
    }
    const foot = document.createElement("p"); foot.className = "small muted"; foot.style.margin = "6px 0 0";
    foot.innerHTML = `${useOwn || L === "English" ? "" : tr("met_warn_en_only", "Issued in English only.") + " "}${tr("met_warn_note", "Shown exactly as the Department issued it. If it tells you not to go to sea, don't, whatever our numbers below say.")} <a href="https://meteo.gov.lk/warnings/${encodeURIComponent(w.id)}" rel="noopener">${tr("met_warn_full", "Full advisory on meteo.gov.lk")}</a>`;
    div.appendChild(foot);
    box.appendChild(div);
  }
}

async function renderSea() {
  const box = $("is-sea");
  box.innerHTML = `<p class="muted small">Loading…</p>`;
  const lat = COAST.map(c => c[1]).join(","), lon = COAST.map(c => c[2]).join(",");
  let W, M, WW = null, WC = null;
  try {
    WW = await fetch("data/sea_wind_watch.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null);
    WC = await fetch("data/sea_wave_corr.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null);
    [W, M] = await Promise.all([
      q(OM, { latitude: lat, longitude: lon, timezone: TZ, forecast_days: 3, daily: "wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant" }),
      q(MARINE, { latitude: lat, longitude: lon, timezone: TZ, forecast_days: 3, daily: "wave_height_max" }),
    ]);
  } catch (e) { box.innerHTML = `<p class="muted small">Couldn't load the sea forecast right now. Try again in a minute.</p>`; return; }
  const dates = W[0].daily.time;
  const rows = COAST.map(([name], i) => ({ name, w: W[i].daily, m: M[i].daily }));
  // "Strong wind watch" (experimental, experiments/sea_fix_v2): the gust forecast corrected per point by quantile mapping
  // to ERA5, warning at the tested threshold, plus the spell rule (very windy today and still at least "Take care" level).
  const qm = (mp, x) => {
    if (!mp || x == null) return null;
    const f = mp.f, tq = mp.t;
    if (x <= f[0]) return tq[0];
    if (x >= f[100]) return tq[100];
    let i = 0; while (i < 99 && f[i + 1] <= x) i++;
    const a = f[i], b = f[i + 1]; return tq[i] + (b > a ? (x - a) / (b - a) : 0) * (tq[i + 1] - tq[i]);
  };
  const watch = r => {
    if (!WW) return [];
    const DG = WW.dont_go_out_gust_kmh, TG = WW.take_care_gust_kmh, g = r.w.wind_gusts_10m_max;
    const today = qm(WW.maps.today[r.name], g[0]);
    return dates.map((_, j) => {
      const c = qm(WW.maps[j === 0 ? "today" : j === 1 ? "d1" : "d2"][r.name], g[j]);
      if (c == null) return false;
      return c >= DG || (j > 0 && today != null && today >= DG && c >= TG) ? Math.max(c, j > 0 && today != null && c >= TG ? Math.min(today, c) : c) : false;
    });
  };
  rows.forEach(r => (r.watch = watch(r)));
  // Wave heights corrected per place (experiments/sea_fix, method D: passed its test, error 0.12 m vs 0.24 m raw).
  rows.forEach(r => (r.wv = dates.map((_, j) => {
    const raw = r.m.wave_height_max?.[j];
    const mp = WC?.maps?.[j === 0 ? "today" : j === 1 ? "d1" : "d2"]?.[r.name];
    return raw == null || !mp ? raw : qm(mp, raw);
  })));
  const watched = rows.filter(r => r.watch.some(Boolean));
  const worst = rows.flatMap(r => dates.map((_, j) => ({ r, j, lvl: seaLevel(r.w.wind_gusts_10m_max[j], r.wv[j]) })))
    .filter(x => x.lvl[0] === "critical");
  const rec = WW?.record?.clean_2025_monsoon, tWatch = t("Strong wind watch");
  const watchHead = !WW ? "" : watched.length
    ? `<p class="notice" style="margin:0 0 10px;border-left-color:var(--serious)">💨 <b>${t("Strong wind watch")}</b> <span class="muted small">(${t("experimental")})</span>: ${watched.map(r => `<span>${t(r.name)}</span> <span class="muted small">(${r.watch.map((w, j) => w ? `<span>${dayName(dates[j], j)}</span>` : null).filter(Boolean).join(", ")})</span>`).join(", ")}</p>`
    : `<p class="muted small" style="margin:0 0 10px">💨 <span>${t("Strong wind watch")}</span> (${t("experimental")}): <span>none for the next three days.</span></p>`;
  box.innerHTML = watchHead + (worst.length
      ? `<p class="notice" style="margin:0 0 10px;border-left-color:var(--critical)"><b>Rough sea expected:</b> ${[...new Set(worst.map(x => x.r.name))].map(n => `<span>${t(n)}</span>`).join(", ")}. <span>Check the Department of Meteorology's sea area forecast before going out.</span></p>`
      : `<p class="notice" style="margin:0 0 10px"><span>No "Don't go out" warning in this forecast for the next three days.</span> <b>But in testing it missed about 2 of every 3 very rough days, so a day without a warning is not a safe day.</b> <span>Check the Department of Meteorology's sea area forecast before going out.</span></p>`) +
    `<div class="table-scroll"><table class="data compact cards sea-cards"><thead><tr><th class="sticky">Coast</th>${dates.map((t, j) => `<th>${dayName(t, j)}</th>`).join("")}</tr></thead><tbody>
      ${rows.map(r => `<tr><td class="sticky"><b>${r.name}</b></td>${dates.map((_, j) => {
        const j_ = j, g = r.w.wind_gusts_10m_max[j], wv = r.wv[j], [l, t] = seaLevel(g, wv);
        return `<td><span class="cl">${dayName(dates[j_], j_)}</span>${badge(l, t)}<div class="muted small">waves ${w1(wv)} m · gusts ${g0(g)} km/h</div>${r.watch?.[j] ? `<div class="small" style="color:var(--critical);font-weight:600">💨 <span>${tWatch}</span> <span class="small" style="font-weight:450">(≈ ${Math.round(r.watch[j])} km/h)</span></div>` : ""}</td>`; }).join("")}</tr>`).join("")}
    </tbody></table></div>
    <p class="muted small" style="margin:8px 0 0">${tr("sea_rule", `<b>Don't go out:</b> gusts of 60 km/h or more, or waves of 2.5 m or more. <b>Take care:</b> gusts of 50 km/h or more, or waves of 1.5 m or more. Our simple rule on Open-Meteo's wind and wave forecasts (a few km offshore), roughly matching the wind speeds at which the Department of Meteorology warns fishing communities; test result below. Storms can build within hours: <b>the Department of Meteorology's sea area forecasts and warnings are the official ones</b> (<a href="https://www.meteo.gov.lk">meteo.gov.lk</a>).`)}</p>
    <details class="small" style="margin-top:8px"><summary>${tr("sea_tested", "How this was tested: our sea warnings did not pass")}</summary>
    <p class="small" style="margin:8px 0 0">${tr("sea_result", `<b>Checked against results (did not pass):</b> over a year at the 14 coast points (Nov 2025 – Dec 2026, rules fixed in advance), the wave forecasts were usually within 0.16 m but no better than simply assuming the sea stays like yesterday. "Take care" caught 8 in 10 rough days, but "Don't go out" caught only about 1 in 3 of the very rough days. <b>Always check the Department of Meteorology's warnings before going out.</b> (<a href="https://github.com/X-355/lanka-weather/blob/main/experiments/sea_test/RULES.md" rel="noopener">details</a>)`)}</p>
    <p class="small" style="margin:8px 0 0">${tr("sea_fix_result", `<b>A fix was tested too (it didn't pass either):</b> on months it was never tuned on (June–December 2026), corrected wave forecasts were good (usually within 0.1 m, better than "like yesterday"), but "Don't go out" still caught only about 4 in 10 very rough days. Most misses are sudden strong wind gusts, above all in the southwest monsoon near Hambantota and Mannar. Next step: checking against measured winds from coastal weather stations.`)} (<a href="https://github.com/X-355/lanka-weather/blob/main/experiments/sea_fix/RESULT.md" rel="noopener">details</a>)</p>
    <p class="small" style="margin:8px 0 0">${tr("sea_v7_live", `<b>Test running:</b> a new warning version has been on a live test since 20 December 2026. It isn't used on this card. First result from October 2027.`)} (<a href="https://github.com/X-355/lanka-weather/blob/main/experiments/sea_fix_v7/RULES.md" rel="noopener">details</a>)</p>
    ${WC ? `<p class="small" style="margin:8px 0 0">${tr("sea_wave_corr_note", `<b>🌊 Wave heights are corrected for each place (this part passed its test):</b> the raw forecast runs too low at some places (Trincomalee, Point Pedro, Negombo) and too high at others (Beruwala, Galle), so each place's forecast is adjusted to how the sea actually behaved there. Tested on June–December 2026, months it never saw: the average error halved, from 0.24 m to 0.12 m. The Department of Meteorology's figures are for whole sea areas and give the highest waves expected, so theirs can be a little higher.`)} (<a href="https://github.com/X-355/lanka-weather/blob/main/experiments/sea_fix/RESULT.md" rel="noopener">details</a>)</p>` : ""}
    ${rec ? `<p class="small" style="margin:8px 0 0">${tr("sea_watch_note", `<b>💨 Strong wind watch (experimental, did not pass its test):</b> a second, more cautious warning for strong gusts. It corrects each coast point's gust forecast with what the wind did in past monsoons (the figure in brackets is the corrected gust), and keeps warning while it is very windy today. Tested on the 2025 southwest monsoon, which it never saw: it caught <b>{caught}%</b> of very windy days (the warning above caught {old}%), but about <b>{fa} in 100</b> of its warnings were false alarms, more than the 60 we allowed in advance. Most of those ({rough}%) were still rough days, with gusts of 50 km/h or more; {calm}% were calm. Both are shown so you can judge for yourself.`, { caught: rec.caught_pct, old: rec.old_card_caught_pct, fa: rec.false_alarm_pct, rough: WW.record.false_alarms_still_rough_pct, caught2: WW.record.false_alarms_still_rough_pct, calm: WW.record.false_alarms_calm_pct })} (<a href="https://github.com/X-355/lanka-weather/blob/main/experiments/sea_fix_v2/RESULT.md" rel="noopener">details</a>)</p>` : ""}
    ${rec && stormSeason() ? `<p class="small" style="margin:8px 0 0">${tr("sea_watch_storm", `<b>🌀 Its record in the storm season (October–January, tested 2025–26):</b> one day ahead it caught 82% of very windy days, but about 3 in every 4 of its warnings were false alarms. Most of those were on the west coast (Kalpitiya, Negombo, Chilaw, Mannar, Colombo) in December and January, when the northeast monsoon leaves that coast sheltered. On the east and north coasts it caught 56%, with fewer false alarms (39 in 100).`)} (<a href="https://github.com/X-355/lanka-weather/blob/main/experiments/sea_fix_v3/RESULT.md" rel="noopener">details</a>)</p>` : ""}</details>`;
}

let built = false;
export async function renderIsland() {
  if (built) return;
  built = true;
  await Promise.all([renderGood(), renderSea(), renderMetWarn()]);
}
