import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startHttp } from "../src/web/http.js";
import { installedExe, installedIsNewer, openBrowser } from "../src/computer/install.js";
import { trial } from "../src/web/trial.js";
import { FolderStore } from "../src/store/folder.js";
import { ICON } from "../src/icon.js";
import { addLauncher, desktopEntry } from "../src/computer/launcher.js";
import { saveSettings } from "../src/computer/settings.js";
import { UpdateError, Updater, UpdaterOptions, assetName, cleanOld, download, latestRelease, newer, previous, swapIn } from "../src/computer/update.js";

let dir: string;
let server: http.Server;
let base: string;
// What the fake GitHub serves: path -> body. Tests change it before each request
let files: Record<string, string>;
// Status codes other than 200, by path
let codes: Record<string, number>;
const hits: string[] = [];

const BYTES = "the new recall";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const NAME = assetName() ?? "recall-linux-x64";

// GitHub works out the digest of every file by itself
function release(version: string, assets: string[], digest: string | null = `sha256:${sha(BYTES)}`) {
  return JSON.stringify({
    tag_name: `v${version}`,
    html_url: `${base}/page/${version}`,
    assets: assets.map((n) => ({ name: n, browser_download_url: `${base}/dl/${n}`, digest })),
  });
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "recall-update-"));
  hits.length = 0;
  server = http.createServer((req, res) => {
    hits.push(req.url ?? "");
    const body = files[req.url ?? ""];
    if (body === undefined) return res.writeHead(404).end();
    res.writeHead(codes[req.url ?? ""] ?? 200).end(body);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  codes = {};
  files = {
    "/release": release("0.8.0", [NAME]),
    [`/dl/${NAME}`]: BYTES,
  };
});

afterEach(async () => {
  server.close();
  await fs.rm(dir, { recursive: true, force: true });
});

describe("update helpers", () => {
  it("newer compares numbers, not text", () => {
    expect(newer("0.10.0", "0.9.9")).toBe(true);
    expect(newer("v0.8.0", "0.8.0")).toBe(false);
    expect(newer("0.7.0", "0.8.0")).toBe(false);
  });

  it("assetName knows the three builds and nothing else", () => {
    expect(assetName("win32", "x64")).toBe("recall-windows-x64.exe");
    expect(assetName("darwin", "arm64")).toBe("recall-macos-arm64");
    expect(assetName("linux", "x64")).toBe("recall-linux-x64");
    expect(assetName("darwin", "x64")).toBeNull();
  });

  it("latestRelease reads version, page and this system's asset", async () => {
    const r = await latestRelease(`${base}/release`);
    expect(r.version).toBe("0.8.0");
    expect(r.page).toBe(`${base}/page/0.8.0`);
    expect(r.asset).toEqual({ url: `${base}/dl/${NAME}`, sha256: sha(BYTES) });
  });

  it("latestRelease without a digest has no asset: nothing to check the file against", async () => {
    for (const d of [null, "md5:abc", "sha256:short"]) {
      files["/release"] = release("0.8.0", [NAME], d);
      expect((await latestRelease(`${base}/release`)).asset).toBeNull();
    }
  });

  it("latestRelease takes files only from GitHub or the address it asked", async () => {
    const at = (url: string) => JSON.stringify({ tag_name: "v0.8.0", assets: [{ name: NAME, browser_download_url: url, digest: `sha256:${sha(BYTES)}` }] });
    for (const bad of ["https://evil.example/recall", `http://github.com/jreloaded/recall/releases/download/v0.8.0/${NAME}`]) {
      files["/release"] = at(bad);
      expect((await latestRelease(`${base}/release`)).asset).toBeNull();
    }
    const gh = `https://github.com/jreloaded/recall/releases/download/v0.8.0/${NAME}`;
    files["/release"] = at(gh);
    expect((await latestRelease(`${base}/release`)).asset).toEqual({ url: gh, sha256: sha(BYTES) });
  });

  it("a GitHub limit on requests is not reported as no connection", async () => {
    codes["/release"] = 403;
    await expect(latestRelease(`${base}/release`)).rejects.toMatchObject({ code: "limited" });
  });

  it("latestRelease offline throws offline", async () => {
    server.close();
    await expect(latestRelease(`${base}/release`)).rejects.toMatchObject({ code: "offline" });
  });

  it("download keeps a file that matches its checksum", async () => {
    const dest = path.join(dir, "recall.new");
    await download(`${base}/dl/${NAME}`, sha(BYTES), dest);
    expect(await fs.readFile(dest, "utf8")).toBe(BYTES);
  });

  it("download with a wrong checksum leaves no file", async () => {
    const dest = path.join(dir, "recall.new");
    const e = await download(`${base}/dl/${NAME}`, sha("something else"), dest).catch((x) => x);
    expect(e).toBeInstanceOf(UpdateError);
    expect(e.code).toBe("broken");
    await expect(fs.stat(dest)).rejects.toThrow();
  });

  it("swapIn works twice in a row", async () => {
    const target = path.join(dir, "recall.exe");
    await fs.writeFile(target, "v1");
    await fs.writeFile(target + ".new", "v2");
    await swapIn(target + ".new", target);
    await fs.writeFile(target + ".new", "v3");
    await swapIn(target + ".new", target);
    expect(await fs.readFile(target, "utf8")).toBe("v3");
    expect((await fs.readdir(dir)).filter((f) => f.endsWith(".old")).length).toBe(2);
    await cleanOld(dir);
    expect(await fs.readdir(dir)).toEqual(["recall.exe"]);
  });

  it("swapIn puts the old file back when the new one is missing", async () => {
    const target = path.join(dir, "recall.exe");
    await fs.writeFile(target, "v1");
    await expect(swapIn(path.join(dir, "missing"), target)).rejects.toThrow();
    expect(await fs.readFile(target, "utf8")).toBe("v1");
  });
});

