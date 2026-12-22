/**
 * An import of this file registers the procedures of @procedures/optional-schema in the global registry:
 * `import "@procedures/optional-schema/register"`. The package root registers nothing.
 */

import { registerOptionalSchemaProcedures } from "./module.js";

export * from "./module.js";

registerOptionalSchemaProcedures();
