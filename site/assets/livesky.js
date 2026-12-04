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
let map, ml, state, ui = {}, frames = [], idx = 0, timer = null, base = "ir", rain = "none", tint = false, future = true, nowcast = true, built = false;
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
  map.addLayer({ id, type: "raster", source: id, paint: { "raster-opacity": 0, "raster-fade-duration": 0 } }, "lw-dist-fill");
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
    const rc = rainColour(Math.max(mm, 0.2));
    const a = mm >= 0.2 ? 0.25 + 0.65 * ramp(Math.log(mm), Math.log(0.2), Math.log(8)) : 0;
    if (a <= 0.004 || edge <= 0) continue;
    d[o] = rc[0]; d[o + 1] = rc[1]; d[o + 2] = rc[2]; d[o + 3] = Math.round(255 * a * edge);
  }
  ctx.putImageData(im, 0, 0);
  const soft = document.createElement("canvas"); soft.width = W; soft.height = H;
  const sg = soft.getContext("2d"); sg.filter = `blur(${Math.round(K * 0.45)}px)`; sg.drawImage(c, 0, 0);
  const w = fc.lons[0], e = fc.lons.at(-1), so = fc.lats[0], n = fc.lats.at(-1);
  return addFrameLayer({ type: "image", url: soft.toDataURL(), coordinates: [[w, n], [e, n], [e, so], [w, so]] }, 0.9);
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
      timer = setTimeout(step, nowFrame || next === frames.length - 1 ? 1600 : frames[next]?.fc ? 850 : 600);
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

async function grab(layer, time) {
  const url = `${EUM}/wms?service=WMS&version=1.3.0&request=GetMap&layers=${layer}&styles=&format=image/png&transparent=true` +
    `&crs=EPSG:3857&bbox=${mx(NC.lon0)},${my(NC.lat0)},${mx(NC.lon1)},${my(NC.lat1)}&width=${NC.W}&height=${NC.H}&time=${iso(time)}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`EUMETSAT ${r.status}`);
  const bmp = await createImageBitmap(await r.blob());
  const c = document.createElement("canvas"); c.width = NC.W; c.height = NC.H;
  const ctx = c.getContext("2d", { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0);
  return ctx.getImageData(0, 0, NC.W, NC.H).data;
}

// Same colouring as the live tiles: storm colours, grey clouds (white at alpha = brightness), or as delivered.
function paint(rgba, mode) {
  const d = new Uint8ClampedArray(rgba);
  if (mode !== "raw") for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    if (mode === "enh") { const o = d[i] * 4; d[i] = LUT[o]; d[i + 1] = LUT[o + 1]; d[i + 2] = LUT[o + 2]; d[i + 3] = LUT[o + 3]; }
    else { const v = d[i]; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = v; }
  }
  const c = document.createElement("canvas"); c.width = NC.W; c.height = NC.H;
  const g = c.getContext("2d");
  g.putImageData(new ImageData(d, NC.W, NC.H), 0, 0);
  // fade the edges so the nowcast blends into the map instead of ending in a hard box
  g.globalCompositeOperation = "destination-in";
  for (const horiz of [true, false]) {
    const len = horiz ? NC.W : NC.H, gr = horiz ? g.createLinearGradient(0, 0, len, 0) : g.createLinearGradient(0, 0, 0, len);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.12, "rgba(0,0,0,1)"); gr.addColorStop(0.88, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, NC.W, NC.H);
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
  const out = [];
  for (let k = 1; k <= NC.STEPS; k++) {
    const fade = 1 - (0.45 * k) / NC.STEPS;   // less certain further ahead: drawn fainter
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
  frames = times.map(t => {
    const ls = [];
    const B = BASES[base];
    if (B) ls.push(B.colour ? irLayer("enh", t, B.opacity) : B.pane === "clouds" ? irLayer("ir", t, B.opacity) : eumLayer(B.layer, t, B.opacity));
    if (rain === "eum") ls.push(eumLayer(RAIN_EUM, t, 0.9));
    if (rain === "imerg") ls.push(imergLayer(t));
    return { t, fc: false, layers: ls };
  });
  ncInfo = null;
  if (nowcast && times.length) {
    ui.time.textContent = "Measuring cloud motion…";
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
      ui.time.textContent = `Loading pictures… ${done} of ${ids.length}`;
      if (done >= ids.length || Date.now() - t0 > 15000) return res();
      setTimeout(tick, 300);
    };
    tick();
  });
  if (stale()) return;
  const keep = new Set(frames.flatMap(f => f.layers.map(l => l.id)));
  [...liveIds].filter(id => !keep.has(id)).forEach(dropLayer);   // anything an older, slower load added late
  ui.slider.max = frames.length - 1;
  ui.legend.innerHTML = legendHTML();
  ui.note.innerHTML = rain === "imerg"
    ? "Rain: NASA IMERG Early, a multi-satellite estimate calibrated with microwave sensors. More reliable than the 15-minute estimate, but published about 5 hours late, so these frames show the sky roughly 5–9 hours ago, not now."
    : rain === "eum"
    ? "Rain: EUMETSAT H SAF satellite estimate (infrared, adjusted with microwave passes), every 15 minutes. It's an estimate from space, not radar. Light drizzle and small showers are often missed."
    : "";
  if (ncInfo?.frames) {
    const c = ncInfo.check;
    ui.note.innerHTML += (ui.note.innerHTML ? " " : "") + `<b>Nowcast (next ${NC.STEPS * NC.MIN / 60} hours):</b> the latest satellite picture slid forward along the clouds' motion over the last hour` +
      (ncInfo.speed > 3 ? ` (mostly towards the ${ncInfo.dir}, about ${Math.round(ncInfo.speed)} km/h)` : " (they've barely moved)") +
      `. It can't see storms forming or fading, so it's drawn fainter further ahead. ` +
      (c ? `<b>Checked just now:</b> the same method, run an hour ago, predicted “now” with ${c.skill >= 0 ? `${Math.round(100 * c.skill)}% less error than assuming nothing moves` : `${Math.round(-100 * c.skill)}% more error than assuming nothing moves, so treat it with care today`}.`
         : "Not enough cloud to check it against the last hour.");
  } else if (ncInfo?.error) ui.note.innerHTML += (ui.note.innerHTML ? " " : "") + "The satellite nowcast couldn't be made just now.";
  else if (nowcast && rain === "imerg") ui.note.innerHTML += (ui.note.innerHTML ? " " : "") + "No nowcast with NASA rain: its pictures are hours old.";
  if (future) ui.note.innerHTML += (ui.note.innerHTML ? " " : "") + `After ${ncInfo?.frames ? "the nowcast" : "“now”"}, the animation continues with a weather model's forecast rain for up to 12 hours (Open-Meteo, ~30 km grid). It shows rain only, because the model's cloud is too coarse to draw like a satellite picture, and it's less certain than the satellite frames before it.`;
  const nowIdx = frames.filter(f => !f.fc).length - 1;
  show(Math.max(0, nowIdx));
  if (keepPlaying) play(true);
}

