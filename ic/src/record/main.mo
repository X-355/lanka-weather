// The Weather Lab's forecast record.
//
// Each evening the site's forecast for the next day is added here as text (the district chances, as JSON).
// The rules are in the code, so nobody can bend them, including whoever runs the site:
//   * one entry per day, and it can never be changed or deleted (there is no method that does either);
//   * it must arrive before that day starts in Sri Lanka (00:00 UTC+05:30), so a forecast can't be written
//     after the rain is known; the time recorded is the Internet Computer's own consensus time;
//   * and no earlier than 36 hours before, so nobody can claim future days in advance;
//   * only the one writer key may add entries. The controllers choose that key; once the controllers are
//     removed (the plan, after testing), nothing about this canister can be changed by anyone.
import Map "mo:core/Map";
import Iter "mo:core/Iter";
import Text "mo:core/Text";
import Time "mo:core/Time";
import Int "mo:core/Int";
import Principal "mo:core/Principal";
import Result "mo:core/Result";
import Runtime "mo:core/Runtime";
import Day "lib/day";

actor {
  type Entry = { day : Text; forecast : Text; recordedAtNanos : Int; recordedBy : Principal };
  type HeaderField = (Text, Text);
  type HttpRequest = { url : Text; method : Text; body : Blob; headers : [HeaderField]; certificate_version : ?Nat16 };
  type HttpResponse = { status_code : Nat16; headers : [HeaderField]; body : Blob };

  let entries = Map.empty<Text, Entry>();
  var writer : ?Principal = null;

  transient let maxForecastChars = 50_000;
  transient let earliestNanos : Int = 36 * 3_600_000_000_000;

  // Controllers only: choose (or replace) the one key allowed to add entries.
  public shared ({ caller }) func setWriter(p : Principal) : async () {
    if (not caller.isController()) Runtime.trap("only a controller can choose the writer");
    writer := ?p;
  };

  // Add the forecast for `day` (YYYY-MM-DD). Returns the consensus time it was recorded at.
  public shared ({ caller }) func add(day : Text, forecast : Text) : async Result.Result<Int, Text> {
    if (?caller != writer) return #err("not the writer");
    let ?start = Day.startNanos(day) else return #err("day must be a real date written YYYY-MM-DD");
    let now = Time.now();
    if (now >= start) return #err("too late: " # day # " has already started in Sri Lanka");
    if (now < start - earliestNanos) return #err("too early: forecasts are accepted from 36 hours before the day starts");
    if (forecast.size() == 0 or forecast.size() > maxForecastChars) return #err("forecast text is empty or too long");
    switch (entries.get(day)) {
      case (?_) { return #err("already recorded: an entry can never be replaced") };
      case null {};
    };
    entries.add(day, { day; forecast; recordedAtNanos = now; recordedBy = caller });
    #ok(now);
  };

  public query func get(day : Text) : async ?Entry { entries.get(day) };

  // The same as get, but as an update call: the answer goes through consensus, so no single machine can fake it.
  public func getConfirmed(day : Text) : async ?Entry { entries.get(day) };

  public query func days() : async [Text] { entries.keys().toArray() };

  public query func writerKey() : async ?Principal { writer };

  // Plain web reads, for convenience (through the raw gateway, so not certified; use getConfirmed to check):
  //   /       → the list of days, as JSON
  //   /<day>  → that day's entry, as JSON
  public query func http_request(req : HttpRequest) : async HttpResponse {
    let path = (req.url.split(#char '?')).next() ?? "/";
    let headers = [("Content-Type", "application/json; charset=utf-8"), ("Access-Control-Allow-Origin", "*"), ("Cache-Control", "no-cache")];
    if (path == "/" or path == "") {
      let list = entries.keys().map(func d = "\"" # d # "\"").toArray();
      return { status_code = 200; headers; body = ("[" # Text.join(list.values(), ",") # "]").encodeUtf8() };
    };
    let key = (path.stripStart(#char '/')) ?? path;
    switch (entries.get(key)) {
      case (?e) {
        let body = "{\"day\":\"" # e.day # "\",\"recordedAtNanos\":" # e.recordedAtNanos.toText() # ",\"recordedBy\":\"" # e.recordedBy.toText() # "\",\"forecast\":" # e.forecast # "}";
        { status_code = 200; headers; body = body.encodeUtf8() };
      };
      case null { { status_code = 404; headers; body = "{\"error\":\"no entry for that day\"}".encodeUtf8() } };
    };
  };
};
