// Shared map setup for the Live sky, Rivers and Earthquakes tabs.
// MapLibre GL draws vector basemaps on the graphics card, so roads, coasts and labels stay sharp at every zoom
// (the old raster basemap only had detail up to zoom 8 and was stretched beyond that).
// Basemap: OpenFreeMap (free public instance, no key, no cookies), OpenMapTiles schema, © OpenStreetMap contributors.
// Our own layers and sources all have ids starting "lw-" so they survive a light/dark basemap switch.

// ---- Our own basemap style: calm land and sea, soft hill shading, a light coastline and only the place
// names that matter, in English. Built in code so light and dark share one design.
// Tiles: OpenFreeMap (OpenMapTiles schema). Relief: Mapzen/AWS Terrain Tiles (terrarium, open data).
const OFM = "https://tiles.openfreemap.org/styles/positron";   // read once for the current tile and font URLs
let ofm = null;
async function ofmSources() {
  if (!ofm) ofm = fetch(OFM).then(r => r.json()).then(s => ({ url: s.sources.openmaptiles.url, glyphs: s.glyphs }))
    .catch(() => ({ url: "https://tiles.openfreemap.org/planet", glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf" }));
  return ofm;
}
const PAL = {
  light: { land: "#f3f5f2", water: "#b5d6f2", wood: "#e2ecdf", park: "#e0ebda", coast: "#94bde0", border: "#b3bccb",
           road: "#ffffff", roadCase: "#dfe5ee", text: "#23324a", textSoft: "#7d8aa0", halo: "rgba(243,245,242,0.9)",
           shadow: "#5f5a52", highlight: "#ffffff", shade: 0.22 },
  dark:  { land: "#1b2a42", water: "#0c1628", wood: "#1c2d40", park: "#1c2d40", coast: "#3a5c86", border: "#4d6a92",
           road: "#2a3d5c", roadCase: "#1b2a42", text: "#e3ecf8", textSoft: "#93a6c4", halo: "rgba(17,30,52,0.85)",
           shadow: "#050b16", highlight: "#3d5680", shade: 0.35 },
};
const NAME = ["coalesce", ["get", "name_en"], ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];
async function STYLE(dark) {
  const { url, glyphs } = await ofmSources(), c = dark ? PAL.dark : PAL.light;
  const label = (id, filter, minzoom, maxzoom, size, color, extra = {}) => ({ id, type: "symbol", source: "omt", "source-layer": "place",
    minzoom, maxzoom, filter, layout: { "text-field": NAME, "text-font": ["Noto Sans Regular"], "text-size": size, "text-max-width": 8, ...extra.layout },
    paint: { "text-color": color, "text-halo-color": c.halo, "text-halo-width": 1, "text-halo-blur": 0.5, ...extra.paint } });
  return {
    version: 8, glyphs,
    sources: {
      omt: { type: "vector", url },
      relief: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
                tileSize: 256, maxzoom: 12, encoding: "terrarium", attribution: "Relief: Mapzen" },
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": c.land } },
      { id: "wood", type: "fill", source: "omt", "source-layer": "landcover", filter: ["in", ["get", "class"], ["literal", ["wood", "forest"]]],
        paint: { "fill-color": c.wood, "fill-opacity": 0.8 } },
      { id: "park", type: "fill", source: "omt", "source-layer": "park", paint: { "fill-color": c.park, "fill-opacity": 0.6 } },
      { id: "relief", type: "hillshade", source: "relief", paint: { "hillshade-exaggeration": c.shade,
        "hillshade-shadow-color": c.shadow, "hillshade-highlight-color": c.highlight, "hillshade-accent-color": c.shadow } },
      { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": c.water } },
      { id: "coast", type: "line", source: "omt", "source-layer": "water", paint: { "line-color": c.coast, "line-width": 0.6, "line-opacity": 0.8 } },
      { id: "rivers", type: "line", source: "omt", "source-layer": "waterway", minzoom: 8, filter: ["==", ["get", "class"], "river"],
        paint: { "line-color": c.water, "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.6, 12, 1.6] } },
      { id: "roads", type: "line", source: "omt", "source-layer": "transportation", minzoom: 7,
        filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]],
        paint: { "line-color": c.road, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.4, 12, 2], "line-opacity": 0.9 } },
      { id: "border", type: "line", source: "omt", "source-layer": "boundary", filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]],
        paint: { "line-color": c.border, "line-width": 0.8 } },
      { id: "sea-names", type: "symbol", source: "omt", "source-layer": "water_name", maxzoom: 8,
        filter: ["in", ["get", "class"], ["literal", ["ocean", "sea", "bay"]]],
        layout: { "text-field": NAME, "text-font": ["Noto Sans Italic"], "text-size": 11, "text-letter-spacing": 0.15, "text-max-width": 6 },
        paint: { "text-color": c.textSoft, "text-halo-color": c.halo, "text-halo-width": 0.5 } },
      label("countries", ["==", ["get", "class"], "country"], 2, 7, ["interpolate", ["linear"], ["zoom"], 3, 10, 6, 13], c.textSoft,
        { layout: { "text-transform": "uppercase", "text-letter-spacing": 0.12 } }),
      label("cities", ["==", ["get", "class"], "city"], 5, 22, ["interpolate", ["linear"], ["zoom"], 5, 11, 10, 15], c.text),
      label("towns", ["==", ["get", "class"], "town"], 8, 22, ["interpolate", ["linear"], ["zoom"], 8, 10.5, 12, 13], c.text),
    ],
  };
}
let loading = null;

