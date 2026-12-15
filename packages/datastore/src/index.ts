// The root registers nothing: import "@procedures/datastore/register", or give the module to createRegistry()
export * from "./module.js";
export * from "./types.js";
export { DATASTORE_ATTRIBUTES, DATASTORE_DURATION, DATASTORE_DURATION_BUCKETS, DATASTORE_FAILURE_EVENT, DATASTORE_SCOPE, type DatastoreOutcome } from "./telemetry.js";
