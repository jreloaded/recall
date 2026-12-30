function memoryPage() {
  var info = el("div", null, [
    el("div", { className: "path", text: S.kb }),
    el("div", { className: "desc", text: L.pages(S.memory.pages) })
  ]);
  var panel = el("div", { className: "hidden" });
  var changeBtn = btn(L.change);
  changeBtn.addEventListener("click", function () {
    panel.textContent = "";
    panel.appendChild(changer(function () { panel.className = "hidden"; changeBtn.disabled = false; changeBtn.focus(); }));
    panel.className = "sub";
    changeBtn.disabled = true;
    var input = panel.querySelector("input");
    if (input) input.focus();
  });
  var openBtn = btn(L.open, function () { api("POST", "/api/open").catch(function (e) { toast(e.message, true); }); });
  var lang = langSelect(S.lang, "lang");
  lang.addEventListener("change", function () {
    api("POST", "/api/settings", { lang: lang.value })
      .then(function () { return load(); })
      .then(function () { toast(L.langSaved); })
      .catch(function (e) { toast(e.message, true); });
  });
  return [
    el("h1", { text: L.sections.memory }),
    el("p", { className: "lead", text: L.memoryLead }),
    item(L.folder, info, [openBtn, changeBtn]),
    panel,
    item(L.lang, L.langDesc, [lang])
  ];
}

// The memory is not where the settings say: a disk that is away, or a folder moved by hand
function lostMemory() { return S.configured && S.memory.folder !== "memory"; }

function lostPage() {
  var panel = el("div");
  function ask(want) {
    return function () {
      panel.textContent = "";
      panel.appendChild(changer(function () {}, want));
      panel.querySelector("input").focus();
    };
  }
  if (S.memory.folder === "denied") return [el("h1", { text: L.deniedTitle }), el("p", { className: "lead", style: "overflow-wrap:anywhere", text: L.deniedHow(S.kb) })];
  return [
    el("h1", { text: L.lostTitle }),
    el("p", { className: "lead", style: "overflow-wrap:anywhere", text: L.lostHow(S.kb) }),
    el("div", { className: "row-actions" }, [btn(L.lostFind, ask("find"), true), btn(L.lostNew, ask("new"))]),
    panel
  ];
}

// Notices about things the user has to do once, shown above the dashboard and the settings
function notices() {
  function one(text, buttons) { return el("div", { className: "notice", role: "status" }, [el("p", { text: text }), el("div", { className: "row-actions" }, buttons)]); }
  function away(patch) {
    return function () { api("POST", "/api/settings", patch).then(load).catch(function (e) { toast(e.message, true); }); };
  }
  var open = S.claude.concat(S.apps).filter(function (a) { return a.connected; }).map(function (a) { return a.name; });
  return [
    S.restartApps && open.length ? one(L.restartNote(open), [btn(L.restartDone, away({ restartApps: false }))]) : null,
    S.oldFolder ? one(L.oldNote(S.oldFolder), [
      btn(L.openFolder, function () { api("POST", "/api/open", { old: true }).catch(function (e) { toast(e.message, true); }); }),
      btn(L.ignore, away({ oldKb: null }))
    ]) : null
  ].filter(Boolean);
}

