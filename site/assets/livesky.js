// Live sky: animated satellite clouds and rain over Sri Lanka, with the district forecast on top.
// Sources (all free, keyless, called straight from the browser):
//   EUMETSAT EUMETView WMS — Meteosat IODC (Indian Ocean) imagery and H SAF rain rate, every 15 min
//   NASA GIBS WMTS — GPM IMERG Early 30-min precipitation (≈5 h behind, but better calibrated)
//   Open-Meteo Forecast — next 12 hours of model cloud cover and rain on a 0.3° grid ("future" frames)
import { snapshot } from "./snapshot.js?v=dev";
import { loadMapLibre, makeMap, whenLoaded, placeLabelsOnTop, tooltip, cssVar } from "./mapbase.js?v=dev";
import { motionField, advectRGBA, greyOf, hindcastSkill, half, scaleField } from "./nowcast.js?v=dev";

const EUM = "https://view.eumetsat.int/geoserver";
const GIBS = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best";
const BASES = {
  // Same infrared picture, recoloured in the browser by brightness (= cloud-top coldness = height):
  // tall, cold storm tops stand out in yellow → red → magenta, like the "enhanced" satellite maps on weather sites.
  enhanced: { layer: "msg_iodc:ir108", label: "Storm clouds (enhanced infrared)", opacity: 0.9, pane: "cloudsColor", colour: true },
  // Infrared is an opaque greyscale image; "screen" blending drops the dark clear sky and keeps bright cloud tops.
  ir: { layer: "msg_iodc:ir108", label: "Clouds (infrared, day & night)", opacity: 0.85, pane: "clouds" },
  natural: { layer: "msg_iodc:rgb_naturalenhncd", label: "True colour (daytime only)", opacity: 1, pane: "imagery" },
  none: null,
};
const RAIN_EUM = "msg_iodc:h63";
const IMERG = "IMERG_Precipitation_Rate_30min";
const FRAMES = 12;

const FC_HOURS = 12;
const FC_GRID = { lat0: 4.9, lat1: 10.9, lon0: 78.4, lon1: 83.2, step: 0.4 }; // must match lankaweather/snapshots.py

// frames: [{ t: Date, fc: bool, layers: [{ id, max }] }] — past satellite frames, then forecast hours.
// "today"/"tomorrow" for the forecast's day, by the clock in Sri Lanka.
const dayWord = () => { const t = state?.forecast?.target_date; if (!t) return "tomorrow";
  const d = k => new Date(Date.now() + k * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
  return t === d(0) ? "today" : t === d(1) ? "tomorrow" : "on " + new Date(t + "T00:00").toLocaleDateString((window.LOC || "en-GB"), { weekday: "short", day: "numeric", month: "short" }); };
let view = "rain";   // "rain": rain map on a light basemap (default); "sky": satellite clouds on a dark one
let map, ml, state, ui = {}, frames = [], idx = 0, timer = null, base = "none", rain = "green", tint = false, future = true, nowcast = true, built = false;
let ncInfo = null;
let fcCache = null, liveTimer = null, lastObs = 0;

async function eumTimes(layer) {
  const [ws, name] = layer.split(":");
  const t = await fetch(`${EUM}/${ws}/${name}/ows?service=WMS&version=1.3.0&request=GetCapabilities`).then(r => r.text());
  const m = t.match(/<Dimension[^>]*name="time"[^>]*>([^<]*)</);
  const end = new Date(m[1].trim().split("/")[1]);
  return [...Array(FRAMES)].map((_, i) => new Date(end - (FRAMES - 1 - i) * 15 * 60e3));
}

async function imergTimes() {
  const now = new Date(), start = new Date(now - 24 * 3600e3), iso = d => d.toISOString().slice(0, 19) + "Z";
  const t = await fetch(`${GIBS}/1.0.0/${IMERG}/default/GoogleMapsCompatible_Level6/all/${iso(start)}--${iso(now)}.xml`).then(r => r.text());
  const m = t.match(/<Domain>[^<]*\/([^/<]+)\/PT30M<\/Domain>/);
  const end = new Date(m[1]);
  return [...Array(8)].map((_, i) => new Date(end - (7 - i) * 30 * 60e3));
}

const iso = d => d.toISOString().slice(0, 19) + "Z";

// Each frame layer is a MapLibre source + raster layer with id "lw-f<n>-<k>", inserted under the district outlines.
let seq = 0;
function addFrameLayer(source, max) {
  const id = `lw-f${seq++}`;
  map.addSource(id, source);
  map.addLayer({ id, type: "raster", source: id, paint: { "raster-opacity": 0, "raster-fade-duration": 0,
    "raster-opacity-transition": { duration: view === "rain" ? 120 : 0, delay: 0 } } }, "lw-dist-fill");   // short: a long cross-fade showed two frames at once
  liveIds.add(id);
  return { id, max };
}
const wms = (layer, time, px = 256) => `${EUM}/wms?service=WMS&version=1.3.0&request=GetMap&layers=${layer}&styles=&format=image/png` +
  `&transparent=true&crs=EPSG:3857&bbox={bbox-epsg-3857}&width=${px}&height=${px}&time=${iso(time)}`;

function eumLayer(layer, time, opacity) {
  return addFrameLayer({ type: "raster", tiles: [wms(layer, time)], tileSize: 256, attribution: "© EUMETSAT" }, opacity);
}

function imergLayer(time) {
  return addFrameLayer({ type: "raster", tiles: [`${GIBS}/${IMERG}/default/${iso(time)}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`],
    tileSize: 256, maxzoom: 6, attribution: '<a href="https://earthdata.nasa.gov/gibs">NASA IMERG</a>' }, 0.85);
}

// Colour table for the enhanced infrared picture. EUMETView's IR10.8 greyscale is brighter for colder cloud tops,
// so brightness stands in for cloud-top height. Breakpoints were set by eye on Sri Lankan scenes; they are bands of
// "how tall", not calibrated temperatures.
const STOPS = [ // [grey value, r, g, b, alpha] — soft: white cloud, then gentle blue → violet → rose for taller tops
  [70, 255, 255, 255, 0], [150, 244, 246, 250, 0.42], [151, 214, 228, 248, 0.5], [178, 160, 196, 244, 0.6],
  [179, 150, 170, 242, 0.66], [196, 172, 150, 236, 0.72], [197, 196, 146, 228, 0.76], [220, 226, 136, 196, 0.82], [221, 240, 128, 170, 0.86], [255, 252, 176, 196, 0.92],
];
const LUT = (() => {
  const lut = new Uint8ClampedArray(256 * 4);
  for (let v = 0; v < 256; v++) {
    let k = STOPS.findIndex(s => s[0] >= v);
    if (k <= 0) { if (k === 0) { lut.set([0, 0, 0, 0], v * 4); continue; } k = STOPS.length - 1; }
    const a = STOPS[k - 1], b = STOPS[k], f = (v - a[0]) / Math.max(1, b[0] - a[0]);
    const c = i => a[i] + (b[i] - a[i]) * f;
    lut.set([c(1), c(2), c(3), c(4) * 255], v * 4);
  }
  return lut;
})();
export const CLOUD_LEGEND = [["Low / thin", "rgb(244,246,250)"], ["Raised", "rgb(160,196,244)"], ["Tall", "rgb(172,150,236)"], ["Storm tops", "rgb(226,136,196)"], ["Severe", "rgb(252,176,196)"]];

// Infrared tiles recoloured in the browser, through a custom "lwir://" tile protocol:
//   enh — the storm-colour table above;  ir — grey clouds whose darkness turns transparent (the same result as
//   "screen"-blending the greyscale picture onto the map: white at alpha = brightness).
function registerIR() {
  ml.addProtocol("lwir", async (params, abort) => {
    const [, mode, time, bbox] = params.url.match(/^lwir:\/\/(\w+)\/([^/]+)\/(.+)$/);
    const [x0, y0, x1, y1] = bbox.split(",").map(Number);
    // Ask for about one pixel per satellite pixel (~4 km over Sri Lanka) and let the browser smooth the upscale;
    // asking for more makes the server repeat pixels, which shows up as hard square blocks.
    const px = Math.max(24, Math.min(256, Math.round((x1 - x0) / 1000 / 4)));
    // Fetch a margin of PAD/256 of the tile on every side, so the softening blur has real data at the edges
    // (no seams between tiles); the extra is cropped off exactly when drawing below.
    const PAD = 16, m = ((x1 - x0) * PAD) / 256, pp = Math.round((px * (256 + 2 * PAD)) / 256);
    const wide = [x0 - m, y0 - m, x1 + m, y1 + m].join(",");
    const r = await fetch(wms("msg_iodc:ir108", new Date(time), pp).replace("{bbox-epsg-3857}", wide), { signal: abort.signal });
    if (!r.ok) throw new Error(`EUMETSAT ${r.status}`);
    const bmp = await createImageBitmap(await r.blob());
    const c = new OffscreenCanvas(256, 256), ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    // soften the ~4 km satellite pixels so clouds read as clouds, not squares
    ctx.filter = `blur(${Math.min(4, Math.max(1, 256 / px / 2.5)).toFixed(1)}px)`;
    ctx.drawImage(bmp, -PAD, -PAD, 256 + 2 * PAD, 256 + 2 * PAD);
    ctx.filter = "none";
    const im = ctx.getImageData(0, 0, 256, 256), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      if (mode === "enh") { const o = d[i] * 4; d[i] = LUT[o]; d[i + 1] = LUT[o + 1]; d[i + 2] = LUT[o + 2]; d[i + 3] = LUT[o + 3]; }
      else { const v = d[i]; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = v; }
    }
    ctx.putImageData(im, 0, 0);
    return { data: await (await c.convertToBlob({ type: "image/png" })).arrayBuffer() };
  });
}

