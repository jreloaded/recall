// The dashboard page, one self-contained HTML file: no build step, no outside requests. Texts in
// every language Recall knows; the page picks the one saved in the settings. The token arrives in
// the address after #, so it never reaches a server log. Three views in one page: the dashboard
// (graph or timeline in the middle, numbers left, activity right), the settings (laid out like Obsidian's) and
// the welcome on first start. force-graph is inlined, so the page works offline
import { ICON, ICON_SMALL } from "../icon.js";
import { FORCE_GRAPH } from "./vendor/force-graph.js";

const LOGO = ICON.replace("<svg ", '<svg class="logo" aria-hidden="true" ');

// The colors of each theme. A theme works on the whole page and on the small samples in the settings
const LIGHT = `    color-scheme:light; --num:inherit; --trunk:#8a8f8c;
    --bg:#ffffff; --side:#f5f6f5; --hover:#eceeed; --line:#e2e4e3; --ink:#1f2321; --soft:#646a67;
    --field:#ffffff; --field-line:#cfd3d1; --control-line:#8a908d; --accent:#2b6e5f; --accent-ink:#ffffff; --accent-soft:#e3efeb;
    --bad:#b3261e; --bad-soft:#fbeae8; --code:#f2f3f2; --shadow:0 6px 24px rgba(20,30,25,.16);
    --edge:rgba(31,35,33,.28); --edge-dim:rgba(31,35,33,.08); --k-memory:#2b6e5f; --k-wiki:#4a70a3; --k-journal:#8f6318; --k-raw:#8a8f8c; --k-other:#7a6a9a;
`;
const DARK = `    color-scheme:dark; --num:inherit; --trunk:#8d9390;
    --bg:#1e1f1f; --side:#262827; --hover:#313433; --line:#363938; --ink:#e3e5e4; --soft:#9da3a0;
    --field:#2b2d2c; --field-line:#444847; --control-line:#7a7f7c; --accent:#6cc0a9; --accent-ink:#0f2621; --accent-soft:#23332e;
    --bad:#f08b80; --bad-soft:#3a2523; --code:#2a2c2b; --shadow:0 6px 24px rgba(0,0,0,.5);
    --edge:rgba(227,229,228,.28); --edge-dim:rgba(227,229,228,.08); --k-memory:#6cc0a9; --k-wiki:#8fb0d6; --k-journal:#d9a957; --k-raw:#8d9390; --k-other:#b3a6d1;
`;
const RETRO = `    color-scheme:dark; --num:"Cascadia Mono", Consolas, ui-monospace, monospace; --trunk:#ffb865;
    --bg:#150e07; --side:#2a1e13; --hover:#3b2a1a; --line:#573f27; --ink:#fbe3bb; --soft:#cfab78;
    --field:#1d140b; --field-line:#6b4e31; --control-line:#9a7650; --accent:#ff9f3d; --accent-ink:#241202; --accent-soft:#472a0e;
    --bad:#ff8468; --bad-soft:#4a1f14; --code:#1d140b; --shadow:0 6px 24px rgba(0,0,0,.55);
    --edge:rgba(255,184,101,.38); --edge-dim:rgba(255,184,101,.1); --k-memory:#ff9f3d; --k-wiki:#8ed0bd; --k-journal:#f4dc7a; --k-raw:#a98a62; --k-other:#e3a0b4;
`;