// want: "find" or "new" when the memory is lost, so there is nothing to move
function changer(close, want) {
  var wrap = el("div");
  var label = want === "find" ? L.folder : L.newFolder;
  var input = el("input", { type: "text", id: "newfolder", value: want === "new" ? S.kb : "", "aria-label": label, spellcheck: false });
  var result = el("div");
  function apply(mode, button) {
    busy(button, true);
    api("POST", "/api/memory", { kb: input.value, lang: S.lang, mode: mode })
      .then(function (r) { O = null; toast(mode !== "move" ? L.switched : r.left ? L.movedLeft(r.left) : L.moved(r.moved)); return load(); })
      .catch(function (e) { busy(button, false); toast(e.message, true); });
  }
  function check() {
    result.textContent = "";
    api("GET", "/api/folder?path=" + encodeURIComponent(input.value)).then(function (r) {
      if (r.folder === "denied") { result.appendChild(el("p", { className: "note bad", text: L.deniedThere })); return; }
      if (r.folder === "other") { result.appendChild(el("p", { className: "note bad", text: L.otherThere })); return; }
      if (r.folder === "memory") {
        result.appendChild(el("p", { className: "note", text: L.memoryThere }));
        result.appendChild(el("div", { className: "welcome-go" }, [btn(L.useIt, function (e) { apply("find", e.currentTarget); }, true)]));
        return;
      }
      if (want === "find") { result.appendChild(el("p", { className: "note bad", text: L.noneThere })); return; }
      if (want) { result.appendChild(el("div", { className: "welcome-go" }, [btn(L.startNew, function (e) { apply("new", e.currentTarget); }, true)])); return; }
      var move = el("input", { type: "radio", name: "mode", value: "move", checked: true });
      var fresh = el("input", { type: "radio", name: "mode", value: "new" });
      result.appendChild(el("p", { className: "desc", text: L.emptyThere }));
      result.appendChild(el("label", { className: "radio" }, [move, el("span", null, [L.moveHere, el("small", { text: L.moveHereDesc })])]));
      result.appendChild(el("label", { className: "radio" }, [fresh, el("span", null, [L.startNew, el("small", { text: L.startNewDesc })])]));
      result.appendChild(el("div", { className: "welcome-go" }, [btn(L.confirm, function (e) { apply(move.checked ? "move" : "new", e.currentTarget); }, true)]));
    }).catch(function (e) { toast(e.message, true); });
  }
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") check(); if (e.key === "Escape") { wrap.remove(); close(); } });
  wrap.appendChild(el("div", { className: "item stack" }, [
    el("div", { className: "info" }, [el("div", { className: "name", text: label }), el("div", { className: "desc", text: L.newFolderDesc })]),
    input,
    el("div", { className: "row-actions" }, [btn(L.check, check), btn(L.cancel, function () { wrap.remove(); close(); })])
  ]));
  wrap.appendChild(result);
  return wrap;
}

function appRow(a) {
  if (!a.installed) return item(a.name, L.notFound, null, "off");
  var desc = el("div", { className: "desc", text: (a.connected ? L.connected : L.notConnected) + (a.id === "codex" ? ". " + L.codexNote : "") });
  var s = switcher(a.connected, a.name, function (s, on) {
    busy(s, true);
    api("POST", "/api/apps", { id: a.id, connect: on })
      .then(function (r) {
        var out = r[a.id] || "";
        if (out.indexOf("error") === 0) throw new Error(tr(out.slice(7)));
        toast(on ? L.connectedNow(a.name) : L.disconnectedNow(a.name));
        return load();
      })
      .catch(function (e) { busy(s, false); toast(e.message, true); });
  });
  return item(a.name, desc, [s]);
}

function appsPage() {
  var code = S.claude[0];
  return [
    el("h1", { text: L.sections.apps }),
    el("p", { className: "lead", text: L.appsLead }),
    // Without its command on this computer Claude Code cannot have a switch: the person runs the line
    code.cli ? appRow(code) : el("div", { className: "item stack" }, [
      el("div", { className: "info" }, [el("div", { className: "name", text: L.code }), el("div", { className: "desc", text: code.connected ? L.connected : L.codeDesc })]),
      el("code", { text: S.claudeCode }),
      el("div", { className: "row-actions" }, [copyButton(S.claudeCode)])
    ])
  ].concat(S.apps.map(appRow));
}