function irLayer(mode, time, opacity) {
  return addFrameLayer({ type: "raster", tiles: [`lwir://${mode}/${iso(time)}/{bbox-epsg-3857}`], tileSize: 256,
    attribution: "© EUMETSAT" }, opacity);
}

// ---- Rain map: EUMETSAT's H SAF rain picture turned back into mm/h, smoothed, and redrawn in rain-map colours.
// EUMView draws H63 in 12 colour steps; their lower edges (mm/h) were read off EUMETSAT's own legend image.
const H63 = [[255, 255, 204, 0.1], [227, 244, 192, 0.25], [198, 232, 179, 1], [162, 218, 183, 2], [126, 204, 186, 3], [96, 194, 191, 5],
  [65, 183, 196, 7], [47, 164, 194, 10], [29, 145, 191, 15], [32, 120, 180, 20], [34, 94, 168, 30], [12, 44, 133, 50]];
const mmCache = new Map();
// A pixel's colour → mm/h: the nearest point on the colour ramp (resampled pictures blend neighbouring steps).
function h63mm(r, g, b) {
  const k = (r << 16) | (g << 8) | b;
  let v = mmCache.get(k);
  if (v !== undefined) return v;
  let best = Infinity; v = 0;
  for (let i = 0; i < H63.length - 1; i++) {
    const A = H63[i], B = H63[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = dx * dx + dy * dy + dz * dz;
    const t = Math.max(0, Math.min(1, L ? ((r - A[0]) * dx + (g - A[1]) * dy + (b - A[2]) * dz) / L : 0));
    const ex = A[0] + dx * t - r, ey = A[1] + dy * t - g, ez = A[2] + dz * t - b, e = ex * ex + ey * ey + ez * ez;
    if (e < best) { best = e; v = A[3] + (B[3] - A[3]) * t; }
  }
  if (best > 1600) v = 0;   // not on the ramp: not rain
  mmCache.set(k, v);
  return v;
}
function decodeRain(rgba, w, h) {
  const f = new Float32Array(w * h);
  for (let i = 0, j = 0; j < f.length; i += 4, j++) f[j] = rgba[i + 3] >= 64 ? h63mm(rgba[i], rgba[i + 1], rgba[i + 2]) : 0;
  return f;
}
// Four passes of a 3×3 box blur (close to a Gaussian): ~4 km satellite pixels become smooth rain areas instead of squares.
function smooth(f, w, h, passes = 4) {
  let a = f, b = new Float32Array(f.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx >= 0 && xx < w) { s += a[y * w + xx]; n++; } }
      b[y * w + x] = s / n;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy >= 0 && yy < h) { s += b[yy * w + x]; n++; } }
      a[y * w + x] = s / n;
    }
  }
  return a;
}
// Rain-map colours: greens for light to moderate rain, then yellow, orange and red for heavy downpours.
const GREEN = [[0.2, [176, 224, 150], 0.5], [0.5, [124, 200, 108], 0.66], [2, [62, 160, 76], 0.78], [5, [26, 116, 60], 0.85],
  [10, [238, 202, 60], 0.9], [20, [238, 138, 46], 0.92], [40, [210, 56, 56], 0.95]];
