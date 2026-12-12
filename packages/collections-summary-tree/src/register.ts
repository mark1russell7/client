/**
 * An import of this file registers the procedures of @procedures/collections-summary-tree in the global registry:
 * `import "@procedures/collections-summary-tree/register"`. The package root registers nothing.
 */

import { registerCollectionsSummaryTreeProcedures } from "./module.js";

export * from "./module.js";

registerCollectionsSummaryTreeProcedures();
