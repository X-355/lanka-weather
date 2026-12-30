// Voice search: say a name, choose it from the closest ones. Loaded only when a 🎤 button is tapped (see voicebtn.js).
// The speech engine (tinyasr, Apache License 2.0) runs on the visitor's own device: no sound ever leaves it.
const V = new URL(import.meta.url).search, HERE = new URL(".", import.meta.url).href;

// The voice packs: tinyasr's own files at one fixed version, checked after the download so nobody can swap them.
// Our own copy first (the "Deploy site" job puts it there); the project's own page if that is missing or damaged.
const FROM = "https://raw.githubusercontent.com/dkaraush/tinyasr/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/models/";
const PACK = {
  si: { file: "gu-bn-pa-si-or-as.tzf.gz", size: 38290793, sha: "5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d", name: "සිංහල", own: "sinhala-5199fb89.bin" },
  ta: { file: "ta-te-kn-ml.tzf.gz", size: 38749394, sha: "650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853", name: "தமிழ்" },
  en: { file: "en-es-it-pt.tzf.gz", size: 32201841, sha: "7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20", name: "English" },
};
const STORE = "lw-voice-1", mb = b => Math.round(b / 1e6);

// [English, Sinhala, Tamil]
const TEXT = {
  title: ["Say the name of your place", "ඔබේ ප්‍රදේශයේ නම කියන්න", "உங்கள் இடத்தின் பெயரைச் சொல்லுங்கள்"],
  title_ck: ["Say the name of your school, club or town", "ඔබේ පාසලේ, ක්‍රීඩා සමාජයේ හෝ නගරයේ නම කියන්න", "உங்கள் பாடசாலை, கழகம் அல்லது ஊரின் பெயரைச் சொல்லுங்கள்"],
  ready_ck: ["Ready. Tap and say one name.", "සූදානම්. තට්ටු කර එක් නමක් කියන්න.", "தயார். தட்டி ஒரு பெயரைச் சொல்லுங்கள்."],
  listen_ck: ["Listening… say one name", "අහගෙන ඉන්නවා… එක් නමක් කියන්න", "கேட்கிறது… ஒரு பெயரைச் சொல்லுங்கள்"],
  nomatch_ck: ["No school, club or place on our list sounds like that. Try again, or type the name.", "අපේ ලැයිස්තුවේ එවැනි නමක් නැහැ. නැවත කියන්න, නැත්නම් ටයිප් කරන්න.", "எங்கள் பட்டியலில் அப்படி ஒரு பெயர் இல்லை. மீண்டும் சொல்லுங்கள் அல்லது தட்டச்சு செய்யுங்கள்."],
  sinhala: ["Speak in Sinhala. Tamil is in development.", "දැනට සිංහලෙන් පමණක් කතා කරන්න. දෙමළ පහසුකම තවම සකස් කරමින් පවතී.", "தமிழ்க் குரல் தேடல் உருவாக்கத்தில் உள்ளது. இப்போதைக்கு சிங்களத்தில் மட்டுமே பேசலாம். தமிழில் தட்டச்சு செய்யலாம்."],
  ask: ["Your phone first downloads a voice pack: {n} MB, better on Wi-Fi.", "පළමුව, හඬ පැකේජයක් ({n} MB) ඔබේ දුරකථනයට බාගත කළ යුතුයි. Wi-Fi භාවිත කිරීම වඩා හොඳයි.", "முதலில் உங்கள் தொலைபேசியில் குரல் தொகுப்பு ஒன்று பதிவிறக்கப்படும்: {n} MB. Wi-Fi சிறந்தது."],
  stays: ["Your voice stays on your phone. Typing works without any download.", "ඔබේ කටහඬ දුරකථනයෙන් පිටතට යන්නේ නැහැ. ටයිප් කරනවා නම් කිසිවක් බාගත කරන්න අවශ්‍ය නැහැ.", "உங்கள் குரல் உங்கள் தொலைபேசியை விட்டு வெளியே செல்லாது. தட்டச்சு செய்ய எந்தப் பதிவிறக்கமும் தேவையில்லை."],
  get: ["Download {n} MB", "බාගන්න ({n} MB)", "{n} MB பதிவிறக்கு"],
  no: ["Not now", "දැන් එපා", "இப்போது வேண்டாம்"],
  close: ["Close", "වසන්න", "மூடு"],
  down: ["Downloading: {a} of {n} MB", "බාගත වෙමින්: {n} MB න් {a}", "பதிவிறக்குகிறது: {n} MB இல் {a}"],
  opening: ["Getting ready…", "සූදානම් වෙමින්…", "தயாராகிறது…"],
  ready: ["Ready. Tap and say one place name.", "සූදානම්. තට්ටු කර එක් නමක් කියන්න.", "தயார். தட்டி ஓர் இடத்தின் பெயரைச் சொல்லுங்கள்."],
  speak: ["🎤 Speak", "🎤 කතා කරන්න", "🎤 பேசுங்கள்"],
  listen: ["Listening… say one place name", "අහගෙන ඉන්නවා… එක් නමක් කියන්න", "கேட்கிறது… ஓர் இடத்தின் பெயரைச் சொல்லுங்கள்"],
  self: ["It stops by itself.", "එය ඉබේම නවතී.", "அது தானாகவே நிற்கும்."],
  stop: ["■ Stop", "■ නවත්වන්න", "■ நிறுத்து"],
  wait: ["One moment…", "මොහොතක්…", "ஒரு நிமிடம்…"],
  heard: ["I heard", "ඇසුණේ:", "கேட்டது"],
  choose: ["Which one did you say?", "ඔබ කිව්වේ මින් කුමන එකද?", "நீங்கள் சொன்னது எது?"],
  none: ["None of these, try again", "මේ කිසිවක් නොවේ. නැවත කියන්න", "இவை எதுவும் இல்லை, மீண்டும் சொல்கிறேன்"],
  again: ["Try again", "නැවත උත්සාහ කරන්න", "மீண்டும் முயலவும்"],
  more: ["Show {n} more", "තව {n} ක් පෙන්වන්න", "மேலும் {n} காட்டு"],
  similar: ["Show names that sound similar", "සමාන ශබ්ද ඇති නම් පෙන්වන්න", "ஒத்த ஒலியுள்ள பெயர்களைக் காட்டு"],
  nomatch: ["No place on our list sounds like that. Try again, or type the name.", "අපේ ලැයිස්තුවේ එවැනි නමක් නැහැ. නැවත කියන්න, නැත්නම් ටයිප් කරන්න.", "எங்கள் பட்டியலில் அப்படி ஓர் இடம் இல்லை. மீண்டும் சொல்லுங்கள் அல்லது தட்டச்சு செய்யுங்கள்."],
  nothing: ["I didn't hear a name. Try again, a little closer to the phone.", "නමක් ඇසුණේ නැහැ. දුරකථනයට ටිකක් ළං වෙලා නැවත කියන්න.", "பெயர் கேட்கவில்லை. தொலைபேசிக்கு அருகில் வந்து மீண்டும் சொல்லுங்கள்."],
  blocked: ["The microphone is blocked. Allow it for this site in your browser's settings, then try again.", "මයික්‍රෆෝනය අවහිර කර ඇත. බ්‍රවුසරයේ සැකසුම්වලින් මෙම අඩවියට අවසර දී නැවත උත්සාහ කරන්න.", "ஒலிவாங்கி தடுக்கப்பட்டுள்ளது. உலாவி அமைப்புகளில் இந்தத் தளத்திற்கு அனுமதி அளித்து மீண்டும் முயலவும்."],
  nomic: ["The microphone did not open. You can still type the name.", "මයික්‍රෆෝනය විවෘත වුණේ නැහැ. ඔබට නම ටයිප් කළ හැකියි.", "ஒலிவாங்கி திறக்கவில்லை. நீங்கள் பெயரைத் தட்டச்சு செய்யலாம்."],
  baddown: ["The download did not finish. Check your internet and try again.", "බාගත කිරීම අවසන් වුණේ නැහැ. අන්තර්ජාල සබඳතාව බලා නැවත උත්සාහ කරන්න.", "பதிவிறக்கம் முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயலவும்."],
  old: ["Voice search can't run on this browser. You can still type the name.", "මෙම බ්‍රවුසරයේ කටහඬින් සෙවීම ක්‍රියා කරන්නේ නැහැ. ඔබට නම ටයිප් කළ හැකියි.", "இந்த உலாவியில் குரல் தேடல் இயங்காது. நீங்கள் பெயரைத் தட்டச்சு செய்யலாம்."],
};