export const GREEN_LEGEND = [["0.2", "rgb(176,224,150)"], ["0.5", "rgb(124,200,108)"], ["2", "rgb(62,160,76)"], ["5", "rgb(26,116,60)"],
  ["10", "rgb(238,202,60)"], ["20", "rgb(238,138,46)"], ["40+ mm/h", "rgb(210,56,56)"]];
function greenRGBA(mm) {
  if (!(mm >= 0.12)) return null;
  let k = 0;
  for (let i = 0; i < GREEN.length; i++) if (mm >= GREEN[i][0]) k = i;
  const [, c, a] = GREEN[k];
  return [c[0], c[1], c[2], Math.round(255 * a * Math.min(1, (mm - 0.12) / 0.08))];   // soft outer edge
}
// mm grid (w×h) → coloured RGBA (W×H), sampling the grid bilinearly at grid position off + x·scale (pixel centres).
function paintRain(mm, w, h, W, H, off = 0, scale = 1) {
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const gx = Math.max(0, Math.min(w - 1, off + x * scale)), gy = Math.max(0, Math.min(h - 1, off + y * scale));
    const x0 = Math.min(w - 2, Math.floor(gx)), y0 = Math.min(h - 2, Math.floor(gy)), fx = gx - x0, fy = gy - y0;
    const v = (mm[y0 * w + x0] * (1 - fx) + mm[y0 * w + x0 + 1] * fx) * (1 - fy) + (mm[(y0 + 1) * w + x0] * (1 - fx) + mm[(y0 + 1) * w + x0 + 1] * fx) * fy;
    const c = greenRGBA(v);
    if (c) out.set(c, (y * W + x) * 4);
  }
  return out;
}
function registerRain() {
  ml.addProtocol("lwrain", async (params, abort) => {
    const [, time, bbox] = params.url.match(/^lwrain:\/\/([^/]+)\/(.+)$/);
    const [x0, y0, x1, y1] = bbox.split(",").map(Number);
    const px = Math.max(24, Math.min(256, Math.round((x1 - x0) / 1000 / 4)));   // ~1 pixel per satellite pixel
    const PAD = 24, m = ((x1 - x0) * PAD) / 256, pp = Math.round((px * (256 + 2 * PAD)) / 256);
    const r = await fetch(wms(RAIN_EUM, new Date(time), pp).replace("{bbox-epsg-3857}", [x0 - m, y0 - m, x1 + m, y1 + m].join(",")), { signal: abort.signal });
    if (!r.ok) throw new Error(`EUMETSAT ${r.status}`);
    const bmp = await createImageBitmap(await r.blob());
    const c = new OffscreenCanvas(pp, pp), ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;   // keep the colours exact for decoding
    ctx.drawImage(bmp, 0, 0, pp, pp);
    const mm = smooth(decodeRain(ctx.getImageData(0, 0, pp, pp).data, pp, pp), pp, pp);
    // exact pixel-centre mapping from the 256-px tile into the padded picture, so neighbouring tiles line up
    const sc = pp / (256 + 2 * PAD), out = new OffscreenCanvas(256, 256);
    out.getContext("2d").putImageData(new ImageData(paintRain(mm, pp, pp, 256, 256, (PAD + 0.5) * sc - 0.5, sc), 256, 256), 0, 0);
    return { data: await (await out.convertToBlob({ type: "image/png" })).arrayBuffer() };
  });
}
const rainLayer = time => addFrameLayer({ type: "raster", tiles: [`lwrain://${iso(time)}/{bbox-epsg-3857}`], tileSize: 256,
  attribution: "© EUMETSAT H SAF" }, 1);

// ---- "future" frames: next 12 h of model cloud and rain on a coarse grid, smoothed by the browser when scaled up.
const RAIN_STOPS = [[0.2, [168, 208, 255]], [1, [96, 160, 246]], [4, [72, 196, 160]], [10, [246, 206, 92]], [25, [246, 146, 80]], [50, [232, 92, 104]]];
export const RAIN_LEGEND = [["0.2", "rgb(168,208,255)"], ["1", "rgb(96,160,246)"], ["4", "rgb(72,196,160)"], ["10", "rgb(246,206,92)"], ["25", "rgb(246,146,80)"], ["50+ mm/h", "rgb(232,92,104)"]];
function rainColour(mm) {
  let c = null;
  for (const [v, rgb] of RAIN_STOPS) if (mm >= v) c = rgb;
  return c;
}

async function loadForecast() {
  if (fcCache && Date.now() - fcCache.at < 30 * 60e3) return fcCache;
  // Prefer the shared grid published every 3 hours (one small file for everyone, instead of ~200 calls per visitor).
  const snap = await snapshot("skygrid");
  if (snap) {
    fcCache = { at: Date.now(), lats: snap.lats, lons: snap.lons, times: snap.times.map(t => new Date(t)),
      P: (h, k) => snap.precip[h][k], C: (h, k) => snap.cloud[h][k] };
    return fcCache;
  }
  const G = FC_GRID, lats = [], lons = [];
  for (let la = G.lat0; la <= G.lat1 + 1e-9; la += G.step) lats.push(+la.toFixed(3));
  for (let lo = G.lon0; lo <= G.lon1 + 1e-9; lo += G.step) lons.push(+lo.toFixed(3));
  const pts = lats.flatMap(la => lons.map(lo => [la, lo]));
  const q = new URLSearchParams({ latitude: pts.map(p => p[0]).join(","), longitude: pts.map(p => p[1]).join(","),
    hourly: "precipitation,cloud_cover", forecast_hours: FC_HOURS + 1, timezone: "GMT" });
  const j = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: AbortSignal.timeout(25000) }).then(r => r.ok ? r.json() : Promise.reject(r.status));
  const arr = Array.isArray(j) ? j : [j];
  const times = arr[0].hourly.time.map(t => new Date(t + "Z"));
  fcCache = { at: Date.now(), lats, lons, times,
    P: (h, k) => arr[k].hourly.precipitation[h] ?? 0, C: (h, k) => arr[k].hourly.cloud_cover[h] ?? 0 };
  return fcCache;
}

