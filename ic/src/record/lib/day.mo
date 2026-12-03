// Dates for the forecast record: "YYYY-MM-DD" to the moment that day starts in Sri Lanka.
import Text "mo:core/Text";
module {
  // Sri Lanka is UTC+05:30 all year (no daylight saving).
  public let offsetNanos : Int = 19_800_000_000_000;
  let nanosPerDay : Int = 86_400_000_000_000;

  func digit(c : Char) : ?Int {
    var i = 0;
    for (d in "0123456789".toIter()) {
      if (d == c) return ?i;
      i += 1;
    };
    null;
  };

  func number(cs : [Char], from : Nat, count : Nat) : ?Int {
    var v : Int = 0;
    var i = from;
    while (i < from + count) {
      let ?x = digit(cs[i]) else return null;
      v := v * 10 + x;
      i += 1;
    };
    ?v;
  };

  func isLeap(y : Int) : Bool { (y % 4 == 0 and y % 100 != 0) or y % 400 == 0 };

  func daysInMonth(y : Int, m : Int) : Int {
    if (m == 2) { if (isLeap(y)) 29 else 28 } else if (m == 4 or m == 6 or m == 9 or m == 11) 30 else 31;
  };

  // Days since 1970-01-01 (proleptic Gregorian calendar).
  func daysFromCivil(y0 : Int, m : Int, d : Int) : Int {
    let y = if (m <= 2) y0 - 1 else y0;
    let era = y / 400;
    let yoe = y - era * 400;
    let mp = if (m > 2) m - 3 else m + 9;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468;
  };

  // The start of `day` (00:00 Sri Lanka time) in nanoseconds since 1970, or null if `day` isn't a real date
  // written exactly as YYYY-MM-DD between 2020 and 2999.
  public func startNanos(day : Text) : ?Int {
    let cs = day.toArray();
    if (cs.size() != 10 or cs[4] != '-' or cs[7] != '-') return null;
    let ?y = number(cs, 0, 4) else return null;
    let ?m = number(cs, 5, 2) else return null;
    let ?d = number(cs, 8, 2) else return null;
    if (y < 2020 or m < 1 or m > 12 or d < 1 or d > daysInMonth(y, m)) return null;
    ?(daysFromCivil(y, m, d) * nanosPerDay - offsetNanos);
  };
};
