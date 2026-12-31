// The "Group" button, called untangle in the code. Pages that are closely linked get a place in the same zone.
// Inside a zone the lines are full and never cross. All the other lines are faint. A second click puts every page
// back where it was
var untangled = false;  // the button is on
var arranging = false;  // the new places are being worked out
var fullLines = null;   // the links drawn as full lines, by linkKey(). null: the graph looks as usual
var tidyView = null;    // the part of the graph to show: center and zoom, and the space the text above and the buttons below take
var largeZone = null;   // the zone enlarged with a double click
var run = 0;            // a new click makes the calculation still going stop

function idOf(end) { return end.id || end; }
function linkKey(l) { var a = idOf(l.source), b = idOf(l.target); return a < b ? a + "|" + b : b + "|" + a; }

// Geometry. The first line of each function answers most of the calls, for things that are far apart
function crosses(a, b, c, d) {
  if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) return false;
  function side(p, q, r) { return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); }
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
// Is the point p closer than "room" to the line from a to b?
function touches(p, a, b, room) {
  if (p.x + room < Math.min(a.x, b.x) || p.x - room > Math.max(a.x, b.x) || p.y + room < Math.min(a.y, b.y) || p.y - room > Math.max(a.y, b.y)) return false;
  var dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  dx = p.x - a.x - t * dx; dy = p.y - a.y - t * dy;
  return dx * dx + dy * dy < room * room;
}
// Does the line from a to b pass over the name of p?
function overName(p, a, b) {
  var x0 = p.x0, x1 = p.x1, y0 = p.y0 + 3, y1 = p.y1 - 3;
  if (Math.max(a.x, b.x) < x0 || Math.min(a.x, b.x) > x1 || Math.max(a.y, b.y) < y0 || Math.min(a.y, b.y) > y1) return false;
  function side(x, y) { return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) > 0; }
  var s = side(x0, y0);
  return side(x1, y0) !== s || side(x0, y1) !== s || side(x1, y1) !== s;
}
// The outline of a set of points
function hull(points) {
  points = points.slice().sort(function (a, b) { return a.x - b.x || a.y - b.y; });
  function half(list) {
    var out = [];
    list.forEach(function (p) {
      while (out.length > 1 && (out[out.length - 1].x - out[out.length - 2].x) * (p.y - out[out.length - 2].y) <= (out[out.length - 1].y - out[out.length - 2].y) * (p.x - out[out.length - 2].x)) out.pop();
      out.push(p);
    });
    out.pop();
    return out;
  }
  return points.length < 3 ? points : half(points).concat(half(points.reverse()));
}

var pen = document.createElement("canvas").getContext("2d");
var LONG_NAME = 32;     // names can be longer than in the usual graph: the drawing makes space for them
function nameWidth(n) { pen.font = "12px system-ui, sans-serif"; return pen.measureText(short(n.title || n.name, LONG_NAME)).width; }

// How closely each link ties its two pages: more when they have the same topic, and when they are linked to the
// same pages. The general pages (profile, preferences, decisions) are linked to a bit of everything, so they count less
function closeness(links) {
  var near = {};
  links.forEach(function (l) { var a = idOf(l.source), b = idOf(l.target); (near[a] = near[a] || {})[b] = (near[b] = near[b] || {})[a] = true; });
  return links.map(function (l) {
    var a = nodes[idOf(l.source)], b = nodes[idOf(l.target)], of = Object.keys(near[a.id]), shared = 0;
    of.forEach(function (k) { if (near[b.id][k]) shared += nodes[k].kind === "memory" ? 0.3 : 1; });
    var tie = (1 + shared) / Math.sqrt(of.length * Object.keys(near[b.id]).length) + (a.topic && a.topic === b.topic ? 2 : 0);
    var general = (a.kind === "memory") + (b.kind === "memory");
    return general ? tie * 0.45 + general - 1 : tie;
  });
}

