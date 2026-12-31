# Installing Recall

Recall runs on your computer and keeps your memory in a folder you choose. It works on Windows, macOS and Linux, and you do not need to install anything else: Recall is a single file with everything inside.

It connects Claude Desktop, Claude Code, ChatGPT / Codex desktop, Cursor, VS Code, Antigravity, Gemini CLI, Copilot CLI, Windsurf and LM Studio. Every app uses the same memory: they all read and write the same folder.

## Install

### Windows

1. Download [recall-windows-x64.exe](https://github.com/jreloaded/recall/releases/latest/download/recall-windows-x64.exe).
2. Double-click it. Windows may say "Windows protected your PC": Recall is free software and not signed yet, so click "More info", then "Run anyway".
3. Recall opens its page in your browser. Choose where to keep the memory (`Documents\Recall` is fine), check the AI apps to connect, and click Start.
4. Restart the apps you connected. Recall is there from the next chat.

Recall copies itself to `%LOCALAPPDATA%\Programs\Recall`, so you can delete the downloaded file. It also adds itself to the Start menu: from then on open it from there, or type `recall` in the Windows search. On versions before Windows 11 24H2 a black window shows for a moment when Recall opens.

### macOS (Apple Silicon)

1. Download [recall-macos-arm64](https://github.com/jreloaded/recall/releases/latest/download/recall-macos-arm64).
2. Open Terminal (Cmd+Space, type `Terminal`, Enter) and paste:

   ```
   chmod +x ~/Downloads/recall-macos-arm64 && ~/Downloads/recall-macos-arm64
   ```

3. macOS blocks it the first time because Recall is not signed yet. Open System Settings, Privacy & Security, scroll down, click "Allow Anyway", then paste the line again and choose "Open".
4. Recall opens its page in your browser: continue from step 3 of Windows.

Recall copies itself to `~/Library/Application Support/Recall/bin` and adds Recall, with its icon, to the Applications folder in your home. From then on open it from there or with Spotlight. You can close Terminal.

### Linux

1. Download [recall-linux-x64](https://github.com/jreloaded/recall/releases/latest/download/recall-linux-x64).
2. In a terminal:

   ```
   chmod +x ~/Downloads/recall-linux-x64 && ~/Downloads/recall-linux-x64
   ```

3. Recall opens its page in your browser: continue from step 3 of Windows.

Recall copies itself to `~/.local/share/recall/bin` and adds itself, with its icon, to the apps menu. From then on open it from there.

## The dashboard

Open Recall from the Start menu on Windows, or from your apps on macOS and Linux, whenever you want to:

- see where your memory is and how many pages it has;
- change folder: if the new folder is empty Recall can move your memory there (your apps can stay open while it does), or start a new one. It never mixes two memories;
- follow the history of your memory on the timeline: the line is what holds, above it are the ideas and to-dos still open, below it the choices you dropped and what replaced them. Drag the date to see what your memory said on a past day;
- change the language of the pages Recall creates;
- pick a theme: Nexus (the one you start with), automatic, light or dark;
- connect or disconnect each AI app with a switch;
- copy the command for Claude Code, when Recall does not find `claude` on your computer and cannot show a switch.

When you are done, click Quit, or just close the page: Recall ends by itself about 5 minutes later. Your connected apps keep using the memory either way. A page left open says that Recall is closed, and starts again by itself when you open Recall.

After connecting or disconnecting an app, quit it completely, also from the icon near the clock, and open it again. A change of folder or language needs no restart.

The settings are in `settings.json`, in the `.recall` folder of your home (`%USERPROFILE%\.recall` on Windows, `~/.recall` on macOS and Linux). Up to 0.11.0 they were in `%APPDATA%\Recall`, `~/Library/Application Support/Recall` or `~/.config/recall`: Recall brings them over the first time you open the dashboard, and keeps the old file up to date for apps that still run the old version. The apps only know where Recall is, so when the folder changes they all follow. Recall keeps a copy of each app settings file it changes, next to the original, named `<file>.before-recall`.

## Updating

- The single-file Recall updates itself from the dashboard. It checks once a day, and you choose in Settings, Updates: automatic, notify only, or off. "Check for updates" at the top of the dashboard checks right away, and installs only if you say so. With automatic updates it downloads the new version by itself, and asks before it restarts while the dashboard is open. Every new version is first tried on a made-up memory, and installed only if it works. If it still does not start after that, Recall goes back to the version you had and tells you. After an update, restart your connected apps: until then they run the previous version.
- You can still download the new file and open it: it replaces the installed copy. An older file never replaces a newer installed one: Recall opens the installed one instead.
- Up to 0.8.1 Claude Desktop used a separate extension. If you installed it, remove it in Claude Desktop, Settings, Extensions, then turn on Claude Desktop in the dashboard.

## From a terminal

The installed Recall also takes commands. Run it with its full path, for example `& "$env:LOCALAPPDATA\Programs\Recall\recall.exe" setup` in PowerShell, or `~/.local/share/recall/bin/recall setup` on Linux.

- `setup [--kb <folder>] [--lang en|it] [--dry-run]` chooses the folder and connects every app it finds; `setup --remove` disconnects them. The memory is not touched.
- `dashboard` opens the dashboard and ends, while the dashboard goes on in the background; `dashboard --foreground` runs it in the terminal, without opening the page. `serve` always serves over stdio.
- `--http [--port <n>]` serves the memory on `http://127.0.0.1:7437/mcp` for tools that connect to a URL, until you stop it. The dashboard uses the same port, so to have both add `--port 7438`. Recall answers only requests from your own computer, but asks for no password: every program on it can read and change the memory at that address. Up to 0.12.0 the dashboard served this address too.
- `--kb` and `RECALL_KB` override the folder in the settings, for example to keep two memories. An app connected this way does not follow when you move the memory from the dashboard. The folder must already hold a memory: only `setup` and the dashboard create one.

To run it from the source you need Node.js 22.13 or newer: `npm ci`, `npm run build`, `npm start`. The tests (`npm test`) also open the dashboard in Chrome or Edge, without a window, and skip that part when neither is there. `npm run check` runs almost the same checks as GitHub, on your system only: use it before a release.

Claude Code rewrites its own settings while it runs, so Recall never edits them. When the `claude` command is on the PATH or in `~/.local/bin`, the dashboard switch runs `claude mcp add` and `claude mcp remove` for you, so Claude Code writes its own settings. Otherwise copy the `claude mcp add ...` command from the dashboard, or from the output of setup.

## If something goes wrong

- **An app does not show Recall**: quit it completely (also from the menu bar or system tray) and open it again. Then open the dashboard and check the app is "Connected".
- **An app cannot be connected**: its settings file has an error that Recall will not overwrite. The message says which file; fix it in that app's settings or ask for help in an [issue](https://github.com/jreloaded/recall/issues).
- **Recall cannot find the memory**: you moved the folder by hand, or its disk is not connected. Open the dashboard: it asks where the memory is now.
- **Something else does not work**: Settings, For developers, Errors has a button that copies the error log, to paste in an issue. The log is `errors.log` in the `.recall` folder. It holds no texts, page names or paths.
- **A page says that Recall did not open**: it says what is wrong and what to do. If it happens again, attach `errors.log` to an issue.
- **The page says it has expired**: open Recall again, it gives the page a new address.

## Which apps can use a local memory

Recall is a local server: it needs an app that runs on your computer. Web apps (chatgpt.com, gemini.google.com) cannot reach it today. Support for local servers in the big consumer desktop apps is still changing:

- Claude Desktop: yes, on Windows and macOS.
- ChatGPT desktop: Recall works in the Codex chats that run on your computer. Chats that run in the cloud may not see it.
- Gemini and Copilot desktop apps: not yet on every system.

A remote version of Recall, for web and mobile apps, is planned.