// The design travels with the code, so a visitor never gets one without the other while an update is going out.
const CSS = `
button.voice-btn.on { background: #c8321f; border-color: #c8321f; color: #fff; }
.voice-box { margin: 0 0 12px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-1); font-size: 15px; line-height: 1.45; max-width: 600px; }
.voice-box b.t { display: block; font-size: 17px; margin-bottom: 4px; }
.voice-box small { display: block; color: var(--text-secondary); font-size: 13px; }
.voice-box button { font: inherit; min-height: 44px; cursor: pointer; color: var(--text-primary); }
.voice-box .r { display: block; width: 100%; text-align: left; font-size: 16px; background: var(--surface-2); border: 0; border-radius: 10px; padding: 8px 12px; margin-top: 8px; }
.voice-box .go { font-weight: 700; background: #0b62a4; color: #fff; border: 0; border-radius: 10px; padding: 10px 16px; margin: 10px 8px 0 0; }
.voice-box .no { background: none; border: 0; color: var(--text-secondary); padding: 10px 8px; margin-top: 6px; }
.voice-box .nb { font-weight: 600; margin: 2px 0 6px; }
.voice-log .row { border-top: 1px solid var(--border); padding: 6px 0; margin-top: 6px; }
.voice-box progress { width: 100%; height: 12px; margin-top: 8px; }
.voice-box .lv { height: 10px; border-radius: 5px; background: var(--surface-2); overflow: hidden; margin: 10px 0 8px; }
.voice-box .lv i { display: block; height: 100%; width: 100%; background: #c8321f; transform: scaleX(.02); transform-origin: left; }
`;
document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));

