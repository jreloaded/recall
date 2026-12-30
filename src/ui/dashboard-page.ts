// The dashboard page, one self-contained HTML text without outside requests, so it works offline.
// Its files are in page/: the dashboard (graph, timeline or list in the middle), the settings and the
// welcome of the first start are views of the same page. Texts are in every language Recall knows,
// and the page picks the one saved in the settings. The token arrives in the address after #, so it
// never reaches a server log
import { ICON, ICON_SMALL } from "../icon.js";
import { CSS, HTML, JS } from "./page.gen.js";
import { FORCE_GRAPH } from "./vendor/force-graph.js";

// The dark colors apply when the user picks the dark theme, and when the system is in dark mode.
// They are written once in style.css and copied here for the second case
const dark = /\[data-look=dark\] \{\n([\s\S]*?) {2}\}/.exec(CSS)![1];
const parts: Record<string, string> = {
  icon: encodeURIComponent(ICON_SMALL),
  logo: ICON.replace("<svg ", '<svg class="logo" aria-hidden="true" '),
  css: CSS.replace("      /* dashboard-page.ts copies the dark theme colors here */\n", () => dark),
  graph: FORCE_GRAPH.replace(/<\/script/gi, "<\\/script"),
  js: JS,
};

export const PAGE = HTML.replace(/\{\{(\w+)\}\}/g, (_, name) => parts[name]);
