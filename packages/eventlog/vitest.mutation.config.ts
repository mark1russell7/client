import { defineConfig } from "vitest/config";

// The unit tests of the nightly mutation lane. One test of the matrix takes more than a minute, and each mutant that it
// covers starts it again. Thus the matrix does not start here: the job of the tests holds it.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    exclude: ["src/matrix.test.ts"],
  },
});
