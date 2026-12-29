(function () {
  "use strict";
  const F = window.FSB;
  const { esc, fmt, name, mgr, mgrLink, complete, current, careerStats, rankings, latestYear, champion, delta, bracket, $ } = F;

  document.addEventListener("DOMContentLoaded", () => {
    const career = careerStats();
    const ids = Object.keys(career);
    const topTitles = Math.max(...ids.map((id) => career[id].titles));
    const titleLeaders = ids.filter((id) => career[id].titles === topTitles);

    $("#hero-stats").innerHTML = `
      <div><b>${complete.length}</b><span>seasons on record</span></div>
      <div><b>${ids.length}</b><span>managers all-time</span></div>
      <div><b>${topTitles}</b><span>most titles (${titleLeaders.map((id) => esc(name(id))).join(", ")})</span></div>`;

    const last = complete[complete.length - 1];
    const ch = champion(last);
    $("#hero-champ").innerHTML = `<img src="assets/img/superbowlicon.png" alt="">
      <div><div class="label">${last.year} Champion</div>
      <div class="name">${esc(name(ch.manager))}</div>
      <div class="team">${esc(ch.team)} · ${ch.w}-${ch.l} regular season</div>
      <div class="team">${career[ch.manager].titles}× league champion</div></div>`;

    // Recent champions
    $("#recent-champs").innerHTML = complete.slice(-6).reverse().map((s) => {
      const by = (f) => s.teams.find((t) => t.finish === f);
      const c = by(1), r2 = by(2), r3 = by(3);
      return `<div class="champ"><div class="yr">${s.year}</div><div class="who">${mgrLink(c.manager)}</div><div class="team">${esc(c.team)}</div>
        <div class="runners"><span>2nd · ${esc(name(r2.manager))}</span><span>3rd · ${esc(name(r3.manager))}</span></div></div>`;
    }).join("");

    // Top 5 weighted power rankings
    const rk = rankings(latestYear, "weighted").slice(0, 5);
    const max = rk[0]?.score || 1;
    $("#top-ranks").innerHTML = `<table class="data compact-ranks"><tbody>${rk.map((r) => `<tr>
        <td class="rank">${r.rank}</td><td>${mgrLink(r.id)}</td>
        <td><div class="barcell"><div class="bar"><i style="width:${(r.score / max) * 100}%"></i></div><span class="val">${fmt(r.score)}</span></div></td>
        <td class="num">${delta(r.change)}</td></tr>`).join("")}</tbody></table>
        <p class="muted small" style="margin:.75rem 0 0">Through the ${latestYear} season. Change is vs. the year before.</p>`;

    renderCurrent();
  });

  /* ---------- Current season (live from Sleeper, falls back to snapshot) ---------- */
  function renderCurrent(live) {
    const el = $("#current");
    const s = live || current;
    if (!s) { el.remove(); return; }
    const standings = s.teams.slice().sort((a, b) => a.seed - b.seed);
    const det = (window.LEAGUE_DETAILS || []).find((d) => d.year === s.year);
    const games = live ? live.games : det?.games;
    const inPlayoffs = (s.lastScoredWeek || 0) >= (s.playoffWeekStart || 15) || s.playoffs?.winners?.some((m) => m.w);
    el.innerHTML = `<div class="section-head"><h2>${s.year} season</h2>
        <span>${live ? `<span class="badge live">Live from Sleeper</span>` : `<span class="badge">Snapshot · ${esc(F.D.generatedAt.slice(0, 10))}</span>`}
        <span class="badge">${s.status === "complete" ? "Final" : inPlayoffs ? "Playoffs" : "Regular season"}</span></span></div>
      <div class="grid">
        ${inPlayoffs ? `<div class="card"><h3>Playoff bracket</h3>${bracket(s, games)}</div>` : ""}
        <div class="card"><h3>Regular season standings</h3>
          <div class="table-wrap" style="box-shadow:none"><table class="data"><thead><tr><th>#</th><th>Manager</th><th class="num">W-L</th><th class="num">PF</th><th class="num">PA</th></tr></thead>
          <tbody>${standings.map((t, i) => `<tr${i === 6 ? ' class="divider"' : ""}><td class="rank">${t.seed}</td><td>${mgrLink(t.manager)}<span class="team-sub">${esc(t.team)}</span></td>
            <td class="num">${t.w}-${t.l}${t.t ? "-" + t.t : ""}</td><td class="num">${fmt(t.pf, 1)}</td><td class="num">${fmt(t.pa, 1)}</td></tr>`).join("")}</tbody></table></div>
          <p class="muted small" style="margin:.6rem 0 0">Top 6 make the playoffs. Seeds 1–2 get a first-round bye.</p>
        </div>
      </div>`;
    if (!live) fetchLive(s).then((ls) => ls && renderCurrent(ls)).catch(() => {});
  }

  async function fetchLive(snap) {
    const api = "https://api.sleeper.app/v1/league/" + snap.leagueId;
    const j = (p) => fetch(api + p).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
    const [lg, rosters, winners] = await Promise.all([j(""), j("/rosters"), j("/winners_bracket")]);
    const map = snap.rosterMap || {};
    const mid = (rid) => map[rid] || null;
    if (rosters.some((r) => !mid(r.roster_id))) return null; // roster changed since build; keep snapshot
    const st = lg.settings || {};
    const start = st.playoff_week_start || 15;
    const teams = rosters.map((r) => {
      const x = r.settings, prev = snap.teams.find((t) => t.manager === mid(r.roster_id)) || {};
      return { manager: mid(r.roster_id), team: prev.team || "", w: x.wins, l: x.losses, t: x.ties || 0,
        pf: x.fpts + (x.fpts_decimal || 0) / 100, pa: (x.fpts_against || 0) + (x.fpts_against_decimal || 0) / 100 };
    });
    teams.sort((a, b) => b.w - a.w || b.pf - a.pf).forEach((t, i) => (t.seed = i + 1));
    const conv = (m) => ({ r: m.r, m: m.m, a: mid(m.t1), b: mid(m.t2), w: mid(m.w), l: mid(m.l), p: m.p });
    // playoff week scores
    const weeks = [start, start + 1, start + 2];
    const games = [];
    const mus = await Promise.all(weeks.map((w) => j("/matchups/" + w).catch(() => [])));
    mus.forEach((ms, i) => {
      const pairs = {};
      ms.forEach((m) => m.matchup_id != null && (pairs[m.matchup_id] ||= []).push(m));
      Object.values(pairs).forEach((p) => p.length === 2 && (p[0].points || p[1].points) && games.push([weeks[i], mid(p[0].roster_id), p[0].points, mid(p[1].roster_id), p[1].points]));
    });
    return { ...snap, status: lg.status === "complete" ? "complete" : "in_progress", lastScoredWeek: st.last_scored_leg, playoffWeekStart: start,
      teams, playoffs: { winners: winners.map(conv) }, games };
  }
})();
