// Places that share a name (Ambalangoda is a town in Galle and a small village near Polgasowita): the known town comes
// first, and the small one says which town it is near. Used by typing and by voice, on the Weather and Cricket tabs.
import { tr, LANG } from "./i18n.js?v=dev";

const same = n => (n || "").toLowerCase().replace(/[^a-z0-9]/g, "");
// 3 district capital, 2 known town (gazetteer.json "towns"), 1 postal town, 0 village
export const rank = p => p.main || (p.id || "").startsWith("d:") ? 3 : p.town1 ? 2 : p.osm ? 0 : 1;

// (Mahiyampathy is left out: we are not sure where it is.)
// The nearest town with another name, within 12 km (a well-known town may be twice as far as a small one), in the reader's own language when the list has it.
function nearTown(p, places) {
  let best = null, bd = 12;
  const own = t => LANG === "si" ? t.si : LANG === "ta" ? t.ta : t.name;
  for (const t of places) {
    if (t.school || !rank(t) || !own(t) || t.name === "Mahiyampathy" || same(t.name).includes(same(p.name)) || same(p.name).includes(same(t.name))) continue;
    const d = Math.hypot((t.lat - p.lat) * 111, (t.lon - p.lon) * 110);
    if (d > 12) continue;
    const w = rank(t) > 1 ? d / 2 : d;
    if (w < bd) { bd = w; best = t; }
  }
  return best && tr("near_town", "near {p}", { p: own(best) });
}

// list: what is about to be shown; of: the place in an entry. Gives the list in its new order and a note for each entry.
export function twins(list, places, of = x => x) {
  const out = [...list], at = {};
  list.forEach((x, i) => { const p = of(x); if (!p.school) (at[same(p.name)] ??= []).push(i); });
  const note = new Map();
  for (const where of Object.values(at)) {
    if (where.length < 2) continue;
    const sorted = where.map(i => list[i]).sort((a, b) => rank(of(b)) - rank(of(a)));
    where.forEach((i, n) => { out[i] = sorted[n]; });
    for (const x of sorted) if (rank(of(x)) < 2) note.set(x, nearTown(of(x), places));
  }
  return { list: out, note: x => note.get(x) || "" };
}
