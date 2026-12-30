function renderModes() {
  var m = document.getElementById("modes");
  m.textContent = "";
  ["overview", "timeline", "list"].forEach(function (k) {
    m.appendChild(el("button", { type: "button", text: L.modes[k], "aria-pressed": mode === k ? "true" : "false", on: { click: function () { if (k === mode) return fit(null); mode = k; renderModes(); renderGraph(); } } }));
  });
  document.getElementById("near-label").className = "near" + (mode !== "overview" ? " hidden" : "");
  document.getElementById("near-text").textContent = L.nearby;
  document.getElementById("near").checked = near;
  var menu = document.getElementById("about"), count = {};
  menu.className = mode === "timeline" && H && H.length ? "" : "hidden";
  menu.setAttribute("aria-label", L.topic);
  menu.textContent = "";
  (H || []).forEach(function (e) { count[e.topic || ""] = (count[e.topic || ""] || 0) + 1; });
  if (about !== null && !count[about]) about = null;
  menu.appendChild(el("option", { value: "all", text: L.allTopics }));
  Object.keys(count).sort(function (a, b) { return count[b] - count[a]; }).forEach(function (k) { menu.appendChild(el("option", { value: "." + k, text: topicName(k) + " (" + count[k] + ")", selected: about === k })); });
  var lg = document.getElementById("legend");
  lg.textContent = "";
  lg.setAttribute("role", "group");
  lg.setAttribute("aria-label", L.legendLabel);
  // The list needs no legend: it shows every kind in its own section
  if (mode === "list") return;
  var kinds = mode === "timeline"
    ? ["decision", "idea", "todo", "fact"].filter(function (k) { return H && H.some(function (e) { return e.kind === k; }); })
    : ["memory", "wiki", "journal", "raw", "other"].filter(function (k) { return O.nodes.some(function (n) { return n.kind === k; }); });
  if (kinds.length && !kinds.some(function (k) { return !hidden[k]; })) hidden = {};
  kinds.forEach(function (k) {
    lg.appendChild(el("button", { type: "button", "aria-pressed": hidden[k] ? "false" : "true", on: { click: function () {
      // One kind always stays, or the graph would be empty
      if (!hidden[k] && !kinds.some(function (x) { return x !== k && !hidden[x]; })) return;
      hidden[k] = !hidden[k];
      renderModes();
      renderGraph();
      var again = lg.querySelectorAll("button")[kinds.indexOf(k)];
      if (again) again.focus();
    } } }, [mode === "timeline" ? svg("svg", { width: 14, height: 14, viewBox: "0 0 14 14", "aria-hidden": "true" }, [shape(k, 7, 7, 5)]) : el("i", { style: "background:var(--k-" + k + ")" }), L.kinds[k]]));
  });
}

// The page that "only nearby pages" is centered on, if any. For a page that is not in the graph (index,
// log) the whole graph stays
function focused() { return near && mode === "overview" && nodes[sel] ? sel : null; }
function visible() {
  var center = focused();
  var keep = center && neighbours(center);
  return O.nodes.filter(function (n) { return n.id === center || (!hidden[n.kind] && (!keep || keep.indexOf(n.id) >= 0)); });
}

function neighbours(id) {
  var out = [];
  O.edges.forEach(function (e) {
    var other = e[0] === id ? e[1] : e[1] === id ? e[0] : null;
    if (other && out.indexOf(other) < 0) out.push(other);
  });
  return out;
}

// New data restarts the physics of the graph at full force, so every click on the legend would move all
// the points for seconds. To avoid it, the points already placed are fixed and only the new ones move.
// When most points are new, none is fixed. onEngineStop frees them again
function pin(list) {
  var placed = list.filter(function (n) { return n.x !== undefined; });
  var keep = placed.length * 2 > list.length;
  list.forEach(function (n) { n.fx = keep ? n.x : undefined; n.fy = keep ? n.y : undefined; });
}

