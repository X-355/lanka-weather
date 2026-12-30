// Sri Lanka Weather Lab: airport weather reports (METAR) for the Weather tab's "now" card, and (path /warnings)
// the Department of Meteorology's own published warnings for the sea card.
//
// Why a Worker: aviationweather.gov (US NOAA Aviation Weather Center, public data) can't be read directly from web
// pages on other sites (the browser blocks it), so this tiny free Cloudflare Worker fetches the latest reports for
// Sri Lanka's six reporting airports, keeps them for 10 minutes (so it asks the source at most ~6 times an hour),
// and hands them to the site. No keys, no personal data.
//
// Set up (Cloudflare dashboard → Workers & Pages → Create → Worker → paste this → Deploy). Optional: a route on the
// site's domain, e.g. lankaweather.lk/api/metar. Then put the Worker's URL in site/assets/satrain.js (METAR_URL).

const STATIONS = "VCBI,VCCC,VCRI,VCCJ,VCCT,VCCB";   // Katunayake, Ratmalana, Mattala, Jaffna, Trincomalee, Batticaloa
const SOURCE = `https://aviationweather.gov/api/data/metar?ids=${STATIONS}&format=json&hours=3`;
const CACHE_SECONDS = 600;

// The Department of Meteorology's published warnings (the feed its own website uses). Kept 5 minutes, so this asks
// the source at most ~12 times an hour however many people open the site. Only the official text is passed on,
// as plain text (no HTML), with the level, areas and validity; nothing is reworded.
const MET_WARNINGS = "https://meteo.gov.lk/api/warnings/public";
const WARN_CACHE_SECONDS = 300;
const plain = html => String(html || "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
  .replace(/<\s*(br|\/p|\/li|\/div|\/h\d)\s*\/?>/gi, "\n").replace(/<li[^>]*>/gi, "• ").replace(/<[^>]*>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

async function warnings(cors, ctx) {
  const cache = caches.default, key = new Request("https://metar.cache/met-warnings");
  const hit = await cache.match(key);
  if (hit) { const h = new Headers(hit.headers); for (const [k, v] of Object.entries(cors)) h.set(k, v); return new Response(hit.body, { headers: h }); }
  let raw;
  try {
    const r = await fetch(MET_WARNINGS, { headers: { "User-Agent": "Sri Lanka Weather Lab (github.com/X-355/lanka-weather)", "Accept": "application/json" } });
    if (!r.ok) throw new Error(`source ${r.status}`);
    raw = await r.json();
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: { ...cors, "Content-Type": "application/json" } });
  }
  const now = Date.now();
  const out = (Array.isArray(raw) ? raw : []).filter(w => w && w.status === "published" && (!w.validTo || Date.parse(w.validTo) > now))
    .map(w => {
      const c = {};
      for (const L of ["English", "Sinhala", "Tamil"]) {
        const x = w.content?.[L] || {};
        c[L] = { title: plain(x.title), details: plain(x.details), area: plain(x.customAreaText) };
      }
      return { id: String(w._id || ""), level: String(w.level || ""), type: String(w.type || ""), areas: (w.areas || []).map(String),
        area: String(w.area || ""), validFrom: w.validFrom || null, validTo: w.validTo || null, updated: w.updatedAt || w.createdAt || null, content: c };
    });
  const body = JSON.stringify({ source: "Department of Meteorology, Sri Lanka (meteo.gov.lk)", fetched: new Date().toISOString(), warnings: out });
  const resp = new Response(body, { headers: { ...cors, "Content-Type": "application/json", "Cache-Control": `public, max-age=${WARN_CACHE_SECONDS}` } });
  ctx.waitUntil(cache.put(key, resp.clone()));
  return resp;
}

