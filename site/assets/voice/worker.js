// The speech engine's worker: tinyasr (c) its authors, Apache License 2.0, https://github.com/dkaraush/tinyasr
// Taken from that project's web/index.html and shortened by Sri Lanka Weather Lab: one thread, one language at a time.
let MEM, x = null;
const mem = () => new Uint8Array(MEM.buffer);
function str(p) { if (!p) return null; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); }
const models = {};
let S = 0, vad = null;
function put(b) { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; }
function free([p, n]) { x.tinyasr_dealloc(p, n); }
function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try { return f(p); } finally { x.tinyasr_dealloc(p, a.length * 4); }
}
function load(lang, buf) {
  if (models[lang]) return;
  const a = put(new Uint8Array(buf)), v = put(vad), err = x.tinyasr_alloc(256);
  mem()[err] = 0;
  const m = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
  free(a); free(v);
  const e = str(err); x.tinyasr_dealloc(err, 256);
  if (!m) throw new Error(e || "could not load the voice pack");
  models[lang] = m;
}
function start(lang) {
  if (S) { x.tinyasr_session_free(S); S = 0; }
  const l = put(new TextEncoder().encode(lang + "\0")), err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  S = x.tinyasr_session_new(models[lang], l[0], x.tinyasr_clock(), 1, 0, err, 512);
  const e = str(err); free(l); x.tinyasr_dealloc(err, 512);
  if (!S) throw new Error(e || "could not start listening");
}
onmessage = async ({ data: m }) => {
  try {
    if (m.type === "init") {
      vad = new Uint8Array(m.vad);
      x = new WebAssembly.Instance(new WebAssembly.Module(m.wasm), { env: { now: () => performance.now() / 1000 } }).exports;
      MEM = x.memory;
      postMessage({ type: "ready" });
    } else if (m.type === "model") { load(m.lang, m.buf); postMessage({ type: "loaded", lang: m.lang }); }
    else if (m.type === "start") start(m.lang);
    else if (m.type === "audio") { if (S) postMessage({ type: "events", ev: JSON.parse(str(withPcm(m.x, p => x.tinyasr_session_push(S, p, m.x.length)))) }); }
    else if (m.type === "stop") {
      if (S) { postMessage({ type: "events", ev: JSON.parse(str(x.tinyasr_session_finish(S))) }); x.tinyasr_session_free(S); S = 0; }
      postMessage({ type: "stopped" });
    }
  } catch (err) { S = 0; postMessage({ type: "error", text: String(err && err.message || err) }); }
};
