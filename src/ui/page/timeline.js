// ---------- timeline ----------
// The line in the middle has one point per day with something saved. Open ideas and to-dos branch off
// above it: they reach today, or go back to the line when they are decided or done. Replaced and
// rejected choices branch off below it, on the day they were dropped

function entryId(e) { return e.path + "|" + e.date + "|" + e.text; }
function topicName(id) { var t = O.topics.filter(function (x) { return x.name === id; })[0]; return id ? (t ? t.title : id) : L.kinds.memory; }
function dayName(d) { return new Date(d + "T12:00:00").toLocaleDateString(S.lang, { day: "numeric", month: "short", year: d.slice(0, 4) === localDay(0).slice(0, 4) ? undefined : "numeric" }); }
function longDay(d) { return new Date(d + "T12:00:00").toLocaleDateString(S.lang, { weekday: "long", day: "numeric", month: "long", year: d.slice(0, 4) === localDay(0).slice(0, 4) ? undefined : "numeric" }); }

// Was the entry true at the end of that day?
function holdsOn(e, day) { return e.date <= day && (!e.how || (e.end || e.date) > day); }

// Computes all the positions, in pixels. It does not touch the page, so the tests can run it. list must
// have the oldest entry first
function timeLayout(list, today, width, height) {
  var LEFT = 64, RIGHT = Math.min(370, Math.max(180, width * .34)), STEP = 52, UP = 25, DOWN = 46, label = Math.min(290, RIGHT - 44);
  // Only days when something happened, as far apart as possible: empty weeks would take most of the room
  var dates = [today];
  list.forEach(function (e) { [e.date, e.end].forEach(function (d) { if (d && dates.indexOf(d) < 0) dates.push(d); }); });
  dates.sort();
  var n = dates.length - 1, step = n ? Math.max(STEP, (width - LEFT - RIGHT) / n) : 0, most = Math.max(3, Math.floor((height - 100) * .4 / DOWN));
  // Go from today back in time. Dropped choices close in time are stacked one under the other. When a
  // stack gets too tall, the older days move further left and a new stack starts from the top
  var past = 0, deep = 0, edge = 0, at = {};
  dates.slice().reverse().forEach(function (d, i) {
    var here = list.filter(function (e) { return (e.how === "replaced" || e.how === "rejected") && (e.end || e.date) === d; }).length;
    if (i) past += step;
    if (here) {
      var clear = edge + label + 46;
      if (deep && past < clear && deep + here > most) past = clear;
      if (past >= clear) deep = 0;
      deep += here;
      edge = past;
    }
    at[d] = past;
  });
  var total = Math.max(width, LEFT + past + RIGHT), now = total - RIGHT;
  var days = dates.map(function (d) { return { date: d, x: now - at[d], items: list.filter(function (e) { return e.date === d; }) }; });
  function X(d) { return days[dates.indexOf(d)].x; }
  var open = [], back = [], down = [];
  list.forEach(function (e) {
    var from = X(e.date), to = X(e.end || e.date);
    if (e.how === "replaced" || e.how === "rejected") down.push({ x: to, end: to + 34 + label, items: [e] });
    else if (e.how) back.push({ x: Math.min(from, to - 44), end: to, items: [e], back: true });
    else if (e.kind === "idea" || e.kind === "todo") open.push({ x: from, end: now, items: [e], open: true });
  });
  // The newest branch is the nearest to the line, and each older one goes outside those it overlaps, so
  // no branch crosses the text of another. Branches that go back to the line stay closer than open ones
  function pack(all) {
    var rows = 0, done = [];
    all.sort(function (a, b) { return !!a.open - !!b.open || b.x - a.x; }).forEach(function (b) {
      b.row = 0;
      var near = done.filter(function (o) { return o.x <= b.end + 10 && b.x <= o.end + 10; });
      // A branch that goes back to the line has no text, so it can take the first free row
      if (b.back) while (near.some(function (o) { return o.row === b.row; })) b.row++;
      else near.forEach(function (o) { b.row = Math.max(b.row, o.row + 1); });
      done.push(b);
      rows = Math.max(rows, b.row + 1);
    });
    return rows;
  }
  var below = pack(down), above = pack(open.concat(back)), fits = Math.max(4, Math.floor((height - 100 - below * DOWN) / UP));
  if (above > fits && open.length > 3) {
    // Not enough room: the oldest open things share the outermost branch
    open.sort(function (a, b) { return b.x - a.x; });
    var rest = open.splice(Math.max(2, open.length - (above - fits) - 1));
    open.push({ x: rest[rest.length - 1].x, end: now, open: true, items: rest.map(function (b) { return b.items[0]; }) });
    above = pack(open.concat(back));
  }
  var spare = Math.max(0, height - 100 - above * UP - below * DOWN);
  if (above) UP += Math.min(13, spare * .5 / above);
  if (below) DOWN += Math.min(18, spare * .3 / below);
  var top = 50 + above * UP, bottom = 50 + below * DOWN, full = Math.max(height, top + bottom), mid = top + (full - top - bottom) / 2;
  open.concat(back).forEach(function (b) { b.y = mid - 36 - b.row * UP; });
  down.forEach(function (b) { b.y = mid + 40 + b.row * DOWN; });
  return { start: days[0].x - 48, width: total, height: full, mid: mid, now: now, label: label, days: days, up: open.concat(back), down: down };
}

