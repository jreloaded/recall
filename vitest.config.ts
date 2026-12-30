import { defineConfig } from "vitest/config";
import "./scripts/build-page.mjs";

export default defineConfig({ test: { setupFiles: ["test/setup.ts"], include: ["test/**/*.test.ts"], testTimeout: 30_000 } });
