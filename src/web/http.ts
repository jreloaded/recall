// Recall on a local address, for the apps that connect to a URL instead of starting a program.
// It listens on this computer only, and refuses requests whose Host or Origin is not this
// computer: otherwise a web page open in the browser could reach the memory (DNS rebinding)
import http from "node:http";
import { AddressInfo } from "node:net";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { logError } from "../computer/errors.js";
import { createServer } from "../mcp/server.js";
import { Options } from "../memory/memory.js";
import type { Storage } from "../memory/storage.js";
import { Dashboard, handleDashboard } from "./dashboard.js";

export const HOST = "127.0.0.1";

function local(port: number): Set<string> {
  return new Set([`${HOST}:${port}`, `localhost:${port}`, `[::1]:${port}`]);
}

// Exported for tests: is this request allowed to talk to the memory?
export function allowed(headers: http.IncomingHttpHeaders, port: number): boolean {
  const hosts = local(port);
  if (!headers.host || !hosts.has(headers.host.toLowerCase())) return false;
  const origin = headers.origin;
  if (origin === undefined) return true;
  try {
    const u = new URL(origin);
    return u.protocol === "http:" && hosts.has(u.host.toLowerCase());
  } catch {
    return false;
  }
}

function reply(res: http.ServerResponse, status: number, message: string) {
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }));
}

// With a dashboard it serves its page, without one it serves the memory on /mcp
export function startHttp(storage: Storage, opts: () => Promise<Options>, port: number, dashboard?: Dashboard): Promise<http.Server> {
  // The real port, also when the caller asked for any free one (0). Kept, because a server that is
  // closing does not know it any more and may still get a request
  let bound = port;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://${HOST}`);
    if (!allowed(req.headers, bound)) return reply(res, 403, "Recall only answers requests from this computer.");
    try {
      // No /mcp here: the dashboard ends by itself, and an app connected to it could not start it again
      if (dashboard) return (await handleDashboard(req, res, url, dashboard)) || reply(res, 404, "Not found.");
    } catch (e) {
      await logError("dashboard", e);
      if (!res.headersSent) reply(res, 500, (e as Error).message);
      return;
    }
    if (url.pathname !== "/mcp") return reply(res, 404, "Recall listens on /mcp.");
    // Stateless: every request gets its own MCP server, and the files are the only shared state
    try {
      const mcp = createServer(storage, opts, logError);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on("close", () => {
        void transport.close();
        void mcp.close();
      });
      await mcp.connect(transport);
      await transport.handleRequest(req, res);
    } catch (e) {
      await logError("mcp", e);
      if (!res.headersSent) reply(res, 500, (e as Error).message);
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, () => {
      bound = (server.address() as AddressInfo).port;
      resolve(server);
    });
  });
}
