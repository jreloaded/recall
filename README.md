# Recall

Recall gives your AI apps one shared memory. Tell Claude something today, and Cursor or ChatGPT can look it up tomorrow, because they all read and write the same folder of notes on your computer.

The notes are ordinary Markdown files. You can open them in Obsidian or any text editor, and change, move or delete them. If you stop using Recall, you keep the files.

## What it does

- Your AI apps save your decisions, preferences, facts, ideas and to-dos with their date, and look them up when they need them.
- When you change your mind, the old entry is crossed out and the new one goes below it, so the history stays.
- A dashboard in your browser shows the memory as a graph, a timeline or a list, and which app saved what.

It works with Claude Desktop, Claude Code, ChatGPT / Codex desktop, Cursor, VS Code, Antigravity, Gemini CLI, Copilot CLI, Windsurf and LM Studio. Web apps like chatgpt.com cannot reach it.

## Install

1. Download Recall for [Windows](https://github.com/jreloaded/recall/releases/latest/download/recall-windows-x64.exe), [macOS with Apple Silicon](https://github.com/jreloaded/recall/releases/latest/download/recall-macos-arm64) or [Linux](https://github.com/jreloaded/recall/releases/latest/download/recall-linux-x64).
2. Open it. A page in your browser asks where to keep the memory and which AI apps to connect.
3. Restart those apps: close them completely, then open them again.

Recall is not signed yet, so Windows and macOS warn you the first time. The [install guide](docs/install.md) shows what to press on each system, and how to open Recall from the terminal on macOS and Linux.

## Where the idea comes from

The memory follows the [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) pattern by Andrej Karpathy: instead of searching your documents again at every question, the AI keeps a wiki of linked Markdown pages up to date, next to the original sources, which it never edits. Recall adds dated entries of a known kind (decision, preference, fact, idea, to-do), the same layout for every memory, and a way for several AI apps to share it.

## Privacy

The memory stays in your folder, and Recall has no account and no server of its own. The dashboard contacts GitHub once a day to look for a new version; you can turn that off in the settings.

The AI apps you connect send what they read to their own provider, like the rest of the chat. Don't keep passwords or keys in the memory.

## For developers

Recall is an [MCP](https://modelcontextprotocol.io) server written in TypeScript. It runs over stdio, or over HTTP on your own computer. The [install guide](docs/install.md#from-a-terminal) lists the commands and how to run it from the source, [docs/architecture.md](docs/architecture.md) shows how it is built, and [docs/kb-format.md](docs/kb-format.md) describes the format of the memory.

## License

Apache-2.0
