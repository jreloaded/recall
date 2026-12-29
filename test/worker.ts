// A second Recall process for the store tests: bundled once, then started with node.
// node worker.cjs <mode> <root> <args...>, with RECALL_HOME set by the test
import { promises as fs } from "node:fs";
import { activeFolder } from "../src/computer/active.js";
import { moveMemory, type MoveOptions } from "../src/computer/relocate.js";
import { Kb } from "../src/memory/kb.js";
import { FolderStore } from "../src/store/folder.js";
import { Busy, withLock } from "../src/store/lock.js";

const [mode, root, a, b] = process.argv.slice(2);
export const PAGES = ["a.md", "b.md", "wiki/c.md"];

// The same line in three pages: they must always agree
const add = (step: ((name: string) => unknown) | undefined, line: string) =>
  new Kb(new FolderStore(root, step)).save(async (kb) => {
    for (const p of PAGES) await kb.writeAtomic(p, `${(await kb.exists(p)) ? (await kb.load(p)).text : ""}${line}\n`);
  });

// A save refused because Recall is busy is not lost: the message says to try again, as an app does
async function insist(line: string) {
  while (!(await add(undefined, line).then(() => true, (e) => { if (e.cause instanceof Busy) return false; throw e; })));
}

async function main() {
  if (mode === "many") for (let i = 0; i < Number(b); i++) await insist(`${a}-${i}`);
  // Dies without a goodbye, like an app that crashes
  if (mode === "kill") await add((s) => s === a && process.kill(process.pid, "SIGKILL"), "killed");
  if (mode === "hold") await withLock(() => new Promise((r) => { console.log("held"); setTimeout(r, Number(a)); }));
  // a: where to stop, or "end". b: the new folder. A third word: as if it were on another disk
  if (mode === "move") {
    const rename: MoveOptions["rename"] = process.argv[6] ? async () => { throw new Error("EXDEV"); } : fs.rename;
    await moveMemory(root, b, { rename, step: (s) => s === a && process.kill(process.pid, "SIGKILL") });
  }
  // Reads the active memory for a while, wherever it is. At least 6 times: a slow computer needs longer
  if (mode === "follow") {
    const kb = new Kb(new FolderStore(activeFolder()));
    let reads = 0;
    const bad: string[] = [];
    for (const end = Date.now() + Number(a); reads < 6 || Date.now() < end; reads++) {
      const n = await kb.view(async (kb) => (await kb.pages()).length).catch((e) => String(e));
      if (n !== Number(b)) bad.push(String(n));
    }
    console.log(JSON.stringify({ reads, bad }));
  }
  if (mode === "read") {
    let reads = 0;
    let mixed = 0;
    for (const end = Date.now() + Number(a); reads < 6 || Date.now() < end; reads++) {
      const texts = await new Kb(new FolderStore(root)).view((kb) => Promise.all(PAGES.map(async (p) => (await kb.load(p)).text)));
      if (new Set(texts).size !== 1) mixed++;
    }
    console.log(JSON.stringify({ reads, mixed }));
  }
}
void main().catch((e) => { console.error(e); process.exit(1); });
