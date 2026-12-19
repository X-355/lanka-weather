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

export default {
  async fetch(request, env, ctx) {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (new URL(request.url).pathname.replace(/\/+$/, "") === "/warnings") return warnings(cors, ctx);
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
