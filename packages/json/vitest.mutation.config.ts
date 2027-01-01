import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // These two start other processes, so they detect no mutant. The gate in `bench/` counts the blocks of the code, and a mutant adds blocks
    exclude: ["src/readme.test.ts", "src/startup.test.ts"],
  },
});
