/**
 * Workspaces, an add-on of the access engine: scopes of records with members, grants between workspaces and label rules.
 *
 * - The model (model.ts) is data: people, workspaces, members, grants, budget shares and label rules.
 * - The label of a record (labels.ts) is its workspace: the scope of the record.
 * - The policy (policy.ts) makes each workspace a scope with an access list, so the engine gives each decision.
 * - The record scopes (records.ts) make one record a scope with its home as parent, so a record grant shares one record, not a workspace.
 * - The checks (checks.ts) answer the questions of a host: who reads a record, who writes it, and how data moves.
 * - The changes (changes.ts) are typed changes of the members and the grants, with their guard, their step-up and their event.
 *
 * The add-on names no app, no person and no workspace. The data comes from the caller.
 */

export { ACCESS, ID_PATTERN, MEMBER_ROLES, modelProblems, personOf, workspaceById } from "./model.js";
export type { Budget, Grant, GrantAccess, LabelRule, LabelRules, Member, MemberRole, Person, RulePattern, Workspace, WorkspaceModel } from "./model.js";
export {
  applyChange,
  CHANGE_EVENT_PREFIX,
  CHANGE_KINDS,
  changeBefore,
  changeEvent,
  changeRight,
  changeWorkspace,
  checkChange,
  explainRight,
  peopleView,
  REFUSAL_CODES,
  STEP_UP_MAX_AGE_MS,
  STEP_UP_MAX_SKEW_MS,
} from "./changes.js";
export type { ChangeBefore, ChangeDecision, ChangeKind, ChangeRequest, PeopleChange, PeopleEvent, PeopleView, PeopleWorkspaceView, RefusalCode, RightExplanation, StepUp } from "./changes.js";
export { isJoin, joinNotes, joinProblems, joinScope, joinSides, joinTree } from "./joins.js";
export type { JoinNode, JoinScope } from "./joins.js";
export { countLabels, labelOf, ruleMatches, valueMatches } from "./labels.js";
export type { Label, LabelCounts, LabelOptions, LabelSource, Subject } from "./labels.js";
export { canIn, personSubject, ROLE_RIGHTS, WORKSPACE_POLICY, WORKSPACE_PREFIX, WORKSPACE_RIGHTS, workspaceAccess, workspaceLists, workspaceScope, workspaceSubject } from "./policy.js";
export type { WorkspaceSubject } from "./policy.js";
export { homeOfScope, RECORD_KINDS, RECORD_POLICY, RECORD_PREFIX, recordAccess, recordGrantsOf, recordGrantState, recordGrantWaitsFor, recordLists, recordScope } from "./records.js";
export type { RecordGrant, RecordGrantApproval, RecordGrantModel, RecordGrantState, RecordKind, RecordRef } from "./records.js";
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
