// ---------- updates ----------
// The check and the download run in Recall, never in this page: it only asks Recall how it is going

var U = null;          // what /api/update returned; null where this Recall has no updater
var pollTimer = 0;
var restartWait = 0;
var lost = false;      // Recall did not answer after a restart
var checking = false;
var polling = false;
var lastU = "";
var note = null;       // an answer for the person, { text, bad, done, ok }; ok keeps it until they press OK
var noteTimer = 0;
var offered = false;   // the window is open: it asks, and nothing downloads or restarts until the person says so

// One request at a time; fast only while something is happening
function pollUpdate() {
  clearTimeout(pollTimer);
  if (polling || restartWait) return;
  polling = true;
  api("GET", "/api/update").then(showUpdate).catch(function () {}).then(function () {
    polling = false;
    if (restartWait) return;
    var busyNow = U && U.step !== "idle" && !(U.step === "ready" && U.postponed);
    pollTimer = setTimeout(pollUpdate, busyNow ? 1000 : 30000);
  });
}

function showUpdate(u) {
  // Recall was updated while this tab was asleep: reload to get the new page
  if (S && u.current !== S.version) return location.reload();
  var first = !U;
  U = u;
  // localStorage and not sessionStorage, so the message appears once and not again in every new tab
  if (first && u.updatedFrom && !localStorage.getItem("recall-updated-" + u.current)) {
    localStorage.setItem("recall-updated-" + u.current, "1");
    note = { text: L.updDone(u.current), done: true, ok: true };
  }
  if (first && u.undone && localStorage.getItem("recall-undone") !== u.undone) {
    localStorage.setItem("recall-undone", u.undone);
    note = { text: L.updUndone(u.undone, u.current), bad: true, ok: true };
  }
  // Rebuilding unchanged buttons every second would eat clicks and keyboard focus
  var key = JSON.stringify(u);
  if (key === lastU) return;
  lastU = key;
  renderUpd();
  if (u.step === "restarting") waitRestart();
}

// A newer version that this copy can install and has not installed yet
function installable() { return U && U.latest && U.canInstall && U.step === "idle"; }

// What to show about updates: a line next to the version, or a window (ask) when the user must confirm.
// at: progress of the line in the window, from 0 (current version) to 100 (new version)
function updView() {
  var step = U && U.step;
  if (lost) return { text: L.noRestart, bad: true };
  // The tab where the user confirmed shows the steps in the window. Other tabs, and updates that started by
  // themselves, show them in the line next to the version
  var going = function (title, text, at) { return offered ? { ask: { title: title, text: text, at: at } } : { spin: true, text: title }; };
  if (restartWait || step === "restarting") return going(L.updRestarting, L.askReload, 100);
  if (step === "downloading") return going(L.updDownloading(U.latest), L.askThen, 50);
  if (step === "verifying") return going(L.updVerifying, L.askThen, 72);
  if (checking) return { spin: true, text: L.updChecking };
  if (note) return { text: note.text, bad: note.bad, done: note.done, news: note.news, buttons: note.ok ? [btn(L.ok, function () { note = null; renderUpd(); })] : [] };
  if (!U || !S.configured) return null;
  // These links only open the window: nothing downloads or restarts before the person confirms
  var ask = function () { offered = true; renderUpd(); };
  if (step === "ready") return { dot: true, buttons: [link(L.restartTo, ask)], ask: offered ? { title: L.askRestart(U.latest), text: L.askRestartText, at: 72, buttons: [btn(L.later, later), btn(L.restart, restartNow, true)] } : undefined };
  if (installable()) return { dot: true, news: true, buttons: [link(L.applyTo(U.latest), ask)], ask: offered ? { title: L.askUpdate(U.latest), text: L.askUpdateText, at: 17, news: true, buttons: [btn(L.later, later), btn(L.updApply, applyNow, true)] } : undefined };
  return { news: true, buttons: [link(L.checkUpdates, checkNow)] };
}

function later() {
  offered = false;
  renderUpd();
  if (U.step === "ready") api("POST", "/api/update/later").catch(function (e) { toast(e.message, true); });
}

function newsLink() { return el("a", { className: "linkish", href: U.page, target: "_blank", rel: "noopener", text: L.updNews }); }

// Returns true when it has just closed the window. Nothing is drawn again while the title is the same
var askShown = "";
function renderAsk(a) {
  var d = document.getElementById("upd-ask"), was = d.open;
  if (!a) { askShown = ""; if (was) d.close(); return was; }
  if (askShown === a.title) return false;
  askShown = a.title;
  document.getElementById("ask-title").textContent = a.title;
  document.getElementById("ask-text").textContent = a.text;
  d.querySelector(".gone").style.strokeDashoffset = 100 - a.at;
  d.querySelector(".to").classList.toggle("on", a.at === 100);
  var t = d.querySelectorAll("text");
  [S.version, L.askFrom, U.latest, L.askTo].forEach(function (x, i) { t[i].textContent = x; });
  var acts = document.getElementById("ask-acts");
  acts.textContent = "";
  acts.className = a.buttons ? "acts" : "acts hidden";
  if (a.news && U.page) acts.appendChild(newsLink());
  (a.buttons || []).forEach(function (b) { acts.appendChild(b); });
  if (!was) d.showModal();
  (acts.querySelector(".primary") || d).focus();
  return false;
}
// Esc works like Later. During an update it only hides the window, and the steps continue in the line
// next to the version
document.getElementById("upd-ask").addEventListener("close", function () { if (offered) later(); });