// The day closest to a position on the date axis, where the days are not evenly spaced
function nearestDay(days, x) {
  return days.reduce(function (best, d, i) { return Math.abs(d.x - x) < Math.abs(days[best].x - x) ? i : best; }, 0);
}

// Each kind has its own shape too, not only a color
function kindColor(kind) { return "var(--k-" + { decision: "memory", idea: "journal", todo: "wiki", fact: "other" }[kind] + ")"; }
function shape(kind, x, y, r) {
  var c = kindColor(kind), p = { fill: kind === "idea" ? "var(--bg)" : c, stroke: c, "stroke-width": 2 };
  if (kind === "todo") return svg("rect", Object.assign(p, { x: x - r, y: y - r, width: 2 * r, height: 2 * r, rx: 2 }));
  if (kind === "fact") return svg("path", Object.assign(p, { d: "M" + x + " " + (y - r - 1) + "l" + (r + 1) + " " + (r + 1) + "l" + -(r + 1) + " " + (r + 1) + "l" + -(r + 1) + " " + -(r + 1) + "z" }));
  return svg("circle", Object.assign(p, { cx: x, cy: y, r: r }));
}

// Tab stops once on the timeline; the arrows move from mark to mark
function reach(g) {
  [].forEach.call(document.querySelectorAll("#time .ev"), function (x) { x.setAttribute("tabindex", x === g ? 0 : -1); });
}

// The entries the timeline works on, with the filters of the person
function timeList() { return H.filter(function (e) { return !hidden[e.kind] && (about === null || (e.topic || "") === about); }); }

