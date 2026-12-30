// One settings file per user, read by every way Recall starts (the AI apps, the desktop app, the
// terminal). The apps only know where recall is, so changing the memory folder here changes it
// for all of them at once
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { appData } from "./apps.js";
import { ToolError } from "../memory/kb.js";
import { LANGS, Lang } from "../memory/labels.js";
import { inHome } from "../store/home.js";
import { patient, withLock } from "../store/lock.js";

export interface Settings {
  kb?: string;
  lang?: Lang;
  port?: number;
  // Where the dashboard graph opens: all pages, or around the last changed one
  graphStart?: "all" | "last";
  // How the dashboard handles a new version; missing means "auto"
  updates?: UpdateMode;
  // How the dashboard looks; missing means DEFAULT_THEME, "auto" is the light or dark of the computer
  theme?: Theme;
  // Where the memory was before the last move. A 0.11.0 connected with --kb can create a new memory there
  oldKb?: string;
  // Set by the first start after 0.11.0: apps still open run that version, which ignores the lock
  restartApps?: boolean;
  // A version that did not start and was undone: automatic updates leave it alone
  failedUpdate?: string;
}

// null removes a key
export type SettingsPatch = { [K in keyof Settings]?: Settings[K] | null };

export type UpdateMode = "auto" | "notify" | "off";
export const UPDATE_MODES: UpdateMode[] = ["auto", "notify", "off"];

export type Theme = "auto" | "light" | "dark" | "retro";
export const THEMES: Theme[] = ["auto", "light", "dark", "retro"];
export const DEFAULT_THEME: Theme = "retro";

export const defaultFolder = () => path.join(os.homedir(), "Documents", "Recall");
export const DEFAULT_PORT = 7437;

export function settingsFile(): string {
  return process.env.RECALL_SETTINGS ? path.resolve(process.env.RECALL_SETTINGS) : inHome("settings.json");
}

// Where Recall kept its settings up to 0.11.0. Null when the environment says where they are
export function legacyFile(): string | null {
  if (process.env.RECALL_SETTINGS || process.env.RECALL_HOME) return null;
  // Linux folders under ~/.config are lowercase by habit
  return path.join(appData(), process.platform === "linux" ? "recall" : "Recall", "settings.json");
}

// Null only when there is no file. One that is there and cannot be read is an error: going on without
// it would save in the wrong folder
async function textOf(file: string): Promise<string | null> {
  try {
    return await patient(() => {
      try {
        return readFileSync(file, "utf8");
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw e;
      }
    });
  } catch (e) {
    throw new ToolError(`Recall cannot read ${file}: another program may be using it. Try again.`, { cause: e });
  }
}

// A missing file means "not set up yet". A broken one is an error: we never guess or overwrite
export async function loadSettings(): Promise<Settings> {
  let file = settingsFile();
  let raw = await textOf(file);
  const old = legacyFile();
  if (raw === null && old) raw = await textOf((file = old));
  if (raw === null) return {};
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(raw);
  } catch {
    throw new Error(`${file} is not valid JSON: fix it or delete it`);
  }
  const s: Settings = {};
  if (typeof j.kb === "string" && j.kb.trim()) s.kb = j.kb;
  if (LANGS.includes(j.lang as Lang)) s.lang = j.lang as Lang;
  if (Number.isInteger(j.port) && (j.port as number) > 0 && (j.port as number) < 65536) s.port = j.port as number;
  if (j.graphStart === "all" || j.graphStart === "last") s.graphStart = j.graphStart;
  if (UPDATE_MODES.includes(j.updates as UpdateMode)) s.updates = j.updates as UpdateMode;
  if (THEMES.includes(j.theme as Theme)) s.theme = j.theme as Theme;
  if (j.restartApps === true) s.restartApps = true;
  if (typeof j.oldKb === "string" && j.oldKb) s.oldKb = j.oldKb;
  if (typeof j.failedUpdate === "string") s.failedUpdate = j.failedUpdate;
  return s;
}

// The caller holds the lock. The old settings file is updated too, so a 0.11.0 that is still running
// opens the same memory
export async function writeSettings(patch: SettingsPatch): Promise<Settings> {
  const next = Object.fromEntries(Object.entries({ ...(await loadSettings()), ...patch }).filter(([, v]) => v !== null)) as Settings;
  const put = async (file: string) => {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify(next, null, 2) + "\n", { flush: true });
    await patient(() => renameSync(`${file}.tmp`, file));
  };
  await put(settingsFile());
  const old = legacyFile();
  if (old && existsSync(old)) await put(old).catch(() => undefined);
  return next;
}

export function saveSettings(patch: SettingsPatch): Promise<Settings> {
  return withLock(() => writeSettings(patch));
}

// Called only when the user starts Recall, not an AI app: the app may run in a sandbox, where the old
// settings folder can be a private copy
export async function adoptSettings(): Promise<void> {
  const old = legacyFile();
  if (old && !existsSync(settingsFile()) && existsSync(old)) await saveSettings({ restartApps: true });
}
