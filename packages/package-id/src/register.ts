/**
 * Importing this file registers the procedures of @procedures/package-id in the global registry:
 * `import "@procedures/package-id/register"`. The package root registers nothing.
 */

import { registerPackageIdProcedures } from "./module.js";

export * from "./module.js";

registerPackageIdProcedures();