// The zone of each page, by id. The general pages are one zone and the pages of a topic stay together. Then two zones
// become one as long as they have more links between them than by chance (what is called modularity)
function zonesOf(pages, links, ties) {
  var zone = {}, between = {}, sum = {}, total = 0, best = {};
  pages.forEach(function (n) { if (n.kind !== "raw") zone[n.id] = n.kind === "memory" ? "general" : n.topic ? "topic " + n.topic : n.id; });
  links.forEach(function (l, i) {
    var a = zone[idOf(l.source)], b = zone[idOf(l.target)];
    if (!a || !b || a === "general" || b === "general") return;
    total += ties[i]; sum[a] = (sum[a] || 0) + ties[i]; sum[b] = (sum[b] || 0) + ties[i];
    between[a] = between[a] || {}; between[b] = between[b] || {};
    if (a !== b) between[a][b] = between[b][a] = (between[a][b] || 0) + ties[i];
  });
  for (;;) {
    var most = 1e-9, keep = null, gone = null;
    Object.keys(between).sort().forEach(function (a) {
      Object.keys(between[a]).sort().forEach(function (b) {
        var gain = between[a][b] / total - sum[a] * sum[b] / (2 * total * total);
        if (a < b && gain > most) { most = gain; keep = a; gone = b; }
      });
    });
    if (!keep) break;
    Object.keys(between[gone]).forEach(function (c) {
      if (c !== keep) between[keep][c] = between[c][keep] = (between[keep][c] || 0) + between[gone][c];
      delete between[c][gone];
    });
    delete between[gone]; sum[keep] += sum[gone];
    pages.forEach(function (n) { if (zone[n.id] === gone) zone[n.id] = keep; });
  }
  // A source goes with the page closest to it
  links.forEach(function (l, i) {
    var t = idOf(l.target);
    if (nodes[t].kind === "raw" && !(best[t] >= ties[i])) { best[t] = ties[i]; zone[t] = zone[idOf(l.source)] || t; }
  });
  pages.forEach(function (n) { zone[n.id] = zone[n.id] || n.id; });
  return zone;
}

// Moves a point, together with the box that holds it and its name
function put(p, x, y) {
  p.x = x; p.y = y;
  p.x0 = x - p.r - (p.left ? p.w : p.cut); p.x1 = x + p.r + (p.left ? 0 : p.w);
  p.y0 = y - p.h; p.y1 = y + p.h;
}

