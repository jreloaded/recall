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
  menu.className = mode === "timeline" && H.length ? "" : "hidden";
  menu.setAttribute("aria-label", L.topic);
  menu.textContent = "";
  H.forEach(function (e) { count[e.topic || ""] = (count[e.topic || ""] || 0) + 1; });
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
    ? ["decision", "idea", "todo", "fact"].filter(function (k) { return H.some(function (e) { return e.kind === k; }); })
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
// When most points are new, none is fixed. Points without links are never fixed, so they stay in one
// group. onEngineStop frees them all again
function pin(list) {
  var placed = list.filter(function (n) { return n.x !== undefined; });
  var keep = placed.length * 2 > list.length;
  list.forEach(function (n) { var stay = keep && !n.alone && !n.moves; n.fx = stay ? n.x : undefined; n.fy = stay ? n.y : undefined; });
}

function renderGraph() {
  var graph = document.getElementById("graph");
  var list = document.getElementById("list");
  var empty = document.getElementById("empty");
  var cap = document.getElementById("caption");
  var corner = document.getElementById("corner");
  corner.className = "corner hidden";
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
  corner.className = "corner";
  document.getElementById("fit").textContent = L.fit;
  untangleButton();
  var ids = {};
  shown.forEach(function (n) { ids[n.id] = true; });
  var links = O.edges.filter(function (e) { return ids[e[0]] && ids[e[1]]; }).map(function (e) { return { source: e[0], target: e[1] }; });
  var tied = {};
  links.forEach(function (l) { tied[l.source] = tied[l.target] = true; });
  // Reuse the node objects force-graph already placed, so nothing jumps when the data reloads.
  // alone: no links to the pages shown now. moves: that has just changed, so pin() lets the page find a new place
  var data = {
    nodes: shown.map(function (n) {
      var o = nodes[n.id] || {};
      Object.keys(n).forEach(function (k) { o[k] = n[k]; });
      o.moves = o.alone === !!tied[n.id];
      o.alone = !tied[n.id];
      return nodes[n.id] = o;
    }),
    links: links
  };
  if (!G) { makeGraph(graph); openGraph(data.nodes); }
  startWaves();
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
  var refit = lastShape === null || shape.split("|")[0] !== lastShape.split("|")[0] || focused();
  lastShape = shape;
  // The untangled places are only for the pages shown before: find new ones for these
  if (untangled) { usualForces(); untangle(true); }
  G.width(graph.clientWidth).height(graph.clientHeight).graphData(data);
  // By then the warmup has placed the points
  if (refit) setTimeout(function () { fit(null); }, 30);
}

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
    c.textContent = "";
    if (!H.length) return;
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
  if (mode === "overview" && !s) c.appendChild(el("span", { className: "help", text: near ? L.nearbyHelp : untangled ? L.untangleHelp : L.graphHelp(visible().some(function (x) { return x.kind === "raw" && x.links; }), visible().some(function (x) { return x.dropped; })) }));
}

