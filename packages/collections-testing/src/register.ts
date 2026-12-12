/**
 * An import of this file registers the procedures of @procedures/collections-testing in the global registry:
 * `import "@procedures/collections-testing/register"`. The package root registers nothing.
 */

import { registerCollectionsTestingProcedures } from "./module.js";

export * from "./module.js";

registerCollectionsTestingProcedures();
