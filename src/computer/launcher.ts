// Puts Recall among the computer's apps, with its icon. On macOS and Linux a program that is one
// single file cannot carry an icon, so Recall makes its own entry when it installs itself: an app
// in the person's Applications folder on macOS, a line in the apps menu on Linux, a shortcut in the
// Start menu on Windows
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { ICON } from "../icon.js";

const run = promisify(execFile);

export function appsDir(): string {
  if (process.platform === "win32") return path.join(process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming"), "Microsoft", "Windows", "Start Menu", "Programs");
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
Terminal=false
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
  if (platform === "win32") {
    const lnk = path.join(apps, "Recall.lnk");
    if (await fs.stat(lnk).catch(() => null)) return;
    await fs.mkdir(apps, { recursive: true });
    // The paths go through the environment, so no character in them can break the command.
    // shortcut: Windows' own tool knows only the letters of the system's language, use IShellLinkW if a user name breaks it
    const make = "$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:RECALL_LNK); $s.TargetPath = $env:RECALL_EXE; $s.Arguments = 'dashboard'; $s.Save()";
    await run("powershell", ["-NoProfile", "-NonInteractive", "-Command", make], { windowsHide: true, env: { ...process.env, RECALL_LNK: lnk, RECALL_EXE: exe } });
  }
  if (platform === "darwin") {
    const app = path.join(apps, "Recall.app");
    // The command ends as soon as the page is open. "|| true" stops macOS from adding its own error
    // message, because Recall already shows a page that explains the error
    // An app does not get the PATH of the terminal, and the claude command is often in one of these two
    const script = `do shell script "PATH=$PATH:/opt/homebrew/bin:/usr/local/bin " & quoted form of ${JSON.stringify(exe)} & " dashboard || true"`;
    // The note says which script the app was made with. The app made by 0.12.0 opened Terminal and has no
    // note, so it is replaced
    const note = path.join(here, "launcher.txt");
    if ((await fs.stat(app).catch(() => null)) && (await fs.readFile(note, "utf8").catch(() => "")) === script) return;
    const made = path.join(here, "Recall.app");
    const icon = path.join(here, "recall.png");
    await fs.writeFile(icon, png());
    // What a start closed halfway may have left
    await fs.rm(made, { recursive: true, force: true });
    // osacompile comes with macOS and puts a native program in the app. With only a script inside,
    // a Mac with Apple Silicon may ask to install Rosetta
    await run("osacompile", ["-o", made, "-e", script]);
    const setIcon = `ObjC.import("AppKit");
function run(a) {
  const image = $.NSImage.alloc.initWithContentsOfFile(a[0]);
  if (!$.NSWorkspace.sharedWorkspace.setIconForFileOptions(image, a[1], 0)) throw new Error("The icon was not set");
}`;
    await run("osascript", ["-l", "JavaScript", "-e", setIcon, icon, made]);
    // Moved only when complete, so an app with no icon never stays there
    await fs.mkdir(apps, { recursive: true });
    await fs.rm(app, { recursive: true, force: true });
    await fs.rename(made, app);
    await fs.writeFile(note, script);
  }
}
