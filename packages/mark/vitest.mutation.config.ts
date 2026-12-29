import { defineConfig } from "vitest/config";

// The unit tests of the nightly mutation lane. The mutation tests change the sources, so the built `dist/manifest.json` is
// not the manifest of these sources. Thus the two files that need a fresh manifest do not start here.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    exclude: ["src/lazy.test.ts", "src/manifest.test.ts"],
    testTimeout: 30000,
  },
});
