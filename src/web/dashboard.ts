// The dashboard's API: what the page in the browser (and later the Tauri window) can ask and change.
// Every call needs the token that was in the address Recall opened, so other programs and web
// pages cannot change the settings or the apps
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import http from "node:http";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { App, Launch, claudeApps, configure, findClaude, installedApps, isConnected, knownApps } from "../computer/apps.js";
import { Kb, type Page, parseFrontmatter, setFrontmatterField } from "../memory/kb.js";
import { entries, history, inGraph, overview, pageInfo } from "../memory/overview.js";
import { lintIssues } from "../memory/tools.js";
import { LANGS, Lang, parseLang, systemLang } from "../memory/labels.js";
// Each language named in itself, so a person finds their own in the list
const NATIVE: Record<Lang, string> = { en: "English", it: "Italiano" };
import { activeFolder } from "../computer/active.js";
import { logError, readErrors } from "../computer/errors.js";
import { FolderState, inspectFolder, moveMemory, notAllowed } from "../computer/relocate.js";
import { defaultFolder, DEFAULT_PORT, DEFAULT_THEME, Settings, SettingsPatch, THEMES, Theme, UPDATE_MODES, UpdateMode, loadSettings, saveSettings, settingsFile } from "../computer/settings.js";
import { quote } from "../computer/setup.js";
import { initIfEmpty } from "../memory/templates.js";
import { VERSION } from "../version.js";
import { FolderStore } from "../store/folder.js";
import { dropKept, kept } from "../store/undo.js";
import { PAGE } from "../ui/dashboard-page.js";
import { UpdateError, type Updater } from "../computer/update.js";

export interface Dashboard {
  token: string;
  launch: Launch;
  apps?: App[];
  // Claude Code, only shown: Recall never edits its settings
  claude?: App[];
  // Runs Claude Code's command; null when it is not on this computer. Tests pass a fake
  claudeCli?: ((args: string[]) => Promise<unknown>) | null;
  // Only the dashboard started by a person has these: tests do not
  updater?: Updater;
  // Called at every request from an open page, so Recall does not close while someone uses it
  seen?: () => void;
  // Ends the dashboard, once what it is doing is done
  quit?: () => Promise<void>;
}

// Operations that change files or apps; a restart for an update waits for them to end
const running = new Set<Promise<unknown>>();
function track<T>(p: Promise<T>): Promise<T> {
  running.add(p);
  void p.finally(() => running.delete(p)).catch(() => undefined);
  return p;
}
export async function idle(): Promise<void> {
  while (running.size) await Promise.allSettled([...running]);
}

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }).end(JSON.stringify(body));
}

async function body(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 64 * 1024) throw new Error("Request too large");
  }
  return raw ? JSON.parse(raw) : {};
}

