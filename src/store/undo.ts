// Saves several pages as one. The old texts go in a note first: if anything stops halfway, this
// process or the next one puts them back. Everything here needs the lock, except lastSave and kept
import { createHash, randomBytes } from "node:crypto";
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, promises as fs, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ToolError } from "../memory/kb.js";
import type { Change } from "../memory/storage.js";
import { inHome } from "./home.js";
import { HELD, patient } from "./lock.js";

// Thrown when a page has changed since the operation read it
export class Changed extends Error {}

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const hashOrNull = (s: string | null) => (s === null ? null : hash(s));

const codeOf = (e: unknown) => (e as NodeJS.ErrnoException).code ?? "";

// Only a missing file is "no file". The BOM stays, or the page would change without a reason
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
function textOf(root: string, rel: string): string | null {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path.join(root, rel));
  } catch (e) {
    if (codeOf(e) === "ENOENT") return null;
    throw e;
  }
  try {
    return utf8.decode(bytes);
  } catch {
    throw new ToolError(`Not saved: ${rel} is not a UTF-8 file, so Recall does not change it. Save it as UTF-8 and try again.`);
  }
}

// Makes a rename survive a power cut. Best effort: the text itself was already forced to disk
function settle(file: string): void {
  try {
    const h = openSync(process.platform === "win32" ? file : path.dirname(file), process.platform === "win32" ? "r+" : "r");
    try {
      fsyncSync(h);
    } finally {
      closeSync(h);
    }
  } catch {
    // Held by somebody or not supported: the system writes it a moment later
  }
}

// ---------- the note ----------

interface Note {
  v: 1;
  // Counts the finished saves, so a reader can tell that one ended while it was reading
  n: number;
  // Only while a save is open. after: hash of the new text, null for a removed page
  pages?: Array<{ rel: string; before: string | null; after: string | null }>;
}

// The same folder can be written in several ways, or reached through a link
function keyOf(root: string): string {
  let real = path.resolve(root);
  try {
    real = realpathSync.native(root);
  } catch {
    // The folder is not there: use the path as it is written
  }
  return hash(process.platform === "linux" ? real : real.toLowerCase()).slice(0, 8);
}
export const noteFile = (root: string) => inHome(`undo-${keyOf(root)}.json`);

async function readNote(file: string): Promise<Note> {
  const raw = await patient(() => {
    try {
      return readFileSync(file, "utf8");
    } catch (e) {
      if (codeOf(e) === "ENOENT") return null;
      throw e;
    }
  });
  if (raw === null) return { v: 1, n: 0 };
  let note: Note;
  try {
    note = JSON.parse(raw);
  } catch {
    // The note is always replaced as a whole, so only a broken disk can damage it. Nothing can be restored
    return { v: 1, n: 0 };
  }
  if (note.v !== 1) throw new ToolError("This memory was last saved by a newer Recall: update this one.");
  return note;
}

