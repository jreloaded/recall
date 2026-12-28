// The folder for everything that is Recall's own and not the memory: settings, lock, notes.
// In the home folder, because Windows can give an app a private copy of AppData
import { mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export function homeDir(): string {
  const { RECALL_HOME, RECALL_SETTINGS } = process.env;
  const dir = RECALL_HOME ? path.resolve(RECALL_HOME) : RECALL_SETTINGS ? path.dirname(path.resolve(RECALL_SETTINGS)) : path.join(os.homedir(), ".recall");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export const inHome = (name: string) => path.join(homeDir(), name);