const bytes = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.arrayBuffer(); };
const unzip = async b => { const h = new Uint8Array(b, 0, 2); return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : b; };
const words = ws => (ws || []).map(w => w.text).join(" ").replace(/\s+/g, " ").trim();
class Problem extends Error { constructor(k) { super(k); this.say = k; } }

// One engine and one loaded pack for the whole page, whichever tab's button is used; `user` is the one listening now.
let engine = null, wait = {}, user = null;
const loaded = {};
function start() {
  return engine ||= (async () => {
    let wasm = null;
    for (const f of ["tinyasr-relaxed.wasm", "tinyasr.wasm"]) { const b = await bytes(HERE + f); if (WebAssembly.validate(b)) { wasm = b; break; } }
    if (!wasm || !window.AudioWorkletNode || !window.DecompressionStream) throw new Problem("old");
    const vad = await unzip(await bytes(HERE + "silero_vad.onnx.gz")), w = new Worker(HERE + "worker.js" + V);
    w.onmessage = ({ data: m }) => { if (m.type === "ready" || m.type === "loaded") wait[m.type]?.(); else user?.(m); };
    await new Promise((ok, no) => { wait = { ready: ok, error: no }; w.onerror = no; w.postMessage({ type: "init", wasm, vad }, [wasm, vad]); });
    return w;
  })().catch(e => { engine = null; throw e; });
}

