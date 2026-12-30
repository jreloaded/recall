import { createHash } from "node:crypto";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { Draft, type Files, type Storage } from "./storage.js";

export interface Page {
  name: string; // Basename without .md, the thing wikilinks point to
  path: string; // Relative to the KB root, always with forward slashes
  data: Record<string, unknown>;
  body: string;
  hasFrontmatter: boolean;
  frontmatterError?: string;
  links: string[]; // Wikilink targets, lowercased
  text: string;
}

export const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Errors the model caused and can fix, sent back to it as plain text
export class ToolError extends Error {}

// Local date, not UTC: a fact saved at 00:30 belongs to the user's today
export function today(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Changes whenever the text does: an app sends it back to prove it read the current page
export function versionOf(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 8);
}

export function parseFrontmatter(text: string): {
  data: Record<string, unknown>;
  body: string;
  hasFrontmatter: boolean;
  error?: string;
} {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { data: {}, body: text, hasFrontmatter: false };
  const body = text.slice(m[0].length);
  try {
    const data = parseYaml(m[1]);
    if (data && typeof data === "object" && !Array.isArray(data)) {
      return { data: data as Record<string, unknown>, body, hasFrontmatter: true };
    }
    return { data: {}, body, hasFrontmatter: true, error: "frontmatter is not a key/value map" };
  } catch (e) {
    return { data: {}, body, hasFrontmatter: true, error: (e as Error).message.split("\n")[0] };
  }
}

export function serialize(data: Record<string, unknown>, body: string): string {
  // Simple values only, written the way humans write them: tags: [a, b]
  const fmt = (v: unknown): string => (Array.isArray(v) ? `[${v.map(fmt).join(", ")}]` : String(v));
  const yaml = Object.entries(data).map(([k, v]) => `${k}: ${fmt(v)}`).join("\n");
  return `---\n${yaml}\n---\n\n${body.replace(/^\n+/, "")}`;
}

// Edits one top-level key in place, so the rest of the frontmatter keeps the author's formatting
export function setFrontmatterField(text: string, key: string, value: string, onlyIfMissing = false): string {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return text;
  const block = m[1];
  const re = new RegExp(`^${key}:.*$`, "m");
  let next: string;
  if (re.test(block)) {
    if (onlyIfMissing) return text;
    next = block.replace(re, `${key}: ${value}`);
  } else {
    next = `${block}\n${key}: ${value}`;
  }
  return text.replace(block, () => next);
}

// Code blocks and inline code often show link syntax as an example, so skip them
export function stripCode(text: string): string {
  return text.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
}

export function extractLinks(text: string): string[] {
  const out: string[] = [];
  const re = /\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]/g;
  for (const m of stripCode(text).matchAll(re)) {
    const target = m[1].trim();
    // [[folder/page]] points to page
    out.push(target.split("/").pop()!.replace(/\.md$/i, "").toLowerCase());
  }
  return out;
}

export class Kb {
  // now: returns the current date. Here it is the clock of the computer; an online version could use the
  // time zone of the user
  constructor(private storage: Storage, readonly now: () => Date = () => new Date(), private open?: Files) {}

  today(): string {
    return today(this.now());
  }

  // For several reads that must see the memory at the same moment. Inside another view or save, it uses
  // the one already open
  view<T>(fn: (kb: Kb) => Promise<T>): Promise<T> {
    return this.open ? fn(this) : this.storage.view((files) => fn(new Kb(this.storage, this.now, files)));
  }

  // One operation: read, decide and write in here, and all of it is saved or none
  save<T>(fn: (kb: Kb) => Promise<T>): Promise<T> {
    return this.open instanceof Draft ? fn(this) : this.storage.save((draft) => fn(new Kb(this.storage, this.now, draft)));
  }

  private read<T>(fn: (files: Files) => Promise<T>): Promise<T> {
    return this.open ? fn(this.open) : this.storage.view(fn);
  }

  private get draft(): Draft {
    if (this.open instanceof Draft) return this.open;
    throw new Error("Changes are only possible inside save");
  }

  // Only inside view or save
  get label(): string {
    return this.open?.label ?? "";
  }

  // Scanning on every call is fine for a few thousand files and means we never serve stale data
  pages(): Promise<Page[]> {
    return this.view(async (kb) => {
      const files = (await kb.files()).filter((f) => f.toLowerCase().endsWith(".md") && !f.startsWith("attachments/"));
      return Promise.all(files.map((f) => kb.load(f)));
    });
  }

  files(): Promise<string[]> {
    return this.read((f) => f.list());
  }

  async load(rel: string): Promise<Page> {
    const text = await this.read((f) => f.read(rel));
    const fm = parseFrontmatter(text);
    return {
      name: path.posix.basename(rel, ".md"),
      path: rel,
      data: fm.data,
      body: fm.body,
      hasFrontmatter: fm.hasFrontmatter,
      frontmatterError: fm.error,
      links: extractLinks(fm.body),
      text,
    };
  }

  exists(rel: string): Promise<boolean> {
    return this.read((f) => f.exists(rel));
  }

  // Always true where there is no computer to look at
  hasFolder(abs: string): Promise<boolean> {
    return this.read(async (f) => (await f.hasFolder?.(abs)) ?? true);
  }

  // Accepts a page name ("decisions"), a wikilink ("[[decisions]]") or a path ("memory/decisions.md")
  async find(ref: string, all?: Page[]): Promise<Page[]> {
    const pages = all ?? (await this.pages());
    const clean = ref.trim().replace(/^\[\[|\]\]$/g, "").replace(/\\/g, "/");
    if (clean.includes("/")) {
      const want = clean.toLowerCase().replace(/^\.\//, "");
      const withExt = want.endsWith(".md") ? want : `${want}.md`;
      return pages.filter((p) => p.path.toLowerCase() === withExt);
    }
    const name = clean.replace(/\.md$/i, "").toLowerCase();
    return pages.filter((p) => p.name.toLowerCase() === name);
  }

  backlinks(name: string, pages: Page[]): Page[] {
    const n = name.toLowerCase();
    // The log mentions everything, it's history and not a dependency
    return pages.filter((p) => p.name.toLowerCase() !== n && p.path !== "log.md" && p.links.includes(n));
  }

  writeAtomic(rel: string, content: string): Promise<void> {
    return this.draft.write(rel, content);
  }

  move(from: string, to: string): Promise<void> {
    return this.draft.move(from, to);
  }

  remove(rel: string): Promise<void> {
    return this.draft.remove(rel);
  }

  async appendLog(agent: string, kind: string, description: string): Promise<void> {
    const line = `- ${this.today()} [${agent}] ${kind}: ${description.replace(/\s*\n\s*/g, " ")}\n`;
    const current = (await this.exists("log.md")) ? await this.draft.read("log.md") : "";
    await this.writeAtomic("log.md", current + (current && !current.endsWith("\n") ? "\n" : "") + line);
  }
}
