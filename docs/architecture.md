# How Recall is built

Recall is one program that runs in two ways. An AI app starts it as an engine, which reads and writes the memory for that app. The user starts it as the dashboard, a page in the browser to look at the memory and change the settings. Both work on the same folder of Markdown files. There is no database, and no service has to stay on.

This page describes version 0.13.0.

## Overview

```mermaid
flowchart TB
  user([User])
  subgraph computer [User's computer]
    direction TB
    apps[AI apps]
    engines[Recall engines<br/>one per connection]
    page[Page in the browser]
    dash[Recall dashboard<br/>127.0.0.1:7437]
    memory[(Memory folder<br/>Markdown files)]
    tech[(~/.recall<br/>settings, lock, undo notes)]
  end
  github[GitHub releases]

  user -- talks to --> apps
  user -- opens --> page
  apps -- MCP over stdio --> engines
  page -- HTTP with a token --> dash
  engines -- read and save --> memory
  dash -- reads and saves --> memory
  engines -- lock, settings --> tech
  dash -- lock, settings --> tech
  dash -- looks for a new version --> github
```

- Engines do not talk to each other or to the dashboard. They meet in two places: the memory folder, and a lock in `~/.recall` that lets one operation save at a time.
- Engines never use the network. Only the dashboard does, to look for a new version.
- The apps know only where the Recall program is. Every operation reads from `settings.json` which folder is active, so when the memory moves, the apps that are open follow it.

## Processes

| Process | Started by | Ends when | How many |
|---|---|---|---|
| Engine (`recall`, `recall serve`) | an AI app | the app closes it, quits or crashes | one for each connection an app opens |
| Opener (`recall dashboard`, or a double-click) | the user | the page is open, after about a second | one for each opening |
| Dashboard (`recall dashboard --foreground`) | the opener, in the background | the user clicks Quit, or no page asks for 5 minutes | one |
| HTTP server (`recall --http`) | the user, for tools that connect to a URL | it is stopped | as many as are started |

## Saving

One operation can change several pages, for example the page of a topic and the log. The rules that decide what to write never touch the files: they read the pages through a `Draft` and collect every change there, then `FolderStore` saves them together. To keep the memory somewhere else, another class can implement `Storage`.

```mermaid
classDiagram
  class Storage {
    <<interface>>
    +view(fn)
    +save(fn)
  }
  class Files {
    <<interface>>
    +list() string[]
    +read(rel) string
    +exists(rel) boolean
  }
  class FolderStore {
    +view(fn)
    +save(fn)
  }
  class Draft {
    +write(rel, text)
    +move(from, to)
    +remove(rel)
    +changes() Change[]
  }
  class Change {
    <<interface>>
    +rel: string
    +before: string | null
    +text: string | null
  }
  Storage <|.. FolderStore
  Files <|.. Draft
  FolderStore ..> Draft : creates
  Draft ..> Change : creates
```

The diagram shows the main members only. `view` only reads, `save` reads and saves. In a `Change`, `rel` is the page, `before` the text it had and `text` the new one.

```mermaid
sequenceDiagram
  participant A as AI app
  participant E as Engine
  participant L as .recall folder
  participant F as Memory folder
  A->>E: remember(...)
  E->>L: take the lock, or wait up to 30 seconds
  E->>F: undo a save that died halfway, if there is one
  E->>F: read the pages
  E->>E: apply the rules and collect the changes
  E->>L: write the undo note with the old texts
  loop every page
    E->>F: check that nobody changed it since it was read
    E->>F: write a new file next to it, then rename it over the page
  end
  E->>L: close the note, let the lock go
  E-->>A: Saved
```

When something goes wrong:

| Case | What happens |
|---|---|
| The process dies halfway | The system frees the lock. The next operation finds the open note and puts the old texts back. |
| The user changed a page before Recall replaced it | Recall undoes what it did, reads again and tries again, up to 5 times. |
| The user changed a page after Recall replaced it, and the save then fails | The user's text stays. The app hears "not saved", and the dashboard shows the page with the text it had before. |
| Another program holds a file | Recall tries for 1.5 seconds, then undoes the save. The app hears "not saved" with the name of the file. |
| An app rewrites a page from an old text | `read` gives a version code and `write` must send it back. If the page changed, `write` refuses and sends the current text. |

Reading takes no lock. The undo note has a number that grows at every save: if it changes while Recall is reading, it reads again, so nobody sees half a save.

## The memory folder

A new memory is created only by a click in the dashboard or by `recall setup`. If the folder is gone, because it was moved by hand or its disk is not connected, the apps get an error that says so, and the dashboard asks where the memory is. A folder that is there but that the system does not let Recall read gets a different message, because the memory may be fine.

Moving it from the dashboard works with the apps open:

```mermaid
flowchart TB
  start[Take the lock<br/>and write move.json] --> disk{Same disk?}
  disk -- yes --> rename[Rename the folder]
  disk -- no --> copy[Copy it and<br/>compare every file]
  copy -- a file changed --> copy
  copy -- all the same --> place[Put the copy<br/>in its place]
  rename --> settings[Write the new folder<br/>in settings.json]
  place --> settings
  settings --> clean[Remove from the old folder<br/>only what is identical]
```

