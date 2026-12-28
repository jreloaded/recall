// Opens the dashboard in the browser. Only one runs: a second double-click reopens the first one
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import http from "node:http";
import path from "node:path";
import { Launch } from "../computer/apps.js";
import { installedExe, isSea, openBrowser, runAndWait } from "../computer/install.js";
import { activeFolder, activeLang } from "../computer/active.js";
import { DEFAULT_PORT, adoptSettings, legacyFile, loadSettings } from "../computer/settings.js";
import { RELEASES_API, Updater, newer } from "../computer/update.js";
import { Lang, systemLang } from "../memory/labels.js";
import { FolderStore } from "../store/folder.js";
import { inHome } from "../store/home.js";
import { withLock } from "../store/lock.js";
import { repairMove } from "../computer/relocate.js";
import { VERSION } from "../version.js";
import { type Dashboard, idle } from "./dashboard.js";
import { HOST, startHttp } from "./http.js";

interface Running {
  port: number;
  token: string;
}

const readRunning = (file: string) =>
  fs
    .readFile(file, "utf8")
    .then((t) => JSON.parse(t) as Running)
    .catch(() => null);

// Is a dashboard from an earlier double-click still answering? An older one does not count: it would
// show the old page and save the old way
function alive(r: Running): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get({ host: HOST, port: r.port, path: "/api/state", headers: { "x-recall-token": r.token }, timeout: 1500 }, (res) => {
      let text = "";
      res.on("data", (c) => (text += c)).on("end", () => {
        try {
          resolve(res.statusCode === 200 && !newer(VERSION, JSON.parse(text).version));
        } catch {
          resolve(false);
        }
      });
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

const RESTARTING: Record<Lang, string> = {
  en: "Recall is updating, it restarts in this window.",
  it: "Recall si sta aggiornando e si riavvia in questa finestra.",
};

const MESSAGES: Record<Lang, (url: string) => string> = {
  en: (url) =>
    `Recall is open in your browser. If it did not open, paste this address there:\n\n  ${url}\n\nKeep this window open while you use the dashboard, and close it when you are done:\nyour connected apps keep using Recall without it.`,
  it: (url) =>
    `Recall è aperto nel browser. Se non si è aperto, incolla lì questo indirizzo:\n\n  ${url}\n\nLascia aperta questa finestra mentre usi la dashboard, e chiudila quando hai finito:\nle app collegate continuano a usare Recall anche senza.`,
};

// browser: false when someone else shows the page (the Tauri window, or a test).
// resume: started by an update, so take over the address the page already has
export async function openDashboard(launch: Launch, browser = true, resume = false): Promise<http.Server | null> {
  await adoptSettings();
  // Before the first page: a move that died left the settings on a folder that is gone
  await withLock(repairMove);
  const settings = await loadSettings();
  const lang = settings.lang ?? systemLang();
  const file = inHome("dashboard.json");

  let before = await readRunning(file);
  const old = legacyFile();
  // Restarted by 0.11.0, which kept the address next to the old settings
  if (resume && !before && old) before = await readRunning(path.join(path.dirname(old), "dashboard.json"));
  if (!resume && before && (await alive(before))) {
    const url = `http://${HOST}:${before.port}/#t=${before.token}`;
    if (browser) openBrowser(url);
    console.log(MESSAGES[lang](url));
    return null;
  }

  const dashboard: Omit<Dashboard, "mcpUrl"> = { token: randomBytes(24).toString("hex"), launch };
  let running: http.Server | null = null;
  // Only the single-file build replaces itself; the others just hear that a new version is out.
  // Made before the server starts: a page reloaded right after an update asks for it at once
  dashboard.updater = new Updater({
    api: process.env.RECALL_UPDATE_API ?? RELEASES_API,
    current: VERSION,
    target: isSea() ? installedExe() : null,
    mode: async () => (await loadSettings().catch(() => null))?.updates ?? "auto",
    idle,
    updatedFrom: process.env.RECALL_UPDATED_FROM ?? null,
    // Returns at once, so the request that asked for it still gets its answer
    restart: async () => {
      setTimeout(() => {
        const server = running;
        if (!server) return;
        console.log(RESTARTING[lang]);
        server.closeAllConnections();
        server.close((e) => {
          if (!e) runAndWait(installedExe(), ["dashboard", "--no-browser", "--resume"], { ...process.env, RECALL_UPDATED_FROM: VERSION });
        });
      }, 300);
    },
  });
  const start = (port: number) => startHttp(new FolderStore(activeFolder()), () => activeLang(), port, dashboard);
  if (resume && before) {
    // The old process has just let go of the port: give it up to 5 seconds
    const token = dashboard.token;
    dashboard.token = before.token;
    for (let i = 0; i < 20 && !running; i++) running = await start(before.port).catch(() => new Promise<null>((r) => setTimeout(() => r(null), 250)));
    if (!running) dashboard.token = token;
  }
  // The usual port may be taken (maybe by recall --http): any free one will do
  running ??= await start(settings.port ?? DEFAULT_PORT).catch(() => start(0));
  const server = running;
  const port = (server.address() as { port: number }).port;
  const token = dashboard.token;
  // Only this user may read the token: on a shared Mac or Linux the home folder can be open to others
  await fs.writeFile(file, JSON.stringify({ port, token }) + "\n", { encoding: "utf8", mode: 0o600 });
  const url = `http://${HOST}:${port}/#t=${token}`;
  // After an update the open page waits on the old address: if that was taken, show the new one
  if (browser || (resume && before?.port !== port)) openBrowser(url);
  console.log(MESSAGES[lang](url));

  dashboard.updater.start();
  return server;
}
