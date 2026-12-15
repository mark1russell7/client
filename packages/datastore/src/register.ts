/**
 * An import of this file registers the procedures of @procedures/datastore in the global registry:
 * `import "@procedures/datastore/register"`. The package root registers nothing.
 */

import { registerDatastoreProcedures } from "./module.js";

export * from "./module.js";

registerDatastoreProcedures();
