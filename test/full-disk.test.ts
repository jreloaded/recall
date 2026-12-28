// A disk with a few bytes left. In a file of its own, because it replaces how files are written
import { promises as fs, readdirSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({ room: Infinity, used: (): number => 0 }));
vi.mock("node:fs", async (original) => {
  const real = await original<typeof import("node:fs")>();
  const writeFileSync = (file: string, text: string, opts: object) => {
    real.rmSync(file, { force: true });
    const left = disk.room - disk.used();
    if (Buffer.byteLength(text) <= left) return real.writeFileSync(file, text, opts);
    // What fits stays there, like on a real disk
    real.writeFileSync(file, Buffer.from(text).subarray(0, Math.max(0, left)));
    throw Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" });
  };
  return { ...real, writeFileSync };
});

import { FolderStore } from "../src/store/folder.js";
import { homeDir } from "../src/store/home.js";

let root: string;
const size = (dir: string): number =>
  readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(dir, e.name)) : statSync(path.join(dir, e.name)).size), 0);
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "recall-full-"));
  disk.used = () => size(root) + size(homeDir());
});
afterEach(async () => {
  disk.room = Infinity;
  await fs.rm(root, { recursive: true, force: true });
});

it("a full disk undoes the whole save, and the memory can still be read", async () => {
  const names = ["a.md", "b.md"];
  const before = "x".repeat(1000);
  const store = new FolderStore(root);
  await store.save(async (d) => { for (const n of names) await d.write(n, before); });
  let failed = 0;
  // Room for the note with the old texts, then for less and less of the pages
  for (let extra = 2100; extra < 6500; extra += 90) {
    disk.room = disk.used() + extra;
    const saved = await store.save(async (d) => { for (const n of names) await d.write(n, "y".repeat(1500)); }).then(() => true, (e) => {
      expect(e.message).toMatch(/^Not saved: ENOSPC/);
      return false;
    });
    const read = () => store.view(async (f) => Promise.all(names.map((n) => f.read(n))));
    expect(await read(), String(extra)).toEqual(names.map(() => (saved ? "y".repeat(1500) : before)));
    expect((await fs.readdir(root)).sort(), String(extra)).toEqual(names);
    disk.room = Infinity;
    if (!saved) failed++;
    else await store.save(async (d) => { for (const n of names) await d.write(n, before); });
  }
  expect(failed).toBeGreaterThan(5);
});
