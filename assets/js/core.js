/* Fantasy Superbowl - shared helpers, stats engine, layout */
(function () {
  "use strict";
  const D = window.LEAGUE_DATA;
  const L = D.league;
  const POINTS = L.pointsByFinish;

  /* ---------- tiny utils ---------- */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (n, d = 0) => (n == null || isNaN(n) ? "–" : Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const pct = (x) => (x == null || isNaN(x) ? "–" : Math.round(x * 100) + "%");
  const ordinal = (n) => { if (n == null) return "–"; const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const qs = (k) => new URLSearchParams(location.search).get(k);

  /* ---------- data access ---------- */
  const managers = D.managers;
  const byId = Object.fromEntries(managers.map((m) => [m.id, m]));
  const mgr = (id) => byId[id] || { id, name: id, team: "" };
  const name = (id) => mgr(id).name;
  const seasons = D.seasons.slice().sort((a, b) => a.year - b.year);
  const complete = seasons.filter((s) => s.status === "complete");
  const current = seasons.find((s) => s.status !== "complete") || null;
  const latestYear = complete.length ? complete[complete.length - 1].year : null;
  const season = (y) => seasons.find((s) => s.year === +y);
  const pointsFor = (finish) => POINTS[finish] || 0;
  const champion = (s) => s.teams.find((t) => t.finish === 1);
  const mgrLink = (id, extra = "") => `<a href="manager.html?id=${encodeURIComponent(id)}"${extra}>${esc(name(id))}</a>`;

  /* ---------- career stats ---------- */
  function careerStats(uptoYear = Infinity, includeInProgress = false) {
    const out = {};
    for (const s of seasons) {
      if (s.year > uptoYear) continue;
      if (s.status !== "complete" && !includeInProgress) continue;
      for (const t of s.teams) {
        const c = (out[t.manager] ||= { id: t.manager, seasons: 0, w: 0, l: 0, t: 0, pf: 0, pa: 0, games: 0, titles: 0, finals: 0, podiums: 0, playoffs: 0, points: 0, years: [], finishes: [], best: null });
        c.seasons++; c.w += t.w; c.l += t.l; c.t += t.t || 0; c.pf += t.pf; c.pa += t.pa; c.games += t.w + t.l + (t.t || 0);
        c.years.push(s.year);
        if (t.finish) {
          c.finishes.push({ year: s.year, finish: t.finish });
          if (t.finish === 1) c.titles++;
          if (t.finish <= 2) c.finals++;
          if (t.finish <= 3) c.podiums++;
          if (t.finish <= 6) c.playoffs++;
          c.points += pointsFor(t.finish);
          if (c.best == null || t.finish < c.best) c.best = t.finish;
        }
      }
    }
    for (const c of Object.values(out)) {
      c.winPct = c.games ? (c.w + 0.5 * c.t) / c.games : null;
      c.ppg = c.games ? c.pf / c.games : null;
      c.first = Math.min(...c.years); c.last = Math.max(...c.years);
      c.active = !!(current ? current.teams.some((t) => t.manager === c.id) : seasons[seasons.length - 1].teams.some((t) => t.manager === c.id));
    }
    return out;
  }

  /* ---------- power rankings ----------
     mode: all | last10 | last5 | weighted
     weighted: most recent season x1.0, then -10% per season, 10 seasons max */
  function powerScores(asOf, mode) {
    const decay = L.weightedDecay ?? 0.1;
    const sc = {};
    for (const s of complete) {
      if (s.year > asOf) continue;
      const age = asOf - s.year;
      if (mode === "last5" && age >= 5) continue;
      if (mode === "last10" && age >= 10) continue;
      if (mode === "weighted" && age >= Math.round(1 / decay)) continue;
      const w = mode === "weighted" ? 1 - decay * age : 1;
      for (const t of s.teams) sc[t.manager] = (sc[t.manager] || 0) + Math.round(pointsFor(t.finish) * w);
    }
    return sc;
  }
  function rankings(asOf, mode) {
    const now = powerScores(asOf, mode);
    const prevYear = complete.filter((s) => s.year < asOf).map((s) => s.year).pop();
    const prev = prevYear ? powerScores(prevYear, mode) : null;
    const career = careerStats(asOf);
    const order = (sc) => Object.keys(sc).sort((a, b) => sc[b] - sc[a] || name(a).localeCompare(name(b)));
    const prevRank = {};
    if (prev) order(prev).filter((id) => prev[id] > 0).forEach((id, i) => (prevRank[id] = i + 1));
    // all-time shows everyone; windowed modes show anyone who played in the window
    let ids = Object.keys(now);
    if (mode !== "all") {
      ids = ids.filter((id) => now[id] > 0 || complete.some((s) => s.year <= asOf && asOf - s.year < (mode === "last5" ? 5 : 10) && s.teams.some((t) => t.manager === id)));
    }
    ids.sort((a, b) => now[b] - now[a] || (career[b]?.winPct || 0) - (career[a]?.winPct || 0));
    let lastScore = null, lastRank = 0;
    return ids.map((id, i) => {
      const rank = now[id] === lastScore ? lastRank : i + 1;
      lastScore = now[id]; lastRank = rank;
      return { id, rank, score: now[id], change: prev ? now[id] - (prev[id] || 0) : null, prevRank: prevRank[id] || null, career: career[id] };
    });
  }

  /* ---------- rendering helpers ---------- */
  function delta(v, unit = "") {
    if (v == null) return `<span class="delta flat">–</span>`;
    if (v === 0) return `<span class="delta flat">0</span>`;
    const up = v > 0;
    return `<span class="delta ${up ? "up" : "down"}" title="${up ? "Up" : "Down"} ${fmt(Math.abs(v))}${unit}">${up ? "▲" : "▼"} ${fmt(Math.abs(v))}${unit}</span>`;
  }
  function medal(finish) {
    if (finish >= 1 && finish <= 3) return `<span class="medal m${finish}" title="${ordinal(finish)} place">${finish}</span>`;
    return `<span class="muted">${ordinal(finish)}</span>`;
  }
  function trophies(n) { return n ? `<span class="trophies" title="${n} championship${n > 1 ? "s" : ""}">${"🏆".repeat(Math.min(n, 6))}</span>` : ""; }

  /* Sortable tables: <th data-sort="num|text" data-key="...">, rows carry data-<key> */
  function makeSortable(table) {
    const ths = $$("th[data-sort]", table);
    ths.forEach((th, idx) => {
      th.tabIndex = 0;
      const go = () => {
        const tbody = table.tBodies[0];
        const colIndex = Array.from(th.parentNode.children).indexOf(th);
        const isNum = th.dataset.sort === "num";
        const dir = th.getAttribute("aria-sort") === "descending" ? "ascending" : "descending";
        ths.forEach((o) => o.removeAttribute("aria-sort"));
        th.setAttribute("aria-sort", dir);
        const rows = Array.from(tbody.rows);
        const val = (r) => { const c = r.cells[colIndex]; const v = c.dataset.v ?? c.textContent.trim(); return isNum ? parseFloat(v) || 0 : v.toLowerCase(); };
        rows.sort((a, b) => { const x = val(a), y = val(b); const r = x < y ? -1 : x > y ? 1 : 0; return dir === "ascending" ? r : -r; });
        rows.forEach((r) => tbody.appendChild(r));
      };
      th.addEventListener("click", go);
      th.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
  }

  /* Shared tooltip for charts */
  function tooltip(container) {
    let tip = $(".tooltip", container);
    if (!tip) { tip = document.createElement("div"); tip.className = "tooltip"; tip.setAttribute("role", "status"); container.appendChild(tip); }
    return {
      show(x, y, lines) {
        tip.replaceChildren();
        lines.forEach((ln, i) => { const el = document.createElement(i === 0 ? "b" : "div"); el.textContent = ln; tip.appendChild(el); if (i === 0) tip.appendChild(document.createElement("br")); });
        tip.style.left = x + "px"; tip.style.top = y + "px"; tip.classList.add("show");
      },
      hide() { tip.classList.remove("show"); },
    };
  }

  /* ---------- layout ---------- */
  const NAV = [
    ["index.html", "Home", "home"],
    ["history.html", "History", "history"],
    ["rankings.html", "Rankings", "rankings"],
    ["managers.html", "Managers", "managers"],
    ["records.html", "Records", "records"],
    ["drafts.html", "Drafts", "drafts"],
    ["rules.html", "Rules", "rules"],
    ["rule-changes.html", "Rule Changes", "proposals"],
    ["waitlist.html", "Waitlist", "waitlist"],
  ];
  function layout() {
    const page = document.body.dataset.page;
    const header = $("#site-header");
    if (header) {
      header.className = "site-header";
      header.innerHTML = `<div class="wrap">
        <a class="brand" href="index.html"><img src="assets/img/superbowlicon2.png" alt="">${esc(L.name)}</a>
        <nav class="nav" id="nav" aria-label="Main">${NAV.map(([href, label, key]) => `<a href="${href}"${(key === page || (page === "manager" && key === "managers")) ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
        <button class="mode-toggle" type="button"></button>
        <button class="nav-toggle" aria-expanded="false" aria-controls="nav">☰ Menu</button>
      </div>`;
      $(".mode-toggle", header).addEventListener("click", () => window.FSBMode && FSBMode.toggle());
      if (window.FSBMode) FSBMode.apply();
      const btn = $(".nav-toggle", header), nav = $(".nav", header);
      btn.addEventListener("click", () => { const open = nav.classList.toggle("open"); btn.setAttribute("aria-expanded", open); });
    }
    const footer = $("#site-footer");
    if (footer) {
      footer.className = "site-footer";
      const sleeperId = current?.leagueId || L.currentSleeperLeagueId;
      footer.innerHTML = `<div class="wrap">
        <div><strong>${esc(L.name)}</strong><br>${esc(L.tagline || "")}</div>
        <div class="links">
          <a href="https://sleeper.com/leagues/${esc(sleeperId)}" rel="noopener"><img src="assets/img/sleepericon.png" alt="">League on Sleeper</a>
          <a href="${esc(L.yahooArchiveUrl)}" rel="noopener"><img src="assets/img/Yahooicon.png" alt="">Yahoo archives (2008–2021)</a>
        </div>
        <div class="small">Data updated ${esc(D.generatedAt.replace("T", " ").replace("Z", " UTC"))}</div>
      </div>`;
    }
  }

  window.FSB = { D, L, esc, fmt, pct, ordinal, $, $$, qs, managers, mgr, name, mgrLink, seasons, complete, current, latestYear, season, pointsFor, champion,
    careerStats, powerScores, rankings, delta, medal, trophies, makeSortable, tooltip };
  document.addEventListener("DOMContentLoaded", layout);
})();
