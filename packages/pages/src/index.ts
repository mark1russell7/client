// The root registers nothing: import "<package>/register", or give the module to createRegistry()
export * from "./module.js";
export * from "./types.js";
export * from "./draw.js";
export * from "./limits.js";
export { PAGES_SCOPE, PAGES_DURATION, PAGES_FAILURE_EVENT, PAGES_ATTRIBUTES, PAGES_DURATION_BUCKETS, type PagesOutcome } from "./telemetry.js";
