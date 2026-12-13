// Cricket weather: for each international ground, the chance of rain during play for the next 7 days, dew for evening
// play and overcast/humid air for swing. Fetched live in the browser from Open-Meteo: ECMWF's 51-member ensemble for
// rain (share of runs with >= 1 mm in the playing hours), ECMWF IFS for dew point, humidity, cloud and wind.
// Rain chances are the ensemble's own numbers; dew and swing are simple stated rules. None is tested here yet.

const OM = "https://api.open-meteo.com/v1/forecast";
const ENS = "https://ensemble-api.open-meteo.com/v1/ensemble";
const TZ = "Asia/Colombo";
const $ = id => document.getElementById(id);

export const GROUNDS = [
  // R. Premadasa and the SSC are 4 km apart, inside the same forecast-model cell, so they share one row.
  { name: "R. Premadasa & SSC", city: "Colombo", lat: 6.92, lon: 79.87 },
  { name: "Pallekele", city: "Kandy", lat: 7.2805, lon: 80.7228 },
  { name: "Galle International Stadium", city: "Galle", lat: 6.0279, lon: 80.2168 },
  { name: "Rangiri Dambulla", city: "Dambulla", lat: 7.8573, lon: 80.6513 },
  { name: "Mahinda Rajapaksa Stadium", city: "Hambantota", lat: 6.3361, lon: 81.0122 },
];
// Playing hours, Sri Lanka time (decimal hours; the window is the hours whose start falls inside it).
const FORMATS = {
  day: { label: "Day game", hours: [10, 17.5], text: "10:00–17:30" },
  dn: { label: "Day-night", hours: [14.5, 22.5], text: "14:30–22:30" },
  night: { label: "Night (T20)", hours: [19, 22.5], text: "19:00–22:30" },
};
let fmt = "dn", data = null, loading = null;

