import { startTranslator, tr, LANG } from "./i18n.js?v=dev";
import { bars, districtMap, dotplot, hbars, reliability, timeline } from "./charts.js?v=dev";
import { fill, fitSoon } from "./fit.js?v=dev";
import { METAR_URL } from "./satrain.js?v=dev";
import { landslideWarning } from "./landslidewarn.js?v=dev";

const C = {
  model: "var(--series-1)", nwp: "var(--series-2)", markov: "var(--series-3)", hybrid: "var(--series-4)",
  clim: "var(--neutral)", year: "var(--series-2)",
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS_IN = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pct = (x, d = 0) => (x == null ? "–" : `${(100 * x).toFixed(d)}%`);
// A forecast chance. Never "100%" or "0%": even at the top the hybrid was wrong on 3 of 1,306 test days, so
// near-certain chances read "99%+" (and near-zero ones "<1%"). Scores and shares keep pct().
const chance = (x, d = 0) => x == null ? "–" : (d === 0 && x >= 0.995) ? "99%+" : (d === 0 && x > 0 && x < 0.005) ? "<1%" : pct(x, d);
const num = (x, d = 3) => (x == null ? "–" : x.toFixed(d));
const fmtDate = s => new Date(s + "T00:00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short", day: "numeric", month: "short", year: "numeric" });
// Day words follow the clock in Sri Lanka, not the time the forecast was issued: after midnight the forecast
// day is "today" and the issue day's rain is "yesterday's".
const slISO = (off = 0) => new Date(Date.now() + off * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
const shiftISO = (iso, k) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
const wkd = iso => new Date(iso + "T00:00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short", day: "numeric", month: "short" });
const relDay = iso => iso === slISO(0) ? "today" : iso === slISO(1) ? "tomorrow" : iso === slISO(-1) ? "yesterday" : null;
const forDay = () => { const t = state.forecast?.target_date; return t ? (relDay(t) ?? `on ${wkd(t)}`) : "tomorrow"; };
// Rain on the day the forecast was made (the day before the target), named by weekday so it never goes stale.
const obsLabel = () => { const t = state.forecast?.target_date; if (!t) return "Rain today";
  const d = new Date(shiftISO(t, -1) + "T00:00:00"), w = d.getDay();
  // own day names, so this works even where the browser lacks Sinhala or Tamil date names
  if (LANG === "si") return `${["ඉරිදා", "සඳුදා", "අඟහරුවාදා", "බදාදා", "බ්‍රහස්පතින්දා", "සිකුරාදා", "සෙනසුරාදා"][w]} වැසි`;
  if (LANG === "ta") return `${["ஞாயிறு", "திங்கள்", "செவ்வாய்", "புதன்", "வியாழன்", "வெள்ளி", "சனி"][w]} மழை`;
  return `${d.toLocaleDateString("en-GB", { weekday: "long" })}'s rain`; };
const $ = id => document.getElementById(id);

async function get(name) {
  // the first page's files were already requested by index.html as it loaded; use those
  if (window.__early?.[name]) { const p = window.__early[name]; delete window.__early[name]; return p; }
  try {
    const r = await fetch(`data/${name}`, { cache: "no-cache" });  // revalidate data on every visit
    return r.ok ? r.json() : null;
  } catch { return null; }
}

const state = {};
// English headings in Title Case (13 Dec). Display only: Sinhala and Tamil have no capitals, and their translations
// key on the original sentence-case text, so this runs in English alone and leaves names, units and numbers as they are.
const SMALL = new Set("a an and as at but by for from in into of on or per than the to vs via with up".split(" "));
const UNITS = new Set("mm cm km m h hpa".split(" "));
function titleWord(w, first) {
  return w.replace(/[A-Za-z][A-Za-z']*/g, (t, i) => {
    const lower = t.toLowerCase();
    if (/[A-Z]/.test(t) || UNITS.has(lower) || (SMALL.has(lower) && !(first && i === 0))) return t;
    return t[0].toUpperCase() + t.slice(1);
  });
}
function titleCase(root) {
  root.querySelectorAll("h1, h2, h3").forEach(h => {
    const walk = document.createTreeWalker(h, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement?.closest(".tag, .status, a.tag") ? 2 : 1 });
    let first = true, n;
    while ((n = walk.nextNode())) {
      const parts = n.nodeValue.split(/(\s+)/);
      const out = parts.map(w => { if (!w.trim()) return w; const r = titleWord(w, first); first = false; return r; }).join("");
      if (out !== n.nodeValue) n.nodeValue = out;
    }
  });
}
if (LANG === "en") {
  titleCase(document.body);
  let busy = false;
  new MutationObserver(() => { if (busy) return; busy = true; requestAnimationFrame(() => { titleCase(document.body); busy = false; }); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
}

// A table wider than the screen scrolls sideways: say so, or its last columns look as if they don't exist.
function swipeHints() {
  document.querySelectorAll(".swipe-hint").forEach(e => e.remove());
  for (const tb of document.querySelectorAll("main section.active table")) {
    let w = tb.parentElement;
    while (w && w.tagName !== "SECTION" && !/auto|scroll/.test(getComputedStyle(w).overflowX)) w = w.parentElement;
    if (!w || w.tagName === "SECTION" || w.scrollWidth <= w.clientWidth + 4) continue;
    const cs = getComputedStyle(w), room = w.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (tb.getBoundingClientRect().width <= room + 4) continue;
    const p = document.createElement("p");
    p.className = "swipe-hint"; p.textContent = tr("swipe_more", "Swipe the table sideways for more columns →");
    tb.before(p);
  }
}

const settle = () => { fitSoon(); setTimeout(swipeHints, 150); };

const renderers = {};
let active = "weather";

// ------------------------------------------------------------------ shell
const hashOf = tab => tab === "forecast" ? "rain" : tab, tabOf = hash => hash === "rain" ? "forecast" : hash || "weather";
function setupTabs() {
  const buttons = document.querySelectorAll("nav.tabs button[data-tab]"), nav = document.querySelector("nav.tabs"), more = $("tabs-more");
  // Phones show four tabs and "More"; wider screens show them all (style.css).
  const openMore = on => { nav.classList.toggle("open", on); more.setAttribute("aria-expanded", on); };
  more.addEventListener("click", () => openMore(!nav.classList.contains("open")));
  const go = tab => {
    const heavy = tab === "heavy";   // its own tab until 29 Dec 2026, now a part of the forecast tab: old links still work
    if (heavy) tab = "forecast";
    active = tab;
    openMore(false);
    more.classList.toggle("on", !!document.querySelector(`nav.tabs .extra[data-tab="${tab}"]`));
    buttons.forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab));
    document.querySelector(`nav.tabs button[data-tab="${tab}"]`)?.scrollIntoView({ block: "nearest", inline: "center" });
    document.querySelectorAll("main section").forEach(s => s.classList.toggle("active", s.id === tab));
    if (!heavy) history.replaceState(null, "", tab === "weather" ? location.pathname + location.search : "#" + hashOf(tab));
    Promise.resolve(renderers[tab]?.()).then(settle).catch(e => console.error(e));
    scrollTo(0, 0);
    if (heavy) { $("hv-box").open = true; setTimeout(() => $("hv-box").scrollIntoView({ block: "start" }), 300); }
  };
  $("hv-box").addEventListener("toggle", () => { if ($("hv-box").open) { renderers.heavy(); settle(); } });
  // Charts inside a closed part have no width: draw them again when it opens.
  document.querySelectorAll("#reliability details.fold").forEach(d => d.addEventListener("toggle", () => { if (d.open) { renderScoreboards(); renderChecker(); settle(); } }));
  buttons.forEach(b => b.addEventListener("click", () => go(b.dataset.tab)));
  const h = location.hash.slice(1);
  // Until 29 Dec 2026 the site opened on the rain forecast and wrote #forecast into the address, so old tabs, bookmarks
  // and shared links carry it although they only meant "the site": they open the first page. Its own link is now #rain.
  go(h === "rain" ? "forecast" : h === "forecast" ? "weather" : h === "heavy" || document.getElementById(h)?.matches("main section") ? h : "weather");
  addEventListener("hashchange", () => { const k = tabOf(location.hash.slice(1)); if (k !== active && (k === "heavy" || document.getElementById(k)?.matches("main section"))) go(k); });
  let t;
  addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => Promise.resolve(renderers[active]?.()).then(settle), 150); });
  const isDark = () => document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  const syncSwitch = () => {
    const d = isDark();
    $("theme").setAttribute("aria-checked", d);
    $("theme").title = d ? "Switch to light mode" : "Switch to dark mode";
  };
  syncSwitch();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncSwitch);
  $("theme").addEventListener("click", () => {
    document.documentElement.dataset.theme = isDark() ? "light" : "dark";
    syncSwitch();
    renderers[active]?.();
  });
}
document.documentElement.dataset.theme = "light";   // always open in light mode (the switch still works for the visit)

function townOptions(select, selected) {
  select.innerHTML = state.meta.towns.map(t => `<option value="${t.key}">${t.name}</option>`).join("");
  select.value = selected || state.meta.towns[0].key;
}
const townName = k => state.meta.towns.find(t => t.key === k)?.name ?? k;

// Pickers that also offer the towns inside each district: grouped by district, district first.
// Values: "colombo" for a district, "t:colombo:Ja-Ela" for a town.
function placeOptions(select, selected) {
  const places = state.forecast?.places || [];
  const ds = [...state.meta.towns].sort((a, b) => a.name.localeCompare(b.name));
  select.innerHTML = ds.map(d => {
    const ts = places.filter(p => p.district === d.key && p.name !== d.name).map(p => p.name).sort((a, b) => a.localeCompare(b));
    return `<optgroup label="${d.name} District"><option value="${d.key}">${d.name} (district)</option>` +
      ts.map(n => `<option value="t:${d.key}:${n}">${n}</option>`).join("") + `</optgroup>`;
  }).join("");
  select.value = selected || "colombo";
}
// Towns in the same ~25 km weather grid square as a district point have identical rainfall records.
const sharedNote = P => {
  const sh = state.placesBacktest?.[P.name]?.shares_cell_with;
  return sh ? ` ${P.name} sits in the same ~25 km weather grid square as ${townName(sh)}'s district point, so their rainfall records are the same.` : "";
};
const parsePlace = v => v.startsWith("t:") ? { town: true, district: v.split(":")[1], name: v.split(":").slice(2).join(":") }
                                          : { town: false, district: v, name: townName(v) };
const bundles = {};
function townBundle(district) {
  if (!bundles[district]) bundles[district] = fetch(`data/towns/${district}.json?v=${state.meta.generated_at || ""}`)
    .then(r => r.ok ? r.json() : null).catch(() => null);
  return bundles[district];
}

// ------------------------------------------------------------------ forecast checker
let mapMode = "rain";
// When rain is near-certain in every district the chance map is one flat blue. Then it opens on the chance of a wetter
// day (10–49.9 mm), says so, and the list below stays on the chance of rain until someone picks a map themselves.
let autoMap = false, mapPicked = false;
const listMode = () => autoMap ? "rain" : mapMode;
const syncMapButtons = () => [...$("map-mode").children].forEach(b => b.setAttribute("aria-pressed", b.dataset.m === mapMode));
function chooseMap() {
  if (mapPicked || !state.forecast) return;
  autoMap = amountsOn() && state.forecast.towns.length > 0 && state.forecast.towns.every(t => t.p_rain >= 0.9 && t.p_10 != null);
  mapMode = autoMap ? "b10" : "rain";
  syncMapButtons();
}
let selectedDistrict = null, districtPicked = false;

// The published forecast is the hybrid; its backtest exists for district points (fair period), so show it here.
function hybridNote(k) {
  const bt = state.metrics?.metrics?.by_town_fair?.[k], F = state.metrics?.metrics?.fair;
  if (!bt?.hybrid || !bt?.model) return "";
  const per = F?.test_period ? ` (${F.test_period[0].slice(0, 7)} → ${F.test_period[1].slice(0, 7)})` : "";
  return ` <b>Published forecast = hybrid.</b> At the ${townName(k)} district point over the same later period${per}, the hybrid scored <b>${pct(bt.hybrid.bss, 0)}</b> and Weather Lab alone ${pct(bt.model.bss, 0)}, so the town numbers above are likely on the low side for what's published.`;
}
// How much rain: dry / 1–9.9 / 10–49.9 / 50 mm +, from the chances of ≥ 1, 10, 25 and 50 mm (≥ 25 keeps them consistent).
// Shown only for thresholds that passed their test fixed in advance (forecast.amounts[T].show).
const AMT = [["dry", "Dry (under 1 mm)", "var(--axis)"], ["light", "1–9.9 mm", "#9cc8f0"],
  ["mid", "10–49.9 mm", "#3d84d6"], ["very_heavy", "50 mm +", "#d9443a"]];
