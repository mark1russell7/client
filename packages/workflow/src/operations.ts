/**
 * The operations of the workflow builder as data: each action that a person has in the builder, against the procedure
 * that an agent calls. The parity gate (`parity.host.test.ts`, in `src`) compares this list with the procedures of the package and
 * with the tools of an MCP server.
 *
 * A document operation changes a document and stores nothing. The table `OPERATIONS` of `@mark1russell7/workflow` lists
 * most of them. A host operation uses the store or the runner of the host. `HOST_OPERATIONS` lists these.
 */

import { OPERATIONS, type OperationTable } from "@mark1russell7/workflow";

/** The access of an operation to the workspace that its input names. */
export type HostAccess = "read" | "write";

/** The facts of one host operation. */
export interface HostOperationSpec {
  /** The part of the host that does the operation. */
  readonly on: "store" | "runner";
  /** The access to the workspace. The host decides if the caller has it. */
  readonly access: HostAccess;
  /** One sentence for a person and for a model. */
  readonly summary: string;
}

/** The id of a host operation. */
export type HostOperationId = "list" | "read" | "save" | "remove" | "run" | "readRun";

/** The operations of the builder on the store and the runner of the host, by their ids. */
export const HOST_OPERATIONS: Readonly<Record<HostOperationId, HostOperationSpec>> = {
  list: { on: "store", access: "read", summary: "List the saved workflows of a workspace, each with its id, its name and the time of its last save" },
  read: { on: "store", access: "read", summary: "Read a saved workflow with its document" },
  save: { on: "store", access: "write", summary: "Save a workflow document under an id. A save under a used id replaces the document. The answer lists the problems of the document" },
  remove: { on: "store", access: "write", summary: "Remove a saved workflow. The records of its runs stay" },
  run: { on: "runner", access: "write", summary: "Run a saved workflow. The answer comes when the run has its record, and the run goes on. Read its state with workflows.readRun" },
  readRun: { on: "runner", access: "read", summary: "Read the state of a run of a workspace: its status, its times, and its outputs after the end" },
};

/** One operation of the builder. */
export interface BuilderOperation {
  /** The id of the operation, for example `addJob` or `save`. */
  readonly id: string;
  /** The key of its procedure, which is also the name of its MCP tool, for example `workflow.addJob`. */
  readonly procedure: string;
  /** The access to the workspace. A document operation has none, because it reads and stores nothing of a workspace. */
  readonly access?: HostAccess;
}

/** This function gives the list of the operations of the builder: the document operations, then the host operations. */
export function builderOperations(table: OperationTable = OPERATIONS): readonly BuilderOperation[] {
  return [
    ...["create", ...Object.keys(table), "outputChoices", "check"].map((id) => ({ id, procedure: `workflow.${id}` })),
    ...Object.entries(HOST_OPERATIONS).map(([id, { access }]) => ({ id, procedure: `workflows.${id}`, access })),
  ];
}
