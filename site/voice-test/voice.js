import { buildIndex, match } from "../assets/voice/match.js?4";
const $ = id => document.getElementById(id);
// The voice packs: tinyasr's own files at one fixed version, checked after download so nobody can swap them.
const FROM = window.PACKS || "https://raw.githubusercontent.com/dkaraush/tinyasr/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/models/";
const PACK = {
  si: { file: "gu-bn-pa-si-or-as.tzf.gz", size: 38290793, sha: "5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d", name: "Sinhala" },
  ta: { file: "ta-te-kn-ml.tzf.gz", size: 38749394, sha: "650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853", name: "Tamil" },
};
const A = "../assets/voice/", STORE = "lw-voice-1", mb = b => (b / 1e6).toFixed(0);
let lang = "si", worker, index = null, booted = false, busy = false, rec = null, waiting = {};
const loaded = {}, saved = {};
const say = t => { $("st").textContent = t; };

const bytes = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.arrayBuffer(); };
const unzip = async b => { const h = new Uint8Array(b, 0, 2); return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : b; };

function paint() {
  const go = $("go");
  document.querySelectorAll("[data-l]").forEach(b => { b.setAttribute("aria-pressed", b.dataset.l === lang); b.disabled = busy || !!rec; });
  go.classList.toggle("on", !!rec);
  go.disabled = !booted || (busy && !rec);
  go.textContent = !booted ? "Getting ready…" : rec ? "Listening… tap to stop" : loaded[lang] ? "🎤 Tap and speak"
    : busy ? "Please wait…" : saved[lang] ? "Open the voice pack" : `Download the ${PACK[lang].name} pack (${mb(PACK[lang].size)} MB)`;
}
const hint = () => say(loaded[lang] ? "Ready. Say one place name." : saved[lang] ? "Already on this phone, no download needed." : "Only once, if your browser keeps it. Wi-Fi is better.");

async function boot() {
  const pick = async () => { for (const f of ["tinyasr-relaxed.wasm", "tinyasr.wasm"]) { const b = await bytes(A + f).catch(() => null); if (b && WebAssembly.validate(b)) return b; } throw new Error("this browser is too old for voice search"); };
  const [wasm, vad, gaz] = await Promise.all([pick(), bytes(A + "silero_vad.onnx.gz").then(unzip), fetch("../data/gazetteer.json", { cache: "no-cache" }).then(r => r.json())]);
  index = buildIndex(gaz.rows);
  try { const c = await caches.open(STORE); for (const l in PACK) saved[l] = !!(await c.match(PACK[l].sha)); } catch { /* storage off */ }
  worker = new Worker(A + "worker.js");
  worker.onmessage = onWorker;
  worker.onerror = () => fail("The speech engine could not start on this browser.");
  await new Promise((ok, no) => { waiting = { ready: ok, error: no }; worker.postMessage({ type: "init", wasm, vad }, [wasm, vad]); });
  booted = true; paint(); hint();
}
function fail(t) { if (rec) closeMic(); busy = false; paint(); say(t); }

async function getPack(l) {
  const P = PACK[l];
  let buf = null, cache = null;
  try { cache = await caches.open(STORE); buf = await (await cache.match(P.sha))?.arrayBuffer(); } catch { /* storage off */ }
  if (!buf) {
    const r = await fetch(FROM + P.file);
    if (!r.ok) throw new Error("The download did not work (" + r.status + "). Try again in a few minutes.");
    $("st").innerHTML = `<span></span><progress max="${P.size}" value="0"></progress>`;
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length;
      $("st").firstChild.textContent = `Downloading: ${mb(got)} of ${mb(P.size)} MB`; $("st").lastChild.value = got; }
    buf = await new Blob(parts).arrayBuffer();
    const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map(b => b.toString(16).padStart(2, "0")).join("");
    if (sum !== P.sha) throw new Error("The download was damaged. Please try again.");
    try { await cache?.put(P.sha, new Response(buf.slice(0))); saved[l] = true; } catch { /* no room: it downloads again next time */ }
  }
  say("Opening the voice pack…");
  const raw = await unzip(buf);
  await new Promise((ok, no) => { waiting = { loaded: ok, error: no }; worker.postMessage({ type: "model", lang: l, buf: raw }, [raw]); });
  loaded[l] = true;
}

// ---- listening ----
async function openMic(plain, push) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: plain ? true : { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = new AudioContext();
  try {
    await ctx.audioWorklet.addModule(A + "mic.js");
    const node = new AudioWorkletNode(ctx, "mic");
    node.port.onmessage = e => push(e.data);
    ctx.createMediaStreamSource(stream).connect(node);
    if (ctx.state === "suspended") await ctx.resume();
  } catch (e) { stream.getTracks().forEach(t => t.stop()); ctx.close(); throw e; }
  return { stream, ctx };
}
function shut(m) { m?.stream.getTracks().forEach(t => t.stop()); m?.ctx.close(); }
function closeMic() { const r = rec; rec = null; clearInterval(r.timer); shut(r.mic); return r; }

