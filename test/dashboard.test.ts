import { execFile } from "node:child_process";
import { existsSync, promises as fs } from "node:fs";
import http, { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { buildSync } from "esbuild";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadSettings, saveSettings } from "../src/computer/settings.js";
import { previous } from "../src/computer/update.js";
import { withLock, withStartLock } from "../src/store/lock.js";
import { type Running, ping, quit, readRunning, start, startOrGoBack } from "../src/web/running.js";
import { serveDashboard } from "../src/web/serve.js";
import { fakeUser } from "./fake-user.js";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(what: () => unknown, ms = 10000) {
  for (const end = Date.now() + ms; !(await what()); await wait(30)) if (Date.now() > end) throw new Error(`Still waiting for ${what}`);
}

const dead = (pid: number) => { try { process.kill(pid, 0); return false; } catch { return true; } };
// Wait until the process has ended: on Windows it keeps in use the folder it runs in
async function stop() {
  const r = await readRunning();
  if (!r || r.pid === process.pid) return;
  await quit(r);
  await until(() => dead(r.pid));
}

let dir: string;
let home: string | undefined;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "recall-dash-"));
  home = process.env.RECALL_HOME;
  process.env.RECALL_HOME = path.join(dir, "home");
  await saveSettings({ kb: path.join(dir, "kb"), lang: "en", updates: "off" });
});
afterEach(async () => {
  await stop();
  process.env.RECALL_HOME = home;
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("the start lock", () => {
  it("lets one in at a time, and saves still work inside", async () => {
    const steps: string[] = [];
    const one = (n: string) => withStartLock(async () => {
      steps.push(`${n} in`);
      await withLock(() => wait(50));
      steps.push(`${n} out`);
    });
    await Promise.all([one("a"), one("b")]);
    expect([steps[0][0], steps[2][0]]).toEqual([steps[1][0], steps[3][0]]);
  });
});

// Stand-ins for the installed program: what matters is whether its dashboard answers
const works = (version: string) => `const fs = require("fs"), path = require("path"), home = process.env.RECALL_HOME;
fs.writeFileSync(path.join(home, "env.json"), JSON.stringify({ from: process.env.RECALL_UPDATED_FROM, undone: process.env.RECALL_UPDATE_UNDONE, cwd: process.cwd(), args: process.argv.slice(2) }));
const s = require("http").createServer((q, r) => {
  r.setHeader("connection", "close").end(JSON.stringify({ version: "${version}" }));
  if (q.method === "POST") s.close(() => process.exit());
}).listen(0, "127.0.0.1", () => fs.writeFileSync(path.join(home, "dashboard.json"), JSON.stringify({ port: s.address().port, token: "t", pid: process.pid })));`;
const DIES = "process.exit(1)";
const HANGS = "require('fs').writeFileSync(require('path').join(process.env.RECALL_HOME, 'pid'), String(process.pid)); setInterval(() => {}, 1000)";

describe("starting the dashboard", () => {
  let target: string;
  const launch = () => ({ command: process.execPath, args: [target] });
  const env = async () => JSON.parse(await fs.readFile(path.join(dir, "home", "env.json"), "utf8"));
  beforeEach(() => void (target = path.join(dir, "recall.cjs")));

  it("waits for its answer, and it does not hold the folder it was opened from", async () => {
    await fs.writeFile(target, works("1.0.0"));
    const r = (await start(launch()))!;
    expect(await ping(r)).toBe("1.0.0");
    expect((await env()).args).toEqual(["dashboard", "--foreground"]);
    expect(await fs.realpath((await env()).cwd)).toBe(await fs.realpath(os.homedir()));
    expect(await quit(r)).toBe(true);
    expect(await ping(r)).toBeNull();
  });

  it("gives up at once on a program that dies, and stops one that hangs", async () => {
    await fs.writeFile(target, DIES);
    const from = Date.now();
    expect(await start(launch())).toBeNull();
    expect(Date.now() - from).toBeLessThan(5000);
    await fs.writeFile(target, HANGS);
    expect(await start(launch(), {}, 1500)).toBeNull();
    const pid = Number(await fs.readFile(path.join(dir, "home", "pid"), "utf8"));
    await until(() => dead(pid));
  });

  it("an update that starts leaves nothing of the old version", async () => {
    await fs.writeFile(target, works("2.0.0"));
    await fs.writeFile(previous(target), works("1.0.0"));
    expect(await ping((await startOrGoBack(launch(), target, "2.0.0", { RECALL_UPDATED_FROM: "1.0.0" }))!)).toBe("2.0.0");
    expect(await env()).toMatchObject({ from: "1.0.0" });
    expect((await fs.readdir(dir)).sort()).toEqual(["home", "recall.cjs"]);
  });

  it("an update that does not start is undone, and the old version knows it", async () => {
    await fs.writeFile(target, DIES);
    await fs.writeFile(previous(target), works("1.0.0"));
    expect(await ping((await startOrGoBack(launch(), target, "2.0.0", { RECALL_UPDATED_FROM: "1.0.0" }))!)).toBe("1.0.0");
    const e = await env();
    expect(e.undone).toBe("2.0.0");
    expect(e.from).toBeUndefined();
    expect(await fs.readFile(target, "utf8")).toBe(works("1.0.0"));
    expect((await fs.readdir(dir)).sort()).toEqual(["home", "recall.cjs"]);
  });

  it("without an update there is no version to go back to", async () => {
    await fs.writeFile(target, DIES);
    expect(await startOrGoBack(launch(), target, "2.0.0")).toBeNull();
    expect(await fs.readFile(target, "utf8")).toBe(DIES);
  });

  it("a broken dashboard.json counts as none", async () => {
    const file = path.join(dir, "home", "dashboard.json");
    for (const bad of ["", "{", "null", '{"port":7437,"token":""}', '{"port":"x","token":"t"}']) {
      await fs.writeFile(file, bad);
      expect(await readRunning(), bad).toBeNull();
    }
  });
});

describe("the dashboard ends", () => {
  let server: http.Server | undefined;
  let ended = 0;
  const serve = async (tick = 30000) => {
    server = await serveDashboard({ launch: { command: "x", args: [] }, target: null, tick, exit: () => void ended++ });
    return (await readRunning())!;
  };
  const get = (r: Running, p: string) => fetch(`http://127.0.0.1:${r.port}${p}`, { headers: { "x-recall-token": r.token } });
  beforeEach(() => void (ended = 0));
  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
  });

  it("by itself when no page asks any more", async () => {
    const r = await serve(20);
    await until(() => ended);
    expect(await ping(r)).toBeNull();
  });

  it("not while a page asks", async () => {
    const r = await serve(60);
    for (let i = 0; i < 12; i++) {
      expect((await get(r, "/api/update")).status).toBe(200);
      await wait(100);
    }
    expect(ended).toBe(0);
    // Checking that the dashboard is running does not keep it open
    for (const end = Date.now() + 10000; !ended && Date.now() < end; await wait(20)) await ping(r);
    expect(ended).toBe(1);
  });

  it("when another one took its place", async () => {
    const r = await serve(20);
    const keep = setInterval(() => void get(r, "/api/update").catch(() => undefined), 20);
    try {
      await fs.writeFile(path.join(dir, "home", "dashboard.json"), JSON.stringify({ port: r.port + 1, token: "other", pid: 1 }));
      await until(() => ended);
    } finally {
      clearInterval(keep);
    }
  });

  it("when asked to quit, and the next one has the same address", async () => {
    const r = await serve();
    expect((await fetch(`http://127.0.0.1:${r.port}/api/quit`, { method: "POST" })).status).toBe(401);
    expect(await quit(r)).toBe(true);
    await until(() => ended);
    expect(await serve()).toMatchObject({ port: r.port, token: r.token });
  });

  it("remembers an update that was undone, and does not try it again by itself", async () => {
    process.env.RECALL_UPDATE_UNDONE = "9.9.9";
    try {
      const r = await serve();
      expect(await (await get(r, "/api/update")).json()).toMatchObject({ undone: "9.9.9" });
      expect((await loadSettings()).failedUpdate).toBe("9.9.9");
    } finally {
      delete process.env.RECALL_UPDATE_UNDONE;
    }
  });
});

