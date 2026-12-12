/**
 * An import of this file registers the procedures of @procedures/collections-graph in the global registry:
 * `import "@procedures/collections-graph/register"`. The package root registers nothing.
 */

import { registerCollectionsGraphProcedures } from "./module.js";

export * from "./module.js";

registerCollectionsGraphProcedures();
