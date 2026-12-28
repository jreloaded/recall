import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildSync } from "esbuild";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activeFolder, activeLang } from "../src/computer/active.js";
import { logError, readErrors } from "../src/computer/errors.js";
import { inspectFolder, moveMemory } from "../src/computer/relocate.js";
import { adoptSettings, loadSettings, saveSettings } from "../src/computer/settings.js";
import { setup } from "../src/computer/setup.js";
import { createServer } from "../src/mcp/server.js";
import { Kb } from "../src/memory/kb.js";
import { initIfEmpty } from "../src/memory/templates.js";
import { FolderStore } from "../src/store/folder.js";
import { inHome } from "../src/store/home.js";
import { openDashboard } from "../src/web/open.js";
import { fakeUser } from "./fake-user.js";
import { holdFile } from "./hold.js";

let user: ReturnType<typeof fakeUser>;
beforeEach(() => {
  user = fakeUser();
});
afterEach(() => user.leave());

const put = async (file: string, text: string) => {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, text);
};
const there = (file: string) => fs.access(file).then(() => true, () => false);
async function memory(name: string): Promise<string> {
  const dir = path.join(user.home, name);
  await fs.mkdir(dir, { recursive: true });
  await initIfEmpty(new Kb(new FolderStore(dir)), "en");
  return dir;
}
// An AI app with its own copy of Recall, open for as long as the test wants
async function app(kb?: string) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([createServer(new FolderStore(activeFolder(kb)), () => activeLang(), logError).connect(a), client.connect(b)]);
  return async (name: string, args: Record<string, unknown> = {}) => {
    const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: Array<{ text: string }> };
    return { error: !!r.isError, text: r.content[0].text };
  };
}
const idea = (text: string) => ({ kind: "idea", text });

describe("settings in ~/.recall", () => {
  it("reads the old settings until the new ones exist, without changing them", async () => {
    const old = '{ "kb": "/old", "lang": "it", "port": 9000 }';
    await put(user.oldSettings, old);
    expect(await loadSettings()).toEqual({ kb: "/old", lang: "it", port: 9000 });
    expect(await fs.readFile(user.oldSettings, "utf8")).toBe(old);
    expect(await there(user.newSettings)).toBe(false);
  });

  it("the dashboard and setup copy the old settings once and ask to restart the apps", async () => {
    await put(user.oldSettings, '{ "kb": "/old", "lang": "it" }');
    await adoptSettings();
    expect(await loadSettings()).toEqual({ kb: "/old", lang: "it", restartApps: true });
    await saveSettings({ restartApps: null });
    await adoptSettings();
    expect(await loadSettings()).toEqual({ kb: "/old", lang: "it" });
    expect(await there(user.oldSettings)).toBe(true);
  });

  it("a new user has nothing to adopt or restart", async () => {
    await adoptSettings();
    expect(await there(user.newSettings)).toBe(false);
    await setup({ kbFolder: "/a", lang: "en", apps: [] });
    expect(await loadSettings()).toEqual({ kb: "/a", lang: "en" });
    expect(await there(user.oldSettings)).toBe(false);
  });

  it("both files change together", async () => {
    await put(user.oldSettings, '{ "kb": "/old" }');
    await saveSettings({ kb: "/new" });
    for (const f of [user.oldSettings, user.newSettings]) expect(JSON.parse(await fs.readFile(f, "utf8")).kb).toBe("/new");
  });

  it("two changes at once are both kept", async () => {
    await Promise.all([saveSettings({ kb: "/a" }), saveSettings({ lang: "it" }), saveSettings({ port: 9000 })]);
    expect(await loadSettings()).toEqual({ kb: "/a", lang: "it", port: 9000 });
  });

  it("settings that cannot be read are an error, never an empty memory", async () => {
    let release = async () => {};
    if (process.platform === "win32") {
      await put(user.newSettings, '{ "kb": "/x" }');
      release = await holdFile(user.newSettings);
    } else await fs.mkdir(user.newSettings, { recursive: true });
    try {
      await expect(loadSettings()).rejects.toThrow(/cannot read .*settings\.json/);
      await expect(saveSettings({ lang: "it" })).rejects.toThrow(/cannot read/);
      expect((await (await app())("remember", idea("x"))).text).toMatch(/cannot read/);
    } finally {
      await release();
    }
  });
});