describe("opening Recall", () => {
  let user: ReturnType<typeof fakeUser>;
  let program: string;
  let built: string;
  beforeAll(async () => {
    built = await fs.mkdtemp(path.join(os.tmpdir(), "recall-built-"));
    // The program finds itself one folder up, as in dist
    buildSync({ entryPoints: ["src/index.ts"], bundle: true, platform: "node", format: "esm", outfile: path.join(built, "index.js"), logLevel: "error", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
    await fs.mkdir(path.join(built, "bin"));
    await fs.copyFile(path.join(built, "index.js"), path.join(built, "bin", "open.js"));
    await fs.writeFile(path.join(built, "package.json"), '{"type":"module"}');
    program = path.join(built, "bin", "open.js");
  });
  afterAll(() => fs.rm(built, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  beforeEach(async () => {
    const recall = process.env.RECALL_HOME;
    user = fakeUser();
    process.env.RECALL_HOME = recall;
  });
  afterEach(async () => {
    await stop();
    user.leave();
  });
  const open = (...args: string[]) => promisify(execFile)(process.execPath, [program, "dashboard", "--no-browser", ...args]);

  it("twice in the same moment gives one dashboard, and quitting leaves none", async () => {
    // Any free port: the real Recall may be using the usual one
    await saveSettings({ port: 20000 + (process.pid % 20000) });
    const [a, b] = await Promise.all([open(), open()]);
    const address = /http:\/\/127\S+/;
    expect(address.exec(a.stdout)![0]).toBe(address.exec(b.stdout)![0]);
    const r = (await readRunning())!;
    expect(await ping(r)).toBeTruthy();
    expect(await quit(r)).toBe(true);
    await until(() => dead(r.pid));
  });

  it("the first time after 0.11.0 takes over its address and its settings", async () => {
    const free = createServer();
    await new Promise<void>((r) => free.listen(0, "127.0.0.1", r));
    const port = (free.address() as { port: number }).port;
    free.close();
    delete process.env.RECALL_HOME;
    try {
      const old = path.dirname(user.oldSettings);
      await fs.mkdir(old, { recursive: true });
      await fs.writeFile(user.oldSettings, JSON.stringify({ kb: path.join(dir, "kb"), lang: "en", updates: "off" }));
      await fs.writeFile(path.join(old, "dashboard.json"), JSON.stringify({ port, token: "t0" }));
      await open("--resume");
      const r = await fetch(`http://127.0.0.1:${port}/api/state`, { headers: { "x-recall-token": "t0" } });
      expect(await r.json()).toMatchObject({ settingsFile: user.newSettings, restartApps: true });
    } finally {
      await stop();
      process.env.RECALL_HOME = path.join(dir, "home");
    }
  });

  it("says what is wrong when it cannot start", async () => {
    await fs.writeFile(path.join(dir, "home", "settings.json"), "{ not json");
    const e = await open().then(() => null, (e: { code: number; stderr: string }) => e);
    expect(e?.code).toBe(1);
    expect(e?.stderr).toContain("is not valid JSON");
    const page = await fs.readFile(path.join(dir, "home", "problem.html"), "utf8");
    expect(page).toContain("is not valid JSON");
    expect(existsSync(path.join(dir, "home", "dashboard.json"))).toBe(false);
  });
});
