// Counts again with the site's present school list, by the unchanged rules (RULES.md, match.js, measure.js).
// The list used on 28 Dec 2026 is counted on the same map, to tell a change of the list from a change of the map.
// Prints only counts, names and towns; no exact school place.
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const real = fetch, kept = {};
globalThis.fetch = async (u, o) => real(u, o && o.method ? { ...o, headers: { ...o.headers, 'User-Agent': 'lanka-weather school check (github.com/X-355/lanka-weather)' } } : o);
let src = read('match.js') + '\n' + read('measure.js');
src = src.replace('async function overpass(q) {', 'async function overpass(q) { return kept[q] ??= await download(q); }\nasync function download(q) {');
const measure = new Function('kept', src + '\nreturn { measure, matchSchools, overpass, BOX };')(kept);
(async () => {
  const now = JSON.parse(read('../../site/data/schools.json')).rows;
  const old = (await (await real('https://raw.githubusercontent.com/X-355/lanka-weather/61f262a/site/data/schools.json')).json()).rows;
  const all = {};
  for (const [k, rows] of [['list of 28 Dec', old], ['list now', now]]) {
    const { res, dropped } = await measure.measure(rows);
    const n = f => res.filter(f).length;
    all[k] = new Map(res.map(r => [r.name + ', ' + r.town, r]));
    console.log(k, JSON.stringify({ entries: rows.length, matched: res.length, within150: n(r => r.road && r.road.d <= 150), d150to500: n(r => r.road && r.road.d > 150),
      within500: n(r => r.road), industrial800: n(r => r.works.length), neither: n(r => !r.road && !r.works.length), points: n(r => r.point), dropped: dropped.length }));
  }
  const [a, b] = Object.values(all), show = r => r.name + ' | ' + r.town + ' | ' + (r.road ? (r.road.d <= 150 ? '<150' : '<500') : 'none') + ' | map: ' + r.h.names[0];
  const id = r => r.h.x.type + r.h.x.id, A = new Set([...a.values()].map(id)), B = new Set([...b.values()].map(id));
  console.log('LOST'); for (const r of a.values()) if (!B.has(id(r))) console.log('-', show(r));
  console.log('GAINED'); for (const r of b.values()) if (!A.has(id(r))) console.log('+', show(r));
})().catch(e => { console.error(e); process.exit(1); });