describe("the memory folder, found at every operation", () => {
  it("never creates a missing folder", async () => {
    const gone = path.join(user.home, "gone");
    await saveSettings({ kb: gone });
    for (const call of [await app(), await app(gone)]) {
      for (const [name, args] of [["orient", {}], ["remember", idea("x")], ["checkpoint", { summary: "x" }]] as const) {
        const r = await call(name, args);
        expect(r.error).toBe(true);
        expect(r.text).toContain(`The memory is not in ${gone}. Ask the user to open Recall`);
      }
    }
    expect(await there(gone)).toBe(false);
    // An empty folder is not a memory either: it may be a disk that is not there
    await fs.mkdir(gone);
    expect((await (await app())("remember", idea("x"))).error).toBe(true);
    expect(await fs.readdir(gone)).toEqual([]);
  });

  it("a folder that may not be read is not a missing memory", async () => {
    const dir = await memory("Closed");
    await saveSettings({ kb: dir });
    const deny = (on: boolean) => process.platform === "win32" ? promisify(execFile)("icacls", [dir, on ? "/deny" : "/remove:d", on ? "*S-1-1-0:(RD)" : "*S-1-1-0"]) : fs.chmod(dir, on ? 0 : 0o755);
    await deny(true);
    try {
      const r = await (await app())("orient");
      expect(r.error).toBe(true);
      expect(r.text).toContain("not allowed to read");
      expect(r.text).not.toContain("create");
      expect(await inspectFolder(dir)).toBe("denied");
    } finally {
      await deny(false);
    }
  });

  it("uses a default memory that is already there", async () => {
    const dir = await memory(path.join("Documents", "Recall"));
    expect((await (await app())("remember", idea("Found it"))).error).toBe(false);
    expect(await fs.readFile(path.join(dir, "memory", "ideas.md"), "utf8")).toContain("Found it");
  });

  it("an open app follows a folder changed from the dashboard", async () => {
    const [one, two] = [await memory("one"), await memory("two")];
    await saveSettings({ kb: one, lang: "en" });
    const call = await app();
    await call("remember", idea("In one"));
    await saveSettings({ kb: two, lang: "it" });
    await call("remember", idea("In due"));
    expect(await fs.readFile(path.join(one, "memory", "ideas.md"), "utf8")).not.toContain("In due");
    expect(await fs.readFile(path.join(two, "memory", "ideas.md"), "utf8")).toContain("In due");
    expect((await call("orient")).text).toContain("Italian");
  });

  it("the tools work without a network", async () => {
    await saveSettings({ kb: await memory("kb"), lang: "en" });
    const no = () => {
      throw new Error("no network");
    };
    vi.stubGlobal("fetch", no);
    const connect = vi.spyOn(net.Socket.prototype, "connect").mockImplementation(no);
    try {
      const call = await app();
      const calls: Array<[string, Record<string, unknown>]> = [
        ["orient", {}], ["remember", idea("Offline")], ["search", { query: "offline" }], ["read", { pages: ["ideas"] }],
        ["timeline", { from: "2026-01-01" }], ["checkpoint", { summary: "Offline" }], ["lint", {}],
        ["write", { path: "wiki/a/a.md", content: "---\ntype: topic\ntags: []\n---\n# A\n" }],
      ];
      for (const [name, args] of calls) expect((await call(name, args)).error, name).toBe(false);
    } finally {
      connect.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("the first dashboard after 0.11.0 takes over its address and its settings", async () => {
    const free = http.createServer();
    await new Promise<void>((r) => free.listen(0, "127.0.0.1", r));
    const port = (free.address() as { port: number }).port;
    free.close();
    await put(user.oldSettings, JSON.stringify({ kb: await memory("kb"), lang: "en", updates: "off" }));
    await put(path.join(path.dirname(user.oldSettings), "dashboard.json"), JSON.stringify({ port, token: "t0" }));
    const s = await openDashboard({ command: "x", args: [] }, false, true);
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/state`, { headers: { "x-recall-token": "t0" } });
      expect(r.status).toBe(200);
      expect(await r.json()).toMatchObject({ settingsFile: user.newSettings, restartApps: true });
    } finally {
      s?.close();
    }
  });
});

describe("errors.log", () => {
  const lines = async () => (await readErrors()).trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));

  it("an error leaves a line without private words", async () => {
    const dir = await memory("SEGRETO");
    await saveSettings({ kb: dir, lang: "en" });
    // A folder where a page should be: the read fails, with the path in the message
    await fs.rm(path.join(dir, "memory", "decisions.md"), { force: true });
    await fs.mkdir(path.join(dir, "memory", "decisions.md"), { recursive: true });
    const r = await (await app())("remember", { kind: "decision", text: "SEGRETO", confirmed_by_user: true });
    expect(r.error).toBe(true);
    const breaks = () => new TypeError("SEGRETO\n    at SEGRETO (C:/SEGRETO.ts:1:1)");
    await logError("save", breaks());
    const all = await lines();
    expect(all.length).toBe(2);
    expect(await readErrors()).not.toContain("SEGRETO");
    expect(Object.keys(all[0])).toEqual(["time", "version", "system", "op", "code", "at"]);
    expect(all[0]).toMatchObject({ op: "remember", code: expect.stringMatching(/^E[A-Z]+$/) });
    expect(all[1]).toMatchObject({ op: "save", code: "TypeError" });
    expect(all[1].at[0]).toBe("breaks");
    expect(all[1].at.length).toBeLessThanOrEqual(5);
    expect(JSON.stringify(all[1].at)).not.toMatch(/[\\/]/);
  });

  it("a normal refusal leaves nothing", async () => {
    await saveSettings({ kb: await memory("kb"), lang: "en" });
    const call = await app();
    expect((await call("write", { path: "raw/x.md", content: "x" })).error).toBe(true);
    await logError("dashboard", new Error("Unknown page."));
    expect(await readErrors()).toBe("");
  });

  it("the file stays small, and never breaks what it reports on", async () => {
    await fs.writeFile(inHome("errors.log"), `${JSON.stringify({ op: "old" })}\n`.repeat(20000));
    await logError("last", new TypeError("x"));
    expect((await fs.stat(inHome("errors.log"))).size).toBeLessThan(256 * 1024);
    const all = await lines();
    expect(all.at(-1).op).toBe("last");
    expect(all[0].op).toBe("old");
    await fs.rm(inHome("errors.log"));
    await fs.mkdir(inHome("errors.log"));
    await expect(logError("x", new TypeError("x"))).resolves.toBeUndefined();
    expect(await readErrors()).toBe("");
  });
});

describe("moving the memory", () => {
  const otherDisk = async () => { throw Object.assign(new Error("EXDEV"), { code: "EXDEV" }); };
  const names = async (dir: string) => (await fs.readdir(dir, { recursive: true, withFileTypes: true })).filter((e) => !e.isDirectory()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).replace(/\\/g, "/")).sort();
  const run = (...args: string[]) => promisify(execFile)(process.execPath, [path.join(user.home, "worker.cjs"), ...args]).then((r) => r.stdout);
  const bundle = () => buildSync({ entryPoints: ["test/worker.ts"], bundle: true, platform: "node", format: "cjs", outfile: path.join(user.home, "worker.cjs"), logLevel: "error" });
  let from: string;
  let to: string;
  beforeEach(async () => {
    from = await memory("one");
    to = path.join(user.home, "deep", "two");
    await put(path.join(from, ".git", "objects", "ab"), "git");
    await fs.chmod(path.join(from, ".git", "objects", "ab"), 0o444);
    await saveSettings({ kb: from, lang: "en" });
  });

  it.each([["same disk", undefined], ["other disk", otherDisk]])("an open app saves in the new folder right after a move, %s", async (_, rename) => {
    const call = await app();
    await call("remember", idea("Before"));
    const before = await names(from);
    const old = (await fs.stat(path.join(from, "index.md"))).mtimeMs;
    expect(await moveMemory(from, to, { rename })).toEqual({ files: before.length, left: [] });
    expect(await names(to)).toEqual(before);
    expect(Math.abs((await fs.stat(path.join(to, "index.md"))).mtimeMs - old)).toBeLessThan(5);
    expect(await there(from)).toBe(false);
    expect(await loadSettings()).toMatchObject({ kb: to, oldKb: from });
    expect((await call("remember", idea("After"))).error).toBe(false);
    expect(await fs.readFile(path.join(to, "memory", "ideas.md"), "utf8")).toMatch(/Before[\s\S]*After|After[\s\S]*Before/);
    expect(await there(from)).toBe(false);
    expect(await there(inHome("move.json"))).toBe(false);
    // And back, over the empty folder of before
    await fs.mkdir(from);
    await moveMemory(to, from, { rename });
    expect((await call("orient")).error).toBe(false);
  });

  it("a page changed during the copy is not lost", async () => {
    const index = path.join("index.md");
    const step = async (s: string) => {
      if (s === "copied") {
        await fs.writeFile(path.join(from, "new.md"), "during\n");
        await fs.rm(path.join(from, "log.md"));
      }
      if (s === "settings") await fs.writeFile(path.join(from, index), "late\n");
    };
    let once = false;
    const { left } = await moveMemory(from, to, { rename: otherDisk, step: async (s) => { if (s !== "copied" || !once) await step(s); if (s === "copied") once = true; } });
    expect(await fs.readFile(path.join(to, "new.md"), "utf8")).toBe("during\n");
    expect(await there(path.join(to, "log.md"))).toBe(false);
    expect(left).toEqual(["index.md"]);
    expect(await names(from)).toEqual(["index.md"]);
    expect(await fs.readFile(path.join(from, index), "utf8")).toBe("late\n");
  });

  it("gives up when a page never stops changing, and leaves the memory where it was", async () => {
    let n = 0;
    const step = async (s: string) => { if (s === "copied") await fs.writeFile(path.join(from, "new.md"), String(n++)); };
    await expect(moveMemory(from, to, { rename: otherDisk, step })).rejects.toThrow(/keep changing/);
    expect((await loadSettings()).kb).toBe(from);
    expect(await fs.readdir(path.dirname(to))).toEqual([]);
    expect((await (await app())("orient")).error).toBe(false);
  });

  it("never moves the memory into itself, not even through a link", async () => {
    const link = path.join(user.home, "link");
    await fs.symlink(from, link, "junction");
    const step = () => { throw new Error("went on"); };
    await expect(moveMemory(from, path.join(link, "in", "here"), { step })).rejects.toThrow(/cannot be inside/);
    if (process.platform !== "linux") await expect(moveMemory(from, path.join(from.toUpperCase(), "in"), { step })).rejects.toThrow(/cannot be inside/);
  });

  it("a move that got there says so, even if something failed on the way", async () => {
    const step = (s: string) => { if (s === "moved") throw Object.assign(new Error("full"), { code: "ENOSPC" }); };
    expect((await moveMemory(from, to, { step })).left).toEqual([]);
    expect((await loadSettings()).kb).toBe(to);
    expect(await inspectFolder(from)).toBe("missing");
  });

  it("a move that dies leaves one good memory", async () => {
    bundle();
    await (await app())("remember", idea("The file for ideas exists"));
    const all = await names(from);
    for (const copy of [[], ["copy"]]) {
      for (const step of copy.length ? ["ready", "copied", "checked", "moved", "settings"] : ["ready", "moved", "settings"]) {
        const where = `${step} ${copy}`;
        const dst = path.join(user.home, `to-${step}-${copy}`);
        const src = (await loadSettings()).kb!;
        await expect(run("move", src, step, dst, ...copy), where).rejects.toThrow();
        // Reading works at once; the next save also tidies up
        expect((await (await app())("orient")).error, where).toBe(false);
        expect((await (await app())("remember", idea(where))).error, where).toBe(false);
        const { kb } = await loadSettings();
        expect(await names(kb!), where).toEqual(all);
        expect(await there(inHome("move.json")), where).toBe(false);
        expect(await there(`${dst}.recall-moving`), where).toBe(false);
      }
    }
  }, 60000);

  it.each([[[]], [["copy"]]])("reads keep working during a move %s", async (copy) => {
    bundle();
    for (let i = 0; i < 300; i++) await put(path.join(from, "wiki", `t${i}`, `t${i}.md`), "---\ntype: topic\n---\n");
    const pages = (await new Kb(new FolderStore(from)).pages()).length;
    const reading = [run("follow", "-", "3000", String(pages)), run("follow", "-", "3000", String(pages))];
    await new Promise((r) => setTimeout(r, 700));
    await run("move", from, "end", to, ...copy);
    for (const r of await Promise.all(reading)) {
      const { reads, bad } = JSON.parse(r);
      expect(bad).toEqual([]);
      expect(reads).toBeGreaterThan(3);
    }
    expect(await inspectFolder(from)).toBe("missing");
  }, 60000);
});
