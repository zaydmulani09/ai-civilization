import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Resolve workspace packages to their TypeScript sources so the client runs
// without a prior package build step.
const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@ai-civ/shared": r("../shared/src/index.ts"),
      "@ai-civ/simulation": r("../simulation/src/index.ts"),
      "@ai-civ/ai": r("../ai/src/index.ts"),
    },
  },
});
