import { defineConfig } from "vitest/config";

// The peer range has two major versions of SignalDB, so each test runs on the two versions. The package
// "signaldb-core-2" is "@signaldb/core" 2 under a second name.
export default defineConfig({
  test: {
    projects: [
      { extends: true, test: { name: "signaldb-1", include: ["src/**/*.test.ts"], exclude: ["src/signaldb-2.test.ts"] } },
      {
        extends: true,
        resolve: { alias: { "@signaldb/core": "signaldb-core-2" } },
        test: { name: "signaldb-2", include: ["src/**/*.test.ts"] },
      },
    ],
  },
});