var about = null;      // the topic picked in the menu; null is all of them, "" the general memory
var asOf = null;       // the past day the cursor is on; null is today
var timeDraw = false;  // the lines grow once, when the person opens the timeline
var timeSize = "";
var timeBack = 0;      // how far from today, the right end, the person scrolled
var timeTop = null;
function renderTime() {
  var box = document.getElementById("time");
  box.setAttribute("aria-label", L.timeLabel);
  hideTip();
  if (!H) {
    caption();
    api("GET", "/api/history").then(function (h) { H = h; if (mode === "timeline") { renderModes(); renderGraph(); if (rightView === "time") showMoment(false); } }).catch(function (e) { toast(e.message, true); });
    return;
  }
  caption(true);
  var focus = box.contains(document.activeElement) && document.activeElement.getAttribute("data-id");
  box.textContent = "";
  var list = timeList();
  if (!list.length) {
    var empty = document.getElementById("empty");
    empty.textContent = "";
    empty.appendChild(el("b", { text: L.noHistory }));
    empty.appendChild(el("span", { text: L.noHistoryHow }));
    empty.className = "empty";
    return;
  }
  // Between the caption and the buttons, however many lines they take
  var above = document.querySelector("#stage .top"), below = document.querySelector("#stage .bottom");
  box.style.top = above.offsetTop + above.offsetHeight + 8 + "px";
  box.style.bottom = document.getElementById("stage").clientHeight - below.offsetTop + 8 + "px";
  // clientWidth rounds up: half a pixel too much is enough for both scrollbars to flash
  var AXIS = 30, w = box.clientWidth - 1, h = box.clientHeight - AXIS - 2, today = localDay(0), t = timeLayout(list, today, w, h);
  timeSize = box.clientWidth + "x" + box.clientHeight;
  // A sideways scrollbar takes some height
  if (t.width > w) t = timeLayout(list, today, w, h - 12);
  var lines = svg("g"), marks = svg("g"), plot = el("div", { className: "plot" + (timeDraw ? " draw" : ""), style: "width:" + t.width + "px;height:" + t.height + "px" });
  timeDraw = false;

  function line(d, color, x) {
    // A dark edge, so where two lines cross one passes over the other
    lines.append(svg("path", { "class": "edge", d: d }), svg("path", { "class": "way", d: d, pathLength: 1, style: "stroke:" + color + ";--at:" + (x / t.width).toFixed(2) }));
    return lines.lastChild;
  }
  // Clicked, a mark opens its entries on the right; under the mouse or the focus it says them in short
  function live(g, id, x, title, items, way) {
    g.setAttribute("data-id", id);
    g.at = x;
    if (way) way.setAttribute("data-id", id);
    g.addEventListener("click", function () { hideTip(); picked = items.map(entryId); pickedMark = id; pickedTitle = title; reach(g); showMoment(true); });
    ["mouseenter", "focus"].forEach(function (k) { g.addEventListener(k, function () { if (k === "mouseenter" || g.matches(":focus-visible")) showTip(g, title, items); }); });
    ["mouseleave", "blur"].forEach(function (k) { g.addEventListener(k, hideTip); });
    return g;
  }
  function said(items) { return items.map(function (e) { return e.text; }).join(". ").slice(0, 200); }

  t.days.forEach(function (d) { lines.append(svg("path", { "class": "day", d: "M" + d.x + " 0V" + t.height })); });
  t.up.slice().sort(function (a, b) { return b.row - a.row; }).forEach(function (b) {
    var e = b.items[0], many = b.items.length > 1, r = b.open ? Math.min(40, t.now + 22 - b.x) : Math.min(40, (b.end - b.x) / 2), c = many ? "var(--soft)" : kindColor(e.kind), id = "up|" + entryId(e);
    var d = "M" + b.x + " " + t.mid + "C" + (b.x + r * .5) + " " + t.mid + " " + (b.x + r * .2) + " " + b.y + " " + (b.x + r) + " " + b.y;
    d += b.open ? "H" + (t.now + 22) : "H" + (b.end - r) + "C" + (b.end - r * .2) + " " + b.y + " " + (b.end - r * .5) + " " + t.mid + " " + b.end + " " + t.mid;
    var way = line(d, c, b.x), title = many ? L.stillOpen : L.entryKind[e.kind] + ", " + dayName(e.date);
    if (b.open) {
      if (!many) marks.append(shape(e.kind, t.now + 26, b.y, 5));
      plot.appendChild(live(el("button", { type: "button", className: "ev leaf", "data-day": e.date, style: "left:" + (t.now + 38) + "px;top:" + (b.y - 11) + "px;width:" + (t.width - t.now - 44) + "px", text: many ? L.olderOpen(b.items.length) : e.text }), id, t.now + 1, title, b.items, way));
    } else {
      var x = (b.x + b.end) / 2, m = shape(e.kind, x, b.y, 5);
      marks.append(live(svg("g", { "class": "ev", role: "button", "aria-label": title + ": " + said(b.items) + ". " + L.ended[e.how](e.end && dayName(e.end)) }, [svg("circle", { "class": "halo", cx: x, cy: b.y, r: 10 }), m]), id, b.end - 1, title, b.items, way));
    }
  });
  t.down.slice().sort(function (a, b) { return b.row - a.row; }).forEach(function (b) {
    var e = b.items[0], X = b.x + 24, day = e.end || e.date;
    var way = line("M" + b.x + " " + t.mid + "C" + (b.x + 12) + " " + t.mid + " " + (b.x + 3) + " " + b.y + " " + X + " " + b.y, "var(--bad)", b.x);
    lines.append(svg("path", { "class": "cross", d: "M" + (X - 4) + " " + (b.y - 4) + "l8 8m0 -8l-8 8" }));
    plot.appendChild(live(el("button", { type: "button", className: "ev leaf old", "data-day": day, style: "left:" + (b.x + 34) + "px;top:" + (b.y - 11) + "px;width:" + t.label + "px" }, [el("span", { text: (e.by ? L.wasIs : "") + e.text }), el("small", { text: e.by ? L.nowIs + e.by : L.ended[e.how](dayName(day)) })]), "down|" + entryId(e), b.x + 1, L.entryKind[e.kind] + ", " + dayName(e.date), b.items, way));
  });
  var trunk = "M" + t.start + " " + t.mid + "H" + t.now;
  lines.append(svg("path", { "class": "glow", d: trunk }), svg("path", { "class": "way trunk", d: trunk, pathLength: 1, style: "--at:0" }));
  t.days.forEach(function (d) {
    var n = d.items.length, r = n > 1 ? Math.min(14, 9 + Math.sqrt(n)) : 7;
    if (!n) return marks.append(svg("circle", { cx: d.x, cy: t.mid, r: 4, fill: "var(--trunk)" }));
    var g = svg("g", { "class": "ev", role: "button", "aria-label": longDay(d.date) + ", " + L.entries(n) + ": " + said(d.items) }, [svg("circle", { "class": "halo", cx: d.x, cy: t.mid, r: r + 5 }), n > 1 ? svg("circle", { cx: d.x, cy: t.mid, r: r, fill: "var(--accent)" }) : shape(d.items[0].kind, d.x, t.mid, r)]);
    if (n > 1) g.append(svg("text", { "class": "count", x: d.x, y: t.mid + 4.2 }, [String(n)]));
    marks.append(live(g, "day|" + d.date, d.x, longDay(d.date), d.items));
  });
  // Fades everything after the selected day
  var veil = svg("rect", { "class": "veil", y: 0, height: t.height }), cursor = svg("path", { "class": "cursor" });
  plot.insertBefore(svg("svg", { width: t.width, height: t.height }, [lines, marks, veil, cursor]), plot.firstChild);
  if (t.up.length) plot.appendChild(el("div", { className: "zone", style: "top:2px" }, [el("span", { text: L.above })]));
  if (t.down.length) plot.appendChild(el("div", { className: "zone", style: "bottom:4px" }, [el("span", { text: L.below })]));

  // The dates are a slider. It answers the keyboard by itself; the mouse and the finger need nearestDay
  var last = t.days.length - 1, flag = el("b", { className: "flag", "aria-hidden": "true" });
  var range = el("input", { type: "range", min: 0, max: last, value: last, "aria-label": L.goBack });
  var axis = el("div", { className: "axis", style: "width:" + t.width + "px" }, t.days.map(function (d, i) { return el("span", { style: "left:" + d.x + "px", text: i === last ? L.today : dayName(d.date) }); }).concat([range, flag]));
  function goTo(i, tell) {
    var d = t.days[i];
    asOf = i === last ? null : d.date;
    caption();
    range.value = i;
    range.setAttribute("aria-valuetext", asOf ? longDay(asOf) : L.today);
    flag.textContent = asOf ? dayName(asOf) : L.today;
    flag.style.left = d.x + "px";
    cursor.setAttribute("d", asOf ? "M" + d.x + " 0V" + t.height : "");
    // The fade starts after the point of that day and the choices dropped on it
    veil.setAttribute("x", d.x + 31);
    veil.setAttribute("width", asOf ? t.width - d.x : 0);
    [].forEach.call(plot.querySelectorAll(".leaf"), function (x) { x.classList.toggle("later", !!asOf && x.getAttribute("data-day") > asOf); });
    if (!tell) return;
    if (!asOf) return pickedMark === "asof" ? closeMoment(true) : null;
    // The memory of that day, to read on the right
    picked = list.filter(function (e) { return holdsOn(e, asOf); }).reverse().map(entryId);
    pickedMark = "asof"; pickedTitle = L.wasOn(longDay(asOf));
    showMoment(false);
  }
  range.addEventListener("input", function () { goTo(+range.value, true); });
  function drag(e) {
    var i = nearestDay(t.days, e.clientX - axis.getBoundingClientRect().left);
    if (i !== +range.value) goTo(i, true);
  }
  axis.addEventListener("pointerdown", function (e) { if (e.button) return; axis.setPointerCapture(e.pointerId); drag(e); });
  axis.addEventListener("pointermove", function (e) { if (axis.hasPointerCapture(e.pointerId)) drag(e); });
  axis.addEventListener("pointerup", function () { range.focus({ preventScroll: true }); });
  var at = last;
  while (asOf && at > 0 && t.days[at].date > asOf) at--;
  goTo(at, pickedMark === "asof" && rightView === "time");
  backToToday = function () { goTo(last, true); range.focus({ preventScroll: true }); };

  box.appendChild(axis);
  box.appendChild(plot);
  box.scrollTop = timeTop === null ? t.mid - h / 2 : timeTop;
  box.scrollLeft = t.width - box.clientWidth - timeBack;
  var all = timeMarks(), again = all.filter(function (g) { return g.getAttribute("data-id") === (focus || pickedMark); })[0];
  if (all.length) reach(again || all[all.length - 1]);
  if (focus && again) again.focus({ preventScroll: true });
  markLeft();
}
var backToToday = null;
function timeMarks() { return [].slice.call(document.querySelectorAll("#time .ev")).sort(function (a, b) { return a.at - b.at; }); }