const amountsOn = () => { const a = state.forecast?.amounts; return !!(a?.["10"]?.show && a?.["25"]?.show); };
function amountCats(r) {
  if (r?.p_10 == null || r?.p_25 == null) return null;
  const a = r.p_rain, b = Math.min(r.p_10, a), c = Math.min(r.p_25, b), d = Math.min(r.p_heavy, c);
  return { dry: 1 - a, light: a - b, moderate: b - c, heavy: c - d, mid: b - d, very_heavy: d };
}
// Map bands: chance that the day's total falls in 1–9.9 mm or 10–49.9 mm, and its normal for the date.
// 50 mm+: one colour by the chance itself. Traffic-light colours (chance vs usual) read as "safe"/"danger".
const HEAVY_COLOUR = "#7a4db8", HEAVY_FULL = 0.25;
const BANDS = {
  b1: { label: "1–9.9 mm", colour: "#4f9be6", val: t => { const k = amountCats(t); return k ? k.light : null; },
        norm: t => t.p_clim_10 == null ? null : Math.max(0, t.p_clim - t.p_clim_10) },
  b10: { label: "10–49.9 mm", colour: "#1f5fae", val: t => { const k = amountCats(t); return k ? k.mid : null; },
         norm: t => t.p_clim_10 == null ? null : Math.max(0, t.p_clim_10 - t.p_clim_heavy) },
};
function amountBar(r, wide = false) {
  const k = amountCats(r);
  if (!k) return "–";
  const tip = AMT.map(([key, label]) => `${label}: ${pct(k[key], k[key] < 0.1 ? 1 : 0)}`).join("\n");
  const segs = AMT.map(([key, , col]) => k[key] > 0.002 ? `<i style="flex:${k[key]};background:${col}"></i>` : "").join("");
  return `<span class="amt${wide ? " wide" : ""}" title="${tip}"><span class="amt-bar">${segs}</span><span class="amt-n">10 mm + ${chance(r.p_10)}</span></span>`;
}
function amountSummary(d, name) {
  const k = amountCats(d);
  if (!k || !amountsOn()) return "";
  const A = state.forecast.amounts, sk = T => A[T]?.skill ? `${pct(A[T].skill.bss, 0)}` : "–";
  const rg = T => A[T]?.skill?.lo != null ? ` (likely between ${pct(A[T].skill.lo, 0)} and ${pct(A[T].skill.hi, 0)})` : "";
  const per = A["10"]?.test_period ? ` (${A["10"].test_period[0].slice(0, 7)} → ${A["10"].test_period[1].slice(0, 7)})` : "";
  return `<div class="amt-sum"><b>How much rain at ${name}, ${forDay()}</b>${amountBar(d, true)}
    <div class="amt-key">${AMT.map(([key, label, col]) => `<span><i style="background:${col}"></i>${label} <b>${pct(k[key], k[key] < 0.1 && k[key] > 0 ? 1 : 0)}</b></span>`).join("")}</div>
    ${heavyPlainShort()}<details class="small" style="margin-top:6px"><summary>${tr("wx_more", "About these numbers")}</summary><p class="sub small" style="margin:4px 0 0">Daily totals at the district point. Tested on days the models never saw${per}: skill against the calendar odds ${sk("10")} for ≥ 10 mm${rg("10")} and ${sk("25")} for ≥ 25 mm${rg("25")}. Both picked out NASA's satellite-measured rain days well, but 25 mm+ is weaker and less certain, so treat its chance as a rough guide. 50 mm or more is rare, so its chance stays small even on stormy days.</p></details></div>`;
}
// Heavy rain (≥ 50 mm) in plain words, from the test counts (metrics.heavy_main), with the exact figures in brackets
// for specialists. "1 in N" = test days with ≥ 50 mm per day the warning rule caught.
function heavyCounts() {
  const H = state.metrics?.metrics?.heavy_main, M = state.metrics?.metrics?.heavy;
  const a = H?.entries?.model_30, b = H?.entries?.model_20;
  if (!H || !a || !b || !a.hits || !b.hits) return null;
  return { H, M, a, b, n30: Math.round(H.events / a.hits), n20: Math.round(H.events / b.hits) };
}
function heavyPlainShort() {
  const c = heavyCounts(); if (!c) return "";
  return `<p class="sub small" style="margin:4px 0 0">${tr("heavy_plain_short", "The 50 mm + share is for research only, never a warning: in testing, even a 30% chance caught only about 1 in {n30} days with 50 mm or more.", { n30: c.n30 })}</p>`;
}
function heavyPlain() {
  const c = heavyCounts(); if (!c) return "";
  const { H, M, a, b } = c;
  const v = { n30: c.n30, n20: c.n20, events: H.events.toLocaleString("en-GB"), n: H.n.toLocaleString("en-GB"),
    br: pct(H.events / H.n, 1), h30: a.hits, m30: a.misses, f30: a.false_alarms, pod30: pct(a.pod, 1),
    h20: b.hits, m20: b.misses, f20: b.false_alarms, pod20: pct(b.pod, 1),
    bss: M ? pct(M.model.bss, 1) : "–", auc: M ? num(M.model.auc) : "–", ap: M ? num(M.model.avg_precision) : "–" };
  return `<div class="notice" style="margin:0 0 10px"><p style="margin:0">${tr("heavy_plain", "<b>In plain words:</b> this is a research forecast, not a warning. In testing, even a 30% chance caught only about <b>1 in {n30}</b> days with 50 mm or more, and a 20% chance about <b>1 in {n20}</b>. Use it only as a sign that the odds are higher than usual. For warnings, follow the Department of Meteorology, the Disaster Management Centre (117) and NBRI.", v)}</p>
    <p class="small muted" style="margin:6px 0 0">${tr("heavy_plain_pro", "(For specialists: {events} days with ≥ 50 mm out of {n} district-days in the unseen test years, 2022–2026, a base rate of {br}. Warning at ≥ 30%: {h30} caught, {m30} missed, {f30} false alarms, POD {pod30}. At ≥ 20%: {h20} caught, {m20} missed, {f20} false alarms, POD {pod20}. Brier skill {bss}, AUC {auc}, average precision {ap}: good at ranking risky days, poor at catching them.)", v)}</p></div>`;
}
// Headline score against NASA satellite rain (IMERG, ≥ 1 mm), which no model learned from: the stricter check.
// ERA5 flatters our model (it learned from ERA5, and ERA5 counts more days as rainy), so this comes first.
function satScore() {
  const a = state.metrics?.metrics?.imerg?.strict?.adjusted, F = state.metrics?.metrics?.fair;
  const k = a?.skill; if (!k?.hybrid) return null;
  return { a, k, era: F?.bootstrap?.skill?.hybrid?.bss,
    v: { sat: pct(k.hybrid.bss, 0), lo: pct(k.hybrid.lo, 0), hi: pct(k.hybrid.hi, 0), ecmwf: pct(k.ecmwf_cal?.bss, 0),
      model: pct(k.model?.bss, 0), markov: pct(k.markov?.bss, 0), era: pct(F?.bootstrap?.skill?.hybrid?.bss, 0),
      fit0: a.fit_period[0], fit1: a.fit_period[1], t0: a.test_period[0], t1: a.test_period[1],
      n: a.n.toLocaleString("en-GB"), days: a.n_days, B: a.B.toLocaleString("en-GB") } };
}
function satHeadline() {
  const c = satScore(); if (!c) return "";
  const row = (n, x, on) => `<div class="cmp-row${on ? " on" : ""}"><span>${n}</span><span class="cmp-bar"><i style="width:${Math.max(0, Math.min(100, 100 * x / 0.6))}%"></i></span><b>${pct(x, 0)}</b></div>`;
  return `<div class="card rel-top"><div class="rel-big">${c.v.sat}</div>
    <p style="margin:0 0 4px"><b>${tr("rel_big", "better than just using the calendar.")}</b> ${tr("rel_big2", "Checked against rain seen by NASA's satellite. The true figure is most likely between {lo} and {hi}.", c.v)}</p>
    <div class="cmp">${row(tr("rel_us", "The forecast we publish"), c.k.hybrid.bss, 1)}${c.k.ecmwf_cal ? row(tr("rel_ec", "ECMWF alone (Europe)"), c.k.ecmwf_cal.bss) : ""}${c.k.model ? row(tr("rel_own", "Our own model alone"), c.k.model.bss) : ""}${c.k.markov ? row(tr("rel_yest", "\"Same as yesterday\" method"), c.k.markov.bss) : ""}</div>
    <p class="small" style="margin:8px 0 0">${tr("rel_plain", "Our own model alone is behind ECMWF. The two together, with four more professional forecasts, beat both.")}</p>
    <details class="small" style="margin-top:8px"><summary>${tr("rel_spec", "The full explanation")}</summary><p style="margin:8px 0 0">${tr("sat_headline", "<b>The headline score, against NASA satellite rain:</b> the published forecast (the hybrid) was <b>{sat} better than the calendar odds</b> (95% range {lo} to {hi}). ECMWF alone scored {ecmwf}, our model alone {model} and the simple \"yesterday's pattern\" method {markov}. We lead with this check because no model learned from the satellite. Against ERA5, which our model learned from and which counts more days as rainy, the hybrid scores {era}: that number flatters us. Against the satellite, our model alone is clearly behind ECMWF; the hybrid is clearly ahead of it.", c.v)}</p>
    <p class="small muted" style="margin:6px 0 0">${tr("sat_headline_pro", "(For specialists: Brier skill vs climatology, NASA GPM IMERG ≥ 1 mm at the 25 district points. Every forecast recalibrated to the satellite's rain frequency on {fit0} → {fit1}, scored on {t0} → {t1}: {n} district-days on {days} days; 95% ranges from {B} resamples of whole days. ERA5 figure: same forecasts, ERA5 ≥ 1 mm, no recalibration, the fair comparison's later days.)", c.v)}</p></details></div>`;
}
function renderDistrictPanel() {
  const panel = $("district-panel"), f = state.forecast;
  let auto = false;
  if (!selectedDistrict && f?.towns?.length) {   // start with the district last looked at on the Weather tab
    try { const m = (localStorage.getItem("lw-weather-place") || "").match(/— (.*) District/);
      selectedDistrict = m && state.meta.towns.find(t => t.name.toLowerCase() === m[1].toLowerCase())?.key || null; } catch { /* storage off */ }
  }
  if (!selectedDistrict && f?.towns?.length) {
    // open on the district with the highest chance, so the panel is never an empty box
    selectedDistrict = [...f.towns].sort((a, b) => b.p_rain - a.p_rain)[0].town;
    auto = true;
  }
  if (!selectedDistrict) {
    panel.innerHTML = `<p class="sub" style="margin:0"><b>Click a district on the map</b> to see the forecast for the towns inside it.</p>`;
    return;
  }
  const t = state.meta.towns.find(x => x.key === selectedDistrict);
  const d = f?.towns.find(x => x.town === selectedDistrict);
  // The district's main town is its forecast point, so it gets one row, not two (the town copy differs only by rounding).
  const places = (f?.places || []).filter(p => p.district === selectedDistrict && p.name !== t.name);
  const thr = state.meta.targets;
  if (!d) {
    panel.innerHTML = `<h2 style="margin:0 0 4px">${t.name} District</h2><p class="sub" style="margin:0">No forecast yet for this district. It starts with the first forecast after the 25-district retrain.</p>`;
    return;
  }
  const dsk = state.metrics?.metrics?.by_town?.[selectedDistrict];
  const rows = [{ name: `${t.name} <span class="muted small" style="font-weight:450">district point</span>`, p_rain: d.p_rain, p_heavy: d.p_heavy, p_10: d.p_10, p_25: d.p_25, today_precip: d.today_precip, elevation: t.elevation, hl: true,
                  skill: dsk ? { bss: dsk.model.bss, markov_bss: dsk.markov.bss, auc: dsk.model.auc, unseen_cell: false } : null },
                ...places.map(p => ({ ...p, skill: state.placesBacktest[p.name] }))];
  const skillCell = r => {
    const k = r.skill;
    if (!k || k.bss == null) return `<span class="muted">not yet</span>`;
    const note = k.shares_cell_with ? `shares weather data with the ${townName(k.shares_cell_with)} district point` : k.unseen_cell ? "location never seen in training" : "district point";
    return `<span title="Brier skill vs this town's own climatology, test years. Markov baseline ${pct(k.markov_bss, 0)}. AUC ${num(k.auc, 2)}. ${note}.">${pct(k.bss, 0)}</span>`;
  };
  panel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap">
      <h2 style="margin:0">${t.name} District${auto ? ` <span class="muted small" style="font-weight:450">highest chance ${forDay()} · click any district to switch</span>` : ""}</h2><span class="muted small">${t.region} Province · ${t.zone} zone · normal for the date ${pct(d.p_clim)}</span></div>
    ${amountSummary(d, `the ${t.name} district point`)}
    <div class="table-scroll" style="margin-top:8px">${scoreTable(rows, [
      { label: "Town", get: r => r.name, cls: "sticky" },
      { label: `Rain ≥ ${thr.rain_mm} mm`, num: true, get: r => `<span class="swatch" style="background:color-mix(in oklab, var(--series-1) ${Math.round(10 + 80 * r.p_rain)}%, var(--surface-1))"></span>${chance(r.p_rain)}` },
      ...(amountsOn() ? [{ label: "How much", get: r => amountBar(r), title: "Chance of each daily total: dry, 1–9.9 mm, 10–49.9 mm, 50 mm or more (hover a bar for the numbers)" }] : []),
      { label: `Heavy ≥ ${thr.heavy_mm} mm`, num: true, get: r => pct(r.p_heavy, 1) },
      { label: obsLabel(), num: true, get: r => r.today_precip == null ? "–" : `${r.today_precip} mm` },
      { label: "Elevation", num: true, get: r => r.elevation == null ? "–" : `${r.elevation} m` },
      { label: "Tested skill*", num: true, get: skillCell, title: "Backtest skill vs climatology on 2022→ test years, Weather Lab model without the professional forecasts" },
    ], "compact")}</div>
    <details class="small" style="margin-top:8px"><summary>${tr("dp_more", "About the town forecasts")}</summary><p class="sub small" style="margin:6px 0 0">${places.length ? (Object.keys(state.placesBacktest).length
        ? "Town forecasts use the same model, fed with each town's own weather. <b>*Tested skill</b> is the town's backtest on the test years: how much better than the town's own calendar odds (hover for detail). It is Weather Lab alone: the professional forecasts that feed the hybrid were only collected for the district points, so towns can't be backtested as hybrid yet. Most towns are places the model never trained on. Towns close together often share weather data, so similar numbers are expected." + hybridNote(selectedDistrict)
        : "Town forecasts use the same model, fed with each town's own weather. Their backtest is still downloading (“not yet”); the published scores are for the district points. Towns close together often share weather data, so similar numbers are expected.") : "No town list for this district yet."}</p></details>
    <div id="dp-recent" class="dp-recent"></div>`;
  // Spare height under the town table: the district's rain over the last 30 days (hidden when there's no room).
  const rec = state.climate?.towns?.[selectedDistrict]?.recent;
  if (rec?.dates?.length) {
    const n = Math.min(30, rec.dates.length), ds = rec.dates.slice(-n), ps = rec.precip.slice(-n);
    fill($("dp-recent"), h => {
      if (h < 1) return;
      $("dp-recent").innerHTML = `<h3 style="margin:10px 0 2px;font-size:14px">Rain at the district point, last ${n} days of final data</h3>`;
      const box = document.createElement("div"); $("dp-recent").appendChild(box);
      bars(box, { categories: ds.map(d => d.slice(5)), height: Math.max(80, h - 64), min: 0, fmt: v => v.toFixed(0), yTitle: "mm",
        series: [{ name: "Daily rain (ERA5)", color: C.model, values: ps }], tipTitle: i => fmtDate(ds[i]) });
    }, { base: 0, min: 0, max: 360, hideBelow: 150 });
    settle();
  }
}
// Label nudges (SVG units) where a district's box centre isn't a good spot.
const NUDGE = { colombo: [-14, 0], gampaha: [-6, 0], kalutara: [-4, 2], puttalam: [4, 10], jaffna: [8, 6],
  trincomalee: [-6, 18], hambantota: [6, 4], galle: [-4, 0], kurunegala: [0, -10], mannar: [0, 10], batticaloa: [-6, 0] };

function renderMap() {
  const f = state.forecast, byTown = Object.fromEntries((f?.towns || []).map(t => [t.town, t]));
  const missing = state.meta.towns.filter(t => !byTown[t.key]).length;
  const areas = {};
  for (const t of state.meta.towns) {
    const r = byTown[t.key];
    if (!r) {
      areas[t.key] = { label: t.name, muted: true, fill: "url(#nodata-hatch)",
        tip: `<b>${t.name}</b><div>${t.region} Province</div><div class="muted">Joins at the next retrain, once its history has downloaded.</div>` };
    } else if (BANDS[mapMode]) {
      const B = BANDS[mapMode], v = B.val(r), n = B.norm(r);
      areas[t.key] = { label: t.name, fill: v == null ? "url(#nodata-hatch)" : `color-mix(in oklab, ${B.colour} ${Math.round(8 + 85 * Math.min(1, v / 0.6))}%, var(--surface-1))`,
        tip: `<b>${t.name}</b><div class="row"><span>Chance of ${B.label}</span><b>${pct(v)}</b></div><div class="row"><span>Normal for date</span><b>${pct(n)}</b></div>` };
    } else if (mapMode === "heavy") {
      const st = heavyStatus(r.p_heavy, r.p_clim_heavy);
      areas[t.key] = { label: t.name, fill: `color-mix(in oklab, ${HEAVY_COLOUR} ${Math.round(6 + 87 * Math.min(1, r.p_heavy / HEAVY_FULL))}%, var(--surface-1))`,
        tip: `<b>${t.name}</b><div class="row"><span>Chance ≥ ${state.meta.targets.heavy_mm} mm</span><b>${pct(r.p_heavy, 1)}</b></div><div class="row"><span>Normal</span><b>${pct(r.p_clim_heavy, 1)}</b></div><div>${st.icon ? st.icon + " " : ""}${st.label} (research only)</div>` };
    } else {
      areas[t.key] = { label: t.name, fill: `color-mix(in oklab, var(--series-1) ${Math.round(10 + 80 * r.p_rain)}%, var(--surface-1))`,
        tip: `<b>${t.name}</b><div class="row"><span>Chance of rain</span><b>${chance(r.p_rain)}</b></div><div class="row"><span>Normal for date</span><b>${pct(r.p_clim)}</b></div>` };
    }
  }
  districtMap($("fc-map"), { areas, labelNudge: NUDGE, selected: selectedDistrict,
    onClick: key => { selectedDistrict = key; districtPicked = true; renderMap(); renderDistrictPanel(); renderRank(); $("district-panel").scrollIntoView({ behavior: "smooth", block: "nearest" }); } });
  $("fc-mean").hidden = listMode() !== "rain";
  $("fc-mean").innerHTML = `<b>A high chance means rain is likely, not that it will be heavy.</b> Even one light shower (${state.meta.targets.rain_mm} mm) counts as rain.`;
  const dark = document.documentElement.dataset.theme === "dark";   // on a dark page the map gets lighter, not darker
  $("map-note").innerHTML = (autoMap ? `<b>${tr("map_auto", "Rain is likely everywhere, so this map shows where it could be heavier.")}</b> ` : "") + (mapMode === "rain" ? `${dark ? "Brighter" : "Darker"} blue = higher chance of rain ${forDay()}. `
      : BANDS[mapMode] ? `<span>${tr(dark ? "map_band_d" : "map_band", (dark ? "Brighter" : "Darker") + " = higher chance of {x} {day} (full colour at 60% or more).", { x: BANDS[mapMode].label, day: relDay(f?.target_date) === "today" ? tr("fp_today", "today") : relDay(f?.target_date) === "tomorrow" ? tr("fp_tomorrow", "tomorrow") : "" })}</span> `
      : "Stronger purple = higher chance of 50 mm or more (full colour at 25% or more). <b>Research only: a faint colour does not mean safe.</b> ")
    + (missing ? `Hatched: no forecast yet for ${missing} districts. ` : "")
    + `<br><span class="muted">District map: <a href="https://mapsvg.com/maps/sri-lanka">MapSVG</a> via <a href="https://github.com/VictorCazanave/svg-maps">svg-maps</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</span>`;
}

// "2026-01-08" → "January 2026" (for sentences that name the split of an out-of-sample test).
const monthYear = iso => iso ? new Date(iso.slice(0, 10) + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { month: "long", year: "numeric" }) : "the middle of the period";

// Which professional-forecast runs fed the hybrid, against the archive the hybrid was tested on.
function runNote(f) {
  const R = f.nwp_runs;
  if (!R || !f.towns.some(t => t.method?.startsWith("hybrid"))) return "";
  const fmtRun = r => r ? `${r.run.slice(11, 13)} UTC ${new Date(r.run).toLocaleDateString((window.LOC || "en-GB"), { day: "numeric", month: "short", timeZone: "UTC" })}` : "unknown";
  const e = R.ecmwf, a = f.archive_lead_h || [24, 30];
  const L = e?.lead_to_midday_h;
  const verdict = !e ? "" : L < a[0] - 3 ? "fresher than" : L > a[1] + 6 ? "older than" : L >= a[0] && L <= a[1] ? "within" : "close to";
  return ` <span class="muted">Runs used: ECMWF ${fmtRun(e)}, GFS ${fmtRun(R.gfs)}, ICON ${fmtRun(R.icon)}.${e ? ` ECMWF's run started ${e.lead_to_midday_h} h before midday of the forecast day: ${verdict} the ${a[0]}–${a[1]} h of the day-ahead runs the hybrid was tested on.` : ""}</span> <span class="muted">${R.aifs || R.gem ? `AIFS and GEM are used too: AIFS ${fmtRun(R.aifs)}, GEM ${fmtRun(R.gem)}.` : "AIFS and GEM are used too, but their run times aren't recorded yet."}</span>`;
}

// Say plainly which method made tonight's numbers. Forecasts issued before the hybrid existed carry no method.
const NWP_NAMES = { ecmwf_ifs025: "ECMWF", ecmwf_aifs025_single: "ECMWF's AI model AIFS", gfs_seamless: "GFS", icon_seamless: "ICON", gem_global: "Canada's GEM" };
function methodNote(towns) {
  if (!towns.some(t => t.method)) return "";
  const hy = towns.filter(t => t.method === "hybrid").length, h3 = towns.filter(t => t.method === "hybrid3").length;
  const ms = (state.forecast?.hybrid_models?.length ? state.forecast.hybrid_models : ["ecmwf_ifs025", "gfs_seamless", "icon_seamless"]).map(m => NWP_NAMES[m] || m);
  const list = ms.length > 1 ? ms.slice(0, -1).join(", ") + " and " + ms.at(-1) : ms[0];
  // Which professional forecasts didn't arrive tonight, said in words (the record keeps the method per district).
  const miss = Object.entries(state.forecast?.nwp_missing || {}).map(([m, ts]) => `${NWP_NAMES[m] || m} (${ts.length === towns.length ? "all districts" : `${ts.length} district${ts.length > 1 ? "s" : ""}`})`);
  const missText = miss.length ? ` Didn't arrive tonight: ${miss.join(", ")}.` : "";
  if (hy === towns.length) return ` <span class="muted">Method: hybrid, the Weather Lab model corrected with ${ms.length} professional rain forecasts for the same day (${list}).</span>`;
  if (hy + h3 === 0) return ` <span class="status"><span class="dot" style="background:var(--warning)"></span><b>Tonight: Weather Lab alone.</b></span> <span class="muted">The professional forecasts the hybrid needs weren't available when this was issued, so these are the model's own probabilities.${missText} The record shows which method made each forecast.</span>`;
  const parts = [`the full hybrid (${ms.length} forecasts) for ${hy} of ${towns.length} districts`];
  if (h3) parts.push(`the earlier 3-model hybrid (ECMWF, GFS and ICON) for ${h3}`);
  const wl = towns.length - hy - h3;
  if (wl) parts.push(`Weather Lab alone for ${wl}`);
  return ` <span class="status"><span class="dot" style="background:var(--warning)"></span><b>Not every professional forecast arrived.</b></span> <span class="muted">Method tonight: ${parts.join("; ")} (marked in the list).${missText}</span>`;
}

function renderForecastCards() {
  const f = state.forecast;
  chooseMap();
  renderDistrictPanel();   // picks the district the map then marks
  renderMap();
  if (!f) {
    $("fc-lede").textContent = "No forecast has been issued yet. The daily job publishes one each evening.";
    return;
  }
  const rel = relDay(f.target_date);
  const stale = f.target_date < slISO(0);   // an evening was missed: say so, never "Will it rain yesterday?"
  $("fc-h1").textContent = stale ? tr("fc_stale", "Today's forecast hasn't arrived") : `Will it rain ${rel ?? "on " + wkd(f.target_date)}?`;
  if (stale) { $("fc-lede").innerHTML = tr("fc_stale2", "Our last evening run failed, so this is the forecast for a day that is already over. The next one comes this evening, around 6 pm. For today, see the Weather tab.") + ` (<b>${fmtDate(f.target_date)}</b>)`; $("fc-how-text").innerHTML = methodNote(f.towns) + runNote(f); renderRank(); return; }
  $("fc-lede").innerHTML = `<span>Chance of at least ${state.meta.targets.rain_mm} mm of rain on <b>${fmtDate(f.target_date)}</b>, ${f.season}. Issued ${new Date(f.issued_at).toLocaleString((window.LOC || "en-GB"), { timeZone: "Asia/Colombo", dateStyle: "medium", timeStyle: "short" })} Sri Lanka time.</span>` +
    (f.towns.every(t => !t.method || t.method === "hybrid") ? "" : methodNote(f.towns));   // anything unusual stays in sight
  $("fc-how-text").innerHTML = methodNote(f.towns) + runNote(f);
  renderRank();
}