// Forecast hour → picture. The model grid is coarse (0.4° ≈ 40 km) and covers only the area around the island, so its
// cloud cover can't look like a satellite picture; forecast hours show the model's rain only, interpolated smoothly,
// fading in from 0.2 mm/h, and softened so the 40 km grid doesn't show as square patches.
function forecastLayer(fc, h) {
  const gw = fc.lons.length, gh = fc.lats.length, K = 24, W = (gw - 1) * K + 1, H = (gh - 1) * K + 1;
  const val = (get, gx, gy) => {   // bilinear, with a smoothstep weight so cell borders don't show
    const x0 = Math.min(gw - 2, Math.floor(gx)), y0 = Math.min(gh - 2, Math.floor(gy));
    const sm = t => t * t * (3 - 2 * t), fx = sm(gx - x0), fy = sm(gy - y0), at = (x, y) => get(h, y * gw + x) ?? 0;
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  };
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d"), im = ctx.createImageData(W, H), d = im.data;
  const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const gx = x / K, gy = (H - 1 - y) / K;   // grid rows run south → north
    const mm = val(fc.P, gx, gy), o = (y * W + x) * 4;
    // soft edge: fades to nothing at every side of the model's area (the outer ~15% of each side)
    const sx = Math.min(x, W - 1 - x) / (W - 1), sy = Math.min(y, H - 1 - y) / (H - 1);
    const edge = (ramp(sx, 0.02, 0.16) * ramp(sy, 0.02, 0.16)) ** 0.8;
    if (edge <= 0) continue;
    if (view === "rain") {
      const g = greenRGBA(mm);
      if (g) { d[o] = g[0]; d[o + 1] = g[1]; d[o + 2] = g[2]; d[o + 3] = Math.round(g[3] * edge); }
      continue;
    }
    const rc = rainColour(Math.max(mm, 0.2));
    const a = mm >= 0.2 ? 0.25 + 0.65 * ramp(Math.log(mm), Math.log(0.2), Math.log(8)) : 0;
    if (a <= 0.004) continue;
    d[o] = rc[0]; d[o + 1] = rc[1]; d[o + 2] = rc[2]; d[o + 3] = Math.round(255 * a * edge);
  }
  ctx.putImageData(im, 0, 0);
  const soft = document.createElement("canvas"); soft.width = W; soft.height = H;
  const sg = soft.getContext("2d"); sg.filter = `blur(${Math.round(K * (view === "rain" ? 0.2 : 0.45))}px)`; sg.drawImage(c, 0, 0);
  const w = fc.lons[0], e = fc.lons.at(-1), so = fc.lats[0], n = fc.lats.at(-1);
  return addFrameLayer({ type: "image", url: soft.toDataURL(), coordinates: [[w, n], [e, n], [e, so], [w, so]] }, view === "rain" ? 0.85 : 0.9);
}

const fmtT = t => t.toLocaleString((window.LOC || "en-GB"), { timeZone: "Asia/Colombo", weekday: "short", hour: "2-digit", minute: "2-digit" });

function show(i) {
  idx = i;
  frames.forEach((f, j) => f.layers.forEach(l => map.setPaintProperty(l.id, "raster-opacity", j === i ? l.max : 0)));
  const f = frames[i];
  if (!f) return;
  const mins = Math.round((Date.now() - f.t) / 60e3);
  if (f.fc === "nc") {
    const m = -mins;
    ui.time.innerHTML = `<span class="tag nc">NOWCAST</span> <b>${fmtT(f.t)}</b> · ${m > 90 ? `in ${(m / 60).toFixed(1)} h` : m > 2 ? `in ${m} min` : m < -2 ? `${-m} min ago` : "now"}`;
  } else if (f.fc) {
    const h = Math.max(1, Math.round(-mins / 60));
    ui.time.innerHTML = `<span class="tag fc">FORECAST</span> <b>${fmtT(f.t)}</b> · in ${h} h`;
  } else {
    const latest = !frames[i + 1] || frames[i + 1].fc;
    const ago = mins < 90 ? `${mins} min ago` : `${(mins / 60).toFixed(1)} h ago`;
    ui.time.innerHTML = `${latest && mins < 90 ? '<span class="tag live">● LIVE</span> ' : ""}<b>${fmtT(f.t)}</b> Sri Lanka time · ${ago}`;
  }
  ui.slider.value = i;
  const nObs = frames.filter(x => !x.fc).length;
  ui.slider.style.setProperty("--now", nObs < frames.length ? `${(100 * (nObs - 0.5)) / Math.max(1, frames.length - 1)}%` : "200%");
}

function play(on) {
  clearTimeout(timer);
  timer = null;
  if (on) {
    const step = () => {
      const next = (idx + 1) % frames.length;
      show(next);
      // pause a moment on "now" and at the end of the loop, so the eye can catch up
      const nowFrame = frames[next] && !frames[next].fc && (!frames[next + 1] || frames[next + 1].fc);
      const pace = view === "rain" ? 700 : frames[next]?.fc ? 850 : 600;
      timer = setTimeout(step, nowFrame || next === frames.length - 1 ? 1600 : pace);
    };
    timer = setTimeout(step, 600);
  }
  ui.play.textContent = on ? "❚❚ Pause" : "▶ Play";
  ui.play.setAttribute("aria-pressed", on);
}

// ---- satellite nowcast: the latest pictures slid forward along the cloud motion of the last 30 minutes.
const NC = { lon0: 76.4, lon1: 85.2, lat0: 3.2, lat1: 12.6, W: 480, STEPS: 12, MIN: 15 };
const mx = lon => (lon * 20037508.34) / 180, my = lat => Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) * 6378137;
NC.H = Math.round((NC.W * (my(NC.lat1) - my(NC.lat0))) / (mx(NC.lon1) - mx(NC.lon0)));
NC.kmPerPx = ((NC.lon1 - NC.lon0) * 111.3 * Math.cos((7.9 * Math.PI) / 180)) / NC.W;   // ≈ 2 km

