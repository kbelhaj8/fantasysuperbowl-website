/* Shared widgets: playoff bracket, finish chart */
(function () {
  "use strict";
  const { esc, fmt, name, ordinal, tooltip } = window.FSB;

  /* Score lookup from weekly games: games = [[week, a, ap, b, bp], ...] */
  function scoreLookup(games) {
    const idx = {};
    for (const [wk, a, ap, b, bp] of games || []) { idx[`${wk}|${a}|${b}`] = [ap, bp]; idx[`${wk}|${b}|${a}`] = [bp, ap]; }
    return (wk, a, b) => idx[`${wk}|${a}|${b}`] || null;
  }

  /* Render the winners bracket for a season.
     season: {teams:[{manager, seed}], playoffs:{winners:[...]}, playoffWeekStart}
     games: weekly games array (optional, for scores) */
  function bracket(season, games) {
    const W = season.playoffs?.winners || [];
    if (!W.length) return `<p class="muted">No bracket data.</p>`;
    const seed = Object.fromEntries(season.teams.map((t) => [t.manager, t.seed]));
    const score = scoreLookup(games);
    const start = season.playoffWeekStart || 15;
    const match = (m, label) => {
      const wk = start + m.r - 1;
      const sc = m.a && m.b ? score(wk, m.a, m.b) : null;
      const side = (id, i) => {
        const cls = m.w ? (m.w === id ? "win" : "lose") : "";
        const nm = id ? `<span><span class="seed">${seed[id] ?? ""}</span>${esc(name(id))}</span>` : `<span class="muted">TBD</span>`;
        const pts = sc ? `<span class="pts num">${fmt(sc[i], 2)}</span>` : "";
        return `<div class="side ${cls}">${nm}${pts}</div>`;
      };
      return `<div class="match">${label ? `<div class="lbl">${label}</div>` : ""}${side(m.a, 0)}${side(m.b, 1)}</div>`;
    };
    const r1 = W.filter((m) => m.r === 1);
    const semis = W.filter((m) => m.r === 2 && !m.p);
    const fifth = W.find((m) => m.p === 5);
    const final = W.find((m) => m.p === 1);
    const third = W.find((m) => m.p === 3);
    return `<div class="bracket">
      <div class="round"><h4>Wild card · Wk ${start}</h4>${r1.map((m) => match(m)).join("")}</div>
      <div class="round"><h4>Semifinals · Wk ${start + 1}</h4>${semis.map((m) => match(m)).join("")}${fifth ? match(fifth, "5th place") : ""}</div>
      <div class="round"><h4>Finals · Wk ${start + 2}</h4>${final ? match(final, "Championship") : ""}${third ? match(third, "3rd place") : ""}</div>
    </div>`;
  }

  /* Finish-by-season chart (single series; 1st at top). points: [{year, finish}] */
  function finishChart(el, points, opts = {}) {
    if (!points.length) { el.innerHTML = `<p class="muted">No completed seasons yet.</p>`; return; }
    const years = opts.years || points.map((p) => p.year);
    const minY = Math.min(...years), maxY = Math.max(...years);
    const W = 720, H = 260, m = { t: 14, r: 16, b: 28, l: 40 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const x = (yr) => m.l + (maxY === minY ? iw / 2 : ((yr - minY) / (maxY - minY)) * iw);
    const y = (f) => m.t + ((f - 1) / 11) * ih;
    const ticksY = [1, 3, 6, 9, 12];
    const step = years.length > 12 ? 2 : 1;
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || "Final finish by season")}">`;
    for (const f of ticksY) svg += `<line class="grid-line" x1="${m.l}" x2="${W - m.r}" y1="${y(f)}" y2="${y(f)}"/><text class="axis-label" x="${m.l - 8}" y="${y(f) + 4}" text-anchor="end">${ordinal(f)}</text>`;
    // playoff cut line between 6th and 7th
    svg += `<line class="cut" x1="${m.l}" x2="${W - m.r}" y1="${y(6.5)}" y2="${y(6.5)}"/><text class="cut-label" x="${W - m.r}" y="${y(6.5) - 5}" text-anchor="end">playoff line</text>`;
    for (let yr = minY; yr <= maxY; yr += step) svg += `<text class="axis-label" x="${x(yr)}" y="${H - 8}" text-anchor="middle">${yr}</text>`;
    // line segments only between consecutive seasons
    const sorted = points.slice().sort((a, b) => a.year - b.year);
    let d = "";
    sorted.forEach((p, i) => { d += (i && p.year - sorted[i - 1].year === 1 ? "L" : "M") + x(p.year) + "," + y(p.finish); });
    svg += `<path class="series" d="${d}"/>`;
    sorted.forEach((p) => {
      svg += `<circle class="hit" r="14" cx="${x(p.year)}" cy="${y(p.finish)}" tabindex="0" data-year="${p.year}" data-finish="${p.finish}" aria-label="${p.year}: ${ordinal(p.finish)}"/>`;
      svg += `<circle class="pt" r="5" cx="${x(p.year)}" cy="${y(p.finish)}"/>`;
    });
    svg += `</svg>`;
    el.innerHTML = svg;
    el.classList.add("chart");
    const tip = tooltip(el);
    const show = (c) => {
      const svgEl = el.querySelector("svg"), r = svgEl.getBoundingClientRect(), s = r.width / W;
      const extra = opts.detail ? opts.detail(+c.dataset.year) : "";
      tip.show(+c.getAttribute("cx") * s, +c.getAttribute("cy") * s, [`${ordinal(+c.dataset.finish)} place`, `${c.dataset.year} season${extra ? " · " + extra : ""}`]);
    };
    el.querySelectorAll(".hit").forEach((c) => {
      c.addEventListener("pointerenter", () => show(c));
      c.addEventListener("focus", () => show(c));
      c.addEventListener("pointerleave", tip.hide);
      c.addEventListener("blur", tip.hide);
    });
  }

  Object.assign(window.FSB, { bracket, finishChart, scoreLookup });
})();
