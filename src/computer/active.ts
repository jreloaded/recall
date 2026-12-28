// Which memory is the active one, asked again at every operation: an app that has been open for
// days follows a folder changed from the dashboard a moment ago
import path from "node:path";
import { Lang, parseLang, systemLang } from "../memory/labels.js";
import { inspectFolder, notAllowed, repairMove } from "./relocate.js";
import { defaultFolder, loadSettings } from "./settings.js";
import { noMemory } from "../store/folder.js";

// fixed: from --kb or RECALL_KB, for who develops Recall or keeps two memories. A folder without a
// memory is an error, never a reason to start a new one: it may have moved, or its disk is not there
export function activeFolder(fixed?: string): (locked: boolean) => Promise<string> {
  return async (locked) => {
    if (locked) await repairMove();
    const root = path.resolve(fixed ?? (await loadSettings()).kb ?? defaultFolder());
    const there = await inspectFolder(root);
    if (there === "denied") throw notAllowed(root);
    if (there === "missing" || there === "empty") throw noMemory(root);
    return root;
  };
}

export async function activeLang(fixed?: string): Promise<{ lang: Lang }> {
  return { lang: fixed ? parseLang(fixed) : ((await loadSettings()).lang ?? systemLang()) };
}