// A picture for a given layer and time never changes, so each is fetched once (the rain map, the nowcast and a
// rebuild all reuse it). Failed fetches are forgotten so they can be retried.
const grabCache = new Map();
function grab(layer, time) {
  const key = `${layer}|${iso(time)}`;
  if (!grabCache.has(key)) {
    if (grabCache.size > 80) grabCache.delete(grabCache.keys().next().value);
    grabCache.set(key, grabNow(layer, time).catch(e => { grabCache.delete(key); throw e; }));
  }
  return grabCache.get(key);
}
async function grabNow(layer, time) {
  const url = `${EUM}/wms?service=WMS&version=1.3.0&request=GetMap&layers=${layer}&styles=&format=image/png&transparent=true` +
    `&crs=EPSG:3857&bbox=${mx(NC.lon0)},${my(NC.lat0)},${mx(NC.lon1)},${my(NC.lat1)}&width=${NC.W}&height=${NC.H}&time=${iso(time)}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) });   // EUMETSAT sometimes takes ~40 s a picture
  if (!r.ok) throw new Error(`EUMETSAT ${r.status}`);
  const bmp = await createImageBitmap(await r.blob());
  const c = document.createElement("canvas"); c.width = NC.W; c.height = NC.H;
  const ctx = c.getContext("2d", { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0);
  return ctx.getImageData(0, 0, NC.W, NC.H).data;
}

// Same colouring as the live tiles: storm colours, grey clouds (white at alpha = brightness), or as delivered.
function paint(rgba, mode) {
  // Rain map: decoded and smoothed at the picture's size, coloured at double size so band edges come out smooth.
  const k = mode === "rain" ? 2 : 1, W = NC.W * k, H = NC.H * k;
  let d = new Uint8ClampedArray(rgba);
  if (mode === "rain") d = paintRain(smooth(decodeRain(rgba, NC.W, NC.H), NC.W, NC.H, 7), NC.W, NC.H, W, H, -0.25, 0.5);
  else if (mode !== "raw") for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    if (mode === "enh") { const o = d[i] * 4; d[i] = LUT[o]; d[i + 1] = LUT[o + 1]; d[i + 2] = LUT[o + 2]; d[i + 3] = LUT[o + 3]; }
    else { const v = d[i]; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = v; }
  }
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.putImageData(new ImageData(d, W, H), 0, 0);
  // fade the edges so the picture blends into the map instead of ending in a hard box
  g.globalCompositeOperation = "destination-in";
  for (const horiz of [true, false]) {
    const len = horiz ? W : H, gr = horiz ? g.createLinearGradient(0, 0, len, 0) : g.createLinearGradient(0, 0, 0, len);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.12, "rgba(0,0,0,1)"); gr.addColorStop(0.88, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  return c.toDataURL();
}

const imageLayer = (url, max) => addFrameLayer({ type: "image", url,
  coordinates: [[NC.lon0, NC.lat1], [NC.lon1, NC.lat1], [NC.lon1, NC.lat0], [NC.lon0, NC.lat0]] }, max);

async function buildNowcast(times) {
  if (times.length < 9 || rain === "imerg") return null;
  // Motion is measured over 60 minutes (4 frames) on a half-size copy: long enough for clouds to move several
  // pixels, coarse enough to ignore speckle. Then it is expressed back in full-size pixels.
  const t = i => times.at(i), per = 60 / NC.MIN, hw = NC.W >> 1, hh = NC.H >> 1;
  const ir = await Promise.all([-9, -5, -1].map(i => grab("msg_iodc:ir108", t(i))));
  const [g120, g60, g0] = ir.map(greyOf);
  const motion = (a, b) => scaleField(motionField(half(a, NC.W, NC.H), half(b, NC.W, NC.H), hw, hh, { block: 16, step: 8, search: 10 }), 2);
  const f = motion(g60, g0);
  // Live check: the same method run an hour ago (motion from −120 → −60 min, slid forward 60 min) vs what happened.
  const check = hindcastSkill(greyOf(advectRGBA(ir[1], NC.W, NC.H, motion(g120, g60), 1)), g60, g0);
  const B = BASES[base], specs = [];
  if (B) specs.push(B.colour ? { img: ir[2], mode: "enh", max: B.opacity } : B.pane === "clouds" ? { img: ir[2], mode: "ir", max: B.opacity }
    : { img: await grab(B.layer, t(-1)), mode: "raw", max: B.opacity });
  if (rain === "eum") specs.push({ img: await grab(RAIN_EUM, t(-1)), mode: "raw", max: 0.9 });
  if (rain === "green") specs.push({ img: await grab(RAIN_EUM, t(-1)), mode: "rain", max: 1 });
  const out = [];
  for (let k = 1; k <= NC.STEPS; k++) {
    const fade = 1 - (0.2 * k) / NC.STEPS;   // a little fainter further ahead (the NOWCAST label says it is a forecast); stronger fading looked like a second layer
    out.push({ t: new Date(+t(-1) + k * NC.MIN * 60e3), fc: "nc",
      layers: specs.map(sp => imageLayer(paint(advectRGBA(sp.img, NC.W, NC.H, f, k / per), sp.mode), sp.max * fade)) });
  }
  const speed = Math.hypot(...f.median) * NC.kmPerPx;   // px per 60 min → km/h
  const dir = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][
    Math.round(((Math.atan2(f.median[0], -f.median[1]) * 180) / Math.PI + 360) % 360 / 45) % 8];
  return { frames: out, check, speed, dir, until: out.at(-1).t };
}

// Every frame layer this page has added, so a newer load can sweep away anything an older one left behind.
const liveIds = new Set();
function dropLayer(id) { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); liveIds.delete(id); }
let buildGen = 0;
async function rebuild(keepPlaying = true) {
  // Only the newest load may add frames: an older one that is still downloading gives up at its next step.
  const gen = ++buildGen, stale = () => gen !== buildGen;
  play(false);
  [...liveIds].forEach(dropLayer);
  frames = [];
  ui.time.textContent = "Loading imagery…";
  let times = [];
  try {
    times = rain === "imerg" ? await imergTimes() : await eumTimes(BASES[base]?.layer || RAIN_EUM);
  } catch (e) {
    ui.time.textContent = "Couldn't reach the satellite service. Try again in a few minutes.";
  }
  if (stale()) return;
  lastObs = times.length ? +times.at(-1) : 0;
  // Rain map: one picture of the whole area per time step (no tiles, so no seams), decoded, smoothed and redrawn.
  let rainImgs = null, early = false;
  if (rain === "green" && times.length) {
    // EUMETSAT can take seconds per picture from Sri Lanka. Ask in order of need (the newest rain picture, then the
    // three cloud pictures the nowcast measures motion from, then the older rain pictures), and show the newest
    // picture as soon as it arrives instead of waiting for the whole three hours.
    const first = grab(RAIN_EUM, times.at(-1)).catch(() => null);
    if (nowcast && times.length >= 9) [-1, -5, -9].forEach(i => grab("msg_iodc:ir108", times.at(i)).catch(() => null));
    const all = times.map(t => grab(RAIN_EUM, t).catch(() => null));
    const img0 = await first;
    if (stale()) return;
    if (img0) {
      frames = [{ t: times.at(-1), fc: false, layers: [imageLayer(paint(img0, "rain"), 1)] }];
      ui.slider.max = 0; ui.slider.value = 0; show(0);
      ui.time.insertAdjacentHTML("beforeend", ` · <span class="muted">loading the last 3 hours…</span>`);
      early = true;
    }
    rainImgs = await Promise.all(all);
    if (stale()) return;
  }
  frames = times.map((t, i) => {
    const ls = [];
    const B = BASES[base];
    if (B) ls.push(B.colour ? irLayer("enh", t, B.opacity) : B.pane === "clouds" ? irLayer("ir", t, B.opacity) : eumLayer(B.layer, t, B.opacity));
    if (rain === "eum") ls.push(eumLayer(RAIN_EUM, t, 0.9));
    if (rain === "green" && rainImgs?.[i]) ls.push(imageLayer(paint(rainImgs[i], "rain"), 1));
    if (rain === "imerg") ls.push(imergLayer(t));
    return { t, fc: false, layers: ls };
  }).filter(f => f.layers.length || rain !== "green");
  ncInfo = null;
  if (nowcast && times.length) {
    if (!early) ui.time.textContent = "Measuring cloud motion…";
    try { const nc = await buildNowcast(times); if (stale()) return; ncInfo = nc; if (ncInfo) frames.push(...ncInfo.frames); }
    catch (e) { if (stale()) return; ncInfo = { error: true }; }
  }
  if (future) {
    try {
      const fc = await loadForecast();
      if (stale()) return;
      const after = ncInfo?.until ? +ncInfo.until + 30 * 60e3 : Date.now() + 20 * 60e3;   // the model takes over after the nowcast
      fc.times.forEach((t, h) => {
        if (t <= after || t > Date.now() + (FC_HOURS + 0.5) * 3600e3) return; // next 12 hours only
        frames.push({ t, fc: true, layers: [forecastLayer(fc, h)] });
      });
    } catch (e) { /* forecast frames are optional */ }
  }
  if (!frames.length) return;
  // Wait until every frame's pictures have downloaded, so the first loop doesn't flash empty frames.
  const ids = frames.flatMap(f => f.layers.map(l => l.id));
  const t0 = Date.now();
  await new Promise(res => {
    const tick = () => {
      if (stale()) return res();
      const done = ids.filter(id => map.getSource(id) && map.isSourceLoaded(id)).length;
      if (!early) ui.time.textContent = `Loading pictures… ${done} of ${ids.length}`;
      if (done >= ids.length || Date.now() - t0 > 15000) return res();
      setTimeout(tick, 300);
    };
    tick();
  });
  if (stale()) return;
  const keep = new Set(frames.flatMap(f => f.layers.map(l => l.id)));
  [...liveIds].filter(id => !keep.has(id)).forEach(dropLayer);   // anything an older, slower load added late
  ui.slider.max = frames.length - 1;
  drawTicks();
  ui.legend.innerHTML = legendHTML();
  // Each part in its own <span>: the parts vary independently, so they are translated one by one.
  const part = s => s ? `<span>${s}</span>` : "";
  ui.note.innerHTML = part(rain === "imerg"
    ? "Rain: NASA IMERG Early, a multi-satellite estimate calibrated with microwave sensors. More reliable than the 15-minute estimate, but published about 5 hours late, so these frames show the sky roughly 5–9 hours ago, not now."
    : rain === "green"
    ? "Rain: EUMETSAT H SAF satellite estimate every 15 minutes (infrared, adjusted with microwave passes), smoothed and drawn as a rain map. It's an estimate from space, not radar: light drizzle and small showers are often missed, and the edges of rain areas are approximate."
    : rain === "eum"
    ? "Rain: EUMETSAT H SAF satellite estimate (infrared, adjusted with microwave passes), every 15 minutes. It's an estimate from space, not radar. Light drizzle and small showers are often missed."
    : "");
  if (ncInfo?.frames) {
    const c = ncInfo.check;
    ui.note.innerHTML += (ui.note.innerHTML ? " " : "") + part(`<b>Nowcast (next ${NC.STEPS * NC.MIN / 60} hours):</b> the latest satellite picture slid forward along the clouds' motion over the last hour` +
      (ncInfo.speed > 3 ? ` (mostly towards the ${ncInfo.dir}, about ${Math.round(ncInfo.speed)} km/h)` : " (they've barely moved)") +
      `. It can't see storms forming or fading, so it's drawn fainter further ahead.`) + " " +
      part(c ? `<b>Checked just now:</b> the same method, run an hour ago, predicted “now” with ${c.skill >= 0 ? `${Math.round(100 * c.skill)}% less error than assuming nothing moves` : `${Math.round(-100 * c.skill)}% more error than assuming nothing moves, so treat it with care today`}.`
         : "Not enough cloud to check it against the last hour.");
  } else if (ncInfo?.error) ui.note.innerHTML += (ui.note.innerHTML ? " " : "") + part("The satellite nowcast couldn't be made just now: EUMETSAT's picture service is slow or busy. It tries again every 5 minutes.");
  else if (nowcast && rain === "imerg") ui.note.innerHTML += (ui.note.innerHTML ? " " : "") + part("No nowcast with NASA rain: its pictures are hours old.");
  if (future) ui.note.innerHTML += (ui.note.innerHTML ? " " : "") + part(`After ${ncInfo?.frames ? "the nowcast" : "“now”"}, the animation continues with a weather model's forecast rain for up to 12 hours (Open-Meteo, ~30 km grid). It shows rain only, because the model's cloud is too coarse to draw like a satellite picture, and it's less certain than the satellite frames before it.`);
  const nowIdx = frames.filter(f => !f.fc).length - 1;
  show(Math.max(0, nowIdx));
  if (keepPlaying) play(true);
}

