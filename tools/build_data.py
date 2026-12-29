"""Build the site's data files.

Merges the static Yahoo-era history (data/source/yahoo_seasons.json) with every
Sleeper season (fetched live from the public Sleeper API) and writes:

  data/league.js   - core data used on every page (managers, seasons, standings, brackets)
  data/details.js  - weekly matchups and draft picks (Sleeper era) for records/drafts pages

Usage (from the site folder):   python tools/build_data.py
No third-party packages needed. Run it after each week / at season end, then commit & push.
"""
import json
import os
import sys
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "source")
API = "https://api.sleeper.app/v1/"


def get(path):
    req = urllib.request.Request(API + path, headers={"User-Agent": "league-site-builder"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def load(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        return json.load(f)


def placements(winners, losers):
    """Final places from Sleeper brackets: winners bracket -> 1-6, consolation -> 7-12."""
    out = {}
    for bracket, offset in ((winners, 0), (losers, 6)):
        for m in bracket:
            p = m.get("p")
            if p and m.get("w") and m.get("l"):
                out[m["w"]] = offset + p
                out[m["l"]] = offset + p + 1
    return out


def pts(settings, key):
    return round(settings.get(key, 0) + settings.get(key + "_decimal", 0) / 100, 2)


def build_sleeper_season(league_id, cfg, by_sleeper):
    lg = get(f"league/{league_id}")
    users = {u["user_id"]: u for u in get(f"league/{league_id}/users")}
    rosters = get(f"league/{league_id}/rosters")
    winners = get(f"league/{league_id}/winners_bracket") or []
    losers = get(f"league/{league_id}/losers_bracket") or []
    year = int(lg["season"])
    complete = lg["status"] == "complete"
    s = lg["settings"]
    playoff_start = s.get("playoff_week_start") or 15

    roster_mgr, teams, unknown = {}, [], []
    for r in rosters:
        u = users.get(r["owner_id"], {})
        dn = (u.get("display_name") or "").strip()
        mid = by_sleeper.get(dn.lower()) or by_sleeper.get(r["owner_id"])
        if not mid:
            unknown.append(dn)
            mid = dn.lower() or f"roster-{r['roster_id']}"
        roster_mgr[r["roster_id"]] = mid
        st = r["settings"]
        mcfg = next((m for m in cfg["managers"] if m["id"] == mid), {})
        teams.append({
            "manager": mid,
            "team": mcfg.get("team") or (u.get("metadata") or {}).get("team_name") or dn,
            "w": st.get("wins", 0), "l": st.get("losses", 0), "t": st.get("ties", 0),
            "pf": pts(st, "fpts"), "pa": pts(st, "fpts_against"),
        })

    # Regular-season seed: wins, then points for (Sleeper's default tiebreak)
    for i, t in enumerate(sorted(teams, key=lambda t: (-t["w"], -t["pf"]))):
        t["seed"] = i + 1
    place = placements(winners, losers) if complete else {}
    for r in rosters:
        t = next(t for t in teams if t["manager"] == roster_mgr[r["roster_id"]])
        t["finish"] = place.get(r["roster_id"])
    teams.sort(key=lambda t: (t["finish"] or 99, t["seed"]))

    def conv(b):
        return [{"r": m["r"], "m": m["m"], "a": roster_mgr.get(m.get("t1")), "b": roster_mgr.get(m.get("t2")),
                 "w": roster_mgr.get(m.get("w")), "l": roster_mgr.get(m.get("l")), "p": m.get("p")} for m in b]

    # Weekly matchups -> games [week, mgrA, ptsA, mgrB, ptsB]
    games, last_week = [], s.get("last_scored_leg") or 0
    for wk in range(1, 19):
        ms = get(f"league/{league_id}/matchups/{wk}")
        pairs = {}
        for m in ms:
            if m.get("matchup_id") is None:
                continue
            pairs.setdefault(m["matchup_id"], []).append(m)
        for pair in pairs.values():
            if len(pair) != 2:
                continue
            a, b = pair
            if not (a.get("points") or b.get("points")):
                continue
            games.append([wk, roster_mgr[a["roster_id"]], round(a["points"] or 0, 2),
                          roster_mgr[b["roster_id"]], round(b["points"] or 0, 2)])

    # Draft (keepers flagged)
    picks, draft_order = [], []
    user_mgr = {r["owner_id"]: roster_mgr[r["roster_id"]] for r in rosters if r.get("owner_id")}
    for d in get(f"league/{league_id}/drafts"):
        order = d.get("draft_order") or {}
        if order:
            draft_order = [user_mgr.get(uid, "?") for uid, _ in sorted(order.items(), key=lambda kv: kv[1])]
        for p in get(f"draft/{d['draft_id']}/picks"):
            md = p.get("metadata") or {}
            picks.append([p["round"], p["pick_no"], roster_mgr.get(p.get("roster_id"), "?"),
                          f"{md.get('first_name', '')} {md.get('last_name', '')}".strip(),
                          md.get("position", ""), md.get("team", ""), 1 if p.get("is_keeper") else 0])

    season = {"year": year, "platform": "Sleeper", "leagueId": league_id,
              "status": "complete" if complete else "in_progress",
              "playoffWeekStart": playoff_start, "lastScoredWeek": last_week,
              "rosterMap": {str(k): v for k, v in roster_mgr.items()},
              "teams": teams, "playoffs": {"winners": conv(winners), "losers": conv(losers)}}
    details = {"year": year, "playoffWeekStart": playoff_start, "games": games, "draft": picks, "draftOrder": draft_order}
    return season, details, lg.get("previous_league_id"), unknown


def main():
    cfg = load("league.json")
    yahoo = load("yahoo_seasons.json")
    by_sleeper = {}
    for m in cfg["managers"]:
        for s in m.get("sleeper", []):
            by_sleeper[s.lower()] = m["id"]
    name_to_id = {m["name"]: m["id"] for m in cfg["managers"]}

    seasons, details = [], []
    for ys in yahoo["seasons"]:
        teams = []
        for t in ys["teams"]:
            t = dict(t)
            t["manager"] = name_to_id[t["manager"]]
            teams.append(t)
        seasons.append({"year": ys["year"], "platform": "Yahoo", "status": "complete", "teams": teams})

    lid, sleeper_seasons = cfg["currentSleeperLeagueId"], []
    while lid and lid != "0":
        season, det, lid, unknown = build_sleeper_season(lid, cfg, by_sleeper)
        if unknown:
            print(f"  ! {season['year']}: Sleeper users not in league.json managers: {unknown}")
        print(f"  {season['year']}: {season['status']}, {len(det['games'])} games, {len(det['draft'])} picks")
        sleeper_seasons.append(season)
        details.append(det)
    yahoo_years = {s["year"] for s in seasons}
    seasons += [s for s in sleeper_seasons if s["year"] not in yahoo_years]
    seasons.sort(key=lambda s: s["year"])
    details.sort(key=lambda d: d["year"])

    public_managers = [{k: m[k] for k in ("id", "name", "team") if k in m} for m in cfg["managers"]]
    core = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "league": {k: v for k, v in cfg.items() if k != "managers"},
        "managers": public_managers,
        "seasons": seasons,
    }
    data_dir = os.path.join(ROOT, "data")
    with open(os.path.join(data_dir, "league.js"), "w", encoding="utf-8") as f:
        f.write("// Generated by tools/build_data.py - do not edit by hand.\n")
        f.write("window.LEAGUE_DATA = " + json.dumps(core, separators=(",", ":")) + ";\n")
    with open(os.path.join(data_dir, "details.js"), "w", encoding="utf-8") as f:
        f.write("// Generated by tools/build_data.py - do not edit by hand.\n")
        f.write("window.LEAGUE_DETAILS = " + json.dumps(details, separators=(",", ":")) + ";\n")
    print(f"Wrote data/league.js ({len(seasons)} seasons) and data/details.js")


if __name__ == "__main__":
    sys.exit(main())
