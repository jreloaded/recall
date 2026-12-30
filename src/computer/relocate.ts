// Changing the memory folder. A person who picks a new folder usually wants to take the memory
// along, so Recall can move it, but only into an empty folder: two memories are never mixed
import { promises as fs } from "node:fs";
import path from "node:path";
import { ToolError } from "../memory/kb.js";
import { inHome } from "../store/home.js";
import { HELD, withLock } from "../store/lock.js";
import { pauseReads, recover } from "../store/undo.js";
import { loadSettings, writeSettings } from "./settings.js";

export type FolderState = "missing" | "denied" | "empty" | "memory" | "other";

// What is in a folder, as far as Recall cares: nothing, a memory (it has index.md or pages in
// memory/ or wiki/), or files that are something else
export async function inspectFolder(folder: string): Promise<FolderState> {
  let entries: string[];
  try {
    entries = await fs.readdir(folder);
  } catch (e) {
    // It is there, but the system keeps this app out: macOS asks the person for each app
    return ["EPERM", "EACCES"].includes((e as NodeJS.ErrnoException).code ?? "") ? "denied" : "missing";
  }
  const visible = entries.filter((e) => !e.startsWith("."));
  if (!visible.length) return "empty";
  if (visible.includes("index.md") || visible.includes("memory") || visible.includes("wiki")) return "memory";
  return "other";
}

async function count(dir: string): Promise<number> {
  let n = 0;
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    n += e.isDirectory() ? await count(path.join(dir, e.name)) : 1;
  }
  return n;
}

function inside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return !rel || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export const notAllowed = (folder: string) =>
  new ToolError(`Recall is not allowed to read ${folder}. The memory may be fine: allow this app to read that folder in the settings of the computer.`);

// Where a path really leads, also when its last part does not exist yet
async function realOf(p: string): Promise<string> {
  const real = await fs.realpath(p).catch(async () => (path.dirname(p) === p ? p : path.join(await realOf(path.dirname(p)), path.basename(p))));
  return process.platform === "linux" ? real : real.toLowerCase();
}

export interface MoveOptions {
  // Used only by the tests, to simulate another disk and to stop or change something during a move
  rename?: (from: string, to: string) => Promise<void>;
  step?: (name: string) => unknown;
}

// Records the move in progress, so the next process can finish it or undo it if this one dies
const moveFile = () => inHome("move.json");
const copyOf = (to: string) => `${to}.recall-moving`;

// Moves everything, hidden folders like .git included, and makes the new folder the active one. Apps
// can stay open: saves wait, and the next one lands in the new folder. Same disk: a rename. Other
// disk: a copy, checked byte by byte, and only then the original goes away.
// left: files still in the old folder, because they changed at the last moment
export async function moveMemory(from: string, to: string, { rename = fs.rename, step = () => undefined }: MoveOptions = {}): Promise<{ files: number; left: string[] }> {
  const src = path.resolve(from);
  const dst = path.resolve(to);
  const [realSrc, realDst] = [await realOf(src), await realOf(dst)];
  if (inside(realDst, realSrc) || inside(realSrc, realDst)) throw new Error("The new folder cannot be inside the old one, or the other way round.");
  return withLock(async () => {
    const state = await inspectFolder(dst);
    if (state !== "missing" && state !== "empty") throw new Error(`${dst} is not empty: pick an empty folder to move the memory into.`);
    if (state === "empty") {
      await fs.rm(path.join(dst, ".DS_Store"), { force: true });
      await fs.rmdir(dst).catch((e) => {
        throw new Error("That folder holds hidden files or is in use. Pick a folder that does not exist yet.", { cause: e });
      });
    }
    await recover(src);
    const files = await count(src);
    const tmp = copyOf(dst);
    await fs.rm(tmp, { recursive: true, force: true });
    await fs.mkdir(path.dirname(dst), { recursive: true });
    await fs.writeFile(moveFile(), JSON.stringify({ from: src, to: dst }), { flush: true });
    let copied = false;
    try {
      await step("ready");
      await pauseReads(src);
      try {
        await rename(src, dst);
      } catch {
        // The rename fails on another disk, or when a program is using the folder: copy the files instead
        copied = true;
        await recover(src);
        // Repeat until there is nothing left to copy: files can change during the copy
        for (let n = 0; await mirror(src, tmp); n++) {
          if (n === 5) throw new Error("The files in the memory keep changing. Close the programs that use them and try again.");
          await step("copied");
        }
        await step("checked");
        await pauseReads(src);
        await fs.rename(tmp, dst);
      }
      await step("moved");
      // If another memory was in this folder before, its undo note may still exist: clear it
      await pauseReads(dst);
      await recover(dst);
      await writeSettings({ kb: dst, oldKb: src });
    } catch (e) {
      if (copied) await fs.rename(dst, tmp).catch(() => undefined);
      await repairMove().catch(() => undefined);
      // If only saving the settings had failed, repairMove has finished the move: report it as done
      const arrived = await loadSettings().then((s) => s.kb === dst, () => false);
      const code = arrived ? null : ((e as NodeJS.ErrnoException).code ?? "");
      if (code === "ENOSPC") throw new Error("There is not enough space on that disk. The memory stays where it was.", { cause: e });
      if (code && HELD.includes(code)) throw new Error("Another program is using the files of the memory. Close it and try again.", { cause: e });
      if (!arrived) throw e;
    }
    await step("settings");
    const left = copied ? await clean(src, dst) : [];
    await fs.rm(moveFile(), { force: true });
    return { files, left };
  });
}

