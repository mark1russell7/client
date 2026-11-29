/**
 * An import of this file registers the procedures of @procedures/sink in the global registry:
 * `import "@procedures/sink/register"`. The package root registers nothing.
 */

import { registerSinkProcedures } from "./module.js";

export * from "./module.js";

registerSinkProcedures();