function link(text, onClick) { return el("button", { type: "button", className: "linkish", text: text, on: { click: onClick } }); }

// One line next to the version number, the same on every page
function renderUpd() {
  if (!S) return;
  var box = document.getElementById("upd"), had = box.contains(document.activeElement);
  var v = updView() || {}, buttons = v.buttons || [];
  document.getElementById(document.getElementById("shell").classList.contains("hidden") ? "ver" : "version").after(box);
  box.textContent = "";
  box.className = v.text ? "full" + (v.bad ? " bad" : "") : buttons.length ? "" : "hidden";
  if (v.dot) box.appendChild(el("span", { className: "dot" }));
  if (v.spin || v.done) box.appendChild(svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", "class": v.spin ? "spin" : "" }, [svg("path", { d: v.spin ? "M12 3a9 9 0 1 0 9 9" : "M5 12.5l4.5 4.5L19 7.5" })]));
  if (v.text) box.appendChild(el("span", { className: "say", text: v.text }));
  if (!v.text) buttons.forEach(function (b) { box.appendChild(b); });
  if (v.news && U.latest && U.page) box.appendChild(newsLink());
  if (v.text) buttons.forEach(function (b) { box.appendChild(b); });
  // The button that was just pressed no longer exists: keep the keyboard focus here
  if (renderAsk(v.ask) || (had && !v.ask)) (box.querySelector("button") || box).focus();
}

function checkNow() {
  checking = true;
  clearTimeout(noteTimer);
  note = null;
  renderUpd();
  // The answer often comes at once: without the wait the text would only flash
  Promise.all([api("POST", "/api/update/check"), new Promise(function (done) { setTimeout(done, 700); })]).then(function (r) {
    var u = r[0];
    checking = false;
    offered = !!u.latest && u.canInstall;
    lastU = "";
    showUpdate(u);
    if (!u.latest) tell(L.updLatest);
    else if (!u.canInstall) { tell(L.updManual(u.latest)); note.news = true; renderUpd(); }
  }).catch(function (e) { checking = false; tell(e.code === "limited" ? L.updLimited : L.updOffline, true); });
}

// Pressed by the person, so one yes is enough: download, check, restart
function applyNow() {
  U.step = "downloading";
  localStorage.removeItem("recall-undone");
  renderUpd();
  api("POST", "/api/update/apply", { wait: false }).then(showUpdate, function (e) {
    // Recall closes the connection when it restarts, so this is not an error
    if (e.closed) return waitRestart();
    offered = false;
    tell(e.code === "broken" ? L.updBroken : L.updFailed(S.version), true);
    pollUpdate();
  });
  // Show the steps while the download runs
  setTimeout(pollUpdate, 300);
}

function restartNow() {
  api("POST", "/api/update/restart").then(showUpdate, function (e) {
    if (e.closed) return waitRestart();
    toast(e.message, true);
  });
}

// An answer about updates, for a few seconds
function tell(text, bad) {
  note = { text: text, bad: bad, done: !bad };
  clearTimeout(noteTimer);
  noteTimer = setTimeout(function () { note = null; renderUpd(); }, Math.max(bad ? 9000 : 5000, text.length * 60));
  renderUpd();
}

// Recall comes back on the same address: with the new version or, if that did not start, with this one
function waitRestart() {
  if (restartWait) return;
  clearTimeout(pollTimer);
  var since = Date.now();
  restartWait = setInterval(function () {
    // Longer than it takes to go back when the new version does not start
    if (Date.now() - since > 75000) {
      clearInterval(restartWait);
      lost = true;
      offered = false;
      renderUpd();
      return;
    }
    // The old process answers "restarting" until it ends
    api("GET", "/api/update").then(function (u) {
      if (u.step !== "restarting") { clearInterval(restartWait); location.reload(); }
    }).catch(function () {});
  }, 1000);
  renderUpd();
}

function updSettings() {
  var sel = el("select", { "aria-label": L.updTitle }, ["auto", "notify", "off"].map(function (m) {
    return el("option", { value: m, text: L.updModes[m], selected: (S.updates || "auto") === m });
  }));
  sel.addEventListener("change", function () {
    api("POST", "/api/settings", { updates: sel.value })
      .then(function () { S.updates = sel.value; toast(L.saved); })
      .catch(function (e) { toast(e.message, true); });
  });
  // When an automatic install fails, nothing appears at the top of the page, so say it here
  var failed = !U || U.step !== "idle" ? "" : U.error ? " " + (U.error.code === "broken" ? L.updBroken : L.updFailed(U.current)) : U.undone ? " " + L.updUndone(U.undone, U.current) : "";
  return [item(L.updTitle, L.updHelp + failed, [sel])];
}