If Recall dies on the way, the next save or the next start of the dashboard reads `move.json` and finishes the move or takes it back. Until the settings change, the old folder is the memory; after that, the new one is.

## Opening the dashboard and updating

The program the user starts is only an opener. The dashboard runs in the background, with no window.

```mermaid
flowchart TB
  open[Take the start lock] --> there{Does a dashboard<br/>answer?}
  there -- same version --> page[Open its page<br/>in the browser]
  there -- an older one --> quit[Ask it to quit] --> start
  there -- no --> start[Start one in the background]
  start --> answers{Does it answer<br/>within 30 seconds?}
  answers -- yes --> page
  answers -- no, after an update --> back[Put the previous version back<br/>and start that] --> page
  answers -- no --> problem[Open a page that says<br/>what is wrong]
```

Port and token are in `~/.recall/dashboard.json` and stay the same from one start to the next, so a page left open works again when Recall comes back. Every open page asks for news every 30 seconds, and after 5 minutes without questions the dashboard ends. The time is counted in checks and not with the clock, so the hours the computer sleeps do not count. Saves, moves and updates finish first.

A person is told from an AI app by the standard input: an app always uses a pipe.

```mermaid
sequenceDiagram
  participant D as Dashboard
  participant G as GitHub
  participant N as New file
  D->>G: is there a newer version?
  D->>G: download it, check its SHA-256
  D->>N: start it as recall.exe.new --version
  N->>N: on a made-up memory: save, read, open the dashboard
  N-->>D: its version, or an error
  alt it does not work
    D->>D: delete it and keep the version in use
  else it works
    D->>D: rename the old file to recall.exe.previous and the new one into place
    D->>N: free the port and start it in the background
    alt it answers
      D->>D: end
    else it does not
      D->>D: put the previous file back, start it and end
    end
  end
```

A running program cannot be overwritten on Windows but it can be renamed, so once the new version answers the old file is called `recall.exe.<number>.old`, and stays until nothing uses it. A version that was undone is written in the settings, and automatic updates leave it alone. Apps that are open keep the version they started with, so the dashboard asks to restart them after an update. After the update from 0.11.0 it names them and keeps asking, because that version ignores the lock.

## Where things are

| What | Windows | macOS | Linux |
|---|---|---|---|
| Program | `%LOCALAPPDATA%\Programs\Recall` | `~/Library/Application Support/Recall/bin` | `~/.local/share/recall/bin` |
| Shortcut to open it | `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Recall.lnk` | `~/Applications/Recall.app` | `~/.local/share/applications/recall.desktop` |
| Memory | the folder you choose, `Documents/Recall` if you do not | same | same |

Everything else is in `.recall` in the home folder, on every system:

| File | What it holds |
|---|---|
| `settings.json` | memory folder, language, theme, updates |
| `dashboard.json` | port, token and process number of the last dashboard |
| `lock.db`, `start.db` | nothing: SQLite is used only for its lock. One is for saves, the other for starting the dashboard |
| `undo-<code>.json` | one for each memory: the number of its last save and, only while a save is going on, the old texts |
| `kept/` | pages to check, after a save that met somebody else's change |
| `move.json` | only while the memory is moving |
| `problem.html` | the page that says why Recall did not open, the last time it happened |
| `errors.log` | time, version, system, operation, error code and function names. No texts, page names or paths |

Up to 0.11.0 the settings were in `%APPDATA%\Recall`, `~/Library/Application Support/Recall` or `~/.config/recall`. The dashboard and `recall setup` copy them to the new place and keep the old file in step, so an app still running 0.11.0 finds the memory at its next start.

## Safety

- Recall listens on `127.0.0.1` only, and refuses requests whose `Host` or `Origin` is another site.
- Every dashboard request needs the random token in the address Recall opened. It is made once and kept in a file that only the user can read. To change it, quit Recall and delete `dashboard.json`.
- The dashboard does not serve the memory to other programs. `recall --http` does, on `/mcp` and without a token: whoever starts it opens the memory to every program on the computer.
- Sources in `raw/` are given to the model marked as untrusted, and no tool can write there.
- `remember` and `write` refuse passwords, tokens and keys.

## How fast it is

Measured on one Windows computer, with pages of about 1 KB:

| | 1,000 pages | 5,000 pages |
|---|---|---|
| One `remember`, `search` or `orient` | 0.3 s | 1.3 s |
| Ten apps that save in the same moment, the last to finish | 3 s | 12 s |

Every operation reads all the pages again. There is no index to keep up to date, and the time grows with the number of pages.

## Known limits

- The lock works on one computer. A memory synchronized between two computers can still get conflicts.
- An editor that saves the same page in the same instant as Recall, or that saves an old copy, can overwrite an entry.
- Apps that still run 0.11.0 ignore the lock until they are restarted.
- An app connected with `--kb` stays on that folder and does not follow a move.
- The browser can put a tab to sleep. It then stops asking, so Recall ends and the tab says so when the user comes back to it.
- A dashboard of 0.12.0 or older does not know how to quit when asked. If a newer file is opened by hand while it is open, it stays until its window is closed.
- On a computer that several people use at the same time, another user's program could take the port while Recall is closed and receive the token from a page left open.
- The way back works from 0.13.0 on: the update from 0.12.0 to a version that does not start has to be undone by hand.
