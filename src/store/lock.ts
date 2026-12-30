// One operation at a time among all the Recall processes of this user. SQLite is only the lock: the
// system frees it when a process dies, which a "busy" file would not do
import { existsSync, truncateSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { ToolError } from "../memory/kb.js";
import { inHome } from "./home.js";

export class Busy extends ToolError {}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Another program has the file open: an antivirus, a backup, an editor. It usually lets go at once
export const HELD = ["EPERM", "EBUSY", "EACCES"];
export async function patient<T>(fn: () => T): Promise<T> {
  for (const end = Date.now() + 1500; ; ) {
    try {
      return fn();
    } catch (e) {
      if (!HELD.includes((e as NodeJS.ErrnoException).code ?? "") || Date.now() > end) throw e;
    }
    await sleep(40);
  }
}

let Database: typeof DatabaseSync | undefined;
function database(): typeof DatabaseSync {
  if (Database) return Database;
  // Node warns that its SQLite is experimental, and that would land in the logs of the AI apps
  const warn = process.emitWarning;
  process.emitWarning = ((w: string | Error, ...rest: []) => (String(w).includes("SQLite") ? undefined : warn.call(process, w, ...rest))) as typeof warn;
  return (Database = process.getBuiltinModule("node:sqlite").DatabaseSync);
}

let last: Promise<unknown> = Promise.resolve();

// Never call it from inside fn: it would wait for itself
export function withLock<T>(fn: () => Promise<T>, wait = 30000): Promise<T> {
  const end = Date.now() + wait;
  const run = last.then(async () => {
    const db = await take("lock.db", end, () => (existsSync(inHome("move.json")) ? "The memory is being moved to another folder. Try again in a few minutes." : "Recall is busy with other saves. Try again."));
    try {
      return await fn();
    } finally {
      db.close();
    }
  });
  last = run.catch(() => undefined);
  return run;
}

// Lets one process at a time start or restart the dashboard. Saves use another lock, so they go on.
// The wait is longer than it takes to undo an update that does not start
export async function withStartLock<T>(fn: () => Promise<T>): Promise<T> {
  const db = await take("start.db", Date.now() + 90000, () => "Recall is already starting. Try again in a minute.");
  try {
    return await fn();
  } finally {
    db.close();
  }
}

async function take(name: string, end: number, busy: () => string): Promise<DatabaseSync> {
  const file = inHome(name);
  for (;;) {
    let db: DatabaseSync | undefined;
    try {
      db = new (database())(file, { timeout: 0 });
      db.exec("BEGIN EXCLUSIVE");
      return db;
    } catch (e) {
      db?.close();
      // Not a database: it holds no data, so empty it. Never delete it, or two processes could end up
      // locking two different files
      if ((e as { errcode?: number }).errcode === 26) truncateSync(file);
      if (Date.now() > end) throw new Busy(busy(), { cause: e });
      await sleep(15 + Math.random() * 20);
    }
  }
}
