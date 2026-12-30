// Finds a school, club or ground by its spoken name. The list is in English, people speak Sinhala: "රාජකීය විද්‍යාලය" is
// Royal College. General words (College, විද්‍යාලය…) are left out, words with a different English name are translated,
// and the rest is compared by sound like the place names (match.js).
const { key, keys, distance } = await import("./match.js" + new URL(import.meta.url).search);

const set = s => new Set(s.split(/\s+/));
const GENERAL = set(`college school vidyalaya vidyalayam maha mv mmv ns int international central national boys boy secondary secondry high
  cricket club sports sport athletic ground grounds stadium recreation welfare and
  විද්‍යාලය විද්‍යාලයේ විද්යාලය විදුහල මහා මහාවිද්‍යාලය මධ්‍ය මධ්‍යම ජාතික පාසල පාසැල ඉස්කෝලේ ඉස්කෝලය කොලේජ් කොලෙජ් කොලේජය ස්කූල් ස්කූලය බාලක පිරිමි
  ජාත්‍යන්තර ඉන්ටර්නැෂනල් ඉන්ටනැෂනල් ක්‍රිකට් සමාජය සමාජයේ ක්ලබ් ක්ලබ් එක ක්‍රීඩා ක්‍රීඩාංගණය ක්‍රීඩාංගනය පිටිය පිට්ටනිය පිට්ටනි ග්‍රවුන්ඩ් ග්‍රවුන්ඩ්ස් ස්ටේඩියම් ස්පෝර්ට්ස්
  கல்லூரி வித்தியாலயம் மகா பாடசாலை மத்திய தேசிய`);
const INT = /\bint(ernational)?\b|ජාත්‍යන්තර|ඉන්ටර්?නැෂනල්/i;
const SAME = Object.entries({
  royal: "රාජකීය රෝයල් ரோயல்", st: "ශාන්ත සාන්ත සාන්තෝ සාන් සෙන්ට් සේන්ට් සෙන් ශාන් saint sent santa s புனித சென்", trinity: "ත්‍රිත්ව ට්‍රිනිටි", holy: "ශුද්ධවූ ශුද්ධ හෝලි",
  hindu: "හින්දු இந்து", buddhist: "බෞද්ධ", science: "විද්‍යා", tamil: "දෙමළ தமிழ்", muslim: "මුස්ලිම්", model: "ආදර්ශ", lyceum: "ලයිසියම් ලයිසියම ලයිසීයම්", army: "යුද්ධ හමුදා හමුදාව", navy: "නාවික", police: "පොලිස් පොලිසිය",
  peter: "පීතර පීටර්", john: "ජෝන් யோவான்", paul: "පාවුලු පෝල්", joseph: "ජෝශප් ජෝසප් ජෝසෆ් ජෝසප්ස් ජෝශප්ස්", mary: "මරියා මේරි", thomas: "තෝමස් තෝමස තෝමස්ගේ", anthony: "අන්තෝනි ඇන්තනි ඇන්ටනි අන්තෝනිගේ", sebastian: "සෙබස්තියන් සෙබස්තියානු", king: "කිං", prince: "ප්‍රින්ස්", president: "ප්‍රෙසිඩන්ට්", of: "ඔෆ් ඔෆ්ෆ්", wales: "වේල්ස්",
  kandy: "නුවර මහනුවර", colombo: "කොළඹ கொழும்பு", negombo: "මීගමුව මීගමු", jaffna: "යාපනය யாழ்ப்பாணம் யாழ்", chilaw: "හලාවත", batticaloa: "මඩකලපුව", galle: "ගාල්ල ගාලු",
}).flatMap(([en, s]) => s.split(" ").map(w => [w, en]));
const LETTER = Object.fromEntries("ඒ:a බී:b සී:c ඩී:d ඊ:e එෆ්:f ජී:g එච්:h ඒච්:h අයි:i ජේ:j කේ:k එල්:l එම්:m එන්:n ඕ:o පී:p ක්‍යූ:q ආර්:r එස්:s ටී:t යූ:u වී:v ඩබ්ලිව්:w ඩබ්ලිව්:w එක්ස්:x වයි:y".split(" ").map(x => x.split(":")));
const bare = w => w.normalize("NFC").replace(/\u200d/g, "");
const WORD = new Map(SAME.map(([w, en]) => [bare(w), en])), LET = new Map(Object.entries(LETTER).map(([w, l]) => [bare(w), l])), DROP = new Set([...GENERAL].map(bare));