function legendHTML() {
  const sw = (c, t) => `<span><i style="background:${c}"></i>${t}</span>`;
  let h = "";
  if (BASES[base]?.colour) h += `<div><b>Cloud tops</b> ${CLOUD_LEGEND.map(([t, c]) => sw(c, t)).join("")}</div>`;
  if (view === "rain") h += `<div><b>Rain</b> ${GREEN_LEGEND.map(([t, c]) => sw(c, t)).join("")}</div>`;
  else if (future) h += `<div><b>Forecast rain</b> ${RAIN_LEGEND.map(([t, c]) => sw(c, t)).join("")}</div>`;
  return h;
}

// Every 5 minutes, look for a newer satellite picture and add it without disturbing the viewer.
function startLive() {
  clearInterval(liveTimer);
  liveTimer = setInterval(async () => {
    if (document.hidden || location.hash.replace("#", "") !== "live" || rain === "imerg") return;
    try {
      const t = await eumTimes(BASES[base]?.layer || RAIN_EUM);
      if (+t.at(-1) > lastObs || (nowcast && ncInfo?.error)) {   // also retry a nowcast that failed
        const playing = !!timer, wasLatest = frames[idx] && !frames[idx].fc && (!frames[idx + 1] || frames[idx + 1].fc);
        await rebuild(playing);
        if (!playing && !wasLatest) show(Math.min(idx, frames.length - 1));
      } else if (frames[idx] && !frames[idx].fc) show(idx); // refresh the "x min ago" text
    } catch (e) { /* try again next time */ }
  }, 5 * 60e3);
}