function devPage() {
  var last = el("p", { className: "desc", text: L.errNone });
  var copy = btn(L.copy);
  copy.disabled = true;
  api("GET", "/api/errors").then(function (r) {
    if (!r.count) return;
    last.replaceWith(el("code", { className: "was", text: r.text.trim().split("\n").slice(-5).join("\n") }));
    copy.replaceWith(copyButton(r.text));
  }).catch(function (e) { toast(e.message, true); });
  return [
    el("h1", { text: L.sections.dev }),
    el("p", { className: "lead", text: L.devLead }),
    el("div", { className: "item stack" }, [
      el("div", { className: "info" }, [el("div", { className: "name", text: L.address }), el("div", { className: "desc", text: L.addressDesc(S.http.url) })]),
      el("code", { text: S.http.command }),
      el("div", { className: "row-actions" }, [copyButton(S.http.command)])
    ]),
    el("div", { className: "item stack" }, [
      el("div", { className: "info" }, [el("div", { className: "name", text: L.settings }), el("div", { className: "desc", text: L.settingsDesc })]),
      el("code", { text: S.settingsFile })
    ]),
    el("div", { className: "item stack" }, [
      el("div", { className: "info" }, [el("div", { className: "name", text: L.errTitle }), el("div", { className: "desc", text: L.errDesc })]),
      last,
      el("div", { className: "row-actions" }, [copy])
    ])
  ];
}

function dashSettings() {
  var sel = el("select", { "aria-label": L.graphStart }, [
    el("option", { value: "all", text: L.startAll, selected: S.graphStart !== "last" }),
    el("option", { value: "last", text: L.startLast, selected: S.graphStart === "last" })
  ]);
  sel.addEventListener("change", function () {
    api("POST", "/api/settings", { graphStart: sel.value })
      .then(function () { S.graphStart = sel.value; toast(L.saved); })
      .catch(function (e) { toast(e.message, true); });
  });
  return [el("h1", { text: L.sections.dash }), item(L.graphStart, L.graphStartDesc, [sel])].concat(updSettings());
}

// ---------- themes ----------

// Automatic sets nothing on the page, so its colors follow the computer
function applyTheme(t) {
  if (t === "auto") document.documentElement.removeAttribute("data-look"); else document.documentElement.setAttribute("data-look", t);
  colors = {};
  redraw();
}

// A tiny graph in the theme's own colors
function sample(look) {
  return svg("svg", { "data-look": look, viewBox: "0 0 110 90", "aria-hidden": "true" }, [
    svg("path", { d: "M18 62H92M34 62C46 62 44 30 58 30H88", fill: "none", stroke: "var(--trunk)", "stroke-width": 2 }),
    svg("circle", { cx: 30, cy: 62, r: 6, fill: "var(--k-memory)" }), svg("circle", { cx: 60, cy: 30, r: 6, fill: "var(--k-journal)" }),
    svg("circle", { cx: 86, cy: 30, r: 5, fill: "var(--k-wiki)" }), svg("circle", { cx: 74, cy: 62, r: 6, fill: "var(--k-memory)" })
  ]);
}

function lookPage() {
  return [
    el("h1", { text: L.sections.look }),
    el("p", { className: "lead", text: L.themeLead }),
    el("div", { className: "themes", role: "radiogroup", "aria-label": L.sections.look }, Object.keys(L.themes).map(function (id) {
      var input = el("input", { type: "radio", name: "theme", value: id, checked: S.theme === id, on: { change: function () {
        var was = S.theme;
        S.theme = id;
        applyTheme(id);
        api("POST", "/api/settings", { theme: id }).then(function () { toast(L.saved); }).catch(function (e) { S.theme = was; render(); toast(e.message, true); });
      } } });
      return el("label", { className: "theme" }, [
        el("span", { className: "sample" }, id === "auto" ? [sample("light"), sample("dark")] : [sample(id)]),
        el("span", { className: "radio" }, [input, el("span", null, [L.themes[id][0], L.themes[id][1] ? el("small", { text: L.themes[id][1] }) : null])])
      ]);
    }))
  ];
}
