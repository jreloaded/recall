import { execFile, spawn } from "node:child_process";
import { promises as fs, symlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { buildSync } from "esbuild";
import { holdFile } from "./hold.js";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { formatEntry, parseEntry } from "../src/memory/entries.js";
import { Kb, today } from "../src/memory/kb.js";
import { checkpoint, remember } from "../src/memory/memory.js";
import { applyMigration, planMigration } from "../src/memory/migrate.js";
import { type Change, Draft, type Files, type Storage } from "../src/memory/storage.js";
import { ensureBaseFiles, initIfEmpty } from "../src/memory/templates.js";
import { write } from "../src/memory/tools.js";
import { FolderStore } from "../src/store/folder.js";
import { inHome } from "../src/store/home.js";
import { Busy, withLock } from "../src/store/lock.js";
import { dropKept, kept, lastSave, noteFile } from "../src/store/undo.js";

const EN = { lang: "en" as const };
let root: string;

const get = (rel: string) => fs.readFile(path.join(root, rel), "utf8");
async function put(rel: string, text: string) {
  await fs.mkdir(path.dirname(path.join(root, rel)), { recursive: true });
  await fs.writeFile(path.join(root, rel), text, "utf8");
}

// A real folder that also writes down what every save hands over
class Spy implements Storage {
  saves: Change[][] = [];
  private inner = new FolderStore(root);
  view<T>(fn: (files: Files) => Promise<T>): Promise<T> {
    return this.inner.view(fn);
  }
  save<T>(fn: (draft: Draft) => Promise<T>): Promise<T> {
    return this.inner.save(async (d) => {
      const out = await fn(d);
      this.saves.push(d.changes());
      return out;
    });
  }
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "recall-store-"));
});
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe("draft", () => {
  // A memory in RAM, so the files can change behind the draft's back
  const inRam = (m: Map<string, string>): Files => ({
    label: "ram",
    list: async () => [...m.keys()],
    read: async (rel) => m.get(rel)!,
    exists: async (rel) => m.has(rel),
  });

  it("reads back what it wrote and leaves the files alone", async () => {
    const m = new Map([["a.md", "old"], ["b.md", "b"]]);
    const d = new Draft(inRam(m));
    await d.write("a.md", "new");
    await d.write("c.md", "c");
    await d.remove("b.md");
    expect(await d.read("a.md")).toBe("new");
    expect(await d.exists("b.md")).toBe(false);
    expect((await d.list()).sort()).toEqual(["a.md", "c.md"]);
    expect([...m]).toEqual([["a.md", "old"], ["b.md", "b"]]);
  });

  it("gives each change once, with the text before", async () => {
    const d = new Draft(inRam(new Map([["a.md", "1"], ["same.md", "s"], ["from.md", "f"], ["gone.md", "g"]])));
    await d.write("a.md", "2");
    await d.write("same.md", "x");
    await d.write("a.md", "3");
    await d.write("same.md", "s");
    await d.move("from.md", "to.md");
    await d.remove("gone.md");
    expect(d.changes()).toEqual([
      { rel: "a.md", before: "1", text: "3" },
      { rel: "to.md", before: null, text: "f" },
      { rel: "from.md", before: "f", text: null },
      { rel: "gone.md", before: "g", text: null },
    ]);
    await expect(d.move("a.md", "to.md")).rejects.toThrow(/already exists/);
  });

  it("the text before is the one the rule saw, not a newer one", async () => {
    const m = new Map([["a.md", "seen"]]);
    const d = new Draft(inRam(m));
    await d.list();
    await d.read("a.md");
    m.set("a.md", "changed meanwhile");
    m.set("new.md", "created meanwhile");
    await d.write("a.md", "mine");
    await d.write("new.md", "mine");
    expect(d.changes().map((c) => c.before)).toEqual(["seen", null]);
  });
});

