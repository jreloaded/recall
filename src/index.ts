#!/usr/bin/env node
import { promises as fs, fstatSync } from "node:fs";
import path from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./mcp/server.js";
import { VERSION } from "./version.js";
import { FolderStore } from "./store/folder.js";
import { openRecall } from "./web/open.js";
import { serveDashboard } from "./web/serve.js";
import { trial } from "./web/trial.js";
import { LANGS } from "./memory/labels.js";
import { Kb } from "./memory/kb.js";
import { applyMigration, describePlan, planMigration } from "./memory/migrate.js";
import { ensureBaseFiles, initIfEmpty } from "./memory/templates.js";
import { setup } from "./computer/setup.js";
import { activeFolder, activeLang } from "./computer/active.js";
import { logError } from "./computer/errors.js";
import { DEFAULT_PORT, defaultFolder, loadSettings, settingsFile } from "./computer/settings.js";
import { HOST, startHttp } from "./web/http.js";
import { installedExe, installedIsNewer, isSea, runAndWait, selfInstall } from "./computer/install.js";
import { addLauncher } from "./computer/launcher.js";
import { selfLaunch } from "./computer/setup.js";

const usage = () => `Usage:
  recall                                       for the AI apps: serve the memory over MCP (stdio).
                                               Started by a person (double-click), it opens the dashboard
  recall serve                                 always serve over stdio
  recall dashboard [--no-browser]              open the dashboard in the browser (or just print its address)
  recall dashboard --foreground                run the dashboard in this process, with no page
  recall --http [--port <n>]                   serve it on http://${HOST}:<port>/mcp instead
  recall setup [--kb <folder>] [--lang ${LANGS.join("|")}] [--dry-run]   choose the memory folder and connect the AI apps
  recall setup --remove                        disconnect the apps again (the memory stays)
  recall migrate [--kb <folder>] [--apply]     bring a knowledge base to the standard layout
  recall --version
The folder and the language come from --kb and --lang, then RECALL_KB and RECALL_LANG, then the
settings file that setup writes (${settingsFile()}), then ${defaultFolder()} and
the computer's language. Only setup and the dashboard start a new memory.`;

// Empty values and unexpanded placeholders (an optional field left blank in an app's settings) count as absent
function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  const v = i !== -1 ? process.argv[i + 1] : undefined;
  return v && v.trim() && !v.startsWith("--") && !v.startsWith("${") ? v : undefined;
}

// A person started Recall, not an app: an app always talks through a pipe, a person has a terminal or,
// with a double-click, nothing at all
function byPerson(): boolean {
  try {
    return fstatSync(0).isCharacterDevice();
  } catch {
    return true;
  }
}

async function main() {
  if (process.argv.includes("--version")) {
    // An update runs the downloaded file, still named .new, with --version. Test it on a fake memory too
    if (isSea() && process.execPath.endsWith(".new")) await trial();
    console.log(VERSION);
    return;
  }
  if (process.argv.includes("--help")) {
    console.log(usage());
    return;
  }

  const fixed = arg("kb") ?? process.env.RECALL_KB;
  // Language of the few labels and base files Recall writes; the model writes everything else
  const lang = arg("lang") ?? process.env.RECALL_LANG;
  const command = process.argv[2];

  if (command === "setup") {
    const remove = process.argv.includes("--remove");
    const dryRun = process.argv.includes("--dry-run");
    const folder = path.resolve(fixed ?? (await loadSettings()).kb ?? defaultFolder());
    const opts = await activeLang(lang);
    if (!remove && !dryRun) {
      // The one command that starts a memory, together with the button in the dashboard
      await fs.mkdir(folder, { recursive: true });
      await initIfEmpty(new Kb(new FolderStore(folder)), opts.lang);
    }
    console.log(await setup({ kbFolder: folder, lang: opts.lang, remove, dryRun }));
    return;
  }

  if (command === "dashboard" && process.argv.includes("--foreground")) {
    await serveDashboard({ launch: isSea() ? { command: installedExe(), args: [] } : selfLaunch(), target: isSea() ? installedExe() : null, exit: () => process.exit() });
    return;
  }
  if (command === "dashboard" || (command === undefined && byPerson())) {
    // A newer Recall is already installed: open that one
    if (isSea() && (await installedIsNewer())) return runAndWait(installedExe(), process.argv.slice(2));
    const install = async () => {
      if (!isSea()) return { launch: selfLaunch(), target: null };
      const target = await selfInstall();
      return { launch: { command: target, args: [] }, target };
    };
    const opened = await openRecall({ install, browser: !process.argv.includes("--no-browser"), resume: process.argv.includes("--resume") });
    if (!opened) process.exitCode = 1;
    // Recall works the same without its entry among the apps
    if (isSea()) await addLauncher(installedExe()).catch((e) => console.error(`Recall is not among your apps: ${(e as Error).message}`));
    return;
  }

  const store = new FolderStore(activeFolder(fixed));
  const opts = () => activeLang(lang);

  if (command === "migrate") {
    const kb = new Kb(store);
    const plan = await planMigration(kb);
    console.log(describePlan(plan));
    if (!process.argv.includes("--apply")) {
      console.log("\nNothing changed yet. Run again with --apply to move the pages and add the missing base files.");
      return;
    }
    await applyMigration(kb, plan);
    const created = await ensureBaseFiles(kb, (await opts()).lang);
    console.log(`\nDone: ${plan.moves.length} pages moved${created.length ? `, created ${created.join(", ")}` : ""}. Links keep working, they point to page names.`);
    return;
  }

  if (process.argv.includes("--http")) {
    const port = Number(arg("port") ?? (await loadSettings()).port ?? DEFAULT_PORT);
    await startHttp(store, opts, port).catch((e) => {
      throw e.code === "EADDRINUSE" ? new Error(`Port ${port} is taken, maybe by the dashboard. Choose another one with --port.`) : e;
    });
    console.error(`Recall ${VERSION} serving on http://${HOST}:${port}/mcp`);
    return;
  }

  // stdout belongs to the MCP protocol, so anything for humans goes to stderr
  const server = createServer(store, opts, logError);
  await server.connect(new StdioServerTransport());
  console.error(`Recall ${VERSION} is ready`);
}

main().catch(async (e) => {
  await logError("start", e);
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
