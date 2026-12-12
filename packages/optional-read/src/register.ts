/**
 * An import of this file registers the procedures of @procedures/optional-read in the global registry:
 * `import "@procedures/optional-read/register"`. The package root registers nothing.
 */

import { registerOptionalReadProcedures } from "./module.js";

export * from "./module.js";

registerOptionalReadProcedures();
