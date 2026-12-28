// Matches the site's school list to schools on OpenStreetMap by name (RULES.md, rule 6).
// matchSchools(rows, elements): rows from site/data/schools.json; elements from Overpass, amenity school/college, "out center tags".
function matchSchools(rows, elements) {
  const fold = t => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
    .replace(/([tdkgbpcs])h/g, '$1').replace(/([a-z])\1+/g, '$1').replace(/v/g, 'w').replace(/y/g, 'i');
  const generic = new Set(('college collage colege col school schools vidyalaya vidyalayam vidyalya vidiyalaya vidyala vidhyalaya ' +
    'mv mmv ns bv bmv kv mahavidyalaya maha madya madhya madhyama national central the of and for sri').split(' ').map(fold));
  const swap = { st: 'saint', sts: 'saint', balika: 'girls', girl: 'girls', ladies: 'girls', boy: 'boys' };
  const words = n => n.toLowerCase().replace(/\b([a-z])\.(?=[a-z]\b)/g, '$1').replace(/['’`]s?\b/g, 's').split(/[^a-z0-9]+/)
    .filter(Boolean).map(t => fold(swap[t] || t).replace(/s$/, '')).filter(t => t && !generic.has(t));
  const edits = (a, b) => {
    const d = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i;
      for (let j = 1; j <= b.length; j++) { const q = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = q; } }
    return d[b.length];
  };
  const same = (a, b) => { const n = Math.min(a.length, b.length); return a === b || (n >= 6 && a[0] === b[0] && edits(a, b) <= (n >= 9 ? 2 : 1)); };
  const km = (a, b, c, d) => Math.hypot((a - c) * 110.6, (b - d) * 110.6 * Math.cos(a / 57.3));
  const map = elements.map(x => ({ x, la: x.lat ?? x.center.lat, lo: x.lon ?? x.center.lon,
    names: [x.tags['name:en'], x.tags.name, x.tags.alt_name, x.tags.official_name].filter(Boolean) }))
    .map(o => ({ ...o, w: o.names.map(words).filter(t => t.length) })).filter(o => o.w.length);
  return rows.map(r => {
    const town = words(r[1]), all = words(r[0]), core = all.filter(t => !town.some(w => same(w, t))), need = core.length ? core : all;
    if (!need.length) return { r, hits: [] };
    const fits = eq => map.filter(o => km(r[3], r[4], o.la, o.lo) <= 8 && o.w.some(w =>
      need.every(n => w.some(u => eq(n, u))) && w.every(u => all.some(n => eq(n, u)) || town.some(n => eq(n, u)))));
    let c = fits((a, b) => a === b); if (!c.length) c = fits(same);   // exact spelling first
    const hits = [];
    for (const o of c.sort((p, q) => (q.x.type !== 'node') - (p.x.type !== 'node')))   // outline before point; within 400 m = the same school
      if (!hits.some(h => km(o.la, o.lo, h.la, h.lo) < 0.4)) hits.push(o);
    return { r, hits };
  });
}
// The random order for the hand check (rule 7).
function draw(list, seed = 20261228) {
  const a = [...list]; let s = seed;
  for (let i = a.length - 1; i > 0; i--) { s = (s * 48271) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
