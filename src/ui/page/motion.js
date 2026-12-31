// The small animations of the graph: pages appear one after the other when the dashboard opens, a light runs along
// the links of the page under the mouse, and pages with a serious problem send a few waves. force-graph draws by
// itself only while pages move, so animate() makes it draw as long as one of these is going, and no longer
var calm = matchMedia("(prefers-reduced-motion: reduce)");
var opening = null;     // while the pages appear: when it started, or 0 before the first drawing
var WAVES = 3, WAVE = 2400;
var waves = null;       // while the waves go: when they start, and the pages that send them
var wavesFor = null;    // the data the last waves were for: new data, new waves
var animating = false;

function animate() {
  if (animating || calm.matches) return;
  animating = true;
  (function step() {
    var now = performance.now();
    if (opening && now > opening + 1100) opening = null;
    if (waves && now > waves.start + WAVES * WAVE) waves = null;
    redraw();
    animating = opening !== null || !!waves || !!(hover && inGraph[hover]);
    if (animating) requestAnimationFrame(step);
  })();
}

// Slow at the start and at the end. part goes from 0 to 1
function ease(part) { return part < 0.5 ? 4 * part * part * part : 1 - Math.pow(2 - 2 * part, 3) / 2; }

// Moves the view to a point and a zoom. A new move stops the one still going: two moves of force-graph go on together,
// and the longer one wins, even if it is the older
var looks = 0;
function look(x, y, zoom, ms) {
  var mine = ++looks, from = G.centerAt(), was = G.zoom(), start = performance.now();
  (function step() {
    if (mine !== looks) return;
    var t = ms && !calm.matches ? Math.min(1, (performance.now() - start) / ms) : 1, e = ease(t);
    G.zoom(was + (zoom - was) * e);
    G.centerAt(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    if (t < 1) requestAnimationFrame(step); else setTimeout(knowPages, 50);
  })();
}
// force-graph finds the page under the mouse on a hidden drawing that it updates every 0.8 seconds. Setting this option
// again updates it now, or a click right after a move could open the wrong page
function knowPages() { G.nodePointerAreaPaint(G.nodePointerAreaPaint()); }

// The most linked pages appear first
function openGraph(list) {
  if (calm.matches || !list.length) return;
  opening = 0;
  list.slice().sort(function (a, b) { return b.links - a.links; }).forEach(function (n, i) { n.wait = i / list.length * 700; });
  animate();
}
// How much of a page has appeared, from 0 to 1
function shownPart(n) {
  if (opening === null) return 1;
  var t = opening ? Math.max(0, Math.min(1, (performance.now() - opening - (n.wait || 0)) / 400)) : 0;
  return 1 - Math.pow(1 - t, 3);
}

function startWaves() {
  if (wavesFor === O || calm.matches) return;
  wavesFor = O;
  var pages = {};
  O.problems.forEach(function (p) { if (p.path && (p.kind === "secret" || p.kind === "broken-link")) pages[p.path] = true; });
  waves = Object.keys(pages).length ? { start: performance.now() + (opening === null ? 200 : 1300), pages: pages } : null;
  if (waves) animate();
}
// How far the wave of a page has gone, from 0 to 1, or null when it sends none now
function wave(n) {
  var t = waves && waves.pages[n.id] ? (performance.now() - waves.start) % WAVE / 1700 : -1;
  return t >= 0 && t < 1 ? t : null;
}
function drawWave(n, ctx, scale) {
  var t = wave(n);
  if (t === null) return;
  ctx.save();
  ctx.globalAlpha *= 0.7 * (1 - t);
  ctx.strokeStyle = css("--bad"); ctx.lineWidth = 1.5 * px(scale);
  ctx.beginPath(); ctx.arc(n.x, n.y, radius(n, scale) + 20 * (1 - Math.pow(1 - t, 2)) * px(scale), 0, 2 * Math.PI); ctx.stroke();
  ctx.restore();
}

// The light goes from the page under the mouse to the pages linked to it, or with the arrow when there is one
function drawLights(ctx, scale) {
  if (!hover || !inGraph[hover] || calm.matches) return;
  var u = px(scale), now = performance.now() / 1700;
  ctx.save();
  ctx.fillStyle = css("--accent");
  G.graphData().links.filter(function (l) { return l.source.id === hover || l.target.id === hover; }).forEach(function (l, i) {
    var from = fromSource(l) || l.target.id === hover ? l.target : l.source, to = from === l.target ? l.source : l.target;
    // Not all together: each link starts a bit after the one before
    var t = (now + i * 0.37) % 1, long = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    var a = radius(from, scale), far = a + (long - a - radius(to, scale)) * t, x = from.x + (to.x - from.x) * far / long, y = from.y + (to.y - from.y) * far / long;
    [[5, 0.25], [2.4, 1]].forEach(function (dot) {
      ctx.globalAlpha = dot[1] * Math.sin(Math.PI * t);
      ctx.beginPath(); ctx.arc(x, y, dot[0] * u, 0, 2 * Math.PI); ctx.fill();
    });
  });
  ctx.restore();
}
