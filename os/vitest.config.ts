import { defineConfig } from "vitest/config";

// Plain unit tests: shared logic and the Worker's handlers against real SQLite
// (node:sqlite) with the migrations applied. No Vite plugins here.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
  },
});