describe("updater", () => {
  let restarts: number;
  let target: string;
  const make = (o: Partial<UpdaterOptions> = {}) =>
    new Updater({
      api: `${base}/release`,
      current: "0.7.0",
      target,
      mode: async () => "notify",
      restart: async () => void restarts++,
      idle: async () => {},
      run: async () => "0.8.0",
      ...o,
    });
  const downloads = () => hits.filter((h) => h === `/dl/${NAME}`).length;

  beforeEach(async () => {
    restarts = 0;
    target = path.join(dir, "recall.exe");
    await fs.writeFile(target, "v1");
  });

  it("check finds a newer version and nothing for the same one", async () => {
    const s = await make().check();
    expect(s.latest).toBe("0.8.0");
    expect(s.canInstall).toBe(true);
    expect((await make({ current: "0.8.0" }).check()).latest).toBeNull();
  });

  it("no asset means notice only", async () => {
    files["/release"] = release("0.8.0", []);
    const u = make();
    expect((await u.check()).canInstall).toBe(false);
    await expect(u.apply({ wait: false })).rejects.toMatchObject({ code: "failed" });
    expect((await make({ target: null }).check()).canInstall).toBe(false);
  });

  it("apply swaps the file and restarts at once when asked", async () => {
    const u = make();
    await u.check();
    const s = await u.apply({ wait: false });
    expect(await fs.readFile(target, "utf8")).toBe(BYTES);
    // Kept until the new one is up
    expect(await fs.readFile(previous(target), "utf8")).toBe("v1");
    expect(restarts).toBe(1);
    expect(s.step).toBe("restarting");
  });

  it("apply waits for the page when one is open", async () => {
    const u = make();
    await u.check();
    u.seen();
    expect((await u.apply({ wait: true })).step).toBe("ready");
    expect(restarts).toBe(0);
    await u.restartNow();
    expect(restarts).toBe(1);
  });

  it("a wrong version from the new file keeps the old one", async () => {
    const u = make({ run: async () => "0.7.0" });
    await u.check();
    await expect(u.apply({ wait: false })).rejects.toMatchObject({ code: "broken" });
    expect(await fs.readFile(target, "utf8")).toBe("v1");
    expect(await fs.readdir(dir)).toEqual(["recall.exe"]);
    expect(u.state().error?.code).toBe("broken");
    expect(u.state().step).toBe("idle");
  });

  it("a failed version is not retried by the timer", async () => {
    const u = make({ mode: async () => "auto", run: async () => null });
    await u.tick();
    await u.tick();
    expect(downloads()).toBe(1);
    expect(restarts).toBe(0);
  });

  it("a version that was undone waits for the person", async () => {
    const u = make({ mode: async () => "auto", failed: "0.8.0" });
    await u.tick();
    expect(downloads()).toBe(0);
    expect((await u.apply({ wait: false })).step).toBe("restarting");
  });

  it("apply runs once at a time", async () => {
    const u = make();
    await u.check();
    await Promise.all([u.apply({ wait: false }), u.apply({ wait: false })]);
    expect(restarts).toBe(1);
    expect(downloads()).toBe(1);
  });

  it("a check during an apply does not let a second apply start", async () => {
    const u = make();
    await u.check();
    const c = u.check();
    const a = u.apply({ wait: false });
    await c;
    const b = u.apply({ wait: false });
    await Promise.all([a, b]);
    expect(downloads()).toBe(1);
    expect(restarts).toBe(1);
  });

  it("two restarts at once restart once", async () => {
    const u = make({ idle: () => new Promise((r) => setTimeout(r, 50)) });
    await u.check();
    u.seen();
    await u.apply({ wait: true });
    await Promise.all([u.restartNow(), u.restartNow()]);
    expect(restarts).toBe(1);
  });

  it("an update error reaches the page with its kind", async () => {
    const u = make({ run: async () => "0.7.0" });
    await u.check();
    await saveSettings({ kb: path.join(dir, "kb"), lang: "en" });
    const s = await startHttp(new FolderStore(path.join(dir, "kb")), async () => ({ lang: "en" as const }), 0, { token: "t", launch: { command: "x", args: [] }, apps: [], updater: u });
    try {
      const r = await fetch(`http://127.0.0.1:${(s.address() as { port: number }).port}/api/update/apply`, { method: "POST", body: "{}", headers: { "content-type": "application/json", "x-recall-token": "t" } });
      expect(r.status).toBe(400);
      expect(await r.json()).toMatchObject({ code: "broken" });
    } finally {
      s.close();
    }
  });

  it("mode off never checks on its own", async () => {
    await make({ mode: async () => "off" }).tick();
    expect(hits).toEqual([]);
  });
});

