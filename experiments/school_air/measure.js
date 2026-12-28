// Distances from matched schools to main roads and industrial areas (RULES.md, rules 1-5). Runs in a browser or Node 18+.
// Needs match.js. Exact school places are used here and never written to the repository.
const BOX = '[out:json][timeout:170][bbox:5.85,79.45,9.9,81.95];';
async function overpass(q) {
  let last;
  for (const u of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
    try {
      const r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (!r.ok) throw new Error(u + ' ' + r.status);
      const j = await r.json(); if (j.remark) throw new Error(j.remark);
      return j.elements;
    } catch (e) { last = e; }
  }
  throw last;
}
const kmBetween = (a, b, c, d) => Math.hypot((a - c) * 110.6, (b - d) * 110.6 * Math.cos(a / 57.3));
const kind = n => { const s = n.toLowerCase();
  return /\bcentral\b|\bmmv\b|madh?ya maha/.test(s) ? 'mmv' : /\bmaha vid|\bm\.?v\b/.test(s) ? 'mv' : /national school|\bns\b/.test(s) ? 'ns' : /vidyala/.test(s) ? 'v' : /coll?[ea]ge/.test(s) ? 'c' : '-'; };
// One list entry per map school. Entries in other towns lose to the nearest one (CHECK.md). Entries of one name in one
// town (Gurukula College, Gurukula MMV) can be different schools: only the one of the same kind as on the map keeps it.
function settle(matches) {
  const by = {}, dropped = [];
  for (const m of matches) if (m.hits.length === 1) { const h = m.hits[0]; (by[h.x.type + h.x.id] ??= []).push({ r: m.r, h, d: kmBetween(m.r[3], m.r[4], h.la, h.lo) }); }
  const out = [];
  for (let g of Object.values(by)) {
    const near = g.reduce((a, b) => b.d < a.d ? b : a), town = g.filter(x => kmBetween(x.r[3], x.r[4], near.r[3], near.r[4]) <= .5);
    let keep = town;
    if (town.length > 1) keep = town.filter(x => x.h.names.some(n => kind(n) === kind(x.r[0])));
    if (keep.length === 1) out.push(keep[0]);
    dropped.push(...g.filter(x => !(keep.length === 1 && x === keep[0])).map(x => x.r[0] + ', ' + x.r[1]));
  }
  return { out, dropped };
}
const seg = (p, a, b) => { const k = 110600, c = Math.cos(p[0] / 57.3) * k, ax = (a[1] - p[1]) * c, ay = (a[0] - p[0]) * k, dx = (b[1] - a[1]) * c, dy = (b[0] - a[0]) * k,
  L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0; return Math.hypot(ax + t * dx, ay + t * dy); };
const inside = (p, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
const lines = e => e.type === 'node' ? [[[e.lat, e.lon]]] : e.type === 'way' ? [(e.geometry || []).filter(Boolean).map(g => [g.lat, g.lon])]
  : (e.members || []).filter(m => m.geometry).map(m => m.geometry.filter(Boolean).map(g => [g.lat, g.lon]));
const hectares = l => { const c = Math.cos(l[0][0] / 57.3); let s = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += (l[j][1] * l[i][0] - l[i][1] * l[j][0]); return Math.abs(s / 2) * 110600 * 110600 * c / 1e4; };
const prepare = els => els.flatMap(e => lines(e).filter(l => l.length).map(l => ({ l, id: e.type + e.id, t: e.tags || {}, ha: l.length > 3 ? hectares(l) : 0,
  b: [Math.min(...l.map(p => p[0])), Math.max(...l.map(p => p[0])), Math.min(...l.map(p => p[1])), Math.max(...l.map(p => p[1]))] })));
function near(S, F, limit, area) {   // features within limit metres of the school's outline or point, nearest first
  const hit = [];
  for (const f of F) {
    const m = .03; if (S[0][0] < f.b[0] - m || S[0][0] > f.b[1] + m || S[0][1] < f.b[2] - m || S[0][1] > f.b[3] + m) continue;
    let d = 1e9;
    if (area && S.some(p => inside(p, f.l))) d = 0;
    else { for (const p of S) for (let i = 0; i < Math.max(1, f.l.length - 1); i++) d = Math.min(d, seg(p, f.l[i], f.l[i + 1] || f.l[i]));
      for (const p of f.l) for (let i = 0; i < S.length - 1; i++) d = Math.min(d, seg(p, S[i], S[i + 1])); }
    if (d <= limit) hit.push({ d, f });
  }
  return hit.sort((a, b) => a.d - b.d);
}
async function measure(rows) {
  const schools = await overpass(BOX + 'nwr[amenity~"^(school|college)$"];out center tags;');
  const { out, dropped } = settle(matchSchools(rows, schools));
  const roads = prepare(await overpass(BOX + 'way[highway~"^(motorway|trunk|primary)$"];out tags geom;'));
  const works = prepare(await overpass(BOX + '(wr[landuse=industrial];nwr[man_made=works];);out tags geom;'));
  const ids = out.filter(o => o.h.x.type === 'way').map(o => o.h.x.id), shape = {};
  for (const w of await overpass('[out:json][timeout:100];way(id:' + ids.join(',') + ');out geom;')) shape[w.id] = w.geometry.map(g => [g.lat, g.lon]);
  const res = out.map(o => { const S = o.h.x.type === 'way' && shape[o.h.x.id] || [[o.h.la, o.h.lo]];
    return { name: o.r[0], town: o.r[1], district: o.r[2], point: S.length === 1, road: near(S, roads, 500, false)[0], works: near(S, works, 800, true), h: o.h }; });
  return { res, dropped, works };
}
