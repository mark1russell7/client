// The root registers nothing: import "@procedures/workflow/register", or give the module to createRegistry()
export * from "./module.js";
export * from "./types.js";
export { WORKFLOW_ATTRIBUTES, WORKFLOW_DURATION, WORKFLOW_DURATION_BUCKETS, WORKFLOW_FAILURE_EVENT, WORKFLOW_SCOPE, type WorkflowOutcome } from "./telemetry.js";
