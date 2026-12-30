// The memory as a folder on this computer
import { existsSync, promises as fs } from "node:fs";
import path from "node:path";
import { ToolError } from "../memory/kb.js";
import { Draft, type Files, type Storage } from "../memory/storage.js";
import { Busy, HELD, withLock } from "./lock.js";
import { Changed, commit, lastSave, noteFile, recover } from "./undo.js";

// Folders that are never part of the memory
const SKIP_DIRS = new Set(["node_modules", "graphify-out"]);

class FolderFiles implements Files {
  constructor(readonly label: string) {}

  private abs(rel: string): string {
    return path.join(this.label, ...rel.split("/"));
  }

  async list(): Promise<string[]> {
    const out: string[] = [];
    const walk = async (dir: string, prefix: string) => {
      for (const e of await fs.readdir(dir, { withFileTypes: true })) {
        const rel = prefix + e.name;
        if (e.isDirectory()) {
          if (!e.name.startsWith(".") && !SKIP_DIRS.has(e.name)) await walk(path.join(dir, e.name), rel + "/");
        } else if (e.isFile() && !e.name.endsWith(".tmp")) out.push(rel);
      }
    };
    await walk(this.label, "");
    return out;
  }

  read(rel: string): Promise<string> {
    return fs.readFile(this.abs(rel), "utf8");
  }

  exists(rel: string): Promise<boolean> {
    return this.hasFolder(this.abs(rel));
  }

  hasFolder(abs: string): Promise<boolean> {
    return fs.access(abs).then(() => true, () => false);
  }
}

// Removes the empty folders above a removed file, up to the root. A lone .gitkeep counts as empty:
// it only existed to keep the folder
async function prune(root: string, rel: string): Promise<void> {
  for (let dir = path.dirname(path.join(root, rel)); path.resolve(dir) !== path.resolve(root); dir = path.dirname(dir)) {
    const left = await fs.readdir(dir).catch(() => null);
    if (left === null) return;
    if (left.length === 1 && left[0] === ".gitkeep") await fs.rm(path.join(dir, ".gitkeep"));
    else if (left.length) return;
    await fs.rmdir(dir);
  }
}

export const noMemory = (root: string) => new ToolError(`The memory is not in ${root}. Ask the user to open Recall: it can find the folder or create a new memory.`);

const TRIES = 5;

export class FolderStore implements Storage {
  // root: the folder, or how to find it now. locked says if the caller already holds the lock.
  // step: only for the tests, see commit
  constructor(private root: string | ((locked: boolean) => Promise<string>), private step?: (name: string) => unknown) {}

  private async where(locked: boolean): Promise<string> {
    const root = typeof this.root === "string" ? this.root : await this.root(locked);
    if (!(await fs.stat(root).catch(() => null))?.isDirectory()) throw noMemory(root);
    return root;
  }

  // Takes no lock, so reading never waits for a save of another page: if one ended meanwhile, read again
  async view<T>(fn: (files: Files) => Promise<T>): Promise<T> {
    for (let i = 0; i < 20; i++) {
      // If the folder is not there, it may be moving right now: wait for the lock and look again
      const root = await this.where(false).catch(() => withLock(() => this.where(true)));
      const note = noteFile(root);
      // The folder has just been moved. The name of its note comes from the real path, which a link to a
      // folder that is gone no longer gives: start again
      if (!existsSync(root)) continue;
      const before = await lastSave(note);
      if (before.open) {
        // Another process is saving, or died during a save. Wait for the lock, then undo the save if it never
        // ended
        await withLock(async () => {
          const now = await this.where(true);
          await recover(now).catch((e) => {
            throw explain(e, now, "Not read");
          });
        });
        continue;
      }
      let out: { value: T } | { error: unknown };
      try {
        out = { value: await fn(new FolderFiles(root)) };
      } catch (error) {
        out = { error };
      }
      const after = await lastSave(note);
      if (after.open || after.n !== before.n) continue;
      if ("error" in out) throw explain(out.error, root, "Not read");
      return out.value;
    }
    return withLock(async () => fn(new FolderFiles(await this.where(true))));
  }

  save<T>(fn: (draft: Draft) => Promise<T>): Promise<T> {
    return withLock(async () => {
      const root = await this.where(true);
      try {
        await recover(root);
        for (let n = 0; ; n++) {
          try {
            const draft = new Draft(new FolderFiles(root));
            const out = await fn(draft);
            const changes = draft.changes();
            if (changes.length) await commit(root, changes, this.step);
            for (const c of changes) if (c.text === null) await prune(root, c.rel).catch(() => undefined);
            return out;
          } catch (e) {
            if (!(e instanceof Changed) || n === TRIES) throw e;
          }
        }
      } catch (e) {
        throw explain(e, root, "Not saved");
      }
    }).catch((e) => {
      throw e instanceof Busy ? new ToolError(`Not saved: ${e.message}`, { cause: e }) : e;
    });
  }
}

// Errors of the disk, in words the model can pass on. Anything else is not about the disk
function explain(e: unknown, root: string, what: string): unknown {
  if (e instanceof Changed) return new ToolError(`${what}: ${e.message} keeps changing. Try again in a moment.`, { cause: e });
  const { code, path: file, message } = e as NodeJS.ErrnoException;
  if (e instanceof ToolError || !code) return e;
  if (!HELD.includes(code)) return new ToolError(`${what}: ${message}`, { cause: e });
  const rel = file ? path.relative(root, file).replace(/\\/g, "/").replace(/\.recall\.tmp$/, "") : "a page";
  return new ToolError(`${what}: another program keeps ${rel} open, or it is read-only. Close it and try again.`, { cause: e });
}
