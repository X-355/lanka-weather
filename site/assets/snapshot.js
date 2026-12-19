// Shared "live" data published by GitHub Actions every 3 hours (see lankaweather/snapshots.py).
// Returns the parsed file if it exists and is fresh enough, else null so the caller can ask the service directly.
export async function snapshot(name, maxAgeHours = 6) {
  try {
    const r = await fetch(`data/live/${name}.json`, { cache: "no-cache" });
    if (!r.ok) return null;
    const j = await r.json();
    const age = (Date.now() - Date.parse(j.generated)) / 3600e3;
    // Same Sri Lankan calendar day only: a copy made at 23:58 still starts on yesterday, and pages that call
    // its first day "Today" would be a day out until the next refresh (seen 20 Dec 2026, 00:20).
    const slDay = t => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
    return age >= 0 && age <= maxAgeHours && slDay(Date.parse(j.generated)) === slDay(Date.now()) ? j : null;
  } catch (e) {
    return null;
  }
}
