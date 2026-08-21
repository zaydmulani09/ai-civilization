import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@ai-civ/shared": r("./shared/src/index.ts"),
      "@ai-civ/simulation": r("./simulation/src/index.ts"),
      "@ai-civ/persistence": r("./persistence/src/index.ts"),
      "@ai-civ/ai": r("./ai/src/index.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