// One aligned row per district: bar = chance tomorrow, tick = normal for the date. Follows the map's
// Rain / Heavy switch; click a row to open that district's towns, like clicking the map.
let rankSort = "chance";
function renderRank() {
  const f = state.forecast;
  if (!f) return;
  const heavy = listMode() === "heavy", B = BANDS[listMode()], info = Object.fromEntries(state.meta.towns.map(t => [t.key, t]));
  const val = t => (B ? B.val(t) : heavy ? t.p_heavy : t.p_rain) ?? 0, norm = t => (B ? B.norm(t) : heavy ? t.p_clim_heavy : t.p_clim) ?? 0;
  const rows = [...f.towns].sort(rankSort === "name" ? (a, b) => a.name.localeCompare(b.name)
    : rankSort === "province" ? (a, b) => (info[a.town].region + a.name).localeCompare(info[b.town].region + b.name)
    : (a, b) => val(b) - val(a));
  const top = heavy || B ? Math.max(heavy ? 0.05 : 0.2, ...rows.map(t => Math.max(val(t), norm(t)))) : 1;  // smaller chances: own scale
  const thr = state.meta.targets;
  const what = B ? `chance of ${B.label}` : heavy ? `chance of ≥ ${thr.heavy_mm} mm` : "chance of rain";
  $("fc-rank-title").textContent = `All ${rows.length} districts, ${what}`;
  const head = second => `<div class="rank-row rank-head${second ? " second" : ""}" aria-hidden="true"><span>District</span><span>${B ? `Chance of ${B.label}` : heavy ? `Chance of ${thr.heavy_mm} mm +` : "Chance of rain"}</span><span class="num">Chance</span><span class="num">Usually</span><span class="num">${obsLabel()}</span></div>`;
  const rowHTML = t => {
    const v = val(t), n = norm(t), d = v - n;
    const vs = heavy ? `${d >= 0 ? "+" : "−"}${(100 * Math.abs(d)).toFixed(1)}` : `${Math.abs(d) < 0.005 ? "±" : d > 0 ? "+" : "−"}${Math.round(100 * Math.abs(d))}`;
    return `<button class="rank-row${selectedDistrict === t.town ? " sel" : ""}" data-k="${t.town}" role="listitem"
      aria-label="${t.name}: ${chance(v, heavy ? 1 : 0)} chance, normal ${pct(n, heavy ? 1 : 0)}">
      <span class="nm">${t.name}${t.method === "model" && f.towns.some(x => x.method !== "model") ? ' <span class="muted" title="Weather Lab alone: no professional forecast">*</span>' : t.method === "hybrid3" ? ' <span class="muted" title="Earlier 3-model hybrid: a newer professional forecast was missing">†</span>' : ""}</span>
      <span class="track"><span class="fill" style="width:${(100 * v) / top}%;${heavy ? `background:${HEAVY_COLOUR}` : B ? `background:${B.colour}` : ""}"></span><span class="tick" style="left:calc(${(100 * n) / top}% - 1px)"></span></span>
      <span class="num pc">${chance(v, heavy ? 1 : 0)}</span>
      <span class="num vs ${d > (heavy ? 0.005 : 0.08) ? "up" : d < -(heavy ? 0.005 : 0.08) ? "down" : ""}" title="${vs} percentage points from the usual chance">${pct(n, heavy ? 1 : 0)}</span>
      <span class="num td">${t.today_precip == null ? "–" : `${t.today_precip} mm`}</span></button>`;
  };
  // Two columns on wide screens, each with its own header; province labels repeat at the top of the second.
  let half = Math.ceil(rows.length / 2);
  if (rankSort === "province") {   // never split a province across the two columns
    const cuts = rows.map((t, i) => i).filter(i => i > 0 && info[rows[i].town].region !== info[rows[i - 1].town].region);
    // weigh each column by rows + province headings, pick the most balanced boundary
    const groupsBefore = i => new Set(rows.slice(0, i).map(t => info[t.town].region)).size;
    const groupsAfter = i => new Set(rows.slice(i).map(t => info[t.town].region)).size;
    if (cuts.length) half = cuts.reduce((b, i) => Math.abs((i + groupsBefore(i)) - (rows.length - i + groupsAfter(i))) <= Math.abs((b + groupsBefore(b)) - (rows.length - b + groupsAfter(b))) ? i : b, cuts[0]);
  }
  const col = (part, second) => {
    let last = second && rankSort === "province" ? null : "";
    return head(second) + part.map((t, k) => {
      const region = info[t.town].region;
      let g = "";
      if (rankSort === "province" && region !== last) {
        g = `<div class="rank-group">${region} Province${second && k === 0 && info[rows[half - 1].town].region === region ? " (continued)" : ""}</div>`;
        last = region;
      }
      return g + rowHTML(t);
    }).join("");
  };
  $("fc-rank").innerHTML = `<div class="rank-cols"><div>${col(rows.slice(0, half), false)}</div><div>${col(rows.slice(half), true)}</div></div>`;
  $("fc-rank").querySelectorAll(".rank-row[data-k]").forEach(b => b.addEventListener("click", () => {
    selectedDistrict = b.dataset.k; districtPicked = true; renderMap(); renderDistrictPanel(); renderRank();
    $("district-panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }));
  // A plain key above the chart (not below 25 rows): what the bar, the tick and "rain" mean.
  $("fc-rank-key").innerHTML = `<span><i class="k-bar"${B || heavy ? ` style="background:${B ? B.colour : HEAVY_COLOUR}"` : ""}></i>${B || heavy ? "Forecast chance" : "Chance of rain"}</span>` +
    `<span><i class="k-tick"></i>Usual chance for this date</span>` +
    `<span class="muted">${heavy ? "Heavy-rain chances are small, so the bars have their own scale." : B ? "" : "Rain means 1 mm or more in the day: enough to wet the ground."}</span>`;
  $("fc-rank-note").innerHTML = "" +
    (f.towns.some(t => t.method === "model") && f.towns.some(t => t.method !== "model") ? " * Weather Lab alone: the professional forecast was missing." : "") +
    (f.towns.some(t => t.method === "hybrid3") ? " † Earlier 3-model hybrid: AIFS or GEM was missing." : "");
}
document.addEventListener("click", e => {
  const b = e.target.closest("#fc-sort button");
  if (!b) return;
  rankSort = b.dataset.s;
  document.querySelectorAll("#fc-sort button").forEach(x => x.setAttribute("aria-pressed", x === b));
  renderRank();
});

// With "cards" in tableClass each row becomes a small card on a phone: the label travels with its number.
function scoreTable(rows, cols, tableClass = "") {
  const lab = c => /\bcards\b/.test(tableClass) && !/sticky/.test(c.cls || "") ? `<span class="cl">${c.label}</span>` : "";
  const cl = c => [c.num ? "num" : "", c.cls || ""].join(" ").trim();
  return `<table class="data ${tableClass}"><thead><tr>${cols.map(c => `<th class="${cl(c)}" title="${c.title || ""}">${c.label}</th>`).join("")}</tr></thead>
  <tbody>${rows.map(r => `<tr class="${r.hl ? "hl" : ""}">${cols.map(c => `<td class="${cl(c)}">${lab(c)}${c.get(r)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
const SCORE_COLS = [
  { label: "Brier ↓", num: true, get: r => num(r.brier), title: "Mean squared error of the probability; lower is better" },
  { label: "Skill vs climatology ↑", num: true, get: r => pct(r.bss, 1), title: "1 − Brier/Brier(climatology)" },
  { label: "AUC ↑", num: true, get: r => num(r.auc), title: "How well rainy days are ranked above dry ones" },
  { label: "Accuracy", num: true, get: r => pct(r.accuracy, 1) },
  { label: "Rain caught (POD)", num: true, get: r => pct(r.pod, 0) },
  { label: "False alarms (FAR)", num: true, get: r => pct(r.far, 0) },
];

// ------------------------------------------------------------------ the Internet Computer forecast record
// Each evening forecast is also added to a record on the Internet Computer (ic/src/record/main.mo) whose code
// accepts one entry per day, only before that day starts, and never changes or deletes one. Here we read the
// record and check it against the forecasts this page shows. (A stronger, independent check is in ic/README.md.)
let icDone = false;
async function renderIcRecord() {
  const box = $("fc-ic");
  if (icDone) return;
  const ic = await get("ic.json");
  if (!ic?.record_url) { box.innerHTML = ""; return; }
  icDone = true;
  const base = ic.record_url.replace(/\/$/, "");
  const ours = {};
  for (const r of state.ledger?.recent || []) if (r.issue_slot === "evening") (ours[r.target_date] ||= {})[r.town] = r;
  let days = [];
  try { days = await (await fetch(base + "/", { cache: "no-cache" })).json(); } catch { days = null; }
  if (!days) { box.innerHTML = `<div class="card ledger-box" style="margin-top:12px"><p class="sub small" style="margin:0">Couldn't reach the Internet Computer forecast record just now.</p></div>`; return; }
  let match = 0, differ = [], lastAt = null, lastDay = null;
  for (const d of days) {
    let e;
    try { e = await (await fetch(`${base}/${d}`, { cache: "no-cache" })).json(); } catch { continue; }
    const mine = ours[d] || {};
    const ok = (e.forecast?.districts || []).every(x => {
      const m = mine[x.town];
      return m && ["p_rain", "p_heavy"].every(f => x[f] == null || Math.abs(+x[f] - +m[f]) < 1e-9);
    });
    ok ? match++ : differ.push(d);
    if (!lastDay || d > lastDay) { lastDay = d; lastAt = e.recordedAtNanos; }
  }
  const at = lastAt ? new Date(lastAt / 1e6) : null;
  const before = at ? (Date.parse(`${lastDay}T00:00:00+05:30`) - at) / 3600e3 : null;
  box.innerHTML = `<div class="card ledger-box" style="margin-top:12px">
    <p style="margin:0 0 6px"><b>🔒 Locked on the Internet Computer.</b> Each evening's forecast is also written to a record on the Internet Computer blockchain before the day starts. The record's own code refuses changes, deletions and late entries, and stamps the time itself, so nobody, including us, can quietly edit a forecast after the rain is known.</p>
    <p class="sub small" style="margin:0">${days.length ? `<span>Checked just now: <b>${match} of ${days.length}</b> recorded days match the forecasts on this page.</span>` : `<span>The record starts with the next evening forecast.</span>`}${differ.length ? ` <span style="color:var(--critical);font-weight:600">Different: ${differ.map(fmtDate).join("; ")}.</span>` : ""}${at ? ` <span>The latest (${fmtDate(lastDay)}) was recorded ${at.toLocaleString((window.LOC || "en-GB"), { timeZone: "Asia/Colombo", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} Sri Lanka time, ${before.toFixed(1)} h before the day began.</span>` : ""} <a href="${base}/" rel="noopener">The record</a> · <a href="https://github.com/X-355/lanka-weather/blob/main/ic/README.md" rel="noopener">How it works and how to check it yourself</a></p></div>`;
}
function renderLedger() {
  const L = state.ledger;
  const s = L?.summary;
  const pv = s?.provisional_imerg;
  const os_ = s?.off_schedule;
  const fmtIss = a => new Date(a).toLocaleString((window.LOC || "en-GB"), { timeZone: "Asia/Colombo", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const rule = `<p class="sub small"><b>Which forecast is scored.</b> One forecast per district per day, issued in a fixed window (${s?.window ?? "18:00–22:00, the evening before"}), about 2–6 hours before the day starts, so every forecast has nearly the same lead time. Until 29 November the window was 22:00–24:00, so those forecasts were made 0–2 hours ahead. Saved forecasts are never changed or replaced.${os_ ? ` Forecasts issued at any other time are also kept and scored, but separately, and they're left out of the scores above.` : ""}</p>` +
    (os_ ? `<p class="sub small"><b>Off-schedule forecasts (${os_.issued})</b></p>${os_.scores ? `<p class="sub small" style="margin:2px 0 0">Scored separately: skill ${pct(os_.scores.published.bss, 1)} over ${os_.scored} forecasts (Markov ${pct(os_.scores.markov.bss, 1)}).</p>` : ""}<details class="sub small" style="margin:4px 0 0"><summary>Details</summary><ul class="sub small" style="margin:4px 0 0">${os_.issues.slice().reverse().map(x => `<li>${x.n} districts for ${fmtDate(x.target_date)}, issued ${fmtIss(x.issued_at)}: <b>${x.lead_hours} h</b> before the day began (${(x.lead_hours + 24).toFixed(1)} h before it ended), ${/before hybrid/.test(x.method) ? "Weather Lab alone, before the hybrid existed" : x.method}. The evening forecast for the same day is scored in the headline.</li>`).join("")}</ul></details>` : "");
  const bm_ = s?.by_method, meth = bm_ ? `<p class="sub small">Made by: ${Object.entries(bm_).map(([k, v]) => `${k === "hybrid" ? "hybrid" : k === "hybrid3" ? "3-model hybrid (AIFS or GEM missing)" : k === "model" ? "Weather Lab alone (professional forecasts missing)" : "Weather Lab alone (before the hybrid)"} ${v.toLocaleString()}`).join(" · ")}.</p>` : "";
  const prov = pv ? `<div class="card ledger-box" style="margin-top:12px"><b>Next-day check against NASA satellite rain (provisional).</b>
    ${pv.n.toLocaleString()} forecasts, ${pv.first_target} → ${pv.last_target}. Skill vs climatology: published forecast <b>${pct(pv.scores.published?.bss, 1)}</b>,
    Markov baseline ${pct(pv.scores.markov?.bss, 1)}${pv.scores.ecmwf_ens ? `, ECMWF ensemble ${pct(pv.scores.ecmwf_ens.bss, 1)}` : ""}.
    <span class="muted">NASA IMERG is available the day after; the final score uses the reanalysis about six days later.</span></div>` : "";
  if (!s || !s.scored) {
    $("fc-ledger").innerHTML = `<div class="card ledger-box"><p class="lead"><b>${s?.issued ?? 0}</b> district forecasts issued so far, <b>${s?.pending ?? 0}</b> waiting for observations. Final scores appear about six days after each forecast${pv ? "; a provisional next-day check is below" : ""}. Until then, the backtest below is the evidence.</p>${meth}${rule}</div>${prov}`;
    return;
  }
  const a = s.all, same = s.vs_ecmwf_ens ? `<p class="sub small" style="margin-top:0">Same days, probability against probability: published forecast ${pct(s.vs_ecmwf_ens.published.bss, 1)}, model alone ${pct(s.vs_ecmwf_ens.model.bss, 1)}, ECMWF's 51-member ensemble ${pct(s.vs_ecmwf_ens.ecmwf_ens.bss, 1)} (${s.vs_ecmwf_ens.published.n} district-days).</p>` : "";
  // NASA's satellite rain comes first here too (the rule since 19 Dec 2026): our model learned from ERA5, so ERA5 flatters it.
  const R = pv?.ranges, R2 = s.vs_ecmwf_ens?.ranges, ens = pv?.scores?.ecmwf_ens;
  if (R?.published && R2?.published && ens) {
    const p1 = x => pct(x, 1), pts = x => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(100 * x).toFixed(1)}`;
    const g = R.lead_over_ens, g2 = R2.lead_over_ens;
    const head = g.lo > 0 ? tr("live_ahead", "Ahead of ECMWF's ensemble so far.") : g.hi < 0 ? tr("live_behind", "Behind ECMWF's ensemble so far.") : tr("live_level", "Level with ECMWF's ensemble so far.");
    const rg = r => tr("live_range", "95% range {lo} to {hi}", { lo: p1(r.lo), hi: p1(r.hi) });
    $("fc-ledger").innerHTML = `<div class="grid kpis">
    <div class="card kpi"><div class="label">${tr("live_nasa", "Live skill, against NASA satellite rain")}</div><div class="value">${p1(pv.scores.published.bss)}</div><div class="note">${rg(R.published)}</div></div>
    <div class="card kpi"><div class="label">${tr("live_ens", "ECMWF's ensemble, same days")}</div><div class="value">${p1(ens.bss)}</div><div class="note">Markov baseline ${p1(pv.scores.markov?.bss)}</div></div>
    <div class="card kpi"><div class="label">Forecasts scored</div><div class="value">${pv.n.toLocaleString()}</div><div class="note">${pv.first_target} → ${pv.last_target}</div></div>
    <div class="card kpi"><div class="label">${tr("live_era5", "Against ERA5 (flatters us)")}</div><div class="value">${p1(a.model.bss)}</div><div class="note">${tr("live_era5_n", "{n} forecasts, to {d}", { n: s.scored.toLocaleString(), d: s.last_target })}</div></div>
  </div><div class="card ledger-box" style="margin-top:12px"><p class="sub small" style="margin-top:0"><b>${head}</b> ${tr("live_gap", "Our score minus theirs is {g} points against NASA's satellite (95% range {lo} to {hi}, {n} days) and {g2} points against ERA5 ({lo2} to {hi2}, {n2} days). When a range includes zero, the gap could be luck.", { g2: pts(g2.est), lo2: pts(g2.lo), hi2: pts(g2.hi), n2: String(R2.n_days), g: pts(g.est), lo: pts(g.lo), hi: pts(g.hi), n: String(R.n_days) })}</p>
    <p class="sub small">${tr("live_measure", "These live scores use the chances exactly as published. The headline score at the top of this page comes from a longer test in which every forecast was first adjusted to how often the satellite sees rain, so the two can't be compared directly.")}</p>
    <p class="sub small">${tr("live_era5_detail", "Against ERA5, which our model learned from: Brier score {b}, against {c} for the calendar odds; skill over the last 30 days {l}.", { b: num(a.model.brier), c: num(a.climatology.brier), l: p1(s.last30.model.bss) })}</p><details class="small" style="margin-top:8px"><summary>${tr("led_more", "Which forecasts are scored, and how")}</summary>${same}${meth}${rule}</details></div>`;
    return;
  }
  $("fc-ledger").innerHTML = `<div class="grid kpis">
    <div class="card kpi"><div class="label">Forecasts scored</div><div class="value">${s.scored.toLocaleString()}</div><div class="note">${s.first_target} → ${s.last_target}; ${s.pending} pending</div></div>
    <div class="card kpi"><div class="label">Live skill vs climatology</div><div class="value">${pct(a.model.bss, 1)}</div><div class="note">Markov baseline ${pct(a.markov.bss, 1)}</div></div>
    <div class="card kpi"><div class="label">Live Brier score</div><div class="value">${num(a.model.brier)}</div><div class="note">Climatology ${num(a.climatology.brier)}</div></div>
    <div class="card kpi"><div class="label">Last 30 days skill</div><div class="value">${pct(s.last30.model.bss, 1)}</div><div class="note">${s.last30.model.n} district-days</div></div>
  </div><div class="card ledger-box" style="margin-top:12px">${same}${meth}${rule}</div>${prov}`;
}

const range = c => c ? `${pct(c.lo, 1)} to ${pct(c.hi, 1)}` : "–";

function renderTruths(M) {
  const el = $("fc-truths");
  if (!el) return;
  const NAMES = { hybrid: "Hybrid (published)", model: "Weather Lab alone", ecmwf_cal: "ECMWF, calibrated probability", markov: "Markov baseline" };
  const sgn = (x, f) => (x > 0 ? "+" : x < 0 ? "−" : "") + f(Math.abs(x));
  const fA = x => x.toFixed(3), fP = x => `${(100 * x).toFixed(1)}%`;
  const PAIR = { "hybrid - ecmwf_cal": ["the hybrid", "ECMWF"], "hybrid - model": ["the hybrid", "Weather Lab alone"],
                 "model - ecmwf_cal": ["Weather Lab alone", "ECMWF"], "model - markov": ["Weather Lab", "the Markov baseline"] };
  // A pair is only called "better" when its paired difference's 95% range is entirely on one side of zero.
  const verdict = (d, f, what) => {
    const rg = `${sgn(d.est, f)} (95% range ${sgn(d.lo, f)} to ${sgn(d.hi, f)})`;
    return d.lo > 0 ? `ahead on ${what} by ${rg}` : d.hi < 0 ? `behind on ${what} by ${rg}` : `level on ${what}: ${rg}, a range that includes zero`;
  };
  const block = (r, src) => {
    if (!r || !r.ranking) return "";
    const a = r.adjusted, R = r.ranking;
    const rows = Object.entries(R.auc).map(([k, v]) => ({ name: NAMES[k] || k, auc: v, adj: a.skill?.[k], hl: k === "hybrid" }));
    const cmp = Object.keys(R.diff).filter(k => PAIR[k]).map(k => {
      const [x, y] = PAIR[k], ad = a.diff?.[k];
      return `<li>${x[0].toUpperCase() + x.slice(1)} vs ${y}: ${verdict(R.diff[k], fA, "ranking")}${ad ? `; ${verdict(ad, fP, "adjusted skill")}` : ""}.</li>`;
    });
    const adj = Object.values(a.skill || {}).map(v => v.bss), aucs = Object.values(R.auc).map(v => v.auc);
    const plain = [];
    if (adj.length && adj.every(v => v < 0)) {
      plain.push(`<b>No forecast beats the calendar odds ${src === "gauge" ? "at single gauges" : "here"} after adjustment</b> (adjusted skill from ${pct(Math.min(...adj), 0)} to ${pct(Math.max(...adj), 0)}). Every forecast still ranks rain days better than chance (AUC ${num(Math.min(...aucs))} to ${num(Math.max(...aucs))}; 0.5 would be a coin toss). So the likely problem is the adjustment from 25 km squares to single gauges, fitted only on the thin gauge record from ${a.fit_period ? `${a.fit_period[0]} to ${a.fit_period[1]}` : "a few months"}, rather than the forecasts themselves.`);
    }
    if (a.skill?.hybrid && a.skill?.model && a.skill.hybrid.bss < a.skill.model.bss) {
      const d = a.diff?.["hybrid - model"];
      plain.push(`Here the hybrid scores <b>below Weather Lab alone</b> on adjusted skill (${pct(a.skill.hybrid.bss, 0)} vs ${pct(a.skill.model.bss, 0)}${d ? `; difference ${sgn(d.est, fP)}, 95% range ${sgn(d.lo, fP)} to ${sgn(d.hi, fP)}` : ""}), even though it ranks rain days better.`);
    }
    return `<h3 style="margin:14px 0 4px;font-size:15px">${r.label}, ${r.period[0].slice(0, 7)} → ${r.period[1].slice(0, 7)}</h3><p class="sub small" style="margin:0 0 6px">${r.n.toLocaleString()} ${src}-days on ${r.n_days.toLocaleString()} days in ${r.towns} districts, identical for every forecast. ${src === "gauge" ? "Rain fell at the gauge" : src === "CHIRPS" ? "CHIRPS had rain" : "NASA saw rain"} on ${pct(r.wet_freq_truth)} of them, against ${pct(r.wet_freq_era5)} in ERA5's ~25 km squares.</p>` +
      scoreTable(rows, [{ label: "Forecast", get: r => r.name },
        { label: "Ranking (AUC) ↑", num: true, get: r => `<b>${num(r.auc.auc)}</b>`, title: "Chance that a rain day got a higher forecast than a dry day; 0.5 = no better than a coin" },
        { label: "95% range", num: true, get: r => `${num(r.auc.lo)}–${num(r.auc.hi)}` },
        { label: "Adjusted skill ↑", num: true, get: r => r.adj ? pct(r.adj.bss, 1) : "–", title: `Same recalibration for every forecast, fitted on ${a.fit_period[0]} → ${a.fit_period[1]}; scored ${a.test_period[0]} → ${a.test_period[1]} against each ${src === "gauge" ? "gauge" : "district"}'s own calendar odds` },
        { label: "95% range", num: true, get: r => r.adj ? range(r.adj) : "–" }]) +
      (r.n_days < 365 ? `<p class="sub small" style="margin:8px 0 0"><span class="status"><span class="dot" style="background:var(--warning)"></span><b>Under a year of data:</b></span> only ${r.n_days} days, so not every season is in it. Read the ranges, not the order.</p>` : "") +
      (plain.length ? `<p class="sub small" style="margin:8px 0 0">${plain.join(" ")}</p>` : "") +
      (cmp.length ? `<p class="sub small" style="margin:8px 0 2px"><b>Head to head, on the same days</b> (each gap is measured pair by pair, resampling whole days):</p><ul class="sub small" style="margin:0;padding-left:20px">${cmp.join("")}</ul>` : "");
  };
  // Show the all-days table only when it covers more than the table with the professional forecasts.
  const both = (t, src) => {
    if (!t) return "";
    const st = t.strict, ne = t.nwp_era, al = t.all_years;
    const dup = ne && al && ne.n === al.n && ne.period[0] === al.period[0] && ne.period[1] === al.period[1];
    const oofNote = ne ? `<p class="sub small" style="margin:14px 0 0">${st ? "The next table uses more days." : ""} It starts in ${monthYear(state.metrics?.metrics?.fair?.fit_period?.[0])} but is still out of sample: each day's hybrid and ECMWF calibration come from a fit that didn't include it. Days before ${monthYear(state.metrics?.metrics?.fair?.test_period?.[0])} are predicted by a fit on the later months, and later days by a fit on the earlier months.</p>` : "";
    const sa = t.strict_available;
    const noStrict = !st && sa ? `<p class="sub small" style="margin:0"><b>No strict gauge test.</b> After quality checks, only ${sa.n} gauge-days (${sa.n_days} days at ${sa.stations} stations) remain from ${sa.from}: far too few to judge. NOAA's recent Sri Lankan rain records mostly fail the check against NASA's satellite rain, because missing days seem to be stored as 0 mm. Those records are left out.</p>` : "";
    return noStrict + (st ? `<p class="sub small" style="margin:0"><b>Strict test first.</b> Only days from ${st.period[0]}, with the hybrid and ECMWF calibration fitted on earlier months alone. These are the same rows as the fair comparison above.</p>` + block(st, src) : "") +
      oofNote + block(ne, src) + (dup ? "" : block(al, src));
  };
  const g = M.gauges, im = M.imerg;
  if (!g && !im) {
    el.innerHTML = `<p class="muted small" style="margin:0">Rain-gauge and NASA satellite checks appear here after the next retrain.</p>`;
    return;
  }
  el.innerHTML = (g ? `<p class="sub small" style="margin:0"><b>Rain gauges</b> from NOAA's global station archive: ${g.info.stations} Sri Lankan weather stations. A gauge measures one spot, so it sees rain on far fewer days than a 25 km square does, and every forecast here is over-confident about rain at a single gauge. So two fair measures are shown, on identical rows: <b>ranking</b> (does the forecast give higher chances on the days the gauge got rain?) and <b>adjusted skill</b> (every forecast gets the same one-step correction from square to gauge, fitted on earlier days and scored on later ones, against each gauge's own calendar odds). NOAA's Sri Lankan records thin out after early 2024, so the professional-forecast period has far fewer gauge days than the older years.${g.info?.qc ? ` <b>Quality check:</b> from 2022 on, a station's half-year is used only if its rain tracks NASA's satellite rain at all (correlation ≥ 0.3 over at least 30 days). This uses no forecast, so it can't favour one, and it dropped ${g.info.qc.dropped_station_halfyears} station half-years.` : ""}</p>` + both(g, "gauge") : "") +
    (im ? `<p class="sub small" style="margin:${g ? 18 : 0}px 0 0"><b>NASA GPM IMERG</b>: satellite rainfall, calibrated with gauges in its final version. Its days run 05:30–05:30 Sri Lanka time (UTC days), which lowers every score a little but treats all forecasts alike.</p>` + both(im, "satellite") : "");
  // CHIRPS: a third, independent check, run once by experiments/chirps_test.py with rules fixed in advance.
  get("chirps.json").then(c => {
    if (!c || !c.strict || el.querySelector(".chirps-part")) return;
    el.insertAdjacentHTML("beforeend", `<div class="chirps-part"><p class="sub small" style="margin:18px 0 0"><b>CHIRPS</b> from the Climate Hazards Center: rainfall from satellite pictures blended with rain gauges, a third check made independently of NASA's. Its rules were <a href="https://github.com/X-355/lanka-weather/blob/main/experiments/chirps_RULES.md" rel="noopener">fixed in advance</a>. The district's ~25 km square is used; Mullaitivu is left out because its square is mostly sea, which CHIRPS doesn't cover.</p>${both(c, "CHIRPS")}</div>`);
  }).catch(() => {});
}

function renderScoreboards() {
  const M = state.metrics?.metrics;
  setTimeout(swipeHints, 150);   // this part is drawn again when the backtest file arrives
  if (!M) { $("fc-scoreboard").innerHTML = "<p class='muted'>No evaluation yet.</p>"; return; }
  const sp = state.meta.model.split;
  // Two copies of the model: the test copy (graded on years it never saw) and the published one (retrained monthly on
  // everything). Say so plainly, so nobody reads "never saw" as "the forecast ignores recent years".
  if ($("fc-sat")) $("fc-sat").innerHTML = satHeadline();
  $("fc-test-lede").innerHTML = `A fair exam: a copy of the model learned only from ${sp.train[0].slice(0, 4)}–${sp.train[1].slice(0, 4)} (tuned on ${sp.valid[0].slice(0, 4)}–${sp.valid[1].slice(0, 4)}), then was graded on <b>${sp.test[0]} → ${sp.test[1]}</b> (${M.rain.model.n.toLocaleString()} district-days), years it had never seen. Every forecast below is scored on exactly those days. <b>The forecast published each night is different:</b> it is retrained every month on all the years, these included, so it learns from the latest weather. The live track record above shows how it does.`;
  const names = { model: "Weather Lab model", markov: "Markov chain (yesterday + season)", climatology: "Climatology (calendar odds)", persistence: "Persistence (tomorrow = today)" };
  const rows = Object.entries(M.rain).map(([k, v]) => ({ ...v, name: names[k] || k, hl: k === "model" }));
  $("fc-scoreboard").innerHTML = scoreTable(rows, [{ label: "Forecast", get: r => r.name }, ...SCORE_COLS]);
  const bm = M.bootstrap_main;
  if (bm?.skill?.model) {
    const d = bm.diff["model - markov"];
    $("fc-scoreboard").insertAdjacentHTML("beforeend", `<p class="sub small" style="margin:10px 0 0"><b>Error bars.</b> On any day, one weather system can bring rain to many districts at once, so district-days aren't independent. Resampling whole days ${bm.B.toLocaleString()} times gives a 95% range for the model's skill of <b>${range(bm.skill.model)}</b>, and ${range(bm.skill.markov)} for Markov. The gap between them, ${pct(d.est, 1)} (${pct(d.lo, 1)} to ${pct(d.hi, 1)}), is ${d.lo > 0 ? "clearly above zero: a real difference" : "not clearly above zero"}.</p>`);
  }
  const ps = state.metrics?.places_summary?.unseen_cells;
  if (ps) $("fc-scoreboard").insertAdjacentHTML("beforeend", `<p class="sub small" style="margin:10px 0 0"><b>At places it never trained on</b>: ${ps.n_towns} towns in ${ps.n_cells} separate grid cells, same test years. The model's skill is <b>${pct(ps.model.bss, 1)}</b>, against ${pct(ps.markov.bss, 1)} for the Markov baseline (AUC ${num(ps.model.auc)}).</p>`);

  const F = M.fair;
  if (F) {
    const b = F.bootstrap, dHE = b.diff["hybrid - ecmwf_cal"], dME = b.diff["model - ecmwf_cal"];
    $("fc-nwp-lede").innerHTML = `A fair test, probability against probability. ECMWF gives rain amounts, so its forecasts are turned into probabilities using how often ECMWF's amounts came true in ${F.fit_period[0].slice(0, 7)} → ${F.fit_period[1].slice(0, 7)}. Scored as plain yes/no, as before, ECMWF looks far worse than it is. The <b>hybrid</b> feeds next-day rain from five professional models (ECMWF, ECMWF's AI model AIFS, GFS, ICON and Canada's GEM; AIFS and GEM added in December 2026 after a held-out test) into the Weather Lab forecast, the way forecast offices correct weather models. It was fitted on the same earlier months only. Every row is scored on the same <b>${F.n_test.toLocaleString()} later district-days</b> (${F.test_period[0]} → ${F.test_period[1]}).`;
    const rows2 = Object.entries(F.entries).map(([k, v]) => ({ ...v, key: k, ci: b.skill[k], hl: k === "hybrid" }));
    $("fc-nwp").innerHTML = scoreTable(rows2, [
      { label: "Forecast", get: r => r.label },
      { label: "Skill vs climatology ↑", num: true, get: r => r.ci ? `<b>${pct(r.ci.bss, 1)}</b>` : pct(r.bss, 1) },
      { label: "95% range", num: true, get: r => r.ci ? `${pct(r.ci.lo, 1)} to ${pct(r.ci.hi, 1)}` : "<span class='muted'>–</span>" },
      SCORE_COLS[0], SCORE_COLS[3], { label: "Type", get: r => `<span class="muted">${r.kind}</span>` },
    ]) + `<p class="sub small" style="margin:10px 0 0"><b>What this shows.</b> Weather Lab alone and ECMWF are <b>${dME.lo < 0 && dME.hi > 0 ? "level" : dME.est > 0 ? "apart, Weather Lab ahead" : "apart, ECMWF ahead"}</b>: the difference is ${pct(dME.est, 1)}, with a 95% range of ${pct(dME.lo, 1)} to ${pct(dME.hi, 1)}. ${dHE.lo > 0 ? `The hybrid beats ECMWF by <b>${pct(dHE.est, 1)}</b>` : dHE.hi < 0 ? `ECMWF beats the hybrid by <b>${pct(-dHE.est, 1)}</b>` : `The hybrid and ECMWF are level (${pct(dHE.est, 1)})`} (95% range ${pct(dHE.lo, 1)} to ${pct(dHE.hi, 1)}). ${state.forecast?.towns?.some(t => t.method?.startsWith("hybrid")) ? "The published forecast is now the hybrid." : "The published forecast switches to the hybrid from the next nightly run."} The truth here is still ERA5, which is itself made by ECMWF. That's why the next table checks everything against rain gauges and NASA's satellite rainfall, which no forecast model has seen.</p>`;
  } else {
    $("fc-nwp-lede").textContent = "Archived day-ahead forecasts from operational weather models are not available yet.";
    $("fc-nwp").innerHTML = "";
  }
  renderTruths(M);
  const c = null;
  if (!F && !c) {
    $("fc-nwp-lede").textContent = "Archived day-ahead forecasts from operational weather models are not available yet.";
    $("fc-nwp").innerHTML = "";
  } else if (c) {
    $("fc-nwp-lede").innerHTML = `Day-ahead runs of operational weather models (Open-Meteo archive of forecasts issued ~24 h ahead), ${c.period[0]} → ${c.period[1]}, on the same ${c.n.toLocaleString()} district-days. NWP gives rain amounts, not probabilities, so it is scored as yes/no (≥ 1 mm forecast). Brier punishes yes/no forecasts hard, so compare CSI, POD and FAR as well. <b>Caveat:</b> the "truth" here is ERA5, the same dataset our model learned from, so it has a home advantage the professional models don't. Treat this comparison as indicative until it's repeated against rain gauges.`;
    const rows2 = Object.entries(c.entries).map(([k, v]) => ({ ...v, hl: k === "model" }));
    $("fc-nwp").innerHTML = scoreTable(rows2, [
      { label: "Forecast", get: r => r.label }, { label: "Type", get: r => `<span class="muted">${r.kind}</span>` },
      SCORE_COLS[0], SCORE_COLS[1], SCORE_COLS[3],
      { label: "CSI ↑", num: true, get: r => num(r.csi), title: "Hits / (hits + misses + false alarms)" },
      SCORE_COLS[4], SCORE_COLS[5],
    ]);
  }
  // Charts: the published forecast (hybrid) against ECMWF and Weather Lab alone, on the fair comparison's
  // later period and identical rows. Falls back to model vs Markov on all test years before the hybrid exists.
  const FR = M.fair?.reliability, BT = M.by_town_fair, per = M.fair ? `${M.fair.test_period[0]} → ${M.fair.test_period[1]}` : "";
  $("fc-reliability").innerHTML = "";
  if (FR?.hybrid) {
    $("fc-reliability-sub").textContent = `Same later days as the fair comparison (${per}), judged against ERA5. Points on the dashed line mean the probabilities can be taken at face value.`;
    reliability($("fc-reliability"), { height: 520, series: [
      { name: "Hybrid (published)", color: C.hybrid, points: FR.hybrid },
      { name: "ECMWF, calibrated", color: C.nwp, points: FR.ecmwf_cal },
      { name: "Weather Lab alone", color: C.model, points: FR.model },
    ] });
    // Beside the chart, the same thing in words for the published forecast.
    const rows = FR.hybrid.filter(b => b.n >= 20);
    // Say it plainly when most groups lean the same way (3 points or more).
    const lean = rs => {
      const d = rs.map(b => 100 * (b.obs_freq - b.mean_p)), lo = d.filter(x => x <= -3).length, hi = d.filter(x => x >= 3).length;
      if (Math.max(lo, hi) < rs.length / 2) return "";
      const sel = d.filter(x => lo > hi ? x <= -3 : x >= 3).map(Math.abs);
      return lo > hi ? ` Here it does: in ${lo} of the ${rs.length} groups it rained ${Math.round(Math.min(...sel))}–${Math.round(Math.max(...sel))} points less often than said, so the middle chances run a little high.`
        : ` Here it does: in ${hi} of the ${rs.length} groups it rained ${Math.round(Math.min(...sel))}–${Math.round(Math.max(...sel))} points more often than said, so the middle chances run a little low.`;
    };
    const gap = b => { const d = b.obs_freq - b.mean_p; return Math.abs(d) < 0.03 ? `<span class="muted">about right</span>` : d < 0 ? `${Math.round(-100 * d)} pts less` : `${Math.round(100 * d)} pts more`; };
    $("fc-reliability-table").innerHTML = `<h3 style="margin:0 0 6px;font-size:15px">The published forecast, in plain numbers</h3>` +
      scoreTable(rows, [
        { label: "When it said", get: b => `${Math.round(100 * b.bin_lo)}–${Math.round(100 * b.bin_hi)}%` },
        { label: "It rained", num: true, get: b => `<b>${pct(b.obs_freq)}</b>` },
        { label: "Gap", num: true, get: gap },
        { label: "Days", num: true, get: b => b.n.toLocaleString((window.LOC || "en-GB")), title: "District-days in this group" },
      ], "compact") +
      `<p class="sub small" style="margin:8px 0 0">“Days” counts district-days on the later test period. A gap of a few points is normal; a steady lean one way means the percentages run a little high or low.${lean(rows)}</p>`;
  } else {
    $("fc-reliability-table").innerHTML = "";
    reliability($("fc-reliability"), { series: [
      { name: "Weather Lab model", color: C.model, points: M.reliability.model },
      { name: "Markov baseline", color: C.markov, points: M.reliability.markov },
    ] });
  }
  $("fc-towns").innerHTML = "";
  if (BT) {
    // best first, by the published forecast's skill
    const keys = state.meta.towns.map(t => t.key).filter(k => BT[k]).sort((a, b) => BT[b].hybrid.bss - BT[a].hybrid.bss);
    const worst = keys.reduce((a, k) => (BT[k].hybrid.bss < BT[a].hybrid.bss ? k : a), keys[0]);
    const w = BT[worst].hybrid;
    $("fc-towns-sub").textContent = `Brier skill vs climatology by district on the fair comparison's later days (${per}); higher is better, 0 = no better than the calendar.` +
      (w.base_rate > 0.85 ? ` ${townName(worst)} is lowest because ERA5 has rain there on ${pct(w.base_rate)} of these days. The calendar odds are already hard to beat; NASA's satellite sees rain there on far fewer days.` : "");
    dotplot($("fc-towns"), {
      categories: keys.map(townName),
      series: [
        { name: "Hybrid (published)", color: C.hybrid, values: keys.map(k => BT[k].hybrid.bss) },
        { name: "ECMWF, calibrated", color: C.nwp, values: keys.map(k => BT[k].ecmwf_cal.bss) },
        { name: "Weather Lab alone", color: C.model, values: keys.map(k => BT[k].model.bss) },
      ],
      fmt: v => `${(100 * v).toFixed(0)}%`,
    });
  } else {
    const keys = state.meta.towns.map(t => t.key).filter(k => M.by_town[k]);
    dotplot($("fc-towns"), {
      categories: keys.map(townName),
      series: [
        { name: "Weather Lab model", color: C.model, values: keys.map(k => M.by_town[k].model.bss) },
        { name: "Markov baseline", color: C.markov, values: keys.map(k => M.by_town[k].markov.bss) },
      ],
      fmt: v => `${(100 * v).toFixed(0)}%`,
    });
  }
}

let btLoad = null;
function loadBacktest() {
  return btLoad ||= get("backtest.json").then(b => { state.backtest = b; setupChecker(); renderChecker(); });
}
function lazyBacktest() {
  const el = $("ck-result");
  if (el) el.innerHTML = "<p class='muted'>Loading the test results…</p>";
  if (!el || !("IntersectionObserver" in window)) return loadBacktest();
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); loadBacktest(); } }, { rootMargin: "800px" });
  io.observe(el);
}

function setupChecker() {
  const B = state.backtest;
  if (!B) { $("ck-result").innerHTML = "<p class='muted'>No backtest data.</p>"; return; }
  placeOptions($("ck-town"), "colombo");
  const first = Object.values(B)[0];
  const d = $("ck-date");
  d.min = first.dates[0];
  d.max = first.dates[first.dates.length - 1];
  d.value = d.max;
  $("ck-town").addEventListener("change", renderChecker);
  d.addEventListener("change", renderChecker);
}

function renderChecker() {
  const B = state.backtest;
  if (!B) return;
  const P = parsePlace($("ck-town").value);
  let b = B[P.district], label = P.name;
  if (P.town) {
    const got = (bundles[P.district] && bundles[P.district].__value) || null;
    if (!got) {
      $("ck-result").innerHTML = "<p class='muted'>Loading the town's test results…</p>";
      townBundle(P.district).then(v => { bundles[P.district].__value = v || { towns: {} }; renderChecker(); });
      return;
    }
    const tb = got.towns?.[P.name]?.backtest;
    if (!tb) { $("ck-result").innerHTML = `<p class='muted'>No day-by-day test results for ${P.name} yet. They appear after the next retrain.</p>`; $("ck-timeline").innerHTML = ""; return; }
    b = tb;
  }
  const town = P.district;
  let i = b.dates.indexOf($("ck-date").value);
  if (i < 0) { i = b.dates.length - 1; $("ck-date").value = b.dates[i]; }
  const thr = state.meta.targets.rain_mm, obs = b.obs[i], rained = obs != null && obs >= thr;
  const hasHy = b.hybrid && b.hybrid[i] != null;
  const entries = [...(hasHy ? [["Hybrid (published method)", b.hybrid[i], "prob", true], ["ECMWF, calibrated probability", b.ecmwf_cal[i], "prob"]] : []),
    ["Weather Lab alone", b.p[i], "prob"], ["Markov baseline", b.markov[i], "prob"], ["Climatology", b.clim[i], "prob"]];
  for (const [k, label] of Object.entries(state.meta.nwp_models)) if (b[`nwp_${k}`]) entries.push([`${label.replace(/ \((AI model)\)$/, ", $1")} (rain amount)`, b[`nwp_${k}`][i], "mm"]);
  const verdict = (v, kind) => {
    if (v == null) return "<span class='muted'>no data</span>";
    const yes = kind === "prob" ? v >= 0.5 : v >= thr;
    const right = yes === rained;
    return `<span class="verdict">${right ? "✓ right" : "✗ wrong"}</span>`;
  };
  $("ck-result").innerHTML = `<p style="margin:0 0 10px"><b>${P.town ? `${label} (${townName(town)} District)` : townName(town)}, ${fmtDate(b.dates[i])}</b>. Observed: <b>${obs == null ? "–" : obs.toFixed(1) + " mm"}</b> (${rained ? "a rain day" : "dry"}).</p>
    <table class="data"><thead><tr><th>Forecast</th><th class="num">Said</th><th>Call at 50% / 1 mm</th></tr></thead><tbody>
    ${entries.map(([n, v, kind, hl]) => `<tr class="${hl ? "hl" : ""}"><td>${n}</td><td class="num">${v == null ? "–" : kind === "prob" ? chance(v) + " chance" : v.toFixed(1) + " mm"}</td><td>${verdict(v, kind)}</td></tr>`).join("")}
    </tbody></table>
    ${P.town ? `<p class="sub small" style="margin:10px 0 0">For towns, the test covers Weather Lab alone and the baselines: the archive of professional forecasts was only collected for the 25 district points. The town's calendar odds come from its own record before the test years.</p>` : ""}
    ${hasHy ? `<p class="sub small" style="margin:10px 0 0">The hybrid and calibrated ECMWF shown here come from a fit that didn't include this day: days before ${monthYear(state.metrics?.metrics?.fair?.test_period?.[0])} use a fit on later months, and later days use a fit on earlier ones.</p>` : b.hybrid ? `<p class="sub small" style="margin:10px 0 0">The hybrid starts in February 2024, when the archive of professional forecasts begins.</p>` : ""}
    <p class="sub small" style="margin:10px 0 0">A single day can't show skill. A 30% forecast is supposed to see rain on about 3 days in 10. The tables above are the real test.</p>`;
  const lo = Math.max(0, i - 45), hi = Math.min(b.dates.length, i + 15);
  $("ck-timeline").innerHTML = "";
  timeline($("ck-timeline"), {
    dates: b.dates.slice(lo, hi), obs: b.obs.slice(lo, hi), rainMm: thr,
    series: [...(hasHy ? [{ name: "Hybrid", color: C.hybrid, values: b.hybrid.slice(lo, hi) }] : []),
             { name: "Weather Lab alone", color: C.model, values: b.p.slice(lo, hi) },
             { name: "Climatology", color: C.clim, values: b.clim.slice(lo, hi) }],
  });
}

const showWarnings = tab => { const box = $("fc-metwarn"), slot = $("mw-" + tab); if (box.parentElement !== slot) slot.appendChild(box); renderMetWarnAll(); };
renderers.forecast = () => { if (!districtPicked) selectedDistrict = null; renderForecastCards(); renderLsAlert(); showWarnings("forecast"); };
renderers.reliability = () => { renderLedger(); renderIcRecord(); renderScoreboards(); renderChecker(); };

// Every current warning from the Department of Meteorology (all kinds), at the top of the Weather and Rain Forecast tabs. Built with
// textContent only: the warnings' text comes from outside. Marine ones point on to the sea card.
// If the check fails it tries again by itself (after 20 s, 1 min, then every 3 min while the page is being looked at).
let metWarnDone = false, metWarnTimer = 0, metWarnFails = 0;
function retryMetWarn() {
  clearTimeout(metWarnTimer);
  metWarnTimer = setTimeout(() => {
    if (!document.hidden) return renderMetWarnAll();
    document.addEventListener("visibilitychange", () => renderMetWarnAll(), { once: true });
  }, [20e3, 60e3][metWarnFails++] ?? 180e3);
}
async function renderMetWarnAll() {
  const box = $("fc-metwarn"); if (!box || metWarnDone) return;
  metWarnDone = true;
  clearTimeout(metWarnTimer);
  let j = null;
  try { j = await fetch(`${METAR_URL}warnings`, { signal: AbortSignal.timeout(12000) }).then(r => r.ok ? r.json() : null); } catch (e) { j = null; }
  if (!j || !Array.isArray(j.warnings)) {  // never look like "no warnings" when we simply couldn't check
    box.innerHTML = `<p class="notice" style="margin:0 0 12px"><b>${tr("met_warn_unknown", "Couldn't check the Department of Meteorology's warnings just now.")}</b> <a href="https://meteo.gov.lk/warnings" rel="noopener">${tr("met_warn_check", "See them on meteo.gov.lk")}</a></p>`;
    metWarnDone = false; retryMetWarn(); return;
  }
  metWarnFails = 0;
  const fmt = d => d ? new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) : "";
  const link = `<a href="https://meteo.gov.lk/warnings" rel="noopener">meteo.gov.lk</a>`;
  if (!j.warnings.length) {
    box.innerHTML = `<p class="small" style="margin:0 0 12px">✅ ${tr("met_warn_none_all", "No warnings from the Department of Meteorology right now (checked {time}).", { time: fmt(j.fetched) })} ${link}</p>`;
    return;
  }
  const L = LANG === "si" ? "Sinhala" : LANG === "ta" ? "Tamil" : "English";
  box.innerHTML = "";
  for (const w of j.warnings) {
    const own = w.content?.[L] || {}, en = w.content?.English || {};
    const c = (own.title || own.details) ? own : en;
    const lv = /amber|orange/i.test(w.level) ? "#ef6c00" : /yellow/i.test(w.level) ? "#f9a825" : /\bred\b/i.test(w.level) ? "#c62828" : "#546e7a";
    const div = document.createElement("div");
    div.className = "notice"; div.style.cssText = `margin:0 0 10px;border-left:6px solid ${lv}`;
    const p = document.createElement("p"); p.style.margin = "0";
    p.innerHTML = `<b>⚠️ ${/^no\b.*\bthreat\b/i.test(w.level || "") ? tr("met_notice_head", "Official warning from the Department of Meteorology") : tr("met_warn_head", "Official warning from the Department of Meteorology")}</b> · `;
    const lvl = document.createElement("b"); lvl.style.color = lv; lvl.textContent = w.level || ""; p.appendChild(lvl);
    div.appendChild(p);
    const ti = document.createElement("p"); ti.style.margin = "4px 0 0";
    const tb = document.createElement("b"); tb.textContent = c.title || en.title || w.type || ""; ti.appendChild(tb);
    const ar = document.createElement("span"); ar.className = "small";
    ar.textContent = ` · ${c.area || w.area || ""}${w.validTo ? " · " + tr("met_warn_valid", "Valid until {until}", { until: fmt(w.validTo) }) : ""}`;
    ti.appendChild(ar); div.appendChild(ti);
    const f = document.createElement("p"); f.className = "small"; f.style.margin = "4px 0 0";
    f.innerHTML = `<a href="https://meteo.gov.lk/warnings/${encodeURIComponent(w.id)}" rel="noopener">${tr("met_warn_full", "Full advisory on meteo.gov.lk")}</a>`
      + (/marine|sea|fish|naval/i.test(w.type || "") ? ` · <a href="#island">${tr("met_warn_sea", "Sea conditions around the island →")}</a>` : "");
    div.appendChild(f);
    box.appendChild(div);
  }
}
// Pages left open past midnight: redraw the day words ("tomorrow" becomes "today") when the date changes.
{ let day = slISO(0); setInterval(() => { if (slISO(0) !== day) { day = slISO(0); if (state.forecast) { renderForecastCards(); renderMap(); renderDistrictPanel(); } } }, 60e3); }

// ------------------------------------------------------------------ landslide rain watch
// NBRI issues landslide warnings when rain in the past 24 hours passes 75 / 100 / 150 mm. For the landslide-prone
// districts: how much rain each professional forecast gives tomorrow, and how many reach each level. A tested chance
// appears only for levels that passed their test fixed in advance (forecast.landslide.show).
const LS = [["75", "Level 1", "yellow", "var(--warning)"], ["100", "Level 2", "amber", "var(--serious)"], ["150", "Level 3", "red", "var(--critical)"]];
const LS_NAMES = { ecmwf_ifs025: "ECMWF", gfs_seamless: "GFS", icon_seamless: "ICON", ecmwf_aifs025_single: "ECMWF AI", gem_global: "GEM" };
const LS_FULL = { ecmwf_ifs025: "ECMWF IFS: the European centre's main model", gfs_seamless: "GFS: the US National Weather Service's model",
  icon_seamless: "ICON: the German weather service's model", ecmwf_aifs025_single: "ECMWF AIFS: the European centre's AI model", gem_global: "GEM: Environment Canada's model" };
// Travel safety: shown when at least two models reach NBRI's first warning amount in a landslide-prone district.
// It points to the official sources and never suggests roads (we have no road-level data; route advice is NBRI's,
// the Road Development Authority's and the Police's job).
const lsTravel = any => `<div class="notice" style="margin:0 0 12px;border-left-color:var(--serious)">
    <p style="margin:0 0 4px"><b>⚠️ Travelling through the hills?</b> <span>Heavy rain is forecast in these landslide-prone districts:</span> <b><span>${any.map(r => r.name).join(", ")}</span></b></p>
    <p style="margin:0">Before you go, check NBRI's landslide warnings (<a href="https://www.nbri.gov.lk" rel="noopener">nbri.gov.lk</a>) and road closures announced by the Police and the Road Development Authority. Avoid driving at night in heavy rain. Watch for warning signs: cracks in the road or ground, tilting trees or poles, muddy water or new springs on slopes, falling rocks. If you see them, move away and call 117.</p></div>`;
// On the forecast page, only a one-line pointer when models agree on a warning amount; the full watch has its own tab.
function renderLsAlert() {
  const box = $("fc-ls-alert"), r = lsRows();
  const any = r ? r.rows.filter(x => x.top) : [];
  box.hidden = !any.length;
  if (!any.length) return;
  box.innerHTML = `<div class="notice" style="margin-top:16px;border-left-color:var(--serious)"><p style="margin:0">${badgeLS(any[0].top)} <span><b>${any.length} district${any.length > 1 ? "s" : ""}</b> with at least two of the five professional forecasts reaching NBRI warning amounts ${forDay()}:</span> <span>${any.slice(0, 6).map(r => r.name).join(", ")}${any.length > 6 ? "…" : ""}</span>.</p>
    <p style="margin:4px 0 0"><span>Travelling through the hills? Check NBRI's landslide warnings and road closures before you go, and avoid driving at night in heavy rain.</span> <a href="#landslide">See the landslide watch →</a></p></div>`;
}
function lsRows() {
  const f = state.forecast, L = f?.landslide;
  if (!L || !f.towns.some(t => t.nwp_mm)) return null;
  return { L, rows: f.towns.filter(t => L.prone.includes(t.town)).map(t => {
    const vals = Object.values(t.nwp_mm || {}).filter(v => v != null);
    // A warning level counts only when at least two of the models reach it: one model alone has given false alarms
    // (4–6 Dec 2026: Canada's GEM alone said 84–206 mm, the others 1–42 mm, and NASA's satellite rain showed 1–28 mm).
    const top = LS.filter(([T]) => (t[`nwp_n_${T}`] ?? 0) >= 2).at(-1);
    const lone = !top && (t.nwp_n_75 ?? 0) === 1 ? Object.entries(t.nwp_mm || {}).find(([, v]) => v != null && v >= 75)?.[0] : null;
    return { ...t, vals, max: vals.length ? Math.max(...vals) : null, top, lone };
  }).sort((a, b) => (b.max ?? -1) - (a.max ?? -1)) };
}
// Never a green "No warning": NBRI issues alerts by division from its own rain gauges, so they can be in force
// when the forecasts are low (26 Dec 2026: amber in six divisions of Kandy and Nuwara Eliya while no two forecasts reached 75 mm).
const lsNotOfficial = (key, en) => `<p class="notice" style="margin:0 0 8px"><span class="status"><span class="dot" style="background:var(--text-secondary)"></span><b>${tr(key, en)}</b></span> ${tr("ls_not_official", `This is not an official all-clear. NBRI may have alerts in force for your area: check <a href="https://www.nbri.gov.lk" rel="noopener">nbri.gov.lk</a> or call 117.`)}</p>`;
function renderLandslide() {
  const f = state.forecast, card = $("fc-landslide"), r = lsRows();
  if (!r) { card.hidden = true; return; }
  card.hidden = false;
  const { L, rows } = r;
  const any = rows.filter(r => r.top);
  const lone = rows.filter(r => r.lone);
  const loneP = lone.length ? `<p class="sub" style="margin:0 0 8px"><span>Only one of the five forecasts reaches 75 mm here, so it isn't counted as a warning (one model alone has given false alarms before):</span> <span>${lone.map(r => `<span>${r.name}</span> (${LS_NAMES[r.lone] || r.lone})`).join(", ")}</span>.</p>` : "";
  const head = (any.length
    ? `<p style="margin:0 0 8px">${badgeLS(any[0].top)} <span><b>${any.length} district${any.length > 1 ? "s" : ""}</b> with at least two of the five professional forecasts reaching NBRI warning amounts ${forDay()}:</span> <span>${any.slice(0, 6).map(r => r.name).join(", ")}${any.length > 6 ? "…" : ""}</span>.</p>`
    : lone.length ? `${lsNotOfficial("ls_low_most", "Most forecasts are below the warning amount.")}<p style="margin:0 0 8px"><span>No two of the five professional forecasts agree on NBRI's landslide-warning amount (75 mm) in any landslide-prone district ${forDay()}.</span></p>`
    : `${lsNotOfficial("ls_low_all", "Forecast rain is below the warning amount.")}<p style="margin:0 0 8px"><span class="status"><span class="dot" style="background:var(--text-secondary)"></span>None</span> of the five professional forecasts reaches NBRI's landslide-warning amount (75 mm) in any landslide-prone district ${forDay()}.</p>`) + loneP;
  const tested = LS.filter(([T]) => L.show?.[T]);
  card.innerHTML = `${any.length ? lsTravel(any) : ""}<h2 style="margin:0 0 4px">Landslide rain watch</h2>
    <p class="sub" style="margin:0 0 10px">${tr("landslide_intro", `NBRI warns of landslides when 24-hour rain passes <b>75 mm</b> (Level 1, watch), <b>100 mm</b> (Level 2, be ready to evacuate) or <b>150 mm</b> (Level 3, evacuate). Here: {day}'s rain in the landslide-prone districts from five professional forecasts.`, { day: forDay() })}</p>
    ${head}
    <details class="small" style="margin:0 0 8px"><summary>${tr("how_read", "How to read this table")}</summary><p class="sub small" style="margin:6px 0"><b>How to read it:</b> each of the five middle columns is one professional weather model's forecast of ${forDay()}'s rain, in millimetres: ECMWF (Europe's main model), GFS (USA), ICON (Germany), ECMWF AI (Europe's AI model) and GEM (Canada). Numbers turn red at 75 mm. When the models agree, the forecast is more certain; one model alone showing a big number is a weaker warning than all five. The <b>Weather Lab</b> column is our own forecast: it gives chances rather than millimetres, here the tested chance of 50 mm or more, next to what's normal for the date. A Weather Lab chance of 75 mm or more isn't shown yet because it hasn't passed its test (see below). The last three columns count how many of the five models reach each NBRI warning level; a level counts as a warning only when at least two models reach it.</p></details>
    <div class="table-scroll">${scoreTable(rows, [
      { label: "District", get: r => r.name, cls: "sticky" },
      ...Object.keys(rows[0]?.nwp_mm || {}).map(k => ({ label: LS_NAMES[k] || k, num: true, title: LS_FULL[k] || k,
        get: r => { const v = r.nwp_mm?.[k]; return v == null ? `<span class="muted">–</span>` : `<span class="ls-mm${v >= 75 ? " hi" : ""}">${Math.round(v)}</span>`; } })),
      { label: "Highest", num: true, get: r => r.max == null ? "–" : `<b>${Math.round(r.max)} mm</b>` },
      { label: "Weather Lab: chance ≥ 50 mm", num: true, title: "The Weather Lab's own tested forecast of 50 mm or more (the same as Heavy-rain risk on the Rain Forecast tab), with the normal chance for the date",
        get: r => r.p_heavy == null ? "–" : `<b>${pct(r.p_heavy, 1)}</b>${r.p_clim_heavy != null ? `<div class="muted small">normal ${pct(r.p_clim_heavy, 1)}</div>` : ""}` },
      ...LS.map(([T, lvl]) => ({ label: `≥ ${T} mm`, num: true, title: `${lvl}: how many of the five forecasts reach ${T} mm`, get: r => r[`nwp_n_${T}`] == null ? "–" : r[`nwp_n_${T}`] ? `<b>${r[`nwp_n_${T}`]}/${r.vals.length}</b>` : `<span class="muted">0</span>` })),
      ...tested.map(([T]) => ({ label: `Chance ≥ ${T}`, num: true, get: r => pct(r[`p_${T}`], 1) })),
    ], "compact cards")}</div>
    <p class="sub small" style="margin:8px 0 0"><span>These are day totals for a ~25 km area at the district's main point; on hills, local rain is often heavier, and NBRI's warnings use its own rain gauges by division.</span> ${tr("official_ls", "<b>Follow NBRI and the Disaster Management Centre (hotline 117) for official warnings.</b>")} ${tested.length ? "" : `<span>No tested chance of 75 mm or more (NBRI's warning levels) is shown yet: on days the models never saw${L.test_period ? ` (${L.test_period[0].slice(0, 7)} → ${L.test_period[1].slice(0, 7)})` : ""}, there were too few days this wet to show that a chance beats the calendar odds, so the test fixed in advance isn't passed yet. It re-runs every month as more heavy days build up.</span>`}</p>`;
}
// ------------------------------------------------------------------ ground wetness (information only)
// Soil water at 0–7, 7–28 and 28–100 cm now (ECMWF IFS via Open-Meteo), against the same point's ERA5 record for this
// month since 2000, plus multi-day rain. Tested against real landslide records (experiments/landslide_soil_RULES.md):
// it didn't add to rain alone, so it is shown as information, never as a chance.
const SOIL_LAYERS = ["0–7 cm", "7–28 cm", "28–100 cm"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
let soilData = null;
function soilPct(v, q) {
  if (v == null || !q) return null;
  if (v <= q[0]) return 0;
  if (v >= q[20]) return 100;
  const i = q.findIndex((x, k) => k < 20 && v >= x && v < q[k + 1]);
  return i < 0 ? null : 5 * i + 5 * (v - q[i]) / ((q[i + 1] - q[i]) || 1);
}
const wetWord = p => p == null ? "" : p >= 99 ? "about as wet as it gets" : p >= 90 ? "very wet for the month" : p >= 75 ? "wetter than usual" : p > 25 ? "usual" : "drier than usual";
async function renderSoil() {
  const card = $("ls-soil");
  if (!soilData) {
    try {
      const meta = await get("landslide_soil.json");
      const ks = Object.keys(meta.points);
      const lat = ks.map(k => meta.points[k][0]).join(","), lon = ks.map(k => meta.points[k][1]).join(",");
      const iso = d => new Date(Date.now() + 5.5 * 3600e3 - d * 864e5).toISOString().slice(0, 10);
      // Soil: ERA5, the same source as the record it is compared with and the test (the forecast model's soil differs
      // from ERA5 by a lot at some points). ERA5 runs a few days behind, so this is the latest day it has.
      const qs = new URLSearchParams({ latitude: lat, longitude: lon, hourly: meta.layers.join(","), start_date: iso(15), end_date: iso(1),
        models: "era5", timezone: "Asia/Colombo" });
      // Rain: the forecast model's last 30 days at the same points.
      const qr = new URLSearchParams({ latitude: lat, longitude: lon, daily: "precipitation_sum", past_days: 30, forecast_days: 4,
        models: "ecmwf_ifs025", timezone: "Asia/Colombo" });
      // Today's soil: the forecast model's (ECMWF IFS) change since ERA5's latest day, added to ERA5 (tested best, see below).
      const qf = new URLSearchParams({ latitude: lat, longitude: lon, hourly: meta.layers.join(","), past_days: 10, forecast_days: 4,
        models: "ecmwf_ifs025", timezone: "Asia/Colombo" });
      const [rs, rr, rf] = await Promise.all([fetch(`https://archive-api.open-meteo.com/v1/archive?${qs}`), fetch(`https://api.open-meteo.com/v1/forecast?${qr}`),
        meta.ifs ? fetch(`https://api.open-meteo.com/v1/forecast?${qf}`) : Promise.resolve(null)]);
      if (!rs.ok || !rr.ok) throw new Error(rs.status + " " + rr.status);
      const [js, jr, jf] = await Promise.all([rs.json(), rr.json(), rf && rf.ok ? rf.json() : null]);
      const arr = j => Array.isArray(j) ? j : [j];
      soilData = { meta, ks, soil: arr(js), data: arr(jr), ifs: jf ? arr(jf) : null };
    } catch (e) {
      card.innerHTML = `<h2 style="margin:0 0 4px">How wet the ground already is</h2><p class="sub">Couldn't load ground wetness right now. Try again in a minute.</p>`;
      return;
    }
  }
  const { meta, ks, soil, data, ifs } = soilData, T = meta.test;
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const plus = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
  const ahead = plus(today, 3);
  // forecast model value on ERA5's scale (quantile matching over the days both have, site/data/landslide_soil.json "ifs")
  const toEra = (v, m) => { if (v == null || !m) return null; const a = m.ifs, b = m.era5, n = a.length;
    if (v <= a[0]) return b[0] + (v - a[0]); if (v >= a[n - 1]) return b[n - 1] + (v - a[n - 1]);
    const j = a.findIndex((x, k) => v >= x && v <= a[k + 1]); return b[j] + (b[j + 1] - b[j]) * (v - a[j]) / ((a[j + 1] - a[j]) || 1); };
  let asOf = null, live = false;
  const rows = ks.map((k, i) => {
    const h = soil[i]?.hourly, d = data[i]?.daily, f = ifs?.[i]?.hourly;
    // latest 00:00 with all three layers (the value the test used: the ground before that day's rain)
    let at = h ? h.time.length - 1 : -1;
    while (at >= 0 && !(h.time[at].endsWith("T00:00") && meta.layers.every(L => h[L][at] != null))) at--;
    const day = at >= 0 ? h.time[at].slice(0, 10) : null;
    if (day && (!asOf || day < asOf)) asOf = day;
    // ERA5 on its latest day plus the change the forecast model shows from that day to the target day
    const est = (L, t) => { if (at < 0 || !f) return null; const m = meta.ifs?.qmap?.[k]?.[L];
      const a = f.time.indexOf(day + "T00:00"), b = f.time.indexOf(t + "T00:00");
      if (a < 0 || b < 0 || f[L][a] == null || f[L][b] == null || !m) return null;
      return h[L][at] + toEra(f[L][b], m) - toEra(f[L][a], m); };
    // Top two layers: ERA5 + the forecast model's change (clearly closer to ERA5 than a 5-day-old value in our check).
    // Deep layer: ERA5's own latest day. It changes slowly; the estimate gained almost nothing there (6.2 vs 6.5 points)
    // and the forecast model's deep soil wobbles enough to swing a narrow December range (Nuwara Eliya, 13 Dec).
    const pNow = meta.layers.map((L, j) => j < 2 ? est(L, today) : null);
    if (pNow.some(v => v != null)) live = true;
    const p = meta.layers.map((L, j) => pNow[j] != null ? soilPct(pNow[j], meta.clim[k]?.[L]?.[+today.slice(5, 7)])
      : at < 0 ? null : soilPct(h[L][at], meta.clim[k]?.[L]?.[+day.slice(5, 7)]));
    const pr = d?.precipitation_sum || [];   // 30 past days, then today and the next 3 (forecast)
    const sum = (a, b) => pr.slice(a, b).reduce((s, v) => s + (v || 0), 0);
    return { k, day, name: state.forecast?.towns.find(t => t.town === k)?.name || k, p,
      r3: pr.length > 30 ? sum(27, 30) : null, r30: pr.length > 30 ? sum(0, 30) : null, n3: pr.length >= 33 ? sum(30, 33) : null };
  }).sort((a, b) => (b.p[2] ?? -1) - (a.p[2] ?? -1));
  const C = meta.ifs?.check || {}, L3 = meta.layers;
  const G = { n: (C[L3[0]]?.n || 0).toLocaleString("en-US"), s: C[L3[0]]?.median_gap_anchored ?? "–", o: C[L3[0]]?.median_gap_old_era5 ?? "–" };
  const cl = x => `<span class="cl">${x}</span>`;
  const cell = (p, j) => p == null ? `<td class="num muted">${cl("Soil " + SOIL_LAYERS[j])}–</td>` : `<td class="num">${cl("Soil " + SOIL_LAYERS[j])}<b${p >= 90 ? ' style="color:var(--serious)"' : ""}>${p >= 99 ? "≥ 99%" : Math.round(p) + "%"}</b><div class="muted small">${wetWord(p)}</div></td>`;
  const repo = "https://github.com/X-355/lanka-weather/blob/main";
  card.innerHTML = `<h2 style="margin:0 0 4px">How wet the ground already is</h2>
    <p class="small" style="margin:0 0 8px"><b>${tr("soil_plain", "Information, not a forecast: in our test it did not help pick out landslide days.")}</b></p>
    <details class="small" style="margin:0 0 10px"><summary>${tr("wx_more", "About these numbers")}</summary><p class="sub small" style="margin:8px 0"><b>Information, not a forecast.</b> We tested whether knowing how wet the ground is helps pick out the days when landslides were actually recorded (Disaster Management Centre and NASA records, ${T.test_events} landslide days from ${T.cutoff.slice(0, 4)} to ${T.end.slice(0, 4)}, with the rules fixed in advance). It didn't: rain that day, over the last 3 days and over the month before scored ${T.auc_rain_only.toFixed(2)} with or without it (0.5 is a coin toss, 1 is perfect). So these numbers are shown as they are and not turned into a chance. <a href="${repo}/experiments/landslide_soil_RULES.md" rel="noopener">Rules</a> · <a href="${repo}/reports/experiments/landslide_soil.json" rel="noopener">results</a>.</p>
    ${live ? `<p class="sub small" style="margin:0 0 8px">Water in the soil in three layers down to 1 m at each district's point, compared with the same point's record for ${MONTHS_LONG[+today.slice(5, 7) - 1]} since ${meta.since}: 90% means wetter than 90% of past ${MONTHS_LONG[+today.slice(5, 7) - 1]} days. The top two layers are for today (<b>${fmtDate(today)}</b>): ERA5, the record, runs a few days behind, so they are ERA5's latest day (${fmtDate(asOf)}) plus the change ECMWF's forecast model shows since then. Checked on ${G.n} past cases it never saw, this lands a median of ${G.s} percentage points from ERA5's own value in the top layer, against ${G.o} for the few-days-old value. The deep layer is ERA5's own latest day (<b>${fmtDate(asOf)}</b>): it changes slowly, a few-days-old value was about as close as any estimate, and the forecast model's deep soil wobbles too much to add to it. Wet ground drains slowly, so the deep layer shows how much rain has built up over weeks. Rain totals are the forecast model's for the same point: the last 3 and 30 days up to yesterday, and the next 3 days from today. One point stands for a whole district, so slopes nearby can be much wetter or drier.</p>`
    : `<p class="sub small" style="margin:0 0 8px">Water in the soil in three layers down to 1 m at each district's point on <b>${asOf ? fmtDate(asOf) : "–"}</b>, the latest day in ERA5 (it runs a few days behind), compared with the same point's record for ${MONTHS_LONG[+(asOf || "0000-01").slice(5, 7) - 1]} since ${meta.since}: 90% means wetter than 90% of past ${MONTHS_LONG[+(asOf || "0000-01").slice(5, 7) - 1]} days. Wet ground drains slowly, so the deep layer shows how much rain has built up over weeks. ERA5 is used because it's what the record and the test use; the forecast model's soil differs from it a lot at some points. Rain totals are the forecast model's for the same point, up to yesterday. One point stands for a whole district, so slopes nearby can be much wetter or drier.</p>`}
    </details><div class="table-scroll"><table class="data cards"><thead><tr><th class="sticky">District</th>${SOIL_LAYERS.map(l => `<th class="num">Soil ${l}</th>`).join("")}<th class="num">Rain, last 3 days</th><th class="num">Rain, last 30 days</th>${live ? `<th class="num">Rain, next 3 days</th>` : ""}</tr></thead>
    <tbody>${rows.map(r => `<tr><td class="sticky">${r.name}</td>${r.p.map(cell).join("")}<td class="num">${cl("Rain, last 3 days")}${r.r3 == null ? "–" : Math.round(r.r3) + " mm"}</td><td class="num">${cl("Rain, last 30 days")}${r.r30 == null ? "–" : Math.round(r.r30) + " mm"}</td>${live ? `<td class="num">${cl("Rain, next 3 days")}${r.n3 == null ? "–" : `<b${r.n3 >= 75 ? ' style="color:var(--serious)"' : ""}>${Math.round(r.n3)} mm</b>`}</td>` : ""}</tr>`).join("")}</tbody></table></div>
    <p class="muted small" style="margin:8px 0 0">Soil: ERA5 through <a href="https://open-meteo.com">Open-Meteo</a>, the same source as the record since ${meta.since} and the test${live ? `, brought up to today with ECMWF IFS (<a href="${repo}/reports/experiments/soil_ifs_map.json" rel="noopener">check</a>)` : ""}. Rain: ECMWF IFS through Open-Meteo. Landslide records: DesInventar Sri Lanka (Disaster Management Centre) and NASA's Global Landslide Catalog.</p>`;
}
const badgeLS = ([, lvl, colour, css]) => `<span class="status"><span class="dot" style="background:${css}"></span>${lvl} (${colour})</span>`;

// ------------------------------------------------------------------ monsoon
const SEASON_ORDER = ["NEM", "FIM", "SWM", "SIM"];
const seasonName = s => tr("sn_" + s, { NEM: "Northeast monsoon", FIM: "First inter-monsoon", SWM: "Southwest monsoon", SIM: "Second inter-monsoon" }[s]);
let moSeason = null;

function setupMonsoon() {
  if (!state.climate) return;
  placeOptions($("mo-town"), "colombo");
  const years = Object.keys(Object.values(state.climate.towns)[0].by_year).reverse();
  $("mo-year").innerHTML = years.map(y => `<option>${y}</option>`).join("");
  const m = new Date(state.climate.last_day).getMonth() + 1;
  moSeason = { 12: "NEM", 1: "NEM", 2: "NEM", 3: "FIM", 4: "FIM", 10: "SIM", 11: "SIM" }[m] || "SWM";
  $("mo-season-seg").innerHTML = SEASON_ORDER.map(s => `<button data-s="${s}" aria-pressed="${s === moSeason}">${seasonName(s)}</button>`).join("");
  $("mo-season-seg").addEventListener("click", e => {
    const s = e.target.dataset.s; if (!s) return;
    moSeason = s;
    [...$("mo-season-seg").children].forEach(b => b.setAttribute("aria-pressed", b.dataset.s === s));
    renderers.monsoon();
  });
  $("mo-town").addEventListener("change", () => renderers.monsoon());
  $("mo-year").addEventListener("change", () => renderers.monsoon());
}

renderers.monsoon = () => {
  let CL = state.climate;
  if (!CL) return;
  const P = parsePlace($("mo-town").value);
  let t = CL.towns[P.district];
  if (P.town) {
    const got = bundles[P.district]?.__value;
    if (!got) { townBundle(P.district).then(v => { bundles[P.district].__value = v || { towns: {} }; renderers.monsoon(); }); return; }
    const e = got.towns?.[P.name];
    if (!e) return;
    t = e.climate;
    CL = { ...CL, baseline: got.baseline, provisional_through: null, last_day: got.last_day };
  }
  const year = $("mo-year").value, yv = t.by_year[year] || new Array(12).fill(null);
  const [b0, b1] = CL.baseline;
  const ytd = yv.reduce((a, v) => a + (v ?? 0), 0);
  const nMonths = yv.filter(v => v != null).length;
  const lastMonth = nMonths - 1;
  const lastIsPartial = year === CL.last_day.slice(0, 4);
  // Compare like with like: if the newest month is only partly in the data, count only that part of its normal.
  const ld = new Date(CL.last_day + "T00:00"), partMonth = lastIsPartial && ld.getMonth() === lastMonth;
  const share = partMonth ? ld.getDate() / new Date(ld.getFullYear(), lastMonth + 1, 0).getDate() : 1;
  const normYtd = t.normal_total.slice(0, nMonths).reduce((a, v, i) => a + (i === lastMonth ? v * share : v), 0);
  const ytdLabel = MONTHS[0] + "–" + (partMonth && share < 1 ? `${ld.getDate()} ${MONTHS[lastMonth]}` : MONTHS[lastMonth]);
  const sp = t.seasons[moSeason]?.partial;
  const seasonNormal = (() => { const T = t.seasons[moSeason]; const xs = T.totals.filter((_, i) => T.years[i] <= b1); return xs.length ? xs.reduce((a, v) => a + v, 0) / xs.length : null; })();
  // The answer first, only for the year still running (the partial month is compared with its own part of the normal).
  const share100 = normYtd ? Math.round(100 * ytd / normYtd) : null;
  $("mo-head").hidden = !(lastIsPartial && share100 != null);
  $("mo-head").innerHTML = tr("mo_head", "{place} has had <b>{x}%</b> of its normal rain so far in {year}.", { place: P.name, x: share100, year });
  $("mo-kpis").innerHTML = `
    <div class="card kpi"><div class="label">${year} so far</div><div class="value">${Math.round(ytd).toLocaleString()} mm</div><div class="note">${normYtd ? Math.round(100 * ytd / normYtd) + "% of normal for " + ytdLabel : ""}</div></div>
    <div class="card kpi"><div class="label">Normal year</div><div class="value">${t.annual_normal.toLocaleString()} mm</div><div class="note">${b0}–${b1} average</div></div>
    <div class="card kpi"><div class="label">${state.meta.seasons[moSeason].replace(/ \(.*/, "")} ${sp ? (/Dec/.test(state.meta.seasons[moSeason]) ? `${sp.year - 1}–${String(sp.year).slice(2)}` : sp.year) + " (partial)" : "normal"}</div><div class="value">${sp ? Math.round(sp.total) : Math.round(seasonNormal ?? 0)} mm</div><div class="note">${sp ? `${sp.days} of ${sp.of} days with final data; full-season normal ${Math.round(seasonNormal)} mm` : state.meta.seasons[moSeason]}</div></div>
    <div class="card kpi"><div class="label">Final data through</div><div class="value" style="font-size:20px">${fmtDate(CL.last_day)}</div><div class="note">${CL.provisional_through ? `final; provisional through ${fmtDate(CL.provisional_through)}` : "ERA5 is published ~5 days late"}</div></div>`;
  $("mo-monthly-sub").textContent = `Grey bars are the ${b0}–${b1} average. Whiskers span the 10th–90th percentile of past years.${lastIsPartial ? ` ${MONTHS[lastMonth]} ${year} is incomplete.` : ""}` +
    (P.town ? ` ${P.name}'s own weather record starts in ${b0}, so its "normal" is the ${b0}–${b1} average, not the 30-year normal the districts use.${sharedNote(P)}` : "");
  $("mo-monthly").innerHTML = "";
  bars($("mo-monthly"), {
    categories: MONTHS,
    series: [
      { name: `Normal (${b0}–${b1})`, color: C.clim, values: t.normal_total },
      { name: year, color: C.year, values: yv },
      { name: "Typical range (P10–P90)", color: "var(--text-secondary)", kind: "range", lo: t.p10, hi: t.p90 },
    ],
    fmt: v => `${Math.round(v)}`, yTitle: "mm",
  });
  const S = t.seasons[moSeason];
  const yrs = S.years.slice(-16), tots = S.totals.slice(-16);
  $("mo-seasons").innerHTML = "";
  bars($("mo-seasons"), {
    categories: yrs.map(String),
    series: [{ name: state.meta.seasons[moSeason], color: C.model, values: tots },
             { name: "Normal", color: C.clim, kind: "line", values: yrs.map(() => seasonNormal) }],
    fmt: v => `${Math.round(v)}`, yTitle: "mm", height: 230,
  });
  $("mo-recent").innerHTML = "";
  const prov = t.provisional || [];
  const rDates = [...t.recent.dates, ...prov.map(p => p.date)];
  const pad = a => a.concat(new Array(prov.length).fill(null));
  bars($("mo-recent"), {
    categories: rDates.map(d => d.slice(5)),
    series: [{ name: "ERA5 (final)", color: C.model, values: pad(t.recent.precip) },
             ...(prov.length ? [{ name: "Provisional (live analysis)", color: C.nwp,
               values: new Array(t.recent.dates.length).fill(null).concat(prov.map(p => p.precip)) }] : [])],
    fmt: v => v.toFixed(0), yTitle: "mm", height: 230, overlay: true,
    tipTitle: i => fmtDate(rDates[i]),
  });
};

// ------------------------------------------------------------------ heavy rain
function heavyStatus(p, clim) {
  const ratio = clim > 0 ? p / clim : 0;
  if (p >= 0.25) return { label: "High", color: "var(--critical)", icon: "▲▲" };
  if (p >= 0.10 || ratio >= 4) return { label: "Elevated", color: "var(--serious)", icon: "▲" };
  if (ratio >= 2) return { label: "Above normal", color: "color-mix(in oklab, " + HEAVY_COLOUR + " 60%, var(--surface-1))", icon: "" };   // the chance itself is still under 10%: no alarm colours
  if (clim > 0 && ratio < 0.5) return { label: "Lower than usual", color: "var(--neutral)", icon: "" };
  return { label: "Near normal", color: "var(--neutral)", icon: "" };   // never green: near normal isn't "safe"
}

function setupHeavy() {
  if (!state.heavy) return;
  placeOptions($("hv-town"), "ratnapura");
  $("hv-town").addEventListener("change", () => renderers.heavy());
}

renderers.landslide = () => { landslideWarning(); renderLandslide(); return renderSoil(); };
renderers.heavy = () => {
  const H = state.heavy, f = state.forecast, thr = state.meta.targets.heavy_mm;
  if (f) {
    $("hv-lede").innerHTML = `Model chance of ≥ ${thr} mm on <b>${fmtDate(f.target_date)}</b>, compared with the calendar odds for that date. In ERA5, a ${thr} mm day is rare: most districts see one to three a year${H?.towns?.ratnapura?.per_year ? `, and even Ratnapura, much the wettest, only about ${Math.round(H.towns.ratnapura.per_year)}` : ""}.`;
    const rows = [...f.towns].sort((a, b) => b.p_heavy - a.p_heavy);
    $("hv-table").innerHTML = scoreTable(rows, [
      { label: "District", get: r => r.name },
      { label: "Status", get: r => { const s = heavyStatus(r.p_heavy, r.p_clim_heavy); return `<span class="status"><span class="dot" style="background:${s.color}"></span>${s.icon ? s.icon + " " : ""}${s.label}</span>`; } },
      { label: "Chance ≥ " + thr + " mm", num: true, get: r => pct(r.p_heavy, 1) },
      { label: "Normal for date", num: true, get: r => pct(r.p_clim_heavy, 1) },
      { label: "× normal", num: true, get: r => r.p_clim_heavy > 0 ? (r.p_heavy / r.p_clim_heavy).toFixed(1) + "×" : "–" },
      { label: "Heavy days / yr", num: true, get: r => H?.towns[r.town]?.per_year == null ? "–" : H.towns[r.town].per_year.toFixed(1) },
    ], "cards");
  }
  const HS = state.metrics?.metrics?.heavy_fair, HM = state.metrics?.metrics?.heavy_main;
  const rng = a => a ? `<div class="muted small">${a[0].toFixed(2)}–${a[1].toFixed(2)}</div>` : "";
  const rngP = a => a ? `<div class="muted small">${pct(a[0])}–${pct(a[1])}</div>` : "";
  const card = (h, title) => { if (!h) return ""; const BS = h.bootstrap?.entries || {};
    return `<h3 style="margin:12px 0 4px;font-size:15px">${title}</h3><p class="sub small" style="margin:0 0 6px">${h.events} heavy-rain district-days out of ${h.n.toLocaleString()}${h.period ? `, ${h.period[0]} → ${h.period[1]}` : ""}${h.bootstrap ? ". Small grey numbers: 95% range from resampling whole days" : ""}.</p>` +
    scoreTable(Object.entries(h.entries).map(([k, e]) => ({ ...e, bs: BS[k], hl: /Hybrid, warn at ≥ 30/.test(e.label) })), [
      { label: "Warning rule", get: r => r.label },
      { label: "Caught", num: true, get: r => r.hits }, { label: "Missed", num: true, get: r => r.misses },
      { label: "False alarms", num: true, get: r => r.false_alarms },
      { label: "Caught %", num: true, get: r => pct(r.pod) + rngP(r.bs?.pod_range), title: "Probability of detection" },
      { label: "False-alarm %", num: true, get: r => pct(r.far), title: "Share of warnings that were wrong" },
      { label: "CSI ↑", num: true, get: r => num(r.csi) + rng(r.bs?.csi_range), title: "Hits / (hits + misses + false alarms)" }]) + heavyVerdict(h); };
  // Plain verdict on the head-to-head: "ahead" only when the 95% range of the paired difference excludes 0.
  const sgn3 = x => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(3);
  const sgnPct = x => (x > 0 ? "+" : x < 0 ? "−" : "") + pct(Math.abs(x));
  const heavyVerdict = h => {
    const v = h.bootstrap?.entries?.hybrid_30?.vs_ref, v20 = h.bootstrap?.entries?.hybrid_20?.vs_ref;
    if (!v) return "";
    const sig = r => r[0] > 0 ? "ahead" : r[1] < 0 ? "behind" : "level";
    // The gap as the table shows it (CSI of the two rows), so the sentence and the table always agree.
    const refKey = h.bootstrap?.ref || "ecmwf_50", E = h.entries || {};
    const gap = E.hybrid_30?.csi != null && E[refKey]?.csi != null ? E.hybrid_30.csi - E[refKey].csi : v.csi_diff;
    const csi = sig(v.csi_diff_range);
    return `<p class="sub" style="margin:8px 0 0"><b>Is the hybrid better than ECMWF at heavy rain? ${csi === "ahead" ? "Yes, clearly." : csi === "behind" ? "No, it's behind." : "Not proven yet."}</b>
      Warning at 30%, the hybrid's CSI is ${Math.abs(gap).toFixed(3)} ${gap >= 0 ? "higher" : "lower"} than ECMWF's ≥ 50 mm forecast; the 95% range of that gap is ${sgn3(v.csi_diff_range[0])} to ${sgn3(v.csi_diff_range[1])}${csi === "level" ? `, which includes zero: with only ${h.events} heavy-rain district-days, bunched into a few stormy days, call them level for now` : ", which is clear of zero"}.
      ${v20 ? `Warning at 20%, the hybrid catches ${pct(Math.abs(v20.pod_diff))} ${v20.pod_diff >= 0 ? "more" : "fewer"} heavy days than ECMWF (range ${sgnPct(v20.pod_diff_range[0])} to ${sgnPct(v20.pod_diff_range[1])}${v20.pod_diff_range[0] > 0 ? ", a clear gain" : v20.pod_diff_range[1] < 0 ? ", a clear loss" : ", not a clear difference"}), with more false alarms.` : ""}</p>`;
  };
  if ($("hv-scorecard")) $("hv-scorecard").innerHTML = (HS || HM)
    ? card(HS, "Against ECMWF, same days") + card(HM, "Weather Lab alone, all test years") +
      `<p class="sub small" style="margin:10px 0 0">Heavy days are rare (about 1 in ${HM?.events ? Math.round(HM.n / HM.events) : 90} district-days), so accuracy and Brier score look good even for a forecast that misses most floods. These counts are the honest measure. The thresholds were fixed in advance, not tuned on these days.</p>`
    : "<p class='muted small'>Appears after the next retrain.</p>";
  if ($("hv-plain")) $("hv-plain").innerHTML = heavyPlain();
  const M = state.metrics?.metrics?.heavy;
  if (M) {
    $("hv-skill").innerHTML = `On the unseen test years, heavy-rain days were <b>${pct(M.model.base_rate, 1)}</b> of district-days. The model's average precision is <b>${num(M.model.avg_precision)}</b>, against <b>${num(M.climatology.avg_precision)}</b> for calendar odds. AUC is ${num(M.model.auc)}, and Brier skill vs climatology is ${pct(M.model.bss, 1)}. Read these as "somewhat better than the calendar", not as a warning system. The status labels are fixed probability thresholds, not calibrated alerts.`;
  }
  if (H) {
    const P = parsePlace($("hv-town").value);
    let t = H.towns[P.district], since = "", townLine = "";
    if (P.town) {
      const got = bundles[P.district]?.__value;
      if (!got) { townBundle(P.district).then(v => { bundles[P.district].__value = v || { towns: {} }; renderers.heavy(); }); return; }
      t = got.towns?.[P.name]?.heavy;
      if (!t) return;
      since = t.years[0];
      const fp = (f?.places || []).find(p => p.name === P.name && p.district === P.district);
      townLine = (fp ? `Tomorrow's chance of ≥ ${thr} mm in ${P.name}: <b>${pct(fp.p_heavy, 1)}</b>${fp.p_clim_heavy != null ? `, against ${pct(fp.p_clim_heavy, 1)} normal for the date (from its record since ${since})` : ""}. ` : "") + sharedNote(P).trim();
    }
    fill($("hv-months"), h => bars($("hv-months"), {
      categories: MONTHS,
      series: [{ name: `Average ≥ ${thr} mm days`, color: C.model, values: t.per_month }],
      fmt: v => v.toFixed(1), yTitle: "days / month", height: h,
    }), { base: 230, max: 520 });
    settle();
    $("hv-events").innerHTML = (townLine ? `<p class="sub">${townLine}</p>` : "") + `<p class="sub">Record day${since ? ` since ${since}` : " in the data"}: <b>${t.max.mm} mm</b> on ${fmtDate(t.max.date)}.</p>` + scoreTable([...t.recent_events].sort((a, b) => b.mm - a.mm).slice(0, 10), [   // wettest first, as the title says
      { label: "Date", get: r => fmtDate(r.date) }, { label: "Rainfall", num: true, get: r => r.mm + " mm" }]);
  }
};

// ------------------------------------------------------------------ weather (loaded on first visit)
renderers.weather = async () => {
  landslideWarning();
  showWarnings("weather");
  const { renderWeather } = await import("./weather.js?v=dev");
  renderWeather(state);
};

// A page left open (or a phone coming back to it) catches up by itself: at most every 15 minutes, only while it is
// being looked at. New forecast, the Department of Meteorology's warnings, and the weather for the place on screen.
let freshAt = Date.now(), freshBusy = false;
async function catchUp() {
  if (document.hidden || freshBusy || !state.meta || Date.now() - freshAt < 15 * 60e3) return;
  freshBusy = true;
  try {
    const f = await fetch("data/forecast.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (f?.towns?.length && f.issued_at !== state.forecast?.issued_at) { state.forecast = f; renderForecastCards(); renderLsAlert(); }
    metWarnDone = false; renderMetWarnAll();
    const { refreshWeather } = await import("./weather.js?v=dev");
    const ok = await refreshWeather();
    if (f && ok) freshAt = Date.now();   // offline or a bad signal: try again in a minute
  } finally { freshBusy = false; }
}
document.addEventListener("visibilitychange", catchUp);
addEventListener("pageshow", catchUp); addEventListener("online", catchUp);
setInterval(catchUp, 60e3);

// ------------------------------------------------------------------ rivers & reservoirs (loaded on first visit)
renderers.rivers = async () => {
  const { renderRivers } = await import("./rivers.js?v=dev");
  renderRivers();
};

// ------------------------------------------------------------------ around the island (loaded on first visit)
renderers.island = async () => {
  const { renderIsland } = await import("./island.js?v=dev");
  await renderIsland();
};

// ------------------------------------------------------------------ cricket weather (loaded on first visit)
renderers.cricket = async () => {
  const { renderCricket } = await import("./cricket.js?v=dev");
  await renderCricket();
};

// ------------------------------------------------------------------ header: tabs get their own row when they don't fit
function fitHeader() {
  const h = document.querySelector("header.top"), n = h?.querySelector("nav.tabs");
  if (!h || !n || innerWidth <= 640) return h?.classList.remove("stacked");
  h.classList.remove("stacked");
  if (n.scrollWidth > n.clientWidth + 1) h.classList.add("stacked");
}
fitHeader(); addEventListener("resize", fitHeader); document.fonts?.ready.then(fitHeader);

// ------------------------------------------------------------------ earthquakes & tsunami (loaded on first visit)
renderers.quakes = async () => {
  const { renderQuakes } = await import("./quakes.js?v=dev");
  await renderQuakes();
};

// On every page: if a large shallow earthquake in a tsunami source zone happened in the last 24 h, say so at
// the top and point to the official bulletin. Rechecked every 5 minutes. (Not a warning; see quakes.js.)
async function quakeBanner() {
  try {
    const Q = await import("./quakes.js?v=dev");
    const j = await fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson", { cache: "no-cache" }).then(r => r.json());
    $("quake-banner").innerHTML = Q.checkBanner(Q.needsCheck(Q.parse(j.features)));
  } catch (e) { /* the Earthquakes tab shows its own status */ }
}
quakeBanner();
setInterval(() => { if (!document.hidden) quakeBanner(); }, 5 * 60e3);

// ------------------------------------------------------------------ live sky (loaded on first visit)
renderers.live = async () => {
  const { renderLiveSky } = await import("./livesky.js?v=dev");
  renderLiveSky(state);
};

// ------------------------------------------------------------------ about
renderers.about = () => {
  const m = state.meta, sp = m.model.split || {}, M = state.metrics?.metrics || {};
  const F = M.fair || {}, fs = F.bootstrap?.skill || {}, per = F.test_period ? `${F.test_period[0].slice(0, 7)} → ${F.test_period[1].slice(0, 7)}` : "";
  const nPlaces = state.forecast?.places?.length || 0;
  const mon = d => new Date(d + "T00:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const span = r => r?.length === 2 ? `${mon(r[0])} to ${mon(r[1])}` : "–";
  const PLAIN = { precip: "today's rain", precip_hours: "hours with rain today", rain: "today's steady (non-shower) rain", run_wet: "days in a row with rain",
    town_code: "which district", rh: "humidity", wetdays30: "wet days in the last 30", doy_cos: "time of year", doy_sin: "time of year",
    pressure_change: "change in air pressure", isl_precip: "rain across the island today" };
  const imp = (state.metrics?.importance ?? []).slice(0, 6);
  const tested = (t, cls = "good") => `<span class="status"><span class="dot" style="background:var(--${cls})"></span>${t}</span>`;
  const rows = [
    ["Chance of rain tomorrow (1 mm or more)", "Our model, corrected with five professional forecasts (the hybrid)",
      tested(satScore() ? tr("about_rain_status", "Yes: against NASA satellite rain, which no model learned from, {sat} better than the calendar odds on days it never saw ({era} against ERA5, which flatters it); also checked against rain gauges and CHIRPS, and scored every night", satScore().v) : `Yes: ${fs.hybrid ? `${pct(fs.hybrid.bss, 0)} better than the calendar odds on days it never saw` : "on days it never saw"}, also checked against rain gauges, NASA satellite rain and CHIRPS, and scored every night`)],
    ["How much rain (1–9.9, 10–49.9, 50 mm or more)", "Our models for 10 mm+, 25 mm+ and 50 mm+ (also Heavy-rain risk, on the Rain Forecast tab)",
      tested(tr("about_amounts_status", "Yes: 10 mm+ and 25 mm+ passed a test fixed in advance. 50 mm+ is for research only: in testing, even a 30% chance caught only about 1 in {n30} such days, so it is never a warning", { n30: heavyCounts()?.n30 ?? 13 }), "good")],
    [tr("about_village_what", "Rain forecast for every village (Weather tab)"), tr("about_village_src", "The same method as for the towns, made for 466 squares of about 11 km that hold villages on our list. Villages in the same square share one forecast"),
      tested(tr("about_village_status", "Test running: saved every evening since 29 December 2026, with rules fixed in advance. Whether it beats the nearest town's forecast is checked once against NASA satellite rain, on 10 April 2027"), "warning")],
    [tr("about_lw_what", "Official landslide warnings"), tr("about_lw_src", "Reports issued by the National Building Research Institute (NBRI, formerly NBRO) and published by the Disaster Management Centre"),
      tested(tr("about_lw_status", "A computer program reads some parts of the reports and shows them here unchanged. It could read 138 of the 153 files listed from January to 15 December 2026. When it isn't sure it read a report correctly, we show only the link. This was added on 30 December 2026. If your area isn't shown here, that doesn't mean it is safe: look at the official report. The program can make mistakes. If in doubt, call 117."), "neutral")],
    ["Landslide watch: rain against NBRI's amounts", "The five professional models' rain against NBRI's warning amounts, and our 50 mm+ chance",
      tested("The models' numbers are shown as they are; a warning needs at least two of the five to agree, because one model alone has given false alarms. Our own chance of 75 mm+ hasn't passed its test yet, so it isn't shown", "warning")],
    ["How wet the ground already is (landslide watch)", "Soil water at three depths down to 1 m from ERA5, compared with its record; for the top two layers, brought up to today with the change ECMWF's forecast model shows; and rain over the last and next few days",
      tested("Tested against real landslide records (Disaster Management Centre and NASA) with rules fixed in advance: it didn't add to rain alone, so it's shown as information, not as a chance", "warning")],
    ["Rain and lightning by time of day", "ECMWF's 51-run ensemble forecast; lightning from the forecast's thunderstorm signal",
      tested(tr("about_blocks_status", "Rain: a live record started on 18 December 2026 with rules fixed in advance; the first verdict is due from March 2027. Lightning: not tested, because there's no free lightning record over Sri Lanka to check it against"), "warning")],
    [tr("about_wx_what", "Weather now, hourly and 7-day forecasts, UV, sun and moon"), tr("about_wx_src", "Open-Meteo (ECMWF and other national weather services)"),
      tested("Professional forecasts, shown as they are", "neutral")],
    [tr("about_feels_what", "\"Feels like\" and heat (Weather tab)"), tr("about_feels_src", "Worked out by us from Open-Meteo's temperature and humidity with the US heat index formula, not measured. Near an airport, the same is worked out from its measured temperature and humidity"),
      tested(tr("about_feels_status", "Partly: checked against four lowland airports (2025–26), it is about 3 degrees too low by day, and the page says so. A live test of correcting it with airport readings runs until 20 January 2027. Our hour-by-hour heat forecast for school hours did not pass its test, so it isn't shown"), "warning")],
    [tr("about_air_what", "Air quality and smoke"), tr("about_air_src", "Copernicus CAMS, a computer model of the air over wide areas, via Open-Meteo. Roads near schools: OpenStreetMap"),
      tested(tr("about_air_status", "Not tested here, and it can't see smoke from one road, factory or fire. 250 of the 267 cricket schools we could place on the map are within 500 m of an expressway or an A or B road; the air at the schools has not been measured. The schools were counted on 30 December 2026, using the corrected school list."), "warning")],
    [tr("about_airport_what", "Airport weather reports (Weather tab)"), tr("about_airport_src", "Reports (METAR) from Sri Lanka's airports, via NOAA's Aviation Weather Center"),
      tested(tr("about_airport_status", "Measured reports, shown as they are"), "neutral")],
    [tr("about_sat_what", "Rain check from the satellite (Weather tab)"), tr("about_sat_src", "EUMETSAT's satellite rain estimate (H SAF) within 10 km, compared with what the forecast says for now"),
      tested(tr("about_sat_status", "Not tested yet: a simple comparison. The picture is often 30 minutes to an hour old and misses light rain, so the page says the satellite \"doesn't see\" rain, never that it is dry"), "warning")],
    ["Farming week, where's good this week, sea for fishermen", tr("about_cards_src", "Simple rules on those forecasts, written on each card. The sea card shows the Department of Meteorology's own marine warnings first, exactly as issued"),
      tested(tr("about_cards_status2", "Tested: the \"where's good\" rain call passed; the corrected wave heights passed; none of our sea-warning versions has passed yet (the Strong wind watch is experimental), and a new version's live record started on 20 December 2026, first verdict from October 2027; the farming week isn't tested yet"), "warning")],
    ["Cricket weather: rain during play, dew, swing", tr("about_cricket_src", "ECMWF's 51-run ensemble for rain in the playing hours; a simple dew rule and cloud and humidity from ECMWF IFS; past match results from Cricsheet"),
      tested(tr("about_cricket_status", "Rain during play: a live record started on 18 December 2026, first verdict from March 2027. Dew: checked on 305 T20s in Sri Lanka, dew-prone evenings didn't help the side batting second. The swing notes are rules of thumb, not tested"), "warning")],
    ["Live sky", "Rain map: EUMETSAT's satellite rain estimate (H SAF), not radar; clouds: Meteosat pictures (EUMETSAT). The next 3 hours slide them along their recent motion",
      tested("The 3-hour nowcast is checked each time the page loads, against assuming nothing moves", "good")],
    ["Rivers & reservoirs", "Copernicus GloFAS river-flow model; rain over each reservoir's catchment",
      tested("Model outlook, not tested here. Official levels: rivernet.lk", "neutral")],
    ["Earthquakes & tsunami, cyclone watch", "USGS earthquakes; GDACS cyclone advisories",
      tested("Shown as reported. Official warnings: DMC and the Department of Meteorology", "neutral")],
    ["Monsoon & rainfall", "ERA5 rainfall records since 1980", tested("Past records, not forecasts", "neutral")],
    [tr("about_voice_what", "Finding a place, school or club by voice (🎤)"), tr("about_voice_src", "tinyasr, a free speech-to-text program that runs on your own phone or computer"),
      tested(tr("about_voice_status", "Not measured yet: so far one person has tried it, in Sinhala. Tamil is in development"), "warning")],
  ];
  $("about-body").innerHTML = `
  <h2 style="margin-top:0">In short</h2>
  <ul class="about-list">
    <li>Every evening around 6 pm, the site gives each of Sri Lanka's ${m.towns.length} districts${nPlaces ? ` and ${nPlaces} towns` : ""} a chance of rain tomorrow, and how much.</li>
    <li>${tr("about_villages", "Since 29 December 2026 every other village on our list gets a rain forecast too, made for the square of about 11 km around it. This part is new and still being tested.")}</li>
    <li>It's our own machine-learning model, trained on weather since 1980, then corrected with five professional weather models, the way forecast offices do.</li>
    <li>It was tested fairly: a copy of the model was graded on years it had never seen, while the forecast you see is retrained every month on all the years. Every night's forecast is saved before the day starts and scored against the rain that actually fell. Nothing is changed afterwards.</li>
    <li><b>It's experimental, not an official forecast.</b> For warnings, follow the <a href="https://www.meteo.gov.lk">Department of Meteorology</a>, the Disaster Management Centre (hotline 117) and, for landslides, NBRI.</li>
  </ul>

  <h2>What's tested and what isn't</h2>
  <div class="dot-key small">${tested("Tested, and passed", "good")}${tested("Partly tested, failed its test, or not tested", "warning")}${tested("Shown as the source gives it", "neutral")}</div>
  <p class="small"><span class="tag untested">Untested</span> <span>This label means a card hasn't been checked against real weather yet. Treat it as a rough guide; the table below says why for each one.</span></p>
  <div class="table-scroll">${scoreTable(rows.map(([what, src, t]) => ({ what, src, t })), [
    { label: "What you see", get: r => `<b>${r.what}</b>` }, { label: "Where it comes from", get: r => r.src }, { label: "Tested?", get: r => r.t }])}</div>

  <h2>How the rain forecast works</h2>
  <p>One model (a type called gradient-boosted trees, using LightGBM) is shared by all ${m.towns.length} districts. Each evening it looks at today's and recent weather at the district's main town: rain over the last 1–30 days, humidity, air pressure and how it's changing, cloud, the day's temperature range and the wind direction. It also uses today's rain across the whole island, the time of year and the town's geography. Everything it uses is known by the evening, and an automatic check makes sure no information from the future can leak in.${imp.length ? ` The inputs it leans on most: ${imp.map(([k, v]) => `${PLAIN[k] || k} (${(100 * v).toFixed(0)}%)`).join(", ")}.` : ""}</p>
  <p>${tr("about_gampaha", "(For Gampaha District it is not Gampaha town but a place in the middle of the district, about 14 km from the town.)")}</p>
  <p><b>Corrected with professional forecasts.</b> The published chance is a "hybrid": our model's chance, adjusted using five professional models' rain forecasts for tomorrow: ECMWF (Europe's main model), ECMWF's AI model AIFS, GFS (USA), ICON (Germany) and GEM (Canada). The adjustment was fitted on past days where every model had a forecast. AIFS and GEM were added in December 2026, and only after passing a test fixed in advance. If AIFS or GEM doesn't arrive on a night, those districts use the earlier, also tested, 3-model version (ECMWF, GFS and ICON); if ECMWF is missing, our model alone. The page says when that happens.</p>
  <p><b>Rain amounts.</b> Separate models give the chance of 10 mm or more, 25 mm or more and 50 mm or more. Together with the 1 mm chance, they split tomorrow into dry, 1–9.9 mm, 10–49.9 mm and 50 mm or more.</p>
  <p><b>Never 100%.</b> A chance of 99.5% or more is shown as “99%+”: even at that level the forecast was wrong on a few test days (3 of 1,306).</p>

  <h2>How it's tested</h2>
  <p><b>Never graded on days it learned from.</b> The records are split by date, never shuffled: the model learned from ${span(sp.train)}; ${span(sp.valid)} was used only to decide when to stop training; and it was graded on ${span(sp.test)}, which it never saw. Every comparison scores all the forecasts on exactly the same days.</p>
  ${satScore() ? `<p>${tr("about_sat_results", "<b>Results, the strict check first.</b> Against NASA satellite rain, which no model learned from, the published hybrid was <b>{sat}</b> better than the calendar odds (95% range {lo} to {hi}), ECMWF alone {ecmwf} and our model alone {model}. Against the satellite our model alone is clearly behind ECMWF; it is the combination that wins. The ERA5 figures below are higher because our model learned from ERA5.", satScore().v)}</p>` : ""}
  ${fs.hybrid ? `<p><b>Results.</b> The archive of professional forecasts is shorter, and the hybrid was fitted on its earlier part, so the head-to-head uses only the later days (${F.test_period ? `${monthYear(F.test_period[0])} to ${monthYear(F.test_period[1])}` : ""}). On those days the published hybrid was <b>${pct(fs.hybrid.bss, 0)}</b> better than the calendar odds, our model alone ${pct(fs.model?.bss, 0)} and ECMWF alone (calibrated) ${pct(fs.ecmwf_cal?.bss, 0)}. "Better than the calendar odds" is the Brier skill score: 0% means no better than knowing how often it usually rains on that date. The How Reliable Are We? tab has the full results, with error ranges.</p>` : ""}
  <p><b>Simple rivals it has to beat.</b> <i>Calendar odds</i>: how often it rained at that town within 15 days of the date in the training years. <i>Yesterday's pattern</i> (a Markov chain): the same, split by whether it rained today. <i>Persistence</i>: tomorrow will be like today.</p>
  <p><b>What counts as the truth.</b> Many of the score tables use ERA5, a reconstruction of past weather for a ~25 km square around each town. It isn't a rain gauge: it smooths out showers, records too many drizzle days and underestimates extremes, and it's made by ECMWF, whose model also feeds the hybrid. So every forecast is also checked against two records no model has seen: NASA's satellite rainfall (GPM IMERG) and rain gauges (NOAA, quality-checked).</p>
  <p>${tr("about_truth_headline", "<b>Which score comes first.</b> Since 19 December 2026 the headline score, here and on the How Reliable Are We? tab, is the one against NASA's satellite rain, not ERA5: our model learned from ERA5, so ERA5 flatters it. The ERA5 tables stay, because they cover far more years.")}</p>
  <p><b>Rules fixed in advance.</b> Whenever something new is added (a model, a rain amount, the landslide chance), its pass mark is written down before the result is known, and it's only shown as a forecast if it passes. If it fails, it's left off, or shown as plain information and labelled as such (like ground wetness on the Landslide watch).</p>
  <p>${tr("about_reliability_2027", "<b>Does \"70%\" really mean 70%?</b> Using only the forecasts saved each evening from 29 November 2026, this will be judged on <b>14 May 2027</b>, after the northeast monsoon and the first inter-monsoon, against NASA's satellite rain. The rules were written on 19 December 2026, before that data existed, and the result will be published whichever way it goes. An early look at 19 days found the highest chances a little too confident (said 97%, rained 87%). The idea came from an outside review of the site.")} (<a href="https://github.com/X-355/lanka-weather/blob/main/experiments/live_reliability/RULES.md" rel="noopener">rules</a>)</p>

  <h2>Every night</h2>
  <p>The forecast is made between 18:00 and 22:00 Sri Lanka time and saved before the day starts; a later run that evening never replaces it, and one started by hand after 22:00 saves nothing. About a day later it's checked against NASA's satellite rain, and about six days later against ERA5. The model is retrained every month on all the data up to then, test years included, so each new month of weather is added; the nightly record then shows how that model does.</p>
  <p>${tr("about_late_timers", "<b>Late backup runs.</b> A server starts the forecast at about 18:05, with GitHub's timers as backups. GitHub sometimes runs those timers hours late; a forecast made after 22:00 never replaces the saved one, is kept separately as \"off-schedule\" and is not counted in the scores. The How Reliable Are We? tab lists them.")}</p>
  <p><b>A known risk.</b> For the nightly forecast, the last 45 days of weather come from a live forecast service, because ERA5 is published about 5 days late. The two differ a little, and the nightly record measures what that costs. Checked on 250 saved forecasts (28 Nov to 7 Dec 2026) replayed with ERA5 inputs: the published chance moved by 2 points on average, and the live forecasts scored no worse against NASA's satellite rain.</p>

  <h2>${tr("about_voice_h", "Finding your place by voice")}</h2>
  <p>${tr("about_voice", "Since 30 December 2026 you can tap 🎤 on the Sinhala page and say the name of your town, village, school or club in Sinhala. Your voice is turned into text on your own phone and is never sent to us or anyone else. The first time, it downloads a voice pack of 38 MB, and it always asks before it does. It can hear a name wrong, so it shows the closest names and you choose. We also tried English on 31 December 2026. It got too many names wrong, so we don't offer it for now. Tamil is in development.")}</p>
  <p>${tr("about_names", "<b>Place names.</b> Our list has about {n} places, put together from public lists that contain mistakes. On 30 December 2026 we checked it against the Ministry of Home Affairs' official list. The number of Tamil names went from about 2,200 to about 15,000, and we corrected Sinhala names that were cut off or mixed up. We also moved about 200 places to their right spot; until then, those places showed the weather of the wrong spot. Some mistakes surely remain; if you see one, please tell us.", { n: "18,500" })}</p>
  <p>${tr("about_schools", "<b>Schools and districts.</b> On 30 December 2026 we compared our school list with the Ministry of Education's list. About 90 of the 807 schools on our list were in the wrong place, some of them more than 100 km away. We corrected them. Private and international schools are not on the Ministry's list, so we could not check those. We also corrected the district of about 200 places. Until then, those places may have shown another district's warnings.")}</p>

  <h2>Limits</h2>
  <p>${tr("about_limits", "A ~25 km square can't capture a single shower on one hillside. Heavy-rain days are rare, so skill on them is low and uncertain: even a 30% chance of 50 mm or more caught only about 1 in {n30} such days in testing. Our tested forecasts are for the whole calendar day; the time-of-day blocks come from ECMWF's ensemble and aren't tested yet (their live record started on 18 December 2026). And this is a research project, not a weather service.", { n30: heavyCounts()?.n30 ?? 13 })}</p>
  <p>${tr("about_lang", "The Sinhala and Tamil versions were translated by us and are being checked by native speakers. Some names of towns, rivers and places are still in English. If anything reads wrong, use the link at the top of the page.")}</p>
  <p class="muted small">Full evaluation report: <a href="data/REPORT.md">REPORT.md</a> · the models on Hugging Face: <a href="https://huggingface.co/xi1514r/lanka-weather">xi1514r/lanka-weather</a> · code: <a href="https://github.com/X-355/lanka-weather">github.com/X-355/lanka-weather</a></p>`;
};

// ------------------------------------------------------------------ boot
(async () => {
  startTranslator(); fitHeader();
  // backtest.json (~0.5 MB compressed, the "check any day" tool only) loads later, when that tool comes near the screen,
  // so the first page doesn't wait for it on a slow rural connection.
  const files = ["meta.json", "forecast.json", "metrics.json", "ledger.json", "climate.json", "solar.json", "heavy.json",
     "places_backtest.json"].map(get);
  // Draw tomorrow's forecast (heading, map, district chart) as soon as its own two files arrive; the score tables
  // and history follow when the rest lands. Everything is drawn again below once all files are in.
  Promise.all([files[0], files[1]]).then(([m, f]) => {
    if (!m || !f || state.meta) return;
    Object.assign(state, { meta: m, forecast: f, placesBacktest: {} });
    try { renderForecastCards(); } catch (e) { /* drawn in full below */ }
  });
  const [meta, forecast, metrics, ledger, climate, solar, heavy, placesBacktest] = await Promise.all(files);
  if (!meta) { $("fc-lede").textContent = "Site data has not been built yet."; return; }
  Object.assign(state, { meta, forecast, metrics, backtest: null, ledger, climate, solar, heavy, placesBacktest: placesBacktest || {} });
  if (meta.synthetic) $("banner").innerHTML = `<div class="banner"><b>Demo data.</b> This build uses synthetic weather to test the pipeline. Real numbers appear after the first training run on GitHub Actions.</div>`;
  $("foot-model").textContent = meta.model.version ? tr("foot_model", "Model {v} · data updated {d}", { v: meta.model.version, d: new Date(meta.generated_at).toLocaleDateString(window.LOC || "en-GB", { timeZone: "Asia/Colombo" }) }) : "";
  lazyBacktest(); setupMonsoon(); setupHeavy();
  if (amountsOn()) document.querySelectorAll("#map-mode .amt-mode").forEach(b => (b.hidden = false));
  $("map-mode").addEventListener("click", e => {
    const m = e.target.dataset.m; if (!m) return;
    mapMode = m; mapPicked = true; autoMap = false; syncMapButtons();
    renderMap(); renderRank();
  });
  setupTabs();
})();
