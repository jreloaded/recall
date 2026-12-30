// Search: names that match; arrows move through them, Enter or a click picks one (ARIA combobox)
(function () {
  var input = document.getElementById("search");
  var box = document.getElementById("results");
  var found = [], at = 0;
  function close() {
    box.className = "results hidden";
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  function mark() {
    [].forEach.call(box.querySelectorAll("[role=option]"), function (o, i) {
      o.className = i === at ? "on" : "";
      o.setAttribute("aria-selected", i === at ? "true" : "false");
      if (i === at) { input.setAttribute("aria-activedescendant", o.id); o.scrollIntoView({ block: "nearest" }); }
    });
  }
  function pick(id) { input.value = ""; close(); if (mode === "list") renderList(); select(id); }
  input.addEventListener("input", function () {
    if (mode === "list") { renderList(); close(); return; }
    var q = input.value.trim().toLowerCase();
    // Titles that start with the words come first, shortest first
    var starts = function (n) { return n.title.toLowerCase().indexOf(q) === 0 ? 0 : 1; };
    found = q && O ? O.nodes.filter(function (n) { return matches(n, q); })
      .sort(function (a, b) { return starts(a) - starts(b) || a.title.length - b.title.length; }).slice(0, 8) : [];
    at = 0;
    box.textContent = "";
    if (!q || !O) return close();
    found.forEach(function (n, i) {
      box.appendChild(el("div", { id: "hit-" + i, role: "option", text: n.title, on: { mousedown: function (e) { e.preventDefault(); pick(n.id); } } }));
    });
    if (!found.length) box.appendChild(el("p", { text: L.noResults }));
    box.className = "results";
    input.setAttribute("aria-expanded", found.length ? "true" : "false");
    if (found.length) mark(); else input.removeAttribute("aria-activedescendant");
  });
  input.addEventListener("keydown", function (e) {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && found.length && box.className === "results") {
      e.preventDefault();
      at = (at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length;
      mark();
    }
    if (e.key === "Enter" && found.length && box.className === "results") pick(found[at].id);
    // In the list the matches are the rows below, so Enter opens the first
    else if (e.key === "Enter" && mode === "list" && O) {
      var q = input.value.trim().toLowerCase();
      var first = q && document.querySelector("#list button");
      if (first) pick(first.getAttribute("data-id"));
    }
    // Esc here only clears the search: the open page stays open
    if (e.key === "Escape") { e.stopPropagation(); input.value = ""; found = []; close(); if (mode === "list") renderList(); }
  });
  input.addEventListener("blur", close);
  input.addEventListener("focus", function () { if (input.value.trim() && mode !== "list") input.dispatchEvent(new Event("input")); });
})();
