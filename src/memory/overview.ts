// What the dashboard shows about the memory: the graph, the numbers, what changed and what needs care.
// Plain data, read fresh from the files on every call
import { Doc, isOpenBullet, parseEntry } from "./entries.js";
import { Kb, Page } from "./kb.js";
import { LABELS } from "./labels.js";
import { TOP_FILES, topicOf } from "./layout.js";
import { Options, isKnowledge, openEntries } from "./memory.js";
import { Issue, lintIssues } from "./tools.js";

export type PageKind = "memory" | "wiki" | "journal" | "raw" | "other";
export interface Node { id: string; name: string; title: string; kind: PageKind; topic?: string; updated?: string; links: number; struck: boolean }
export interface Change { date: string; agent: string; action: string; page?: string }
export interface Overview {
  nodes: Node[];
  edges: Array<[string, string]>;
  counts: { pages: number; decisions: number; ideas: number; todos: number };
  topics: Array<{ name: string; title: string; page?: string; pages: number }>;
  recent: Change[];
  problems: Issue[];
  last?: string;
}
export interface PageInfo {
  path: string; name: string; title: string; kind: PageKind; type?: string; created?: string; updated?: string;
  out: string[]; in: string[]; excerpt: string;
  // Titles of the linked pages, also of those the graph leaves out
  names: Record<string, string>;
}

const LOG_LINE = /^- (\d{4}-\d{2}-\d{2}) \[([^\]]+)\] ([^:]+): .*?(?:-> \[\[([^\]]+)\]\])?$/;

function kindOf(rel: string): PageKind {
  const top = rel.split("/")[0];
  return top === "memory" || top === "wiki" || top === "journal" || top === "raw" ? top : "other";
}

// The index links to everything and the log is history: as nodes they would only hide the real shape.
// The other top files are rules for the AIs, not memory
export function inGraph(p: Page): boolean {
  return !TOP_FILES.includes(p.path);
}

// Link and emphasis marks out of a line: [[page|text]] reads as text, **word** as word; twice for **`nested`** marks
function plain(s: string): string {
  return s.replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, "$1").replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|\*|`)(.+?)\1/g, "$2").replace(/(\*\*|__|\*|`)(.+?)\1/g, "$2").replace(/\s+/g, " ").trim();
}

// What a person reads instead of the file name: the title field, else the first heading, else the
// file name made readable, for pages written by hand without either
export function titleOf(p: Page): string {
  const t = (typeof p.data.title === "string" && plain(p.data.title)) || plain(/^#\s+(.+)$/m.exec(p.body)?.[1] ?? "");
  if (t) return t;
  const r = p.name.replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/--/g, " / ").replace(/-/g, " ").trim();
  return r ? r[0].toUpperCase() + r.slice(1) : p.name;
}

// The pages this one links to: in its text, or as a source in its header. names comes from byName
function linksOf(p: Page, names: Map<string, string>, paths: Set<string>): string[] {
  const cited = [p.data.sources ?? []].flat().map(String).filter((x) => paths.has(x));
  return [...new Set([...p.links.map((l) => names.get(l)), ...cited])].filter((x): x is string => !!x && x !== p.path);
}

const isStruck = (line: string) => /^\s*[-*]\s+~~/.test(line);

function str(v: unknown): string | undefined {
  return v === undefined || v === null ? undefined : String(v);
}

// Name to path; with two pages of the same name the first one wins, lint reports the twin
function byName(pages: Page[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const p of pages) if (!m.has(p.name.toLowerCase())) m.set(p.name.toLowerCase(), p.path);
  return m;
}

// Decisions on <topic>-decisions pages sit under the page title, with no Decisions heading
// Decisions also live in topic decision pages, without a heading
function decisions(pages: Page[], opts: Options): Array<{ page: Page; line: string }> {
  const out = openEntries(pages, "decision", opts.lang);
  for (const p of pages.filter((p) => isKnowledge(p) && p.name.endsWith("-decisions") && p.path !== "memory/decisions.md")) {
    const doc = new Doc(p.text);
    doc.lines.forEach((line, i) => {
      if (i >= doc.bodyStart && isOpenBullet(line) && doc.sectionKindOf(i, opts.lang) === null) out.push({ page: p, line: line.trim() });
    });
  }
  return out;
}

