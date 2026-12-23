/**
 * Importing this file registers the procedures of @procedures/api-report in the global registry:
 * `import "@procedures/api-report/register"`. The package root registers nothing.
 */

import { registerApiReportProcedures } from "./module.js";

export * from "./module.js";

registerApiReportProcedures();
