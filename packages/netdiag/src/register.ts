/**
 * Importing this file registers the procedures of @procedures/netdiag in the global registry:
 * `import "@procedures/netdiag/register"`. The package root registers nothing.
 */

import { registerNetdiagProcedures } from "./module.js";

export * from "./module.js";

registerNetdiagProcedures();
