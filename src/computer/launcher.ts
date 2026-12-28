// Puts Recall among the computer's apps, with its icon. On macOS and Linux a program that is one
// single file cannot carry an icon, so Recall makes its own entry when it installs itself: an app
// in the person's Applications folder on macOS, a line in the apps menu on Linux. Windows needs
// nothing here: the icon is inside recall.exe
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { ICON } from "../icon.js";

const run = promisify(execFile);

export function appsDir(): string {
  if (process.platform === "darwin") return path.join(os.homedir(), "Applications");
  return path.join(process.env.XDG_DATA_HOME ?? path.join(os.homedir(), ".local", "share"), "applications");
}

export function desktopEntry(exe: string, icon: string): string {
  // The format escapes twice: once for the quotes around the program, once for the file. % starts a code
  const program = exe.replace(/[\\"`$]/g, "\\$&").replace(/\\/g, "\\\\").replace(/%/g, "%%");
  return `[Desktop Entry]
Type=Application
Name=Recall
Comment=One memory for your AI apps
Comment[it]=Una memoria per le tue app di IA
Exec="${program}" dashboard
Icon=${icon}
Terminal=true
Categories=Utility;
`;
}

// The PNG is packed in the single-file build for macOS (scripts/build-exe.mjs)
const macIcon = () => Buffer.from((process.getBuiltinModule("node:sea") as typeof import("node:sea")).getRawAsset("mac.png") as ArrayBuffer);

export async function addLauncher(exe: string, apps = appsDir(), platform: string = process.platform, png = macIcon): Promise<void> {
  const here = path.dirname(exe);
  if (platform === "linux") {
    const icon = path.join(here, "recall.svg");
    await fs.writeFile(icon, ICON);
    await fs.mkdir(apps, { recursive: true });
    await fs.writeFile(path.join(apps, "recall.desktop"), desktopEntry(exe, icon));
  }
  if (platform === "darwin") {
    const app = path.join(apps, "Recall.app");
    if (await fs.stat(app).catch(() => null)) return;
    const made = path.join(here, "Recall.app");
    const icon = path.join(here, "recall.png");
    await fs.writeFile(icon, png());
    // What a start closed halfway may have left
    await fs.rm(made, { recursive: true, force: true });
    // osacompile comes with macOS and puts a native program in the app. With only a script inside,
    // a Mac with Apple Silicon may ask to install Rosetta. Opened in Terminal, Recall sees a person
    await run("osacompile", ["-o", made, "-e", `do shell script "open -a Terminal " & quoted form of ${JSON.stringify(exe)}`]);
    const setIcon = `ObjC.import("AppKit");
function run(a) {
  const image = $.NSImage.alloc.initWithContentsOfFile(a[0]);
  if (!$.NSWorkspace.sharedWorkspace.setIconForFileOptions(image, a[1], 0)) throw new Error("The icon was not set");
}`;
    await run("osascript", ["-l", "JavaScript", "-e", setIcon, icon, made]);
    // Moved only when complete, so an app with no icon never stays there
    await fs.mkdir(apps, { recursive: true });
    await fs.rename(made, app);
  }
}
