/**
 * An import of this file registers the procedures of @procedures/workflow in the global registry:
 * `import "@procedures/workflow/register"`. The package root registers nothing.
 */

import { registerWorkflowProcedures } from "./module.js";

export * from "./module.js";

registerWorkflowProcedures();
