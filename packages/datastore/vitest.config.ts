import { defineConfig } from "vitest/config";

// The property tests do many runs, and a CI runner with much load is more than ten times slower than a free computer.
export default defineConfig({
  test: {
    testTimeout: 30000,
  },
});
