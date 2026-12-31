// Arrow keys walk along the links: the neighbour closest to the arrow's direction
document.getElementById("graph").addEventListener("keydown", function (e) {
  if (!O || mode === "list" || e.target.id !== "graph") return;
  keyNav = true;
  var dirs = { ArrowRight: 0, ArrowDown: 90, ArrowLeft: 180, ArrowUp: -90 };
  if (e.key in dirs) {
    e.preventDefault();
    if (!cursor || !nodes[cursor]) { cursor = (O.nodes.slice().sort(function (a, b) { return b.links - a.links; })[0] || {}).id; }
    else {
      var from = nodes[cursor], best = null, bestDiff = 1e9;
      neighbours(cursor).forEach(function (id) {
        var to = nodes[id];
        if (!to || to.x === undefined) return;
        var a = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI, diff = Math.abs(((a - dirs[e.key] + 540) % 360) - 180);
        if (diff < bestDiff) { bestDiff = diff; best = id; }
      });
      if (best) cursor = best;
    }
    focusGraph(cursor);
    announce();
  } else if (e.key === "Enter" && cursor) { e.preventDefault(); select(cursor); }
});
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape") return;
  // In a field or in the update window Esc has its own meaning
  if (location.hash === "#settings") { if (S && S.configured && !e.target.closest("input[type=text], select, dialog")) location.hash = ""; }
  else if (sel) select(null);
  else if (rightView === "time") closeMoment();
});
document.getElementById("graph").addEventListener("focus", redraw);
document.addEventListener("pointerdown", function () { keyNav = false; }, true);
document.getElementById("fit").addEventListener("click", function () { fit(null); });
document.getElementById("untangle").addEventListener("click", function () {
  // An open page dims all the pages not linked to it, and the new order would not be seen
  if (sel && !near) select(null);
  untangle(!untangled);
});
document.getElementById("near").addEventListener("change", function (e) { near = e.target.checked; renderGraph(); });
document.getElementById("graph").addEventListener("blur", redraw);
