/**
 * An import of this file registers the procedures of @procedures/etcdctl in the global registry:
 * `import "@procedures/etcdctl/register"`. The package root registers nothing.
 */

import { registerEtcdctlProcedures } from "./module.js";

export * from "./module.js";

registerEtcdctlProcedures();
