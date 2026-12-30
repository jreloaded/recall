// The dashboard that is running: where it answers, how to ask it to quit, how to start one in the
// background. Its address is in dashboard.json and stays the same from one start to the next, so a
// page left open works again
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import type { Launch } from "../computer/apps.js";
import { goBack, settle } from "../computer/update.js";
import { inHome } from "../store/home.js";
import { HOST } from "./http.js";

export interface Running {
  port: number;
  token: string;
  pid: number;
}

const file = () => inHome("dashboard.json");
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function readRunning(from = file()): Promise<Running | null> {
  try {
    const r = JSON.parse(await fs.readFile(from, "utf8")) as Running;
    return Number.isInteger(r.port) && typeof r.token === "string" && r.token ? r : null;
  } catch {
    return null;
  }
}

// Only this user may read the token: on a shared Mac or Linux the home folder can be open to others
export const writeRunning = (r: Running) => fs.writeFile(file(), JSON.stringify(r) + "\n", { encoding: "utf8", mode: 0o600 });

export const urlOf = (r: Running) => `http://${HOST}:${r.port}/#t=${r.token}`;

const ask = (r: Running, method: string, path: string, ms: number) =>
  fetch(`http://${HOST}:${r.port}${path}`, { method, headers: { "x-recall-token": r.token }, signal: AbortSignal.timeout(ms) }).catch(() => null);

// The version of the dashboard at that address, or null. Versions up to 0.12.0 have no /api/ping, so
// they give null too
export async function ping(r: Running): Promise<string | null> {
  const res = await ask(r, "GET", "/api/ping", 3000);
  const j = res?.ok ? ((await res.json().catch(() => null)) as { version?: string } | null) : null;
  return j?.version ?? null;
}

// Returns false when it is still running: it finishes its work first, and moving a memory takes minutes
export async function quit(r: Running): Promise<boolean> {
  if (!(await ask(r, "POST", "/api/quit", 10000))?.ok) return !(await ping(r));
  for (let i = 0; i < 50 && (await ping(r)); i++) await sleep(100);
  return !(await ping(r));
}

// Null when it does not answer in time. A slow disk with an antivirus needs a while the first time
export async function start(launch: Launch, env: NodeJS.ProcessEnv = {}, wait = 30000): Promise<Running | null> {
  // Run it in the home folder, or it would keep in use the folder it was opened from (a USB stick, Downloads)
  const child = spawn(launch.command, [...launch.args, "dashboard", "--foreground"], { cwd: os.homedir(), detached: true, stdio: "ignore", windowsHide: true, env: { ...process.env, ...env } });
  let gone = false;
  child.on("error", () => (gone = true)).on("exit", () => (gone = true));
  child.unref();
  for (const end = Date.now() + wait; !gone && Date.now() < end; await sleep(100)) {
    const r = await readRunning();
    if (r?.pid === child.pid && (await ping(r!))) return r;
  }
  child.kill();
  return null;
}

// target: the installed file, null when Recall does not update itself. version: the one being started
export async function startOrGoBack(launch: Launch, target: string | null, version: string, env: NodeJS.ProcessEnv = {}): Promise<Running | null> {
  const r = await start(launch, env);
  if (!target) return r;
  if (r) return await settle(target), r;
  return (await goBack(target)) ? start(launch, { RECALL_UPDATED_FROM: undefined, RECALL_UPDATE_UNDONE: version }) : null;
}