// button: the 🎤 button. kind: "ck" for the Cricket tab's wording. ready(): loads the names. find(text): the closest names
// as [{ name, sub, item, d }], best first. choose(item): what a tap does.
export function voiceSearch({ button, kind = "", ready, find, choose, lang: site }) {
  const col = { en: 0, si: 1, ta: 2 }[site] ?? 0;
  const T = (k, v = {}) => Object.entries(v).reduce((s, [a, b]) => s.replace(`{${a}}`, b), (TEXT[`${k}_${kind}`] || TEXT[k])[col]);
  const label = button.textContent;
  // Sinhala only for now: Tamil and English are offered once people have tested them (testers use ?mic=ta or ?mic=en)
  const asked = new URLSearchParams(location.search).get("mic"), lang = asked === "ta" || asked === "en" ? asked : "si";
  let rec = null, ending = null, busy = false;

  // Testers of the Tamil or English pack see a list of what was heard and chosen, kept on their own device, to send as a screenshot.
  const LOG = lang === "ta" ? { title: "சோதனை · Tamil test", how: "சுமார் 10 ஊர்ப் பெயர்களைச் சொல்லுங்கள். பிறகு இந்தப் பட்டியலின் படத்தை அனுப்புங்கள். · Say about 10 place names, then send a screenshot of this list.", clear: "அழி · Clear", silent: "எதுவும் கேட்கவில்லை · nothing heard", nomatch: "பட்டியலில் இல்லை · no match", none: "இவை இல்லை · none of these" }
    : { title: "English test", how: "Say about 10 place names the way you normally say them, then send a screenshot of this list.", clear: "Clear", silent: "nothing heard", nomatch: "no match", none: "none of these" };
  const TESTS = lang === "en" ? "lw-voice-tests-en" : "lw-voice-tests", list = document.createElement("div");
  list.className = "voice-box voice-log";
  const tests = () => { try { return JSON.parse(localStorage.getItem(TESTS) || "[]"); } catch { return []; } };
  let current = null;
  function note1(heard, result) {
    if (lang === "si") return;
    const all = tests();
    if (heard !== undefined) { current = Date.now(); all.push({ id: current, heard, result }); } else { const t = all.find(x => x.id === current); if (t) t.result = result; }
    try { localStorage.setItem(TESTS, JSON.stringify(all.slice(-40))); } catch { /* storage off */ }
    drawTests();
  }
  function drawTests() {
    if (lang === "si") return;
    const all = tests(), ok = all.filter(t => t.result?.startsWith("✅")).length;
    list.replaceChildren(el("b", `${LOG.title}: ✅ ${ok} / ${all.length}`, "t"),
      el("small", LOG.how),
      ...all.slice().reverse().map(t => { const d = el("div", `🎤 ${t.heard || "—"}`, "row"); d.append(el("small", t.result)); return d; }),
      ...(all.length ? [btn(LOG.clear, "no", () => { try { localStorage.removeItem(TESTS); } catch { /* storage off */ } drawTests(); })] : []));
    if (!list.isConnected) (box.isConnected ? box : button.closest(".controls")).after(list);
  }

  const box = document.createElement("div");
  box.className = "voice-box"; box.setAttribute("role", "region"); box.setAttribute("aria-label", T("title"));
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const btn = (text, cls, fn) => { const b = el("button", text, cls); b.type = "button"; b.onclick = fn; return b; };
  const show = (...parts) => { box.replaceChildren(...parts); if (!box.isConnected) button.closest(".controls").after(box); };
  const shut = () => box.remove();
  const tell = k => show(el("b", T(k), "t"), btn(T("again"), "go", tap), btn(T("close"), "no", shut));

  const note = () => lang === "si" && site !== "si" ? [el("div", T("sinhala"), "nb")] : lang === "si" ? [el("small", T("sinhala"))] : [];

  // ---- the engine and the packs
  const cache = async () => { try { return await caches.open(STORE); } catch { return null; } };
  const saved = async l => { try { return !!(await (await cache())?.match(PACK[l].sha)); } catch { return false; } };
  async function open(l) {
    const P = PACK[l], c = await cache();
    let buf = null;
    try { buf = await (await c?.match(P.sha))?.arrayBuffer(); } catch { /* storage off */ }
    if (!buf) {
      const line = el("div"), bar = el("progress"); bar.max = P.size; bar.value = 0; line.textContent = T("down", { n: mb(P.size), a: 0 });
      show(line, bar);
      for (const from of window.LW_PACKS ? [window.LW_PACKS + P.file] : [P.own && HERE + "pack/" + P.own, FROM + P.file].filter(Boolean)) {
        try {
          const r = await fetch(from); if (!r.ok) continue;
          const rd = r.body.getReader(), parts = []; let got = 0;
          for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; bar.value = got; line.textContent = T("down", { n: mb(P.size), a: mb(got) }); }
          const b = await new Blob(parts).arrayBuffer();
          const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map(x => x.toString(16).padStart(2, "0")).join("");
          if (sum === P.sha) { buf = b; break; }
        } catch (e) { console.warn(e); }
      }
      if (!buf) throw new Problem("baddown");
      try { await c?.put(P.sha, new Response(buf.slice(0))); } catch { /* no room: it is asked for again next time */ }
    }
    show(el("div", T("opening")));
    const w = await start(), raw = await unzip(buf);
    await new Promise((ok, no) => { wait = { loaded: ok, error: no }; w.postMessage({ type: "model", lang: l, buf: raw }, [raw]); });
    loaded[l] = true;
  }

  // ---- the button
  async function tap() {
    if (rec) return stop();
    if (busy) return;
    drawTests();
    if (loaded[lang]) { await ready(); return listen(); }
    busy = true;
    try {
      if (await saved(lang)) return await prepare();
    } finally { busy = false; }
    const n = mb(PACK[lang].size), hint = el("small", T("stays"));
    show(el("b", T("title"), "t"), ...note(), el("div", T("ask", { n })), hint, btn(T("get", { n }), "go", prepare), btn(T("no"), "no", shut));
  }
  async function prepare() {
    busy = true;
    try { await open(lang); await ready(); show(el("div", T("ready")), btn(T("speak"), "go", listen), btn(T("close"), "no", shut)); }
    catch (e) { console.warn(e); tell(e.say || "old"); }
    busy = false;
  }

  // ---- listening
  async function mic(plain, push) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: plain ? true : { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const ctx = new AudioContext();
    const m = { off: () => { stream.getTracks().forEach(t => t.stop()); ctx.close(); } };
    try {
      await ctx.audioWorklet.addModule(HERE + "mic.js" + V);
      const node = new AudioWorkletNode(ctx, "mic");
      node.port.onmessage = e => push(e.data);
      ctx.createMediaStreamSource(stream).connect(node);
      if (ctx.state === "suspended") await ctx.resume();
    } catch (e) { m.off(); throw e; }
    return m;
  }
  async function listen() {
    if (busy || rec) return;
    busy = true; user = heard;
    const w = await start(), r = { done: [], open: "", text: "", last: 0, n: 0, peak: 0, plain: false };
    const bar = el("i"), lv = el("div", "", "lv"), text = el("b", "", "t"); lv.append(bar); text.setAttribute("aria-live", "polite");
    r.line = text;
    const push = x => {
      if (rec !== r) return;
      let top = 0; for (const v of x) top = Math.max(top, Math.abs(v));
      r.peak = Math.max(r.peak, top); r.n += x.length; bar.style.transform = `scaleX(${Math.max(.02, Math.min(1, Math.sqrt(top) * 1.2))})`;
      // some phones give silence unless the browser's own sound processing is on: open the mic again that way
      if (r.n > 24000 && r.peak < .001 && !r.plain) { r.plain = true; r.mic?.off(); r.mic = null; mic(true, push).then(m => { if (rec === r) r.mic = m; else m.off(); }).catch(noMic); return; }
      w.postMessage({ type: "audio", x }, [x.buffer]);
    };
    try {
      r.mic = await mic(false, push);
      w.postMessage({ type: "start", lang });
      r.began = Date.now(); rec = r; busy = false;
      button.classList.add("on"); button.textContent = T("stop");
      show(el("b", T("listen"), "t"), ...(site === "si" ? [] : note()), lv, text, el("small", T("self")));
      // it stops 1.4 s after the last new letters, or after 9 s
      r.timer = setInterval(() => { const now = Date.now(); if ((r.last && now - r.last > 1400) || now - r.began > 9000) stop(); }, 100);
    } catch (e) { noMic(e); }
  }
  function noMic(e) { console.warn(e); if (rec) close(); busy = false; tell(e?.name === "NotAllowedError" ? "blocked" : "nomic"); }
  function close() { const r = rec; rec = null; clearInterval(r.timer); r.mic?.off(); button.classList.remove("on"); button.textContent = label; return r; }
  async function stop() { if (!rec) return; ending = close(); busy = true; show(el("div", T("wait"))); (await start()).postMessage({ type: "stop" }); }
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });

  function heard(m) {
    if (m.type === "error") {
      console.warn("voice:", m.text);
      if (!rec && !ending) return wait.error?.(new Error(m.text));
      if (rec) close(); ending = null; busy = false; return tell("nothing");
    }
    const r = rec || ending; if (!r) return;
    if (m.type === "events") {
      for (const e of m.ev) {
        if (e.type === "commit") { r.done.push(...e.words); r.open = ""; }
        else if (e.type === "replace") { r.done = [...e.words]; r.open = ""; }
        else if (e.type === "partial") r.open = words([...(e.open || []), ...(e.tail || [])]);
      }
      const t = `${words(r.done)} ${r.open}`.trim();
      if (t !== r.text) { r.text = t; r.last = t ? Date.now() : 0; r.line.textContent = t; }
    } else if (m.type === "stopped") { ending = null; busy = false; offer(r.text.replace(/[.,?!।]+/g, " ").trim()); }
  }

  // ---- choosing: never by itself, so a wrong guess can't show someone another village's weather
  function offer(text) {
    if (!text) { note1("", `❌ ${LOG.silent}`); return tell("nothing"); }
    const hits = find(text);
    note1(text, hits.length ? `… ${hits.slice(0, 3).map(h => h.name).join(", ")}` : `❌ ${LOG.nomatch}`);
    const head = [el("small", T("heard")), el("b", text, "t")];
    if (!hits.length) return show(...head, el("div", T("nomatch")), btn(T("again"), "go", listen), btn(T("close"), "no", shut));
    const row = h => { const b = btn(h.name, "r", () => { note1(undefined, `✅ ${h.name}`); shut(); choose(h.item); }); b.append(el("small", h.sub)); return b; };
    const exact = hits.filter(h => h.d < .02).length, first = Math.min(8, exact || 8), rest = hits.slice(first);
    const more = btn(rest[0]?.d >= .02 && exact ? T("similar") : T("more", { n: rest.length }), "r", () => more.replaceWith(...rest.map(row)));
    show(...head, el("div", T("choose")), ...hits.slice(0, first).map(row), ...(rest.length ? [more] : []), btn(T("none"), "no", () => { note1(undefined, `❌ ${LOG.none} (${hits.slice(0, 3).map(h => h.name).join(", ")})`); listen(); }), btn(T("close"), "no", shut));
  }
  return { tap, offer: async t => { await ready(); offer(t); } };
}
