// The pages by kind. Under Topics each topic starts with its main page and the others follow, marked sub
function listGroups(list) {
  var main = {};
  list.forEach(function (n) { if (n.topic && n.name === n.topic) main[n.topic] = n; });
  function key(n) { return main[n.topic] || n; }
  return ["memory", "wiki", "journal", "raw", "other"].map(function (kind) {
    var items = list.filter(function (n) { return n.kind === kind; }).sort(function (a, b) {
      if (kind === "journal") return b.name.localeCompare(a.name);
      var x = key(a), y = key(b);
      return x === y ? (b === x) - (a === x) || a.title.localeCompare(b.title) : x.title.localeCompare(y.title) || x.id.localeCompare(y.id);
    });
    return { kind: kind, items: items.map(function (n) { return { node: n, sub: key(n) !== n }; }) };
  }).filter(function (g) { return g.items.length; });
}

// The sections of the list the person has closed; the long, less used ones start closed
var shut = { journal: true, raw: true };
function renderList() {
  var list = document.getElementById("list");
  var q = document.getElementById("search").value.trim().toLowerCase();
  list.textContent = "";
  caption();
  var groups = listGroups(O.nodes.filter(function (n) { return matches(n, q); }));
  if (!groups.length) list.appendChild(el("p", { className: "more", text: L.noResults }));
  groups.forEach(function (g) {
    // While searching every match shows, also in the closed sections
    var d = el("details", { open: !!q || !shut[g.kind] }, [
      el("summary", {}, [el("span", { className: "dot", style: "--k:var(--k-" + g.kind + ")" }), L.kinds[g.kind], el("small", { text: String(g.items.length) })])
    ].concat(g.items.map(function (x) {
      return el("button", { type: "button", className: x.sub ? "sub" : "", "data-id": x.node.id, "aria-current": x.node.id === sel ? "true" : "false", on: { click: function () { select(x.node.id); } } },
        [x.node.title, x.node.updated && g.kind !== "journal" ? el("small", { text: when(x.node.updated) }) : null]);
    })));
    d.querySelector("summary").addEventListener("click", function () { if (!q) shut[g.kind] = d.open; });
    list.appendChild(d);
  });
}
