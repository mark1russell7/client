import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // The tests of the speed gate run with the package, so a change to the gate meets its tests in each pull request.
    include: ["src/**/*.test.ts", "bench/**/*.test.ts"],
  },
});
