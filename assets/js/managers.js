(function () {
  "use strict";
  const { esc, pct, ordinal, mgr, careerStats, current, trophies, $ } = window.FSB;

  document.addEventListener("DOMContentLoaded", () => {
    const career = careerStats(Infinity, true); // include in-progress season for membership/record
    const done = careerStats();                 // completed seasons for finishes
    const all = Object.values(career).sort((a, b) => (done[b.id]?.titles || 0) - (done[a.id]?.titles || 0) || b.seasons - a.seasons || a.id.localeCompare(b.id));
    const card = (c) => {
      const m = mgr(c.id), d = done[c.id] || { titles: 0, playoffs: 0, best: null };
      const span = c.first === c.last ? c.first : `${c.first}–${c.last === (current?.year) ? "now" : c.last}`;
      return `<a class="mgr" href="manager.html?id=${encodeURIComponent(c.id)}">
        <div class="nm">${esc(m.name)} ${trophies(d.titles)}</div>
        <div class="tm">${esc(m.team)} · ${span}</div>
        <div class="line"><span class="badge">${c.seasons} season${c.seasons > 1 ? "s" : ""}</span><span class="badge">${c.w}-${c.l} · ${pct(c.winPct)}</span>
        ${d.best ? `<span class="badge${d.best === 1 ? " gold" : ""}">Best: ${ordinal(d.best)}</span>` : `<span class="badge">New</span>`}
        ${d.playoffs ? `<span class="badge">${d.playoffs}× playoffs</span>` : ""}</div></a>`;
    };
    $("#active").innerHTML = all.filter((c) => c.active).map(card).join("");
    $("#alumni").innerHTML = all.filter((c) => !c.active).map(card).join("");
  });
})();