// Long titles keep their start; imported sources named "Tool folder / part" keep the part that tells them apart
function short(t, most) {
  most = most || 22;
  if (t.length <= most) return t;
  var i = t.lastIndexOf(" / ");
  if (i > 0) {
    var mid = t.split(" ")[0] + " …" + t.slice(i);
    return mid.length <= 34 ? mid : "…" + t.slice(i + 1, i + 30);
  }
  return t.slice(0, most - 1).trim() + "…";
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
  var all = G.graphData().nodes, only = id && inGraph[id] ? neighbours(id).concat([id]) : null;
  if (!all.length || all[0].x === undefined) return;
  // As long as the glide of the pages, when they are moving to other places
  var ms = gliding === null ? (tidyView ? 700 : 400) : GLIDE;
  var whole = tidyView || viewOf(all), to = only ? viewOf(all.filter(function (n) { return only.indexOf(n.id) >= 0; })) : whole;
  largeZone = null;
  // Zooming out stops a bit past the whole graph, so it never shrinks to a speck
  G.minZoom(Math.min(1, whole.zoom) * 0.4);
  // A page without links has no size to fit: the zoom stays as it is
  look(to.x, to.y, only && only.length < 2 ? G.zoom() : to.zoom, ms);
}
// The center and the zoom that show these pages, with a margin. While they glide, the places they are going to count
function viewOf(pages) {
  function ends(axis, tidy) { var v = pages.map(function (n) { return gliding === null || n[tidy] === undefined ? n[axis] : n[tidy]; }); return [Math.min.apply(null, v) - 4, Math.max.apply(null, v) + 4]; }
  var x = ends("x", "tidyX"), y = ends("y", "tidyY"), margin = 180;
  return { x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2, zoom: Math.min(G.maxZoom(), Math.max(1, G.width() - margin) / (x[1] - x[0]), Math.max(1, G.height() - margin) / (y[1] - y[0])) };
}

// Labels go on top of every point, most linked first, and only where they do not cover another label
function drawLabels(ctx, scale) {
  var f = lit(), near = f ? neighbours(f).concat([f]) : null, w = G.width(), boxes = [], bg = css("--bg"), ink = css("--ink"), soft = css("--soft");
  // Sources show their name only under the mouse or next to the page in focus
  var list = G.graphData().nodes.filter(function (n) { return n.x !== undefined && (near ? near.indexOf(n.id) >= 0 : n.kind !== "raw"); });
  list.sort(function (a, b) { return (b.id === f) - (a.id === f) || (b.links || 0) - (a.links || 0); });
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  list.forEach(function (n) {
    var p = G.graph2ScreenCoords(n.x, n.y), out = radius(n, scale) * scale;
    // Out of the window: its name would stay at the border, without its point
    if (p.x < -out || p.x > w + out || p.y < -out || p.y > G.height() + out) return;
    var t = n.title || n.name, full = n.id === f, text = full ? t : short(t, fullLines ? LONG_NAME : 0);
    ctx.font = (full ? "600 " : "") + 12 / scale + "px system-ui, sans-serif";
    var tw = ctx.measureText(text).width, r = radius(n, scale), gap = (full ? 10 : 6) / scale, h = (full ? 20 : 15) / scale, x = n.side === -1 ? n.x - r - gap - tw : n.x + r + gap;
    // Near the right edge the label goes left of its point, so the column does not cut it
    if (G.graph2ScreenCoords(x + tw, n.y).x > w - 8) x = n.x - r - gap - tw;
    // A long name too wide for either side starts at the left edge instead of leaving the view
    if (G.graph2ScreenCoords(x, n.y).x < 8) x = Math.max(n.side === -1 ? n.x + r + gap : -Infinity, G.screen2GraphCoords(8, 0).x);
    var side = (full ? 7 : 3) / scale, b = [x - side, n.y - h / 2, x + tw + side, n.y + h / 2];
    function taken() { return boxes.some(function (o) { return b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]; }); }
    if (!full && taken()) {
      if (!fullLines) return;
      // In the untangled graph there is often space on the other side
      x = x > n.x ? n.x - r - gap - tw : n.x + r + gap;
      b[0] = x - 3 / scale; b[2] = x + tw + 3 / scale;
      if (taken() || G.graph2ScreenCoords(x, n.y).x < 8 || G.graph2ScreenCoords(x + tw, n.y).x > w - 8) return;
    }
    boxes.push(b);
    ctx.globalAlpha = shownPart(n);
    if (full) {
      // The name of the page in focus is on a label, to tell it from the names of the pages linked to it
      ctx.fillStyle = css("--accent"); ctx.beginPath(); ctx.roundRect(b[0], b[1], b[2] - b[0], h, 5 / scale); ctx.fill();
      ctx.fillStyle = css("--accent-ink");
    } else {
      ctx.strokeStyle = bg; ctx.lineWidth = 3 / scale; ctx.strokeText(text, x, n.y);
      ctx.fillStyle = near ? soft : ink;
    }
    ctx.fillText(text, x, n.y);
    if (n.dropped && n.struck) ctx.fillRect(x, n.y, tw, 1 / scale);
    ctx.globalAlpha = 1;
  });
}