describe("one save per operation", () => {
  const paths = (s: Spy) => s.saves.map((c) => c.map((x) => x.rel));

  it("remember, write and checkpoint hand over everything together", async () => {
    await ensureBaseFiles(new Kb(new FolderStore(root)), "en");
    const s = new Spy();
    const kb = new Kb(s);
    await remember(kb, { kind: "idea", text: "Go to Crete", topic: "trip" }, EN);
    expect(paths(s)).toEqual([["wiki/trip/trip.md", "log.md", "index.md"]]);

    s.saves = [];
    await write(kb, { path: "wiki/home/home.md", content: "---\ntype: topic\ntags: []\n---\n# Home\n" }, EN);
    expect(paths(s)).toEqual([["wiki/home/home.md", "log.md", "index.md"]]);

    await remember(kb, { kind: "todo", text: "Buy paint", topic: "home" }, EN);
    await remember(kb, { kind: "todo", text: "Book the ferry", topic: "trip" }, EN);
    s.saves = [];
    await checkpoint(kb, { summary: "Done things", done: ["Buy paint", "Book the ferry"] }, EN);
    expect(paths(s)).toEqual([[`journal/${today()}.md`, "wiki/home/home.md", "wiki/trip/trip.md", "log.md"]]);
  });

  it("a new memory and a migration too", async () => {
    const s = new Spy();
    const kb = new Kb(s);
    expect(await initIfEmpty(kb, "en")).toBe(true);
    expect(s.saves.map((c) => c.length)).toEqual([6]);
    expect(await get("log.md")).toContain("created this memory");

    await put("wiki/projects/site/site.md", "# Site\n");
    await put("wiki/people/.gitkeep", "");
    s.saves = [];
    await applyMigration(kb, await planMigration(kb));
    expect(paths(s)).toEqual([["wiki/site/site.md", "wiki/projects/site/site.md", "wiki/people/.gitkeep", "log.md"]]);
    // Folders left empty go away
    expect((await fs.readdir(path.join(root, "wiki"))).sort()).toEqual(["site"]);
  });

  it("a refused operation leaves nothing behind", async () => {
    const kb = new Kb(new FolderStore(root));
    await expect(kb.save(async (k) => {
      await k.writeAtomic("a.md", "x");
      throw new Error("no");
    })).rejects.toThrow("no");
    expect(await fs.readdir(root)).toEqual([]);
    expect(() => kb.writeAtomic("a.md", "x")).toThrow(/inside save/);
  });
});

describe("entry format", () => {
  it("an entry reads back as it was written", () => {
    expect(formatEntry("2026-12-28", "Paint it blue")).toBe("- **2026-12-28**: Paint it blue");
    expect(parseEntry(formatEntry("2026-12-28", "Paint it blue"))).toEqual({ date: "2026-12-28", struck: false, text: "Paint it blue" });
    expect(parseEntry("- ~~**2026-01-01**: Old~~ *(superseded on 2026-02-01)*")).toEqual({ date: "2026-01-01", struck: true, text: "Old~~ *(superseded on 2026-02-01)*" });
    expect(parseEntry("- **2026-01-01**, text")?.text).toBe("text");
    expect(parseEntry("- no date")).toBeNull();
  });
});

