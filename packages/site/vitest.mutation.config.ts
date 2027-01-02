import { defineConfig } from "vitest/config";

// The unit tests of the nightly mutation lane. It mutates the sources of the site. These four files test only the scripts of
// the build, and they read the documents of other packages, which are not in the copy of the mutation tests.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    exclude: ["src/build-time/docs-data.test.ts", "src/build-time/measured.test.ts", "src/build-time/measured-record.test.ts", "src/lib/kpi-data.test.ts"],
  },
});
