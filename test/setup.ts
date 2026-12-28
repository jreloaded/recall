// Every test file gets its own technical folder: no test may ever touch the real one
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll } from "vitest";

const home = mkdtempSync(path.join(os.tmpdir(), "recall-home-"));
process.env.RECALL_HOME = home;
afterAll(() => rmSync(home, { recursive: true, force: true }));
