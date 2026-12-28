import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");

// Who may use whom. "" is src itself, where index.ts puts everything together
const MAY: Record<string, string[]> = {
  memory: [],
  store: ["memory"],
  mcp: ["memory"],
  computer: ["memory", "store"],
  ui: [],
  web: ["memory", "store", "mcp", "computer", "ui"],
};
// Plain constants, for everyone
const SHARED = ["version.js", "icon.js"];

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const all = files(src).filter((f) => !f.includes("vendor")).map((f) => ({ rel: path.relative(src, f).replace(/\\/g, "/"), text: readFileSync(f, "utf8") }));
const folderOf = (rel: string) => (rel.includes("/") ? rel.split("/")[0] : "");

describe("code structure", () => {
  it("each folder imports only what it may", () => {
    expect([...new Set(all.map((f) => folderOf(f.rel)))].sort()).toEqual(["", ...Object.keys(MAY)].sort());
    const wrong: string[] = [];
    for (const f of all.filter((f) => folderOf(f.rel))) {
      for (const [, to] of f.text.matchAll(/from "(\.[^"]+)"/g)) {
        const target = path.posix.join(path.posix.dirname(f.rel), to);
        const folder = folderOf(target);
        if (folder !== folderOf(f.rel) && !MAY[folderOf(f.rel)].includes(folder) && !SHARED.includes(target)) wrong.push(`${f.rel} -> ${target}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("the memory rules never touch files, the network or processes", () => {
    const wrong = all.filter((f) => folderOf(f.rel) === "memory" && /"node:(fs|http|https|net|child_process|os)/.test(f.text)).map((f) => f.rel);
    expect(wrong).toEqual([]);
  });

  it("only entries.ts knows what an entry looks like", () => {
    const code = (s: string) => s.replace(/^\s*\/\/.*$/gm, "");
    const wrong = all.filter((f) => f.rel.startsWith("memory/") && !["memory/entries.ts", "memory/templates.ts"].includes(f.rel))
      .filter((f) => code(f.text).includes("- **${") || code(f.text).includes("\\d{4}-\\d{2}-\\d{2})\\*\\*")).map((f) => f.rel);
    expect(wrong).toEqual([]);
  });
});
