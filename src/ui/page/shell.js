var PAGES = { memory: memoryPage, dash: dashSettings, look: lookPage, apps: appsPage, dev: devPage };

// Settings and welcome share the window laid out like a settings page
function renderShell() {
  var nav = document.getElementById("nav");
  var app = document.getElementById("app");
  var back = document.getElementById("back");
  document.getElementById("version").textContent = L.version(S.version);
  nav.textContent = "";
  app.textContent = "";
  if (!S.configured || lostMemory()) {
    nav.className = "hidden";
    back.className = "back hidden";
    (S.configured ? lostPage() : welcome()).forEach(function (n) { if (n) app.appendChild(n); });
    return;
  }
  nav.className = "";
  back.className = "back";
  document.getElementById("back-label").textContent = L.toSettings;
  ["title", "aria-label"].forEach(function (a) { back.setAttribute(a, L.toDash); });
  back.onclick = function () { location.hash = ""; };
  Object.keys(PAGES).forEach(function (id) {
    var b = el("button", { type: "button", text: L.sections[id] });
    if (id === section) b.setAttribute("aria-current", "page");
    b.addEventListener("click", function () { section = id; renderShell(); app.querySelector("h1").focus(); });
    nav.appendChild(b);
  });
  notices().concat(PAGES[section]()).forEach(function (n) { if (n) app.appendChild(n); });
  var h = app.querySelector("h1");
  if (h) h.tabIndex = -1;
}

// One address per view: #settings, or the dashboard. The welcome shows until a memory is set up
function render() {
  L = T[S.lang] || T.en;
  document.documentElement.lang = S.lang;
  applyTheme(S.theme);
  quitLabels();
  var dash = S.configured && !lostMemory() && location.hash !== "#settings";
  document.getElementById("dash").className = dash ? "" : "hidden";
  document.getElementById("shell").className = dash ? "shell hidden" : "shell";
  if (!dash) shownMode = null;
  if (dash) renderDash(); else renderShell();
  renderUpd();
}
