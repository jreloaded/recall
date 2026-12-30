// What happens when a person opens Recall: it finds the dashboard that is running, or starts one in
// the background, shows it in the browser and ends
import path from "node:path";
import type { Launch } from "../computer/apps.js";
import { logError } from "../computer/errors.js";
import { openBrowser } from "../computer/install.js";
import { repairMove } from "../computer/relocate.js";
import { adoptSettings, legacyFile, loadSettings } from "../computer/settings.js";
import { newer } from "../computer/update.js";
import { type Lang, systemLang } from "../memory/labels.js";
import { withLock, withStartLock } from "../store/lock.js";
import { VERSION } from "../version.js";
import { showProblem } from "./problem.js";
import { type Running, ping, quit, readRunning, startOrGoBack, urlOf, writeRunning } from "./running.js";

const OPEN: Record<Lang, (url: string) => string> = {
  en: (url) => `Recall is open in your browser. If it did not open, paste this address there:\n\n  ${url}\n\nYou can close this window.`,
  it: (url) => `Recall è aperto nel browser. Se non si è aperto, incolla lì questo indirizzo:\n\n  ${url}\n\nPuoi chiudere questa finestra.`,
};
const NOT_STARTED: Record<Lang, string> = { en: "Recall did not start.", it: "Recall non si è avviato." };

export interface OpenOptions {
  // Installs this Recall and returns how to start it. Called only when no dashboard can be reused
  install: () => Promise<{ launch: Launch; target: string | null }>;
  // false when someone else shows the page
  browser: boolean;
  // Started by the updater of 0.12.0 or older, whose page waits on the old address
  resume: boolean;
}

// Returns false when Recall could not start: the reason is shown on a page and in the terminal
export async function openRecall(o: OpenOptions): Promise<boolean> {
  let lang = systemLang();
  try {
    lang = (await loadSettings()).lang ?? lang;
    const before = await lastRunning(o.resume);
    const r = await withStartLock(() => findOrStart(o.install));
    if (!r) {
      console.error(NOT_STARTED[lang]);
      await showProblem(null, lang, o.browser || o.resume);
      return false;
    }
    if (o.browser || (o.resume && before?.port !== r.port)) openBrowser(urlOf(r));
    console.log(OPEN[lang](urlOf(r)));
    return true;
  } catch (e) {
    await logError("open", e);
    console.error((e as Error).message);
    await showProblem((e as Error).message, lang, o.browser || o.resume);
    return false;
  }
}

// 0.11.0 kept the address next to the old settings
async function lastRunning(resume: boolean): Promise<Running | null> {
  const r = await readRunning();
  const old = legacyFile();
  if (r || !resume || !old) return r;
  const was = await readRunning(path.join(path.dirname(old), "dashboard.json"));
  if (was) await writeRunning(was);
  return was;
}

async function findOrStart(install: OpenOptions["install"]): Promise<Running | null> {
  const r = await readRunning();
  const version = r && (await ping(r));
  if (r && version) {
    // An older version is asked to quit. If it is busy with something long, keep using it
    if (!newer(VERSION, version) || !(await quit(r))) return r;
  }
  await adoptSettings();
  // If a move was interrupted, the settings may point to a folder that is gone: fix it before opening
  await withLock(repairMove);
  const { launch, target } = await install();
  return startOrGoBack(launch, target, VERSION);
}
