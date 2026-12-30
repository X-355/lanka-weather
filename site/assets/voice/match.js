// Finds the places whose name sounds closest to what the speech model wrote.
// Every name (English, Sinhala or Tamil letters) becomes one simple sound key; keys are compared with an edit
// distance in which sounds that are easily mixed up (k/g, t/d, p/b, a/e…) cost less than a real difference.
const SI = Object.fromEntries("ක:k ඛ:k ග:g ඝ:g ඞ:n ඟ:ng ච:c ඡ:c ජ:j ඣ:j ඤ:n ඥ:n ට:t ඨ:t ඩ:d ඪ:d ණ:n ඬ:nd ත:t ථ:t ද:d ධ:d න:n ඳ:nd ප:p ඵ:p බ:b භ:b ම:m ඹ:mb ය:y ර:r ල:l ව:w ශ:s ෂ:s ස:s හ:h ළ:l ෆ:p".split(" ").map(x => x.split(":")));
const TA = Object.fromEntries("க:k ங:n ச:s ஜ:j ஞ:n ட:t ண:n த:t ந:n ப:p ம:m ய:y ர:r ல:l வ:w ழ:l ள:l ற:r ன:n ஷ:s ஸ:s ஹ:h".split(" ").map(x => x.split(":")));
const SIGN = { "ා": "a", "ැ": "a", "ෑ": "a", "ි": "i", "ී": "i", "ු": "u", "ූ": "u", "ෙ": "e", "ේ": "e", "ො": "o", "ෝ": "o", "ෛ": "ai", "ෞ": "au", "ෘ": "ru",
  "ா": "a", "ி": "i", "ீ": "i", "ு": "u", "ூ": "u", "ெ": "e", "ே": "e", "ை": "ai", "ொ": "o", "ோ": "o", "ௌ": "au" };
const VOWEL = { "අ": "a", "ආ": "a", "ඇ": "a", "ඈ": "a", "ඉ": "i", "ඊ": "i", "උ": "u", "ඌ": "u", "එ": "e", "ඒ": "e", "ඓ": "ai", "ඔ": "o", "ඕ": "o", "ඖ": "au",
  "அ": "a", "ஆ": "a", "இ": "i", "ஈ": "i", "உ": "u", "ஊ": "u", "எ": "e", "ஏ": "e", "ஐ": "ai", "ஒ": "o", "ஓ": "o", "ஔ": "au" };
const HAL = "්்";
export function key(s) {
  s = (s || "").normalize("NFC").toLowerCase().replace(/සිංහ/g, "සිංගෙ");   // කුලසිංහ is Kulasinghe
  let o = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i], k = SI[c] || TA[c];
    if (k) o += k + (SIGN[s[i + 1]] || HAL.includes(s[i + 1] || "x") ? "" : "a");
    else if (SIGN[c]) o += SIGN[c];
    else if (VOWEL[c]) o += VOWEL[c];
    else if (c === "ං") o += "n";
    else if (c >= "a" && c <= "z") o += c;
  }
  return o.replace(/([tdkgbpc])h/g, "$1").replace(/sh/g, "s").replace(/ck/g, "k").replace(/q/g, "k").replace(/x/g, "ks").replace(/[vw]/g, "w").replace(/z/g, "s").replace(/f/g, "p")
    .replace(/ee/g, "i").replace(/oo/g, "u").replace(/([a-z])\1+/g, "$1");
}
// ඇ is written "a" in some English names and "e" in others (ඇල්ල is Ella, ඇඹිලිපිටිය Embilipitiya, මැදවච්චිය Medawachchiya): both are tried.
export const keys = s => { const a = key(s), e = /[ඇඈැෑ]/.test(s || "") ? key(s.replace(/[ඇඈ]/g, "එ").replace(/[ැෑ]/g, "ෙ")) : a; return a === e ? [a] : [a, e]; };
// Officials split big villages into North, South, 1, 2…; people just say the village.
const DIR = /[\s\-–]*(\b(north|south|east|west|central|\d+|[ivx]+|[a-e])\b|උතුර|දකුණ|නැගෙනහිර|බටහිර|வடக்கு|தெற்கு|கிழக்கு|மேற்கு|மத்தி)[\s.\-–]*$/iu;
const plain = s => { let t = (s || "").replace(/\(.*?\)/g, "").trim(), p; do { p = t; t = t.replace(DIR, "").trim(); } while (t !== p && t); return t || p; };

