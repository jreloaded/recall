// A small log of what went wrong, only on this computer. It never holds messages, paths or page
// names, so a person can copy it into a report without reading it first
import { promises as fs } from "node:fs";
import os from "node:os";
import { ToolError } from "../memory/kb.js";
import { inHome } from "../store/home.js";
import { VERSION } from "../version.js";

const LIMIT = 256 * 1024;
const file = () => inHome("errors.log");

// Never throws: the error it reports matters more than the report
export async function logError(op: string, e: unknown): Promise<void> {
  try {
    const cause = ((e as Error)?.cause ?? e) as Error & { code?: unknown };
    const code = typeof cause?.code === "string" ? cause.code : null;
    // Errors that Recall throws on purpose, like "Unknown page.", are not logged
    if (!code && (cause.constructor === Error || cause instanceof ToolError)) return;
    // The stack starts with the message, which can quote a page
    const stack = String(cause.stack ?? "");
    const calls = stack.slice(stack.indexOf(cause.message) + cause.message.length);
    const at = [...calls.matchAll(/^\s+at (?:async )?([\w.$<>]+(?: [\w.$<>]+)?) \(/gm)].slice(0, 5).map((m) => m[1]);
    const line = JSON.stringify({ time: new Date().toISOString(), version: VERSION, system: `${process.platform} ${os.release()}`, op, code: code ?? cause.constructor.name, at });
    const old = await readErrors();
    if (old.length + line.length < LIMIT) return await fs.appendFile(file(), `${line}\n`, { mode: 0o600 });
    const half = old.slice(old.length / 2);
    await fs.writeFile(file(), `${half.slice(half.indexOf("\n") + 1)}${line}\n`, { mode: 0o600 });
  } catch {
    // The log cannot be written either: nothing more to do
  }
}

export const readErrors = () => fs.readFile(file(), "utf8").catch(() => "");