// Shows a short text next to a mark
function showTip(g, title, items) {
  var tip = document.getElementById("tip"), stage = document.getElementById("stage"), most = items.length > 1 ? 80 : 220;
  tip.textContent = "";
  tip.appendChild(el("b", { text: title }));
  items.slice(0, 4).forEach(function (e) { tip.appendChild(el("p", { text: e.text.length > most ? e.text.slice(0, most).trim() + "\u2026" : e.text })); });
  if (items.length > 4) tip.appendChild(el("small", { text: L.othersToo(items.length - 4) }));
  else if (items.length === 1 && items[0].how) tip.appendChild(el("small", { text: L.ended[items[0].how](items[0].end && dayName(items[0].end)) }));
  tip.className = "tip";
  var a = g.getBoundingClientRect(), s = stage.getBoundingClientRect(), under = a.bottom - s.top + 8;
  tip.style.left = Math.max(10, Math.min(a.left - s.left, stage.clientWidth - tip.offsetWidth - 10)) + "px";
  tip.style.top = (under + tip.offsetHeight < stage.clientHeight - 8 ? under : Math.max(8, a.top - s.top - tip.offsetHeight - 8)) + "px";
}
function hideTip() { document.getElementById("tip").className = "tip hidden"; }

// What a mark holds: each entry, how it ended and what came before
function showMoment(move) {
  if (!H) return;
  if (sel) select(null);
  var items = H.filter(function (e) { return picked.indexOf(entryId(e)) >= 0; });
  // The memory of a past day starts from its newest entry
  if (pickedMark === "asof") items.reverse();
  rightView = items.length ? "time" : "activity";
  if (!items.length) return renderRight();
  markLeft();
  var c = document.getElementById("right"), one = items.length === 1;
  if (c.contains(document.activeElement)) move = true;
  c.textContent = "";
  c.removeAttribute("aria-busy");
  var title = el("h3", { text: one && pickedMark !== "asof" ? topicName(items[0].topic) : pickedTitle, tabIndex: -1 }), paths = [];
  c.appendChild(el("div", { className: "panel-head" }, [title, btn(L.close, function () { closeMoment(); })]));
  c.appendChild(el("ul", { className: "entries" }, items.map(function (e) {
    if (paths.indexOf(e.path) < 0) paths.push(e.path);
    var was = H.filter(function (o) { return o.path === e.path && o.by === e.text && o.end === e.date; })[0];
    return el("li", {}, [
      el("span", { className: "when", text: L.entryKind[e.kind] + ", " + dayName(e.date) + (one ? "" : ", " + topicName(e.topic)) }), e.text,
      e.how ? el("div", { className: "note", text: L.ended[e.how](e.end && dayName(e.end)) + (e.by ? " " + L.replacedBy + e.by : "") }) : null,
      was ? el("div", { className: "note", text: L.before + was.text }) : null
    ]);
  })));
  c.appendChild(el("h2", { text: L.num.pages }));
  c.appendChild(el("div", { className: "links" }, paths.map(function (p) { return el("button", { type: "button", className: "linkish", text: nameOf(p), on: { click: function () { select(p, false, "time"); } } }); })));
  c.scrollTop = 0;
  if (move) title.focus();
}

