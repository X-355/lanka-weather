// The official landslide warning (National Building Research Institute, NBRI, published by the Disaster Management Centre).
// Two sources: the Worker says which report is the newest right now; landslide_warning.json holds the areas, read from the
// PDF by lankaweather/landslide_warnings.py. Areas are named only when the file is about the newest report and is still in
// force. Otherwise the reader is sent to the report. "No warning" is never said when the check failed.
import { METAR_URL } from "./satrain.js?v=dev";
import { tr, LANG } from "./i18n.js?v=dev";

const LIST = "https://www.dmc.gov.lk/index.php?option=com_dmcreports&view=reports&Itemid=276&report_type_id=5&lang=en";
const RAW = "https://raw.githubusercontent.com/X-355/lanka-weather/main/site/data/landslide_warning.json";
const COL = { 3: "#c62828", 2: "#ef6c00", 1: "#f9a825" };
const RECENT = 48 * 3600e3;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const when = d => new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
const pdf = u => /^https:\/\/www\.dmc\.gov\.lk\/images\/dmcreports\/[^"'<>\s]+\.pdf$/i.test(u || "") ? u : LIST;
const link = (u, text) => `<a href="${esc(u)}" rel="noopener">${text}</a>`;
const get = u => fetch(u, { cache: "no-cache", signal: AbortSignal.timeout(12000) }).then(r => r.ok ? r.json() : null).catch(() => null);
const LEVEL = {
  3: () => tr("lw_red", "Red (Level 3): evacuate"),
  2: () => tr("lw_amber", "Amber (Level 2): be ready to evacuate"),
  1: () => tr("lw_yellow", "Yellow (Level 1): watch"),
};

// What to show, from the list (null: it could not be checked), the file (null: not there) and the time. Pure, so it can be tested.
export function decide(list, file, now) {
  const inForce = file?.to && Date.parse(file.from) <= now + 3600e3 && Date.parse(file.to) > now;
  const top = Array.isArray(list?.reports) && list.reports[0];
  if (!top) return inForce ? { kind: "warning", file, unsure: true } : { kind: "unknown" };
  if (file?.url === top.url && file.to) return inForce ? { kind: file.areas ? "warning" : "open", file, top } : { kind: "none", last: file.to, top };
  return now - Date.parse(top.listed) < RECENT ? { kind: "open", top } : { kind: "none", last: null, top };
}

function areas(file, district) {
  const name = t => esc((LANG === "si" ? t[1] : LANG === "ta" ? t[2] : "") || t[0]);
  return file.areas.map(a => `<div style="margin:8px 0 0;padding-left:10px;border-left:6px solid ${COL[a.level]}">
    <b>${LEVEL[a.level]()}</b>
    ${a.districts.map(d => `<p style="margin:3px 0 0"><b><span>${esc(d.name)}</span></b>: ${d.divisions.map(name).join(", ")}</p>`).join("")}</div>`).join("");
}

function html(s, full, checked) {
  const head = `<b>⛰️ ${tr("lw_head", "Official landslide warning")}</b>`;
  const act = `<p style="margin:8px 0 0">${tr("lw_act", "If you live on or below a slope in these areas, follow the instructions of the Disaster Management Centre: call <b>117</b>.")}</p>`;
  const by = `<p class="small" style="margin:6px 0 0">${tr("lw_by", "Issued by the National Building Research Institute (NBRI, formerly NBRO). Shown as issued.")}`;
  const box = (level, body) => `<div class="notice" style="margin:0 0 12px;border-left:6px solid ${COL[level] || "#ef6c00"}">${body}</div>`;
  if (s.kind === "warning") {
    const f = s.file, top = f.areas?.[0]?.level;
    const times = `<p class="small" style="margin:4px 0 0">${tr("lw_times", "Issued {a}, valid until {b}", { a: when(f.from), b: when(f.to) })}</p>`;
    const unsure = s.unsure ? `<p class="small" style="margin:6px 0 0"><b>${tr("lw_unsure", "We couldn't check whether a newer report has come out.")}</b> ${link(LIST, tr("lw_list", "All reports on dmc.gov.lk"))}</p>` : "";
    const around = `<p class="small" style="margin:6px 0 0">${tr("lw_around", "The warning also covers the places around these areas.")}</p>`;
    // the Weather tab: which districts, under their highest level; the areas are one tap away
    const seen = new Set(), short = f.areas.map(a => {
      const d = a.districts.filter(d => !seen.has(d.name)).map(d => (seen.add(d.name), `<span>${esc(d.name)}</span>`));
      return d.length ? `<p style="margin:4px 0 0;padding-left:10px;border-left:6px solid ${COL[a.level]}"><b>${LEVEL[a.level]()}</b><br>${tr("lw_parts", "In parts of:")} ${d.join(", ")}</p>` : "";
    }).join("");
    const body = full ? areas(f) + around : `${short}<details style="margin:6px 0 0"><summary>${tr("lw_areas", "See the areas")}</summary>${areas(f)}${around}</details>`;
    return box(top, `<p style="margin:0">${head}</p>${times}${body}<p class="small" style="margin:6px 0 0"><b>${tr("lw_not_listed", "If your area isn't shown here, that doesn't mean it is safe. Look at the official report. The program that reads the reports can make mistakes.")}</b></p>${act}${unsure}${by} ${link(pdf(f.url), tr("lw_open", "Open the report"))}</p>`);
  }
  if (s.kind === "open") {
    const t = s.file?.from || s.top.listed;
    return box(0, `<p style="margin:0">${head}</p><p style="margin:4px 0 0">${tr("lw_new", "A new report came out on {t}. We can't show its areas here, so open it to see whether yours is in it, or call 117.", { t: when(t) })}</p>
      <p style="margin:8px 0 0"><b>${link(pdf(s.top?.url || s.file?.url), tr("lw_open", "Open the report"))}</b></p>${by}</p>`);
  }
  if (s.kind === "none") return full ? `<p class="notice" style="margin:0 0 12px;border-left-color:var(--text-secondary)">${s.last ? tr("lw_none", "No official landslide warning is in force that we know of. The last one ended on {t}.", { t: when(s.last) }) : tr("lw_none_old", "No official landslide warning has come out in the last two days.")}
      ${tr("lw_not_clear", "This doesn't mean there is no danger. In heavy rain, watch for cracks in the ground, tilting trees and muddy springs. If you see anything like that, go to a safe place at once and call 117.")} <span class="small">${tr("lw_checked", "Checked {t}.", { t: when(checked) })} ${link(LIST, tr("lw_list", "All reports on dmc.gov.lk"))}</span></p>` : "";
  return `<p class="notice" style="margin:0 0 12px"><b>${tr("lw_unknown", "Couldn't check the official landslide warnings just now.")}</b> ${link(LIST, tr("lw_see", "See them on dmc.gov.lk"))} ${tr("lw_or117", "or call 117.")}</p>`;
}

let state = null, checked = 0, busy = null, timer = 0;
async function check() {
  const [list, raw] = await Promise.all([get(`${METAR_URL}landslide`), get(RAW)]);
  const file = raw || await get("data/landslide_warning.json");
  state = decide(list, file, Date.now());
  checked = list?.fetched ? Date.parse(list.fetched) : Date.now();
}
function draw() {
  const a = document.getElementById("lw-landslide"), b = document.getElementById("lw-weather");
  if (a) a.innerHTML = html(state, true, checked);
  if (b) b.innerHTML = html(state, false, checked);
}
export async function landslideWarning() {
  if (state && Date.now() - checked < 10 * 60e3 && state.kind !== "unknown") return draw();
  await (busy ||= check().finally(() => { busy = null; }));
  draw();
  clearTimeout(timer);   // again while the page stays open: every 10 minutes, or after 1 minute if the check failed
  timer = setTimeout(() => { checked = 0; if (!document.hidden) landslideWarning(); else document.addEventListener("visibilitychange", () => landslideWarning(), { once: true }); }, state.kind === "unknown" ? 60e3 : 600e3);
}