export function loadMapLibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (!loading) {
    loading = new Promise((res, rej) => {
      const css = document.createElement("link");
      css.rel = "stylesheet"; css.href = "assets/vendor/maplibre/maplibre-gl.css";
      document.head.appendChild(css);
      const s = document.createElement("script");
      s.src = "assets/vendor/maplibre/maplibre-gl.js";
      s.onload = () => res(window.maplibregl); s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  return loading;
}

export const isDark = () => document.documentElement.dataset.theme
  ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;

// bounds: [[west, south], [east, north]]. theme: "auto" follows the site's light/dark switch; "dark" always dark.
export async function makeMap(ml, container, { bounds, minZoom = 3, maxZoom = 11, maxBounds, attribution = [], theme = "auto" }) {
  const dark = theme === "dark" || isDark();
  const el = typeof container === "string" ? document.getElementById(container) : container;
  el.classList.add("lw-map"); el.classList.toggle("lw-dark", dark);
  const map = new ml.Map({
    container, style: await STYLE(dark), bounds, fitBoundsOptions: { padding: 6 }, minZoom, maxZoom, maxBounds,
    attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false,
    // The scroll wheel scrolls the page, not the map: zoom with the +/− buttons, a double-click or a pinch.
    scrollZoom: false, cooperativeGestures: false,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
  // Credits as one line of small, quiet text in the corner (no box, no button).
  map.addControl(new ml.AttributionControl({ compact: false, customAttribution: attribution }), "bottom-right");
  // Keep the canvas sized to its box (tabs start hidden, panels resize).
  new ResizeObserver(() => map.resize()).observe(typeof container === "string" ? document.getElementById(container) : container);
  if (theme === "auto") followTheme(map);
  return map;
}

// Swap the basemap when the site switches light/dark, carrying our "lw-" sources and layers across.
function followTheme(map) {
  let cur = isDark();
  const apply = () => {
    const d = isDark();
    if (d === cur) return;
    cur = d;
    map.getContainer().classList.toggle("lw-dark", d);
    STYLE(d).then(st => map.setStyle(st, {
      transformStyle: (prev, next) => !prev ? next : ({
        ...next,
        sources: { ...next.sources, ...Object.fromEntries(Object.entries(prev.sources).filter(([k]) => k.startsWith("lw-"))) },
        layers: [...next.layers, ...prev.layers.filter(l => l.id.startsWith("lw-"))],
      }),
    }));
  };
  new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", apply);
}

export const whenLoaded = map => new Promise(res => (map.loaded() && map.isStyleLoaded() ? res() : map.once("load", res)));

// Put the basemap's place names (cities, towns, countries) back on top of our layers, so they stay readable.
// Roads, railways and other labels stay underneath.
export function placeLabelsOnTop(map) {
  for (const l of map.getStyle().layers) if (l.type === "symbol" && !l.id.startsWith("lw-")) map.moveLayer(l.id);
}

// Hover (and tap) tooltip for a layer. html(feature) returns the tooltip's HTML.
export function tooltip(ml, map, layerId, html, { onClick } = {}) {
  const pop = new ml.Popup({ closeButton: false, closeOnClick: false, offset: 10, className: "lw-tip", maxWidth: "300px" });
  map.on("mousemove", layerId, e => {
    map.getCanvas().style.cursor = onClick ? "pointer" : "";
    pop.setLngLat(e.lngLat).setHTML(html(e.features[0])).addTo(map);
  });
  map.on("mouseleave", layerId, () => { map.getCanvas().style.cursor = ""; pop.remove(); });
  map.on("click", layerId, e => {
    if (onClick) onClick(e.features[0]);
    else pop.setLngLat(e.lngLat).setHTML(html(e.features[0])).addTo(map);  // touch screens have no hover
  });
  return pop;
}

export const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
// "var(--x)" → the colour it currently resolves to (MapLibre needs real colours, not CSS variables).
export const resolveColour = v => (v.startsWith("var(") ? cssVar(v.slice(4, -1)) : v);
