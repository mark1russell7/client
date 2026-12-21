/**
 * Workspaces, an add-on of the access engine: scopes of records with members, grants between workspaces and label rules.
 *
 * - The model (model.ts) is data: people, workspaces, members, grants, budget shares and label rules.
 * - The roles (roles.ts) are data: the built-in roles `owner`, `member` and `reader`, and the custom roles of the model.
 * - The label of a record (labels.ts) is its workspace: the scope of the record.
 * - The policy (policy.ts) makes each workspace a scope with an access list, so the engine gives each decision.
 * - The checks (checks.ts) answer the questions of a host: who reads a record, who writes it, and how data moves.
 *
 * The add-on names no app, no person and no workspace. The data comes from the caller.
 */

export { ACCESS, ID_PATTERN, modelProblems, personOf, workspaceById } from "./model.js";
export type { Budget, Grant, GrantAccess, LabelRule, LabelRules, Member, Person, RulePattern, Workspace, WorkspaceModel } from "./model.js";
export { isJoin, joinNotes, joinProblems, joinScope, joinSides, joinTree } from "./joins.js";
export type { JoinNode, JoinScope } from "./joins.js";
export { DEFAULT_ROLES, MEMBER_ROLES, ROLE_RIGHTS, roleApplies, roleGives, roleProblems, roleRights, rolesOf, WORKSPACE_RIGHTS } from "./roles.js";
export type { BuiltInRole, MemberRole, Role } from "./roles.js";
export { countLabels, labelOf, ruleMatches, valueMatches } from "./labels.js";
export type { Label, LabelCounts, LabelOptions, LabelSource, Subject } from "./labels.js";
export { canIn, personSubject, WORKSPACE_POLICY, WORKSPACE_PREFIX, workspaceAccess, workspaceLists, workspaceScope, workspaceSubject } from "./policy.js";
export type { WorkspaceSubject } from "./policy.js";
export {
  ALL,
  canAccess,
  canFlow,
  canRead,
  canReadDoc,
  canWrite,
  canWriteDoc,
  flowPaths,
  flowTable,
  linkView,
  memberships,
  mixedLabels,
  pickWorkspace,
  PRIVATE_ITEM,
  reach,
  readable,
  readersOf,
  selectionOf,
  writable,
  writeChoices,
} from "./checks.js";
export type { AccessDecision, FlowCheck, FlowRow, LinkTarget, LinkView, PickResult, WriteChoice } from "./checks.js";
