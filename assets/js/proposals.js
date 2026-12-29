/* Rule-change proposals: submit form, how-it-works, proposal board, commish mode.
   Data lives in Firebase Firestore (collection "proposals"), read and written through its REST API.
   Until Firebase is configured in data/rule-changes.js, sample proposals are shown instead.
   Commish mode: open rule-changes.html?commish=1 once (remembered in this browser; ?commish=0 turns it off). */
(function () {
  const { esc, $, qs, current, name } = FSB;
  const C = window.RULE_CHANGES || {};
  const FB = C.firebase || {};
  const LIVE = !!(FB.apiKey && FB.projectId);
  const el = $("#proposals");

  /* ---------- commish mode flag ---------- */
  let COMMISH = false;
  try {
    const q = qs("commish");
    if (q === "1") localStorage.setItem("fsb-commish", "1");
    if (q === "0") localStorage.removeItem("fsb-commish");
    COMMISH = localStorage.getItem("fsb-commish") === "1";
  } catch (e) { COMMISH = qs("commish") === "1"; }

  /* ---------- statuses (stored value -> display) ---------- */
  const STATUS = {
    "":        { label: "Proposed", icon: "•", cls: "st-proposed", open: true },
    ballot:    { label: "On the ballot", icon: "★", cls: "st-ballot", open: true },
    passed:    { label: "Passed", icon: "✓", cls: "st-passed", open: false },
    failed:    { label: "Failed", icon: "✕", cls: "st-failed", open: false },
    tabled:    { label: "Tabled", icon: "⏸", cls: "st-tabled", open: false },
    withdrawn: { label: "Withdrawn", icon: "↩", cls: "st-tabled", open: false },
    removed:   { label: "Hidden", icon: "⊘", cls: "st-tabled", open: false },
  };

  /* ---------- Firestore REST ---------- */
  const BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FB.projectId || "")}/databases/(default)/documents/proposals`;
  const KEY = `key=${encodeURIComponent(FB.apiKey || "")}`;
  const enc = (v) => (v === null || v === undefined ? { nullValue: null }
    : typeof v === "number" ? { integerValue: String(v) } : { stringValue: String(v) });
  function dec(f) {
    if (!f) return null;
    if ("stringValue" in f) return f.stringValue;
    if ("integerValue" in f) return parseInt(f.integerValue, 10);
    if ("doubleValue" in f) return Math.round(f.doubleValue);
    return null;
  }
  async function fsErr(res) {
    let msg = String(res.status);
    try { msg = (await res.json()).error.message || msg; } catch (e) {}
    return new Error(msg);
  }
  const FIELDS = ["title", "details", "by", "status", "ballot", "votesFor", "votesAgainst", "notes"];
  async function fetchAll() {
    const out = []; let token = "";
    do {
      const res = await fetch(`${BASE}?${KEY}&pageSize=300${token ? "&pageToken=" + encodeURIComponent(token) : ""}`, { cache: "no-store" });
      if (!res.ok) throw await fsErr(res);
      const j = await res.json();
      (j.documents || []).forEach((d) => {
        const f = d.fields || {}, p = { id: d.name.split("/").pop(), created: d.createTime };
        FIELDS.forEach((k) => { p[k] = dec(f[k]); });
        out.push(p);
      });
      token = j.nextPageToken || "";
    } while (token);
    return out;
  }
  async function createProposal(title, details, by) {
    const v = { title, details, by, status: "", ballot: null, votesFor: null, votesAgainst: null, notes: "" };
    const fields = {}; FIELDS.forEach((k) => { fields[k] = enc(v[k]); });
    const res = await fetch(`${BASE}?${KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields }) });
    if (!res.ok) throw await fsErr(res);
  }
  const RESULT_FIELDS = ["status", "ballot", "votesFor", "votesAgainst", "notes"];
  async function saveResults(id, r) {
    const fields = {}; RESULT_FIELDS.forEach((k) => { fields[k] = enc(r[k]); });
    const mask = RESULT_FIELDS.map((k) => "updateMask.fieldPaths=" + k).join("&");
    const res = await fetch(`${BASE}/${encodeURIComponent(id)}?${KEY}&${mask}&currentDocument.exists=true`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields }) });
    if (!res.ok) throw await fsErr(res);
  }

  /* ---------- normalize ---------- */
  const ballotYear = (d) => (d.getMonth() + 1 >= (C.seasonStartMonth || 8) ? d.getFullYear() + 1 : d.getFullYear());
  function normalize(list) {
    return list.map((p) => {
      p.d = p.created ? new Date(p.created) : null;
      if (p.d && isNaN(p.d)) p.d = null;
      p.st = STATUS[p.status || ""] ? (p.status || "") : "";
      p.year = Number.isInteger(p.ballot) && p.ballot > 2000 ? p.ballot : p.d ? ballotYear(p.d) : null;
      return p;
    });
  }

  /* ---------- sample data (only when Firebase is not configured) ---------- */
  function samples() {
    const y = ballotYear(new Date());
    const d = (yy, m, dd) => new Date(yy, m - 1, dd).toISOString();
    const s = (title, details, created, status = "", extra = {}) => ({ id: "s" + created, title, details, by: "Sample manager", created, status, ballot: null, votesFor: null, votesAgainst: null, notes: "", ...extra });
    return [
      s("Move the trade deadline from week 11 to week 12", "Gives teams on the playoff bubble one more week to make a push.", d(y - 1, 10, 14)),
      s("Add a second FLEX spot to the starting lineup", "More lineup decisions, and it makes deep benches worth something.", d(y - 1, 11, 2), "ballot"),
      s("Raise dues to $125 and pay 4th place", "4th place gets their money back.", d(y - 1, 12, 7)),
      s("Half-point PPR for tight ends only", "Tight ends are hard to start as it is.", d(y - 2, 9, 20), "failed", { ballot: y - 1, votesFor: 4, votesAgainst: 8, notes: "Revisit if scoring changes." }),
      s("Allow trading keeper tags", "Keeper tags can be traded like picks.", d(y - 2, 10, 30), "passed", { ballot: y - 1, votesFor: 9, votesAgainst: 3, notes: "Added to the trading rules." }),
    ];
  }

  /* ---------- render pieces ---------- */
  const fmtDate = (d) => (d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
  const badge = (st) => { const s = STATUS[st]; return `<span class="badge ${s.cls}"><span aria-hidden="true">${s.icon}</span> ${s.label}</span>`; };
  const intVal = (v) => (Number.isInteger(v) ? v : "");
  function votes(p) {
    const vf = p.votesFor, va = p.votesAgainst;
    if (!Number.isInteger(vf) || !Number.isInteger(va) || vf + va === 0) return "";
    const t = vf + va;
    return `<div class="votes" role="img" aria-label="${vf} for, ${va} against">
      <div class="vbar"><i class="vf" style="width:${(vf / t) * 100}%"></i><i class="va" style="width:${(va / t) * 100}%"></i></div>
      <span class="small"><b>${vf}</b> for · <b>${va}</b> against</span></div>`;
  }
  function editor(p) {
    return `<form class="p-edit" data-id="${esc(p.id)}">
      <div class="p-edit-row">
        <label>Status <select name="status">${Object.entries(STATUS).map(([k, s]) => `<option value="${k}"${k === p.st ? " selected" : ""}>${s.label}</option>`).join("")}</select></label>
        <label>Ballot year <input name="ballot" type="number" min="2006" max="2100" placeholder="${p.year || ""}" value="${intVal(p.ballot)}"></label>
      </div>
      <div class="p-edit-row">
        <label>Votes for <input name="votesFor" type="number" min="0" max="50" value="${intVal(p.votesFor)}"></label>
        <label>Against <input name="votesAgainst" type="number" min="0" max="50" value="${intVal(p.votesAgainst)}"></label>
      </div>
      <label>Commish note <textarea name="notes" rows="2" maxlength="1000">${esc(p.notes || "")}</textarea></label>
      <div class="p-edit-row"><button class="btn btn-small" type="submit">Save</button><span class="small muted" role="status"></span></div>
    </form>`;
  }
  function card(p) {
    return `<article class="proposal ${STATUS[p.st].cls}">
      <div class="p-top">${badge(p.st)}${!LIVE ? ' <span class="badge">Example</span>' : ""}</div>
      <h3>${esc(p.title)}</h3>
      ${p.details ? `<p>${esc(p.details)}</p>` : ""}
      ${votes(p)}
      ${p.notes ? `<p class="p-notes"><b>Commish:</b> ${esc(p.notes)}</p>` : ""}
      <div class="p-meta small muted">${p.by ? `Submitted by ${esc(p.by)}` : "Submitted"}${p.d ? ` · ${fmtDate(p.d)}` : ""}</div>
      ${COMMISH && LIVE ? editor(p) : ""}
    </article>`;
  }

  function header() {
    const names = (current?.teams || []).map((t) => name(t.manager)).sort();
    const form = LIVE ? `<form class="submit-form" id="submit-form" novalidate>
        <label>Your name <input name="by" list="mgr-names" maxlength="60" required autocomplete="off"></label>
        <datalist id="mgr-names">${names.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
        <label>Your idea <input name="title" maxlength="200" required placeholder="e.g. Move the trade deadline to week 12"></label>
        <label><span>Why? <span class="muted">(optional)</span></span><textarea name="details" rows="3" maxlength="2000"></textarea></label>
        <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <div class="p-edit-row"><button class="btn btn-primary" type="submit">Submit idea</button><span class="small" role="status" id="submit-status"></span></div>
      </form>`
      : `<span class="btn btn-primary" aria-disabled="true">Submit idea</span><p class="small muted" style="margin:.5rem 0 0">The idea box isn't connected yet. Commissioner: see the README.</p>`;
    const vote = C.votingOpen ? `<div class="vote-open"><div><span class="badge live">Voting is open</span><h2>Vote in the league chat</h2><p class="muted" style="margin:0">Every proposal marked “On the ballot” is up for a vote${C.voteDeadline ? `. Voting closes <b>${esc(C.voteDeadline)}</b>` : ""}.</p></div></div>` : "";
    const commishBar = COMMISH ? `<p class="note">Commish mode is on in this browser. ${LIVE ? "Each card has a results form. Set the status to “Hidden” to take spam off the board." : "Results forms appear once Firebase is connected."} <a href="?commish=0">Turn off</a></p>` : "";
    return `${commishBar}${vote}
    <section class="grid grid-2 section">
      <div class="card">
        <h2>Have an idea?</h2>
        <p>Rule ideas can come from anyone, any week of the season. A sentence is plenty: what you'd change and why. It shows up on the board below right away.</p>
        ${form}
      </div>
      <div class="card">
        <h2>How it works</h2>
        <ol class="steps">
          <li><b>Submit</b><span>Any time during the season, with the form here.</span></li>
          <li><b>Discuss</b><span>Talk it over in the league chat. The commissioners may merge similar ideas or clarify the wording.</span></li>
          <li><b>Vote</b><span>In the league chat during the offseason, before the keeper deadline.</span></li>
          <li><b>Done</b><span>Results are posted here. Rules that pass take effect that season and go onto the Rules page.</span></li>
        </ol>
        <p class="small muted" style="margin:0"><b>How a rule passes:</b> ${esc(C.passRule || "")}</p>
      </div>
    </section>`;
  }

  function board() {
    const list = LIST.filter((p) => COMMISH || p.st !== "removed");
    const years = [...new Set(list.map((p) => p.year).filter(Boolean))].sort((a, b) => b - a);
    const yr = qs("ballot") || "all", sf = qs("show") || "all";
    const filt = list.filter((p) => (yr === "all" || String(p.year) === yr) &&
      (sf === "all" || (sf === "open" ? STATUS[p.st].open : !STATUS[p.st].open)));
    const groups = new Map();
    filt.sort((a, b) => (b.year || 0) - (a.year || 0) || (STATUS[a.st].open === STATUS[b.st].open ? (b.d || 0) - (a.d || 0) : STATUS[a.st].open ? -1 : 1))
      .forEach((p) => { const k = p.year || "Undated"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
    const count = (y) => list.filter((p) => p.year === y).length;
    return `<section class="section" id="board">
      <div class="section-head"><h2>Proposal board</h2><span class="small muted">${list.length} proposal${list.length === 1 ? "" : "s"}</span></div>
      ${!LIVE ? `<p class="note">These are <b>examples</b> so you can see how the board looks. They're replaced by real proposals once Firebase is connected.</p>` : ""}
      ${ERR ? `<p class="note">${esc(ERR)}</p>` : ""}
      <div class="controls">
        <label class="ctl">Ballot <select id="f-ballot"><option value="all">All years</option>${years.map((y) => `<option value="${y}"${String(y) === yr ? " selected" : ""}>${y} offseason (${count(y)})</option>`).join("")}</select></label>
        <div class="seg" role="group" aria-label="Show">${[["all", "All"], ["open", "Open"], ["decided", "Decided"]].map(([k, l]) => `<button data-show="${k}" aria-pressed="${k === sf}">${l}</button>`).join("")}</div>
      </div>
      ${groups.size ? [...groups].map(([y, ps]) => `<h3 class="ballot-head">${typeof y === "number" ? `${y} offseason ballot` : y}<span class="muted small"> · ${ps.length}</span></h3>
        <div class="proposal-grid">${ps.map(card).join("")}</div>`).join("")
        : `<div class="card empty">${list.length ? "No proposals match these filters." : LOADING ? "Loading proposals…" : ERR ? "" : "No proposals yet. Be the first!"}</div>`}
    </section>`;
  }

  /* ---------- wiring ---------- */
  let LIST = [], ERR = "", LOADING = false;
  function renderBoard() {
    const tmp = document.createElement("div"); tmp.innerHTML = board();
    const old = $("#board", el);
    if (old) old.replaceWith(tmp.firstElementChild); else el.appendChild(tmp.firstElementChild);
    const b = $("#board", el);
    $("#f-ballot", b).addEventListener("change", (e) => setParam("ballot", e.target.value));
    b.querySelectorAll("[data-show]").forEach((x) => x.addEventListener("click", () => setParam("show", x.dataset.show)));
    b.querySelectorAll(".p-edit").forEach((f) => f.addEventListener("submit", onSave));
  }
  function setParam(k, v) {
    const u = new URL(location.href);
    if (v === "all") u.searchParams.delete(k); else u.searchParams.set(k, v);
    history.replaceState(null, "", u);
    renderBoard();
  }
  async function load() {
    if (!LIVE) { LIST = normalize(samples()); return; }
    LOADING = true;
    try { LIST = normalize(await fetchAll()); ERR = ""; }
    catch (e) { ERR = "Couldn't load proposals right now. Try refreshing in a minute."; console.error(e); }
    LOADING = false;
  }
  async function onSubmit(e) {
    e.preventDefault();
    const f = e.target, st = $("#submit-status", el), btn = f.querySelector("button");
    const by = f.elements.by.value.trim(), title = f.elements.title.value.trim(), details = f.elements.details.value.trim();
    if (f.elements.website.value) return; // bot trap
    if (!by || !title) { st.className = "small err"; st.textContent = "Add your name and your idea."; return; }
    btn.disabled = true; st.className = "small muted"; st.textContent = "Sending…";
    try {
      await createProposal(title, details, by);
      f.elements.title.value = ""; f.elements.details.value = "";
      st.className = "small ok"; st.textContent = "Thanks! Your idea is on the board.";
      await load(); renderBoard();
    } catch (err) {
      console.error(err);
      st.className = "small err"; st.textContent = "That didn't go through. Try again in a minute.";
    }
    btn.disabled = false;
  }
  async function onSave(e) {
    e.preventDefault();
    const f = e.target, F = f.elements, st = f.querySelector("[role=status]"), btn = f.querySelector("button");
    const int = (v) => (v.trim() === "" ? null : parseInt(v, 10));
    const r = { status: F.status.value, ballot: int(F.ballot.value), votesFor: int(F.votesFor.value), votesAgainst: int(F.votesAgainst.value), notes: F.notes.value.trim() };
    btn.disabled = true; st.textContent = "Saving…";
    try {
      await saveResults(f.dataset.id, r);
      await load(); renderBoard();
    } catch (err) {
      console.error(err);
      st.textContent = "Not saved: " + err.message; btn.disabled = false;
    }
  }

  async function init() {
    el.innerHTML = header();
    const sf = $("#submit-form", el);
    if (sf) sf.addEventListener("submit", onSubmit);
    if (LIVE) { LOADING = true; renderBoard(); }
    await load();
    renderBoard();
  }
  init();
})();