// The first drawing: the closest links that hold all the pages together, which are a tree, opened like a fan. In a
// tree drawn like this no lines cross. width and height are the space there is, scale how much larger it is than the window
function sketch(pages, links, width, height, scale) {
  var at = {}, ties = closeness(links), zone = zonesOf(pages, links, ties);
  var P = pages.map(function (n, i) {
    var raw = n.kind === "raw", r = radius(n, 1 / scale);
    at[n.id] = i;
    // cut: the space the red branches take on the left
    return { raw: raw, r: r, w: raw ? 0 : (nameWidth(n) + 8) * scale, h: raw ? r : Math.max(r, 9 * scale), cut: n.dropped ? 15 : 0, left: false, zone: zone[n.id], links: [] };
  });
  var E = links.map(function (l, i) {
    var a = at[idOf(l.source)], b = at[idOf(l.target)], same = P[a].zone === P[b].zone;
    return { a: a, b: b, same: same, tie: ties[i] + (same ? 5 : 0), raw: P[b].raw, tree: false, key: linkKey(l) };
  }).sort(function (a, b) { return b.tie - a.tie; });
  var up = P.map(function (_, i) { return i; }), kin = P.map(function () { return []; });
  function top(i) { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }
  E.forEach(function (e, i) {
    P[e.a].links.push(i); P[e.b].links.push(i);
    var a = top(e.a), b = top(e.b);
    e.tree = a !== b;
    if (e.tree) { up[a] = b; kin[e.a].push(e.b); kin[e.b].push(e.a); }
  });
  // Every group of linked pages opens from its middle page, and takes a slice as large as the pages at its ends
  function deep(i, from) { return kin[i].reduce(function (m, k) { return k === from ? m : Math.max(m, 1 + deep(k, i)); }, 0); }
  function ends(i, from) { return kin[i].reduce(function (s, k) { return k === from ? s : s + ends(k, i); }, 0) || (P[i].raw ? 0.6 : 1); }
  var groups = {}, parent = [], turn = 0;
  P.forEach(function (_, i) { var t = top(i); if (!groups[t] || deep(i, -1) < deep(groups[t], -1)) groups[t] = i; });
  var roots = Object.keys(groups).map(function (k) { return groups[k]; }), alone = roots.length === 1;
  var all = roots.reduce(function (s, r) { return s + ends(r, -1); }, 0), step = 1 / Math.max(1, Math.max.apply(null, roots.map(function (r) { return deep(r, -1); })) + (alone ? 0 : 1));
  function fan(i, from, start, end, far) {
    var a = (start + end) / 2, sum = 0;
    parent[i] = from;
    put(P[i], Math.cos(a) * far * width / 2, Math.sin(a) * far * height / 2);
    kin[i].forEach(function (k) { if (k !== from) sum += ends(k, i); });
    kin[i].forEach(function (k) {
      if (k === from) return;
      var part = (end - start) * ends(k, i) / sum;
      fan(k, i, start, start + part, far + (P[k].raw ? 0.5 : 1) * step);
      start += part;
    });
  }
  roots.forEach(function (r) { var part = 2 * Math.PI * ends(r, -1) / all; fan(r, -1, turn, turn + part, alone ? 0 : step); turn += part; });
  // under: each page with all the pages that hang from it
  var under = P.map(function () { return []; });
  P.forEach(function (_, i) { for (var k = i; k !== -1; k = parent[k]) under[k].push(i); });
  return { P: P, E: E, parent: parent, under: under, width: width, height: height, moves: new Uint8Array(P.length), seen: new Uint8Array(E.length) };
}