function tokenOk(req: http.IncomingMessage, token: string): boolean {
  const got = Buffer.from(String(req.headers["x-recall-token"] ?? ""));
  const want = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

async function state(d: Dashboard) {
  const s = await loadSettings();
  const kb = s.kb ?? defaultFolder();
  const lang = s.lang ?? systemLang();
  const folder = await inspectFolder(kb);
  const pages = folder === "memory" ? (await new Kb(new FolderStore(activeFolder())).pages()).filter(inGraph).length : 0;
  const status = async (list: App[]) => {
    const found = new Set(await installedApps(list));
    return Promise.all(list.map(async (a) => ({ id: a.id, name: a.name, installed: found.has(a), connected: found.has(a) && (await isConnected(a)) })));
  };
  const apps = await status(d.apps ?? knownApps());
  const cli = d.claudeCli !== undefined ? d.claudeCli : await findClaude();
  const claude = (await status(d.claude ?? claudeApps())).map((a) => ({ ...a, cli: !!cli }));
  return {
    version: VERSION,
    configured: !!s.kb,
    kb,
    lang,
    langs: LANGS.map((id) => ({ id, name: NATIVE[id] })),
    memory: { folder, pages },
    apps,
    claude,
    graphStart: s.graphStart ?? "all",
    updates: s.updates ?? "auto",
    theme: s.theme ?? DEFAULT_THEME,
    settingsFile: settingsFile(),
    restartApps: !!s.restartApps,
    oldFolder: await oldFolder(s),
    // Not the usual port, which this dashboard has
    http: { command: [d.launch.command, ...d.launch.args, "--http", "--port", String(DEFAULT_PORT + 1)].map(quote).join(" "), url: `http://127.0.0.1:${DEFAULT_PORT + 1}/mcp` },
    claudeCode: `claude mcp add -s user recall -- ${[d.launch.command, ...d.launch.args].map(quote).join(" ")}`,
  };
}

// mode: "move" takes the current memory along, "new" starts one (or uses the one already there),
// "find" only takes a folder that holds one
async function changeMemory(kbArg: unknown, langArg: unknown, mode: unknown) {
  const s = await loadSettings();
  const lang: Lang = typeof langArg === "string" ? parseLang(langArg) : (s.lang ?? systemLang());
  if (typeof kbArg !== "string" || !kbArg.trim() || !path.isAbsolute(kbArg.trim())) throw new Error("Write the full path of a folder.");
  if (mode !== "move" && mode !== "new" && mode !== "find") throw new Error("mode must be move, new or find.");
  const target = path.resolve(kbArg.trim());
  const current = s.kb ? path.resolve(s.kb) : null;
  let moved: { files: number; left: string[] } | null = null;

  const there: FolderState = await inspectFolder(target);
  if (there === "denied") throw notAllowed(target);
  if (mode === "find" && there !== "memory") throw new Error("There is no memory in that folder.");
  if (target !== current) {
    if (there === "other") throw new Error("That folder already holds other files. Pick an empty folder, or the folder of a memory.");
    if (mode === "move") {
      if (current && (await inspectFolder(current)) === "denied") throw notAllowed(current);
      if (!current || (await inspectFolder(current)) !== "memory") throw new Error("There is no memory to move yet.");
      if (there === "memory") throw new Error("That folder already holds a memory: Recall never mixes two of them.");
      moved = await moveMemory(current, target);
    }
  }
  await fs.mkdir(target, { recursive: true });
  await initIfEmpty(new Kb(new FolderStore(target)), lang);
  await saveSettings({ kb: target, lang });
  return { moved: moved?.files ?? 0, left: moved?.left.length ?? 0 };
}

async function setApps(d: Dashboard, id: unknown, connect: unknown) {
  if (id === "claude-code") return { "claude-code": await claudeCode(d, connect !== false) };
  const all = d.apps ?? knownApps();
  const found = await installedApps(all);
  const targets = id === "all" ? found : found.filter((a) => a.id === id);
  if (!targets.length) throw new Error("App not found on this computer.");
  const results: Record<string, string> = {};
  for (const a of targets) {
    try {
      results[a.id] = await configure(a, connect === false ? null : d.launch);
    } catch (e) {
      results[a.id] = `error: ${(e as Error).message}`;
    }
  }
  return results;
}

// Remove first: add refuses a name that exists, and a moved Recall needs its new path anyway
async function claudeCode(d: Dashboard, connect: boolean): Promise<string> {
  const run = d.claudeCli !== undefined ? d.claudeCli : await findClaude();
  if (!run) throw new Error("Claude Code's claude command is not on this computer: copy the command instead.");
  const name = ["-s", "user", "recall"];
  try {
    await run(["mcp", "remove", ...name]).catch((e) => { if (!connect) throw e; });
    if (connect) await run(["mcp", "add", ...name, "--", d.launch.command, ...d.launch.args]);
    return connect ? "connected" : "disconnected";
  } catch (e) {
    return `error: ${(e as Error).message}`;
  }
}

// The folder used before the last move, when there is a memory in it again: an app still connected to it
// has saved there
const oldFolder = async (s: Settings) => (s.oldKb && s.oldKb !== s.kb && (await inspectFolder(s.oldKb)) === "memory" ? s.oldKb : null);

// Opens the memory folder in the file manager. Only ever the saved folder, never a path from the
// request, and no shell in between
async function openFolder(old: boolean) {
  const s = await loadSettings();
  const kb = old ? await oldFolder(s) : (s.kb ?? defaultFolder());
  if (!kb) throw new Error("The memory folder does not exist yet.");
  if ((await inspectFolder(kb)) === "missing") throw new Error("The memory folder does not exist yet.");
  const cmd = process.platform === "win32" ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open";
  spawn(cmd, [kb], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
  return { opened: kb };
}

// The saved memory, or null while there is none to show yet
async function memory(): Promise<{ dir: string; kb: Kb; lang: Lang } | null> {
  const s = await loadSettings();
  const dir = s.kb ?? defaultFolder();
  return (await inspectFolder(dir)) === "memory" ? { dir, kb: new Kb(new FolderStore(activeFolder())), lang: s.lang ?? systemLang() } : null;
}

const EMPTY = { nodes: [], edges: [], counts: { pages: 0, decisions: 0, ideas: 0, todos: 0 }, topics: [], recent: [], problems: [], kept: [] };

// Every path from the page must be one of the memory's own pages: nothing else is ever read, opened or changed
async function known(kb: Kb, rel: unknown): Promise<Page> {
  const p = (await kb.pages()).find((x) => x.path === rel);
  if (!p) throw new Error("Unknown page.");
  return p;
}

async function current() {
  const m = await memory();
  if (!m) throw new Error("Unknown page.");
  return m;
}

async function openPage(rel: unknown) {
  const { dir, kb } = await current();
  const p = await known(kb, rel);
  const cmd = process.platform === "win32" ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open";
  spawn(cmd, [path.join(dir, p.path)], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
  return { opened: p.path };
}

// The page before and after the last dismiss, for Undo; lost when Recall restarts, like the toast that offers it
const undos = new Map<string, { before: string; after: string }>();

async function undismiss(rel: unknown) {
  const { kb, dir } = await current();
  const key = `${dir}\n${rel}`;
  await kb.save(async (kb) => {
    const p = await known(kb, rel);
    const u = undos.get(key);
    if (!u) throw new Error("Nothing to undo on this page.");
    if (p.text !== u.after) throw new Error("The page changed after that, so it cannot be undone.");
    await kb.writeAtomic(p.path, u.before);
    await kb.appendLog("dashboard", "edit", `undid a dismiss -> [[${p.name}]]`);
  });
  undos.delete(key);
  return { done: true };
}

// "Not a secret", "It's fine" and "Still true": only for a problem lint reports right now on that page
async function dismiss(rel: unknown, ok: unknown) {
  const { kb, dir, lang } = await current();
  undos.set(`${dir}\n${rel}`, await kb.save((kb) => dismissIn(kb, lang, rel, ok)));
  return { done: true };
}

async function dismissIn(kb: Kb, lang: Lang, rel: unknown, ok: unknown) {
  const p = await known(kb, rel);
  // Only problems with an ok value can be dismissed. Without this check, a missing value would match the
  // problems that have none
  if (typeof ok !== "string" || !ok) throw new Error("That problem is not on this page.");
  if (!p.hasFrontmatter || p.frontmatterError) throw new Error("Fix the page's header first: it is not valid.");
  const issue = (await lintIssues(kb, { lang })).issues.find((i) => i.path === p.path && i.ok === ok);
  if (!issue) throw new Error("That problem is not on this page.");
  const list = Array.isArray(p.data.ok) ? p.data.ok.map(String) : [];
  const next = issue.ok === "stale" ? setFrontmatterField(p.text, "updated", kb.today()) : setFrontmatterField(p.text, "ok", JSON.stringify([...list, issue.ok]));
  // A hand-written ok list over several lines would be cut by the one-line rewrite: refuse instead of breaking the page
  if (parseFrontmatter(next).error) throw new Error("Could not update the page's header: edit its ok field by hand.");
  await kb.writeAtomic(p.path, next);
  await kb.appendLog("dashboard", "edit", `dismissed ${issue.kind} -> [[${p.name}]]`);
  return { before: p.text, after: next };
}

// Returns false when the request is not for the dashboard, so the caller can handle it
export async function handleDashboard(req: http.IncomingMessage, res: http.ServerResponse, url: URL, d: Dashboard): Promise<boolean> {
  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY" });
    // The theme goes in before the page is painted, so it never flashes in other colors
    const theme = await loadSettings().then((s) => s.theme ?? DEFAULT_THEME, () => DEFAULT_THEME);
    res.end(theme !== "auto" ? PAGE.replace("<html>", `<html data-look="${theme}">`) : PAGE);
    return true;
  }
  if (!url.pathname.startsWith("/api/")) return false;
  if (!tokenOk(req, d.token)) {
    json(res, 401, { error: "Open the dashboard from Recall: this address has expired." });
    return true;
  }
  // Asked by a Recall that is starting, and by a page that waits for one: it does not count as a page
  if (req.method === "GET" && url.pathname === "/api/ping") return json(res, 200, { version: VERSION }), true;
  d.seen?.();
  try {
    if (req.method === "POST" && url.pathname === "/api/quit" && d.quit) {
      await d.quit();
      res.setHeader("connection", "close");
      return json(res, 200, { closed: true }), true;
    }
    if (req.method === "GET" && url.pathname === "/api/state") return json(res, 200, await state(d)), true;
    if (req.method === "GET" && url.pathname === "/api/folder") return json(res, 200, { folder: await inspectFolder(path.resolve(url.searchParams.get("path") ?? "")) }), true;
    if (req.method === "GET" && url.pathname === "/api/errors") {
      const text = await readErrors();
      return json(res, 200, { text, count: text.split("\n").filter(Boolean).length }), true;
    }
    if (req.method === "POST" && url.pathname === "/api/memory") {
      const b = await body(req);
      return json(res, 200, await track(changeMemory(b.kb, b.lang, b.mode))), true;
    }
    if (req.method === "POST" && url.pathname === "/api/open") return json(res, 200, await openFolder((await body(req)).old === true)), true;
    if (req.method === "GET" && url.pathname === "/api/overview") {
      const m = await memory();
      if (!m) return json(res, 200, EMPTY), true;
      const toCheck = (await kept(m.dir)).map(({ id, path, at }) => ({ id, path, at }));
      return json(res, 200, { ...(await overview(m.kb, { lang: m.lang })), kept: toCheck }), true;
    }
    if (req.method === "GET" && url.pathname === "/api/kept") {
      const k = (await kept((await current()).dir)).find((k) => k.id === url.searchParams.get("id"));
      if (!k) throw new Error("Unknown page.");
      return json(res, 200, { text: k.text }), true;
    }
    if (req.method === "POST" && url.pathname === "/api/kept/done") return await dropKept(String((await body(req)).id)), json(res, 200, { done: true }), true;
    if (req.method === "GET" && url.pathname === "/api/entries") {
      const kind = url.searchParams.get("kind");
      if (kind !== "decision" && kind !== "idea" && kind !== "todo") throw new Error("Unknown kind of entry.");
      const m = await memory();
      return json(res, 200, m ? await entries(m.kb, kind, { lang: m.lang }) : []), true;
    }
    if (req.method === "GET" && url.pathname === "/api/history") {
      const m = await memory();
      return json(res, 200, m ? await history(m.kb, { lang: m.lang }) : []), true;
    }
    if (req.method === "GET" && url.pathname === "/api/page") {
      const info = await pageInfo((await current()).kb, url.searchParams.get("path") ?? "");
      if (!info) throw new Error("Unknown page.");
      return json(res, 200, info), true;
    }
    if (req.method === "POST" && url.pathname === "/api/open-page") return json(res, 200, await openPage((await body(req)).path)), true;
    if (req.method === "POST" && url.pathname === "/api/dismiss") {
      const b = await body(req);
      return json(res, 200, await track(dismiss(b.path, b.ok))), true;
    }
    if (req.method === "POST" && url.pathname === "/api/undismiss") {
      const b = await body(req);
      return json(res, 200, await track(undismiss(b.path))), true;
    }
    if (req.method === "POST" && url.pathname === "/api/settings") {
      const b = await body(req);
      const patch: SettingsPatch = {};
      if (b.lang !== undefined) {
        if (!LANGS.includes(b.lang as Lang)) throw new Error("lang is not one that Recall speaks.");
        patch.lang = b.lang as Lang;
      }
      // Only to put a notice away
      if (b.restartApps !== undefined) {
        if (b.restartApps !== false) throw new Error("restartApps can only be turned off.");
        patch.restartApps = null;
      }
      if (b.oldKb !== undefined) {
        if (b.oldKb !== null) throw new Error("oldKb can only be removed.");
        patch.oldKb = null;
      }
      if (b.graphStart !== undefined) {
        if (b.graphStart !== "all" && b.graphStart !== "last") throw new Error("graphStart must be all or last.");
        patch.graphStart = b.graphStart;
      }
      if (b.updates !== undefined) {
        if (!UPDATE_MODES.includes(b.updates as UpdateMode)) throw new Error("updates must be auto, notify or off.");
        patch.updates = b.updates as UpdateMode;
      }
      if (b.theme !== undefined) {
        if (!THEMES.includes(b.theme as Theme)) throw new Error("theme must be auto, light, dark or retro.");
        patch.theme = b.theme as Theme;
      }
      if (!Object.keys(patch).length) throw new Error("Nothing to save.");
      return json(res, 200, await saveSettings(patch)), true;
    }
    if (req.method === "POST" && url.pathname === "/api/apps") {
      const b = await body(req);
      return json(res, 200, await track(setApps(d, b.id, b.connect))), true;
    }
    if (url.pathname.startsWith("/api/update")) {
      const u = d.updater;
      if (!u) return json(res, 404, { error: "Updates are not available here." }), true;
      if (req.method === "GET" && url.pathname === "/api/update") return u.seen(), json(res, 200, u.state()), true;
      if (req.method === "POST" && url.pathname === "/api/update/check") return json(res, 200, await u.check()), true;
      if (req.method === "POST" && url.pathname === "/api/update/apply") return json(res, 200, await u.apply({ wait: !!(await body(req)).wait })), true;
      if (req.method === "POST" && url.pathname === "/api/update/restart") return await u.restartNow(), json(res, 200, u.state()), true;
      if (req.method === "POST" && url.pathname === "/api/update/later") return u.later(), json(res, 200, u.state()), true;
    }
    json(res, 404, { error: "Unknown request" });
  } catch (e) {
    await logError(`${req.method} ${url.pathname}`, e);
    // The code tells the page which message to show in its own language
    json(res, 400, { error: (e as Error).message, code: e instanceof UpdateError ? e.code : undefined });
  }
  return true;
}
