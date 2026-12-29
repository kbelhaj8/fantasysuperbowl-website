(function () {
  "use strict";
  const F = window.FSB;
  const { esc, fmt, pct, ordinal, mgr, name, mgrLink, seasons, complete, current, latestYear, careerStats, rankings, pointsFor, medal, trophies, finishChart, makeSortable, qs, $ } = F;

  document.addEventListener("DOMContentLoaded", () => {
    const id = qs("id");
    const el = $("#profile");
    const m = F.managers.find((x) => x.id === id);
    if (!m) { el.innerHTML = `<div class="empty">Manager not found. <a href="managers.html">See all managers</a>.</div>`; return; }
    document.title = `${m.name} · Fantasy Superbowl League`;

    const c = careerStats()[id] || { seasons: 0, w: 0, l: 0, titles: 0, playoffs: 0, finishes: [], years: [] };
    const all = careerStats(Infinity, true)[id];
    const rk = (mode) => rankings(latestYear, mode).find((r) => r.id === id);
    const rw = rk("weighted"), ra = rk("all");
    const mySeasons = seasons.filter((s) => s.teams.some((t) => t.manager === id));
    const active = current ? current.teams.some((t) => t.manager === id) : false;

    // Sleeper-era game log for this manager
    const details = window.LEAGUE_DETAILS || [];
    const games = [];
    for (const d of details) for (const [wk, a, ap, b, bp] of d.games) {
      if (a === id) games.push({ year: d.year, wk, opp: b, pf: ap, pa: bp, po: wk >= d.playoffWeekStart });
      else if (b === id) games.push({ year: d.year, wk, opp: a, pf: bp, pa: ap, po: wk >= d.playoffWeekStart });
    }
    const best = games.slice().sort((a, b) => b.pf - a.pf)[0];

    el.innerHTML = `
      <div class="page-title"><p style="margin:0 0 .25rem"><a href="managers.html">← All managers</a></p>
        <h1>${esc(m.name)} ${trophies(c.titles)}</h1>
        <p>${esc(m.team)} · ${all ? `${all.seasons} season${all.seasons > 1 ? "s" : ""} (${all.first}–${active ? "now" : all.last})` : ""} ${active ? `<span class="badge live">Active</span>` : `<span class="badge">Alumni</span>`}</p></div>

      <section class="grid grid-4 section">
        <div class="tile"><div class="k">Championships</div><div class="v">${c.titles}</div><div class="s">${c.finishes.filter((f) => f.finish === 1).map((f) => f.year).join(", ") || "Still chasing"}</div></div>
        <div class="tile"><div class="k">Playoff trips</div><div class="v">${c.playoffs}</div><div class="s">of ${c.seasons} completed season${c.seasons === 1 ? "" : "s"}</div></div>
        <div class="tile"><div class="k">Regular season</div><div class="v">${all ? `${all.w}-${all.l}` : "–"}</div><div class="s">${all ? pct(all.winPct) + " win rate" : ""}</div></div>
        <div class="tile"><div class="k">Power ranking</div><div class="v">${rw ? "#" + rw.rank : "–"}</div><div class="s">Weighted · all-time #${ra ? ra.rank : "–"} (${fmt(ra?.score || 0)} pts)</div></div>
        <div class="tile"><div class="k">Best finish</div><div class="v">${c.best ? ordinal(c.best) : "–"}</div><div class="s">${c.best ? c.finishes.filter((f) => f.finish === c.best).map((f) => f.year).join(", ") : ""}</div></div>
        <div class="tile"><div class="k">Points per game</div><div class="v">${all ? fmt(all.ppg, 1) : "–"}</div><div class="s">Regular season, career</div></div>
        ${best ? `<div class="tile"><div class="k">Best week (Sleeper era)</div><div class="v">${fmt(best.pf, 2)}</div><div class="s">${best.year} wk ${best.wk} vs ${esc(name(best.opp))}</div></div>` : ""}
      </section>

      <section class="card section"><h3>Final finish by season</h3><div id="chart"></div></section>

      <section class="section"><div class="section-head"><h2>Season by season</h2></div>
        <div class="table-wrap"><table class="data" id="seasons-table"><thead><tr><th data-sort="num">Season</th><th data-sort="text">Team</th><th data-sort="num">Finish</th>
          <th class="num" data-sort="num">Seed</th><th class="num" data-sort="num">W-L</th><th class="num" data-sort="num">PF</th><th class="num" data-sort="num">PA</th><th class="num" data-sort="num">Ranking pts</th></tr></thead>
        <tbody>${mySeasons.slice().reverse().map((s) => {
          const t = s.teams.find((x) => x.manager === id);
          const seed = t.seed ?? (s.teams.slice().sort((a, b) => b.w - a.w || b.pf - a.pf).findIndex((x) => x.manager === id) + 1);
          return `<tr><td data-v="${s.year}"><a href="history.html?season=${s.year}#season-section">${s.year}</a></td><td>${esc(t.team)}</td>
            <td data-v="${t.finish || 99}">${t.finish ? medal(t.finish) : `<span class="badge">In progress</span>`}</td><td class="num">${seed}</td>
            <td class="num" data-v="${t.w}">${t.w}-${t.l}</td><td class="num" data-v="${t.pf}">${fmt(t.pf, 2)}</td><td class="num" data-v="${t.pa}">${fmt(t.pa, 2)}</td>
            <td class="num">${t.finish ? fmt(pointsFor(t.finish)) : "–"}</td></tr>`;
        }).join("")}</tbody></table></div>
        <p class="muted small" style="margin-top:.5rem">Seed = regular-season standing (wins, then points for).</p></section>

      ${games.length ? `<section class="section"><div class="section-head"><h2>Head-to-head</h2><span class="muted small">Sleeper era (2022–present), every game including playoffs</span></div><div id="h2h"></div></section>` : ""}
      <section class="section" id="keepers-sec"></section>`;

    finishChart($("#chart"), c.finishes, {
      years: complete.map((s) => s.year), label: `${m.name}: final finish by season`,
      detail: (yr) => { const t = seasons.find((s) => s.year === yr).teams.find((x) => x.manager === id); return `${t.w}-${t.l}`; },
    });
    makeSortable($("#seasons-table"));

    if (games.length) {
      const h = {};
      for (const g of games) {
        const r = (h[g.opp] ||= { opp: g.opp, w: 0, l: 0, t: 0, pf: 0, pa: 0, n: 0, pw: 0, pl: 0 });
        const res = g.pf > g.pa ? "w" : g.pf < g.pa ? "l" : "t";
        r[res]++; r.n++; r.pf += g.pf; r.pa += g.pa;
        if (g.po) res === "w" ? r.pw++ : res === "l" && r.pl++;
      }
      const rows = Object.values(h).sort((a, b) => (b.w - b.l) - (a.w - a.l) || b.n - a.n);
      $("#h2h").innerHTML = `<div class="table-wrap"><table class="data" id="h2h-table"><thead><tr><th data-sort="text">Opponent</th><th class="num" data-sort="num">Games</th>
        <th class="num" data-sort="num">Record</th><th class="num" data-sort="num">Win %</th><th class="num" data-sort="num">Avg margin</th><th class="num" data-sort="num">Playoff W-L</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td>${mgrLink(r.opp)}</td><td class="num">${r.n}</td><td class="num" data-v="${r.w - r.l}">${r.w}-${r.l}${r.t ? "-" + r.t : ""}</td>
          <td class="num" data-v="${r.w / r.n}">${pct(r.w / r.n)}</td><td class="num" data-v="${(r.pf - r.pa) / r.n}">${(r.pf - r.pa) / r.n > 0 ? "+" : ""}${fmt((r.pf - r.pa) / r.n, 1)}</td>
          <td class="num" data-v="${r.pw - r.pl}">${r.pw || r.pl ? `${r.pw}-${r.pl}` : "–"}</td></tr>`).join("")}</tbody></table></div>`;
      makeSortable($("#h2h-table"));
    }

    // Keepers by year
    const kp = details.map((d) => ({ year: d.year, list: d.draft.filter((p) => p[2] === id && p[6]) })).filter((x) => x.list.length).reverse();
    if (kp.length) {
      $("#keepers-sec").innerHTML = `<div class="section-head"><h2>Keepers</h2><a href="drafts.html" class="small">All drafts →</a></div>
        <div class="grid grid-3">${kp.map((k) => `<div class="card"><h3>${k.year}</h3><table class="data small"><tbody>${k.list.map((p) =>
          `<tr><td>${esc(p[3])} <span class="muted">${esc(p[4])}${p[5] ? " · " + esc(p[5]) : ""}</span></td><td class="num muted">Rd ${p[0]}</td></tr>`).join("")}</tbody></table></div>`).join("")}</div>`;
    }
  });
})();
