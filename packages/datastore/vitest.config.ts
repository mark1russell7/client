import { defineConfig } from "vitest/config";

// The property tests do many runs, and a CI runner with much load is more than ten times slower than a free computer.
export default defineConfig({
  test: {
    // The tests of the speed gate run with the package. They read no clock.
    include: ["src/**/*.test.ts", "bench/**/*.test.ts"],
    testTimeout: 30000,
    // The cleanup hooks drop databases of a real server on the same loaded runner.
    hookTimeout: 30000,
  },
});