// How bad the drawing is around the pages in "moved": lines too long or too short, crossings, lines over pages and
// names, pages and zones too close, names over names, pages out of the window. Only what changes when those pages
// move together is counted. The weights were chosen by trying them on real memories
function cost(D, moved) {
  var P = D.P, E = D.E, moves = D.moves, seen = D.seen, list = [], c = 0, i, j, k;
  for (i = 0; i < moved.length; i++) moves[moved[i]] = 1;
  for (i = 0; i < moved.length; i++) P[moved[i]].links.forEach(function (e) { if (!seen[e]) { seen[e] = 1; list.push(e); } });
  function overPage(e, p, a, b) {
    var s = 0;
    if (touches(p, a, b, p.r + 6)) s += e.same ? (e.tree ? 3 : 1.2) : 0.2;
    if (e.same && p.w && overName(p, a, b)) s += 0.8;
    return s;
  }
  for (i = 0; i < list.length; i++) {
    var e = E[list[i]], a = P[e.a], b = P[e.b], whole = moves[e.a] && moves[e.b];
    if (!whole) {
      var dx = a.x - b.x, dy = a.y - b.y, long = Math.sqrt(dx * dx + dy * dy) / (a.r + b.r + (e.raw ? 24 : e.same ? 62 : 130));
      c += (e.same ? (e.tree ? 1.1 : e.raw ? 0.6 : 0.25) : e.raw ? 0.25 : 0.09) * (long > 1 ? Math.pow(long - 1, 1.5) : 2 * (1 - long));
    }
    for (j = 0; j < E.length; j++) {
      if (seen[j] && j <= list[i]) continue;
      var f = E[j];
      if (whole && moves[f.a] && moves[f.b]) continue;
      if (f.a !== e.a && f.a !== e.b && f.b !== e.a && f.b !== e.b && crosses(a, b, P[f.a], P[f.b])) c += e.same && f.same ? (e.tree && f.tree ? 6 : 0.9) : e.same || f.same ? 0.22 : 0.05;
    }
    for (k = 0; k < P.length; k++) if (k !== e.a && k !== e.b && !(whole && moves[k])) c += overPage(e, P[k], a, b);
  }
  for (i = 0; i < moved.length; i++) {
    var p = P[moved[i]];
    for (k = 0; k < P.length; k++) {
      if (moves[k]) continue;
      var q = P[k], x = p.x - q.x, y = p.y - q.y, d2 = x * x + y * y, need = p.r + q.r + 12;
      // How far the two boxes go one over the other, or how far apart they are when negative
      var overX = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), overY = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
      if (overX > -6 && overY > -4) c += 2.5 + Math.min(overX + 6, 40) / 20;
      if (d2 < need * need) c += 2 + 3 * (1 - Math.sqrt(d2) / need);
      c += 420 / (d2 + 400) * (p.raw || q.raw ? 0.5 : 1.3);
      if (p.zone !== q.zone && overX > -62 && overY > -62) {
        x = Math.max(0, -overX); y = Math.max(0, -overY);
        c += 1.6 * Math.max(0, 1 - Math.sqrt(x * x + y * y) / 62);
      }
    }
    for (j = 0; j < E.length; j++) if (!seen[j]) c += overPage(E[j], p, P[E[j].a], P[E[j].b]);
    c += 0.12 * (Math.max(0, -D.width / 2 - p.x0) + Math.max(0, p.x1 - D.width / 2) + Math.max(0, -D.height / 2 - p.y0) + Math.max(0, p.y1 - D.height / 2));
  }
  for (i = 0; i < moved.length; i++) moves[moved[i]] = 0;
  for (i = 0; i < list.length; i++) seen[list[i]] = 0;
  return c;
}

// Tries many small moves and keeps the ones that make the drawing better. At the start it also keeps some that make
// it worse, or it would stop at the first drawing that is only a bit good (simulated annealing). The random numbers
// always start from the same one, so the same memory always gets the same drawing
function improve(D, mine, done) {
  var P = D.P, n = P.length, size = Math.min(D.width, D.height), seed = 7, i = 0;
  // shortcut: with thousands of pages there are few moves per page, so the drawing is rougher. Use a Web Worker if that matters
  var tries = n < 2 ? 0 : Math.min(20000, 300 * n + 5000, Math.round(6e6 / (n + D.E.length)));
  function random() { return (seed = seed * 16807 % 2147483647) / 2147483647; }
  function attempt() {
    var heat = 1 - i / tries, at = Math.floor(random() * n), pick = random(), p = P[at], c = P[D.parent[at]];
    var moved = pick < 0.45 && D.under[at].length <= n / 2 ? D.under[at] : [at], was = cost(D, moved), old, dx, dy, limit = 0.01 + 0.7 * heat * heat;
    if (pick > 0.93) {
      if (p.raw || p.cut) return;
      // The name goes to the other side
      p.left = !p.left; put(p, p.x, p.y);
      old = function () { p.left = !p.left; put(p, p.x, p.y); };
    } else {
      var from = moved.map(function (k) { return [P[k].x, P[k].y]; });
      old = function () { moved.forEach(function (k, j) { put(P[k], from[j][0], from[j][1]); }); };
      if (pick < 0.2 && c) {
        // Turns around the page it hangs from
        var a = (random() - 0.5) * 2.4 * (heat + 0.1), sin = Math.sin(a), cos = Math.cos(a);
        moved.forEach(function (k) { dx = P[k].x - c.x; dy = P[k].y - c.y; put(P[k], c.x + dx * cos - dy * sin, c.y + dx * sin + dy * cos); });
      } else {
        var far = 4 + size * 0.22 * heat * heat;
        dx = (random() + random() - 1) * far; dy = (random() + random() - 1) * far;
        moved.forEach(function (k) { put(P[k], P[k].x + dx, P[k].y + dy); });
      }
    }
    var worse = cost(D, moved) - was;
    if (worse > 0 && random() > Math.exp(-worse / limit)) old();
  }
  // A few milliseconds at a time, so the page always answers
  (function some() {
    if (mine !== run) return;
    for (var stop = performance.now() + 12; i < tries && performance.now() < stop; i++) attempt();
    if (i < tries) setTimeout(some, 0); else done();
  })();
}

