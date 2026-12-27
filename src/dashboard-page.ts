// The dashboard page, one self-contained HTML file: no build step, no outside requests. Texts in
// every language Recall knows; the page picks the one saved in the settings. The token arrives in
// the address after #, so it never reaches a server log. Three views in one page: the dashboard
// (graph or timeline in the middle, numbers left, activity right), the settings (laid out like Obsidian's) and
// the welcome on first start. force-graph is inlined, so the page works offline
import { FORCE_GRAPH } from "./vendor/force-graph.js";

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
  .brand { padding:0 10px 18px; }
  .brand b { display:block; font-size:17px; font-weight:650; }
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
  /* Dashboard view */
  #dash { display:flex; flex-direction:column; height:100%; }
  #dash > header { display:flex; align-items:center; gap:16px; height:48px; padding:0 16px; border-bottom:1px solid var(--line); flex:none; }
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
  .brand #upd { flex-wrap:wrap; margin-top:10px; }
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
  #downbar { background:var(--bad); color:var(--bg); position:fixed; top:8px; left:50%; transform:translateX(-50%); z-index:31; max-width:calc(100% - 32px); padding:8px 16px; border-radius:8px; box-shadow:var(--shadow); font-size:14px; }
  .cols { flex:1; display:grid; grid-template-columns:236px minmax(0,1fr) 300px; min-height:0; }
  .col { background:var(--side); padding:16px 14px; overflow:auto; font-size:14px; }
  .col.left { border-right:1px solid var(--line); }
  .col.right { border-left:1px solid var(--line); }
  .col.left { display:flex; flex-direction:column; padding:0; }
  #left { flex:1; min-height:0; overflow:auto; padding:16px 14px; }
  .foot { display:flex; align-items:center; gap:10px; flex:none; margin:6px; padding:9px 8px; font:inherit; font-size:14px; text-align:left; color:var(--ink); background:none; border:0; border-radius:6px; cursor:pointer; }
  .foot:hover { background:var(--hover); }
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
  .time svg { display:block; }
  .time text { fill:var(--ink); font-size:13px; paint-order:stroke; stroke:var(--bg); stroke-width:5px; stroke-linejoin:round; }
  .time .count { stroke:none; font-family:var(--num); font-size:12px; font-weight:600; text-anchor:middle; fill:var(--bg); }
  .time .count.open { fill:var(--ink); }
  .time .branch { fill:none; stroke:var(--trunk); stroke-width:2; }
  .time .cut { stroke-dasharray:4 4; }
  .axis { position:sticky; top:0; height:22px; z-index:1; background:var(--bg); color:var(--soft); font-family:var(--num); font-size:12px; line-height:20px; font-variant-numeric:tabular-nums; }
  .axis span { position:absolute; transform:translateX(-50%); white-space:nowrap; }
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
  /* Retro: the graph and the timeline sit in an old monitor, the rest stays plain to read */
  [data-look=retro] .cols { background:var(--side); }
  [data-look=retro] .col { border-color:transparent; }
  [data-look=retro] .stage { margin:12px 0; border:9px solid #0b0703; border-radius:30px; outline:1px solid var(--line); background:var(--bg); box-shadow:inset 0 0 70px rgba(255,150,50,.13); }
  [data-look=retro] .stage::after { content:""; position:absolute; inset:0; z-index:1; pointer-events:none; background:repeating-linear-gradient(0deg, rgba(0,0,0,.2) 0 1px, transparent 1px 3px); }
  [data-look=retro] .top, [data-look=retro] .bottom, [data-look=retro] .fit { z-index:2; }
  [data-look=retro] .top { left:22px; right:22px; top:12px; }
  [data-look=retro] .bottom { left:22px; bottom:18px; }
  [data-look=retro] .fit { right:22px; bottom:18px; }
  [data-look=retro] .time { bottom:64px; }
  [data-look=retro] :is(.btn, .modes, .search input) { border-radius:12px; }
  [data-look=retro] #upd-ask { border:8px solid #0b0703; border-radius:28px; outline:1px solid var(--line); background:repeating-linear-gradient(0deg, rgba(0,0,0,.2) 0 1px, transparent 1px 3px) var(--bg); box-shadow:inset 0 0 70px rgba(255,150,50,.16), 0 14px 40px rgba(0,0,0,.6); }
  [data-look=retro] #upd-ask::backdrop { background:rgba(8,4,0,.66); }
  [data-look=retro] #upd-ask :is(h3, text) { font-family:var(--num); }
  [data-look=retro] #upd-ask h3 { color:var(--trunk); }
  @media (max-width: 900px) {
    .cols { display:flex; flex-direction:column; overflow:auto; }
    .stage { flex:none; height:62vh; }
    .col.right { order:2; border:0; border-top:1px solid var(--line); overflow:visible; }
    .col.left { order:3; border:0; border-top:1px solid var(--line); overflow:visible; }
    .foot { display:none; }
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
    .brand, .back:not(.hidden) ~ .brand { padding:8px 6px 10px; display:flex; flex-wrap:wrap; gap:4px 10px; align-items:baseline; }
    .brand #upd { margin-top:0; }
    nav { display:flex; gap:4px; overflow-x:auto; }
    nav button { width:auto; white-space:nowrap; }
    main { padding:24px 18px 48px; }
    .item { flex-wrap:wrap; gap:12px; }
    .item .ctl { width:100%; }
    .item:has(.switch) { flex-wrap:nowrap; }
    .item:has(.switch) .ctl { width:auto; }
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
    <b>Recall</b>
    <span class="ver" id="ver"></span>
    <div id="upd" class="hidden" role="status" tabindex="-1"></div>
    <div class="search"><input type="text" id="search" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="results"><div class="results hidden" id="results" role="listbox"></div></div>
    <button type="button" class="btn gear to-settings"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M10.1 5.0L10.4 2.5L13.6 2.5L13.9 5.0L15.6 5.8L17.6 4.2L19.8 6.4L18.2 8.4L19.0 10.1L21.5 10.4L21.5 13.6L19.0 13.9L18.2 15.6L19.8 17.6L17.6 19.8L15.6 18.2L13.9 19.0L13.6 21.5L10.4 21.5L10.1 19.0L8.4 18.2L6.4 19.8L4.2 17.6L5.8 15.6L5.0 13.9L2.5 13.6L2.5 10.4L5.0 10.1L5.8 8.4L4.2 6.4L6.4 4.2L8.4 5.8Z"/><circle cx="12" cy="12" r="3.1"/></svg></button>
  </header>
  <div class="cols">
    <div class="col left">
      <div id="left"></div>
      <button type="button" class="foot to-settings"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M10.1 5.0L10.4 2.5L13.6 2.5L13.9 5.0L15.6 5.8L17.6 4.2L19.8 6.4L18.2 8.4L19.0 10.1L21.5 10.4L21.5 13.6L19.0 13.9L18.2 15.6L19.8 17.6L17.6 19.8L15.6 18.2L13.9 19.0L13.6 21.5L10.4 21.5L10.1 19.0L8.4 18.2L6.4 19.8L4.2 17.6L5.8 15.6L5.0 13.9L2.5 13.6L2.5 10.4L5.0 10.1L5.8 8.4L4.2 6.4L6.4 4.2L8.4 5.8Z"/><circle cx="12" cy="12" r="3.1"/></svg><span id="settings-label"></span></button>
    </div>
    <div class="stage" id="stage">
      <div id="graph" tabindex="0" role="application"></div>
      <div class="time hidden" id="time" role="group"></div>
      <div class="list hidden" id="list"></div>
      <div class="empty hidden" id="empty"></div>
      <div class="top"><div class="caption" id="caption"></div><div class="legend" id="legend"></div></div>
      <div class="bottom">
        <div class="modes" id="modes"></div>
        <label class="near hidden" id="near-label"><input type="checkbox" id="near"><span id="near-text"></span></label>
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
    <div class="brand"><b>Recall</b><span id="version"></span></div>
    <nav id="nav" aria-label="Sections"></nav>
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
<div id="downbar" class="hidden" role="alert"></div>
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
    noMemory: "There is no memory here yet. Recall will create it the next time it starts.",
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
    moved: function (n) { return "Memory moved (" + (n === 1 ? "1 file" : n + " files") + "). Restart your connected apps."; },
    switched: "Folder changed. Restart your connected apps.",
    langSaved: "Language changed.",
    appsLead: "Connected apps can read and update your memory. After a change, restart the app: close it completely, including its icon near the clock, then open it again.",
    connected: "Connected",
    notConnected: "Not connected",
    notFound: "Not installed",
    connectedNow: function (n) { return n + " connected. Restart it to apply the change."; },
    disconnectedNow: function (n) { return n + " disconnected. Restart it to apply the change."; },
    code: "Claude Code",
    codeDesc: "Run this command once in the terminal.",
    copy: "Copy",
    copied: "Copied",
    devLead: "Information for connecting other tools and for troubleshooting.",
    address: "MCP address",
    addressDesc: "Available to apps that connect to a URL, while Recall is open.",
    settings: "Settings file",
    settingsDesc: "Contains Recall's settings, shared by all connected apps.",
    expired: "Your session has expired. Open Recall again to continue.",
    closed: "Recall is not running. Open it again, then reload this page.",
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
    timeHelp: "The thick line is your general memory, the branches are topics. A cross marks a choice that no longer applies. Click a mark to read it.",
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
      retro: ["Retro", "Amber colors, with the graph and the timeline on an old monitor"],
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
    noMemory: "Qui non c'è ancora una memoria. Recall la creerà al prossimo avvio.",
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
    moved: function (n) { return "Memoria spostata (" + n + " file). Riavvia le app collegate."; },
    switched: "Cartella cambiata. Riavvia le app collegate.",
    langSaved: "Lingua modificata.",
    appsLead: "Le app collegate possono leggere e aggiornare la tua memoria. Dopo una modifica riavvia l'app: chiudila del tutto, anche dall'icona vicino all'orologio, e riaprila.",
    connected: "Collegata",
    notConnected: "Non collegata",
    notFound: "Non installata",
    connectedNow: function (n) { return n + " collegata. Riavviala per applicare la modifica."; },
    disconnectedNow: function (n) { return n + " scollegata. Riavviala per applicare la modifica."; },
    code: "Claude Code",
    codeDesc: "Esegui questo comando una sola volta nel terminale.",
    copy: "Copia",
    copied: "Copiato",
    devLead: "Informazioni per collegare altri strumenti e risolvere i problemi.",
    address: "Indirizzo MCP",
    addressDesc: "Disponibile per le app che si collegano tramite URL, mentre Recall è aperto.",
    settings: "File delle impostazioni",
    settingsDesc: "Contiene le impostazioni di Recall, condivise da tutte le app collegate.",
    expired: "Sessione scaduta. Riapri Recall per continuare.",
    closed: "Recall non è in esecuzione. Riaprilo e ricarica la pagina.",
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
    timeHelp: "La linea spessa è la memoria generale, i rami sono gli argomenti. La X indica una scelta non più valida. Fai clic su un punto per leggerlo.",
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
      retro: ["Retro", "Colori ambra, con il grafo e la timeline su un vecchio monitor"],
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
var token = fromHash || sessionStorage.getItem("recall-token") || "";
// Only a fresh token is taken out of the address: #settings must survive a reload
if (fromHash) { sessionStorage.setItem("recall-token", token); history.replaceState(null, "", location.pathname); }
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

// A fixed bar while Recall cannot be reached, gone at the first answer; not during an update's restart
function down(on) {
  document.getElementById("downbar").textContent = L.closed;
  document.getElementById("downbar").className = on && !restartWait ? "" : "hidden";
}

function tr(message) { return (L.errors && L.errors[message]) || message; }

function api(method, path, data) {
  return fetch(path, {
    method: method,
    headers: { "content-type": "application/json", "x-recall-token": token },
    body: data ? JSON.stringify(data) : undefined
  }).then(function (r) {
    down(false);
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
    down(true);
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
  var hasMemory = S.memory.folder === "memory";
  var info = el("div", null, [
    el("div", { className: "path", text: S.kb }),
    el("div", { className: "desc", text: hasMemory ? L.pages(S.memory.pages) : L.noMemory })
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
  if (!hasMemory) openBtn.disabled = true;
  var lang = langSelect(S.lang, "lang");
  lang.addEventListener("change", function () {
    api("POST", "/api/memory", { kb: S.kb, lang: lang.value })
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

function changer(close) {
  var wrap = el("div");
  var input = el("input", { type: "text", id: "newfolder", value: "", "aria-label": L.newFolder, spellcheck: false });
  var result = el("div");
  function apply(mode, button) {
    busy(button, true);
    api("POST", "/api/memory", { kb: input.value, lang: S.lang, mode: mode })
      .then(function (r) { toast(mode === "move" ? L.moved(r.moved) : L.switched); return load(); })
      .catch(function (e) { busy(button, false); toast(e.message, true); });
  }
  function check() {
    result.textContent = "";
    api("GET", "/api/folder?path=" + encodeURIComponent(input.value)).then(function (r) {
      if (r.folder === "other") { result.appendChild(el("p", { className: "note bad", text: L.otherThere })); return; }
      if (r.folder === "memory") {
        result.appendChild(el("p", { className: "note", text: L.memoryThere }));
        result.appendChild(el("div", { className: "welcome-go" }, [btn(L.useIt, function (e) { apply("new", e.currentTarget); }, true)]));
        return;
      }
      var hasMemory = S.memory.folder === "memory";
      var move = el("input", { type: "radio", name: "mode", value: "move", checked: hasMemory, disabled: !hasMemory });
      var fresh = el("input", { type: "radio", name: "mode", value: "new", checked: !hasMemory });
      result.appendChild(el("p", { className: "desc", text: L.emptyThere }));
      result.appendChild(el("label", { className: "radio" }, [move, el("span", null, [L.moveHere, el("small", { text: L.moveHereDesc })])]));
      result.appendChild(el("label", { className: "radio" }, [fresh, el("span", null, [L.startNew, el("small", { text: L.startNewDesc })])]));
      result.appendChild(el("div", { className: "welcome-go" }, [btn(L.confirm, function (e) { apply(move.checked ? "move" : "new", e.currentTarget); }, true)]));
    }).catch(function (e) { toast(e.message, true); });
  }
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") check(); if (e.key === "Escape") { wrap.remove(); close(); } });
  wrap.appendChild(el("div", { className: "item stack" }, [
    el("div", { className: "info" }, [el("div", { className: "name", text: L.newFolder }), el("div", { className: "desc", text: L.newFolderDesc })]),
    input,
    el("div", { className: "row-actions" }, [btn(L.check, check), btn(L.cancel, function () { wrap.remove(); close(); })])
  ]));
  wrap.appendChild(result);
  return wrap;
}

function appRow(a) {
  if (!a.installed) return item(a.name, L.notFound, null, "off");
  var desc = el("div", { className: "desc", text: a.connected ? L.connected : L.notConnected });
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
  return [
    el("h1", { text: L.sections.dev }),
    el("p", { className: "lead", text: L.devLead }),
    el("div", { className: "item stack" }, [
      el("div", { className: "info" }, [el("div", { className: "name", text: L.address }), el("div", { className: "desc", text: L.addressDesc })]),
      el("code", { text: S.mcpUrl }),
      el("div", { className: "row-actions" }, [copyButton(S.mcpUrl)])
    ]),
    el("div", { className: "item stack" }, [
      el("div", { className: "info" }, [el("div", { className: "name", text: L.settings }), el("div", { className: "desc", text: L.settingsDesc })]),
      el("code", { text: S.settingsFile })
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

// Recall comes back on the same address: reload once it answers with the new version
function waitRestart() {
  if (restartWait) return;
  clearTimeout(pollTimer);
  var since = Date.now();
  restartWait = setInterval(function () {
    if (Date.now() - since > 30000) {
      clearInterval(restartWait);
      lost = true;
      offered = false;
      renderUpd();
      return;
    }
    api("GET", "/api/state").then(function (s) {
      if (s.version !== S.version) { clearInterval(restartWait); location.reload(); }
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
  var failed = U && U.error && U.step === "idle" ? " " + (U.error.code === "broken" ? L.updBroken : L.updFailed(U.current)) : "";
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
  if (!S.configured) {
    nav.className = "hidden";
    back.className = "back hidden";
    welcome().forEach(function (n) { if (n) app.appendChild(n); });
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
  PAGES[section]().forEach(function (n) { if (n) app.appendChild(n); });
  var h = app.querySelector("h1");
  if (h) h.tabIndex = -1;
}

// One address per view: #settings, or the dashboard. The welcome shows until a memory is set up
function render() {
  L = T[S.lang] || T.en;
  document.documentElement.lang = S.lang;
  applyTheme(S.theme);
  var dash = S.configured && location.hash !== "#settings";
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
var picked = [];       // the entries of the mark open in the right column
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
  [].forEach.call(document.querySelectorAll("#time .ev"), function (g) { g.setAttribute("class", "ev" + (rightView === "time" && picked.indexOf(g.getAttribute("data-id")) >= 0 ? " on" : "")); });
}

var MAIN = ["secret", "broken-link", "orphan", "old-idea", "to-ingest", "stale"];

function renderRight() {
  if (rightView === "panel" && sel && nodes[sel]) return showPanel(sel, false);
  if (rightView.indexOf("care:") === 0) return showConcerned(rightView.slice(5), false);
  if (rightView.indexOf("list:") === 0) return showEntries(rightView.slice(5), false);
  if (rightView === "time") return showMoment(false);
  rightView = "activity";
  markLeft();
  var c = document.getElementById("right");
  c.textContent = "";
  // What needs fixing comes first; with nothing to fix, the quiet line goes below the changes
  var care = [];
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

function caption() {
  var s = mode === "overview" ? sel : null, all = O.nodes.length, q = document.getElementById("search").value.trim().toLowerCase();
  var n = mode === "list" ? O.nodes.filter(function (x) { return matches(x, q); }).length : visible().length;
  var c = document.getElementById("caption");
  if (mode === "timeline") {
    c.textContent = H ? L.entries(H.filter(function (e) { return !hidden[e.kind]; }).length) : L.loading;
    if (H && H.length) c.appendChild(el("span", { className: "help", text: L.timeHelp }));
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
// The thick line is the general memory and each topic is a branch that leaves it with its first entry.
// One mark per topic and day. An entry that no longer holds sits on a cut branch, from the day it was
// written to the day it ended; an idea that became a decision comes back to its branch

function entryId(e) { return e.path + "|" + e.date + "|" + e.text; }
function topicName(id) { var t = O.topics.filter(function (x) { return x.name === id; })[0]; return id ? (t ? t.title : id) : L.kinds.memory; }
function dayName(d) { return new Date(d + "T12:00:00").toLocaleDateString(S.lang, { day: "numeric", month: "short", year: d.slice(0, 4) === localDay(0).slice(0, 4) ? undefined : "numeric" }); }

// Where everything goes, in pixels; no page in here, so the tests can run it. Entries come oldest first,
// nameWidth gives the room a topic's name takes after its branch
function timeLayout(list, today, width, height, nameWidth) {
  var LEFT = 84, RIGHT = 60, TRACK = 26;
  function day(d) { return Date.parse(d + "T00:00:00Z") / 864e5; }
  var first = Math.min(day(list[0].date), day(today)), last = day(today);
  list.forEach(function (e) { last = Math.max(last, day(e.end || e.date)); });
  var span = Math.max(1, last - first);
  // shortcut: past about 3 years the days get closer than a mark is wide, add a period picker by then
  var step = Math.max((width - LEFT - RIGHT) / span, Math.min(26, 30000 / span));
  function X(d) { return LEFT + (day(d) - first) * step; }
  var trunk = { topic: "", marks: [], cuts: [] }, by = { "": trunk }, lanes = [];
  function put(groups, key, e) {
    var g = groups.filter(function (x) { return x.key === key; })[0];
    if (!g) groups.push(g = { key: key, x: X(e.date), items: [] });
    g.items.push(e);
    return g;
  }
  list.forEach(function (e) {
    var l = by[e.topic || ""];
    if (!l) lanes.push(l = by[e.topic] = { topic: e.topic, marks: [], cuts: [], x0: X(e.date) });
    if (!e.how || e.how === "done") { put(l.marks, e.date, e); l.x1 = X(e.date); return; }
    // Entries that ended the same way on the same day share one cut branch, from the oldest of them
    var g = put(l.cuts, e.how + (e.end || e.date), e);
    g.back = e.how === "decided";
    g.end = Math.max(g.end || 0, X(e.end || e.date), X(e.date) + (g.back ? 52 : 34));
    l.x1 = Math.max(l.x1 || 0, g.back ? g.end : X(e.date));
  });
  // Cut branches of one topic stack up when they overlap, three at most
  [trunk].concat(lanes).forEach(function (l) {
    var free = [];
    l.cuts.sort(function (a, b) { return a.x - b.x; }).forEach(function (c) {
      var t = 0;
      while (t < 2 && free[t] > c.x) t++;
      free[t] = c.end + 24;
      c.track = t + 1;
    });
    l.tracks = Math.min(3, free.length);
  });
  // Newest first, each topic just outside the newer ones it overlaps in time: so no branch crosses another
  // one on its way out, and topics from different periods share a row
  var rows = { "-1": [], "1": [] };
  function rowFor(l, dir) {
    var n = 0;
    rows[dir].forEach(function (row, i) { if (row.lanes.some(function (o) { return o.x0 - 60 < l.x1 + 30 + nameWidth(l.topic); })) n = i + 1; });
    return n;
  }
  lanes.reverse().sort(function (a, b) { return b.x0 - a.x0; });
  lanes.forEach(function (l) {
    l.dir = rowFor(l, -1) <= rowFor(l, 1) ? -1 : 1;
    var n = rowFor(l, l.dir), row = rows[l.dir][n] || (rows[l.dir][n] = { lanes: [], tracks: 0 });
    row.lanes.push(l);
    row.tracks = Math.max(row.tracks, l.tracks);
  });
  var every = rows[-1].concat(rows[1]), tracks = every.reduce(function (n, w) { return n + w.tracks; }, trunk.tracks);
  var gap = Math.max(54, Math.min(120, (height - 60 - tracks * TRACK) / (every.length + 1)));
  function stack(dir, at) {
    rows[dir].forEach(function (row) {
      at += gap;
      row.lanes.forEach(function (l) { l.y = dir * at; });
      at += row.tracks * TRACK;
    });
    return at;
  }
  var up = stack(-1, trunk.tracks * TRACK), below = stack(1, 0);
  var full = Math.max(height, up + below + 60), mid = up + 30 + (full - up - below - 60) / 2;
  trunk.dir = -1; trunk.y = 0; trunk.x0 = LEFT - 60; trunk.x1 = X(today);
  [trunk].concat(lanes).forEach(function (l) {
    l.y += mid;
    l.cuts.forEach(function (c) { c.y = l.y + l.dir * c.track * TRACK; });
  });
  var ticks = [], skip = Math.ceil(110 / step);
  for (var i = 0; i <= last - first; i += skip) ticks.push({ x: LEFT + i * step, date: new Date((first + i) * 864e5).toISOString().slice(0, 10) });
  return { width: Math.max(width, LEFT + (last - first) * step + RIGHT), height: full, mid: mid, trunk: trunk, lanes: lanes, ticks: ticks, start: LEFT - 60 };
}

// Each kind has its own shape too, not only a color
function shape(kind, x, y, r) {
  var c = "var(--k-" + { decision: "memory", idea: "journal", todo: "wiki", fact: "other" }[kind] + ")", p = { fill: kind === "idea" ? "var(--bg)" : c, stroke: c, "stroke-width": 2 };
  if (kind === "todo") return svg("rect", Object.assign(p, { x: x - r, y: y - r, width: 2 * r, height: 2 * r, rx: 2 }));
  if (kind === "fact") return svg("path", Object.assign(p, { d: "M" + x + " " + (y - r - 1) + "l" + (r + 1) + " " + (r + 1) + "l" + -(r + 1) + " " + (r + 1) + "l" + -(r + 1) + " " + -(r + 1) + "z" }));
  return svg("circle", Object.assign(p, { cx: x, cy: y, r: r }));
}

// One mark: its kind's shape, or the most common one with how many entries it holds
function eventMark(items, x, y, topic, cut) {
  var n = items.length, count = {}, kind = items[0].kind;
  items.forEach(function (e) { count[e.kind] = (count[e.kind] || 0) + 1; });
  Object.keys(count).forEach(function (k) { if (count[k] > count[kind]) kind = k; });
  var r = n > 1 ? 10 : 7, e = items[0], open = cut || kind === "idea";
  var text = e.text.length > 90 ? e.text.slice(0, 90).trim() + "\u2026" : e.text;
  var name = dayName(e.date) + ", " + topicName(topic) + ", " + (n > 1 ? L.entries(n) : L.entryKind[e.kind] + ": " + text.replace(/[.]$/, "")) + (cut ? ". " + L.ended[e.how](e.end && dayName(e.end)) : "");
  var m = shape(kind, x, y, r);
  if (cut) m.setAttribute("fill", "var(--bg)");
  var g = svg("g", { "class": "ev", role: "button", tabindex: -1, "aria-label": name, "data-id": entryId(e) }, [svg("title", {}, [name]), svg("circle", { "class": "halo", cx: x, cy: y, r: r + 5 }), m]);
  if (n > 1) g.append(svg("text", { "class": "count" + (open ? " open" : ""), x: x, y: y + 4.2 }, [String(n)]));
  else if (cut && e.how !== "decided") g.append(svg("path", { d: "M" + (x - 3) + " " + (y - 3) + "l6 6m0 -6l-6 6", stroke: m.getAttribute("stroke"), "stroke-width": 2 }));
  else if (e.how === "done") g.append(svg("path", { d: "M" + (x - 3.5) + " " + y + "l2.5 3l4.5 -5.5", fill: "none", stroke: "var(--bg)", "stroke-width": 2 }));
  g.at = x;
  g.addEventListener("click", function () { picked = items.map(entryId); reach(g); showMoment(true); });
  return g;
}

// Tab stops once on the timeline; the arrows move from mark to mark
function reach(g) {
  [].forEach.call(document.querySelectorAll("#time .ev"), function (x) { x.setAttribute("tabindex", x === g ? 0 : -1); });
}

var timeBack = 0;      // how far from today, the right end, the person scrolled
var timeTop = null;
function renderTime() {
  var box = document.getElementById("time");
  box.setAttribute("aria-label", L.timeLabel);
  if (!H) {
    caption();
    api("GET", "/api/history").then(function (h) { H = h; if (mode === "timeline") { renderModes(); renderGraph(); if (rightView === "time") showMoment(false); } }).catch(function (e) { toast(e.message, true); });
    return;
  }
  caption();
  var focus = box.contains(document.activeElement) && document.activeElement.getAttribute("data-id");
  box.textContent = "";
  var list = H.filter(function (e) { return !hidden[e.kind]; });
  if (!list.length) {
    var empty = document.getElementById("empty");
    empty.textContent = "";
    empty.appendChild(el("b", { text: L.noHistory }));
    empty.appendChild(el("span", { text: L.noHistoryHow }));
    empty.className = "empty";
    return;
  }
  // Below the caption, however many lines it takes
  var above = document.querySelector("#stage .top");
  box.style.top = above.offsetTop + above.offsetHeight + 10 + "px";
  function nameWidth(id) { return topicName(id).length * 7.5; }
  // clientWidth rounds up: half a pixel too much is enough for both scrollbars to flash
  var w = box.clientWidth - 1, h = box.clientHeight - 24, t = timeLayout(list, localDay(0), w, h, nameWidth);
  // A sideways scrollbar takes some height
  if (t.width > w) t = timeLayout(list, localDay(0), w, h - 12, nameWidth);
  var lines = svg("g"), marks = svg("g"), names = svg("g");
  t.ticks.forEach(function (k) { lines.append(svg("path", { d: "M" + k.x + " 0V" + t.height, stroke: "var(--line)", "stroke-dasharray": "2 6" })); });
  lines.append(svg("path", { "class": "branch", d: "M" + t.start + " " + t.mid + "H" + t.trunk.x1, "stroke-linecap": "round", style: "stroke-width:4" }));
  t.lanes.forEach(function (l) {
    lines.append(svg("path", { "class": "branch", d: "M" + (l.x0 - 60) + " " + t.mid + "C" + (l.x0 - 25) + " " + t.mid + " " + (l.x0 - 40) + " " + l.y + " " + l.x0 + " " + l.y + "H" + (l.x1 + 14) }));
  });
  [t.trunk].concat(t.lanes).forEach(function (l) {
    l.cuts.forEach(function (c) {
      // It always leaves from its own branch, on the day the entry was written
      lines.append(svg("path", { "class": "branch cut", "data-from": l.topic, d: "M" + c.x + " " + l.y + "C" + (c.x + 14) + " " + l.y + " " + (c.x + 6) + " " + c.y + " " + (c.x + 26) + " " + c.y + "H" + (c.back ? c.end - 26 + "C" + (c.end - 6) + " " + c.y + " " + (c.end - 14) + " " + l.y + " " + c.end + " " + l.y : c.end) }));
      marks.append(eventMark(c.items, c.back ? c.x + 26 : c.end, c.y, l.topic, true));
    });
    l.marks.forEach(function (m) { marks.append(eventMark(m.items, m.x, l.y, l.topic, false)); });
  });
  t.lanes.forEach(function (l) {
    var text = topicName(l.topic), room = l.x1 + 30 + nameWidth(l.topic) < t.width;
    names.append(svg("text", room ? { x: l.x1 + 22, y: l.y + 4.5 } : { x: t.width - 14, y: l.y + (l.dir < 0 ? 30 : -20), "text-anchor": "end" }, [text]));
  });
  names.append(svg("text", { x: t.start, y: t.mid + 24 }, [L.kinds.memory]), svg("text", { x: t.trunk.x1, y: t.mid + 28, "text-anchor": "middle", style: "fill:var(--soft)" }, [L.today]));
  var axis = el("div", { className: "axis", style: "width:" + t.width + "px" }, t.ticks.map(function (k) { return el("span", { style: "left:" + k.x + "px", text: dayName(k.date) }); }));
  box.appendChild(axis);
  box.appendChild(svg("svg", { width: t.width, height: t.height }, [lines, names, marks]));
  box.scrollTop = timeTop === null ? t.mid - h / 2 : timeTop;
  box.scrollLeft = t.width - box.clientWidth - timeBack;
  var all = [].slice.call(box.querySelectorAll(".ev")).sort(function (a, b) { return a.at - b.at; });
  var again = all.filter(function (g) { return g.getAttribute("data-id") === (focus || picked[0]); })[0];
  if (all.length) reach(again || all[all.length - 1]);
  if (focus && again) again.focus({ preventScroll: true });
  markLeft();
}

// What happened on one mark: each entry, how it ended and what came before
function showMoment(move) {
  if (!H) return;
  if (sel) select(null);
  var items = H.filter(function (e) { return picked.indexOf(entryId(e)) >= 0; });
  rightView = items.length ? "time" : "activity";
  if (!items.length) return renderRight();
  markLeft();
  var c = document.getElementById("right");
  if (c.contains(document.activeElement)) move = true;
  c.textContent = "";
  c.removeAttribute("aria-busy");
  var title = el("h3", { text: topicName(items[0].topic), tabIndex: -1 }), paths = [];
  c.appendChild(el("div", { className: "panel-head" }, [title, btn(L.close, closeMoment)]));
  c.appendChild(el("ul", { className: "entries" }, items.map(function (e) {
    if (paths.indexOf(e.path) < 0) paths.push(e.path);
    var was = H.filter(function (o) { return o.path === e.path && o.by === e.text && o.end === e.date; })[0];
    return el("li", {}, [
      el("span", { className: "when", text: L.entryKind[e.kind] + ", " + dayName(e.date) }), e.text,
      e.how ? el("div", { className: "note", text: L.ended[e.how](e.end && dayName(e.end)) + (e.by ? " " + L.replacedBy + e.by : "") }) : null,
      was ? el("div", { className: "note", text: L.before + was.text }) : null
    ]);
  })));
  c.appendChild(el("h2", { text: L.num.pages }));
  c.appendChild(el("div", { className: "links" }, paths.map(function (p) { return el("button", { type: "button", className: "linkish", text: nameOf(p), on: { click: function () { select(p, false, "time"); } } }); })));
  c.scrollTop = 0;
  if (move) title.focus();
}

function closeMoment() {
  rightView = "activity";
  renderRight();
  var g = document.querySelector("#time .ev[tabindex='0']");
  if (g) g.focus();
}

document.getElementById("time").addEventListener("keydown", function (e) {
  var g = e.target.closest(".ev"), by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!g) return;
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); g.dispatchEvent(new MouseEvent("click")); }
  if (!by) return;
  e.preventDefault();
  var all = [].slice.call(this.querySelectorAll(".ev")).sort(function (a, b) { return a.at - b.at; }), next = all[all.indexOf(g) + by];
  if (next) { reach(next); next.focus(); }
});
document.getElementById("time").addEventListener("scroll", function () {
  if (!this.clientWidth) return;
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
    if (mode !== "timeline" || !H || !document.getElementById("time").clientWidth) return;
    timeTop = null; // another height, so the thick line goes back to the middle
    renderTime();
  }, 100);
}).observe(document.getElementById("time"));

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

[].forEach.call(document.querySelectorAll(".to-settings"), function (b) { b.addEventListener("click", function () { location.hash = "settings"; }); });
window.addEventListener("hashchange", function () { if (S) render(); });
// Back on the window: read the memory again, an AI may have saved something meanwhile
window.addEventListener("focus", function () {
  if (!S || !S.configured || location.hash === "#settings") return;
  api("GET", "/api/state").then(function (s) { S = s; return loadOverview(); }).then(renderDash).catch(function () {});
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
