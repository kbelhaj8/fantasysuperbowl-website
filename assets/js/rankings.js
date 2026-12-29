(function () {
  "use strict";
  const { L, fmt, pct, mgrLink, complete, latestYear, rankings, delta, makeSortable, ordinal, qs, $ } = window.FSB;
  const MODES = [
    ["weighted", "Weighted", "Recent seasons count more: the latest season counts 100%, then 90%, 80% … down to 10% for the 10th season back."],
    ["all", "All-time", "Every season since 2008, all counted equally."],
    ["last10", "Last 10 seasons", "The 10 most recent completed seasons, counted equally."],
    ["last5", "Last 5 seasons", "The 5 most recent completed seasons, counted equally."],
  ];
  let mode = MODES.some((m) => m[0] === qs("mode")) ? qs("mode") : "weighted";
  let asOf = latestYear;

  document.addEventListener("DOMContentLoaded", () => {
    $("#mode").innerHTML = MODES.map(([k, label]) => `<button type="button" data-mode="${k}" aria-pressed="${k === mode}">${label}</button>`).join("");
    $("#mode").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      mode = b.dataset.mode;
      $("#mode").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      history.replaceState(null, "", "?mode=" + mode);
      render();
    });
    const sel = $("#asof");
    sel.innerHTML = complete.slice().reverse().map((s) => `<option value="${s.year}">${s.year}</option>`).join("");
    sel.addEventListener("change", () => { asOf = +sel.value; render(); });

    $("#points-table").innerHTML = `<table class="data"><thead><tr><th>Final finish</th><th class="num">Points</th></tr></thead><tbody>
      ${[1, 2, 3, 4, 5, 6].map((f) => `<tr><td>${ordinal(f)}</td><td class="num">${fmt(L.pointsByFinish[f])}</td></tr>`).join("")}
      <tr><td>7th – 12th</td><td class="num">0</td></tr></tbody></table>`;
    render();
  });

  function render() {
    $("#mode-desc").textContent = MODES.find((m) => m[0] === mode)[2];
    const rows = rankings(asOf, mode);
    const max = Math.max(1, ...rows.map((r) => r.score));
    const showRankMove = rows.some((r) => r.prevRank);
    $("#table").innerHTML = `<div class="table-wrap"><table class="data" id="rk"><thead><tr>
        <th data-sort="num">Rank</th><th data-sort="text">Manager</th><th data-sort="num" aria-sort="descending">Score</th>
        <th class="num" data-sort="num">Change</th>${showRankMove ? `<th class="num" data-sort="num">Last year</th>` : ""}
        <th class="num" data-sort="num">Titles</th><th class="num" data-sort="num">Seasons</th><th class="num" data-sort="num">Win %</th></tr></thead>
      <tbody>${rows.map((r) => {
        const c = r.career || {};
        const mv = r.prevRank ? r.prevRank - r.rank : null;
        return `<tr><td class="rank" data-v="${r.rank}">${r.rank}</td><td>${mgrLink(r.id)}${c.active ? "" : ` <span class="badge">alumni</span>`}</td>
          <td data-v="${r.score}"><div class="barcell"><div class="bar" aria-hidden="true"><i style="width:${(r.score / max) * 100}%"></i></div><span class="val">${fmt(r.score)}</span></div></td>
          <td class="num" data-v="${r.change ?? 0}">${delta(r.change)}</td>
          ${showRankMove ? `<td class="num" data-v="${r.prevRank || 99}">${r.prevRank ? `#${r.prevRank} ${mv ? `<span class="delta ${mv > 0 ? "up" : "down"}" title="${mv > 0 ? "Up" : "Down"} ${Math.abs(mv)} place${Math.abs(mv) > 1 ? "s" : ""}">${mv > 0 ? "▲" : "▼"}${Math.abs(mv)}</span>` : ""}` : `<span class="muted">–</span>`}</td>` : ""}
          <td class="num">${c.titles || 0}</td><td class="num">${c.seasons || 0}</td><td class="num" data-v="${c.winPct || 0}">${pct(c.winPct)}</td></tr>`;
      }).join("")}</tbody></table></div>
      <p class="muted small" style="margin-top:.5rem">Through the ${asOf} season. Ties share a rank and are listed by win %.</p>`;
    makeSortable($("#rk"));
  }
})();