// Finishes or takes back a move that died halfway. The caller holds the lock
export async function repairMove(): Promise<void> {
  const raw = await fs.readFile(moveFile(), "utf8").catch(() => null);
  if (raw === null) return;
  let move: { from: string; to: string } | null = null;
  try {
    move = JSON.parse(raw);
  } catch {
    // The process died while writing the note, so nothing had moved yet
  }
  if (move && (await loadSettings()).kb !== move.to) {
    if ((await inspectFolder(move.from)) === "memory") await fs.rm(copyOf(move.to), { recursive: true, force: true });
    else if ((await inspectFolder(move.to)) === "memory") await writeSettings({ kb: move.to, oldKb: move.from });
    // Neither folder is there, maybe because a disk is not connected: keep the note and try again later
    else return;
  }
  await fs.rm(moveFile(), { force: true });
}

const isGone = (e: unknown) => (e as NodeJS.ErrnoException).code === "ENOENT";

// shortcut: whole files in memory, so one above 2 GB stops the move, compare in pieces if it happens
async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([fs.lstat(a), fs.lstat(b).catch(() => null)]);
  if (!y || x.isSymbolicLink() !== y.isSymbolicLink() || y.isDirectory()) return false;
  if (x.isSymbolicLink()) return (await fs.readlink(a)) === (await fs.readlink(b));
  return x.size === y.size && (await fs.readFile(a)).equals(await fs.readFile(b));
}

// Makes dst like src and returns how many files it had to touch: 0 means that they were already the same
async function mirror(src: string, dst: string): Promise<number> {
  await fs.mkdir(dst, { recursive: true });
  const here = await fs.readdir(src, { withFileTypes: true });
  let touched = 0;
  for (const e of here) {
    const [a, b] = [path.join(src, e.name), path.join(dst, e.name)];
    try {
      if (e.isDirectory()) touched += await mirror(a, b);
      else if (!(await same(a, b))) {
        touched++;
        await fs.rm(b, { recursive: true, force: true });
        await fs.cp(a, b, { preserveTimestamps: true, verbatimSymlinks: true });
        if (e.isFile()) await flush(b);
      }
    } catch (error) {
      if (!isGone(error)) throw error;
      // Deleted while we were looking: the next round sees it
      touched++;
    }
  }
  const names = new Set(here.map((e) => e.name));
  for (const name of await fs.readdir(dst)) {
    if (names.has(name)) continue;
    touched++;
    await fs.rm(path.join(dst, name), { recursive: true, force: true });
  }
  return touched;
}

// The original is deleted right after, so wait until the copy is really written to the disk
async function flush(file: string): Promise<void> {
  const h = await fs.open(file, "r+").catch(() => null);
  await h?.sync().catch(() => undefined);
  await h?.close();
}

// Deletes what is safe in the new folder, and returns what is not
async function clean(src: string, dst: string, prefix = ""): Promise<string[]> {
  const left: string[] = [];
  for (const e of await fs.readdir(src, { withFileTypes: true })) {
    const [a, b] = [path.join(src, e.name), path.join(dst, e.name)];
    if (e.isDirectory()) left.push(...(await clean(a, b, `${prefix}${e.name}/`)));
    else if (!(await same(a, b).catch(() => false)) || !(await fs.rm(a).then(() => true, () => false))) left.push(prefix + e.name);
  }
  // Fails when something is left inside, or when a program has the folder open
  await fs.rmdir(src).catch(() => undefined);
  return left;
}