const NEAR = {};
const near = (cost, ...groups) => { for (const g of groups) for (const a of g) for (const b of g) if (a !== b) NEAR[a + b] = cost; };
near(.6, "mn", "lr", "yi", "wu", "hk", "bw", "aeiou");
near(.35, "kg", "td", "pb", "scj", "ae", "ei", "ou", "au");
const skip = c => "aeiou".includes(c) ? .5 : c === "h" || c === "n" || c === "y" ? .7 : 1;
let row = new Float32Array(80), prev = new Float32Array(80);
export function distance(a, b, limit) {
  prev[0] = 0; for (let j = 1; j <= b.length; j++) prev[j] = prev[j - 1] + skip(b[j - 1]);
  for (let i = 1; i <= a.length; i++) {
    let best = row[0] = prev[0] + skip(a[i - 1]);
    for (let j = 1; j <= b.length; j++) {
      const x = a[i - 1], y = b[j - 1];
      row[j] = Math.min(prev[j - 1] + (x === y ? 0 : NEAR[x + y] ?? 1), prev[j] + skip(x), row[j - 1] + skip(y));
      if (row[j] < best) best = row[j];
    }
    if (best > limit) return Infinity;
    [row, prev] = [prev, row];
  }
  return prev[b.length];
}
export function buildIndex(rows) {
  return rows.map(([name, si, ta, district, , lat, lon, src, also = []]) => {
    const base = plain(name);
    return { name, si, ta, district, lat, lon, base, village: src === "o" || src === "g",
      keys: [...new Set([name, base, si, plain(si), ta, plain(ta), ...also].filter(Boolean).flatMap(keys))].filter(k => k.length > 1 && k.length < 78) };
  });
}
// People say "Colombo Fort" where the list only says "Fort". When the first or last word is a district's name, the
// other words are also looked up on their own, inside that district only.
let cities = null;
function withoutCity(text, index) {
  const w = text.trim().split(/\s+/);
  if (w.length < 2) return [];
  if (!cities) {
    cities = new Map();
    for (const p of index) {
      const d = p.district.replace(/_/g, " "), own = cities.get(p.district) || cities.set(p.district, new Set([key(d)])).get(p.district);
      if (p.name.toLowerCase() === d) for (const k of p.keys) own.add(k);
    }
  }
  const out = [];
  for (const [city, rest] of [[w[0], w.slice(1)], [w[w.length - 1], w.slice(0, -1)]]) {
    const c = key(city), rs = keys(rest.join(" ")).filter(r => r.length >= 3);
    if (!rs.length) continue;
    for (const [district, ks] of cities) for (const k of ks) {
      const len = Math.max(c.length, k.length);
      if (distance(c, k, len * .2) / len <= .2) { for (const r of rs) out.push({ q: r, district }); break; }
    }
  }
  return out;
}
// The places with the `n` closest names, best first, every part of each. Fewer when nothing else is close; none when nothing sounds like it.
export function match(text, index, n = 3) {
  text = text.replace(/[.,?!।]+/g, " ");
  const whole = key(text).slice(0, 60);
  if (whole.length < 2) return [];
  const best = new Map();
  const digits = /\d/.test(text);
  const look = (q, district, extra) => {
    for (const p of index) {
      if (district && p.district !== district) continue;
      let d = Infinity;
      for (const k of p.keys) {
        const len = Math.max(q.length, k.length);
        if (Math.abs(q.length - k.length) > len * .45) continue;
        d = Math.min(d, distance(q, k, len * .3) / len);
      }
      if (d > .3) continue;
      d += extra + (!digits && /^\d/.test(p.name) ? .08 : 0);   // "14 Canal" when no number was said
      // North, South, 1, 2 of one village sound the same: they stay together, under one entry
      const g = `${key(p.base)}|${p.district}`, s = d + (p.village ? .01 : 0) + (p.name === p.base ? 0 : .002);
      const e = best.get(g);
      if (!e) best.set(g, { d, s, all: [p] });
      else { if (!e.all.includes(p)) e.all.push(p); e.d = Math.min(e.d, d); e.s = Math.min(e.s, s); }
    }
  };
  for (const q of keys(text)) look(q.slice(0, 60), null, 0);
  for (const c of withoutCity(text, index)) look(c.q, c.district, .01);
  const r = [...best.values()].sort((a, b) => a.s - b.s);
  if (!r.length) return [];
  // the same name in several districts: show them all, because only the person knows which one
  const same = r.filter(x => x.d <= r[0].d + .001).length;
  const order = (a, b) => (b.name === b.base) - (a.name === a.base) || a.name.localeCompare(b.name, "en", { numeric: true });
  // the same name twice within 4 km (two of our lists have it) is one place to the person: keep the one with more names
  const twin = (a, b) => a.name === b.name && a.district === b.district && Math.hypot(a.lat - b.lat, a.lon - b.lon) < .035;
  const once = ps => ps.filter((p, i) => !ps.some((q, j) => j !== i && twin(p, q) && (q.keys.length > p.keys.length || (q.keys.length === p.keys.length && j < i))));
  return r.slice(0, Math.max(n, same)).flatMap(x => once(x.all.sort(order)).map(p => ({ ...p, d: x.d })));
}
