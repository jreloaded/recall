// Puts the files of the dashboard page (src/ui/page) into src/ui/page.gen.ts, so they end up inside the
// single Recall executable. The result is not in git: build, build:exe and the tests create it again
import { readFileSync, writeFileSync } from "node:fs";

const ui = new URL("../src/ui/", import.meta.url);
const read = (name) => readFileSync(new URL(`page/${name}`, ui), "utf8");
// Joined into one script in this order. They share the same variables and functions
const JS = ["texts", "base", "welcome", "settings", "updates", "shell", "dashboard", "graph", "untangle", "motion", "timeline", "list", "keyboard", "search", "start"];

const parts = { HTML: read("index.html"), CSS: read("style.css"), JS: JS.map((n) => read(`${n}.js`)).join("\n") };
writeFileSync(new URL("page.gen.ts", ui), `// Made by scripts/build-page.mjs from src/ui/page\n${Object.entries(parts).map(([k, v]) => `export const ${k}: string = ${JSON.stringify(v)};\n`).join("")}`);
