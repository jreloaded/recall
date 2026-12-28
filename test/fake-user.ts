// A made-up user, with a home folder of its own and nothing of the real one: for what depends on
// where Recall keeps things when nobody says otherwise
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const VARS = ["RECALL_HOME", "RECALL_SETTINGS", "RECALL_KB", "USERPROFILE", "HOME", "APPDATA", "LOCALAPPDATA", "XDG_CONFIG_HOME", "XDG_DATA_HOME"];

export function fakeUser(): { home: string; oldSettings: string; newSettings: string; leave: () => void } {
  const saved = Object.fromEntries(VARS.map((k) => [k, process.env[k]]));
  const home = mkdtempSync(path.join(os.tmpdir(), "recall-user-"));
  for (const k of VARS) delete process.env[k];
  process.env.USERPROFILE = process.env.HOME = home;
  process.env.APPDATA = path.join(home, "AppData", "Roaming");
  process.env.LOCALAPPDATA = path.join(home, "AppData", "Local");
  const old = { win32: ["AppData", "Roaming", "Recall"], darwin: ["Library", "Application Support", "Recall"] }[process.platform as string] ?? [".config", "recall"];
  return {
    home,
    oldSettings: path.join(home, ...old, "settings.json"),
    newSettings: path.join(home, ".recall", "settings.json"),
    leave: () => {
      for (const k of VARS) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]);
      rmSync(home, { recursive: true, force: true });
    },
  };
}
