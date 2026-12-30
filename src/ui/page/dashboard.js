// ---------- dashboard ----------

var O = null;          // what /api/overview returned
var G = null;          // the force-graph instance
var mode = "overview"; // overview, timeline or list
var near = false;      // with a page open, the graph shows only that page and its links
var sel = null;        // id of the page in the panel
var cursor = null;     // id the keyboard is on
var hover = null;
var started = false;   // the graph start option applies once per page load
var rightView = "activity";
var H = null;          // what /api/history returned
var picked = [];       // the entries open in the right column, with the mark they come from and its title
var pickedMark = null;
var pickedTitle = "";
var opener = null;     // what had focus before the panel opened
var nodes = {};        // id to the node object force-graph moves around
var known = {};        // titles of pages the graph leaves out (index, log), learnt from the panel
var listBack = null;    // the list a page was opened from, for Back when the trail is empty
var allTopics = false; // the topics list is open past the first five
var trail = [];        // pages opened before this one in the panel, for Back
var hidden = { journal: true }; // kinds the legend hides; the journal starts hidden, because each day would add a point with no links
var shownMode = null;  // the mode the graph last drew, to refit when it changes

// Colors are read once per frame: the graph asks for them for every point
var colors = {};
function css(v) { return colors[v] || (colors[v] = getComputedStyle(document.documentElement).getPropertyValue(v).trim()); }
// Pages read by their title; the file name stays in the panel and in search
function nameOf(id) { return nodes[id] ? nodes[id].title || nodes[id].name : known[id] || id.split("/").pop().replace(/[.]md$/, ""); }
function matches(n, q) { return !q || n.title.toLowerCase().indexOf(q) >= 0 || n.name.toLowerCase().indexOf(q) >= 0; }
function localDay(offset) {
  var d = new Date(Date.now() - offset * 86400000);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function when(d) {
  if (d === localDay(0)) return L.today;
  if (d === localDay(1)) return L.yesterday;
  return new Date(d + "T12:00:00").toLocaleDateString(S.lang, { day: "numeric", month: "short" });
}
var AGENTS = { "claude-code": "Claude Code", "claude-desktop": "Claude Desktop", codex: "Codex", cursor: "Cursor", gemini: "Gemini", chatgpt: "ChatGPT", copilot: "Copilot" };
function who(agent) { return agent === "dashboard" ? L.fromDash : agent === "human" ? L.you : AGENTS[agent] || agent; }
function pageButton(id) { return el("button", { type: "button", className: "linkish", text: nameOf(id), on: { click: function () { select(id); } } }); }

function loadOverview() {
  return Promise.all([api("GET", "/api/overview"), api("GET", "/api/history")]).then(function (r) {
    O = r[0];
    H = r[1];
    var gone = {};
    H.filter(isDropped).forEach(function (e) { gone[e.path] = (gone[e.path] || 0) + 1; });
    O.nodes.forEach(function (n) { n.dropped = gone[n.id] || 0; });
    // Names for the activity and the panel, before the graph has placed anything
    O.nodes.forEach(function (n) { if (!nodes[n.id]) nodes[n.id] = { id: n.id, name: n.name, title: n.title }; });
    // Pages deleted since the last load stop being clickable
    var live = {};
    O.nodes.forEach(function (n) { live[n.id] = true; });
    Object.keys(nodes).forEach(function (id) { if (!live[id]) delete nodes[id]; });
  });
}

function renderDash() {
  ["title", "aria-label"].forEach(function (a) { document.querySelector(".gear").setAttribute(a, L.toSettings); });
  document.getElementById("settings-label").textContent = L.toSettings;
  document.getElementById("ver").textContent = "v" + S.version;
  document.getElementById("search").placeholder = L.search;
  document.getElementById("search").setAttribute("aria-label", L.search);
  document.getElementById("graph").setAttribute("aria-label", L.graphLabel);
  document.getElementById("notices").replaceChildren.apply(document.getElementById("notices"), notices());
  if (!O) {
    loadOverview().then(renderDash).then(function () {
      // If the user typed in the search while the memory was loading, search again now
      var input = document.getElementById("search");
      if (document.activeElement === input) input.dispatchEvent(new Event("input"));
    }).catch(function (e) { toast(e.message, true); });
    return;
  }
  if (!started) {
    started = true;
    if (S.graphStart === "last" && O.last) { near = true; sel = cursor = O.last; rightView = "panel"; }
  }
  renderLeft();
  renderRight();
  renderModes();
  renderGraph();
}

function renderLeft() {
  var c = document.getElementById("left");
  c.textContent = "";
  c.appendChild(el("h2", { text: L.inMemory }));
  // Pages opens the list; the others show their entries in the right column
  [["pages", O.counts.pages], ["decisions", O.counts.decisions], ["ideas", O.counts.ideas], ["todo", O.counts.todos]].forEach(function (r) {
    var open = r[0] === "pages"
      ? function () { if (mode !== "list") { mode = "list"; renderModes(); renderGraph(); } }
      : function () { showEntries(r[0], true); };
    var label = el("span", { className: "lbl" }, [el("span", { text: L.num[r[0]] }), L.hints[r[0]] && el("small", { text: L.hints[r[0]] })]);
    c.appendChild(el("button", { type: "button", className: "num", "data-key": r[0], "aria-current": rightView === "list:" + r[0] ? "true" : "false", on: { click: open } }, [label, el("strong", { text: String(r[1]) })]));
  });
  if (O.topics.length) {
    c.appendChild(el("h2", { text: L.topics }));
    (allTopics ? O.topics : O.topics.slice(0, 5)).forEach(function (t) {
      var kids = [el("span", { text: t.title }), el("span", { text: String(t.pages) })];
      c.appendChild(t.page && nodes[t.page]
        ? el("button", { type: "button", className: "row", on: { click: function () { select(t.page); } } }, kids)
        : el("div", { className: "row" }, kids));
    });
    if (O.topics.length > 5) c.appendChild(el("button", { type: "button", className: "linkish more", text: allTopics ? L.fewer : L.andMore(O.topics.length - 5), on: { click: function () {
      allTopics = !allTopics;
      renderLeft();
      document.querySelector("#left button.more").focus();
    } } }));
  }
  // Claude Code first. It is only shown: Recall never edits its settings
  var apps = S.claude.concat(S.apps).filter(function (a) { return a.installed; });
  if (apps.length) {
    c.appendChild(el("h2", { text: L.appsUsing }));
    apps.forEach(function (a) {
      c.appendChild(el("div", { className: "app" + (a.connected ? "" : " off") }, [el("span", { className: "dot" + (a.connected ? "" : " off") }), el("span", { text: a.connected ? a.name : L.notLinked(a.name) })]));
    });
  }
}

// Marks, in the left column, the list that the right column is showing
function markLeft() {
  [].forEach.call(document.querySelectorAll("#list button"), function (b) { b.setAttribute("aria-current", b.getAttribute("data-id") === sel ? "true" : "false"); });
  [].forEach.call(document.querySelectorAll("#left button.num"), function (b) { b.setAttribute("aria-current", rightView === "list:" + b.getAttribute("data-key") ? "true" : "false"); });
  [].forEach.call(document.querySelectorAll("#time [data-id]"), function (g) { g.classList.toggle("on", rightView === "time" && pickedMark === g.getAttribute("data-id")); });
}

var MAIN = ["secret", "broken-link", "orphan", "old-idea", "to-ingest", "stale"];

function renderRight() {
  if (rightView === "panel" && sel && nodes[sel]) return showPanel(sel, false);
  if (rightView.indexOf("care:") === 0) return showConcerned(rightView.slice(5), false);
  if (rightView.indexOf("list:") === 0) return showEntries(rightView.slice(5), false);
  if (rightView === "time") return showMoment(false);
  // A refresh must not close the old text while the person copies from it
  if (rightView === "kept" && document.querySelector("#right .was")) return;
  rightView = "activity";
  markLeft();
  var c = document.getElementById("right");
  c.textContent = "";
  // Problems come first. When there are none, the line that says so goes below the recent changes
  var care = O.kept.map(function (k) {
    return el("div", { className: "issue" }, [
      el("div", null, [nodes[k.path] ? pageButton(k.path) : nameOf(k.path), L.keptNote]),
      el("div", { className: "row-actions" }, [btn(L.keptShow, function () { showKept(k); }), btn(L.keptOk, function () { keptDone(k); })])
    ]);
  });
  MAIN.forEach(function (k) {
    var n = O.problems.filter(function (p) { return p.kind === k; }).length;
    if (n) care.push(el("button", { type: "button", className: "care" + (k === "secret" ? " bad" : ""), on: { click: function () { showConcerned(k, true); } } }, [el("strong", { text: String(n) }), el("span", { text: L.careKinds[k] })]));
  });
  var other = O.problems.filter(function (p) { return MAIN.indexOf(p.kind) < 0; }).length;
  if (other) care.push(el("div", { className: "care quiet" }, [el("strong", { text: String(other) }), el("span", { text: L.otherProblems })]));
  if (care.length) {
    c.appendChild(el("h2", { text: L.care }));
    care.forEach(function (x) { c.appendChild(x); });
  }
  c.appendChild(el("h2", { text: L.recent }));
  // Several saves in a row on the same page read as one line
  var groups = [];
  O.recent.forEach(function (x) {
    var g = groups[groups.length - 1];
    if (g && g.agent === x.agent && g.page === x.page && g.date === x.date && g.action === x.action) g.n++;
    else groups.push({ agent: x.agent, page: x.page, date: x.date, action: x.action, n: 1 });
  });
  if (!groups.length) c.appendChild(el("p", { className: "more", text: L.noRecent }));
  groups.slice(0, 8).forEach(function (g) {
    var did = (L.did[g.action] || L.did.other)(g.n);
    c.appendChild(el("div", { className: "change" }, [
      el("span", { className: "who", text: who(g.agent) + " " }),
      el("span", { className: "what", text: did + " " }),
      g.page && nodes[g.page] ? pageButton(g.page) : null,
      el("span", { className: "what", text: (g.page && nodes[g.page] ? ", " : "") + when(g.date) })
    ]));
  });
  if (!care.length) {
    c.appendChild(el("h2", { text: L.care }));
    c.appendChild(el("p", { className: "more", text: L.nothingToFix }));
  }
}

function keptDone(k) {
  rightView = "activity";
  api("POST", "/api/kept/done", { id: k.id }).then(loadOverview).then(renderDash).catch(function (e) { toast(e.message, true); });
}

// Shows the old text of a page that someone else changed during a save
function showKept(k) {
  rightView = "kept";
  markLeft();
  api("GET", "/api/kept?id=" + encodeURIComponent(k.id)).then(function (r) {
    if (rightView !== "kept") return;
    var c = document.getElementById("right");
    var title = el("h3", { text: nameOf(k.path), tabIndex: -1 });
    c.textContent = "";
    c.appendChild(el("div", { className: "panel-head" }, [title, btn(L.back, function () { rightView = "activity"; renderRight(); })]));
    c.appendChild(el("div", { className: "meta", text: L.keptLead }));
    c.appendChild(el("div", { className: "acts" }, [btn(L.keptOk, function () { keptDone(k); }, true), copyButton(r.text)]));
    c.appendChild(el("code", { className: "was", text: r.text }));
    title.focus();
  }).catch(function (e) { rightView = "activity"; toast(e.message, true); });
}

// The pages a kind of problem concerns; the graph moves to the first one
function showConcerned(kind, move) {
  rightView = "care:" + kind;
  markLeft();
  var paths = [];
  O.problems.forEach(function (p) { if (p.kind === kind && p.path && paths.indexOf(p.path) < 0) paths.push(p.path); });
  var c = document.getElementById("right");
  c.textContent = "";
  var back = btn(L.back, function () { rightView = "activity"; renderRight(); });
  c.appendChild(el("div", { className: "panel-head" }, [el("h3", { text: L.careKinds[kind], tabIndex: -1 }), back]));
  c.appendChild(el("h2", { text: L.concerned }));
  paths.forEach(function (p) { c.appendChild(el("div", { className: "row" }, [nodes[p] ? pageButton(p) : el("span", { text: p })])); });
  if (move) {
    c.querySelector("h3").focus();
    var first = paths.filter(function (p) { return nodes[p]; })[0];
    if (first) { cursor = first; focusGraph(first); }
  }
}

// Decisions, ideas or things to do, by page; a page title opens the page, and its Back comes here
function showEntries(key, move) {
  if (sel) select(null);
  var view = "list:" + key;
  rightView = view;
  markLeft();
  var c = document.getElementById("right");
  // A refresh redraws the list: focus inside it stays on its title
  if (c.contains(document.activeElement)) move = true;
  c.textContent = "";
  c.setAttribute("aria-busy", "true");
  var title = el("h3", { text: L.num[key], tabIndex: -1 });
  c.appendChild(el("div", { className: "panel-head" }, [title, btn(L.close, function () { rightView = "activity"; renderRight(); })]));
  if (L.hints[key]) c.appendChild(el("div", { className: "meta", text: L.hints[key] }));
  var wait = c.appendChild(el("p", { className: "more", text: L.loading }));
  if (move) title.focus();
  api("GET", "/api/entries?kind=" + { decisions: "decision", ideas: "idea", todo: "todo" }[key]).then(function (groups) {
    if (rightView !== view) return;
    c.removeAttribute("aria-busy");
    wait.remove();
    if (!groups.length) c.appendChild(el("p", { className: "more", text: L.noEntries[key] }));
    groups.forEach(function (g) {
      known[g.path] = g.title;
      var name = nodes[g.path]
        ? el("button", { type: "button", className: "linkish", text: g.title, on: { click: function () { select(g.path, false, view); } } })
        : g.title;
      c.appendChild(el("h2", {}, [name]));
      c.appendChild(el("ul", { className: "entries" }, g.items.map(function (it) {
        return el("li", {}, [it.date && el("span", { className: "when", text: when(it.date) }), it.text]);
      })));
    });
  }).catch(function (e) { c.removeAttribute("aria-busy"); toast(e.message, true); });
}

function showPanel(id, focus) {
  rightView = "panel";
  markLeft();
  var c = document.getElementById("right");
  function head(text) {
    var title = el("h3", { text: text, tabIndex: -1 });
    c.appendChild(el("div", { className: "panel-head" }, [title, btn(L.close, function () { select(null); })]));
    return title;
  }
  // The head shows at once, so the click answers before the page arrives
  c.textContent = "";
  c.setAttribute("aria-busy", "true");
  var first = head(nameOf(id));
  c.appendChild(el("p", { className: "more", text: L.loading }));
  if (focus) first.focus();
  api("GET", "/api/page?path=" + encodeURIComponent(id)).then(function (p) {
    if (sel !== id) return;
    var had = document.activeElement === first;
    known[id] = p.title;
    Object.keys(p.names || {}).forEach(function (k) { known[k] = p.names[k]; });
    c.textContent = "";
    c.removeAttribute("aria-busy");
    var title = head(p.title);
    var type = p.type && L.types[p.type] ? " (" + L.types[p.type] + ")" : "";
    c.appendChild(el("div", { className: "meta", text: [L.kindOf[p.kind] + type, p.created && L.created(when(p.created)), p.updated && L.updated(when(p.updated))].filter(Boolean).join(", ") }));
    O.problems.filter(function (x) { return x.path === id && L.issueText[x.kind]; }).forEach(function (x) {
      var text = typeof L.issueText[x.kind] === "function" ? L.issueText[x.kind](x.detail) : L.issueText[x.kind];
      var box = el("div", { className: "issue" + (x.kind === "secret" ? " bad" : "") }, [el("div", { text: text })]);
      if (x.ok) {
        box.appendChild(el("div", { className: "meta", text: L.dismissNote }));
        box.appendChild(btn(L.dismiss[x.kind], function (e) {
          busy(e.currentTarget, true);
          api("POST", "/api/dismiss", { path: id, ok: x.ok })
            .then(function () {
              toast(L.dismissed, false, { label: L.undo, run: function () {
                api("POST", "/api/undismiss", { path: id })
                  .then(function () { toast(L.undone); return loadOverview(); })
                  .then(renderDash)
                  .catch(function (err) { toast(err.message, true); });
              } });
              return loadOverview();
            })
            .then(renderDash)
            .catch(function (err) { toast(err.message, true); });
        }));
      }
      c.appendChild(box);
    });
    var acts = [];
    if (trail.length) acts.push(btn(L.back, function () { select(trail.pop(), true); }));
    else if (listBack) acts.push(btn(L.back, function () { var v = listBack; select(null); if (v === "time") showMoment(true); else showEntries(v.slice(5), true); }));
    acts.push(btn(L.openFile, function () { api("POST", "/api/open-page", { path: id }).catch(function (e) { toast(e.message, true); }); }, true));
    c.appendChild(el("div", { className: "acts" }, acts));
    c.appendChild(el("div", { className: "file", text: p.path }));
    [[L.linksOut, p.out], [L.linksIn, p.in]].forEach(function (r) {
      c.appendChild(el("h2", { text: r[0] }));
      c.appendChild(r[1].length ? el("div", { className: "links" }, r[1].map(pageButton)) : el("div", { className: "more", text: L.none }));
    });
    var old = H.filter(function (e) { return e.path === id && isDropped(e); }).reverse();
    if (old.length) {
      c.appendChild(el("h2", { text: L.below }));
      c.appendChild(el("ul", { className: "entries" }, old.map(function (e) {
        return el("li", {}, [el("span", { className: "when", text: L.entryKind[e.kind] + ", " + dayName(e.date) }), e.text, endNote(e)]);
      })));
    }
    if (p.excerpt) c.appendChild(el("div", { className: "excerpt", text: p.excerpt }));
    if (had) title.focus();
    caption();
  }).catch(function (e) { c.removeAttribute("aria-busy"); toast(e.message, true); });
}

// fromBack: the Back button, which must not add the page it leaves to the trail again.
// from: the list the page was opened from, so Back can return to it
function select(id, fromBack, from) {
  if (id && !sel) { opener = document.activeElement; listBack = from || null; }
  if (id && sel && sel !== id && !fromBack) trail.push(sel);
  if (!id) { trail = []; listBack = null; }
  sel = id;
  if (id) { cursor = id; showPanel(id, true); if (near) renderGraph(); else { caption(); redraw(); fit(id); } }
  else {
    rightView = "activity";
    renderRight();
    if (near) renderGraph(); else { caption(); redraw(); fit(null); }
    if (opener && document.contains(opener)) opener.focus();
    opener = null;
  }
  announce();
}
