import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Database policy tests. PGlite (simulated Supabase) by default; set
// OPENVIEW_TEST_DATABASE_URL to run against a disposable real Supabase DB.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["supabase/tests/**/*.test.ts"],
    environment: "node",
    testTimeout: 30000,
    hookTimeout: 60000,
    fileParallelism: false,
  },
});
