// "Satellite sees rain near you": EUMETSAT H SAF rain rate (H63, Meteosat IODC, every 15 min), the same source as
// the Live sky rain map. A small picture around the place is read back into mm/h (the map's colour ramp) and the
// strongest rain within ~10 km and ~25 km is reported, with the picture's time. An estimate from space, not radar:
// light drizzle and small showers are often missed. Free and keyless, straight from the browser (EUMETSAT allows it).
const EUM = "https://view.eumetsat.int/geoserver";
const LAYER = "msg_iodc:h63";
// EUMView's H63 colour steps and their lower edges in mm/h (read off EUMETSAT's legend; same table as livesky.js).
const H63 = [[255, 255, 204, 0.1], [227, 244, 192, 0.25], [198, 232, 179, 1], [162, 218, 183, 2], [126, 204, 186, 3], [96, 194, 191, 5],
  [65, 183, 196, 7], [47, 164, 194, 10], [29, 145, 191, 15], [32, 120, 180, 20], [34, 94, 168, 30], [12, 44, 133, 50]];
function mmOf(r, g, b) {
  let best = Infinity, v = 0;
  for (let i = 0; i < H63.length - 1; i++) {
    const A = H63[i], B = H63[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = dx * dx + dy * dy + dz * dz;
    const t = Math.max(0, Math.min(1, L ? ((r - A[0]) * dx + (g - A[1]) * dy + (b - A[2]) * dz) / L : 0));
    const ex = A[0] + dx * t - r, ey = A[1] + dy * t - g, ez = A[2] + dz * t - b, e = ex * ex + ey * ey + ez * ez;
    if (e < best) { best = e; v = A[3] + (B[3] - A[3]) * t; }
  }
  return best > 1600 ? 0 : v;   // not on the ramp: not rain
}

let latest = null;
async function latestTime() {
  if (latest && Date.now() - latest.at < 5 * 60e3) return latest.t;
  const t = await fetch(`${EUM}/msg_iodc/h63/ows?service=WMS&version=1.3.0&request=GetCapabilities`, { signal: AbortSignal.timeout(15000) }).then(r => r.text());
  const m = t.match(/<Dimension[^>]*name="time"[^>]*>([^<]*)</);
  const end = new Date(m[1].trim().split("/")[1]);
  latest = { t: end, at: Date.now() };
  return end;
}

// → { time: Date, near: mm/h within ~10 km, area: mm/h within ~25 km } (max of each), or null on failure.
export async function satRain(lat, lon) {
  try {
    const time = await latestTime();
    const R = 0.25, N = 64;   // ±0.25° box (~55 km), 64 px → ~0.9 km a pixel (satellite pixels are ~4 km)
    const url = `${EUM}/wms?service=WMS&version=1.3.0&request=GetMap&layers=${LAYER}&styles=&format=image/png&transparent=true` +
      `&crs=EPSG:4326&bbox=${lat - R},${lon - R},${lat + R},${lon + R}&width=${N}&height=${N}&time=${time.toISOString().slice(0, 19)}Z`;
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const bmp = await createImageBitmap(await r.blob());
    const c = new OffscreenCanvas(N, N), ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bmp, 0, 0, N, N);
    const px = ctx.getImageData(0, 0, N, N).data;
    const kmLat = 111.2 * (2 * R) / N, kmLon = 111.2 * Math.cos(lat * Math.PI / 180) * (2 * R) / N;
    let near = 0, area = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      if (px[i + 3] < 64) continue;
      const mm = mmOf(px[i], px[i + 1], px[i + 2]);
      if (!mm) continue;
      const d = Math.hypot((x + 0.5 - N / 2) * kmLon, (y + 0.5 - N / 2) * kmLat);
      if (d <= 10) near = Math.max(near, mm);
      if (d <= 25) area = Math.max(area, mm);
    }
    return { time, near, area };
  } catch { return null; }
}

