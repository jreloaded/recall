var fromHash = (location.hash.match(/t=([0-9a-f]+)/) || [])[1];
var token = fromHash || localStorage.getItem("recall-token") || "";
// Clear the address only when it has a token in it, so #settings survives a reload.
// The token stays saved after the browser is closed: the address never changes, so a bookmark works
if (fromHash) { localStorage.setItem("recall-token", token); history.replaceState(null, "", location.pathname); }
var S = null;
var L = T.en;
var section = "memory";

// "a, b and c"
function joinNames(names, and) { return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " " + and + " " + names[names.length - 1]; }

function el(tag, props, kids) {
  var e = document.createElement(tag);
  if (props) Object.keys(props).forEach(function (k) {
    if (props[k] === undefined) return;
    if (k === "text") e.textContent = props[k];
    else if (k === "on") Object.keys(props.on).forEach(function (ev) { e.addEventListener(ev, props.on[ev]); });
    else if (k in e) e[k] = props[k];
    else e.setAttribute(k, props[k]);
  });
  (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
  return e;
}

function svg(tag, props, kids) {
  var e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.keys(props || {}).forEach(function (k) { e.setAttribute(k, props[k]); });
  (kids || []).forEach(function (c) { e.append(c); });
  return e;
}

var toastTimer = 0;
// action: { label, run } adds one button, Undo for example, and keeps the toast longer
function toast(text, bad, action) {
  var t = document.getElementById("toast");
  t.textContent = text;
  if (action) t.appendChild(el("button", { type: "button", text: action.label, on: { click: function () { t.className = ""; action.run(); } } }));
  t.className = "show" + (bad ? " bad" : "") + (action ? " act" : "");
  clearTimeout(toastTimer);
  // Long messages stay long enough to read
  toastTimer = setTimeout(function () { t.className = bad ? "bad" : ""; }, Math.max(action ? 12000 : bad ? 9000 : 6000, text.length * 60));
}

// Recall has ended, with the button or by itself: tell the user, and reload the page when it is back
var closedTimer = 0;
function isThere() { return fetch("/api/ping", { headers: { "x-recall-token": token } }); }
function comeBack() { isThere().then(function () { location.reload(); }, function () {}); }
function showClosed() {
  if (closedTimer || restartWait) return;
  closedTimer = setInterval(comeBack, 3000);
  var p = navigator.platform;
  document.getElementById("closed-title").textContent = L.closedTitle;
  document.getElementById("closed-text").textContent = L.closedText(L.whereOpen[/^Win/.test(p) ? "win" : /^Mac/.test(p) ? "mac" : "other"]);
  document.getElementById("closed").showModal();
}
// Esc must not close this window: the page under it does nothing while Recall is closed
document.getElementById("closed").addEventListener("cancel", function (e) { e.preventDefault(); });
// Browsers close it anyway at the second Esc, so open it again
document.getElementById("closed").addEventListener("close", function () { this.showModal(); });

function quit() {
  [].forEach.call(document.querySelectorAll(".quit"), function (b) { b.disabled = true; b.querySelector("span").textContent = L.quitting; });
  // The answer arrives when Recall has finished what it was doing
  api("POST", "/api/quit").then(showClosed, function (e) { quitLabels(); if (!e.closed) toast(e.message, true); });
}
function quitLabels() {
  [].forEach.call(document.querySelectorAll(".quit"), function (b) { b.disabled = false; b.querySelector("span").textContent = L.quit; });
}

function tr(message) { return (L.errors && L.errors[message.replace(/^Not saved: /, "")]) || message; }

function api(method, path, data) {
  return fetch(path, {
    method: method,
    headers: { "content-type": "application/json", "x-recall-token": token },
    body: data ? JSON.stringify(data) : undefined
  }).then(function (r) {
    return r.json().then(function (j) {
      if (r.status === 401) throw new Error(L.expired);
      if (!r.ok) {
        var e = new Error(tr(j.error || r.statusText));
        e.code = j.code; // what went wrong in an update, for a message in this page's language
        throw e;
      }
      return j;
    });
  }, function () {
    var e = new Error(L.closed);
    e.closed = true;
    // One failed request does not mean that Recall is closed: check before saying so
    isThere().catch(showClosed);
    throw e;
  });
}

function busy(button, on) {
  button.disabled = on;
  if (button.classList.contains("switch")) return;
  if (on) { button.dataset.label = button.textContent; button.textContent = L.working; }
  else if (button.dataset.label) button.textContent = button.dataset.label;
}

function btn(text, onClick, primary) {
  return el("button", { type: "button", className: "btn" + (primary ? " primary" : ""), text: text, on: onClick ? { click: onClick } : undefined });
}

// One setting: name and explanation on the left, control on the right
function item(name, desc, ctl, extra) {
  var info = el("div", { className: "info" }, [el("div", { className: "name", text: name }), desc ? (typeof desc === "string" ? el("div", { className: "desc", text: desc }) : desc) : null]);
  return el("div", { className: "item" + (extra ? " " + extra : "") }, [info, ctl ? el("div", { className: "ctl" }, ctl) : null]);
}

function switcher(on, label, onToggle) {
  var s = el("button", { type: "button", className: "switch", role: "switch", "aria-checked": on ? "true" : "false", "aria-label": label });
  if (onToggle) s.addEventListener("click", function () { onToggle(s, s.getAttribute("aria-checked") !== "true"); });
  return s;
}

function langSelect(value, id) {
  return el("select", { id: id, "aria-label": L.lang }, S.langs.map(function (l) { return el("option", { value: l.id, text: l.name, selected: l.id === value }); }));
}

function copyButton(text) {
  var b = btn(L.copy);
  b.addEventListener("click", function () {
    navigator.clipboard.writeText(text).then(function () { b.textContent = L.copied; setTimeout(function () { b.textContent = L.copy; }, 2000); });
  });
  return b;
}
