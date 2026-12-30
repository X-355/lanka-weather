// The 🎤 buttons (Weather and Cricket tabs), live since 30 December 2026. Nothing of the voice search itself
// (assets/voice) is loaded before somebody taps a button. ON says which tab shows it in which language (the address with
// ?mic still shows it; ?mic=ta listens in Tamil, for testers).
import { tr, LANG } from "./i18n.js?v=dev";
import { twins } from "./twins.js?v=dev";

// It listens in Sinhala. Weather: the Sinhala pages only, because people reading English or Tamil say the names their own way
// (the English engine failed its test on 31 Dec 2026; Tamil waits for Tamil speakers). Cricket: all three languages.
const ON = { "wx-locate": LANG === "si" };
const able = !!(window.WebAssembly && window.AudioWorkletNode && window.DecompressionStream && navigator.mediaDevices?.getUserMedia);
const ASKED = new URLSearchParams(location.search).has("mic");

const TESTER = new URLSearchParams(location.search).get("mic") === "ta" ? (LANG === "ta" ? "🎤 குரலில் தேடு" : "🎤 தமிழ்") : "";

// after: the element the button follows. label: its English text. setup(): called at the first tap, gives { kind, ready, find, choose }.
export function addVoice(after, label, setup) {
  if (!after || !able || !(ASKED || (ON[after.id] ?? true))) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "theme-btn voice-btn"; b.textContent = TESTER || tr("voice_btn", label);
  after.after(b);
  const foot = document.getElementById("foot-voice");
  if (foot) foot.hidden = false;
  let voice = null;
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { voice ||= (await import("./voice/voice.js?v=dev")).voiceSearch({ button: b, lang: LANG, ...await setup() }); voice.tap(); }
    catch (e) { console.warn(e); voice = null; b.textContent = tr("voice_no", "🎤 Could not load, try again"); }
    b.disabled = false;
  });
  return b;
}

// Places by sound, for both tabs. row(p) gives [name, si, ta, district, "", lat, lon, "o" for a village, other names].
export async function placeFinder(places, row, district) {
  const { buildIndex, match } = await import("./voice/match.js?v=dev");
  const index = buildIndex(places.map(row));
  index.forEach((x, i) => { x.item = places[i]; });
  return text => {
    const tw = twins(match(text, index), places, h => h.item);
    return tw.list.map(h => {
    const own = LANG === "si" ? h.si : LANG === "ta" ? h.ta : "";
    return { name: own || h.name, item: h.item, d: h.d, sub: [district(h.district), tw.note(h), own ? h.name : "", LANG === "si" ? "" : h.si, LANG === "ta" ? "" : h.ta].filter(Boolean).join(" · ") };
    });
  };
}
