/**
 * People, workspaces and projects as records, with their procedures. An import of this file registers nothing.
 *
 * - `createPeopleRecordsModule` gives the procedures of a host: its stores, its callers and its kinds of records.
 * - `WorkspaceEngine` and `ProjectEngine` are the same operations as plain classes.
 * - The entries `./workspaces` and `./projects` have the pure functions on the records.
 */

export * from "./errors.js";
export * from "./memory.js";
export { createPeopleRecordsModule, peopleModule, type PeopleRecordsOptions } from "./module.js";
export { projectProcedures, workspaceProcedures } from "./procedures.js";
export * from "./project-engine.js";
export type { CommitResult, EngineOptions, ProjectsCommit, ProjectsSnapshot, ProjectsStore, WorkspacesCommit, WorkspacesEvent, WorkspacesSnapshot, WorkspacesStore } from "./store.js";
export { HOST_SPAN, OPERATION_SPAN, PEOPLE_ATTRIBUTES, PEOPLE_METRICS, PEOPLE_SCOPE } from "./telemetry.js";
export * from "./workspace-engine.js";
