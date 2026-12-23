/**
 * An import of this file registers the procedures of @procedures/kube in the global registry:
 * `import "@procedures/kube/register"`. The package root registers nothing.
 */

import { registerKubeProcedures } from "./module.js";

export * from "./module.js";

registerKubeProcedures();