// ---- Airport weather reports (METAR), through the site's Cloudflare Worker (ops/cloudflare-worker/metar-worker.js),
// because aviationweather.gov can't be read straight from a web page. Real observations, every 30–60 minutes.
export const METAR_URL = "https://lankaweather-metar.chillfrog777.workers.dev/";   // Cloudflare Worker (ops/cloudflare-worker/metar-worker.js)
const AIRPORTS = { VCBI: "Katunayake airport", VCCC: "Ratmalana airport", VCRI: "Mattala airport", VCCJ: "Jaffna airport",
  VCCT: "Trincomalee (China Bay) airport", VCCB: "Batticaloa airport" };
// Present-weather codes → plain words, in reading order.
const WX = [["TS", "thunderstorm"], ["SH", "showers"], ["FZ", ""], ["DZ", "drizzle"], ["RA", "rain"], ["BR", "mist"], ["FG", "fog"],
  ["HZ", "haze"], ["FU", "smoke"], ["DU", "dust"], ["SQ", "squalls"]];
function words(wx) {
  const out = [];
  for (const g of (wx || "").split(/\s+/).filter(Boolean)) {
    const near = g.startsWith("VC"), heavy = g.startsWith("+"), light = g.startsWith("-");
    const w = WX.filter(([c, t]) => t && g.includes(c)).map(([, t]) => t);
    if (!w.length) continue;
    out.push((heavy ? "heavy " : light ? "light " : "") + w.join(" with ").replace("showers with rain", "rain showers") + (near ? " nearby" : ""));
  }
  return out;
}
const km = (a, b, c, d) => { const R = 6371, r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return Math.hypot(x, y) * R; };
// Heat index from measured temperature and dew point, °C (US National Weather Service formula, as in
// experiments/heat_hours/score.py).
export function heatIndex(t, td) {
  if (t == null || td == null) return null;
  const e = x => Math.exp(17.625 * x / (243.04 + x)), R = Math.min(100, 100 * e(td) / e(t)), F = t * 9 / 5 + 32;
  const s = (0.5 * (F + 61 + (F - 68) * 1.2 + R * 0.094) + F) / 2;
  let h = s;
  if (s >= 80) {
    h = -42.379 + 2.04901523 * F + 10.14333127 * R - .22475541 * F * R - .00683783 * F * F - .05481717 * R * R + .00122874 * F * F * R + .00085282 * F * R * R - .00000199 * F * F * R * R;
    if (R < 13 && F <= 112) h -= (13 - R) / 4 * Math.sqrt(Math.max(0, 17 - Math.abs(F - 95)) / 17);
    if (R > 85 && F <= 87) h += (R - 85) / 10 * (87 - F) / 5;
  }
  return (h - 32) * 5 / 9;
}
let metarCache = null;
// → { name, dist, time: Date, words: [...] } for the nearest airport within 25 km reporting in the last 2 hours, else null.
export async function airportNear(lat, lon) {
  if (!METAR_URL) return null;
  try {
    if (!metarCache || Date.now() - metarCache.at > 5 * 60e3)
      metarCache = { at: Date.now(), j: await fetch(METAR_URL, { signal: AbortSignal.timeout(12000) }).then(r => r.json()) };
    const best = (metarCache.j.reports || []).map(m => ({ m, d: km(lat, lon, m.lat, m.lon) }))
      .filter(x => x.d <= 25 && Date.now() - x.m.obsTime * 1000 < 2 * 3600e3).sort((a, b) => a.d - b.d)[0];
    if (!best) return null;
    // Some stations (Jaffna) send the visibility and weather groups as "////": they say nothing about rain, not "no rain".
    const blank = /KT\s+(\d{3}V\d{3}\s+)?\/{4}\s/.test(best.m.raw || "") && !best.m.wx;
    return { name: AIRPORTS[best.m.id] || best.m.name, dist: Math.round(best.d), time: new Date(best.m.obsTime * 1000), words: words(best.m.wx), blank, temp: best.m.temp ?? null, feels: heatIndex(best.m.temp, best.m.dewp) };
  } catch { return null; }
}
