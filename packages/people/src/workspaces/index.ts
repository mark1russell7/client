/**
 * The records of people and workspaces, and their changes. The functions are pure, and the data comes from the caller.
 *
 * - The access engine (`@procedures/access/workspaces`) tells who reads and who writes. This part tells how the records change.
 * - A change (change.ts) makes a workspace, makes a join, sets a member or removes a workspace. It waits for one decision.
 * - A record grant (record-grants.ts) shares one record with another workspace. The owners of its home approve it.
 * - The archive (archive.ts) closes a workspace to writes. The access engine refuses each write in it.
 * - The grid (grid.ts) shows each person in each workspace, and explains each right.
 */

export * from "./archive.js";
export * from "./change.js";
export * from "./flow.js";
export * from "./grid.js";
export { ISO } from "./ids.js";
export { canonicalJoinOf, pendingJoinProblems, planJoinNest, withPending, type JoinNestPlan, type JoinNestRequest } from "./joins.js";
export { parseModel, type ParsedModel } from "./parse.js";
export { personalOf } from "./personal.js";
export * from "./record-grants.js";
export * from "./rights.js";
export type { Access, Grant, GrantApproval, PendingGrant, PendingModel, RecordGrant, RecordGrantModel, RecordView, Workspace, WorkspaceArchive, WorkspaceModel } from "./types.js";