// Pushes the zones apart until none lies over another, names included
function spread(D) {
  var zones = {}, gap = 16, room = 24;
  D.P.forEach(function (p) { (zones[p.zone] = zones[p.zone] || { pages: [], x: 0, y: 0 }).pages.push(p); });
  var list = Object.keys(zones).sort().map(function (k) {
    var z = zones[k], corners = [];
    z.pages.forEach(function (p) {
      var x0 = Math.min(p.x0, p.x - room), x1 = Math.max(p.x1, p.x + room);
      corners.push({ x: x0, y: p.y - room }, { x: x1, y: p.y - room }, { x: x0, y: p.y + room }, { x: x1, y: p.y + room });
      z.x += p.x / z.pages.length; z.y += p.y / z.pages.length;
    });
    // x and y: the middle of the zone. The outline is kept relative to it
    z.outline = hull(corners).map(function (c) { return { x: c.x - z.x, y: c.y - z.y }; });
    z.far = Math.max.apply(null, z.outline.map(function (c) { return Math.sqrt(c.x * c.x + c.y * c.y); }));
    z.oldX = z.x; z.oldY = z.y;
    return z;
  });
  // The shortest push that separates two zones: [how much, direction x, direction y], or null if they are apart
  function push(a, b) {
    var best = null, cx = b.x - a.x, cy = b.y - a.y;
    if (cx * cx + cy * cy > Math.pow(a.far + b.far + gap, 2)) return null;
    function along(z, x, y, offset) {
      var low = Infinity, high = -Infinity;
      z.outline.forEach(function (c) { var v = c.x * x + c.y * y + offset; low = Math.min(low, v); high = Math.max(high, v); });
      return [low, high];
    }
    return [a, b].every(function (z) {
      return z.outline.every(function (p, i) {
        var q = z.outline[(i + 1) % z.outline.length], x = q.y - p.y, y = p.x - q.x, size = Math.sqrt(x * x + y * y) || 1;
        x /= size; y /= size;
        var u = along(a, x, y, 0), v = along(b, x, y, cx * x + cy * y), over = Math.min(u[1], v[1]) - Math.max(u[0], v[0]) + gap;
        if (!best || over < best[0]) best = cx * x + cy * y < 0 ? [over, -x, -y] : [over, x, y];
        return over > 0.5;
      });
    }) ? best : null;
  }
  for (var turn = 0, again = true; again && turn < 200; turn++) {
    again = false;
    list.forEach(function (a, i) {
      list.slice(i + 1).forEach(function (b) {
        var by = push(a, b), part = a.pages.length / (a.pages.length + b.pages.length);
        if (!by) return;
        again = true;
        a.x -= by[1] * by[0] * (1 - part); a.y -= by[2] * by[0] * (1 - part);
        b.x += by[1] * by[0] * part; b.y += by[2] * by[0] * part;
      });
    });
  }
  list.forEach(function (z) { z.pages.forEach(function (p) { put(p, p.x + z.x - z.oldX, p.y + z.y - z.oldY); }); });
}

