// The dashboard itself: a process in the background, with no window, that ends when nobody looks at it
import { randomBytes } from "node:crypto";
import http from "node:http";
import { activeFolder, activeLang } from "../computer/active.js";
import type { Launch } from "../computer/apps.js";
import { logError } from "../computer/errors.js";
import { openBrowser } from "../computer/install.js";
import { DEFAULT_PORT, loadSettings, saveSettings } from "../computer/settings.js";
import { RELEASES_API, Updater } from "../computer/update.js";
import { systemLang } from "../memory/labels.js";
import { FolderStore } from "../store/folder.js";
import { withStartLock } from "../store/lock.js";
import { VERSION } from "../version.js";
import { type Dashboard, idle } from "./dashboard.js";
import { startHttp } from "./http.js";
import { showProblem } from "./problem.js";
import { readRunning, startOrGoBack, urlOf, writeRunning } from "./running.js";

const QUIET_TICKS = 10;

export interface ServeOptions {
  launch: Launch;
  // The installed file, when this Recall can update itself
  target: string | null;
  exit: () => void;
  tick?: number;
}

export async function serveDashboard({ launch, target, exit, tick = 30000 }: ServeOptions): Promise<http.Server> {
  const settings = await loadSettings();
  const before = await readRunning();
  const undone = process.env.RECALL_UPDATE_UNDONE ?? null;
  if (undone) await saveSettings({ failedUpdate: undone });

  let quiet = 0;
  let ending = false;
  // Only the single-file build replaces itself; the others just hear that a new version is out
  const updater = new Updater({
    api: process.env.RECALL_UPDATE_API ?? RELEASES_API,
    current: VERSION,
    target,
    mode: async () => (await loadSettings().catch(() => null))?.updates ?? "auto",
    idle,
    updatedFrom: process.env.RECALL_UPDATED_FROM ?? null,
    undone,
    failed: undone ?? settings.failedUpdate,
    // Returns at once, so the request that asked for it still gets its answer
    restart: async () => void setTimeout(() => void restart(), 300),
  });
  // Reuse the token of the previous dashboard, so a page left open keeps working
  const dashboard: Dashboard = { token: before?.token ?? randomBytes(24).toString("hex"), launch, updater, seen: () => void (quiet = 0), quit: () => end() };

  const open = (port: number) => startHttp(new FolderStore(activeFolder()), () => activeLang(), port, dashboard);
  const wanted = settings.port ?? before?.port ?? DEFAULT_PORT;
  let server: http.Server | null = null;
  // The previous dashboard may still be closing and using the port: try for two seconds
  for (let i = 0; i < 8 && !server; i++) server = await open(wanted).catch(() => new Promise<null>((r) => setTimeout(() => r(null), 250)));
  // Another program uses that port: take any free one
  const running = (server ??= await open(0));
  const me = { port: (running.address() as { port: number }).port, token: dashboard.token, pid: process.pid };
  await writeRunning(me);

  // Count ticks and not hours: while the computer sleeps there are no ticks, so sleep does not close Recall
  const timer = setInterval(async () => {
    const step = updater.state().step;
    if (step === "downloading" || step === "verifying" || step === "restarting") quiet = 0;
    const r = await readRunning();
    // Another dashboard has replaced this one
    if (r && (r.port !== me.port || r.token !== me.token)) return end();
    if (++quiet >= QUIET_TICKS) await end();
  }, tick);

  // Stop accepting requests now, and end the process when the open ones have got their answer
  async function end() {
    if (ending) return;
    ending = true;
    await idle();
    // An update is replacing the program file: stopping now could leave no Recall installed
    while (updater.state().step === "verifying") await new Promise((r) => setTimeout(r, 50));
    if (updater.state().step === "restarting") return;
    clearInterval(timer);
    running.close(() => exit());
    setTimeout(() => running.closeAllConnections(), 1000).unref();
  }

  async function restart() {
    clearInterval(timer);
    try {
      await withStartLock(async () => {
        running.closeAllConnections();
        await new Promise((r) => running.close(r));
        const next = await startOrGoBack(launch, target, updater.state().latest ?? "", { RECALL_UPDATED_FROM: VERSION, RECALL_UPDATE_UNDONE: undefined });
        if (!next) await showProblem(null, settings.lang ?? systemLang());
        // The open page is waiting on the old address, so open a new one
        else if (next.port !== me.port) openBrowser(urlOf(next));
      });
    } catch (e) {
      await logError("restart", e);
    }
    exit();
  }

  updater.start();
  return running;
}