// Points keep almost the same size on screen at every zoom
function px(scale) { return Math.max(0.6, Math.min(scale, 1.4)) / scale; }
function radius(n, scale) { return (4 + Math.sqrt(n.links || 0) * 2.4) * px(scale); }

// The sign the timeline gives to entries that no longer hold: a red branch that ends with a cross. One per
// entry, three at most, on the left and below: the name of the page is on the right
function drawDropped(n, ctx, scale) {
  var count = Math.min(n.dropped, 3), r = radius(n, scale), u = px(scale);
  function at(angle, far) { return [n.x + Math.cos(angle) * (r + far * u), n.y + Math.sin(angle) * (r + far * u)]; }
  for (var i = 0; i < count; i++) {
    var a = 2.3 + (i - (count - 1) / 2) * 0.8, from = at(a, 0), bend = at(a, 8), end = at(a + 0.3, 13), c = 2.8 * u;
    ctx.beginPath();
    ctx.moveTo(from[0], from[1]); ctx.quadraticCurveTo(bend[0], bend[1], end[0], end[1]);
    ctx.moveTo(end[0] - c, end[1] - c); ctx.lineTo(end[0] + c, end[1] + c);
    ctx.moveTo(end[0] + c, end[1] - c); ctx.lineTo(end[0] - c, end[1] + c);
    ctx.lineCap = "round";
    // A wider line in the color of the background first, to keep the branch apart from the links under it
    ctx.strokeStyle = css("--bg"); ctx.lineWidth = 4.5 * u; ctx.stroke();
    // Dull, so it does not catch the eye before the pages do. Bright when its page is in focus
    ctx.strokeStyle = lit() === n.id ? css("--bad") : "color-mix(in srgb, " + css("--bad") + " 45%, " + css("--bg") + ")";
    ctx.lineWidth = (lit() === n.id ? 1.8 : 1.3) * u; ctx.stroke();
  }
}

function fromSource(l) { return l.target.kind === "raw"; }

// An arrow from a source to the page made from it. The link itself goes the other way: the page cites the source
function drawArrow(l, ctx, scale) {
  var from = l.target, to = l.source, u = px(scale);
  var start = radius(from, scale) + 1.5 * u, tip = Math.hypot(to.x - from.x, to.y - from.y) - radius(to, scale) - 1.5 * u, base = Math.max(start, tip - 4.5 * u);
  if (tip <= start) return;
  ctx.save();
  // With the source as the origin and the page on the x axis
  ctx.translate(from.x, from.y); ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
  ctx.strokeStyle = ctx.fillStyle = G.linkColor()(l);
  ctx.lineWidth = G.linkWidth()(l) / scale;
  ctx.beginPath(); ctx.moveTo(start, 0); ctx.lineTo(base, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tip, 0); ctx.lineTo(base, 2.2 * u); ctx.lineTo(base, -2.2 * u); ctx.fill();
  ctx.restore();
}