// The Disaster Management Centre's list of landslide warnings (issued by NBRI): title, date, time and link of the newest
// three reports, nothing else. Kept 5 minutes, so the source is asked at most ~12 times an hour. The areas are read from the
// PDF elsewhere (lankaweather/landslide_warnings.py); here we only say which report is the newest.
const LANDSLIDE = "https://www.dmc.gov.lk/index.php?option=com_dmcreports&view=reports&Itemid=276&report_type_id=5&lang=en";
const LS_ROW = /<tr[^>]*>\s*<td>\s*([^<]*?)\s*<\/td>\s*<td>\s*(\d{4}-\d{2}-\d{2})\s*<\/td>\s*<td>\s*(\d{1,2}):(\d{2})\s*<\/td>[\s\S]*?href="(\/images\/dmcreports\/[^"]+\.pdf)"/gi;
async function landslide(cors, ctx) {
  const cache = caches.default, key = new Request("https://metar.cache/landslide");
  const hit = await cache.match(key);
  if (hit) { const h = new Headers(hit.headers); for (const [k, v] of Object.entries(cors)) h.set(k, v); return new Response(hit.body, { headers: h }); }
  try {
    const r = await fetch(LANDSLIDE, { headers: { "User-Agent": "Sri Lanka Weather Lab (github.com/X-355/lanka-weather)" }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`source ${r.status}`);
    const rows = [...(await r.text()).matchAll(LS_ROW)].map(m => ({ title: plain(m[1]).slice(0, 120), listed: `${m[2]}T${m[3].padStart(2, "0")}:${m[4]}+05:30`, url: "https://www.dmc.gov.lk" + m[5] }))
      .sort((a, b) => b.listed.localeCompare(a.listed)).slice(0, 3);
    if (!rows.length) throw new Error("no reports found in the list");   // never pass an empty list on: it would look like "no warnings"
    const resp = new Response(JSON.stringify({ source: "Disaster Management Centre, Sri Lanka (dmc.gov.lk)", fetched: new Date().toISOString(), reports: rows }),
      { headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "public, max-age=300" } });
    ctx.waitUntil(cache.put(key, resp.clone()));
    return resp;
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: { ...cors, "Content-Type": "application/json" } });
  }
}

export default {
  async fetch(request, env, ctx) {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (new URL(request.url).pathname.replace(/\/+$/, "") === "/warnings") return warnings(cors, ctx);
    if (new URL(request.url).pathname.replace(/\/+$/, "") === "/landslide") return landslide(cors, ctx);
    const cache = caches.default, key = new Request("https://metar.cache/lk");
    let hit = await cache.match(key);
    if (hit) { const h = new Headers(hit.headers); for (const [k, v] of Object.entries(cors)) h.set(k, v); return new Response(hit.body, { headers: h }); }

    const r = await fetch(SOURCE, { headers: { "User-Agent": "Sri Lanka Weather Lab (github.com/X-355/lanka-weather)" } });
    if (!r.ok) return new Response(JSON.stringify({ error: `source ${r.status}` }), { status: 502, headers: { ...cors, "Content-Type": "application/json" } });
    const raw = await r.json();
    // Keep only what the card needs: the newest report per airport.
    const newest = {};
    for (const m of raw) {
      if (!newest[m.icaoId] || m.obsTime > newest[m.icaoId].obsTime) newest[m.icaoId] = m;
    }
    const out = Object.values(newest).map(m => ({
      id: m.icaoId, name: m.name, lat: m.lat, lon: m.lon, time: m.reportTime, obsTime: m.obsTime,
      wx: m.wxString || "", temp: m.temp, dewp: m.dewp, wdir: m.wdir, wspd: m.wspd, wgst: m.wgst ?? null,
      visib: m.visib, clouds: m.clouds || [], raw: m.rawOb,
    }));
    const body = JSON.stringify({ source: "aviationweather.gov (NOAA)", fetched: new Date().toISOString(), reports: out });
    const resp = new Response(body, { headers: { ...cors, "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_SECONDS}` } });
    ctx.waitUntil(cache.put(key, resp.clone()));
    return resp;
  },
};
