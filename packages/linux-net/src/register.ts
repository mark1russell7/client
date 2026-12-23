/**
 * An import of this file registers the procedures of @procedures/linux-net in the global registry:
 * `import "@procedures/linux-net/register"`. The package root registers nothing.
 */

import { registerLinuxNetProcedures } from "./module.js";

export * from "./module.js";

registerLinuxNetProcedures();
