// Turns the files of the dashboard page (src/ui/page) into src/ui/page.gen.ts, which is not in git:
// Recall is one file, so the page travels inside the program. build, build:exe and the tests run it first
import { readFileSync, writeFileSync } from "node:fs";

const ui = new URL("../src/ui/", import.meta.url);
const read = (name) => readFileSync(new URL(`page/${name}`, ui), "utf8");
// One script on the page: they share their names, and run in this order
const JS = ["texts", "base", "welcome", "settings", "updates", "shell", "dashboard", "graph", "timeline", "list", "keyboard", "search", "start"];

const parts = { HTML: read("index.html"), CSS: read("style.css"), JS: JS.map((n) => read(`${n}.js`)).join("\n") };
writeFileSync(new URL("page.gen.ts", ui), `// Made by scripts/build-page.mjs from src/ui/page\n${Object.entries(parts).map(([k, v]) => `export const ${k}: string = ${JSON.stringify(v)};\n`).join("")}`);