async function listen() {
  busy = true; paint(); say("Opening the microphone…"); $("heard").textContent = ""; $("res").replaceChildren();
  const r = { done: [], open: "", last: 0, began: 0, heard: 0, peak: 0, plain: false, lang };
  const push = x => {
    if (rec !== r) return;
    for (const v of x) r.peak = Math.max(r.peak, Math.abs(v));
    r.heard += x.length;
    // some phones give silence unless the browser's own sound processing is on: open the mic again that way
    if (r.heard > 24000 && r.peak < .001 && !r.plain) { r.plain = true; shut(r.mic); r.mic = null; openMic(true, push).then(m => { if (rec === r) r.mic = m; else shut(m); }).catch(micError); return; }
    worker.postMessage({ type: "audio", x }, [x.buffer]);
  };
  try {
    const mic = await openMic(false, push);
    worker.postMessage({ type: "start", lang });
    r.mic = mic; r.began = Date.now(); rec = r; busy = false; paint(); say("Say one place name.");
    // stops by itself: 1.4 s after the last new letters, or after 9 s
    r.timer = setInterval(() => { const now = Date.now(); if ((r.last && now - r.last > 1400) || now - r.began > 9000) stop(); }, 100);
  } catch (e) { micError(e); }
}
function micError(e) {
  fail(e?.name === "NotAllowedError" ? "The microphone is blocked. Allow it for this site in your browser's settings, then try again."
    : e?.name === "NotFoundError" ? "No microphone found on this device." : "The microphone did not open: " + (e?.message || e));
}
let ending = null;
function stop() { if (!rec) return; ending = closeMic(); busy = true; paint(); say("One moment…"); worker.postMessage({ type: "stop" }); }
const words = ws => (ws || []).map(w => w.text).join(" ").replace(/\s+/g, " ").trim();

function onWorker({ data: m }) {
  if (m.type === "ready" || m.type === "loaded") { waiting[m.type]?.(); return; }
  if (m.type === "error") { if (busy && waiting.error && !ending && !rec) { waiting.error(new Error(m.text)); waiting = {}; } else { ending = null; fail("Something went wrong: " + m.text); } return; }
  const r = rec || ending; if (!r) return;
  if (m.type === "events") {
    for (const e of m.ev) {
      if (e.type === "commit") { r.done.push(...e.words); r.open = ""; }
      else if (e.type === "replace") { r.done = [...e.words]; r.open = ""; }
      else if (e.type === "partial") r.open = words([...(e.open || []), ...(e.tail || [])]);
    }
    const t = `${words(r.done)} ${r.open}`.trim();
    if (t !== r.text) { r.text = t; r.last = t ? Date.now() : 0; $("heard").textContent = t; }
  } else if (m.type === "stopped") { ending = null; busy = false; paint(); show(r); }
}

const title = k => k.split("_").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
function show(r) {
  const text = (r.text || "").replace(/[.,?!।]+/g, " ").trim();
  if (!text) { say(r.peak < .001 ? "No sound came from the microphone. Is it muted?" : "I didn't hear a name. Try again, a little closer to the phone."); return; }
  const t0 = performance.now(), hits = match(text, index);
  say(hits.length ? "Which one did you say?" : "I heard that, but no place on our list sounds like it.");
  const names = hits.slice(0, 6).map(h => h.name).join(", ") + (hits.length > 6 ? ` and ${hits.length - 6} more` : "");
  const li = document.createElement("li"), small = document.createElement("small");
  li.append(`🎤 ${text}`); small.textContent = hits.length ? "Offered: " + names : "No match"; li.append(small);
  $("log").prepend(li); $("none").hidden = true;
  const pick = (h, b) => { small.textContent = h ? `✅ ${h.name}, ${title(h.district)}` : `❌ None of these (offered: ${names})`; [...$("res").children].forEach(c => { c.disabled = true; c.style.opacity = c === b ? 1 : .4; }); say("Noted. Tap 🎤 for the next one."); };
  const btn = (big, sub, h) => { const b = document.createElement("button"), s = document.createElement("small"); b.type = "button"; b.append(big); s.textContent = sub; if (sub) b.append(s); b.onclick = () => pick(h, b); return b; };
  const row = h => btn(h.name, [`${title(h.district)} District`, h.si, h.ta].filter(Boolean).join(" · "), h);
  // an exact match: names that only sound similar wait behind the button
  const exact = hits.filter(h => h.d < .02).length, FIRST = Math.min(8, exact || 8), rest = hits.slice(FIRST), none = hits.length ? [btn("None of these", "", null)] : [];
  const more = document.createElement("button"); more.type = "button"; more.textContent = rest[0]?.d >= .02 && exact ? "Show names that sound similar" : `Show ${rest.length} more`;
  more.onclick = () => more.replaceWith(...rest.map(row));
  $("res").replaceChildren(...hits.slice(0, FIRST).map(row), ...(rest.length ? [more] : []), ...none);
  console.log("match ms", Math.round(performance.now() - t0));
}

document.querySelectorAll("[data-l]").forEach(b => b.onclick = () => { lang = b.dataset.l; paint(); if (booted) hint(); });
$("go").onclick = async () => {
  if (rec) return stop();
  if (busy) return;
  if (loaded[lang]) return listen();
  busy = true; paint();
  try { await getPack(lang); busy = false; paint(); hint(); } catch (e) { fail(e.message === "Failed to fetch" || e.message === "Load failed" ? "The download stopped. Check your internet and try again." : e.message); }
};
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
paint();
boot().catch(e => { $("go").textContent = "Not available"; say("Voice search can't run here: " + e.message); });
