/**
 * Importing this file registers the procedures of @procedures/apps in the global registry:
 * `import "@procedures/apps/register"`. The package root registers nothing.
 */

import { registerAppsProcedures } from "./module.js";

export * from "./module.js";

registerAppsProcedures();
