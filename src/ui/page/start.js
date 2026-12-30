[].forEach.call(document.querySelectorAll(".quit"), function (b) { b.addEventListener("click", quit); });
[].forEach.call(document.querySelectorAll(".to-settings"), function (b) { b.addEventListener("click", function () { location.hash = "settings"; }); });
window.addEventListener("hashchange", function () { if (S) render(); });
// Back on the window: read the memory again, an AI may have saved something meanwhile
window.addEventListener("focus", function () {
  if (closedTimer) return comeBack();
  if (!S || !S.configured) return;
  var was = lostMemory();
  if (location.hash === "#settings" && !was) return;
  api("GET", "/api/state").then(function (s) {
    S = s;
    // Drawn again only when it is found or lost: the person may be pasting its folder right now
    if (was !== lostMemory()) { O = null; render(); }
    else if (!was) return loadOverview().then(renderDash);
  }).catch(function () {});
});

function load() {
  return api("GET", "/api/state").then(function (s) {
    var was = S && S.configured;
    S = s;
    // Just set up from the welcome: straight into the dashboard
    if (S.configured && !was) O = null;
    render();
    if (!U && !pollTimer) pollUpdate();
  });
}

load().catch(function (e) {
  document.getElementById("shell").className = "shell";
  var app = document.getElementById("app");
  app.textContent = "";
  app.appendChild(el("p", { className: "note bad", text: e.message }));
});