export type EntryKind = "decision" | "idea" | "todo";
export interface EntryGroup { path: string; title: string; items: Array<{ date?: string; text: string }> }

// The open entries of one kind, by page (fullest first), newest first, as plain text
export async function entries(kb: Kb, kind: EntryKind, opts: Options): Promise<EntryGroup[]> {
  const pages = await kb.pages();
  const found = kind === "decision" ? decisions(pages, opts) : openEntries(pages, kind, opts.lang);
  const groups = new Map<string, EntryGroup>();
  for (const { page, line } of found) {
    const e = parseEntry(line);
    const g = groups.get(page.path) ?? { path: page.path, title: titleOf(page), items: [] };
    g.items.unshift(e ? { date: e.date, text: plain(e.text) } : { text: plain(line.replace(/^[-*]\s+/, "")) });
    groups.set(page.path, g);
  }
  return [...groups.values()].sort((a, b) => b.items.length - a.items.length || a.title.localeCompare(b.title));
}

export interface HistoryEntry {
  path: string; topic?: string; kind: EntryKind | "fact"; date: string; text: string;
  // Only for entries that no longer hold: how they ended, when, and what took their place
  how?: "done" | "decided" | "rejected" | "replaced"; end?: string; by?: string;
}

function realDay(d: string): boolean {
  const t = new Date(`${d}T00:00:00Z`);
  return !isNaN(t.getTime()) && t.toISOString().startsWith(d);
}

function endedHow(note: string): HistoryEntry["how"] {
  const says = (k: "done" | "becameDecision" | "rejectedOn") => Object.values(LABELS).some((l) => note.startsWith(l[k]));
  return says("done") ? "done" : says("becameDecision") ? "decided" : says("rejectedOn") ? "rejected" : "replaced";
}

