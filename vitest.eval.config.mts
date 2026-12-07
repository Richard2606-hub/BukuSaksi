import { defineConfig } from "vitest/config";
import path from "node:path";

// npm run eval: the ILMU half of the evaluation (tests/eval/ilmu.eval.ts). Not run in CI.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/eval/**/*.eval.ts"],
    testTimeout: 10 * 60 * 1000,
    fileParallelism: false,
    sequence: { concurrent: false },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "."),
    },
  },
});
