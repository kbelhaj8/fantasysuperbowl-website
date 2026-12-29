(function () {
  "use strict";
  const { esc, name, qs, $ } = window.FSB;
  const DETAILS = (window.LEAGUE_DETAILS || []).filter((d) => d.draft.length);

  document.addEventListener("DOMContentLoaded", () => {
    if (!DETAILS.length) { $("#board").innerHTML = `<div class="empty">No draft data.</div>`; return; }
    const ysel = $("#year"), wsel = $("#who"), konly = $("#keepers-only");
    ysel.innerHTML = DETAILS.slice().reverse().map((d) => `<option value="${d.year}">${d.year}</option>`).join("");
    if (qs("year")) ysel.value = qs("year");
    const ids = [...new Set(DETAILS.flatMap((d) => d.draft.map((p) => p[2])))].sort((a, b) => name(a).localeCompare(name(b)));
    wsel.innerHTML += ids.map((id) => `<option value="${esc(id)}">${esc(name(id))}</option>`).join("");
    [ysel, wsel, konly].forEach((e) => e.addEventListener("change", render));
    render();
  });

  function render() {
    const d = DETAILS.find((x) => x.year === +$("#year").value);
    const who = $("#who").value, konly = $("#keepers-only").checked;
    const picks = d.draft; // [round, pick_no, mgr, player, pos, nflTeam, keeper]
    const n = picks.filter((p) => p[0] === 1).length || 12;
    const rounds = Math.max(...picks.map((p) => p[0]));
    const slotOf = (p) => { const i = (p[1] - 1) % n; return p[0] % 2 === 0 ? n - 1 - i : i; }; // snake
    // Column = draft slot, labelled with the slot's owner from Sleeper's draft order
    const owner = d.draftOrder && d.draftOrder.length === n ? d.draftOrder.slice() : Array(n);
    if (!d.draftOrder || d.draftOrder.length !== n) picks.filter((p) => p[0] === 1).forEach((p) => (owner[slotOf(p)] = p[2]));
    const cell = {};
    picks.forEach((p) => (cell[`${p[0]}|${slotOf(p)}`] = p));

    // Keepers summary
    const byMgr = {};
    picks.filter((p) => p[6]).forEach((p) => (byMgr[p[2]] ||= []).push(p));
    const order = Object.keys(byMgr).sort((a, b) => name(a).localeCompare(name(b)));
    $("#keepers").innerHTML = `<div class="section-head"><h2>${d.year} keepers</h2><span class="muted small">${picks.filter((p) => p[6]).length} players kept</span></div>
      <div class="grid grid-3">${order.filter((id) => !who || id === who).map((id) => `<div class="card" style="padding:1rem"><h3 style="margin-bottom:.4rem">${esc(name(id))}</h3>
        <table class="data small"><tbody>${byMgr[id].sort((a, b) => a[0] - b[0]).map((p) => `<tr><td style="padding:.3rem 0">${esc(p[3])} <span class="muted">${esc(p[4])}${p[5] ? " · " + esc(p[5]) : ""}</span></td><td class="num muted" style="padding:.3rem 0">Rd ${p[0]}</td></tr>`).join("")}</tbody></table></div>`).join("")}</div>`;

    let html = `<table class="board"><thead><tr><th class="rd">Rd</th>${owner.map((id, i) => `<th>${i + 1}. ${esc(name(id))}</th>`).join("")}</tr></thead><tbody>`;
    for (let r = 1; r <= rounds; r++) {
      html += `<tr><th class="rd">${r}</th>`;
      for (let sl = 0; sl < n; sl++) {
        const p = cell[`${r}|${sl}`];
        if (!p) { html += `<td></td>`; continue; }
        const dim = (who && p[2] !== who) || (konly && !p[6]);
        const traded = p[2] !== owner[sl];
        html += `<td class="pos-${esc(p[4])}${p[6] ? " k" : ""}${dim ? " dim" : ""}" title="${esc(`Pick ${p[1]} · ${p[3]} (${p[4]}${p[5] ? ", " + p[5] : ""}) · ${name(p[2])}${p[6] ? " · keeper" : ""}`)}">
          <div>${esc(p[3])}</div><div class="pos">${esc(p[4])}${p[5] ? " · " + esc(p[5]) : ""}${traded ? ` · <em>${esc(name(p[2]))}</em>` : ""}</div></td>`;
      }
      html += `</tr>`;
    }
    $("#board").innerHTML = html + `</tbody></table>`;
  }
})();