// Every dated entry of the memory, oldest first, also the struck ones: what the timeline draws
export async function history(kb: Kb, opts: Options): Promise<HistoryEntry[]> {
  const out: HistoryEntry[] = [];
  for (const p of (await kb.pages()).filter(isKnowledge)) {
    const doc = new Doc(p.text);
    const main = /(^|-)decisions$/.test(p.name) ? "decision" : p.path === "memory/ideas.md" ? "idea" : p.path === "memory/todo.md" ? "todo" : "fact";
    doc.lines.forEach((line, i) => {
      const m = i >= doc.bodyStart && parseEntry(line);
      if (!m || !realDay(m.date)) return;
      const section = doc.sectionKindOf(i, opts.lang) ?? main;
      const e: HistoryEntry = { path: p.path, topic: topicOf(p.path) ?? undefined, kind: section === "rejected" ? "idea" : section === "preference" ? "fact" : section, date: m.date, text: "" };
      const cut = m.struck ? m.text.lastIndexOf("~~") : -1;
      e.text = plain(cut < 0 ? m.text : m.text.slice(0, cut));
      if (section === "rejected") Object.assign(e, { how: "rejected", end: e.date });
      if (m.struck) {
        const note = /\*\((.*?)(\d{4}-\d{2}-\d{2})/.exec(cut < 0 ? "" : m.text.slice(cut));
        e.how = endedHow(note?.[1] ?? "");
        if (note && realDay(note[2])) e.end = note[2] < e.date ? e.date : note[2];
        // Recall writes the new entry right below the old one, on the day the old one ends
        const next = parseEntry(doc.lines[i + 1] ?? "");
        if (e.how === "replaced" && next && next.date === e.end) e.by = plain(next.text.replace(/~~.*$/, ""));
      }
      out.push(e);
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function overview(kb: Kb, opts: Options): Promise<Overview> {
  return kb.view((all) => overviewOf(all, opts));
}

async function overviewOf(kb: Kb, opts: Options): Promise<Overview> {
  const pages = await kb.pages();
  const graph = pages.filter(inGraph);
  const ids = new Set(graph.map((p) => p.path));
  const names = byName(pages);

  const edges = graph.flatMap((p) => linksOf(p, names, ids).filter((to) => ids.has(to)).map((to): [string, string] => [p.path, to]));
  const degree = new Map<string, number>();
  for (const [a, b] of edges) for (const x of [a, b]) degree.set(x, (degree.get(x) ?? 0) + 1);

  const nodes: Node[] = graph.map((p) => ({
    id: p.path,
    name: p.name,
    title: titleOf(p),
    kind: kindOf(p.path),
    topic: topicOf(p.path) ?? undefined,
    updated: str(p.data.updated),
    links: degree.get(p.path) ?? 0,
    // Besides the headings, only entries that are struck out are left
    struck: isStruck(p.body.replace(/^#.*$/gm, "").trim()) && p.body.split("\n").every((l) => !l.trim() || /^#/.test(l) || isStruck(l)),
  }));

  const topicCount = new Map<string, number>();
  for (const n of nodes) if (n.topic) topicCount.set(n.topic, (topicCount.get(n.topic) ?? 0) + 1);
  const topics = [...topicCount].map(([name, n]) => {
    const main = nodes.find((x) => x.id === `wiki/${name}/${name}.md`);
    return { name, title: main?.title ?? name, page: main?.id, pages: n };
  }).sort((a, b) => b.pages - a.pages || a.title.localeCompare(b.title));

  // The log grows at the end, so the newest lines are the last ones
  const log = pages.find((p) => p.path === "log.md")?.text ?? "";
  const all: Change[] = [];
  for (const line of log.split("\n").reverse()) {
    const m = LOG_LINE.exec(line.trim());
    if (!m) continue;
    const c: Change = { date: m[1], agent: m[2], action: m[3].trim() };
    const page = m[4] && names.get(m[4].toLowerCase());
    if (page) c.page = page;
    all.push(c);
  }
  const last = all.find((c) => c.page && ids.has(c.page) && kindOf(c.page) !== "journal")?.page
    ?? [...nodes].filter((n) => n.updated && n.kind !== "journal").sort((a, b) => b.updated!.localeCompare(a.updated!))[0]?.id;

  return {
    nodes,
    edges,
    counts: {
      pages: nodes.length,
      decisions: decisions(pages, opts).length,
      ideas: openEntries(pages, "idea", opts.lang).length,
      todos: openEntries(pages, "todo", opts.lang).length,
    },
    topics,
    recent: all.slice(0, 20),
    // shortcut: pages are read twice per overview, share them if it shows up at a few thousand pages
    problems: (await lintIssues(kb, opts)).issues,
    last,
  };
}

export async function pageInfo(kb: Kb, rel: string): Promise<PageInfo | null> {
  const pages = await kb.pages();
  const p = pages.find((x) => x.path === rel);
  if (!p) return null;
  const names = byName(pages);
  const titles = new Map(pages.map((x) => [x.path, titleOf(x)]));
  const paths = new Set(pages.map((x) => x.path));
  const out = linksOf(p, names, paths);
  const citing = pages.filter((x) => [x.data.sources].flat().includes(rel));
  const inbound = [...new Set([...kb.backlinks(p.name, pages), ...citing].map((b) => b.path))].filter((x) => x !== rel);
  // Plain text a person reads: no headings, no struck-out entries, links shown by their page title
  const text = p.body.split("\n")
    .filter((l) => !/^#{1,6}\s/.test(l) && !isStruck(l))
    .map((l) => plain(l.replace(/\[\[([^\]|#]+)(#[^\]|]*)?\]\]/g, (m, n: string) => titles.get(names.get(n.trim().toLowerCase()) ?? "") ?? n)))
    .join("\n").replace(/\n{3,}/g, "\n\n").trim();
  const excerpt = text.length <= 400 ? text : text.slice(0, text.lastIndexOf(" ", 400)).trimEnd() + "\u2026";
  return {
    path: p.path,
    name: p.name,
    title: titleOf(p),
    kind: kindOf(p.path),
    type: str(p.data.type),
    created: str(p.data.created),
    updated: str(p.data.updated),
    out,
    in: inbound,
    excerpt,
    names: Object.fromEntries([...out, ...inbound].map((x) => [x, titles.get(x)!])),
  };
}
