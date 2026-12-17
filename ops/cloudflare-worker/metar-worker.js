// Sri Lanka Weather Lab: airport weather reports (METAR) for the Weather tab's "now" card.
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

export default {
  async fetch(request, env, ctx) {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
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