// The links inside a zone, except the ones that cross a full line or cover a page
function chooseLines(D) {
  var full = [], keys = {};
  D.E.slice().sort(function (a, b) { return b.tree - a.tree || b.raw - a.raw || b.tie - a.tie; }).forEach(function (e) {
    var a = D.P[e.a], b = D.P[e.b];
    if (!e.same) return;
    if (full.some(function (f) { return f.a !== e.a && f.a !== e.b && f.b !== e.a && f.b !== e.b && crosses(a, b, D.P[f.a], D.P[f.b]); })) return;
    if (D.P.some(function (p, i) { return i !== e.a && i !== e.b && touches(p, a, b, p.r + 3); })) return;
    full.push(e); keys[e.key] = true;
  });
  return keys;
}

// The usual forces stay on, with the new places as their resting point: the push the pages give each other when they
// are all in place (restX, restY) is taken away. So nothing moves by itself, and everything answers when a page is dragged
var usual = null;
function pullBack(alpha) {
  G.graphData().nodes.forEach(function (n) {
    // Pages without links are in close rows: with a weaker pull they would push each other out of place
    var pull = n.alone ? 0.3 : 0.07;
    n.vx += ((n.tidyX - n.x) * pull - n.restX) * alpha;
    n.vy += ((n.tidyY - n.y) * pull - n.restY) * alpha;
  });
}
function tidyForces() {
  var all = G.graphData().nodes, link = G.d3Force("link");
  usual = usual || { gather: G.d3Force("gather"), distance: link.distance(), strength: link.strength() };
  var now = all.map(function (n) { return [n.x, n.y, n.vx, n.vy]; });
  all.forEach(function (n) { n.x = n.tidyX; n.y = n.tidyY; n.vx = n.vy = 0; });
  // By default the push of far pages is estimated, and the estimate can change suddenly and move the pages. 0 is exact.
  // shortcut: above 200 pages exact takes too long, so pages can move a little by themselves; make it faster if it shows
  G.d3Force("charge").theta(all.length > 200 ? 0.9 : 0)(1);
  all.forEach(function (n, i) { n.restX = n.vx; n.restY = n.vy; n.x = now[i][0]; n.y = now[i][1]; n.vx = now[i][2]; n.vy = now[i][3]; });
  G.d3Force("gather", null).d3Force("pullBack", pullBack);
  link.distance(function (l) { return Math.sqrt(Math.pow(l.source.tidyX - l.target.tidyX, 2) + Math.pow(l.source.tidyY - l.target.tidyY, 2)); })
    .strength(function (l) { return !fullLines[linkKey(l)] ? 0.15 : l.target.kind === "raw" && l.target.links === 1 ? 1 : 0.5; });
}
function usualForces() {
  if (!usual) return;
  G.d3Force("gather", usual.gather).d3Force("pullBack", null);
  G.d3Force("charge").theta(0.9);
  G.d3Force("link").distance(usual.distance).strength(usual.strength);
  usual = null;
}

// Moves every page to its new place in one second. The pages are held there until the graph stops, or until one is dragged
var GLIDE = 1000;
var gliding = null;     // while the pages move: how much of the way is done, from 0 to 1
function glide() {
  var mine = run, all = G.graphData().nodes, from = all.map(function (n) { return [n.x, n.y]; }), start = performance.now();
  gliding = 0;
  (function step() {
    if (mine !== run) return;
    var t = calm.matches ? 1 : Math.min(1, (performance.now() - start) / GLIDE), e = ease(t);
    gliding = t < 1 ? e : null;
    all.forEach(function (n, i) {
      n.fx = n.x = from[i][0] + (n.tidyX - from[i][0]) * e;
      n.fy = n.y = from[i][1] + (n.tidyY - from[i][1]) * e;
      n.vx = n.vy = 0;
    });
    G.d3ReheatSimulation();
    if (t < 1) requestAnimationFrame(step);
  })();
}

