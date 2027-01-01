/**
 * An import of this file registers the procedures of @procedures/structures in the global registry:
 * `import "@procedures/structures/register"`. The package root registers nothing.
 */

import { registerStructuresProcedures } from "./module.js";

export * from "./module.js";

registerStructuresProcedures();
