import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/empty.ts", import.meta.url)),
    },
  },
  // Tests with a real Postgres are slow on a busy machine.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 60_000, maxWorkers: 3 },
});