function makeGraph(box) {
  G = ForceGraph()(box)
    .nodeId("id")
    .nodeLabel(null)
    .linkColor(function (l) {
      var f = lit(), color = css(fromSource(l) ? "--k-raw" : "--edge");
      if (opening !== null) return "color-mix(in srgb, " + color + " " + Math.round(100 * Math.min(shownPart(l.source), shownPart(l.target))) + "%, transparent)";
      if (f) return l.source.id === f || l.target.id === f ? css("--accent") : css("--edge-dim");
      if (!fullLines) return color;
      if (!fullLines[linkKey(l)]) return "color-mix(in srgb, " + color + " 28%, transparent)";
      return fromSource(l) ? color : "color-mix(in srgb, " + css("--ink") + " 45%, " + color + ")";
    })
    .linkWidth(function (l) { var f = lit(); return f && (l.source.id === f || l.target.id === f) ? 1.6 : 1; })
    .linkCanvasObjectMode(function (l) { return fromSource(l) ? "replace" : undefined; })
    .linkCanvasObject(drawArrow)
    .nodeCanvasObject(function (n, ctx, scale) {
      var f = lit(), near = f ? neighbours(f).concat([f]) : null, dim = near && near.indexOf(n.id) < 0, part = shownPart(n), r = radius(n, scale) * part;
      ctx.globalAlpha = (dim ? 0.35 : 1) * part;
      drawWave(n, ctx, scale);
      if (n.dropped) drawDropped(n, ctx, scale);
      ctx.fillStyle = ctx.strokeStyle = css("--k-" + n.kind);
      ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, 2 * Math.PI);
      // Nothing in the page holds any more: an empty circle with a dashed edge
      if (n.dropped && n.struck) {
        ctx.fillStyle = css("--bg"); ctx.fill();
        ctx.lineWidth = 1.6 * px(scale); ctx.setLineDash([3 * px(scale), 3 * px(scale)]); ctx.stroke(); ctx.setLineDash([]);
      } else ctx.fill();
      if (n.id === sel || (n.id === cursor && n.id === f)) {
        ctx.strokeStyle = css("--ink"); ctx.lineWidth = 2 / scale;
        ctx.beginPath(); ctx.arc(n.x, n.y, r + 3 / scale, 0, 2 * Math.PI); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    })
    .onRenderFramePre(function (ctx) {
      colors = {};
      var first = G.graphData().nodes[0];
      // The pages start to appear when they have a place
      if (opening === 0 && first && first.x !== undefined) opening = performance.now();
      if (fullLines) drawZones(ctx);
    })
    .onRenderFramePost(function (ctx, scale) { drawLights(ctx, scale); drawLabels(ctx, scale); })
    .nodePointerAreaPaint(function (n, color, ctx, scale) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(n.x, n.y, radius(n, scale) + 4 / scale, 0, 2 * Math.PI); ctx.fill(); })
    .onNodeHover(function (n) { hover = n ? n.id : null; box.style.cursor = n ? "pointer" : null; redraw(); animate(); })
    // The mouse ignores the lines, or a click on one would not close the open page
    .linkPointerAreaPaint(function () {})
    // The first click of a double click moves the view, so the second one can be over something else
    .onNodeClick(function (n, e) { if (!e.second) select(n.id); })
    // The pages held still are freed, or only the dragged one would move
    .onNodeDrag(function (n) { dragged = true; G.graphData().nodes.forEach(function (o) { if (o !== n) o.fx = o.fy = undefined; }); })
    .onNodeDragEnd(function (n) {
      dragged = false;
      n.fx = n.fy = undefined;
      // In the untangled graph the page stays about where it is left
      if (fullLines) { n.tidyX = n.x; n.tidyY = n.y; }
    })
    .onBackgroundClick(function (e) { if (sel && !e.second) select(null); })
    // Enough for the pages to stop before they are shown, or they would leave the view just fitted. 1000 pages take
    // less than a second
    .warmupTicks(300)
    .cooldownTime(4000)
    .maxZoom(4)
    .onEngineStop(function () { G.graphData().nodes.forEach(function (n) { n.fx = n.fy = undefined; }); });
  // Pull linked pages slightly to the center, so groups not linked to each other do not drift out of view.
  // Pull pages without links to a point next to them, so they stay in one group instead of all around
  var linked = [], alone = [], far = 0, dragged = false;
  function gather(alpha) {
    var wide = box.clientWidth > box.clientHeight, axis = wide ? "x" : "y";
    function at(n) { return n[axis]; }
    // The near side of the group goes 20 from the last linked page. The push of the linked pages adds some more.
    // While a page is dragged the place stays the same, or a page moved towards the group would chase it away
    if (!linked.length) far = 0;
    else if (alone.length && !dragged) {
      var own = alone.map(at), middle = own.reduce(function (sum, v) { return sum + v; }, 0) / own.length;
      far = Math.max.apply(null, linked.map(at)) + 20 + middle - Math.min.apply(null, own);
    }
    linked.forEach(function (n) { n.vx -= n.x * 0.02 * alpha; n.vy -= n.y * 0.02 * alpha; });
    alone.forEach(function (n) { n.vx += ((wide ? far : 0) - n.x) * 0.3 * alpha; n.vy += ((wide ? 0 : far) - n.y) * 0.3 * alpha; });
  }
  gather.initialize = function (list) {
    linked = list.filter(function (n) { return !n.alone; });
    alone = list.filter(function (n) { return n.alone; });
  };
  G.d3Force("gather", gather);
  // By default force-graph also shifts all the pages to keep their average in the center. When some pages are
  // pinned, only the others would shift, further and further away
  G.d3Force("center", null);
  // Sources stay close to the pages made from them: far enough to see the arrow, and not one over the other
  G.d3Force("charge").strength(function (n) { return n.alone ? -30 : n.kind === "raw" ? -60 : -90; });
  G.d3Force("link").distance(function (l) { return fromSource(l) ? 5 + Math.sqrt(l.source.links) * 2.4 : 30; });
  if (calm.matches) G.cooldownTicks(0);
  // A new window size refits once it settles, so the view never stays cut off
  var settle = null;
  new ResizeObserver(function () {
    if (!G || !box.clientWidth || (box.clientWidth === G.width() && box.clientHeight === G.height())) return;
    G.width(box.clientWidth).height(box.clientHeight);
    clearTimeout(settle);
    // force-graph stops drawing when nothing moves: without redraw() the canvas keeps the old picture
    settle = setTimeout(function () { if (untangled) return untangle(true); fit(mode === "overview" ? sel : null); redraw(); }, 200);
  }).observe(box);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { colors = {}; redraw(); });
  box.addEventListener("pointerleave", function () { if (hover) { hover = null; redraw(); } });
  // Double click enlarges a zone of the untangled graph. On empty space, or on the same zone again, it fits the view
  box.addEventListener("dblclick", function () {
    if (pressed.page) return;
    if (pressed.zone && pressed.zone !== pressed.large) enlarge(pressed.zone); else fit(null);
  });
  box.addEventListener("mousedown", function (e) {
    var r = box.getBoundingClientRect();
    if (e.detail < 2) pressed = { page: hover, zone: tidyView ? zoneAt(G.screen2GraphCoords(e.clientX - r.left, e.clientY - r.top)) : null, large: largeZone };
    pressed.second = e.detail > 1;
  }, true);
  // A touch gives "mousedown" only after "pointerup"
  box.addEventListener("pointerdown", function () { pressed.second = false; }, true);
  box.addEventListener("pointerup", function (e) { e.second = pressed.second; }, true);
  // The wheel and a drag stop the movement of the view still going
  box.addEventListener("wheel", function () { looks++; }, { capture: true, passive: true });
  box.addEventListener("pointermove", function (e) { if (e.buttons) looks++; }, true);
}
// What was under the mouse at the first click of a double click, and whether the last click was the second one
var pressed = {};

// force-graph draws by itself only while points move. Setting an option again makes it draw once more
function redraw() { if (G) G.linkColor(G.linkColor()); }

function focusGraph(id) {
  var n = nodes[id];
  redraw();
  if (G && n && n.x !== undefined && mode === "overview") look(n.x, n.y, G.zoom(), 400);
}

function announce() {
  var id = sel || cursor;
  document.getElementById("live").textContent = id && nodes[id] ? L.announce(nameOf(id), neighbours(id).length) : "";
}