let districts = null;
function districtData() {
  const f = state.forecast, byTown = Object.fromEntries((f?.towns || []).map(t => [t.key ?? t.town, t]));
  return { ...districts, features: districts.features.map(ft => {
    const key = ft.properties.key, r = byTown[key], name = state.meta.towns.find(t => t.key === key)?.name ?? key;
    return { ...ft, properties: { key, p: r ? r.p_rain : -1,
      tip: r ? `<b>${name}</b>: ${Math.round(100 * r.p_rain)}% chance of rain ${dayWord()}` : `<b>${name}</b>` } };
  }) };
}
function refreshDistricts() {
  if (!districts || !map.getSource("lw-dist")) return;
  map.getSource("lw-dist").setData(districtData());
  map.setPaintProperty("lw-dist-fill", "fill-opacity",
    tint ? ["case", ["<", ["get", "p"], 0], 0, ["*", 0.32, ["+", 0.1, ["*", 0.9, ["get", "p"]]]]] : 0);
}

// The map for the current view: the rain map follows the site's light/dark theme (light like a weather site's
// rain map); the satellite view is always dark, because white clouds need a dark background to show up.
// ---- "See it on the map" from the Weather tab's satellite line: a pin for the place and one soft ring showing the
// 25 km the card checks, so anyone can see whether the rain is inside it. Only when you arrive from the card.
let focus = null, focusMarker = null;
function ring(lat, lon, km, n = 72) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = (2 * Math.PI * i) / n;
    pts.push([lon + (km / (111.32 * Math.cos(lat * Math.PI / 180))) * Math.sin(a), lat + (km / 110.57) * Math.cos(a)]);
  }
  return pts;
}
function clearFocus() {
  focus = null; focusMarker?.remove(); focusMarker = null;
  for (const id of ["lw-focus-fill", "lw-focus-line"]) if (map?.getLayer(id)) map.removeLayer(id);
  if (map?.getSource("lw-focus")) map.removeSource("lw-focus");
}
function drawFocus() {
  if (!map || !focus || !map.getSource("lw-dist")) return;
  const { lat, lon, name } = focus, R = ring(lat, lon, 25);
  const data = { type: "Feature", geometry: { type: "Polygon", coordinates: [R] }, properties: {} };
  if (map.getSource("lw-focus")) map.getSource("lw-focus").setData(data);
  else {
    const dark = view === "sky";
    map.addSource("lw-focus", { type: "geojson", data });
    map.addLayer({ id: "lw-focus-fill", type: "fill", source: "lw-focus", paint: { "fill-color": dark ? "#ffffff" : "#1f6feb", "fill-opacity": 0.06 } });
    map.addLayer({ id: "lw-focus-line", type: "line", source: "lw-focus", paint: { "line-color": dark ? "#ffffff" : "#1f6feb", "line-opacity": 0.8,
      "line-width": 1.6, "line-dasharray": [2, 1.5] } });
  }
  focusMarker?.remove();
  const el = document.createElement("div");
  el.className = "lw-pin";
  el.innerHTML = `<span class="lw-pin-dot"></span><span class="lw-pin-label"><b>${name || "Your place"}</b><br><span>Dashed ring: the 25 km the Weather card checks</span>
    <button type="button" class="lw-pin-x" aria-label="Remove the pin">×</button></span>`;
  el.querySelector(".lw-pin-x").addEventListener("click", e => { e.stopPropagation(); clearFocus(); });
  focusMarker = new ml.Marker({ element: el, anchor: "center" }).setLngLat([lon, lat]).addTo(map);
  if (focus.fly) {
    focus.fly = false;
    const xs = R.map(p => p[0]), ys = R.map(p => p[1]);
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 40, maxZoom: 9.5, duration: 900 });
  }
}
// The Weather tab leaves the place in window.__lwFocus; it's picked up each time this tab opens.
function takeFocus() { const f = window.__lwFocus; if (f) { focus = { ...f, fly: true }; window.__lwFocus = null; } }

