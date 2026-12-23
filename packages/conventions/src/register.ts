/**
 * Importing this file registers the procedures of @procedures/conventions in the global registry:
 * `import "@procedures/conventions/register"`. The package root registers nothing.
 */

import { registerConventionsProcedures } from "./module.js";

export * from "./module.js";

registerConventionsProcedures();
