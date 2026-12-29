(function () {
  "use strict";
  const { esc, fmt, pct, name, mgrLink, seasons, complete, careerStats, medal, trophies, makeSortable, bracket, qs, $ } = window.FSB;

  document.addEventListener("DOMContentLoaded", () => {
    // Trophy case
    const career = careerStats();
    const rows = Object.values(career).filter((c) => c.podiums > 0)
      .sort((a, b) => b.titles - a.titles || b.finals - a.finals || b.podiums - a.podiums || b.playoffs - a.playoffs);
    $("#trophy").innerHTML = `<div class="table-wrap"><table class="data" id="trophy-table"><thead><tr>
        <th data-sort="text">Manager</th><th class="num" data-sort="num" aria-sort="descending">Titles</th><th class="num" data-sort="num">2nd</th><th class="num" data-sort="num">3rd</th>
        <th class="num" data-sort="num">Playoffs</th><th class="num" data-sort="num">Seasons</th><th class="num" data-sort="num">Win %</th><th>Championship years</th></tr></thead>
      <tbody>${rows.map((c) => {
        const yrs = c.finishes.filter((f) => f.finish === 1).map((f) => f.year);
        const n2 = c.finishes.filter((f) => f.finish === 2).length, n3 = c.finishes.filter((f) => f.finish === 3).length;
        return `<tr><td>${mgrLink(c.id)} ${trophies(c.titles)}</td><td class="num" data-v="${c.titles * 1000 + n2 * 10 + n3}"><strong>${c.titles}</strong></td>
          <td class="num">${n2}</td><td class="num">${n3}</td><td class="num">${c.playoffs}</td><td class="num">${c.seasons}</td><td class="num" data-v="${c.winPct}">${pct(c.winPct)}</td>
          <td class="small muted">${yrs.join(", ") || "–"}</td></tr>`;
      }).join("")}</tbody></table></div>`;
    makeSortable($("#trophy-table"));

    // Champions grid
    $("#champs").innerHTML = complete.slice().reverse().map((s) => {
      const by = (f) => s.teams.find((t) => t.finish === f);
      const c = by(1);
      return `<div class="champ"><div class="yr">${s.year} <span class="badge">${s.platform}</span></div><div class="who">${mgrLink(c.manager)}</div><div class="team">${esc(c.team)} · ${c.w}-${c.l}</div>
        <div class="runners"><span>2nd · ${esc(name(by(2).manager))}</span><span>3rd · ${esc(name(by(3).manager))}</span></div></div>`;
    }).join("");

    // Season explorer
    const pick = $("#season-pick");
    pick.innerHTML = seasons.slice().reverse().map((s) => `<option value="${s.year}">${s.year}${s.status !== "complete" ? " (in progress)" : ""}</option>`).join("");
    const want = qs("season");
    pick.value = want && seasons.some((s) => s.year === +want) ? want : String(complete[complete.length - 1].year);
    pick.addEventListener("change", () => { renderSeason(+pick.value); history.replaceState(null, "", "?season=" + pick.value + "#season-section"); });
    renderSeason(+pick.value);
  });

  function renderSeason(year) {
    const s = seasons.find((x) => x.year === year);
    const det = (window.LEAGUE_DETAILS || []).find((d) => d.year === year);
    const done = s.status === "complete";
    const teams = s.teams.slice().sort((a, b) => done ? a.finish - b.finish : a.seed - b.seed);
    const maxPF = Math.max(...teams.map((t) => t.pf));
    $("#season-view").innerHTML = `
      <div class="table-wrap"><table class="data" id="season-table"><thead><tr>
        <th data-sort="num">${done ? "Finish" : "Seed"}</th><th data-sort="text">Manager</th><th class="num" data-sort="num">W-L</th><th class="num" data-sort="num">Win %</th>
        <th class="num" data-sort="num">Points for</th><th class="num" data-sort="num">Points against</th><th class="num" data-sort="num">Diff</th></tr></thead>
      <tbody>${teams.map((t, i) => {
        const g = t.w + t.l + (t.t || 0);
        return `<tr${done && i === 6 ? ' class="divider"' : ""}><td data-v="${done ? t.finish : t.seed}">${done ? medal(t.finish) : t.seed}</td>
          <td>${mgrLink(t.manager)}<span class="team-sub">${esc(t.team)}</span></td>
          <td class="num" data-v="${t.w}">${t.w}-${t.l}${t.t ? "-" + t.t : ""}</td><td class="num" data-v="${g ? t.w / g : 0}">${pct(g ? t.w / g : null)}</td>
          <td class="num" data-v="${t.pf}">${t.pf === maxPF ? "<strong>" + fmt(t.pf, 2) + "</strong>" : fmt(t.pf, 2)}</td><td class="num" data-v="${t.pa}">${fmt(t.pa, 2)}</td>
          <td class="num" data-v="${t.pf - t.pa}">${t.pf - t.pa > 0 ? "+" : ""}${fmt(t.pf - t.pa, 1)}</td></tr>`;
      }).join("")}</tbody></table></div>
      <p class="muted small" style="margin-top:.5rem">${done ? "Final placement after the playoffs and the consolation bracket. Places 1–6 are the playoff bracket." : "Season in progress, sorted by regular-season seed."} W-L, PF and PA are regular season only. Bold = most points scored.</p>
      ${s.playoffs ? `<div class="card" style="margin-top:1rem"><h3>Playoff bracket</h3>${bracket(s, det?.games)}</div>` : ""}`;
    makeSortable($("#season-table"));
  }
})();
