// Shared map setup for the Live sky, Rivers and Earthquakes tabs.
// MapLibre GL draws vector basemaps on the graphics card, so roads, coasts and labels stay sharp at every zoom
// (the old raster basemap only had detail up to zoom 8 and was stretched beyond that).
// Basemap: OpenFreeMap (free public instance, no key, no cookies), OpenMapTiles schema, © OpenStreetMap contributors.
// Our own layers and sources all have ids starting "lw-" so they survive a light/dark basemap switch.

const STYLE = dark => `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`;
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
export function makeMap(ml, container, { bounds, minZoom = 3, maxZoom = 11, maxBounds, attribution = [], theme = "auto" }) {
  const dark = theme === "dark" || isDark();
  const map = new ml.Map({
    container, style: STYLE(dark), bounds, fitBoundsOptions: { padding: 6 }, minZoom, maxZoom, maxBounds,
    attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false,
    // The scroll wheel scrolls the page, not the map: zoom with the +/− buttons, a double-click or a pinch.
    scrollZoom: false, cooperativeGestures: false,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new ml.NavigationControl({ showCompass: false }), "top-left");
  map.addControl(new ml.AttributionControl({ compact: true, customAttribution: attribution }), "bottom-right");
  // Start the credits collapsed to the small "i" button (MapLibre opens them on first load).
  const collapse = () => { const a = map.getContainer().querySelector(".maplibregl-ctrl-attrib");
    if (a) { a.classList.remove("maplibregl-compact-show"); a.removeAttribute("open"); } };
  map.once("load", collapse); map.once("idle", collapse);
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
    map.setStyle(STYLE(d), {
      transformStyle: (prev, next) => !prev ? next : ({
        ...next,
        sources: { ...next.sources, ...Object.fromEntries(Object.entries(prev.sources).filter(([k]) => k.startsWith("lw-"))) },
        layers: [...next.layers, ...prev.layers.filter(l => l.id.startsWith("lw-"))],
      }),
    });
  };
  new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", apply);
}

export const whenLoaded = map => new Promise(res => (map.loaded() && map.isStyleLoaded() ? res() : map.once("load", res)));

// Put the basemap's place names (cities, towns, countries) back on top of our layers, so they stay readable.
// Roads, railways and other labels stay underneath.
export function placeLabelsOnTop(map) {
  for (const l of map.getStyle().layers) if (l.type === "symbol" && /place/.test(l["source-layer"] || l.id)) map.moveLayer(l.id);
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
