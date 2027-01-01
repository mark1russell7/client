/**
 * A host process of a test loads the source of the package with this module: `node --import <this file>`. Node removes the types. A
 * relative import of the source names the built file (`./x.js`), so the hook gives the source file (`./x.ts`) in its place. Thus the
 * test needs no build of this package, and it cannot pass on an old build.
 */
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

registerHooks({
  resolve(specifier, context, next) {
    if (/^(\.{1,2}\/|file:)/.test(specifier) && specifier.endsWith(".js") && context.parentURL !== undefined && !context.parentURL.includes("/node_modules/")) {
      const source = new URL(specifier.replace(/\.js$/, ".ts"), context.parentURL);
      if (source.protocol === "file:" && existsSync(fileURLToPath(source))) return next(source.href, context);
    }
    return next(specifier, context);
  },
});