async function buildMap() {
  if (focusMarker) { focusMarker.remove(); focusMarker = null; }
  if (map) { [...liveIds].forEach(id => liveIds.delete(id)); map.remove(); map = null; }
  const el = document.getElementById("ls-map");
  el.classList.toggle("ls-rainview", view === "rain");
  map = await makeMap(ml, "ls-map", { bounds: [[78.2, 5.2], [83.2, 10.5]], minZoom: 4.5, maxZoom: 10, theme: view === "rain" ? "auto" : "dark",
    attribution: ["Districts: MapSVG (CC BY 4.0)", "Open-Meteo"] });
  // Listen for "load" straight away: waiting for the outlines first could miss it.
  const loaded = whenLoaded(map);
  if (!districts) districts = await fetch("assets/districts.geojson").then(r => r.json());
  await loaded;
  // Our layers go above the whole basemap (roads included); only the place names are moved back on top of them.
  map.addSource("lw-dist", { type: "geojson", data: districtData() });
  map.addLayer({ id: "lw-dist-fill", type: "fill", source: "lw-dist", paint: { "fill-color": cssVar("--series-1"), "fill-opacity": 0 } });
  const dark = el.classList.contains("lw-dark");
  map.addLayer({ id: "lw-dist-line", type: "line", source: "lw-dist", paint: { "line-color": dark ? "#ffffff" : "#3c4656",
    "line-opacity": dark ? 0.22 : 0.3, "line-width": 0.7 } });
  placeLabelsOnTop(map);
  // Over white cloud the basemap's soft grey names look smudged: crisp white with a firm dark outline instead.
  if (view === "sky") for (const l of map.getStyle().layers) if (l.type === "symbol" && !l.id.startsWith("lw-")) {
    map.setPaintProperty(l.id, "text-color", l.id === "countries" || l.id === "sea-names" ? "rgba(255,255,255,0.75)" : "#ffffff");
    map.setPaintProperty(l.id, "text-halo-color", "rgba(0,0,0,0.8)");
    map.setPaintProperty(l.id, "text-halo-width", 1.4);
    map.setPaintProperty(l.id, "text-halo-blur", 0);
  }
  tooltip(ml, map, "lw-dist-fill", f => f.properties.tip);
  refreshDistricts();
  if (focus) { focus.fly = true; drawFocus(); }
}

function setView(v) {
  view = v;
  document.querySelectorAll("#live .sky-only").forEach(e => (e.hidden = v === "rain"));
  // Rain map: last 3 hours + 3-hour nowcast, evenly spaced like a weather site's rain map; the 12-hour model is a tick away.
  const fut = document.getElementById("ls-future");
  future = v !== "rain"; if (fut) fut.checked = future;
  if (v === "rain") { base = "none"; rain = "green"; }
  else {
    rain = "none"; base = "ir";
    const sel = (id, val) => [...document.getElementById(id).children].forEach(b => b.setAttribute("aria-pressed", b.dataset.v === val));
    sel("ls-base", base); sel("ls-rain", rain);
  }
}

// Clock labels under the timeline: every hour (every 2 h when the run is long), placed by time between frames.
function drawTicks() {
  const box = document.getElementById("ls-ticks");
  if (!box) return;
  if (frames.length < 2) { box.innerHTML = ""; return; }
  const t0 = +frames[0].t, t1 = +frames.at(-1).t, step = (t1 - t0) / 3600e3 > 8 ? 2 : 1;
  const pos = t => {   // fractional frame index of time t, interpolating between frame times
    for (let i = 0; i < frames.length - 1; i++) { const a = +frames[i].t, b = +frames[i + 1].t; if (t >= a && t <= b) return i + (t - a) / Math.max(1, b - a); }
    return null;
  };
  const lab = t => new Date(t).toLocaleTimeString("en-GB", { timeZone: "Asia/Colombo", hour: "numeric", hour12: true }).replace(" ", "").toLowerCase();
  const SL = 5.5 * 3600e3;   // Sri Lanka is UTC+5:30 all year: put ticks on its whole hours, not UTC's
  let h = "", lastPos = -1, first = Math.ceil((t0 + SL) / 3600e3) * 3600e3 - SL;
  for (let t = first; t <= t1; t += 3600e3) {
    const local = +new Date(t).toLocaleString("en-GB", { timeZone: "Asia/Colombo", hour: "numeric", hour12: false });
    if (local % step) continue;
    const i = pos(t); if (i == null) continue;
    const pc = (100 * i) / (frames.length - 1);
    if (lastPos >= 0 && pc - lastPos < 9) continue;   // no crowding where hourly model frames follow 15-minute ones
    h += `<span style="left:${pc}%">${lab(t)}</span>`; lastPos = pc;
  }
  box.innerHTML = h;
}

export async function renderLiveSky(appState) {
  state = appState;
  takeFocus();
  const lbl = document.getElementById("ls-tint-label"); if (lbl) { lbl.textContent = ` Shade districts by the rain forecast for ${dayWord()}`; lbl.style.visibility = ""; }
  if (built) { if (map?.getSource?.("lw-dist")) { map.resize(); refreshDistricts(); if (focus?.fly) drawFocus(); } return; }   // still building: nothing to refresh yet
  built = true;
  ml = await loadMapLibre();
  registerIR();
  registerRain();
  ui = { time: document.getElementById("ls-time"), slider: document.getElementById("ls-slider"), play: document.getElementById("ls-play"),
         note: document.getElementById("ls-note"), legend: document.getElementById("ls-legend") };
  setView(view);
  await buildMap();

  const seg = (id, val, set) => document.getElementById(id).addEventListener("click", e => {
    const v = e.target.dataset.v; if (!v) return;
    set(v);
    [...document.getElementById(id).children].forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v));
  });
  seg("ls-view", view, async v => { if (v === view) return; setView(v); play(false); await buildMap(); rebuild(); });
  seg("ls-base", base, v => { base = v; rebuild(); });
  seg("ls-rain", rain, v => { rain = v; rebuild(); });
  document.getElementById("ls-tint").addEventListener("change", e => { tint = e.target.checked; refreshDistricts(); });
  document.getElementById("ls-future").addEventListener("change", e => { future = e.target.checked; rebuild(); });
  document.getElementById("ls-nowcast")?.addEventListener("change", e => { nowcast = e.target.checked; rebuild(); });
  ui.slider.addEventListener("input", () => { play(false); show(+ui.slider.value); });
  ui.play.addEventListener("click", () => play(!timer));
  await rebuild();
  startLive();
}
