function welcome() {
  var found = S.claude.filter(function (a) { return a.cli; }).concat(S.apps).filter(function (a) { return a.installed; });
  var folder = el("input", { type: "text", value: S.kb, id: "folder", "aria-label": L.where, spellcheck: false });
  var lang = langSelect(S.lang, "lang");
  var switches = found.map(function (a) {
    var s = switcher(true, a.name, function (s, on) { s.setAttribute("aria-checked", on ? "true" : "false"); });
    s.dataset.id = a.id;
    return item(a.name, null, [s]);
  });
  var go = btn(L.start, null, true);
  go.addEventListener("click", function () {
    busy(go, true);
    api("POST", "/api/memory", { kb: folder.value, lang: lang.value, mode: "new" })
      .then(function () {
        var picked = found.filter(function (a, i) { return switches[i].querySelector(".switch").getAttribute("aria-checked") === "true"; });
        var names = [], failed = [];
        // One at a time, and one failure does not stop the others
        return picked.reduce(function (p, a) {
          return p.then(function () {
            return api("POST", "/api/apps", { id: a.id, connect: true }).then(function (r) {
              ((r[a.id] || "").indexOf("error") === 0 ? failed : names).push(a.name);
            }, function () { failed.push(a.name); });
          });
        // Reload the state before the message, or it would still be in the old language
        }, Promise.resolve()).then(load).then(function () { toast(L.done(names, failed), failed.length > 0); });
      })
      .catch(function (e) { busy(go, false); toast(e.message, true); });
  });
  var where = el("div", { className: "item stack" }, [
    el("div", { className: "info" }, [el("div", { className: "name", text: L.where }), el("div", { className: "desc", text: L.whereDesc })]),
    folder
  ]);
  return [
    el("h1", { text: L.welcome }),
    el("p", { className: "lead", text: L.welcomeLead }),
    where,
    item(L.lang, L.langDesc, [lang]),
    el("h2", { text: L.connectThese }),
    found.length ? el("p", { className: "desc", style: "margin:8px 0 0", text: L.connectDesc }) : null,
    found.length ? el("div", null, switches) : el("p", { className: "desc", text: L.noApps }),
    el("div", { className: "welcome-go" }, [go])
  ];
}
