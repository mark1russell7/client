import { defineConfig } from "vitest/config";

// The include and the environment stay the defaults of vitest
export default defineConfig({
  test: {
    // No test reads the git configuration of the machine, or writes to the repository of a git hook
    setupFiles: ["./test/setup.ts"],
  },
});
