// A new version proves that it works before it takes the place of the old one: with a fake memory in
// a temp folder it saves, reads and serves the page. The update runs it through --version
import { promises as fs } from "node:fs";
import type http from "node:http";
import os from "node:os";
import path from "node:path";
import { Kb } from "../memory/kb.js";
import type { Storage } from "../memory/storage.js";
import { initIfEmpty } from "../memory/templates.js";
import { FolderStore } from "../store/folder.js";
import type { Dashboard } from "./dashboard.js";
import { HOST, startHttp } from "./http.js";

// store: only the tests change it, to break something. Throws when anything does not work
export async function trial(store: (dir: string) => Storage = (dir) => new FolderStore(dir)): Promise<void> {
  const { RECALL_HOME, RECALL_SETTINGS } = process.env;
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "recall-trial-"));
  // Never the real settings
  process.env.RECALL_HOME = home;
  delete process.env.RECALL_SETTINGS;
  const servers: http.Server[] = [];
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The trial took too long.")), 10000);
  });
  const work = async () => {
    const dir = path.join(home, "memory");
    await fs.mkdir(dir);
    const storage = store(dir);
    await initIfEmpty(new Kb(storage), "en");
    const serve = async (dashboard?: Dashboard) => {
      const server = await startHttp(storage, async () => ({ lang: "en" }), 0, dashboard);
      servers.push(server);
      return `http://${HOST}:${(server.address() as { port: number }).port}`;
    };
    const page = await fetch(await serve({ token: "trial", launch: { command: "", args: [] } }));
    if (page.status !== 200 || !(await page.text()).includes("</html>")) throw new Error("The page does not open.");
    const base = await serve();
    const call = async (name: string, args: Record<string, unknown>) => {
      const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
      const r = await fetch(`${base}/mcp`, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
      const { result } = (await r.json()) as { result?: { isError?: boolean; content: Array<{ text: string }> } };
      if (!result || result.isError) throw new Error(`${name} does not work: ${result?.content[0].text}`);
      return result.content[0].text;
    };
    await call("remember", { kind: "idea", text: "A saved trial" });
    if (!(await fs.readFile(path.join(dir, "memory", "ideas.md"), "utf8")).includes("A saved trial")) throw new Error("The save did not reach the file.");
    await call("orient", {});
  };
  try {
    await Promise.race([work(), late]);
  } finally {
    clearTimeout(timer);
    for (const s of servers) s.closeAllConnections(), s.close();
    for (const [k, v] of Object.entries({ RECALL_HOME, RECALL_SETTINGS })) v === undefined ? delete process.env[k] : (process.env[k] = v);
    await fs.rm(home, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
  }
}
