---
"@procedures/compiler": patch
---

`generateExportsManifest` reads the TypeScript source of a package as a bundler does. An import with no file extension, with `.js` and with `.ts` all resolve. Before, a function behind an import with no extension was missing from the manifest. A declaration file keeps the resolution of Node.js.

PATCH: a bug fix that is backward compatible.
