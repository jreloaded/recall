// What happens when a person, not an AI app, starts Recall (a double-click on the downloaded file):
// Recall copies itself to a fixed folder, so the apps never point at Downloads
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { VERSION } from "../version.js";
import { cleanOld, newer, oldName, versionOf } from "./update.js";

// True inside the single-file build. getBuiltinModule keeps this working in the plain Node build too
export function isSea(): boolean {
  try {
    const sea = process.getBuiltinModule?.("node:sea") as { isSea(): boolean } | undefined;
    return !!sea?.isSea();
  } catch {
    return false;
  }
}

export function installDir(): string {
  if (process.env.RECALL_INSTALL_DIR) return path.resolve(process.env.RECALL_INSTALL_DIR);
  const home = os.homedir();
  if (process.platform === "win32") return path.join(process.env.LOCALAPPDATA ?? path.join(home, "AppData", "Local"), "Programs", "Recall");
  if (process.platform === "darwin") return path.join(home, "Library", "Application Support", "Recall", "bin");
  return path.join(process.env.XDG_DATA_HOME ?? path.join(home, ".local", "share"), "recall", "bin");
}

export function installedExe(): string {
  return path.join(installDir(), process.platform === "win32" ? "recall.exe" : "recall");
}

function same(a: string, b: string): boolean {
  const norm = (p: string) => (process.platform === "linux" ? path.resolve(p) : path.resolve(p).toLowerCase());
  return norm(a) === norm(b);
}

// Copies this executable to its fixed place and returns that path
export async function selfInstall(): Promise<string> {
  const target = installedExe();
  // Copies left by earlier updates, once no AI app runs them any more
  await cleanOld(installDir());
  if (same(process.execPath, target)) return target;
  await fs.mkdir(installDir(), { recursive: true });
  // On Windows an exe in use cannot be overwritten, but it can be renamed out of the way
  const old = oldName(target);
  await fs.rename(target, old).catch(() => undefined);
  try {
    await fs.copyFile(process.execPath, target);
  } catch (e) {
    // Put the working copy back, or every app would point at a missing file
    await fs.rename(old, target).catch(() => undefined);
    throw e;
  }
  if (process.platform !== "win32") await fs.chmod(target, 0o755);
  await fs.rm(old, { force: true }).catch(() => undefined);
  return target;
}

// An old downloaded file must not put an older Recall back for every AI app
export async function installedIsNewer(run = versionOf): Promise<boolean> {
  const exe = installedExe();
  if (same(process.execPath, exe) || !(await fs.stat(exe).catch(() => null))) return false;
  const v = await run(exe);
  return !!v && newer(v, VERSION);
}

// Starts another Recall in this same window and ends when it ends: the window the person was told
// to keep open stays the one that runs the dashboard
export function runAndWait(exe: string, args: string[], env?: NodeJS.ProcessEnv): void {
  const child = spawn(exe, args, { stdio: "inherit", env, windowsHide: false });
  child.on("exit", (code) => process.exit(code ?? 0));
  child.on("error", (e) => {
    console.error(e.message);
    process.exit(1);
  });
}

export function openBrowser(url: string) {
  const [cmd, args] =
    process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  try {
    spawn(cmd, args, { detached: true, stdio: "ignore", windowsHide: true }).unref();
  } catch {
    // No browser to open: the address is printed anyway
  }
}
