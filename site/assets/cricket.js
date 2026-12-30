// Cricket weather: for each international ground, the chance of rain during play for the next 7 days, dew for evening
// play and overcast/humid air for swing. Fetched live in the browser from Open-Meteo: ECMWF's 51-member ensemble for
// rain (share of runs with >= 1 mm in the playing hours), ECMWF IFS for dew point, humidity, cloud and wind.
// Rain chances are the ensemble's own numbers; dew and swing are simple stated rules. The day-game rain chance
// is on a live test (experiments/blocks_record/RULES.md); dew was checked (experiments/cricket_dew); swing is not tested.

import { tr, t } from "./i18n.js?v=dev";
import { addVoice, placeFinder } from "./voicebtn.js?v=dev";
import { twins, rank } from "./twins.js?v=dev";
import { ALSO } from "./weather.js?v=dev";

const OM = "https://api.open-meteo.com/v1/forecast";
const ENS = "https://ensemble-api.open-meteo.com/v1/ensemble";
const TZ = "Asia/Colombo";
const $ = id => document.getElementById(id);

export const GROUNDS = [
  // R. Premadasa and the SSC are ~4 km apart: separate rows at their own grounds (their numbers can match, as the
  // forecast models' squares are ~9–25 km).
  { name: "R. Premadasa Stadium", city: "Khettarama (Colombo 10)", lat: 6.9397, lon: 79.8716 },
  { name: "SSC Ground", city: "Cinnamon Gardens (Colombo 7)", lat: 6.9051, lon: 79.8691 },
  { name: "Pallekele", city: "Kandy", lat: 7.2805, lon: 80.7228 },
  { name: "Galle International Stadium", city: "Galle", lat: 6.0316, lon: 80.2160 },
  { name: "Rangiri Dambulla", city: "Dambulla", lat: 7.8594, lon: 80.6339 },
  { name: "Mahinda Rajapaksa Stadium", city: "Hambantota", lat: 6.3540, lon: 81.0268 },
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
  const all = [...(mine?.f ? [{ g: { name: mine.name, city: `${mine.town ? `<span>${mine.town}</span> · ` : ""}<span>${title(mine.district)} District</span>`, mine: true }, f: mine.f, e: mine.e }] : []),
    ...GROUNDS.map((g, k) => ({ g, f: data.f[k], e: data.e[k] }))];
  const rows = all.map(({ g, f, e }) => ({ g, c: days.map(d => cell(f, e, d, F.hours, d === today ? nowH : -1)) }));
  box.innerHTML = `<div class="table-scroll"><table class="data compact ck-table"><thead><tr><th class="sticky">Ground</th>${days.map((d, i) => `<th class="num">${dayName(d, i)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(({ g, c }) => `<tr${g.mine ? ' class="ck-mine"' : ""}><td class="sticky"><b>${g.name}</b><div class="muted small">${g.city}</div>${g.mine ? `<button type="button" class="linkish small" id="ck-remove">Remove</button>` : ""}</td>${c.map(x => x == null ? `<td class="num muted">–</td>` : x.over ? `<td class="num muted small">play over</td>`
      : `<td class="num"><b style="color:${col(x.p)}">${pct(x.p)}</b>${x.rest ? `<div class="muted small">rest of play</div>` : ""}${x.p10 >= 0.1 ? `<div class="small" style="color:var(--critical)">10 mm+ ${pct(x.p10)}</div>` : ""}${x.dew && x.dew !== "little" && (x.p ?? 1) < DEW_BELOW ? `<div class="muted small">${DEW[x.dew]}</div>` : ""}${fmt === "day" && (x.overcast || x.humid) ? `<div class="muted small">${x.overcast && x.humid ? "overcast, humid" : x.overcast ? "overcast" : "humid"}</div>` : ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="small" style="margin:10px 0 0">${tr("air_cricket", "🚗 <b>Smoke near the ground:</b> 250 of the 267 cricket schools we could place on the map are within 500 m of an expressway or an A or B road. The air number on our Weather tab can't see that smoke. If you can, train on the side away from the road and avoid rush hour. We haven't measured the air at any school. The schools were counted on 30 December 2026, using the corrected school list.")} (<a href="https://github.com/X-355/lanka-weather/blob/main/experiments/school_air/RESULT.md" rel="noopener">details</a>)</p>
    <details class="small" style="margin-top:8px"><summary>${tr("wx_more", "About these numbers")}</summary><p class="sub small" style="margin:8px 0 0"><b>Chance of rain during play (${F.text} Sri Lanka time):</b> the share of ECMWF's 51 forecast runs with 1 mm or more in those hours, enough to bring the covers on. "10 mm+" is the share with 10 mm or more, enough for a long stoppage. ${fmt !== "day" ? "Dew is a simple rule on the evening hours, shown when the chance of rain is under " + Math.round(DEW_BELOW * 100) + "%: air within 1.5 °C of its dew point with little wind means heavy dew (a wet ball, harder for the side bowling second); within 3 °C, some dew." : "Overcast (cloud 70% or more) and humid (80% or more) air is often said to help swing bowling."} These are professional forecasts shown as they are, for the ground's ~25 km area; showers can miss one ground and hit the next.</p>
    <p class="sub small" style="margin:4px 0 0">${tr("cricket_test", "<b>Test running:</b> every evening since 18 December 2026 we've saved the next day's day-game rain chance at the six international grounds, and we'll score it against NASA satellite rain. First result from March 2027. Night games and other grounds aren't in that test.")}</p>
    <p class="sub small" style="margin:4px 0 0">Today counts only the hours of play still to come.</p>
    ${fmt !== "day" ? `<p class="sub small" style="margin:4px 0 0"><b>Checked against results:</b> in 305 T20s in Sri Lanka (2003–2026), dew-prone evenings didn't help the side batting second (48% won, against 57% on other evenings, within chance), and toss winners won 51.5% of 555 matches. <a href="https://github.com/X-355/lanka-weather/blob/main/experiments/cricket_dew/RULES.md" rel="noopener">Rules fixed in advance</a>; professional matches only.</p>` : ""}
    <p class="sub small" style="margin:4px 0 0">Your ground uses the forecast for the town you picked. The models work on ~25 km squares, so grounds in the same town (for example most Colombo schools) share one forecast.</p>
    <p class="sub small" style="margin:4px 0 0">School list: the <a href="https://schoolscricket.lk/" rel="noopener">Sri Lanka Schools Cricket Association</a>'s member schools (U13 to U19), by school name and town only. Clubs and club grounds: <a href="https://srilankacricket.lk/" rel="noopener">Sri Lanka Cricket</a>'s club tournaments, placed at their home town.</p></details>`;
  $("ck-remove")?.addEventListener("click", () => { mine = null; try { localStorage.removeItem(MINE); } catch {} $("ck-place").value = ""; draw(); });
}

// ---- Your ground: any town or village from the site's place list (same list as the Weather tab).
const MINE = "lw-ck-place";
let mine = null, places = null, sugg = [], sel = -1;
const title = k => (k || "").split("_").map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(" ");
const fold = t => (t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}\p{M}]/gu, "")
  .replace(/([a-z])h/g, (m, c) => "tdkgbpc".includes(c) ? c : m).replace(/([a-z])\1+/g, "$1").replace(/v/g, "w");
async function loadPlaces() {
  if (places) return places;
  const [g, sc, cl] = await Promise.all(["data/gazetteer.json", "data/schools.json", "data/clubs.json"].map(f => fetch(f, { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null)));
  const rows = g?.rows || [], known = new Set(g?.towns);
  // SLSCA member schools (name + town only), found by school name or town
  const schools = (sc?.rows || []).map(([name, town, district, lat, lon, ages, also]) => ({ name, town, district, lat, lon, ages, school: true,
    _k: [name, ...(also ? also.split(", ") : [])].flatMap(n => [fold(n), ...town.split(", ").map(t => fold(`${n} ${t}`))]).concat(fold(town)) }));
  // SLC club-tournament clubs and grounds, placed at their home town
  const clubs = (cl?.rows || []).map(([name, town, district, lat, lon, kind]) => ({ name, town, district, lat, lon, school: true,
    ages: kind === "ground" ? "club ground" : kind, icon: kind === "ground" ? "🏟️ " : "🏏 ", _k: [fold(name), fold(`${name} ${town}`), fold(town)] }));
  places = [...clubs, ...schools, ...rows.map(([name, si, ta, district, , lat, lon, src], n) => ({ name, si, ta, district, lat, lon, osm: src === "o" || src === "g", town1: known.has(n),
    _k: [fold(name), fold(si), fold(ta)] }))];
  return places;
}
function search(qs) {
  const q = fold(qs);
  if (!q || !places) return [];
  const hits = [];
  for (const p of places) {
    let sc = -1;
    for (const k of p._k) { if (!k) continue; sc = Math.max(sc, k === q ? 3 : k.startsWith(q) ? 2 : k.includes(q) ? 1 : -1); }
    if (sc >= 0) hits.push([sc * 10 + (p.school ? 2.5 : rank(p)), p]);
  }
  const out = [];
  for (const [, p] of hits.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length)) {
    // the same town from two lists (postal and map), within ~3 km: show it once
    if (!out.some(o => o.name === p.name && !!o.school === !!p.school && o.district === p.district && Math.abs(o.lat - p.lat) < 0.03 && Math.abs(o.lon - p.lon) < 0.03)) out.push(p);
    if (out.length === 10) break;
  }
  return out;
}
function showSugg(list) {
  const tw = twins(list, places); list = tw.list;
  sugg = list; sel = list.length ? 0 : -1;
  const box = $("ck-suggest");
  box.innerHTML = list.map((p, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${i === sel}"><span>${p.school ? p.icon || "🏏 " : ""}${p.name}</span> <span class="muted small">${p.school ? `${p.town} · ${p.ages}` : `${title(p.district)} District${[p.si, p.ta].filter(Boolean).length ? " · " + [p.si, p.ta].filter(Boolean).join(" · ") : ""}`}</span>${tw.note(p) ? ` <span class="muted small">· ${tw.note(p)}</span>` : ""}</button>`).join("")
    || ($("ck-place").value.trim() ? `<div class="muted small" style="padding:8px 10px">No match. Try another spelling.</div>` : "");
  box.style.display = box.innerHTML ? "" : "none";
}
async function pick(p, save = true) {
  $("ck-suggest").style.display = "none";
  $("ck-place").value = p.school ? `${p.name}, ${p.town}` : p.name;
  const common = { latitude: p.lat, longitude: p.lon, timezone: TZ, forecast_days: 7, models: "ecmwf_ifs025" };
  try {
    const [f, e] = await Promise.all([
      q(OM, { ...common, hourly: "temperature_2m,dew_point_2m,relative_humidity_2m,cloud_cover,wind_speed_10m,precipitation" }),
      q(ENS, { ...common, hourly: "precipitation" })]);
    mine = { name: p.name, town: p.town, district: p.district, lat: p.lat, lon: p.lon, f, e };
    // School cricket is played by day only (toss 09:45, play 10:00–17:30; no day-night games), so a school shows Day game.
    if (p.school && /^(U\d|school)/.test(p.ages || "")) {
      fmt = "day";
      $("ck-format")?.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x.dataset.f === "day"));
    }
    if (save) try { localStorage.setItem(MINE, JSON.stringify({ name: p.name, town: p.town, school: p.school, district: p.district, lat: p.lat, lon: p.lon })); } catch {}
    draw();
  } catch { $("ck-suggest").innerHTML = `<div class="muted small" style="padding:8px 10px">Couldn't load that forecast right now. Try again in a minute.</div>`; $("ck-suggest").style.display = ""; }
}
function wireSearch() {
  const inp = $("ck-place");
  if (!inp || inp.dataset.ready) return;
  inp.dataset.ready = "1";
  inp.addEventListener("focus", () => { loadPlaces(); }, { once: true });
  inp.addEventListener("input", async () => { await loadPlaces(); showSugg(search(inp.value)); });
  inp.addEventListener("keydown", ev => {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault(); if (!sugg.length) return;
      sel = (sel + (ev.key === "ArrowDown" ? 1 : -1) + sugg.length) % sugg.length;
      [...$("ck-suggest").children].forEach((b, j) => b.setAttribute?.("aria-selected", j === sel));
    } else if (ev.key === "Enter" && sel >= 0) { ev.preventDefault(); pick(sugg[sel]); }
    else if (ev.key === "Escape") $("ck-suggest").style.display = "none";
  });
  $("ck-suggest").addEventListener("click", ev => { const b = ev.target.closest("button[data-i]"); if (b) pick(sugg[+b.dataset.i]); });
  document.addEventListener("click", ev => { if (!ev.target.closest("#ck-place, #ck-suggest")) $("ck-suggest").style.display = "none"; });
  addVoice(inp.closest("label"), "🎤 Say the name", async () => {
    const all = await loadPlaces(), towns = all.filter(p => !p.school), sc = all.filter(p => p.school);
    const [{ buildSchools, matchSchools }, place] = await Promise.all([import("./voice/schools.js?v=dev"),
      placeFinder(towns, p => [p.name, p.si, p.ta, p.district, "", p.lat, p.lon, p.osm ? "o" : "p", ALSO[`${p.name}|${p.district}`]], k => `${t(title(k))} ${t("District")}`)]);
    const index = buildSchools(sc);
    return { kind: "ck", ready: async () => {}, choose: p => pick(p), find: text => {
      const schools = matchSchools(text, index).map(h => ({ name: `${h.item.icon || "🏏 "}${h.name}`, sub: `${h.town} · ${h.ages}`, item: h.item, d: h.d }));
      // a school named exactly: towns with a similar sound are only in the way
      const near = schools[0]?.d <= .02 && !place(text).some(h => h.d <= .02) ? [] : place(text);
      return [...schools, ...near].sort((a, b) => a.d - b.d).slice(0, 30);
    } };
  });
  // A saved school or club is looked up again in the current list, so a corrected place (or a removed entry) wins.
  (async () => {
    let m = null;
    try { m = JSON.parse(localStorage.getItem(MINE) || "null"); } catch {}
    if (!m || !m.lat) return;
    await loadPlaces();
    const same = places.filter(p => !!p.school === !!m.school && p.name === m.name), far = p => Math.hypot(p.lat - m.lat, p.lon - m.lon);
    const near = l => l.sort((a, b) => far(a) - far(b))[0];
    // the same entry; else a school whose town was corrected; else a town whose district was corrected
    const now = m.school ? same.find(p => p.town === m.town) || (same.length === 1 ? same[0] : null)
        || places.find(p => p.school && p.town === m.town && p._k.includes(fold(m.name)))   // a spelling joined to its school
      : near(same.filter(p => p.district === m.district)) || near(same.filter(p => far(p) < 0.1)) || (same.length === 1 ? same[0] : null);
    if (!now) { if (m.school || places.length > 5000) { try { localStorage.removeItem(MINE); } catch {} } return; }
    pick(now, true);
  })();
}

export async function renderCricket() {
  wireSearch();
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