async function writeNote(file: string, note: Note): Promise<void> {
  const tmp = `${file}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(note), { flush: true, mode: 0o600 });
    await patient(() => renameSync(tmp, file));
  } finally {
    rmSync(tmp, { force: true });
  }
  settle(file);
}

// Takes the note and not the folder: once a folder is gone, its note cannot be found from it
export async function lastSave(file: string): Promise<{ n: number; open: boolean }> {
  const { n, pages } = await readNote(file);
  return { n, open: !!pages };
}

// Writes a note with a save in progress but no pages, so anyone who reads this folder waits for the
// lock and then looks again for where the memory is. recover ends it
export async function pauseReads(root: string): Promise<void> {
  const file = noteFile(root);
  const { n } = await readNote(file);
  await writeNote(file, { v: 1, n, pages: [] });
}

// ---------- saving ----------

const tmpOf = (file: string) => `${file}.recall.tmp`;

// expect: hash of the text that must be there, checked again right before every attempt
async function put(root: string, rel: string, text: string | null, expect: string | null, done?: () => void): Promise<void> {
  const file = path.join(root, rel);
  const tmp = tmpOf(file);
  // The finally also runs when the disk is full: the temp file would take the space that the undo needs
  try {
    if (text !== null) {
      mkdirSync(path.dirname(file), { recursive: true });
      await patient(() => writeFileSync(tmp, text, { flush: true }));
    }
    await patient(() => {
      if (hashOrNull(textOf(root, rel)) !== expect) throw new Changed(rel);
      if (text === null) rmSync(file, { force: true });
      else renameSync(tmp, file);
    });
    done?.();
    if (text !== null || process.platform !== "win32") settle(file);
  } finally {
    rmSync(tmp, { force: true });
  }
}

// step: used only by the tests, to stop or change something at that point
export async function commit(root: string, changes: Change[], step: (name: string) => unknown = () => undefined): Promise<void> {
  for (const c of changes) {
    if (hashOrNull(await patient(() => textOf(root, c.rel))) !== hashOrNull(c.before)) throw new Changed(c.rel);
  }
  const file = noteFile(root);
  const { n } = await readNote(file);
  const pages = changes.map((c) => ({ rel: c.rel, before: c.before, after: hashOrNull(c.text) }));
  await writeNote(file, { v: 1, n, pages });
  const mine = new Set<string>();
  try {
    await step("note");
    for (const c of changes) {
      await step(`before ${c.rel}`);
      await put(root, c.rel, c.text, hashOrNull(c.before), () => mine.add(c.rel));
      await step(`wrote ${c.rel}`);
    }
    await writeNote(file, { v: 1, n: n + 1 });
  } catch (e) {
    const odd = await undo(root, { v: 1, n, pages: pages.filter((p) => mine.has(p.rel)) });
    if (!odd.length) throw e;
    throw new ToolError(`Not saved. These pages were changed by someone else in the same moment and may hold part of it, read them: ${odd.join(", ")}`, { cause: e });
  }
  await step("done");
}

// Puts the old texts back after a save that never ended, for example because its app was closed
export async function recover(root: string): Promise<void> {
  const note = await readNote(noteFile(root));
  if (!note.pages) return;
  // The folder may be on a disk that is not connected now: keep the note for later
  if (!existsSync(root)) throw new ToolError(`The memory is not in ${root}.`);
  await undo(root, note);
}

// Returns the pages a person changed meanwhile: they stay as they are, and the old text is kept aside
async function undo(root: string, note: Note): Promise<string[]> {
  const odd: string[] = [];
  for (const p of note.pages!) {
    try {
      // The temp file of a process that died while writing it
      await patient(() => rmSync(tmpOf(path.join(root, p.rel)), { force: true })).catch(() => undefined);
      if ((await patient(() => textOf(root, p.rel))) === p.before) continue;
      await put(root, p.rel, p.before, p.after);
    } catch (e) {
      // ToolError: the page is not UTF-8 any more, so someone changed it too
      if (!(e instanceof Changed || e instanceof ToolError)) throw e;
      odd.push(p.rel);
      keep(root, p.rel, p.before ?? "");
    }
  }
  await writeNote(noteFile(root), { v: 1, n: note.n + 1 });
  return odd;
}

// ---------- pages to check ----------

export interface Kept {
  id: string;
  path: string;
  at: string;
  text: string;
}

function keep(root: string, rel: string, text: string): void {
  mkdirSync(inHome("kept"), { recursive: true, mode: 0o700 });
  const at = new Date().toISOString();
  const id = `${at.replace(/[^0-9]/g, "")}-${randomBytes(3).toString("hex")}`;
  writeFileSync(path.join(inHome("kept"), `${id}.json`), JSON.stringify({ root: keyOf(root), path: rel, at, text }), { flush: true, mode: 0o600 });
}

export async function kept(root: string): Promise<Kept[]> {
  const dir = inHome("kept");
  const out: Kept[] = [];
  for (const f of (await fs.readdir(dir).catch(() => [] as string[])).sort()) {
    const k = await fs.readFile(path.join(dir, f), "utf8").then(JSON.parse).catch(() => null);
    if (k?.root === keyOf(root)) out.push({ id: f.replace(/\.json$/, ""), path: k.path, at: k.at, text: k.text });
  }
  return out;
}

export async function dropKept(id: string): Promise<void> {
  // The id comes from the page in the browser: never a path
  if (/^[0-9]+-[0-9a-f]+$/.test(id)) await fs.rm(path.join(inHome("kept"), `${id}.json`), { force: true });
}