const q = (url, p) => fetch(`${url}?${new URLSearchParams(p)}`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
const arr = j => Array.isArray(j) ? j : [j];
const hourOf = (t, day) => t.slice(0, 10) === day ? +t.slice(11, 13) : -1;
const dayName = (iso, i) => i === 0 ? "Today" : i === 1 ? "Tomorrow"
  : new Date(iso + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short", day: "numeric" });

async function load() {
  const lat = GROUNDS.map(g => g.lat).join(","), lon = GROUNDS.map(g => g.lon).join(",");
  const [f, e] = await Promise.all([
    q(OM, { latitude: lat, longitude: lon, timezone: TZ, forecast_days: 7, models: "ecmwf_ifs025",
      hourly: "temperature_2m,dew_point_2m,relative_humidity_2m,cloud_cover,wind_speed_10m,precipitation" }),
    q(ENS, { latitude: lat, longitude: lon, timezone: TZ, forecast_days: 7, models: "ecmwf_ifs025", hourly: "precipitation" }),
  ]);
  return { f: arr(f), e: arr(e) };
}

// One ground, one day, one format.
function cell(f, e, day, [a, b], now = -1) {
  // Today: only the hours still to come (now = Sri Lanka hour of day, -1 on other days).
  if (now >= b) return { over: true };
  const inWin = t => { const x = hourOf(t, day); return x >= Math.floor(a) && x < Math.ceil(b) && x + 1 > now; };
  const fh = f.hourly, ix = fh.time.map((t, i) => [t, i]).filter(([t]) => inWin(t)).map(([, i]) => i);
  if (!ix.length) return null;
  const members = Object.keys(e.hourly).filter(k => k.startsWith("precipitation"));
  // Rain is stamped at the END of its hour (Open-Meteo: "sum of the preceding hour"), so 11:00 holds 10:00–11:00.
  // Take the hours whose rain falls inside play: stamps after the start, up to the hour that covers the close.
  const inRain = t => { const x = hourOf(t, day); return x > a && x - 1 < b && x > now; };
  const ex = e.hourly.time.map((t, i) => [t, i]).filter(([t]) => inRain(t)).map(([, i]) => i);
  let p = null, p10 = null, mm = null;
  if (members.length && ex.length) {
    const sums = members.map(m => ex.reduce((s, i) => s + (e.hourly[m][i] || 0), 0));
    p = sums.filter(v => v >= 1).length / sums.length;
    p10 = sums.filter(v => v >= 10).length / sums.length;
    mm = sums.reduce((s, v) => s + v, 0) / sums.length;
  }
  const mean = k => { const v = ix.map(i => fh[k][i]).filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  // Dew: evening hours only (from 18:00). Air within ~2 °C of its dew point and little wind = a wet outfield.
  const ev = ix.filter(i => hourOf(fh.time[i], day) >= 18);
  let dew = null;
  if (ev.length) {
    const spread = Math.min(...ev.map(i => fh.temperature_2m[i] - fh.dew_point_2m[i]));
    const wind = ev.reduce((s, i) => s + fh.wind_speed_10m[i], 0) / ev.length;
    dew = spread <= 1.5 && wind < 10 ? "heavy" : spread <= 3 ? "some" : "little";
  }
  const cloud = mean("cloud_cover"), rh = mean("relative_humidity_2m");
  return { p, p10, mm, dew, overcast: cloud != null && cloud >= 70, humid: rh != null && rh >= 80, rest: now > a };
}

const col = p => p == null ? "" : p >= 0.6 ? "var(--critical)" : p >= 0.35 ? "var(--serious)" : p >= 0.15 ? "var(--warning)" : "var(--good)";
const pct = p => p == null ? "–" : p >= 0.995 ? "99%+" : p < 0.01 ? "<1%" : Math.round(p * 100) + "%";
const DEW = { heavy: "heavy dew", some: "some dew", little: "little dew" };
const DEW_BELOW = 0.5;   // dew is shown only when the chance of rain is under this

function draw() {
  const box = $("ck-grounds");
  if (!data) return;
  const F = FORMATS[fmt], days = data.f[0].hourly.time.filter(t => t.endsWith("T00:00")).map(t => t.slice(0, 10)).slice(0, 7);
  const s = new Date(Date.now() + 5.5 * 3600e3), today = s.toISOString().slice(0, 10), nowH = s.getUTCHours() + s.getUTCMinutes() / 60;
  const rows = GROUNDS.map((g, k) => ({ g, c: days.map(d => cell(data.f[k], data.e[k], d, F.hours, d === today ? nowH : -1)) }));
  box.innerHTML = `<div class="table-scroll"><table class="data compact ck-table"><thead><tr><th class="sticky">Ground</th>${days.map((d, i) => `<th class="num">${dayName(d, i)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(({ g, c }) => `<tr><td class="sticky"><b>${g.name}</b><div class="muted small">${g.city}</div></td>${c.map(x => x == null ? `<td class="num muted">–</td>` : x.over ? `<td class="num muted small">play over</td>`
      : `<td class="num"><b style="color:${col(x.p)}">${pct(x.p)}</b>${x.rest ? `<div class="muted small">rest of play</div>` : ""}${x.p10 >= 0.1 ? `<div class="small" style="color:var(--critical)">10 mm+ ${pct(x.p10)}</div>` : ""}${x.dew && x.dew !== "little" && (x.p ?? 1) < DEW_BELOW ? `<div class="muted small">${DEW[x.dew]}</div>` : ""}${fmt === "day" && (x.overcast || x.humid) ? `<div class="muted small">${x.overcast && x.humid ? "overcast, humid" : x.overcast ? "overcast" : "humid"}</div>` : ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="sub small" style="margin:8px 0 0"><b>Chance of rain during play (${F.text} Sri Lanka time):</b> the share of ECMWF's 51 forecast runs with 1 mm or more in those hours, enough to bring the covers on. "10 mm+" is the share with 10 mm or more, enough for a long stoppage. ${fmt !== "day" ? "Dew is a simple rule on the evening hours, shown when the chance of rain is under " + Math.round(DEW_BELOW * 100) + "%: air within 1.5 °C of its dew point with little wind means heavy dew (a wet ball, harder for the side bowling second); within 3 °C, some dew." : "Overcast (cloud 70% or more) and humid (80% or more) air is often said to help swing bowling."} These are professional forecasts shown as they are, for the ground's ~25 km area; showers can miss one ground and hit the next. Not tested here yet.</p>
    <p class="sub small" style="margin:4px 0 0">Today counts only the hours of play still to come.</p>`;
}

export async function renderCricket() {
  const seg = $("ck-format");
  if (!seg.dataset.ready) {
    seg.dataset.ready = "1";
    seg.innerHTML = Object.entries(FORMATS).map(([k, v]) => `<button data-f="${k}" aria-pressed="${k === fmt}">${v.label}</button>`).join("");
    seg.addEventListener("click", ev => {
      const b = ev.target.closest("button[data-f]");
      if (!b) return;
      fmt = b.dataset.f;
      seg.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
      draw();
    });
  }
  if (!data) {
    $("ck-grounds").innerHTML = `<p class="muted small">Loading…</p>`;
    try { data = await (loading ||= load()); }
    catch { loading = null; $("ck-grounds").innerHTML = `<p class="muted small">Couldn't load the ground forecasts right now. Try again in a minute.</p>`; return; }
  }
  draw();
}
