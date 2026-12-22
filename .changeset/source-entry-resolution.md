---
"@procedures/compiler": patch
---

The generator of an exports manifest reads the entry of a source package whose imports have no file extension. Before, it resolved each entry as Node.js does, so an `export * from "./module"` of a TypeScript source entry gave no function, and the wraps gate passed with no procedure for it. A TypeScript source entry now resolves as a bundler does. A declaration file keeps the resolution of Node.js.

PATCH: before 1.0.0, a backward-compatible bug fix raises PATCH.
