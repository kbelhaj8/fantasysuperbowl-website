/* Waitlist: anyone can add themselves; the list shows name, who referred them and the date added.
   Data lives in Firebase Firestore (collection "waitlist"), using the same project as rule changes
   (settings in data/rule-changes.js). The date added is the server's create time, so it can't be faked.
   Commish mode (rule-changes.html?commish=1 or waitlist.html?commish=1) adds a status control to each
   row: Waiting / Joined the league / Removed. Removed entries are hidden from everyone else. */
(function () {
  const { esc, $, qs, current, name } = FSB;
  const FB = (window.RULE_CHANGES || {}).firebase || {};
  const LIVE = !!(FB.apiKey && FB.projectId);
  const el = $("#waitlist");

  let COMMISH = false;
  try {
    const q = qs("commish");
    if (q === "1") localStorage.setItem("fsb-commish", "1");
    if (q === "0") localStorage.removeItem("fsb-commish");
    COMMISH = localStorage.getItem("fsb-commish") === "1";
  } catch (e) { COMMISH = qs("commish") === "1"; }

  const STATUS = { "": "Waiting", joined: "Joined the league", removed: "Removed" };

  /* ---------- Firestore REST ---------- */
  const BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FB.projectId || "")}/databases/(default)/documents/waitlist`;
  const KEY = `key=${encodeURIComponent(FB.apiKey || "")}`;
  const str = (f) => (f && "stringValue" in f ? f.stringValue : "");
  async function fsErr(res) {
    let msg = String(res.status);
    try { msg = (await res.json()).error.message || msg; } catch (e) {}
    return new Error(msg);
  }
  async function fetchAll() {
    const out = []; let token = "";
    do {
      const res = await fetch(`${BASE}?${KEY}&pageSize=300${token ? "&pageToken=" + encodeURIComponent(token) : ""}`, { cache: "no-store" });
      if (!res.ok) throw await fsErr(res);
      const j = await res.json();
      (j.documents || []).forEach((d) => {
        const f = d.fields || {};
        const st = str(f.status);
        out.push({ id: d.name.split("/").pop(), name: str(f.name), referredBy: str(f.referredBy),
          status: st in STATUS ? st : "", d: new Date(d.createTime) });
      });
      token = j.nextPageToken || "";
    } while (token);
    return out.sort((a, b) => a.d - b.d);
  }
  async function addEntry(nm, ref) {
    const fields = { name: { stringValue: nm }, referredBy: { stringValue: ref }, status: { stringValue: "" } };
    const res = await fetch(`${BASE}?${KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields }) });
    if (!res.ok) throw await fsErr(res);
  }
  async function setStatus(id, status) {
    const res = await fetch(`${BASE}/${encodeURIComponent(id)}?${KEY}&updateMask.fieldPaths=status&currentDocument.exists=true`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields: { status: { stringValue: status } } }) });
    if (!res.ok) throw await fsErr(res);
  }

  /* ---------- sample data (only when Firebase is not configured) ---------- */
  function samples() {
    const d = (m, dd) => new Date(new Date().getFullYear() - 1, m - 1, dd);
    return [
      { id: "s1", name: "Sample person", referredBy: "Karim", status: "", d: d(3, 4) },
      { id: "s2", name: "Another fan", referredBy: "", status: "", d: d(6, 18) },
      { id: "s3", name: "Former waitlister", referredBy: "Luke", status: "joined", d: d(1, 9) },
    ];
  }

  /* ---------- render ---------- */
  const fmtDate = (d) => (d && !isNaN(d) ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
  const statusCell = (p) => `<td><select class="wl-status" data-id="${esc(p.id)}" aria-label="Status for ${esc(p.name)}">${Object.entries(STATUS)
    .map(([k, l]) => `<option value="${k}"${k === p.status ? " selected" : ""}>${l}</option>`).join("")}</select></td>`;
  function table(rows, numbered) {
    return `<div class="table-wrap"><table class="data wl-table"><thead><tr>${numbered ? '<th class="num">#</th>' : ""}<th>Name</th><th>Referred by</th><th>Date added</th>${COMMISH && LIVE ? "<th>Status</th>" : ""}</tr></thead>
      <tbody>${rows.map((p, i) => `<tr>${numbered ? `<td class="rank num">${i + 1}</td>` : ""}<td><b>${esc(p.name)}</b></td>
        <td>${p.referredBy ? esc(p.referredBy) : '<span class="muted">–</span>'}</td><td class="nowrap">${fmtDate(p.d)}</td>
        ${COMMISH && LIVE ? statusCell(p) : ""}</tr>`).join("")}</tbody></table></div>`;
  }

  function header() {
    const names = (current?.teams || []).map((t) => name(t.manager)).sort();
    const form = LIVE ? `<form class="submit-form" id="wl-form" novalidate>
        <label>Your name <input name="name" maxlength="60" required autocomplete="name"></label>
        <label><span>Referred by <span class="muted">(optional: which league member sent you?)</span></span><input name="ref" list="mgr-names" maxlength="60" autocomplete="off"></label>
        <datalist id="mgr-names">${names.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
        <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <div class="p-edit-row"><button class="btn btn-primary" type="submit">Join the waitlist</button><span class="small" role="status" id="wl-status"></span></div>
      </form>`
      : `<span class="btn btn-primary" aria-disabled="true">Join the waitlist</span><p class="small muted" style="margin:.5rem 0 0">The waitlist isn't connected yet. Commissioner: see the README.</p>`;
    const commishBar = COMMISH ? `<p class="note">Commish mode is on in this browser. ${LIVE ? "Use the Status column to mark people who joined the league, or remove spam and duplicates." : "Status controls appear once Firebase is connected."} <a href="?commish=0">Turn off</a></p>` : "";
    return `${commishBar}<section class="grid grid-2 section">
      <div class="card">
        <h2>Add yourself</h2>
        <p>Want in? Put your name on the list. When a spot opens up, the commissioners start at the top.</p>
        ${form}
      </div>
      <div class="card">
        <h2>How it works</h2>
        <ol class="steps">
          <li><b>Sign up</b><span>Add your name here. If a league member told you about us, say who.</span></li>
          <li><b>Wait for an opening</b><span>Spots open up only when a manager leaves, usually in the offseason.</span></li>
          <li><b>Get the call</b><span>The commissioners go down the list in order and reach out.</span></li>
        </ol>
        <p class="small muted" style="margin:0">Your name, referrer and sign-up date are shown publicly on this page. Don't enter contact details here; the commissioners will reach you through whoever referred you.</p>
      </div>
    </section>`;
  }

  function listHtml() {
    const vis = LIST.filter((p) => COMMISH || p.status !== "removed");
    const waiting = vis.filter((p) => p.status === "");
    const joined = vis.filter((p) => p.status === "joined");
    const removed = vis.filter((p) => p.status === "removed");
    return `<section class="section" id="wl-list">
      <div class="section-head"><h2>The waitlist</h2><span class="small muted">${waiting.length} waiting</span></div>
      ${!LIVE ? `<p class="note">These are <b>examples</b> so you can see how the list looks. They're replaced by real sign-ups once Firebase is connected.</p>` : ""}
      ${ERR ? `<p class="note">${esc(ERR)}</p>` : ""}
      ${waiting.length ? table(waiting, true) : `<div class="card empty">${LOADING ? "Loading the waitlist…" : ERR ? "" : "Nobody's on the waitlist yet. Be the first!"}</div>`}
      ${joined.length ? `<h3 class="ballot-head">Joined the league from the waitlist<span class="muted small"> · ${joined.length}</span></h3>${table(joined, false)}` : ""}
      ${removed.length ? `<h3 class="ballot-head">Removed <span class="muted small">(only you can see these)</span></h3>${table(removed, false)}` : ""}
    </section>`;
  }

  /* ---------- wiring ---------- */
  let LIST = [], ERR = "", LOADING = false;
  function renderList() {
    const tmp = document.createElement("div"); tmp.innerHTML = listHtml();
    const old = $("#wl-list", el);
    if (old) old.replaceWith(tmp.firstElementChild); else el.appendChild(tmp.firstElementChild);
    el.querySelectorAll(".wl-status").forEach((s) => s.addEventListener("change", onStatus));
  }
  async function load() {
    if (!LIVE) { LIST = samples(); return; }
    LOADING = true;
    try { LIST = await fetchAll(); ERR = ""; }
    catch (e) { ERR = "Couldn't load the waitlist right now. Try refreshing in a minute."; console.error(e); }
    LOADING = false;
  }
  async function onSubmit(e) {
    e.preventDefault();
    const f = e.target, st = $("#wl-status", el), btn = f.querySelector("button");
    const nm = f.elements.name.value.trim().replace(/\s+/g, " "), ref = f.elements.ref.value.trim().replace(/\s+/g, " ");
    if (f.elements.website.value) return; // bot trap
    if (!nm) { st.className = "small err"; st.textContent = "Add your name."; return; }
    if (LIST.some((p) => p.status === "" && p.name.toLowerCase() === nm.toLowerCase())) {
      st.className = "small err"; st.textContent = "That name is already on the waitlist."; return;
    }
    btn.disabled = true; st.className = "small muted"; st.textContent = "Adding…";
    try {
      await addEntry(nm, ref);
      f.reset();
      st.className = "small ok"; st.textContent = "You're on the list!";
      await load(); renderList();
    } catch (err) {
      console.error(err);
      st.className = "small err"; st.textContent = "That didn't go through. Try again in a minute.";
    }
    btn.disabled = false;
  }
  async function onStatus(e) {
    const s = e.target; s.disabled = true;
    try { await setStatus(s.dataset.id, s.value); await load(); renderList(); }
    catch (err) { console.error(err); alert("Not saved: " + err.message); s.disabled = false; }
  }

  async function init() {
    el.innerHTML = header();
    const f = $("#wl-form", el);
    if (f) f.addEventListener("submit", onSubmit);
    if (LIVE) { LOADING = true; renderList(); }
    await load();
    renderList();
  }
  init();
})();
