/**
 * Importing this file registers the procedures of @procedures/files in the global registry:
 * `import "@procedures/files/register"`. The package root registers nothing.
 */

import { registerFilesProcedures } from "./module.js";

export * from "./module.js";

registerFilesProcedures();