describe("start", () => {
  const saved = { ...process.env };
  afterEach(() => {
    for (const k of ["RECALL_INSTALL_DIR", "RECALL_HOME", "RECALL_UPDATE_API"]) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("installedIsNewer only for a newer installed copy", async () => {
    process.env.RECALL_INSTALL_DIR = dir;
    expect(await installedIsNewer(async () => "99.0.0")).toBe(false); // nothing installed yet
    await fs.writeFile(installedExe(), "x");
    expect(await installedIsNewer(async () => "99.0.0")).toBe(true);
    expect(await installedIsNewer(async () => "0.0.1")).toBe(false);
    expect(await installedIsNewer(async () => null)).toBe(false);
  });
});

describe("launcher", () => {
  it("on Linux it adds Recall with its icon to the apps menu", async () => {
    const exe = path.join(dir, "recall");
    await addLauncher(exe, path.join(dir, "applications"), "linux");
    const icon = path.join(dir, "recall.svg");
    expect(await fs.readFile(path.join(dir, "applications", "recall.desktop"), "utf8")).toBe(desktopEntry(exe, icon));
    expect(await fs.readFile(icon, "utf8")).toBe(ICON);
  });

  it("the Linux entry survives odd characters in the path", () => {
    const line = (exe: string) => /^Exec=(.*)$/m.exec(desktopEntry(exe, "/i.svg"))![1];
    expect(line("/home/a b/recall")).toBe('"/home/a b/recall" dashboard');
    expect(line('/a"$5%/recall')).toBe('"/a\\\\"\\\\$5%%/recall" dashboard');
    expect(desktopEntry("/recall", "/i.svg")).toContain("Terminal=false");
  });

  // Not on Windows, which always finds its own command. If openBrowser does not handle the error, the
  // whole test run fails
  it.runIf(process.platform !== "win32")("a computer with nothing to open the browser does not stop Recall", async () => {
    const { PATH } = process.env;
    process.env.PATH = dir;
    openBrowser("http://127.0.0.1:1/");
    process.env.PATH = PATH;
    await new Promise((r) => setTimeout(r, 200));
  });

  it.runIf(process.platform === "win32")("on Windows it adds Recall to the Start menu, once", async () => {
    const exe = path.join(dir, "it's a bin à", "recall.exe");
    await fs.mkdir(path.dirname(exe));
    await fs.writeFile(exe, "");
    const apps = path.join(dir, "Programs");
    await addLauncher(exe, apps, "win32");
    const lnk = path.join(apps, "Recall.lnk");
    const read = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; $s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK); $s.TargetPath + '|' + $s.Arguments";
    const target = execFileSync("powershell", ["-NoProfile", "-Command", read], { encoding: "utf8", env: { ...process.env, LNK: lnk } }).trim();
    expect(path.relative(await fs.realpath(exe), await fs.realpath(target.split("|")[0]))).toBe("");
    expect(target.split("|")[1]).toBe("dashboard");
    // The person may have changed it
    await fs.writeFile(lnk, "mine");
    await addLauncher(exe, apps, "win32");
    expect(await fs.readFile(lnk, "utf8")).toBe("mine");
  });

  // Only a Mac has the tools that make the app
  it.runIf(process.platform === "darwin")("on macOS it makes Recall.app, native and with its icon", async () => {
    const exe = path.join(dir, "it's a bin", "recall");
    await fs.mkdir(path.dirname(exe));
    const png = await fs.readFile("assets/mac.png");
    await addLauncher(exe, path.join(dir, "Applications"), "darwin", () => png);
    const app = path.join(dir, "Applications", "Recall.app");
    // A native program inside: with only a script, a Mac may ask to install Rosetta
    const [program] = await fs.readdir(path.join(app, "Contents", "MacOS"));
    expect(execFileSync("lipo", ["-archs", path.join(app, "Contents", "MacOS", program)], { encoding: "utf8" })).toContain("arm64");
    // Where macOS keeps an icon set by hand
    expect((await fs.stat(path.join(app, "Icon\r"))).isFile()).toBe(true);
    // Made once: the next start leaves it alone
    const made = (await fs.stat(app)).birthtimeMs;
    await addLauncher(exe, path.join(dir, "Applications"), "darwin");
    expect((await fs.stat(app)).birthtimeMs).toBe(made);
    // Opened, it starts Recall with no Terminal: a stand-in writes down how it was called
    const said = path.join(dir, "said");
    await fs.writeFile(exe, `#!/bin/sh\necho "$@" > '${said}'\n`, { mode: 0o755 });
    execFileSync("open", ["-W", app]);
    expect((await fs.readFile(said, "utf8")).trim()).toBe("dashboard");
    // The app made by 0.12.0, which opened Terminal, is replaced
    await fs.rm(path.join(path.dirname(exe), "launcher.txt"));
    await addLauncher(exe, path.join(dir, "Applications"), "darwin", () => png);
    expect((await fs.stat(app)).birthtimeMs).not.toBe(made);
  }, 60000);
});

describe("the trial of a new version", () => {
  const leftovers = async () => (await fs.readdir(os.tmpdir())).filter((f) => f.startsWith("recall-trial-"));

  it("passes, and leaves nothing behind", async () => {
    const home = process.env.RECALL_HOME;
    const before = await leftovers();
    await trial();
    expect(await leftovers()).toEqual(before);
    expect(process.env.RECALL_HOME).toBe(home);
  });

  it("fails when a save or a read does not work", async () => {
    const before = await leftovers();
    class NoSave extends FolderStore {
      override save(): never {
        throw new Error("no saving");
      }
    }
    class NoRead extends FolderStore {
      override view(): never {
        throw new Error("no reading");
      }
    }
    await expect(trial((dir) => new NoSave(dir))).rejects.toThrow(/no saving/);
    await expect(trial((dir) => new NoRead(dir))).rejects.toThrow(/no reading/);
    expect(await leftovers()).toEqual(before);
  });
});