function renderGraph() {
  var graph = document.getElementById("graph");
  var list = document.getElementById("list");
  var empty = document.getElementById("empty");
  var cap = document.getElementById("caption");
  var fitBtn = document.getElementById("fit");
  fitBtn.className = "btn fit hidden";
  empty.className = "empty hidden";
  document.getElementById("time").className = "time" + (mode === "timeline" ? "" : " hidden");
  if (mode === "timeline") {
    graph.className = "hidden"; list.className = "list hidden";
    if (shownMode !== mode) timeDraw = true;
    shownMode = mode;
    renderTime();
    return;
  }
  if (!O.nodes.length) {
    graph.className = "hidden"; list.className = "list hidden";
    empty.textContent = "";
    empty.appendChild(el("b", { text: L.emptyTitle }));
    empty.appendChild(el("span", { text: L.emptyHow }));
    empty.className = "empty";
    cap.textContent = "";
    return;
  }
  var shown = visible();
  inGraph = {};
  if (mode === "overview") shown.forEach(function (n) { inGraph[n.id] = true; });
  caption();
  if (mode === "list") {
    graph.className = "hidden";
    list.className = "list";
    shownMode = "list";
    renderList();
    return;
  }
  var modeChanged = shownMode !== mode;
  shownMode = mode;
  list.className = "list hidden";
  graph.className = "";
  fitBtn.className = "btn fit";
  fitBtn.textContent = L.fit;
  var ids = {};
  shown.forEach(function (n) { ids[n.id] = true; });
  // Reuse the node objects force-graph already placed, so nothing jumps when the data reloads
  var data = {
    nodes: shown.map(function (n) { var o = nodes[n.id] || {}; Object.keys(n).forEach(function (k) { o[k] = n[k]; }); nodes[n.id] = o; return o; }),
    links: O.edges.filter(function (e) { return ids[e[0]] && ids[e[1]]; }).map(function (e) { return { source: e[0], target: e[1] }; })
  };
  if (!G) makeGraph(graph);
  pin(data.nodes);
  // Same pages and links as last time (back on the window, after a dismiss): leave the graph as the person left it
  var shape = (focused() ? "near" : mode) + "|" + data.nodes.map(function (n) { return n.id; }).join(",") + "|" + data.links.map(function (l) { return l.source + ">" + l.target; }).join(",");
  if (shape === lastShape) {
    redraw();
    // Back from the list or the settings, the view may still be zoomed on a few points
    if (modeChanged) setTimeout(function () { fit(mode === "overview" ? sel : null); }, 30);
    return;
  }
  // Fit the view only when what is shown changes on purpose: first open, or another mode or centre
  if (lastShape === null || shape.split("|")[0] !== lastShape.split("|")[0] || focused()) fitSoon = true;
  lastShape = shape;
  G.width(graph.clientWidth).height(graph.clientHeight).graphData(data);
  // Warmup has placed the points already: fit now, and once more when they settle
  if (fitSoon) setTimeout(function () { fit(null); }, 30);
}

var fitSoon = false;
var lastShape = null;
var inGraph = {};      // ids the graph shows right now
var keyNav = false;    // the last input came from the keyboard, not the mouse

// tallest: writes the longest caption, the one for today with the help text, so the timeline can leave
// enough room for it
function caption(tallest) {
  var s = mode === "overview" ? sel : null, all = O.nodes.length, q = document.getElementById("search").value.trim().toLowerCase();
  var n = mode === "list" ? O.nodes.filter(function (x) { return matches(x, q); }).length : visible().length;
  var c = document.getElementById("caption");
  if (mode === "timeline") {
    c.textContent = H ? "" : L.loading;
    if (!H || !H.length) return;
    var past = tallest ? null : asOf, day = past || localDay(0), all = timeList(), now = all.filter(function (e) { return holdsOn(e, day); });
    c.appendChild(el("strong", { text: (past ? L.wasOn(longDay(past)) : L.isNow) + ":" }));
    c.appendChild(document.createTextNode(" " + L.holding(now.length, past ? now.filter(function (e) { return !holdsOn(e, localDay(0)); }).length : 0) + " "));
    if (past) c.appendChild(el("button", { type: "button", className: "linkish", text: L.toToday, on: { click: function () { backToToday(); } } }));
    else c.appendChild(el("span", { className: "help", text: L.timeHelp }));
    return;
  }
  c.textContent = focused() ? L.showing.near(nameOf(sel))
    : s ? (inGraph[s] ? L.showing.sel(nameOf(s), neighbours(s).length) : L.showing.out(nameOf(s)))
    : n === all ? L.showing.all(all) : L.showing.some(n, all);
  // How to read the graph, until a page is open
  if (mode === "overview" && !s) c.appendChild(el("span", { className: "help", text: near ? L.nearbyHelp : L.graphHelp }));
}

