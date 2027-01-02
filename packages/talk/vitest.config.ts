import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const source = (name: string): string => fileURLToPath(new URL(`src/${name}.ts`, import.meta.url));

// The demo imports this package by its name, as an app does. In the tests, that name is the source and not an old build
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@procedures\/talk$/, replacement: source("index") },
      { find: /^@procedures\/talk\/(module|dialog|browser|worklet)$/, replacement: source("$1") },
    ],
  },
});
