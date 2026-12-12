/**
 * An import of this file registers the procedures of @procedures/collections in the global registry:
 * `import "@procedures/collections/register"`. The package root and the `./module` entry register
 * nothing.
 */

import { registerCollectionsProcedures } from "./module.js";

export * from "./module.js";

registerCollectionsProcedures();