// Long titles keep their start; imported sources named "Tool folder / part" keep the part that tells them apart
function short(t) {
  if (t.length <= 22) return t;
  var i = t.lastIndexOf(" / ");
  if (i > 0) {
    var mid = t.split(" ")[0] + " …" + t.slice(i);
    return mid.length <= 34 ? mid : "…" + t.slice(i + 1, i + 30);
  }
  return t.slice(0, 21).trim() + "…";
}

// What the graph highlights: the page under the mouse, the open page, or the keyboard's page while the graph
// has keyboard focus. A page the graph does not show (index, log) dims nothing
function lit() {
  var f = hover || sel || (keyNav && document.activeElement === document.getElementById("graph") ? cursor : null);
  return f && inGraph[f] ? f : null;
}

// Fits the whole graph, or an open page with its neighbours
function fit(id) {
  if (!G || mode !== "overview") return;
  var ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 400;
  var only = id && inGraph[id] ? neighbours(id).concat([id]) : null;
  // Zooming out stops a bit past the whole graph, so it never shrinks to a speck
  var b = G.getGraphBbox();
  if (b) G.minZoom(Math.min(1, 0.4 * Math.min(G.width() / (b.x[1] - b.x[0] || 1), G.height() / (b.y[1] - b.y[0] || 1))));
  if (!only) G.zoomToFit(ms, 90);
  else if (only.length > 1) G.zoomToFit(ms, 90, function (n) { return only.indexOf(n.id) >= 0; });
  else if (nodes[id] && nodes[id].x !== undefined) G.centerAt(nodes[id].x, nodes[id].y, ms);
}

// Labels go on top of every point, most linked first, and only where they do not cover another label
function drawLabels(ctx, scale) {
  var f = lit(), near = f ? neighbours(f).concat([f]) : null, w = G.width(), boxes = [], bg = css("--bg"), ink = css("--ink");
  // Sources show their name only under the mouse or next to the page in focus
  var list = G.graphData().nodes.filter(function (n) { return n.x !== undefined && (near ? near.indexOf(n.id) >= 0 : n.kind !== "raw"); });
  list.sort(function (a, b) { return (b.id === f) - (a.id === f) || (b.links || 0) - (a.links || 0); });
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  list.forEach(function (n) {
    var t = n.title || n.name, full = n.id === f, text = full ? t : short(t);
    ctx.font = (full ? "600 " : "") + 12 / scale + "px system-ui, sans-serif";
    var tw = ctx.measureText(text).width, r = radius(n, scale), gap = 6 / scale, h = 15 / scale, x = n.x + r + gap;
    // Near the right edge the label goes left of its point, so the column does not cut it
    if (G.graph2ScreenCoords(x + tw, n.y).x > w - 8) x = n.x - r - gap - tw;
    // A long name too wide for either side starts at the left edge instead of leaving the view
    if (G.graph2ScreenCoords(x, n.y).x < 8) x = G.screen2GraphCoords(8, 0).x;
    var b = [x - 3 / scale, n.y - h / 2, x + tw + 3 / scale, n.y + h / 2];
    if (!full && boxes.some(function (o) { return b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]; })) return;
    boxes.push(b);
    ctx.strokeStyle = bg; ctx.lineWidth = 3 / scale; ctx.strokeText(text, x, n.y);
    ctx.fillStyle = ink; ctx.fillText(text, x, n.y);
  });
}

function radius(n, scale) { return (4 + Math.sqrt(n.links || 0) * 2.4) * Math.max(0.6, Math.min(scale, 1.4)) / scale; }