function closeMoment(stay) {
  rightView = "activity";
  pickedMark = null;
  renderRight();
  markLeft();
  var g = document.querySelector("#time .ev[tabindex='0']");
  if (g && !stay) g.focus();
}

document.getElementById("time").addEventListener("keydown", function (e) {
  var g = e.target.closest(".ev"), by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!g) return;
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); g.dispatchEvent(new MouseEvent("click")); }
  if (!by) return;
  e.preventDefault();
  var all = timeMarks(), next = all[all.indexOf(g) + by];
  if (next) { reach(next); next.focus(); }
});
document.getElementById("time").addEventListener("scroll", function () {
  if (!this.clientWidth) return;
  hideTip();
  timeBack = this.scrollWidth - this.clientWidth - this.scrollLeft;
  timeTop = this.scrollTop;
});
// With nothing to scroll down to, the wheel moves through time
document.getElementById("time").addEventListener("wheel", function (e) {
  if (e.deltaX || e.shiftKey || e.ctrlKey || this.scrollHeight > this.clientHeight || this.scrollWidth <= this.clientWidth) return;
  e.preventDefault();
  this.scrollLeft += e.deltaY;
}, { passive: false });
var timeSettle = null;
new ResizeObserver(function () {
  clearTimeout(timeSettle);
  timeSettle = setTimeout(function () {
    var box = document.getElementById("time");
    // Opening the timeline counts as a change of size too. Drawing again would stop the animation of the lines
    if (mode !== "timeline" || !H || !box.clientWidth || timeSize === box.clientWidth + "x" + box.clientHeight) return;
    timeTop = null; // another height, so the thick line goes back to the middle
    renderTime();
  }, 100);
}).observe(document.getElementById("time"));

document.getElementById("about").addEventListener("change", function () {
  about = this.value === "all" ? null : this.value.slice(1);
  timeBack = 0; timeTop = null;
  renderGraph();
});
