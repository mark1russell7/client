/**
 * Importing this file registers the procedures of @procedures/highways in the global registry:
 * `import "@procedures/highways/register"`. The package root registers nothing.
 */

import { registerHighwaysProcedures } from "./module.js";

export * from "./module.js";

registerHighwaysProcedures();