export const PAGE = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Recall</title>
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(ICON_SMALL)}">
<style>
  :root, [data-look=light] {
${LIGHT}  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-look]) {
${DARK}    }
  }
  [data-look=dark] {
${DARK}  }
  [data-look=retro] {
${RETRO}  }
  * { box-sizing:border-box; }
  html, body { height:100%; }
  html { scrollbar-color:var(--control-line) transparent; }
  body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.5 system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing:antialiased; }
  ::selection { background:var(--accent); color:var(--accent-ink); }
  :focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
  .shell { display:flex; min-height:100%; }
  aside { display:flex; flex-direction:column; position:sticky; top:0; height:100vh; overflow:auto; flex:none; width:232px; background:var(--side); border-right:1px solid var(--line); padding:20px 12px; }
  .logo { flex:none; width:32px; height:32px; }
  .brand { display:grid; grid-template-columns:32px 1fr; column-gap:10px; align-items:center; padding:0 10px 18px; }
  .brand .logo { grid-row:1 / 3; }
  .brand b { font-size:17px; font-weight:650; line-height:1.2; }
  .brand span { color:var(--soft); font-size:13px; }
  nav button { display:block; width:100%; text-align:left; font:inherit; font-size:14px; color:var(--ink); background:none; border:0; border-radius:6px; padding:6px 10px; margin:1px 0; cursor:pointer; }
  nav button:hover { background:var(--hover); }
  nav button[aria-current=page] { background:var(--accent-soft); color:var(--ink); font-weight:600; }
  main { flex:1; min-width:0; padding:36px 48px 64px; }
  .page { max-width:760px; }
  h1 { font-size:22px; font-weight:650; margin:0 0 6px; }
  .lead { color:var(--soft); margin:0 0 20px; max-width:62ch; text-wrap:pretty; }
  h2 { font-size:15px; font-weight:650; margin:32px 0 0; padding-bottom:8px; border-bottom:1px solid var(--line); }
  .item { display:flex; align-items:center; gap:24px; padding:16px 0; border-bottom:1px solid var(--line); }
  .item .info { flex:1; min-width:0; }
  .item .name { font-weight:550; }
  .item .desc { color:var(--soft); font-size:13.5px; margin-top:2px; }
  .item .ctl { flex:none; display:flex; align-items:center; gap:8px; }
  .item.stack { flex-direction:column; align-items:stretch; gap:12px; }
  .item.off .name { color:var(--soft); font-weight:400; }
  .path { font-size:14px; word-break:break-all; margin-top:2px; }
  .sub { padding:4px 0 16px; border-bottom:1px solid var(--line); }
  .sub .item { border-bottom:0; padding:10px 0; }
  .sub .item + .item { border-top:1px solid var(--line); }
  button.btn, a.btn { font:inherit; font-size:14px; line-height:20px; padding:6px 14px; border-radius:6px; border:1px solid var(--field-line); background:var(--field); color:var(--ink); cursor:pointer; text-decoration:none; white-space:nowrap; display:inline-block; }
  button.btn:hover, a.btn:hover { background:var(--hover); }
  button.btn.primary { background:var(--accent); border-color:var(--accent); color:var(--accent-ink); font-weight:600; }
  button.btn.primary:hover { filter:brightness(1.08); }
  button.btn:disabled { opacity:.55; cursor:default; filter:none; }
  input[type=text], select { font:inherit; font-size:14px; color:var(--ink); background:var(--field); border:1px solid var(--control-line); border-radius:6px; padding:6px 10px; }
  input[type=text] { width:100%; }
  ::placeholder { color:var(--soft); opacity:1; }
  select { padding-right:28px; }
  .switch { position:relative; width:40px; height:22px; flex:none; border-radius:11px; border:0; padding:0; background:var(--control-line); cursor:pointer; transition:background .18s ease-out; }
  .switch::after { content:""; position:absolute; left:3px; top:3px; width:16px; height:16px; border-radius:50%; background:#fff; box-shadow:0 1px 2px rgba(0,0,0,.25); transition:transform .18s ease-out; }
  .switch[aria-checked=true] { background:var(--accent); }
  .switch[aria-checked=true]::after { transform:translateX(18px); }
  .switch:disabled { opacity:.55; cursor:default; }
  .radio { display:flex; gap:10px; align-items:flex-start; padding:6px 0; cursor:pointer; }
  .radio input { margin:4px 0 0; accent-color:var(--accent); }
  .radio small { display:block; color:var(--soft); font-size:13px; }
  code { font:13px/1.5 ui-monospace, "Cascadia Mono", Consolas, monospace; background:var(--code); border:1px solid var(--line); border-radius:6px; padding:8px 10px; display:block; word-break:break-all; }
  .row-actions { display:flex; gap:8px; flex-wrap:wrap; }
  .note { font-size:13.5px; padding:10px 12px; border-radius:6px; background:var(--accent-soft); }
  .note.bad { background:var(--bad-soft); color:var(--bad); }
  .welcome-go { padding-top:24px; display:flex; gap:12px; align-items:center; }
  #toast { position:fixed; right:24px; bottom:24px; max-width:420px; padding:12px 16px; border-radius:8px; background:var(--ink); color:var(--bg); box-shadow:var(--shadow); font-size:14px; opacity:0; transform:translateY(8px); transition:opacity .2s ease-out, transform .2s ease-out; pointer-events:none; }
  #toast.show { opacity:1; transform:none; }
  #toast.bad { background:var(--bad); color:var(--bg); }
  #toast.show.act { pointer-events:auto; display:flex; align-items:center; gap:14px; }
  #toast button { font:inherit; font-weight:600; color:inherit; background:none; border:1px solid currentColor; border-radius:6px; padding:3px 10px; cursor:pointer; }
  .hidden { display:none !important; }
  /* The way out of the settings: arrow and title in one row, with the version below the sections */
  .back { display:flex; align-items:center; gap:10px; width:100%; text-align:left; font:inherit; font-size:17px; font-weight:650; color:var(--ink); background:none; border:0; border-radius:6px; padding:7px 10px; margin:0 0 14px; cursor:pointer; }
  .back svg { flex:none; }
  .back:not(.hidden) ~ .brand { order:1; margin-top:auto; padding:18px 10px 0; }
  .back:hover { background:var(--hover); }
  /* Things to do once, above everything until they are done */
  .notice { display:flex; align-items:center; gap:8px 20px; padding:10px 16px; background:var(--accent-soft); border-bottom:1px solid var(--line); font-size:14px; }
  .notice p { flex:1; margin:0; max-width:90ch; overflow-wrap:anywhere; text-wrap:pretty; }
  .notice .row-actions { flex:none; }
  .page .notice { border:0; border-radius:6px; margin-bottom:20px; }
  /* Dashboard view */
  #dash { display:flex; flex-direction:column; height:100%; }
  #dash > header { display:flex; align-items:center; gap:16px; height:48px; padding:0 16px; border-bottom:1px solid var(--line); flex:none; }
  #dash > header .logo { width:28px; height:28px; margin-right:-6px; }
  #dash > header b { font-size:16px; font-weight:650; }
  .search { position:relative; flex:0 1 320px; margin-left:auto; }
  .search input { width:100%; }
  .results { position:absolute; top:calc(100% + 4px); left:0; right:0; z-index:5; background:var(--field); border:1px solid var(--field-line); border-radius:6px; box-shadow:var(--shadow); padding:4px; }
  .results [role=option], .results p { font-size:14px; color:var(--ink); border-radius:4px; padding:5px 8px; margin:0; cursor:pointer; }
  .results [role=option]:hover, .results .on { background:var(--hover); }
  .results p { color:var(--soft); cursor:default; }
  #dash > header .ver { color:var(--soft); font-size:13px; margin-left:-8px; white-space:nowrap; }
  /* What updates have to say, always next to the version number */
  #upd { display:flex; align-items:center; gap:6px 10px; min-width:0; font-size:13px; line-height:1.35; outline:none; }
  #upd > * { flex:none; animation:upd-in .25s ease-out; }
  #upd .say { flex:0 1 auto; min-width:0; max-width:68ch; color:var(--ink); font-size:13px; font-variant-numeric:tabular-nums; text-wrap:pretty; }
  #upd.bad .say { color:var(--bad); }
  #upd svg { width:16px; height:16px; margin-right:-4px; fill:none; stroke:var(--accent); stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
  #upd .spin { animation:upd-spin .9s linear infinite; }
  #upd .btn { font-size:13px; padding:2px 10px; }
  #upd .dot { width:8px; height:8px; margin-right:-4px; border-radius:50%; background:var(--accent); }
  .brand #upd { grid-column:1 / -1; flex-wrap:wrap; margin-top:10px; }
  /* The window that asks before an update, then follows it. The line is the one of the timeline */
  #upd-ask { width:min(420px, calc(100% - 32px)); padding:22px 24px 20px; border:1px solid var(--line); border-radius:12px; background:var(--bg); color:var(--ink); box-shadow:var(--shadow); outline:none; }
  #upd-ask[open] { animation:upd-up .22s cubic-bezier(.2,.8,.2,1); }
  #upd-ask::backdrop { background:rgba(10,14,12,.42); }
  #upd-ask h3 { margin:0; font-size:17px; font-weight:650; text-wrap:balance; }
  #upd-ask p { margin:0; color:var(--soft); font-size:14px; text-wrap:pretty; }
  #upd-ask svg { display:block; width:100%; margin:14px 0 12px; }
  #upd-ask path { fill:none; }
  #upd-ask .way { stroke:var(--trunk); stroke-width:2; stroke-dasharray:3 5; opacity:.75; }
  #upd-ask .gone { stroke:var(--accent); stroke-width:4; stroke-linecap:round; stroke-dasharray:100; transition:stroke-dashoffset .6s cubic-bezier(.2,.8,.2,1); }
  #upd-ask .from { fill:var(--accent); stroke:var(--bg); stroke-width:3; }
  #upd-ask .to { fill:var(--bg); stroke:var(--accent); stroke-width:2.5; transition:fill .3s ease-out .4s; }
  #upd-ask .to.on { fill:var(--accent); }
  #upd-ask text { text-anchor:middle; fill:var(--ink); font-size:13px; font-weight:600; font-variant-numeric:tabular-nums; }
  #upd-ask text + text { fill:var(--soft); font-size:12px; font-weight:400; }
  #upd-ask .acts { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px; margin-top:20px; }
  #upd-ask .acts .linkish { margin-right:auto; font-size:14px; }
  @keyframes upd-up { from { opacity:0; transform:translateY(8px); } }
  @keyframes upd-in { from { opacity:0; } }
  @keyframes upd-spin { to { transform:rotate(360deg); } }
  #closed { width:100%; height:100%; max-width:none; max-height:none; padding:24px; border:0; background:var(--bg); color:var(--ink); outline:none; }
  #closed[open] { display:grid; align-content:center; justify-items:center; text-align:center; }
  #closed .logo { width:56px; height:56px; }
  #closed h2 { margin:20px 0 8px; padding:0; border:0; font-size:22px; font-weight:650; }
  #closed p { margin:0; max-width:46ch; color:var(--soft); text-wrap:pretty; }
  .cols { flex:1; display:grid; grid-template-columns:236px minmax(0,1fr) 300px; min-height:0; }
  .col { background:var(--side); padding:16px 14px; overflow:auto; font-size:14px; }
  .col.left { border-right:1px solid var(--line); }
  .col.right { border-left:1px solid var(--line); }
  .col.left { display:flex; flex-direction:column; padding:0; }
  #left { flex:1; min-height:0; overflow:auto; padding:16px 14px; }
  .foot { display:flex; align-items:center; gap:10px; flex:none; margin:6px; padding:9px 8px; font:inherit; font-size:14px; text-align:left; color:var(--ink); background:none; border:0; border-radius:6px; cursor:pointer; }
  .foot:hover { background:var(--hover); }
  .foot + .foot { margin-top:-4px; }
  .foot.quit:has(span:empty) { display:none; }
  aside .foot { order:2; margin:8px 0 0; padding:9px 10px; }
  .back.hidden ~ .foot { margin-top:auto; }
  .col h2 { font-size:12.5px; font-weight:600; color:var(--soft); margin:18px 0 6px; padding:0; border:0; }
  .col h2:first-child { margin-top:0; }
  .num { display:flex; justify-content:space-between; align-items:baseline; padding:5px 0; border-bottom:1px solid var(--line); }
  .num strong { font-family:var(--num); font-size:16px; font-weight:650; font-variant-numeric:tabular-nums; }
  button.num, button.row { width:100%; font:inherit; color:inherit; text-align:left; background:none; border-width:0 0 1px; border-radius:0; cursor:pointer; }
  button.row { border:0; }
  button.num[aria-current=true] .lbl > span { color:var(--accent); font-weight:650; }
  .num .lbl { display:flex; flex-direction:column; gap:1px; }
  .num small { font-size:12.5px; color:var(--soft); line-height:1.35; }
  button.num:hover .lbl > span, button.row:hover span:first-child { text-decoration:underline; text-underline-offset:2px; }
  button.more { padding:4px 0; }
  .entries { list-style:none; margin:0 0 6px; padding:0; }
  .entries li { padding:5px 0; border-bottom:1px solid var(--line); line-height:1.45; }
  .entries .when { display:block; font-size:12.5px; color:var(--soft); }
  .col h2 .linkish { font-weight:600; color:var(--ink); }
  .row { display:flex; justify-content:space-between; gap:8px; padding:4px 0; }
  .row span:last-child, .more { color:var(--soft); font-variant-numeric:tabular-nums; }
  .more { padding:4px 0; }
  .linkish { font:inherit; color:var(--ink); background:none; border:0; padding:0; cursor:pointer; text-align:left; text-decoration:underline; text-decoration-color:var(--soft); text-underline-offset:2px; }
  .linkish:hover { text-decoration-color:var(--ink); }
  .app { display:flex; align-items:center; gap:8px; padding:4px 0; }
  .dot { width:8px; height:8px; border-radius:50%; background:var(--accent); flex:none; }
  .dot.off { background:transparent; border:1.5px solid var(--soft); }
  .app.off { color:var(--soft); }
  .stage { position:relative; min-width:0; min-height:0; overflow:hidden; }
  #graph:focus-visible { outline-offset:-3px; }
  #graph { position:absolute; inset:0; }
  .top { position:absolute; left:14px; right:14px; top:8px; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-start; gap:4px 12px; pointer-events:none; }
  .caption .help { display:block; font-size:12.5px; margin-top:2px; }
  .caption { flex:1 1 240px; min-width:0; padding-top:4px; color:var(--soft); font-size:13px; text-wrap:pretty; }
  .legend { flex:none; margin-left:auto; display:flex; flex-wrap:wrap; justify-content:flex-end; gap:4px; color:var(--soft); font-size:12.5px; }
  .legend button { pointer-events:auto; font:inherit; color:inherit; background:none; border:0; border-radius:6px; padding:3px 6px; cursor:pointer; }
  .legend button:hover { background:var(--hover); color:var(--ink); }
  .legend button[aria-pressed=false] { text-decoration:line-through; }
  .legend button[aria-pressed=false] i { background:transparent !important; box-shadow:inset 0 0 0 1.5px var(--soft); }
  .legend i { display:inline-block; width:8px; height:8px; border-radius:50%; margin-right:5px; vertical-align:middle; }
  /* Leaves room for the button on the right, which goes to the top on small windows */
  .bottom { position:absolute; left:14px; right:155px; bottom:14px; pointer-events:none; display:flex; flex-wrap:wrap; align-items:center; gap:8px 14px; }
  .bottom > * { pointer-events:auto; }
  .near { display:flex; align-items:center; gap:7px; font-size:13px; cursor:pointer; }
  .near input { margin:0; accent-color:var(--accent); }
  .modes { display:flex; border:1px solid var(--field-line); border-radius:7px; overflow:hidden; background:var(--field); }
  .modes button { font:inherit; font-size:13px; border:0; background:none; color:var(--ink); padding:5px 12px; cursor:pointer; }
  .modes button + button { border-left:1px solid var(--field-line); }
  .modes button[aria-pressed=true] { background:var(--accent-soft); font-weight:600; }
  .fit { position:absolute; right:14px; bottom:14px; font-size:13px; padding:5px 12px; }
  .list { position:absolute; inset:44px 0 56px; overflow:auto; padding:0 14px; }
  .list details { max-width:760px; }
  .list details + details { margin-top:14px; }
  .list summary { position:sticky; top:0; z-index:1; display:flex; align-items:center; gap:9px; padding:8px 4px; border-bottom:1px solid var(--line); background:var(--bg); font-size:15px; font-weight:650; cursor:pointer; list-style:none; }
  .list summary::-webkit-details-marker { display:none; }
  .list summary::before { content:""; width:6px; height:6px; margin:0 3px 0 2px; border:solid var(--soft); border-width:0 2px 2px 0; transform:rotate(-45deg); transition:transform .15s ease-out; }
  .list [open] > summary::before { transform:rotate(45deg); }
  .list summary:hover { background:var(--hover); }
  .list small { margin-left:auto; padding-left:16px; font-size:12.5px; font-weight:400; color:var(--soft); white-space:nowrap; font-variant-numeric:tabular-nums; }
  .list button { display:flex; align-items:baseline; width:100%; text-align:left; font:inherit; font-size:14px; color:var(--ink); background:none; border:0; border-radius:6px; padding:6px 4px 6px 40px; cursor:pointer; }
  .list button.sub { padding-left:62px; color:var(--soft); }
  .list button:hover { background:var(--hover); color:var(--ink); }
  .list button[aria-current=true] { background:var(--accent-soft); color:var(--ink); font-weight:600; }
  .list .dot { background:var(--k); }
  .time { position:absolute; inset:0 0 56px; overflow:auto; scrollbar-width:thin; }
  .plot { position:relative; }
  .plot svg { display:block; }
  .time .count { font-family:var(--num); font-size:12px; font-weight:600; text-anchor:middle; fill:var(--bg); }
  .time :is(.way, .edge, .glow, .cursor, .cross) { fill:none; }
  .time .way { stroke-width:2; }
  .time .edge { stroke:var(--bg); stroke-width:6; }
  .time .trunk { stroke:var(--trunk); stroke-width:5; stroke-linecap:round; }
  .time .glow { stroke:var(--trunk); stroke-width:15; stroke-linecap:round; opacity:.16; }
  .time .day { stroke:var(--line); stroke-dasharray:2 6; }
  .time .cross { stroke:var(--bad); stroke-width:2.2; stroke-linecap:round; }
  .time .way.on { stroke-width:4; }
  .time .veil { fill:var(--bg); opacity:.76; pointer-events:none; }
  .time .cursor { stroke:var(--ink); stroke-width:1.5; pointer-events:none; }
  .leaf { position:absolute; display:block; height:22px; padding:0 6px; font:inherit; font-size:13px; line-height:22px; text-align:left; color:var(--ink); background:none; border:0; border-radius:5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; transition:opacity .15s; }
  .leaf.old { height:40px; line-height:19px; }
  .leaf :is(span, small) { display:block; font-size:inherit; overflow:hidden; text-overflow:ellipsis; }
  .leaf span { color:var(--soft); }
  .leaf:hover, .leaf.on { background:var(--hover); }
  .leaf:focus-visible { outline:2px solid var(--accent); }
  .leaf.later { opacity:.2; }
  .zone { position:absolute; left:0; right:0; pointer-events:none; }
  .zone span { position:sticky; left:14px; padding:2px 6px; margin-left:8px; font-family:var(--num); font-size:12px; color:var(--soft); background:var(--bg); }
  .axis { position:sticky; top:0; height:30px; cursor:ew-resize; touch-action:none; user-select:none; z-index:1; background:var(--bg); color:var(--soft); font-family:var(--num); font-size:12px; line-height:26px; font-variant-numeric:tabular-nums; }
  .axis :is(span, .flag) { position:absolute; top:2px; transform:translateX(-50%); white-space:nowrap; pointer-events:none; }
  .axis input { position:absolute; opacity:0; pointer-events:none; }
  .axis .flag { padding:0 9px; border-radius:6px; font-weight:600; color:var(--accent-ink); background:var(--accent); }
  .axis input:focus-visible + .flag { outline:2px solid var(--ink); outline-offset:1px; }
  .tip { position:absolute; z-index:4; width:max-content; max-width:min(340px, calc(100% - 20px)); padding:10px 12px; border:1px solid var(--field-line); border-radius:8px; background:var(--side); box-shadow:var(--shadow); font-size:13px; line-height:1.4; pointer-events:none; }
  .tip p { margin:5px 0 0; }
  .tip small { display:block; margin-top:5px; font-size:12.5px; color:var(--soft); }
  .bottom select { font-size:13px; padding-top:5px; padding-bottom:5px; max-width:220px; }
  .caption strong { color:var(--ink); }
  .caption .linkish { pointer-events:auto; }
  /* The lines grow from the past to today, once */
  @media (prefers-reduced-motion: no-preference) {
    .draw .way { stroke-dasharray:1; animation:grow .7s calc(var(--at) * .6s) ease-out backwards; }
    .draw .trunk { animation-duration:.9s; animation-timing-function:linear; }
    .draw :is(.leaf, .cross) { animation:show .3s .9s backwards; }
  }
  @keyframes grow { from { stroke-dashoffset:1; } }
  @keyframes show { from { opacity:0; } }
  .ev { cursor:pointer; }
  .ev:focus { outline:none; }
  .ev .halo { fill:transparent; stroke:none; stroke-width:2; }
  .ev:hover .halo, .ev.on .halo, .ev:focus-visible .halo { stroke:var(--ink); }
  .legend svg { vertical-align:-2px; margin-right:4px; }
  .legend button[aria-pressed=false] svg { opacity:.35; }
  .entries .note { margin-top:6px; }
  .themes { display:grid; grid-template-columns:repeat(auto-fill, minmax(168px, 1fr)); gap:14px; border:0; margin:0; padding:0; }
  .theme { display:block; padding:10px; border:1px solid var(--line); border-radius:8px; cursor:pointer; }
  .theme:hover { background:var(--hover); }
  .theme:has(:checked) { border-color:var(--accent); box-shadow:inset 0 0 0 1px var(--accent); }
  .theme .radio { padding:10px 0 0; }
  .sample { display:flex; height:92px; border:1px solid var(--line); border-radius:6px; overflow:hidden; }
  .sample svg { flex:1; min-width:0; height:100%; background:var(--bg); }
  .empty { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:24px; color:var(--soft); }
  .empty b { color:var(--ink); font-size:16px; margin-bottom:6px; }
  .change { padding:7px 0; border-bottom:1px solid var(--line); }
  .change .who { font-weight:550; }
  .change .what { color:var(--soft); }
  .care { display:flex; gap:8px; align-items:baseline; width:100%; text-align:left; font:inherit; font-size:14px; color:var(--ink); background:none; border:0; border-bottom:1px solid var(--line); padding:6px 0; cursor:pointer; }
  .care:hover { background:var(--hover); }
  .care strong { font-variant-numeric:tabular-nums; min-width:1.4em; }
  .care.bad { color:var(--bad); }
  .care.quiet { color:var(--soft); cursor:default; }
  .care.quiet:hover { background:none; }
  .panel-head { display:flex; justify-content:space-between; align-items:flex-start; gap:8px; }
  .panel-head h3 { font-size:17px; margin:0 0 2px; word-break:break-word; }
  .panel-head h3:focus { outline:none; }
  .meta { color:var(--soft); }
  .was { white-space:pre-wrap; overflow-wrap:anywhere; word-break:normal; margin-top:12px; }
  .file { color:var(--soft); font-size:12.5px; margin:6px 0 4px; overflow-wrap:anywhere; }
  .links { display:flex; flex-direction:column; align-items:flex-start; gap:4px; }
  .excerpt { color:var(--soft); border-top:1px solid var(--line); padding-top:10px; margin-top:12px; white-space:pre-line; overflow-wrap:anywhere; }
  .issue { margin-top:12px; padding:10px 12px; border-radius:6px; background:var(--accent-soft); }
  .issue.bad { background:var(--bad-soft); color:var(--bad); }
  .issue .btn { margin-top:8px; }
  .acts { display:flex; gap:8px; margin-top:12px; flex-wrap:wrap; }
  .sr { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
  /* Settings sit at the bottom of the left column; on narrow windows, where that column ends the page, in the header */
  #dash > header .gear { display:none; padding:6px 8px; }
  /* Nexus, saved as retro: the graph and the timeline sit in an old monitor, the rest stays plain to read */
  [data-look=retro] .cols { background:var(--side); }
  [data-look=retro] .col { border-color:transparent; }
  [data-look=retro] .stage { margin:12px 0; border:9px solid #0b0703; border-radius:30px; outline:1px solid var(--line); background:var(--bg); box-shadow:inset 0 0 70px rgba(255,150,50,.13); }
  [data-look=retro] .stage::after { content:""; position:absolute; inset:0; z-index:1; pointer-events:none; background:repeating-linear-gradient(0deg, rgba(0,0,0,.2) 0 1px, transparent 1px 3px); }
  [data-look=retro] .top, [data-look=retro] .bottom, [data-look=retro] .fit { z-index:2; }
  [data-look=retro] .top { left:22px; right:22px; top:12px; }
  [data-look=retro] .bottom { left:22px; bottom:18px; }
  [data-look=retro] .fit { right:22px; bottom:18px; }
  /* Squared like the paper of an old plotter, with lines that shine */
  [data-look=retro] .plot { background:linear-gradient(var(--grid) 1px, transparent 1px) 0 0 / 100% 24px, linear-gradient(90deg, var(--grid) 1px, transparent 1px) 0 0 / 24px 100%; --grid:rgba(255,184,101,.05); }
  [data-look=retro] .time .way { filter:drop-shadow(0 0 3px rgba(255,170,80,.55)); }
  [data-look=retro] :is(.btn, .modes, .search input) { border-radius:12px; }
  [data-look=retro] #upd-ask { border:8px solid #0b0703; border-radius:28px; outline:1px solid var(--line); background:repeating-linear-gradient(0deg, rgba(0,0,0,.2) 0 1px, transparent 1px 3px) var(--bg); box-shadow:inset 0 0 70px rgba(255,150,50,.16), 0 14px 40px rgba(0,0,0,.6); }
  [data-look=retro] #upd-ask::backdrop { background:rgba(8,4,0,.66); }
  [data-look=retro] #upd-ask :is(h3, text) { font-family:var(--num); }
  [data-look=retro] #upd-ask h3 { color:var(--trunk); }
  @media (max-width: 900px) {
    .cols { display:flex; flex-direction:column; overflow:auto; }
    .stage { flex:none; height:62vh; }
    .stage:has(#time:not(.hidden)) { height:82vh; }
    .col.right { order:2; border:0; border-top:1px solid var(--line); overflow:visible; }
    .col.left { order:3; border:0; border-top:1px solid var(--line); overflow:visible; }
    .col .foot { display:none; }
    #dash > header .gear { display:flex; }
    .top { flex-direction:column; gap:2px; right:150px; }
    .caption { flex:none; }
    .legend { justify-content:flex-start; margin-left:-6px; }
    .fit { top:8px; bottom:auto; }
    .bottom { right:14px; }
  }
  @media (max-width: 720px) {
    .shell { flex-direction:column; }
    aside { position:static; height:auto; width:auto; border-right:0; border-bottom:1px solid var(--line); padding:14px 12px 8px; }
    .brand, .back:not(.hidden) ~ .brand { padding:8px 6px 10px; display:flex; flex-wrap:wrap; gap:4px 10px; }
    .brand #upd { margin-top:0; }
    nav { display:flex; gap:4px; overflow-x:auto; }
    nav button { width:auto; white-space:nowrap; }
    main { padding:24px 18px 48px; }
    .item { flex-wrap:wrap; gap:12px; }
    .item .ctl { width:100%; }
    .item:has(.switch) { flex-wrap:nowrap; }
    .item:has(.switch) .ctl { width:auto; }
    .notice { flex-direction:column; align-items:stretch; }
    #toast { left:16px; right:16px; bottom:16px; max-width:none; }
    /* The search gets its own row, and so do the updates when they have something to say */
    #dash > header { flex-wrap:wrap; height:auto; padding:8px 16px; row-gap:8px; }
    #dash > header .gear { margin-left:auto; }
    #dash > header .search { order:3; flex:1 1 100%; }
    #dash > header #upd.full { order:2; flex:1 1 100%; flex-wrap:wrap; }
  }
  @media (prefers-reduced-motion: reduce) { * { transition:none !important; animation:none !important; } }
</style>
</head>
<body>
<div id="dash" class="hidden">
  <header>
    ${LOGO}<b>Recall</b>
    <span class="ver" id="ver"></span>
    <div id="upd" class="hidden" role="status" tabindex="-1"></div>
    <div class="search"><input type="text" id="search" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="results"><div class="results hidden" id="results" role="listbox"></div></div>
    <button type="button" class="btn gear to-settings"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M10.1 5.0L10.4 2.5L13.6 2.5L13.9 5.0L15.6 5.8L17.6 4.2L19.8 6.4L18.2 8.4L19.0 10.1L21.5 10.4L21.5 13.6L19.0 13.9L18.2 15.6L19.8 17.6L17.6 19.8L15.6 18.2L13.9 19.0L13.6 21.5L10.4 21.5L10.1 19.0L8.4 18.2L6.4 19.8L4.2 17.6L5.8 15.6L5.0 13.9L2.5 13.6L2.5 10.4L5.0 10.1L5.8 8.4L4.2 6.4L6.4 4.2L8.4 5.8Z"/><circle cx="12" cy="12" r="3.1"/></svg></button>
  </header>
  <div id="notices"></div>
  <div class="cols">
    <div class="col left">
      <div id="left"></div>
      <button type="button" class="foot to-settings"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M10.1 5.0L10.4 2.5L13.6 2.5L13.9 5.0L15.6 5.8L17.6 4.2L19.8 6.4L18.2 8.4L19.0 10.1L21.5 10.4L21.5 13.6L19.0 13.9L18.2 15.6L19.8 17.6L17.6 19.8L15.6 18.2L13.9 19.0L13.6 21.5L10.4 21.5L10.1 19.0L8.4 18.2L6.4 19.8L4.2 17.6L5.8 15.6L5.0 13.9L2.5 13.6L2.5 10.4L5.0 10.1L5.8 8.4L4.2 6.4L6.4 4.2L8.4 5.8Z"/><circle cx="12" cy="12" r="3.1"/></svg><span id="settings-label"></span></button>
      <button type="button" class="foot quit"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 3v8M7.1 6.2a7.5 7.5 0 1 0 9.8 0"/></svg><span></span></button>
    </div>
    <div class="stage" id="stage">
      <div id="graph" tabindex="0" role="application"></div>
      <div class="time hidden" id="time" role="group"></div>
      <div class="list hidden" id="list"></div>
      <div class="empty hidden" id="empty"></div>
      <div class="tip hidden" id="tip" aria-hidden="true"></div>
      <div class="top"><div class="caption" id="caption"></div><div class="legend" id="legend"></div></div>
      <div class="bottom">
        <div class="modes" id="modes"></div>
        <label class="near hidden" id="near-label"><input type="checkbox" id="near"><span id="near-text"></span></label>
        <select id="about" class="hidden"></select>
      </div>
      <button type="button" class="btn fit hidden" id="fit"></button>
    </div>
    <div class="col right" id="right"></div>
  </div>
  <div class="sr" id="live" aria-live="polite"></div>
</div>
<div class="shell hidden" id="shell">
  <aside id="side">
    <button type="button" class="back hidden" id="back"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5.5M12 5l-7 7 7 7"/></svg><span id="back-label"></span></button>
    <div class="brand">${LOGO}<b>Recall</b><span id="version"></span></div>
    <nav id="nav" aria-label="Sections"></nav>
    <button type="button" class="foot quit"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 3v8M7.1 6.2a7.5 7.5 0 1 0 9.8 0"/></svg><span></span></button>
  </aside>
  <main><div class="page" id="app"></div></main>
</div>
<div id="toast" role="status" aria-live="polite"></div>
<dialog id="upd-ask" tabindex="-1" aria-labelledby="ask-title" aria-describedby="ask-text">
  <h3 id="ask-title" aria-live="polite"></h3>
  <svg viewBox="0 0 372 84" aria-hidden="true">
    <path class="way" d="M6 38H56C96 38 92 14 132 14H316"/>
    <path class="gone" pathLength="100" d="M6 38H56C96 38 92 14 132 14H316"/>
    <circle class="from" cx="56" cy="38" r="8"/><circle class="to" cx="316" cy="14" r="8"/>
    <g><text x="56" y="63"></text><text x="56" y="79"></text></g><g><text x="316" y="39"></text><text x="316" y="55"></text></g>
  </svg>
  <p id="ask-text"></p>
  <div class="acts" id="ask-acts"></div>
</dialog>
<dialog id="closed" tabindex="-1" aria-labelledby="closed-title" aria-describedby="closed-text">${LOGO}<h2 id="closed-title"></h2><p id="closed-text"></p></dialog>
<script>${FORCE_GRAPH.replace(/<\/script/gi, "<\\/script")}</script>
<script>
"use strict";
var T = {
  en: {
    sections: { memory: "Memory", dash: "Dashboard", look: "Themes", apps: "Connected apps", dev: "For developers" },
    version: function (v) { return "Version " + v; },
    welcome: "Welcome to Recall",
    welcomeLead: "Recall gives your AI apps a shared memory. It stays on this computer, in a folder of text pages you can open at any time.",
    where: "Memory folder",
    whereDesc: "Choose an empty folder, or the folder of an existing memory.",
    lang: "Language",
    langDesc: "Used for this dashboard and for the new pages Recall creates.",
    connectThese: "Apps to connect",
    connectDesc: "These apps will be able to read and update your memory. You can disconnect them at any time.",
    noApps: "No AI apps found on this computer. You can connect them later in Settings.",
    start: "Start",
    working: "Please wait...",
    done: function (names, failed) {
      return (names.length ? "Recall is connected to " + joinNames(names, "and") + ". Restart them to use it." : "Your memory is ready. You can connect your AI apps in Settings.")
        + (failed.length ? " Could not connect " + joinNames(failed, "and") + ". Try again in Settings, Connected apps." : "");
    },
    memoryLead: "Your memory is a folder of text pages. Connected apps read and update it, and you can open, edit or move it at any time.",
    folder: "Memory folder",
    pages: function (n) { return n === 1 ? "1 page" : n + " pages"; },
    lostTitle: "Memory not found",
    lostHow: function (dir) { return "There is no memory in " + dir + ". If you moved it, show where it is now. If it is on an external drive, connect it and come back to this page."; },
    deniedTitle: "Recall cannot read the memory",
    deniedHow: function (dir) { return "The computer does not allow Recall to read " + dir + ". The memory may be fine: allow it in the settings of the computer, then come back to this page."; },
    deniedThere: "The computer does not allow Recall to read this folder.",
    lostFind: "Show where it is",
    lostNew: "Create a new one",
    noneThere: "There is no memory in this folder.",
    restartNote: function (names) { return "Close and reopen " + joinNames(names, "and") + ". Until then they use the previous version, which can overwrite what the other apps save."; },
    restartDone: "Done",
    oldNote: function (dir) { return "There are still memories in the old folder " + dir + ". Check that none is missing from the new one. If an app saved them there, disconnect it and connect it again in the settings."; },
    openFolder: "Open folder",
    ignore: "Ignore",
    open: "Open",
    change: "Change",
    newFolder: "New folder",
    newFolderDesc: "Paste the full path, for example C:\\\\Users\\\\you\\\\Documents\\\\Recall.",
    check: "Continue",
    cancel: "Cancel",
    emptyThere: "This folder is empty.",
    moveHere: "Move my memory here",
    moveHereDesc: "All pages move to the new folder.",
    startNew: "Create a new memory here",
    startNewDesc: "The current memory stays in its folder, unchanged.",
    memoryThere: "This folder already contains a memory. Recall will use it.",
    useIt: "Use this memory",
    otherThere: "This folder contains other files. Choose an empty folder or the folder of a memory.",
    confirm: "Change folder",
    moved: function (n) { return "Memory moved (" + (n === 1 ? "1 file" : n + " files") + ")."; },
    movedLeft: function (n) { return "Memory moved. " + (n === 1 ? "1 file changed during the copy and stayed" : n + " files changed during the copy and stayed") + " in the old folder."; },
    switched: "Folder changed.",
    langSaved: "Language changed.",
    appsLead: "Connected apps can read and update your memory. After a change, restart the app: close it completely, including its icon near the clock, then open it again.",
    connected: "Connected",
    notConnected: "Not connected",
    notFound: "Not installed",
    connectedNow: function (n) { return n + " connected. Restart it to apply the change."; },
    disconnectedNow: function (n) { return n + " disconnected. Restart it to apply the change."; },
    code: "Claude Code",
    codeDesc: "Run this command once in the terminal.",
    codexNote: "In the ChatGPT app, Recall works in the Codex chats that run on this computer.",
    copy: "Copy",
    copied: "Copied",
    devLead: "Information for connecting other tools and for troubleshooting.",
    address: "For tools that connect to a URL",
    addressDesc: function (url) { return "Run this command in a terminal and leave it running. The memory is then at " + url + ", with no password, for every program on this computer."; },
    settings: "Settings file",
    settingsDesc: "Contains Recall's settings, shared by all connected apps.",
    errTitle: "Errors",
    errDesc: "Recall keeps an error log on this computer, without the content of your pages. Copy it if you want to report one.",
    errNone: "No errors so far.",
    expired: "Your session has expired. Open Recall again to continue.",
    closed: "Recall is closed.",
    quit: "Quit",
    quitting: "Closing...",
    closedTitle: "Recall is closed",
    closedText: function (where) { return "Your connected apps keep using the memory. To come back here, open Recall from " + where + ": this page starts again by itself."; },
    whereOpen: { win: "the Start menu", mac: "your Applications folder", other: "your apps menu" },
    toSettings: "Settings",
    toDash: "Back to the dashboard",
    search: "Search pages",
    inMemory: "In your memory",
    num: { pages: "Pages", decisions: "Decisions", ideas: "Ideas", todo: "To do" },
    hints: { decisions: "The choices you made, which AI apps must follow", ideas: "Saved proposals, not decided yet" },
    noResults: "No results",
    noEntries: { decisions: "No decisions yet.", ideas: "No open ideas.", todo: "Nothing to do." },
    fewer: "Show less",
    topics: "Topics",
    andMore: function (n) { return "Show " + n + " more"; },
    appsUsing: "Apps using the memory",
    notLinked: function (n) { return n + ", not connected"; },
    graphLabel: "Graph of the memory pages. Arrow keys move along the links, Enter opens the page.",
    modes: { overview: "Overview", timeline: "Timeline", list: "List" },
    nearby: "Only nearby pages",
    nearbyHelp: "Click a dot to show only that page and the pages linked to it. Close the page to show all of them again.",
    showing: { all: function (n) { return "All pages, " + n; }, near: function (name) { return "Pages near " + name; }, sel: function (name, n) { return n ? name + " and " + (n === 1 ? "1 linked page" : n + " linked pages") : name + ", no links"; }, out: function (name) { return name + " is not in the graph"; }, some: function (n, all) { return n + " of " + all + " pages"; } },
    loading: "Loading...",
    legendLabel: "Show or hide a kind of page",
    types: { project: "project", concept: "concept", person: "person", place: "place", event: "event", index: "index", overview: "overview" },
    fit: "Reset view",
    kinds: { memory: "General", wiki: "Topics", journal: "Journal", raw: "Imported sources", other: "Other", decision: "Decisions", idea: "Ideas", todo: "To do", fact: "Facts and preferences" },
    graphHelp: "Each dot is a page, and lines are links. Click a dot to open the page.",
    kindOf: { memory: "General", wiki: "Topic", journal: "Journal", raw: "Source", other: "Page" },
    announce: function (name, n) { return name + ", " + (n === 1 ? "1 link" : n + " links"); },
    timeHelp: "The line is what holds. Above it are the things still open, below it the choices you dropped. Drag the date to go back to a past day.",
    isNow: "Your memory today",
    wasOn: function (d) { return "Your memory on " + d; },
    holding: function (n, m) { return n + (n === 1 ? " entry holds" : " entries hold") + (m ? ", " + m + " changed later" : "") + "."; },
    toToday: "Back to today",
    goBack: "Day to look at",
    above: "Still open",
    below: "Dropped",
    stillOpen: "Still open",
    olderOpen: function (n) { return n + " more, older"; },
    othersToo: function (n) { return "and " + n + " more"; },
    wasIs: "Before: ",
    nowIs: "Now: ",
    topic: "Topic",
    allTopics: "All topics",
    timeLabel: "Timeline of the memory. Arrow keys move between the marks, Enter opens one.",
    entries: function (n) { return n === 1 ? "1 entry" : n + " entries"; },
    entryKind: { decision: "Decision", idea: "Idea", todo: "To do", fact: "Fact or preference" },
    ended: { replaced: function (d) { return "No longer applies" + (d ? " since " + d : "") + "."; }, rejected: function (d) { return "Rejected" + (d ? " on " + d : "") + "."; }, decided: function (d) { return "Became a decision" + (d ? " on " + d : "") + "."; }, done: function (d) { return "Done" + (d ? " on " + d : "") + "."; } },
    replacedBy: "Replaced by: ",
    before: "Before it was: ",
    noHistory: "No entries yet",
    noHistoryHow: "Decisions, ideas and to-dos saved by your connected apps will appear here.",
    themeLead: "Choose the look of this dashboard.",
    themes: {
      retro: ["Nexus", "Amber colors, with the graph and the timeline on an old monitor"],
      auto: ["Automatic", "Light or dark, like the rest of your computer"],
      light: ["Light", ""],
      dark: ["Dark", ""]
    },
    emptyTitle: "No pages yet",
    emptyHow: "Ask a connected app to remember something about you. The page will appear here.",
    recent: "Recent changes",
    noRecent: "No recent changes.",
    you: "You",
    fromDash: "You, from the dashboard",
    did: { memory: function (n) { return n > 1 ? "saved " + n + " entries in" : "saved an entry in"; }, edit: function () { return "changed"; }, other: function () { return "updated"; } },
    today: "today", yesterday: "yesterday",
    care: "Needs attention",
    keptNote: " changed while Recall was saving it.",
    keptShow: "Show how it was",
    keptOk: "It's fine",
    keptLead: "This is the text from before the save. If something is missing in the page, copy it from here.",
    careKinds: { secret: "possible passwords or keys", "broken-link": "broken links", orphan: "pages without links", "old-idea": "ideas open for more than 30 days", "to-ingest": "sources to process", stale: "pages not updated for 6 months" },
    otherProblems: "other format problems. Ask a connected app to run maintenance on the memory.",
    nothingToFix: "No problems found.",
    concerned: "Affected pages",
    back: "Back",
    close: "Close",
    created: function (d) { return "created " + d; },
    updated: function (d) { return "updated " + d; },
    linksOut: "Links to",
    linksIn: "Linked from",
    none: "none",
    openFile: "Open the file",
    issueText: { secret: "This page may contain a password or a key. Open the file and delete it.", "broken-link": function (t) { return "Broken link: the page " + t + " does not exist."; }, orphan: "No other page links to this one.", stale: "Not updated for more than 6 months. Check that it is still correct.", "old-idea": function (t) { return "Idea open for more than 30 days: " + t.replace(/^[^:]*: ([*][*][^*]+[*][*]: )?/, "").replace(/[.]$/, "") + ". Ask a connected app to turn it into a decision or a to-do, or to reject it."; }, "to-ingest": "Source not processed yet. Ask a connected app to process it." },
    dismiss: { secret: "Not a password", "broken-link": "Ignore", orphan: "Ignore", stale: "Still correct" },
    dismissed: "Report ignored.",
    dismissNote: "The choice is saved in the page, so it will not be reported again.",
    undo: "Undo",
    undone: "Change undone.",
    graphStart: "Default graph view",
    graphStartDesc: "The view shown when you open the dashboard.",
    startAll: "Overview", startLast: "Last edited page",
    saved: "Changes saved.",
    checkUpdates: "Check for updates",
    updTitle: "Updates",
    updHelp: "Recall checks for a new version once a day. With automatic updates it downloads it, then asks you when to restart.",
    updModes: { auto: "Automatic", notify: "Notify only", off: "Off" },
    updLatest: "You already have the latest version.",
    askUpdate: function (v) { return "Update Recall to " + v + "?"; },
    askUpdateText: "Recall will restart and this page will reload by itself. Your memory does not change.",
    askRestart: function (v) { return "Restart Recall to update to " + v + "?"; },
    askRestartText: "The update is already downloaded. This page will reload by itself.",
    askThen: "When it is done, Recall will restart.",
    askReload: "This page will reload by itself.",
    askFrom: "Current", askTo: "New",
    updNews: "What's new",
    updApply: "Update and restart",
    updChecking: "Checking for updates...",
    ok: "OK",
    applyTo: function (v) { return "Update to " + v; },
    later: "Later",
    restart: "Restart now",
    restartTo: "Restart to update",
    updDone: function (v) { return "Recall updated to " + v + ". Restart your connected apps."; },
    noRestart: "Restarting is taking longer than expected. If Recall did not open in another page, open it again.",
    updDownloading: function (v) { return "Downloading Recall " + v + "..."; },
    updVerifying: "Verifying the download...",
    updRestarting: "Restarting...",
    updFailed: function (v) { return "Update failed. Recall is still on version " + v + "."; },
    updUndone: function (v, now) { return "Version " + v + " did not start, so you are still using " + now + "."; },
    updBroken: "Update failed: the downloaded file is damaged. Try again.",
    updManual: function (v) { return "Recall " + v + " is available. Download it from the release page."; },
    updOffline: "Could not reach the server. Check your connection and try again.",
    updLimited: "The server is getting too many requests from this network. Try again in an hour."
  },
  it: {
    sections: { memory: "Memoria", dash: "Dashboard", look: "Temi", apps: "App collegate", dev: "Per sviluppatori" },
    version: function (v) { return "Versione " + v; },
    welcome: "Ti diamo il benvenuto in Recall",
    welcomeLead: "Recall dà alle tue app di IA una memoria condivisa. Resta su questo computer, in una cartella di pagine di testo che puoi aprire in qualsiasi momento.",
    where: "Cartella della memoria",
    whereDesc: "Scegli una cartella vuota o quella di una memoria esistente.",
    lang: "Lingua",
    langDesc: "Usata per questa dashboard e per le nuove pagine create da Recall.",
    connectThese: "App da collegare",
    connectDesc: "Queste app potranno leggere e aggiornare la tua memoria. Puoi scollegarle in qualsiasi momento.",
    noApps: "Nessuna app di IA trovata su questo computer. Potrai collegarle in seguito dalle Impostazioni.",
    start: "Inizia",
    working: "Attendi...",
    done: function (names, failed) {
      return (names.length ? "Recall è collegato a " + joinNames(names, "e") + ". Riavvia le app per usarlo." : "La memoria è pronta. Puoi collegare le app di IA dalle Impostazioni.")
        + (failed.length ? " Impossibile collegare " + joinNames(failed, "e") + ". Riprova da Impostazioni, App collegate." : "");
    },
    memoryLead: "La tua memoria è una cartella di pagine di testo. Le app collegate la leggono e la aggiornano, e tu puoi aprirla, modificarla o spostarla in qualsiasi momento.",
    folder: "Cartella della memoria",
    pages: function (n) { return n === 1 ? "1 pagina" : n + " pagine"; },
    lostTitle: "Non trovo la memoria",
    lostHow: function (dir) { return "In " + dir + " non c'è nessuna memoria. Se l'hai spostata, indica dov'è adesso. Se è su un disco esterno, collegalo e torna su questa pagina."; },
    deniedTitle: "Non riesco a leggere la memoria",
    deniedHow: function (dir) { return "Il computer non permette a Recall di leggere " + dir + ". La memoria potrebbe essere intatta: dai il permesso nelle impostazioni del computer, poi torna su questa pagina."; },
    deniedThere: "Il computer non permette a Recall di leggere questa cartella.",
    lostFind: "Indica dov'è",
    lostNew: "Creane una nuova",
    noneThere: "In questa cartella non c'è nessuna memoria.",
    restartNote: function (names) { return "Chiudi e riapri " + joinNames(names, "e") + ". Finché restano aperte usano la versione di prima, che può sovrascrivere i salvataggi delle altre app."; },
    restartDone: "Fatto",
    oldNote: function (dir) { return "Nella vecchia cartella " + dir + " ci sono ancora dei ricordi. Controlla che non ne manchi nessuno in quella nuova. Se li ha salvati lì un'app, scollegala e ricollegala dalle impostazioni."; },
    openFolder: "Apri cartella",
    ignore: "Ignora",
    open: "Apri",
    change: "Cambia",
    newFolder: "Nuova cartella",
    newFolderDesc: "Incolla il percorso completo, ad esempio C:\\\\Users\\\\tu\\\\Documenti\\\\Recall.",
    check: "Continua",
    cancel: "Annulla",
    emptyThere: "Questa cartella è vuota.",
    moveHere: "Sposta qui la memoria",
    moveHereDesc: "Tutte le pagine vengono spostate nella nuova cartella.",
    startNew: "Crea una nuova memoria qui",
    startNewDesc: "La memoria attuale resta nella sua cartella, senza modifiche.",
    memoryThere: "Questa cartella contiene già una memoria. Recall userà quella.",
    useIt: "Usa questa memoria",
    otherThere: "Questa cartella contiene altri file. Scegli una cartella vuota o quella di una memoria.",
    confirm: "Cambia cartella",
    moved: function (n) { return "Memoria spostata (" + n + " file)."; },
    movedLeft: function (n) { return "Memoria spostata. " + (n === 1 ? "1 file è cambiato durante la copia ed è rimasto" : n + " file sono cambiati durante la copia e sono rimasti") + " nella vecchia cartella."; },
    switched: "Cartella cambiata.",
    langSaved: "Lingua modificata.",
    appsLead: "Le app collegate possono leggere e aggiornare la tua memoria. Dopo una modifica riavvia l'app: chiudila del tutto, anche dall'icona vicino all'orologio, e riaprila.",
    connected: "Collegata",
    notConnected: "Non collegata",
    notFound: "Non installata",
    connectedNow: function (n) { return n + " collegata. Riavviala per applicare la modifica."; },
    disconnectedNow: function (n) { return n + " scollegata. Riavviala per applicare la modifica."; },
    code: "Claude Code",
    codeDesc: "Esegui questo comando una sola volta nel terminale.",
    codexNote: "Nell'app ChatGPT, Recall funziona nelle chat di Codex che girano su questo computer.",
    copy: "Copia",
    copied: "Copiato",
    devLead: "Informazioni per collegare altri strumenti e risolvere i problemi.",
    address: "Per gli strumenti che si collegano tramite URL",
    addressDesc: function (url) { return "Esegui questo comando in un terminale e lascialo aperto. La memoria sarà su " + url + ", senza password, per tutti i programmi di questo computer."; },
    settings: "File delle impostazioni",
    settingsDesc: "Contiene le impostazioni di Recall, condivise da tutte le app collegate.",
    errTitle: "Errori",
    errDesc: "Recall tiene su questo computer un registro degli errori, senza il contenuto delle pagine. Copialo se vuoi segnalarne uno.",
    errNone: "Nessun errore finora.",
    expired: "Sessione scaduta. Riapri Recall per continuare.",
    closed: "Recall è chiuso.",
    quit: "Esci",
    quitting: "Chiusura in corso...",
    closedTitle: "Recall è chiuso",
    closedText: function (where) { return "Le app collegate continuano a usare la memoria. Per tornare qui, apri Recall " + where + ": questa pagina riparte da sola."; },
    whereOpen: { win: "dal menu Start", mac: "dalla cartella Applicazioni", other: "dal menu delle app" },
    toSettings: "Impostazioni",
    toDash: "Torna alla dashboard",
    search: "Cerca nelle pagine",
    inMemory: "Nella tua memoria",
    num: { pages: "Pagine", decisions: "Decisioni", ideas: "Idee", todo: "Da fare" },
    hints: { decisions: "Le scelte che hai fatto, che le IA devono rispettare", ideas: "Proposte salvate, non ancora decise" },
    noResults: "Nessun risultato",
    noEntries: { decisions: "Nessuna decisione.", ideas: "Nessuna idea aperta.", todo: "Nessuna attività da fare." },
    fewer: "Mostra meno",
    topics: "Argomenti",
    andMore: function (n) { return "Mostra altri " + n; },
    appsUsing: "App che usano la memoria",
    notLinked: function (n) { return n + ", non collegata"; },
    graphLabel: "Grafo delle pagine della memoria. Le frecce seguono i collegamenti, Invio apre la pagina.",
    modes: { overview: "Panoramica", timeline: "Timeline", list: "Elenco" },
    nearby: "Solo pagine vicine",
    nearbyHelp: "Fai clic su un punto per vedere solo quella pagina e quelle collegate. Chiudi la pagina per tornare a vederle tutte.",
    showing: { all: function (n) { return "Tutte le pagine, " + n; }, near: function (name) { return "Pagine vicine a " + name; }, sel: function (name, n) { return n ? name + " e " + (n === 1 ? "1 pagina collegata" : n + " pagine collegate") : name + ", nessun collegamento"; }, out: function (name) { return name + " non è presente nel grafo"; }, some: function (n, all) { return n + " pagine su " + all; } },
    loading: "Caricamento...",
    legendLabel: "Mostra o nascondi un tipo di pagina",
    types: { project: "progetto", concept: "concetto", person: "persona", place: "luogo", event: "evento", index: "indice", overview: "panoramica" },
    fit: "Ripristina vista",
    kinds: { memory: "Generale", wiki: "Argomenti", journal: "Diario", raw: "Fonti importate", other: "Altro", decision: "Decisioni", idea: "Idee", todo: "Da fare", fact: "Fatti e preferenze" },
    graphHelp: "Ogni punto è una pagina, le linee sono i collegamenti. Fai clic su un punto per aprire la pagina.",
    kindOf: { memory: "Generale", wiki: "Argomento", journal: "Diario", raw: "Fonte", other: "Pagina" },
    announce: function (name, n) { return name + ", " + (n === 1 ? "1 collegamento" : n + " collegamenti"); },
    timeHelp: "La linea è quello che vale. Sopra ci sono le cose ancora aperte, sotto le scelte abbandonate. Trascina la data per tornare a un giorno passato.",
    isNow: "La tua memoria oggi",
    wasOn: function (d) { return "La tua memoria di " + d; },
    holding: function (n, m) { return n + (n === 1 ? " voce valida" : " voci valide") + (m ? ", " + m + (m === 1 ? " poi cambiata" : " poi cambiate") : "") + "."; },
    toToday: "Torna a oggi",
    goBack: "Giorno da guardare",
    above: "Ancora aperte",
    below: "Abbandonate",
    stillOpen: "Ancora aperte",
    olderOpen: function (n) { return "Altre " + n + ", meno recenti"; },
    othersToo: function (n) { return n === 1 ? "e un'altra" : "e altre " + n; },
    wasIs: "Prima: ",
    nowIs: "Ora: ",
    topic: "Argomento",
    allTopics: "Tutti gli argomenti",
    timeLabel: "Timeline della memoria. Le frecce passano da un punto all'altro, Invio lo apre.",
    entries: function (n) { return n === 1 ? "1 voce" : n + " voci"; },
    entryKind: { decision: "Decisione", idea: "Idea", todo: "Da fare", fact: "Fatto o preferenza" },
    ended: { replaced: function (d) { return "Non più valida" + (d ? " dal " + d : "") + "."; }, rejected: function (d) { return "Scartata" + (d ? " il " + d : "") + "."; }, decided: function (d) { return "Diventata una decisione" + (d ? " il " + d : "") + "."; }, done: function (d) { return "Completata" + (d ? " il " + d : "") + "."; } },
    replacedBy: "Sostituita da: ",
    before: "Prima era: ",
    noHistory: "Nessuna voce",
    noHistoryHow: "Qui compariranno le decisioni, le idee e le cose da fare salvate dalle app collegate.",
    themeLead: "Scegli l'aspetto della dashboard.",
    themes: {
      retro: ["Nexus", "Colori ambra, con il grafo e la timeline su un vecchio monitor"],
      auto: ["Automatico", "Chiaro o scuro, come il resto del computer"],
      light: ["Chiaro", ""],
      dark: ["Scuro", ""]
    },
    emptyTitle: "Nessuna pagina",
    emptyHow: "Chiedi a un'app collegata di ricordare qualcosa su di te. La pagina comparirà qui.",
    recent: "Ultime modifiche",
    noRecent: "Nessuna modifica recente.",
    you: "Tu",
    fromDash: "Tu, dalla dashboard",
    did: { memory: function (n) { return n > 1 ? "ha salvato " + n + " voci in" : "ha salvato una voce in"; }, edit: function () { return "ha modificato"; }, other: function () { return "ha aggiornato"; } },
    today: "oggi", yesterday: "ieri",
    care: "Da controllare",
    keptNote: " è cambiata mentre Recall la salvava.",
    keptShow: "Mostra com'era",
    keptOk: "Va bene così",
    keptLead: "Questo è il testo di prima del salvataggio. Se nella pagina manca qualcosa, copialo da qui.",
    careKinds: { secret: "possibili password o chiavi", "broken-link": "collegamenti non funzionanti", orphan: "pagine senza collegamenti", "old-idea": "idee aperte da più di 30 giorni", "to-ingest": "fonti da elaborare", stale: "pagine non aggiornate da 6 mesi" },
    otherProblems: "altri problemi di formato. Chiedi a un'app collegata di eseguire la manutenzione della memoria.",
    nothingToFix: "Nessun problema rilevato.",
    concerned: "Pagine interessate",
    back: "Indietro",
    close: "Chiudi",
    created: function (d) { return "creata " + d; },
    updated: function (d) { return "aggiornata " + d; },
    linksOut: "Collegata a",
    linksIn: "Collegata da",
    none: "nessuna",
    openFile: "Apri il file",
    issueText: { secret: "Questa pagina potrebbe contenere una password o una chiave. Apri il file ed eliminala.", "broken-link": function (t) { return "Collegamento non funzionante: la pagina " + t + " non esiste."; }, orphan: "Nessun'altra pagina rimanda a questa.", stale: "Non aggiornata da più di 6 mesi. Controlla che sia ancora corretta.", "old-idea": function (t) { return "Idea aperta da più di 30 giorni: " + t.replace(/^[^:]*: ([*][*][^*]+[*][*]: )?/, "").replace(/[.]$/, "") + ". Chiedi a un'app collegata di trasformarla in una decisione o in una cosa da fare, oppure di scartarla."; }, "to-ingest": "Fonte non ancora elaborata. Chiedi a un'app collegata di elaborarla." },
    dismiss: { secret: "Non è una password", "broken-link": "Ignora", orphan: "Ignora", stale: "Ancora corretta" },
    dismissed: "Segnalazione ignorata.",
    dismissNote: "La scelta viene salvata nella pagina, così non verrà più segnalata.",
    undo: "Annulla",
    undone: "Modifica annullata.",
    graphStart: "Vista predefinita del grafo",
    graphStartDesc: "La vista mostrata all'apertura della dashboard.",
    startAll: "Panoramica", startLast: "Ultima pagina modificata",
    saved: "Modifiche salvate.",
    checkUpdates: "Verifica aggiornamenti",
    updTitle: "Aggiornamenti",
    updHelp: "Recall verifica una volta al giorno se è disponibile una nuova versione. Con gli aggiornamenti automatici la scarica, poi ti chiede quando riavviare.",
    updModes: { auto: "Automatici", notify: "Solo notifica", off: "Disattivati" },
    updLatest: "Hai già l'ultima versione.",
    askUpdate: function (v) { return "Aggiornare Recall alla " + v + "?"; },
    askUpdateText: "Recall si riavvierà e questa pagina si ricaricherà da sola. La tua memoria non cambia.",
    askRestart: function (v) { return "Riavviare Recall per passare alla " + v + "?"; },
    askRestartText: "L'aggiornamento è già stato scaricato. Questa pagina si ricaricherà da sola.",
    askThen: "Al termine Recall si riavvierà.",
    askReload: "Questa pagina si ricaricherà da sola.",
    askFrom: "Attuale", askTo: "Nuova",
    updNews: "Novità",
    updApply: "Aggiorna e riavvia",
    updChecking: "Verifica in corso...",
    ok: "OK",
    applyTo: function (v) { return "Aggiorna alla " + v; },
    later: "Più tardi",
    restart: "Riavvia ora",
    restartTo: "Riavvia per aggiornare",
    updDone: function (v) { return "Recall aggiornato alla " + v + ". Riavvia le app collegate."; },
    noRestart: "Il riavvio richiede più tempo del previsto. Se Recall non si è aperto in un'altra pagina, riaprilo.",
    updDownloading: function (v) { return "Download di Recall " + v + " in corso..."; },
    updVerifying: "Verifica del file in corso...",
    updRestarting: "Riavvio in corso...",
    updFailed: function (v) { return "Aggiornamento non riuscito. Recall è ancora alla versione " + v + "."; },
    updUndone: function (v, now) { return "La versione " + v + " non si è avviata: stai ancora usando la " + now + "."; },
    updBroken: "Aggiornamento non riuscito: il file scaricato è danneggiato. Riprova.",
    updManual: function (v) { return "Recall " + v + " è disponibile. Scaricalo dalla pagina delle novità."; },
    updOffline: "Impossibile raggiungere il server. Controlla la connessione e riprova.",
    updLimited: "Il server riceve troppe richieste da questa rete. Riprova tra un'ora.",
    // What Recall answers in English when something goes wrong
    errors: {
      "Write the full path of a folder.": "Inserisci il percorso completo di una cartella.",
      "That folder already holds other files. Pick an empty folder, or the folder of a memory.": "Questa cartella contiene altri file. Scegli una cartella vuota o quella di una memoria.",
      "There is no memory to move yet.": "Non c'è ancora una memoria da spostare.",
      "That folder already holds a memory: Recall never mixes two of them.": "Questa cartella contiene già una memoria. Recall non unisce due memorie.",
      "There is no memory in that folder.": "In questa cartella non c'è nessuna memoria.",
      "The new folder cannot be inside the old one, or the other way round.": "La nuova cartella non può essere dentro quella attuale, né contenerla.",
      "That folder holds hidden files or is in use. Pick a folder that does not exist yet.": "Questa cartella contiene file nascosti o è in uso. Scegli una cartella che non esiste ancora.",
      "The files in the memory keep changing. Close the programs that use them and try again.": "I file della memoria continuano a cambiare. Chiudi i programmi che li usano e riprova.",
      "There is not enough space on that disk. The memory stays where it was.": "Su quel disco non c'è abbastanza spazio. La memoria resta dov'era.",
      "Another program is using the files of the memory. Close it and try again.": "Un altro programma sta usando i file della memoria. Chiudilo e riprova.",
      "Recall is busy with other saves. Try again.": "Recall sta finendo altri salvataggi. Riprova.",
      "The memory is being moved to another folder. Try again in a few minutes.": "La memoria si sta spostando in un'altra cartella. Riprova tra qualche minuto.",
      "App not found on this computer.": "App non trovata su questo computer.",
      "Claude Code's claude command is not on this computer: copy the command instead.": "Il comando claude non è presente su questo computer. Copia il comando ed eseguilo nel terminale.",
      "The memory folder does not exist yet.": "La cartella della memoria non esiste ancora.",
      "Unknown page.": "Pagina non trovata.",
      "Nothing to restart.": "Nessun aggiornamento da completare. Ricarica la pagina.",
      "Nothing to undo on this page.": "Nessuna modifica da annullare in questa pagina.",
      "The page changed after that, so it cannot be undone.": "Impossibile annullare: la pagina è stata modificata nel frattempo.",
      "That problem is not on this page.": "Il problema non è più presente in questa pagina.",
      "Fix the page's header first: it is not valid.": "L'intestazione della pagina non è valida. Correggila prima di continuare.",
      "Could not update the page's header: edit its ok field by hand.": "Impossibile aggiornare l'intestazione della pagina. Modifica il campo ok a mano.",
      "Recall is in Claude Desktop as an extension. Remove it there first, in Settings, Extensions.": "Recall è installato in Claude Desktop come estensione. Rimuovilo prima da Impostazioni, Estensioni."
    }
  }
};

var fromHash = (location.hash.match(/t=([0-9a-f]+)/) || [])[1];
var token = fromHash || localStorage.getItem("recall-token") || "";
// Only a fresh token is taken out of the address: #settings must survive a reload
// Kept after the browser is closed: the address is the same every time, so a bookmark works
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

// Recall ended, with the button or by itself: the page says so, and starts again when Recall does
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
// Nothing to go back to under it
document.getElementById("closed").addEventListener("cancel", function (e) { e.preventDefault(); });
// Browsers let a second Esc through
document.getElementById("closed").addEventListener("close", function () { this.showModal(); });

function quit() {
  [].forEach.call(document.querySelectorAll(".quit"), function (b) { b.disabled = true; b.querySelector("span").textContent = L.quitting; });
  // It answers when what it was doing is done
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
    // One lost request is not the end: ask again before saying it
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

function welcome() {
  var found = S.claude.filter(function (a) { return a.cli; }).concat(S.apps).filter(function (a) { return a.installed; });
  var folder = el("input", { type: "text", value: S.kb, id: "folder", "aria-label": L.where, spellcheck: false });
  var lang = langSelect(S.lang, "lang");
  var switches = found.map(function (a) {
    var s = switcher(true, a.name, function (s, on) { s.setAttribute("aria-checked", on ? "true" : "false"); });
    s.dataset.id = a.id;
    return item(a.name, null, [s]);
  });
  var go = btn(L.start, null, true);
  go.addEventListener("click", function () {
    busy(go, true);
    api("POST", "/api/memory", { kb: folder.value, lang: lang.value, mode: "new" })
      .then(function () {
        var picked = found.filter(function (a, i) { return switches[i].querySelector(".switch").getAttribute("aria-checked") === "true"; });
        var names = [], failed = [];
        // One at a time, and one failure does not stop the others
        return picked.reduce(function (p, a) {
          return p.then(function () {
            return api("POST", "/api/apps", { id: a.id, connect: true }).then(function (r) {
              ((r[a.id] || "").indexOf("error") === 0 ? failed : names).push(a.name);
            }, function () { failed.push(a.name); });
          });
        }, Promise.resolve()).then(function () { toast(L.done(names, failed), failed.length > 0); });
      })
      .then(function () { return load(); })
      .catch(function (e) { busy(go, false); toast(e.message, true); });
  });
  var where = el("div", { className: "item stack" }, [
    el("div", { className: "info" }, [el("div", { className: "name", text: L.where }), el("div", { className: "desc", text: L.whereDesc })]),
    folder
  ]);
  return [
    el("h1", { text: L.welcome }),
    el("p", { className: "lead", text: L.welcomeLead }),
    where,
    item(L.lang, L.langDesc, [lang]),
    el("h2", { text: L.connectThese }),
    found.length ? el("p", { className: "desc", style: "margin:8px 0 0", text: L.connectDesc }) : null,
    found.length ? el("div", null, switches) : el("p", { className: "desc", text: L.noApps }),
    el("div", { className: "welcome-go" }, [go])
  ];
}

function memoryPage() {
  var info = el("div", null, [
    el("div", { className: "path", text: S.kb }),
    el("div", { className: "desc", text: L.pages(S.memory.pages) })
  ]);
  var panel = el("div", { className: "hidden" });
  var changeBtn = btn(L.change);
  changeBtn.addEventListener("click", function () {
    panel.textContent = "";
    panel.appendChild(changer(function () { panel.className = "hidden"; changeBtn.disabled = false; changeBtn.focus(); }));
    panel.className = "sub";
    changeBtn.disabled = true;
    var input = panel.querySelector("input");
    if (input) input.focus();
  });
  var openBtn = btn(L.open, function () { api("POST", "/api/open").catch(function (e) { toast(e.message, true); }); });
  var lang = langSelect(S.lang, "lang");
  lang.addEventListener("change", function () {
    api("POST", "/api/settings", { lang: lang.value })
      .then(function () { return load(); })
      .then(function () { toast(L.langSaved); })
      .catch(function (e) { toast(e.message, true); });
  });
  return [
    el("h1", { text: L.sections.memory }),
    el("p", { className: "lead", text: L.memoryLead }),
    item(L.folder, info, [openBtn, changeBtn]),
    panel,
    item(L.lang, L.langDesc, [lang])
  ];
}

// The memory is not where the settings say: a disk that is away, or a folder moved by hand
function lostMemory() { return S.configured && S.memory.folder !== "memory"; }

function lostPage() {
  var panel = el("div");
  function ask(want) {
    return function () {
      panel.textContent = "";
      panel.appendChild(changer(function () {}, want));
      panel.querySelector("input").focus();
    };
  }
  if (S.memory.folder === "denied") return [el("h1", { text: L.deniedTitle }), el("p", { className: "lead", style: "overflow-wrap:anywhere", text: L.deniedHow(S.kb) })];
  return [
    el("h1", { text: L.lostTitle }),
    el("p", { className: "lead", style: "overflow-wrap:anywhere", text: L.lostHow(S.kb) }),
    el("div", { className: "row-actions" }, [btn(L.lostFind, ask("find"), true), btn(L.lostNew, ask("new"))]),
    panel
  ];
}

// What the person has to do once, on top of the dashboard and of the settings
function notices() {
  function one(text, buttons) { return el("div", { className: "notice", role: "status" }, [el("p", { text: text }), el("div", { className: "row-actions" }, buttons)]); }
  function away(patch) {
    return function () { api("POST", "/api/settings", patch).then(load).catch(function (e) { toast(e.message, true); }); };
  }
  var open = S.claude.concat(S.apps).filter(function (a) { return a.connected; }).map(function (a) { return a.name; });
  return [
    S.restartApps && open.length ? one(L.restartNote(open), [btn(L.restartDone, away({ restartApps: false }))]) : null,
    S.oldFolder ? one(L.oldNote(S.oldFolder), [
      btn(L.openFolder, function () { api("POST", "/api/open", { old: true }).catch(function (e) { toast(e.message, true); }); }),
      btn(L.ignore, away({ oldKb: null }))
    ]) : null
  ].filter(Boolean);
}

// want: "find" or "new" when the memory is lost, and there is nothing to move
function changer(close, want) {
  var wrap = el("div");
  var label = want === "find" ? L.folder : L.newFolder;
  var input = el("input", { type: "text", id: "newfolder", value: want === "new" ? S.kb : "", "aria-label": label, spellcheck: false });
  var result = el("div");
  function apply(mode, button) {
    busy(button, true);
    api("POST", "/api/memory", { kb: input.value, lang: S.lang, mode: mode })
      .then(function (r) { O = null; toast(mode !== "move" ? L.switched : r.left ? L.movedLeft(r.left) : L.moved(r.moved)); return load(); })
      .catch(function (e) { busy(button, false); toast(e.message, true); });
  }
  function check() {
    result.textContent = "";
    api("GET", "/api/folder?path=" + encodeURIComponent(input.value)).then(function (r) {
      if (r.folder === "denied") { result.appendChild(el("p", { className: "note bad", text: L.deniedThere })); return; }
      if (r.folder === "other") { result.appendChild(el("p", { className: "note bad", text: L.otherThere })); return; }
      if (r.folder === "memory") {
        result.appendChild(el("p", { className: "note", text: L.memoryThere }));
        result.appendChild(el("div", { className: "welcome-go" }, [btn(L.useIt, function (e) { apply("find", e.currentTarget); }, true)]));
        return;
      }
      if (want === "find") { result.appendChild(el("p", { className: "note bad", text: L.noneThere })); return; }
      if (want) { result.appendChild(el("div", { className: "welcome-go" }, [btn(L.startNew, function (e) { apply("new", e.currentTarget); }, true)])); return; }
      var move = el("input", { type: "radio", name: "mode", value: "move", checked: true });
      var fresh = el("input", { type: "radio", name: "mode", value: "new" });
      result.appendChild(el("p", { className: "desc", text: L.emptyThere }));
      result.appendChild(el("label", { className: "radio" }, [move, el("span", null, [L.moveHere, el("small", { text: L.moveHereDesc })])]));
      result.appendChild(el("label", { className: "radio" }, [fresh, el("span", null, [L.startNew, el("small", { text: L.startNewDesc })])]));
      result.appendChild(el("div", { className: "welcome-go" }, [btn(L.confirm, function (e) { apply(move.checked ? "move" : "new", e.currentTarget); }, true)]));
    }).catch(function (e) { toast(e.message, true); });
  }
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") check(); if (e.key === "Escape") { wrap.remove(); close(); } });
  wrap.appendChild(el("div", { className: "item stack" }, [
    el("div", { className: "info" }, [el("div", { className: "name", text: label }), el("div", { className: "desc", text: L.newFolderDesc })]),
    input,
    el("div", { className: "row-actions" }, [btn(L.check, check), btn(L.cancel, function () { wrap.remove(); close(); })])
  ]));
  wrap.appendChild(result);
  return wrap;
}

function appRow(a) {
  if (!a.installed) return item(a.name, L.notFound, null, "off");
  var desc = el("div", { className: "desc", text: (a.connected ? L.connected : L.notConnected) + (a.id === "codex" ? ". " + L.codexNote : "") });
  var s = switcher(a.connected, a.name, function (s, on) {
    busy(s, true);
    api("POST", "/api/apps", { id: a.id, connect: on })
      .then(function (r) {
        var out = r[a.id] || "";
        if (out.indexOf("error") === 0) throw new Error(tr(out.slice(7)));
        toast(on ? L.connectedNow(a.name) : L.disconnectedNow(a.name));
        return load();
      })
      .catch(function (e) { busy(s, false); toast(e.message, true); });
  });
  return item(a.name, desc, [s]);
}

function appsPage() {
  var code = S.claude[0];
  return [
    el("h1", { text: L.sections.apps }),
    el("p", { className: "lead", text: L.appsLead }),
    // Without its command on this computer Claude Code cannot have a switch: the person runs the line
    code.cli ? appRow(code) : el("div", { className: "item stack" }, [
      el("div", { className: "info" }, [el("div", { className: "name", text: L.code }), el("div", { className: "desc", text: code.connected ? L.connected : L.codeDesc })]),
      el("code", { text: S.claudeCode }),
      el("div", { className: "row-actions" }, [copyButton(S.claudeCode)])
    ])
  ].concat(S.apps.map(appRow));
}

function devPage() {
  var last = el("p", { className: "desc", text: L.errNone });
  var copy = btn(L.copy);
  copy.disabled = true;
  api("GET", "/api/errors").then(function (r) {
    if (!r.count) return;
    last.replaceWith(el("code", { className: "was", text: r.text.trim().split("\\n").slice(-5).join("\\n") }));
    copy.replaceWith(copyButton(r.text));
  }).catch(function (e) { toast(e.message, true); });
  return [
    el("h1", { text: L.sections.dev }),
    el("p", { className: "lead", text: L.devLead }),
    el("div", { className: "item stack" }, [
      el("div", { className: "info" }, [el("div", { className: "name", text: L.address }), el("div", { className: "desc", text: L.addressDesc(S.http.url) })]),
      el("code", { text: S.http.command }),
      el("div", { className: "row-actions" }, [copyButton(S.http.command)])
    ]),
    el("div", { className: "item stack" }, [
      el("div", { className: "info" }, [el("div", { className: "name", text: L.settings }), el("div", { className: "desc", text: L.settingsDesc })]),
      el("code", { text: S.settingsFile })
    ]),
    el("div", { className: "item stack" }, [
      el("div", { className: "info" }, [el("div", { className: "name", text: L.errTitle }), el("div", { className: "desc", text: L.errDesc })]),
      last,
      el("div", { className: "row-actions" }, [copy])
    ])
  ];
}

function dashSettings() {
  var sel = el("select", { "aria-label": L.graphStart }, [
    el("option", { value: "all", text: L.startAll, selected: S.graphStart !== "last" }),
    el("option", { value: "last", text: L.startLast, selected: S.graphStart === "last" })
  ]);
  sel.addEventListener("change", function () {
    api("POST", "/api/settings", { graphStart: sel.value })
      .then(function () { S.graphStart = sel.value; toast(L.saved); })
      .catch(function (e) { toast(e.message, true); });
  });
  return [el("h1", { text: L.sections.dash }), item(L.graphStart, L.graphStartDesc, [sel])].concat(updSettings());
}

// ---------- themes ----------

// Automatic sets nothing on the page, so its colors follow the computer
function applyTheme(t) {
  if (t === "auto") document.documentElement.removeAttribute("data-look"); else document.documentElement.setAttribute("data-look", t);
  colors = {};
  redraw();
}

// A tiny graph in the theme's own colors
function sample(look) {
  return svg("svg", { "data-look": look, viewBox: "0 0 110 90", "aria-hidden": "true" }, [
    svg("path", { d: "M18 62H92M34 62C46 62 44 30 58 30H88", fill: "none", stroke: "var(--trunk)", "stroke-width": 2 }),
    svg("circle", { cx: 30, cy: 62, r: 6, fill: "var(--k-memory)" }), svg("circle", { cx: 60, cy: 30, r: 6, fill: "var(--k-journal)" }),
    svg("circle", { cx: 86, cy: 30, r: 5, fill: "var(--k-wiki)" }), svg("circle", { cx: 74, cy: 62, r: 6, fill: "var(--k-memory)" })
  ]);
}

function lookPage() {
  return [
    el("h1", { text: L.sections.look }),
    el("p", { className: "lead", text: L.themeLead }),
    el("div", { className: "themes", role: "radiogroup", "aria-label": L.sections.look }, Object.keys(L.themes).map(function (id) {
      var input = el("input", { type: "radio", name: "theme", value: id, checked: S.theme === id, on: { change: function () {
        var was = S.theme;
        S.theme = id;
        applyTheme(id);
        api("POST", "/api/settings", { theme: id }).then(function () { toast(L.saved); }).catch(function (e) { S.theme = was; render(); toast(e.message, true); });
      } } });
      return el("label", { className: "theme" }, [
        el("span", { className: "sample" }, id === "auto" ? [sample("light"), sample("dark")] : [sample(id)]),
        el("span", { className: "radio" }, [input, el("span", null, [L.themes[id][0], L.themes[id][1] ? el("small", { text: L.themes[id][1] }) : null])])
      ]);
    }))
  ];
}

// ---------- updates ----------
// The check and the download run in Recall, never in this page: it only asks Recall how it is going

var U = null;          // what /api/update returned; null where this Recall has no updater
var pollTimer = 0;
var restartWait = 0;
var lost = false;      // Recall did not answer after a restart
var checking = false;
var polling = false;
var lastU = "";
var note = null;       // an answer for the person, { text, bad, done, ok }; ok keeps it until they press OK
var noteTimer = 0;
var offered = false;   // the window is open: it asks, and nothing downloads or restarts until the person says so

// One request at a time; fast only while something is happening
function pollUpdate() {
  clearTimeout(pollTimer);
  if (polling || restartWait) return;
  polling = true;
  api("GET", "/api/update").then(showUpdate).catch(function () {}).then(function () {
    polling = false;
    if (restartWait) return;
    var busyNow = U && U.step !== "idle" && !(U.step === "ready" && U.postponed);
    pollTimer = setTimeout(pollUpdate, busyNow ? 1000 : 30000);
  });
}

function showUpdate(u) {
  // A tab that slept through the restart finds a new Recall behind it
  if (S && u.current !== S.version) return location.reload();
  var first = !U;
  U = u;
  // localStorage, not sessionStorage: shown in one tab only, not again in every new one
  if (first && u.updatedFrom && !localStorage.getItem("recall-updated-" + u.current)) {
    localStorage.setItem("recall-updated-" + u.current, "1");
    note = { text: L.updDone(u.current), done: true, ok: true };
  }
  if (first && u.undone && localStorage.getItem("recall-undone") !== u.undone) {
    localStorage.setItem("recall-undone", u.undone);
    note = { text: L.updUndone(u.undone, u.current), bad: true, ok: true };
  }
  // Rebuilding unchanged buttons every second would eat clicks and keyboard focus
  var key = JSON.stringify(u);
  if (key === lastU) return;
  lastU = key;
  renderUpd();
  if (u.step === "restarting") waitRestart();
}

// A newer version that this copy can install and has not installed yet
function installable() { return U && U.latest && U.canInstall && U.step === "idle"; }

// What to say about updates now: a line next to the version, and the window (ask) when a yes is needed.
// at is how far the window's line has gone, from the current version to the new one
function updView() {
  var step = U && U.step;
  if (lost) return { text: L.noRestart, bad: true };
  // Who said yes follows the steps in the window; the others, or an update that started itself, in the line
  var going = function (title, text, at) { return offered ? { ask: { title: title, text: text, at: at } } : { spin: true, text: title }; };
  if (restartWait || step === "restarting") return going(L.updRestarting, L.askReload, 100);
  if (step === "downloading") return going(L.updDownloading(U.latest), L.askThen, 50);
  if (step === "verifying") return going(L.updVerifying, L.askThen, 72);
  if (checking) return { spin: true, text: L.updChecking };
  if (note) return { text: note.text, bad: note.bad, done: note.done, news: note.news, buttons: note.ok ? [btn(L.ok, function () { note = null; renderUpd(); })] : [] };
  if (!U || !S.configured) return null;
  // These links only open the window: nothing downloads or restarts before the person confirms
  var ask = function () { offered = true; renderUpd(); };
  if (step === "ready") return { dot: true, buttons: [link(L.restartTo, ask)], ask: offered ? { title: L.askRestart(U.latest), text: L.askRestartText, at: 72, buttons: [btn(L.later, later), btn(L.restart, restartNow, true)] } : undefined };
  if (installable()) return { dot: true, news: true, buttons: [link(L.applyTo(U.latest), ask)], ask: offered ? { title: L.askUpdate(U.latest), text: L.askUpdateText, at: 17, news: true, buttons: [btn(L.later, later), btn(L.updApply, applyNow, true)] } : undefined };
  return { news: true, buttons: [link(L.checkUpdates, checkNow)] };
}

function later() {
  offered = false;
  renderUpd();
  if (U.step === "ready") api("POST", "/api/update/later").catch(function (e) { toast(e.message, true); });
}

function newsLink() { return el("a", { className: "linkish", href: U.page, target: "_blank", rel: "noopener", text: L.updNews }); }

// Returns true when it has just closed. Texts and line change in place; the buttons only with the question
var askShown = "";
function renderAsk(a) {
  var d = document.getElementById("upd-ask"), was = d.open;
  if (!a) { askShown = ""; if (was) d.close(); return was; }
  if (askShown === a.title) return false;
  askShown = a.title;
  document.getElementById("ask-title").textContent = a.title;
  document.getElementById("ask-text").textContent = a.text;
  d.querySelector(".gone").style.strokeDashoffset = 100 - a.at;
  d.querySelector(".to").classList.toggle("on", a.at === 100);
  var t = d.querySelectorAll("text");
  [S.version, L.askFrom, U.latest, L.askTo].forEach(function (x, i) { t[i].textContent = x; });
  var acts = document.getElementById("ask-acts");
  acts.textContent = "";
  acts.className = a.buttons ? "acts" : "acts hidden";
  if (a.news && U.page) acts.appendChild(newsLink());
  (a.buttons || []).forEach(function (b) { acts.appendChild(b); });
  if (!was) d.showModal();
  (acts.querySelector(".primary") || d).focus();
  return false;
}
// Esc: the same as Later. During the update it only hides the window, and the line goes on telling the steps
document.getElementById("upd-ask").addEventListener("close", function () { if (offered) later(); });

function link(text, onClick) { return el("button", { type: "button", className: "linkish", text: text, on: { click: onClick } }); }

// One line next to the version number, the same on every page
function renderUpd() {
  if (!S) return;
  var box = document.getElementById("upd"), had = box.contains(document.activeElement);
  var v = updView() || {}, buttons = v.buttons || [];
  document.getElementById(document.getElementById("shell").classList.contains("hidden") ? "ver" : "version").after(box);
  box.textContent = "";
  box.className = v.text ? "full" + (v.bad ? " bad" : "") : buttons.length ? "" : "hidden";
  if (v.dot) box.appendChild(el("span", { className: "dot" }));
  if (v.spin || v.done) box.appendChild(svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", "class": v.spin ? "spin" : "" }, [svg("path", { d: v.spin ? "M12 3a9 9 0 1 0 9 9" : "M5 12.5l4.5 4.5L19 7.5" })]));
  if (v.text) box.appendChild(el("span", { className: "say", text: v.text }));
  if (!v.text) buttons.forEach(function (b) { box.appendChild(b); });
  if (v.news && U.latest && U.page) box.appendChild(newsLink());
  if (v.text) buttons.forEach(function (b) { box.appendChild(b); });
  // The button just pressed is gone: keep the keyboard here
  if (renderAsk(v.ask) || (had && !v.ask)) (box.querySelector("button") || box).focus();
}

function checkNow() {
  checking = true;
  clearTimeout(noteTimer);
  note = null;
  renderUpd();
  // The answer often comes at once: without the wait the text would only flash
  Promise.all([api("POST", "/api/update/check"), new Promise(function (done) { setTimeout(done, 700); })]).then(function (r) {
    var u = r[0];
    checking = false;
    offered = !!u.latest && u.canInstall;
    lastU = "";
    showUpdate(u);
    if (!u.latest) tell(L.updLatest);
    else if (!u.canInstall) { tell(L.updManual(u.latest)); note.news = true; renderUpd(); }
  }).catch(function (e) { checking = false; tell(e.code === "limited" ? L.updLimited : L.updOffline, true); });
}

// Pressed by the person, so one yes is enough: download, check, restart
function applyNow() {
  U.step = "downloading";
  localStorage.removeItem("recall-undone");
  renderUpd();
  api("POST", "/api/update/apply", { wait: false }).then(showUpdate, function (e) {
    // The connection drops when Recall restarts: that is the good case
    if (e.closed) return waitRestart();
    offered = false;
    tell(e.code === "broken" ? L.updBroken : L.updFailed(S.version), true);
    pollUpdate();
  });
  // Show the steps while the download runs
  setTimeout(pollUpdate, 300);
}

function restartNow() {
  api("POST", "/api/update/restart").then(showUpdate, function (e) {
    if (e.closed) return waitRestart();
    toast(e.message, true);
  });
}

// An answer about updates, for a few seconds
function tell(text, bad) {
  note = { text: text, bad: bad, done: !bad };
  clearTimeout(noteTimer);
  noteTimer = setTimeout(function () { note = null; renderUpd(); }, Math.max(bad ? 9000 : 5000, text.length * 60));
  renderUpd();
}

// Recall comes back on the same address: with the new version or, if that did not start, with this one
function waitRestart() {
  if (restartWait) return;
  clearTimeout(pollTimer);
  var since = Date.now();
  restartWait = setInterval(function () {
    // Longer than a start that fails and is undone
    if (Date.now() - since > 75000) {
      clearInterval(restartWait);
      lost = true;
      offered = false;
      renderUpd();
      return;
    }
    // The one that is leaving says "restarting" until its end
    api("GET", "/api/update").then(function (u) {
      if (u.step !== "restarting") { clearInterval(restartWait); location.reload(); }
    }).catch(function () {});
  }, 1000);
  renderUpd();
}

function updSettings() {
  var sel = el("select", { "aria-label": L.updTitle }, ["auto", "notify", "off"].map(function (m) {
    return el("option", { value: m, text: L.updModes[m], selected: (S.updates || "auto") === m });
  }));
  sel.addEventListener("change", function () {
    api("POST", "/api/settings", { updates: sel.value })
      .then(function () { S.updates = sel.value; toast(L.saved); })
      .catch(function (e) { toast(e.message, true); });
  });
  // An install that failed by itself says nothing at the top, so it shows here
  var failed = !U || U.step !== "idle" ? "" : U.error ? " " + (U.error.code === "broken" ? L.updBroken : L.updFailed(U.current)) : U.undone ? " " + L.updUndone(U.undone, U.current) : "";
  return [item(L.updTitle, L.updHelp + failed, [sel])];
}

var PAGES = { memory: memoryPage, dash: dashSettings, look: lookPage, apps: appsPage, dev: devPage };

// Settings and welcome share the window laid out like a settings page
function renderShell() {
  var nav = document.getElementById("nav");
  var app = document.getElementById("app");
  var back = document.getElementById("back");
  document.getElementById("version").textContent = L.version(S.version);
  nav.textContent = "";
  app.textContent = "";
  if (!S.configured || lostMemory()) {
    nav.className = "hidden";
    back.className = "back hidden";
    (S.configured ? lostPage() : welcome()).forEach(function (n) { if (n) app.appendChild(n); });
    return;
  }
  nav.className = "";
  back.className = "back";
  document.getElementById("back-label").textContent = L.toSettings;
  ["title", "aria-label"].forEach(function (a) { back.setAttribute(a, L.toDash); });
  back.onclick = function () { location.hash = ""; };
  Object.keys(PAGES).forEach(function (id) {
    var b = el("button", { type: "button", text: L.sections[id] });
    if (id === section) b.setAttribute("aria-current", "page");
    b.addEventListener("click", function () { section = id; renderShell(); app.querySelector("h1").focus(); });
    nav.appendChild(b);
  });
  notices().concat(PAGES[section]()).forEach(function (n) { if (n) app.appendChild(n); });
  var h = app.querySelector("h1");
  if (h) h.tabIndex = -1;
}

// One address per view: #settings, or the dashboard. The welcome shows until a memory is set up
function render() {
  L = T[S.lang] || T.en;
  document.documentElement.lang = S.lang;
  applyTheme(S.theme);
  quitLabels();
  var dash = S.configured && !lostMemory() && location.hash !== "#settings";
  document.getElementById("dash").className = dash ? "" : "hidden";
  document.getElementById("shell").className = dash ? "shell hidden" : "shell";
  if (!dash) shownMode = null;
  if (dash) renderDash(); else renderShell();
  renderUpd();
}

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
var H = null;          // what /api/history returned; null after a reload, until the timeline asks again
var picked = [];       // the entries open in the right column, with the mark they come from and its title
var pickedMark = null;
var pickedTitle = "";
var opener = null;     // what had focus before the panel opened
var nodes = {};        // id to the node object force-graph moves around
var known = {};        // titles of pages the graph leaves out (index, log), learnt from the panel
var listBack = null;    // the list a page was opened from, for Back when the trail is empty
var allTopics = false; // the topics list is open past the first five
var trail = [];        // pages opened before this one in the panel, for Back
var hidden = { journal: true }; // kinds the legend hides; the journal starts hidden, one lone point per day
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
  return api("GET", "/api/overview").then(function (o) {
    O = o;
    H = null;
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
  if (!O) { loadOverview().then(renderDash).catch(function (e) { toast(e.message, true); }); return; }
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
  // Claude first: shown only, its settings stay its own
  var apps = S.claude.concat(S.apps).filter(function (a) { return a.installed; });
  if (apps.length) {
    c.appendChild(el("h2", { text: L.appsUsing }));
    apps.forEach(function (a) {
      c.appendChild(el("div", { className: "app" + (a.connected ? "" : " off") }, [el("span", { className: "dot" + (a.connected ? "" : " off") }), el("span", { text: a.connected ? a.name : L.notLinked(a.name) })]));
    });
  }
}

// Which list the right column shows, marked in the left one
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
  // What needs fixing comes first; with nothing to fix, the quiet line goes below the changes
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

// The text a page had before a save that met somebody else's change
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
  // The list has its own sections, all always there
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

// The page the graph closes in on, if any. A page outside the graph (index, log) leaves it whole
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

// New data restarts the graph's physics at full force: without a pin every click on the legend would
// move all the points and turn them for seconds. The points already placed stay, only new ones find
// their place; when most are new they all settle together. Freed when the graph is still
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
  if (O.nodes.length < 3) {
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
    // Back from the list or the settings: the view may still be zoomed on a fragment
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

// tallest: as it is for today, with the help, so the timeline leaves enough room for it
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
    var mid = t.split(" ")[0] + " \u2026" + t.slice(i);
    return mid.length <= 34 ? mid : "\u2026" + t.slice(i + 1, i + 30);
  }
  return t.slice(0, 21).trim() + "\u2026";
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
  // Pages with no links would drift to the edges: a pull to the middle keeps them in view, stronger
  // for them than for linked pages, which their links already hold
  var pulled = [];
  function gravity(alpha) { pulled.forEach(function (n) { var k = (n.links ? 0.02 : 0.08) * alpha; n.vx -= n.x * k; n.vy -= n.y * k; }); }
  gravity.initialize = function (list) { pulled = list; };
  G.d3Force("gravity", gravity);
  // Unlinked pages push each other less, so they gather near the rest instead of a wide ring
  G.d3Force("charge").strength(function (n) { return n.links ? -90 : -30; });
  if (still) G.warmupTicks(200).cooldownTicks(0);
  // A new window size refits once it settles, so the view never stays cut off
  var settle = null;
  new ResizeObserver(function () {
    if (!G || !box.clientWidth || (box.clientWidth === G.width() && box.clientHeight === G.height())) return;
    G.width(box.clientWidth).height(box.clientHeight);
    clearTimeout(settle);
    // force-graph sleeps once still: without the nudge the canvas keeps the old picture
    settle = setTimeout(function () { fit(mode === "overview" ? sel : null); redraw(); }, 200);
  }).observe(box);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { colors = {}; redraw(); });
  box.addEventListener("pointerleave", function () { if (hover) { hover = null; redraw(); } });
  // Double click on empty space fits the view
  box.addEventListener("dblclick", function () { if (!hover) fit(null); });
}

// force-graph repaints on its own while things move; after a state change it needs a nudge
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

// ---------- timeline ----------
// The line in the middle is what holds, one point per day with something saved. Above it leave the things
// still open, up to today or back to the line once decided or done; below it the choices that were
// dropped, on the day they were

function entryId(e) { return e.path + "|" + e.date + "|" + e.text; }
function topicName(id) { var t = O.topics.filter(function (x) { return x.name === id; })[0]; return id ? (t ? t.title : id) : L.kinds.memory; }
function dayName(d) { return new Date(d + "T12:00:00").toLocaleDateString(S.lang, { day: "numeric", month: "short", year: d.slice(0, 4) === localDay(0).slice(0, 4) ? undefined : "numeric" }); }
function longDay(d) { return new Date(d + "T12:00:00").toLocaleDateString(S.lang, { weekday: "long", day: "numeric", month: "long", year: d.slice(0, 4) === localDay(0).slice(0, 4) ? undefined : "numeric" }); }

// Was the entry true at the end of that day?
function holdsOn(e, day) { return e.date <= day && (!e.how || (e.end || e.date) > day); }

// Where everything goes, in pixels; no page in here, so the tests can run it. Entries come oldest first
function timeLayout(list, today, width, height) {
  var LEFT = 64, RIGHT = Math.min(370, Math.max(180, width * .34)), STEP = 52, UP = 25, DOWN = 46, label = Math.min(290, RIGHT - 44);
  // Only days when something happened, as far apart as possible: empty weeks would take most of the room
  var dates = [today];
  list.forEach(function (e) { [e.date, e.end].forEach(function (d) { if (d && dates.indexOf(d) < 0) dates.push(d); }); });
  dates.sort();
  var n = dates.length - 1, step = n ? Math.max(STEP, (width - LEFT - RIGHT) / n) : 0, most = Math.max(3, Math.floor((height - 100) * .4 / DOWN));
  // From today back. Dropped choices close in time go one under the other; when they would get too deep
  // the older days move further left, where the rows start again from the top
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
  // Newest nearest to the line and each older one outside those it overlaps, so a branch on its way out
  // never runs through the text of another. The ones that come back stay low, under the open ones
  function pack(all) {
    var rows = 0, done = [];
    all.sort(function (a, b) { return !!a.open - !!b.open || b.x - a.x; }).forEach(function (b) {
      b.row = 0;
      var near = done.filter(function (o) { return o.x <= b.end + 10 && b.x <= o.end + 10; });
      // One that comes back has no text to protect: the lowest free row will do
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

// The day closest to a point of the dates, which are not all as far apart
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
  // What comes after the day of the cursor fades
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
    // Past the point of that day and the choices dropped on it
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

// A mark in short, next to it
function showTip(g, title, items) {
  var tip = document.getElementById("tip"), stage = document.getElementById("stage"), most = items.length > 1 ? 80 : 220;
  tip.textContent = "";
  tip.appendChild(el("b", { text: title }));
  items.slice(0, 4).forEach(function (e) { tip.appendChild(el("p", { text: e.text.length > most ? e.text.slice(0, most).trim() + "\\u2026" : e.text })); });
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
    // Opening it counts as a change of size too, and drawing again would cut the lines while they grow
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
document.getElementById("near").addEventListener("change", function (e) { near = e.target.checked; renderGraph(); });
document.getElementById("graph").addEventListener("blur", redraw);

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
    if (!q) return close();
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

[].forEach.call(document.querySelectorAll(".quit"), function (b) { b.addEventListener("click", quit); });
[].forEach.call(document.querySelectorAll(".to-settings"), function (b) { b.addEventListener("click", function () { location.hash = "settings"; }); });
window.addEventListener("hashchange", function () { if (S) render(); });
// Back on the window: read the memory again, an AI may have saved something meanwhile
window.addEventListener("focus", function () {
  if (closedTimer) return comeBack();
  if (!S || !S.configured) return;
  var was = lostMemory();
  if (location.hash === "#settings" && !was) return;
  api("GET", "/api/state").then(function (s) {
    S = s;
    // Drawn again only when it is found or lost: the person may be pasting its folder right now
    if (was !== lostMemory()) { O = null; render(); }
    else if (!was) return loadOverview().then(renderDash);
  }).catch(function () {});
});

function load() {
  return api("GET", "/api/state").then(function (s) {
    var was = S && S.configured;
    S = s;
    // Just set up from the welcome: straight into the dashboard
    if (S.configured && !was) O = null;
    render();
    if (!U && !pollTimer) pollUpdate();
  });
}

load().catch(function (e) {
  document.getElementById("shell").className = "shell";
  var app = document.getElementById("app");
  app.textContent = "";
  app.appendChild(el("p", { className: "note bad", text: e.message }));
});
</script>
</body>
</html>
`;
