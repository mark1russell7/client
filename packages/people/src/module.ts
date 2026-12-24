/**
 * The procedures of `@procedures/people` as data. An import of this file registers nothing.
 *
 * The procedures need the stores and the rules of a host, so `peopleModule` has none. A host gives them to `createPeopleRecordsModule()`:
 *
 * ```ts
 * createRegistry(createPeopleRecordsModule({ workspaces: { store, callerOf, proveDecision }, projects: { store: projects, kinds } }));
 * ```
 */

import { defineModule, type ProcedureModule } from "@procedures/client/browser";
import { projectProcedures, workspaceProcedures } from "./procedures.js";
import { ProjectEngine, type ProjectEngineOptions } from "./project-engine.js";
import { WorkspaceEngine, type WorkspaceEngineOptions } from "./workspace-engine.js";

/** The options of the module. */
export interface PeopleRecordsOptions {
  readonly workspaces: WorkspaceEngineOptions;
  /** The projects. Absent: the module has only the procedures of the workspaces. */
  readonly projects?: Omit<ProjectEngineOptions, "workspaces"> | undefined;
}

/** This function gives the module of the workspaces and the projects of a host. */
export function createPeopleRecordsModule(options: PeopleRecordsOptions): ProcedureModule {
  const workspaces = new WorkspaceEngine(options.workspaces);
  const projects = options.projects === undefined ? [] : projectProcedures(new ProjectEngine({ ...options.projects, workspaces }));
  return defineModule("@procedures/people", [...workspaceProcedures(workspaces), ...projects]);
}

/** The module of `@procedures/people` with no procedure. The procedures come from `createPeopleRecordsModule()`. */
export const peopleModule: ProcedureModule = defineModule("@procedures/people", []);

export default peopleModule;