function untangle(on) {
  var mine = ++run;
  untangled = arranging = on;
  gliding = null;
  if (!on) {
    var all = G.graphData().nodes;
    all.forEach(function (n) { n.tidyX = n.backX === undefined ? n.x : n.backX; n.tidyY = n.backX === undefined ? n.y : n.backY; });
    Object.keys(nodes).forEach(function (id) { nodes[id].backX = undefined; nodes[id].side = 0; });
    fullLines = tidyView = null;
    usualForces();
    glide(); fit(sel);
  }
  untangleButton(); caption(); redraw();
  // First the button shows that something is happening
  if (on) setTimeout(function () { if (mine === run) arrange(mine); }, 30);
}

function arrange(mine) {
  var byId = function (a, b) { return a.id < b.id ? -1 : 1; }, all = G.graphData().nodes.slice().sort(byId), seen = {};
  // The places to go back to. A page that was not in the graph yet goes back where it first appeared
  all.forEach(function (n) { if (n.backX === undefined) { n.backX = n.x; n.backY = n.y; } });
  var linked = all.filter(function (n) { return !n.alone; }), alone = all.filter(function (n) { return n.alone; });
  // Two pages that link to each other are one line
  var links = G.graphData().links.filter(function (l) { var k = linkKey(l); return !seen[k] && (seen[k] = true); });
  var stage = document.getElementById("graph").getBoundingClientRect(), side = 24;
  function box(id) { return document.getElementById(id).getBoundingClientRect(); }
  // The space between the text above and the buttons below. In narrow windows some buttons are above
  var above = Math.max.apply(null, ["caption", "legend", "corner"].map(box).filter(function (b) { return b.top < stage.top + stage.height / 2; }).map(function (b) { return b.bottom; })) - stage.top + 18;
  var below = stage.bottom - box("modes").top + 16, width = Math.max(200, stage.width - 2 * side), height = Math.max(200, stage.height - above - below);
  // With many pages the drawing is larger than the window, and the view zooms out
  var need = linked.reduce(function (s, n) { return s + (n.kind === "raw" ? 4200 : 12500); }, 0), scale = Math.max(1, Math.sqrt(need / (width * height)));
  // Pages without links go in rows at the bottom
  var line = 22 * scale, x = 0, row = 0, longest = 0, spots = alone.map(function (n) {
    var w = line + (n.kind === "raw" ? 0 : (nameWidth(n) + 8) * scale), spot;
    if (x && x + w > width * scale - 2 * ZONE_BORDER) { x = 0; row++; }
    spot = { x: x, row: row };
    x += w;
    longest = Math.max(longest, x);
    return spot;
  });
  // The border of their area, above and below, and the border of the area above them
  var rows = alone.length ? row * line + 3 * ZONE_BORDER + 16 : 0, D = sketch(linked, links, width * scale, Math.max(height * scale - rows, height * scale / 2), scale);
  improve(D, mine, function () {
    spread(D);
    var x0 = Math.min.apply(null, D.P.map(function (p) { return p.x0; })), x1 = Math.max.apply(null, D.P.map(function (p) { return p.x1; }));
    var y0 = Math.min.apply(null, D.P.map(function (p) { return p.y0; })), y1 = Math.max.apply(null, D.P.map(function (p) { return p.y1; }));
    if (!linked.length) x0 = x1 = y0 = y1 = 0;
    // Fills the window when there is space left
    var wide = Math.max(1, Math.min(1.3, D.width / (x1 - x0 || 1))), tall = Math.max(1, Math.min(1.3, D.height / (y1 - y0 || 1)));
    D.P.forEach(function (p, i) {
      put(p, (p.x - (x0 + x1) / 2) * wide, (p.y - (y0 + y1) / 2) * tall);
      linked[i].tidyX = p.x; linked[i].tidyY = p.y - rows / 2; linked[i].side = p.left ? -1 : 1; linked[i].zone = p.zone;
    });
    // The zones pushed apart can need more space than the window
    var tooBig = Math.max(1, (x1 - x0) * wide / D.width, (y1 - y0) * tall / D.height), bottom = (D.height * tooBig + rows) / 2;
    alone.forEach(function (n, i) { n.tidyX = (spots[i].x - longest / 2) * tooBig; n.tidyY = bottom - (row - spots[i].row) * line - ZONE_BORDER; n.side = 1; n.zone = "alone"; });
    var zoom = Math.min(1 / (scale * tooBig), height / (D.height * tooBig + rows));
    tidyView = { x: 0, y: (below - above) / 2 / zoom, zoom: zoom, above: above, below: below };
    fullLines = chooseLines(D);
    arranging = false;
    tidyForces(); glide(); fit(sel);
    untangleButton(); redraw();
  });
}