// Titles and initials are often left out: "Kulasinghe College" for Dr. Kulasinghe College, "Rahula" for Sri Rahula.
const TITLE = set("dr doctor sir prof professor rev ven hon sri mr de ඩොක්ටර් දොස්තර ආචාර්ය ආචාර්‍ය වෛද්‍ය මහාචාර්ය සර් ශ්‍රීමත් ශ්‍රී සිරි පූජ්‍ය ගරු டாக்டர் கலாநிதி சர் ஸ்ரீ ශ්රී".normalize("NFC"));
const TITLES = new Set([...TITLE].map(bare));
const short = ws => { const r = ws.filter(x => x.length > 1 && !TITLES.has(x)); return r.length && r.join("").length >= 4 && r.length < ws.length ? r : null; };

// the words that count, in one spelling
function core(text) {
  const w = (text || "").toLowerCase().replace(/['’]s?\b/g, "").replace(/\(.*?\)/g, " ").replace(/[.,&/–\-?!।\d]+/g, " ").trim().split(/\s+/).map(bare).filter(Boolean);
  const out = [];
  for (const x of w) {
    const l = LET.get(x) || (/^[a-z]$/.test(x) ? x : null);
    if (l) out.push(l); else if (WORD.has(x)) out.push(WORD.get(x)); else if (!DROP.has(x)) out.push(x);
  }
  return out.length ? out : w;
}
const letters = ws => { const a = ws.join(""); return ws.length > 1 && ws.every(x => x.length === 1) ? a : null; };

export function buildSchools(rows) {   // rows: [{ name, town, district, lat, lon, ages }]
  return rows.map(s => {
    const c = core(s.name), t = core(s.town.split(",")[0]), nm = c.join(" "), tn = t.join(" "), sh = short(c)?.join(" ");
    const has = nm.split(" ").some(x => t.includes(x));
    return { ...s, item: s, int: INT.test(s.name), acro: (s.name.match(/\b[A-Z]{3}\b/) || [""])[0].toLowerCase(),
      keys: [...new Set([nm, ...(has ? [] : [`${nm} ${tn}`, `${tn} ${nm}`]), ...(sh ? [sh, ...(has ? [] : [`${sh} ${tn}`, `${tn} ${sh}`])] : [])].map(key))].filter(k => k.length > 1 && k.length < 78) };
  });
}
export function matchSchools(text, index, n = 3) {
  const c = core(text), a = letters(c), full = keys(c.join(" ")), sh = short(c), qs = [...full, ...(sh ? keys(sh.join(" ")) : [])].map(q => q.slice(0, 60)), wantInt = INT.test(text);
  const hits = [];
  for (const s of index) {
    if (a && s.acro === a) { hits.push({ ...s, d: 0 }); continue; }
    let d = Infinity, cut = false;   // cut: matched only without the title or initials that were said
    for (const [n, q] of qs.entries()) if (q.length >= 3) for (const [i, k] of s.keys.entries()) {
      const len = Math.max(q.length, k.length);
      if (Math.abs(q.length - k.length) > len * .45) continue;
      const x = distance(q, k, len * .28) / len + (i ? .001 : 0);
      if (x < d) { d = x; cut = n >= full.length; }
    }
    if (d < .05) d = 0;   // Senanayake and Senanayaka, Bandaranaike and Bandaranayake: one name, two spellings
    if (cut) d += .005;
    if (d <= .28) hits.push({ ...s, d: d + (s.int === wantInt ? 0 : .03) });
  }
  // the same name in many towns: the schools with more age-group teams on the list come first
  const teams = h => (h.ages.match(/U\d+/g) || []).length;
  hits.sort((x, y) => x.d - y.d || teams(y) - teams(x) || x.name.localeCompare(y.name) || x.town.localeCompare(y.town));
  const names = [...new Set(hits.map(h => key(core(h.name).join(" "))))].slice(0, n);
  return hits.filter(h => h.d <= .02 || names.includes(key(core(h.name).join(" "))));
}