describe("saving with others", () => {
  const PAGES = ["a.md", "b.md", "wiki/c.md"];
  let dir: string;
  let worker: string;
  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "recall-worker-"));
    worker = path.join(dir, "worker.cjs");
    buildSync({ entryPoints: ["test/worker.ts"], bundle: true, platform: "node", format: "cjs", outfile: worker, logLevel: "error" });
  });
  afterAll(() => fs.rm(dir, { recursive: true, force: true }));

  const run = (...args: string[]) => promisify(execFile)(process.execPath, [worker, ...args]).then((r) => r.stdout);
  const all = () => Promise.all(PAGES.map(get));
  const start = async () => { for (const p of PAGES) await put(p, "start\n"); };
  // Saves one line on every page, with something happening in the middle
  const add = (line: string, step?: (name: string) => unknown) =>
    new Kb(new FolderStore(root, step)).save(async (kb) => {
      for (const p of PAGES) await kb.writeAtomic(p, `${(await kb.load(p)).text}${line}\n`);
    });
  const files = async () => (await fs.readdir(root, { recursive: true })).filter((f) => f.endsWith(".tmp"));
  const once = (at: string, fn: () => Promise<unknown>) => { let done = false; return async (s: string) => { if (s === at && !done) { done = true; await fn(); } }; };

  it("ten processes, ten saves each: nothing is lost", async () => {
    await Promise.all(Array.from({ length: 10 }, (_, i) => run("many", root, `p${i}`, "10")));
    for (const text of await all()) {
      const lines = text.trim().split("\n");
      expect(lines.length).toBe(100);
      expect(new Set(lines).size).toBe(100);
    }
    expect(await files()).toEqual([]);
  }, 60000);

  it("killed at any step, the memory is whole again", async () => {
    const steps = ["note", ...PAGES.flatMap((p) => [`before ${p}`, `wrote ${p}`]), "done"];
    for (const s of steps) {
      await start();
      await expect(run("kill", root, s)).rejects.toThrow();
      const texts = await new Kb(new FolderStore(root)).view((kb) => Promise.all(PAGES.map(async (p) => (await kb.load(p)).text)));
      expect(new Set(texts).size, s).toBe(1);
      expect(texts[0], s).toBe(s === "done" ? "start\nkilled\n" : "start\n");
      // The next save cleans up and goes on
      await add("next");
      expect((await get("a.md")).endsWith("next\n"), s).toBe(true);
      expect(await files(), s).toEqual([]);
    }
  }, 60000);

  it("a reader never sees half a save", async () => {
    await start();
    const reading = [run("read", root, "2000"), run("read", root, "2000")];
    await Promise.all([run("many", root, "x", "60"), run("many", root, "y", "60")]);
    for (const r of await Promise.all(reading)) {
      const { reads, mixed } = JSON.parse(r);
      expect(reads).toBeGreaterThan(5);
      expect(mixed).toBe(0);
    }
  }, 60000);

  it("a failure on the second page puts the first one back", async () => {
    await start();
    const full = Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
    await expect(add("x", (s) => { if (s === "before b.md") throw full; })).rejects.toThrow(/^Not saved: ENOSPC/);
    expect(new Set(await all())).toEqual(new Set(["start\n"]));
    expect((await lastSave(noteFile(root))).open).toBe(false);
  });

  it("files that the list does not show are not taken for missing", async () => {
    await initIfEmpty(new Kb(new FolderStore(root)), "en");
    const log = await get("log.md");
    // A link, or Log.md on a disk that does not mind the case: there, and not in the list
    class Hides extends FolderStore {
      save<T>(fn: (draft: Draft) => Promise<T>): Promise<T> {
        return super.save((d) => {
          const list = d.list.bind(d);
          (d as unknown as { files: Files }).files = hide((d as unknown as { files: Files }).files);
          d.list = list;
          return fn(d);
        });
      }
    }
    const hide = (f: Files): Files => ({ label: f.label, read: (r) => f.read(r), exists: (r) => f.exists(r), list: async () => (await f.list()).filter((r) => r !== "log.md" && r !== "index.md") });
    await remember(new Kb(new Hides(root)), { kind: "idea", text: "Still saved", topic: "garden" } as never, EN);
    expect(await get("log.md")).toContain(log.trim());
    expect(await get("log.md")).toContain("Still saved");
    expect(await get("index.md")).toContain("[[garden");
  });

  it("a page left half written by a process that died goes away with its save", async () => {
    await start();
    await fs.writeFile(noteFile(root), JSON.stringify({ v: 1, n: 1, pages: [{ rel: "a.md", before: "start\n", after: "0" }] }));
    await put("a.md.recall.tmp", "sta");
    await new FolderStore(root).view(async (f) => f.list());
    expect((await fs.readdir(root)).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });

  it("a change by hand before the replacement is kept, and the save tries again", async () => {
    await start();
    await add("recall", once("before b.md", () => put("b.md", "start\nby hand\n")));
    expect(await get("b.md")).toBe("start\nby hand\nrecall\n");
    expect(await get("a.md")).toBe("start\nrecall\n");
  });

  it("a change by hand after the replacement is never overwritten", async () => {
    await start();
    const step = async (s: string) => {
      if (s === "wrote a.md") await put("a.md", "start\nrecall\nby hand\n");
      if (s === "before b.md") throw new Error("something broke");
    };
    await expect(add("recall", step)).rejects.toThrow(/Not saved\..*a\.md/s);
    expect(await get("a.md")).toBe("start\nrecall\nby hand\n");
    expect(await get("b.md")).toBe("start\n");
    const [k] = await kept(root);
    expect(k).toMatchObject({ path: "a.md", text: "start\n" });
    await dropKept(k.id);
    expect(await kept(root)).toEqual([]);
    // Nothing is stuck
    await add("next");
    expect(await get("b.md")).toBe("start\nnext\n");
  });

  it("a page that is not UTF-8 is refused and stays byte for byte", async () => {
    await start();
    const latin = Buffer.from([0x70, 0x65, 0x72, 0x63, 0x68, 0xe9, 0x0a]);
    await fs.writeFile(path.join(root, "b.md"), latin);
    await expect(add("x")).rejects.toThrow(/b\.md is not a UTF-8 file/);
    expect(await fs.readFile(path.join(root, "b.md"))).toEqual(latin);
    expect(await get("a.md")).toBe("start\n");
  });

  it("the note waits while the folder is away", async () => {
    await start();
    await expect(run("kill", root, "wrote a.md")).rejects.toThrow();
    const away = `${root}-away`;
    await fs.rename(root, away);
    await expect(add("x")).rejects.toThrow(/not in/);
    await expect(new Kb(new FolderStore(root)).pages()).rejects.toThrow();
    await expect(fs.access(root)).rejects.toThrow();
    await fs.rename(away, root);
    await new Kb(new FolderStore(root)).pages();
    expect(new Set(await all())).toEqual(new Set(["start\n"]));
  });

  it("a note from a newer Recall is left alone", async () => {
    await start();
    await add("x");
    const note = (await fs.readdir(inHome("."))).filter((f) => f.startsWith("undo-"));
    for (const f of note) await fs.writeFile(inHome(f), '{"v":2,"n":9}');
    await expect(add("y")).rejects.toThrow(/newer Recall/);
    for (const f of note) {
      expect(await fs.readFile(inHome(f), "utf8")).toBe('{"v":2,"n":9}');
      await fs.rm(inHome(f));
    }
  });

  it("a damaged lock.db or note does not stop anybody", async () => {
    await start();
    await fs.writeFile(inHome("lock.db"), "not a database at all, just some text that is long enough to have a header".repeat(20));
    await add("x");
    for (const f of (await fs.readdir(inHome("."))).filter((f) => f.startsWith("undo-"))) await fs.writeFile(inHome(f), "{");
    await add("y");
    expect(await get("b.md")).toBe("start\nx\ny\n");
  });

  it("one note per folder, however it is spelled", async () => {
    await start();
    const link = path.join(dir, `link-${path.basename(root)}`);
    symlinkSync(root, link, "junction");
    const { n } = await lastSave(noteFile(root));
    await new Kb(new FolderStore(link)).save((kb) => kb.writeAtomic("a.md", "through the link\n"));
    expect((await lastSave(noteFile(root))).n).toBe(n + 1);
    if (process.platform === "win32") expect((await lastSave(noteFile(root.toUpperCase()))).n).toBe(n + 1);
  });

  it("a frozen process makes the others give up, not break", async () => {
    await start();
    const p = spawn(process.execPath, [worker, "hold", root, "3000"]);
    await new Promise((r) => p.stdout.once("data", r));
    await expect(withLock(async () => 1, 300)).rejects.toThrow(Busy);
    p.kill("SIGKILL");
    await add("x");
    expect(await get("a.md")).toBe("start\nx\n");
  });

  // Only Windows lets a program keep everybody else out of a file
  it.runIf(process.platform === "win32")("a page held by another program: not saved, and nothing changed", async () => {
    await start();
    const release = await holdFile(path.join(root, "b.md"));
    try {
      await expect(add("x")).rejects.toThrow(/^Not saved: another program keeps b\.md open/);
    } finally {
      await release();
    }
    expect(new Set(await all())).toEqual(new Set(["start\n"]));
  });

  it("two operations of the same process wait for each other", async () => {
    await start();
    await Promise.all(Array.from({ length: 20 }, (_, i) => add(`n${i}`)));
    for (const text of await all()) expect(new Set(text.trim().split("\n")).size).toBe(21);
  });
});