function untangleButton() {
  var b = document.getElementById("untangle");
  b.textContent = arranging ? L.untangling : L.untangle;
  b.setAttribute("aria-pressed", untangled ? "true" : "false");
}

// The pages of each zone, for the zones with an area
function zonePages() {
  var zones = {};
  G.graphData().nodes.forEach(function (n) { if (n.zone) (zones[n.zone] = zones[n.zone] || []).push(n); });
  Object.keys(zones).forEach(function (k) { if (zones[k].length < 2) delete zones[k]; });
  return zones;
}

// The outline of a zone, without its border. Pages without links are in rows, so there the names are inside too
function outline(zone, pages) {
  if (zone !== "alone") return hull(pages);
  return hull(pages.concat(pages.filter(function (n) { return n.kind !== "raw"; }).map(function (n) { return { x: n.x + nameWidth(n) / G.zoom(), y: n.y }; })));
}

// The zone under a point, or null. An area is the outline of its pages plus the border around it
function zoneAt(point) {
  var zones = zonePages();
  return Object.keys(zones).filter(function (k) {
    var line = outline(k, zones[k]), sides = line.map(function (a, i) { var b = line[(i + 1) % line.length]; return (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x) > 0; });
    return line.some(function (a, i) { return touches(point, a, line[(i + 1) % line.length], ZONE_BORDER); }) || (line.length > 2 && sides.every(function (s) { return s === sides[0]; }));
  })[0] || null;
}

// Fills the window with one zone, names included
function enlarge(zone) {
  var pages = zonePages()[zone], w = G.width(), left = 30, right = 30;
  pages.forEach(function (n) {
    var room = n.kind === "raw" ? 30 : Math.min(nameWidth(n) + 40, w * 0.3);
    if (n.side === -1) left = Math.max(left, room); else right = Math.max(right, room);
  });
  function ends(axis) { var v = pages.map(function (n) { return n[axis]; }); return [Math.min.apply(null, v), Math.max.apply(null, v)]; }
  var x = ends("x"), y = ends("y"), top = tidyView.above + 25, bottom = tidyView.below + 25;
  var zoom = Math.max(tidyView.zoom, Math.min(2.5, (w - left - right) / (x[1] - x[0] || 1), Math.max(100, G.height() - top - bottom) / (y[1] - y[0] || 1)));
  largeZone = zone;
  look((x[0] + x[1] + (right - left) / zoom) / 2, (y[0] + y[1] + (bottom - top) / zoom) / 2, zoom, 700);
}

// A soft area behind the pages of each zone. It appears while the pages glide: at the start the areas would be large and
// one over the other
var ZONE_BORDER = 26;
function drawZones(ctx) {
  var zones = zonePages(), soft = (lit() ? 4 : 8) * (gliding === null ? 1 : gliding);
  ctx.lineJoin = ctx.lineCap = "round";
  Object.keys(zones).forEach(function (k) {
    ctx.fillStyle = ctx.strokeStyle = "color-mix(in srgb, " + css(k === "general" ? "--k-memory" : "--ink") + " " + soft + "%, " + css("--bg") + ")";
    ctx.lineWidth = 2 * ZONE_BORDER;
    ctx.beginPath();
    outline(k, zones[k]).forEach(function (p) { ctx.lineTo(p.x, p.y); });
    ctx.closePath(); ctx.fill(); ctx.stroke();
  });
}