function makeGraph(box) {
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  G = ForceGraph()(box)
    .nodeId("id")
    .nodeLabel(null)
    .linkColor(function (l) { var f = lit(); return !f ? css("--edge") : l.source.id === f || l.target.id === f ? css("--accent") : css("--edge-dim"); })
    .linkWidth(function (l) { var f = lit(); return f && (l.source.id === f || l.target.id === f) ? 1.6 : 1; })
    .nodeCanvasObject(function (n, ctx, scale) {
      var f = lit(), near = f ? neighbours(f).concat([f]) : null, dim = near && near.indexOf(n.id) < 0, r = radius(n, scale);
      ctx.globalAlpha = dim ? 0.35 : 1;
      ctx.fillStyle = css("--k-" + n.kind);
      ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, 2 * Math.PI); ctx.fill();
      if (n.id === sel || (n.id === cursor && n.id === f)) {
        ctx.strokeStyle = css("--ink"); ctx.lineWidth = 2 / scale;
        ctx.beginPath(); ctx.arc(n.x, n.y, r + 3 / scale, 0, 2 * Math.PI); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    })
    .onRenderFramePre(function () { colors = {}; })
    .onRenderFramePost(drawLabels)
    .nodePointerAreaPaint(function (n, color, ctx, scale) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(n.x, n.y, radius(n, scale) + 4 / scale, 0, 2 * Math.PI); ctx.fill(); })
    .onNodeHover(function (n) { hover = n ? n.id : null; box.style.cursor = n ? "pointer" : null; redraw(); })
    .onNodeClick(function (n) { select(n.id); })
    .onBackgroundClick(function () { if (sel) select(null); })
    .warmupTicks(80)
    .cooldownTime(4000)
    .maxZoom(4)
    .onEngineStop(function () { G.graphData().nodes.forEach(function (n) { n.fx = n.fy = undefined; }); if (fitSoon) { fitSoon = false; fit(null); } });
  // Pull linked pages slightly to the center, so groups not linked to each other do not drift out of view
  var linked = [], alone = [];
  function gravity(alpha) { linked.forEach(function (n) { n.vx -= n.x * 0.02 * alpha; n.vy -= n.y * 0.02 * alpha; }); }
  gravity.initialize = function (list) { linked = list.filter(function (n) { return n.links; }); };
  G.d3Force("gravity", gravity);
  // Pages without links go in rows below the graph, instead of being scattered around it.
  // Sources come first, close together because their names are hidden. The other pages get space for the name
  function rows() {
    var x = linked.map(function (n) { return n.x; }), y = linked.map(function (n) { return n.y; });
    var middle = x.length ? (Math.min.apply(null, x) + Math.max.apply(null, x)) / 2 : 0, top = y.length ? Math.max.apply(null, y) + 45 : 0;
    alone.forEach(function (n) { n.vx = (middle + n.slot[0] - n.x) * 0.3; n.vy = (top + n.slot[1] - n.y) * 0.3; });
  }
  rows.initialize = function (list) {
    alone = list.filter(function (n) { return !n.links; });
    var raw = alone.filter(function (n) { return n.kind === "raw"; }), named = alone.filter(function (n) { return n.kind !== "raw"; });
    var a = Math.ceil(Math.sqrt(raw.length * 2)), b = Math.ceil(Math.sqrt(named.length / 4)), left = -(a * 16 + b * 160) / 2;
    raw.forEach(function (n, i) { n.slot = [left + i % a * 16, Math.floor(i / a) * 16]; });
    named.forEach(function (n, i) { n.slot = [left + a * 16 + 10 + i % b * 160, Math.floor(i / b) * 16]; });
  };
  G.d3Force("rows", rows);
  G.d3Force("charge").strength(function (n) { return n.links ? -90 : 0; });
  if (still) G.warmupTicks(200).cooldownTicks(0);
  // A new window size refits once it settles, so the view never stays cut off
  var settle = null;
  new ResizeObserver(function () {
    if (!G || !box.clientWidth || (box.clientWidth === G.width() && box.clientHeight === G.height())) return;
    G.width(box.clientWidth).height(box.clientHeight);
    clearTimeout(settle);
    // force-graph stops drawing when nothing moves: without redraw() the canvas keeps the old picture
    settle = setTimeout(function () { fit(mode === "overview" ? sel : null); redraw(); }, 200);
  }).observe(box);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { colors = {}; redraw(); });
  box.addEventListener("pointerleave", function () { if (hover) { hover = null; redraw(); } });
  // Double click on empty space fits the view
  box.addEventListener("dblclick", function () { if (!hover) fit(null); });
}

// force-graph draws by itself only while points move. Setting an option again makes it draw once more
function redraw() { if (G) G.linkColor(G.linkColor()); }

function focusGraph(id) {
  var n = nodes[id];
  redraw();
  if (G && n && n.x !== undefined && mode === "overview") G.centerAt(n.x, n.y, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 400);
}

function announce() {
  var id = sel || cursor;
  document.getElementById("live").textContent = id && nodes[id] ? L.announce(nameOf(id), neighbours(id).length) : "";
}
