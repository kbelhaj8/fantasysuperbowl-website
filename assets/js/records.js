(function () {
  "use strict";
  const { esc, fmt, pct, name, mgrLink, complete, careerStats, $ } = window.FSB;
  const TOP = 5;

  const list = (title, sub, rows, valFmt) => `<div class="card"><h3 style="margin-bottom:.15rem">${title}</h3><p class="muted small" style="margin-bottom:.5rem">${sub}</p>
    <table class="data"><tbody>${rows.slice(0, TOP).map((r, i) => `<tr><td class="rank">${i + 1}</td><td>${r.who}${r.ctx ? `<span class="team-sub">${r.ctx}</span>` : ""}</td><td class="num"><strong>${valFmt(r.v)}</strong></td></tr>`).join("")}</tbody></table></div>`;

  document.addEventListener("DOMContentLoaded", () => {
    // ---- single season (completed seasons; per-game so 13- and 14-game seasons compare fairly)
    const ss = [];
    for (const s of complete) for (const t of s.teams) {
      const g = t.w + t.l + (t.t || 0);
      ss.push({ ...t, year: s.year, g, ppg: t.pf / g, papg: t.pa / g, wp: t.w / g, diff: (t.pf - t.pa) / g });
    }
    const who = (r) => `${mgrLink(r.manager)} <span class="muted">· ${r.year}</span>`;
    const by = (key, dir = -1, filter = () => true) => ss.filter(filter).sort((a, b) => dir * (a[key] - b[key]) || b.year - a.year).map((r) => ({ who: who(r), ctx: `${r.w}-${r.l} · finished ${r.finish}${["th", "st", "nd", "rd"][r.finish] || "th"}`, v: r[key] }));
    const champs = ss.filter((r) => r.finish === 1);

    // ---- career
    const car = Object.values(careerStats());
    const cby = (key, filter = () => true, ctx = (c) => `${c.seasons} seasons`) => car.filter(filter).sort((a, b) => b[key] - a[key] || b.winPct - a.winPct).map((c) => ({ who: mgrLink(c.id), ctx: ctx(c), v: c[key] }));

    // ---- weekly (Sleeper era)
    const games = [];
    for (const d of window.LEAGUE_DETAILS || []) for (const [wk, a, ap, b, bp] of d.games) {
      const po = wk >= d.playoffWeekStart;
      games.push({ year: d.year, wk, a, ap, b, bp, po });
    }
    const sides = games.flatMap((g) => [{ ...g, me: g.a, pts: g.ap, opp: g.b, opts: g.bp }, { ...g, me: g.b, pts: g.bp, opp: g.a, opts: g.ap }]);
    const wkCtx = (g) => `${g.year} wk ${g.wk}${g.po ? " (playoffs)" : ""}`;
    const sideRow = (g) => ({ who: `${mgrLink(g.me)} <span class="muted">vs ${esc(name(g.opp))}</span>`, ctx: `${wkCtx(g)} · ${fmt(g.pts, 2)}–${fmt(g.opts, 2)}`, v: g.pts });
    const years = (window.LEAGUE_DETAILS || []).map((d) => d.year);
    const span = years.length ? `${Math.min(...years)}–${Math.max(...years)}` : "";

    const f0 = (v) => fmt(v), f1 = (v) => fmt(v, 1), f2 = (v) => fmt(v, 2), fp = (v) => pct(v);
    $("#records").innerHTML = `
      <section class="section"><div class="section-head"><h2>Single season</h2><span class="muted small">Regular season · per-game figures, since season lengths changed (13 games on Yahoo, 14 on Sleeper)</span></div>
      <div class="grid grid-3">
        ${list("Best record", "Regular-season win %", by("wp"), fp)}
        ${list("Most points per game", "Regular season", by("ppg"), f1)}
        ${list("Best point differential", "Per game", by("diff"), (v) => "+" + fmt(v, 1))}
        ${list("Stingiest schedule", "Fewest points against per game", by("papg", 1), f1)}
        ${list("Toughest schedule", "Most points against per game", by("papg"), f1)}
        ${list("Worst record", "Regular-season win %", by("wp", 1), fp)}
        ${list("Fewest points per game", "Regular season", by("ppg", 1), f1)}
        ${list("Unlikeliest champion", "Champions with the worst regular-season win %", champs.sort((a, b) => a.wp - b.wp).map((r) => ({ who: who(r), ctx: `${r.w}-${r.l} regular season`, v: r.wp })), fp)}
        ${list("Best team without a title", "Highest win % that didn’t win it all", ss.filter((r) => r.finish !== 1).sort((a, b) => b.wp - a.wp || b.ppg - a.ppg).map((r) => ({ who: who(r), ctx: `${r.w}-${r.l} · finished ${r.finish}${["th", "st", "nd", "rd"][r.finish] || "th"}`, v: r.wp })), fp)}
      </div></section>

      <section class="section"><div class="section-head"><h2>Career</h2><span class="muted small">Completed seasons since 2008</span></div>
      <div class="grid grid-3">
        ${list("Most championships", "League titles", cby("titles"), f0)}
        ${list("Most finals", "Top-2 finishes", cby("finals"), f0)}
        ${list("Most playoff trips", "Top-6 finishes", cby("playoffs"), f0)}
        ${list("Most regular-season wins", "Career", cby("w", () => true, (c) => `${c.w}-${c.l} in ${c.seasons} seasons`), f0)}
        ${list("Best career win %", "Minimum 5 seasons", cby("winPct", (c) => c.seasons >= 5, (c) => `${c.w}-${c.l} in ${c.seasons} seasons`), fp)}
        ${list("Most seasons", "Longest-tenured managers", cby("seasons", () => true, (c) => `${c.first}–${c.last}`), f0)}
      </div></section>

      ${games.length ? `<section class="section"><div class="section-head"><h2>Weekly</h2><span class="muted small">Sleeper era (${span}), every game including playoffs</span></div>
      <div class="grid grid-3">
        ${list("Highest score", "Single week", sides.slice().sort((a, b) => b.pts - a.pts).map(sideRow), f2)}
        ${list("Lowest score", "Single week", sides.slice().sort((a, b) => a.pts - b.pts).map(sideRow), f2)}
        ${list("Biggest blowout", "Margin of victory", sides.filter((g) => g.pts > g.opts).sort((a, b) => (b.pts - b.opts) - (a.pts - a.opts)).map((g) => ({ ...sideRow(g), v: g.pts - g.opts })), f2)}
        ${list("Closest game", "Smallest margin of victory", sides.filter((g) => g.pts > g.opts).sort((a, b) => (a.pts - a.opts) - (b.pts - b.opts)).map((g) => ({ ...sideRow(g), v: g.pts - g.opts })), f2)}
        ${list("Highest score in a loss", "Tough luck", sides.filter((g) => g.pts < g.opts).sort((a, b) => b.pts - a.pts).map(sideRow), f2)}
        ${list("Lowest score in a win", "Lucky week", sides.filter((g) => g.pts > g.opts).sort((a, b) => a.pts - b.pts).map(sideRow), f2)}
      </div></section>` : ""}`;
  });
})();
