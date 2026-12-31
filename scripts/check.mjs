// Runs on this computer almost the same checks as GitHub, to try a version before its tag: npm run check
// It tries only the system it runs on: for the others wait for GitHub
import { spawn } from "node:child_process";
import { chmodSync, copyFileSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

const BROWSER = "test/browser.test.ts";

// Runs a command and shows its output only if it fails
function run(name, file, args) {
  const start = Date.now();
  return new Promise((done) => {
    // With CI set, a browser that does not start is a failure instead of skipped tests
    const p = spawn(file, args, { env: { ...process.env, CI: "1" }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("error", (e) => (out += e));
    p.on("close", (code) => {
      const ok = code === 0;
      if (!ok) process.exitCode = 1;
      console.log(`${ok ? "ok    " : "FAILED"} ${name} (${Math.round((Date.now() - start) / 1000)} s)${ok ? "" : `\n${out}`}`);
      done(ok);
    });
  });
}
const node = (name, ...args) => run(name, process.execPath, args);
const test = (name, ...args) => node(name, "node_modules/vitest/vitest.mjs", "run", ...args);

async function check() {
  if (!(await node("page", "scripts/build-page.mjs")) || !(await node("types", "node_modules/typescript/bin/tsc"))) return;
  // The browser tests mostly wait, and take minutes one after the other: run them in four groups at the same time.
  // Vitest accepts the line where a test starts
  const lines = readFileSync(BROWSER, "utf8").split("\n").flatMap((l, i) => (/^ {2}it(\.\w+)?\(/.test(l) ? [`${BROWSER}:${i + 1}`] : []));
  await Promise.all([
    test("tests", "--exclude", BROWSER),
    ...[0, 1, 2, 3].map((g) => test(`browser tests, group ${g + 1} of 4`, ...lines.filter((_, i) => i % 4 === g))),
  ]);
  if (!(await node("single file", "scripts/build-exe.mjs"))) return;
  // With a name ending in .new, as during an update, it also tests itself on a fake memory
  const fresh = path.resolve("build/exe/recall.new");
  copyFileSync(process.platform === "win32" ? "build/exe/recall.exe" : "build/exe/recall", fresh);
  chmodSync(fresh, 0o755);
  await run("single file starts", fresh, ["--version"]);
  rmSync(fresh, { force: true });
}

await check();
console.log(process.exitCode ? "\nNot ready: something failed." : "\nAll good here. Push, and wait for GitHub to try the other systems before the tag.");