function legendHTML() {
  const sw = (c, t) => `<span><i style="background:${c}"></i>${t}</span>`;
  let h = "";
  if (BASES[base]?.colour) h += `<div><b>Cloud tops</b> ${CLOUD_LEGEND.map(([t, c]) => sw(c, t)).join("")}</div>`;
  if (future) h += `<div><b>Forecast rain</b> ${RAIN_LEGEND.map(([t, c]) => sw(c, t)).join("")}</div>`;
  return h;
}

// Every 5 minutes, look for a newer satellite picture and add it without disturbing the viewer.
function startLive() {
  clearInterval(liveTimer);
  liveTimer = setInterval(async () => {
    if (document.hidden || location.hash.replace("#", "") !== "live" || rain === "imerg") return;
    try {
      const t = await eumTimes(BASES[base]?.layer || RAIN_EUM);
      if (+t.at(-1) > lastObs) {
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

export async function renderLiveSky(appState) {
  state = appState;
  const lbl = document.getElementById("ls-tint-label"); if (lbl) lbl.textContent = ` Shade districts by the rain forecast for ${dayWord()}`;
  if (built) { if (map?.getSource?.("lw-dist")) { map.resize(); refreshDistricts(); } return; }   // still building: nothing to refresh yet
  built = true;
  ml = await loadMapLibre();
  registerIR();
  ui = { time: document.getElementById("ls-time"), slider: document.getElementById("ls-slider"), play: document.getElementById("ls-play"),
         note: document.getElementById("ls-note"), legend: document.getElementById("ls-legend") };
  // Always the dark basemap here: white clouds and coloured rain need a dark background to show up.
  map = await makeMap(ml, "ls-map", { bounds: [[78.2, 5.2], [83.2, 10.5]], minZoom: 4.5, maxZoom: 10, theme: "dark",
    attribution: ["Districts: MapSVG (CC BY 4.0)", "Open-Meteo"] });
  [districts] = await Promise.all([fetch("assets/districts.geojson").then(r => r.json()), whenLoaded(map)]);
  // Our layers go above the whole basemap (roads included); only the place names are moved back on top of them.
  map.addSource("lw-dist", { type: "geojson", data: districtData() });
  map.addLayer({ id: "lw-dist-fill", type: "fill", source: "lw-dist", paint: { "fill-color": cssVar("--series-1"), "fill-opacity": 0 } });
  map.addLayer({ id: "lw-dist-line", type: "line", source: "lw-dist", paint: { "line-color": "#ffffff", "line-opacity": 0.22, "line-width": 0.7 } });
  placeLabelsOnTop(map);
  // Over white cloud the basemap's soft grey names look smudged: crisp white with a firm dark outline instead.
  for (const l of map.getStyle().layers) if (l.type === "symbol" && !l.id.startsWith("lw-")) {
    map.setPaintProperty(l.id, "text-color", l.id === "countries" || l.id === "sea-names" ? "rgba(255,255,255,0.75)" : "#ffffff");
    map.setPaintProperty(l.id, "text-halo-color", "rgba(0,0,0,0.8)");
    map.setPaintProperty(l.id, "text-halo-width", 1.4);
    map.setPaintProperty(l.id, "text-halo-blur", 0);
  }
  tooltip(ml, map, "lw-dist-fill", f => f.properties.tip);
  refreshDistricts();

  const seg = (id, val, set) => document.getElementById(id).addEventListener("click", e => {
    const v = e.target.dataset.v; if (!v) return;
    set(v);
    [...document.getElementById(id).children].forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v));
  });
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
