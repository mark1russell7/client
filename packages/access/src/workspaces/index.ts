/**
 * Workspaces, an add-on of the access engine: scopes of records with members, grants between workspaces and label rules.
 *
 * - The model (model.ts) is data: people, workspaces, members, grants, budget shares and label rules.
 * - The roles (roles.ts) are data: the built-in roles `owner`, `member` and `reader`, and the custom roles of the model.
 * - The label of a record (labels.ts) is its workspace: the scope of the record.
 * - The policy (policy.ts) makes each workspace a scope with an access list, so the engine gives each decision.
 * - The record scopes (records.ts) make one record a scope with its home as parent, so a record grant shares one record, not a workspace.
 * - The checks (checks.ts) answer the questions of a host: who reads a record, who writes it, and how data moves.
 * - The changes (changes.ts) are typed changes of the members, the roles and the grants, with their guard, their step-up and their event.
 * - The decisions (decisions.ts) are each answer of a model by its words, and the diff of the answers of two models or two engines.
 * - A pipeline (pipeline.ts) is data: its stages, and the moves of the work from one stage into the next through a join.
 *
 * The add-on names no app, no person and no workspace. The data comes from the caller.
 */

export { ACCESS, ID_PATTERN, isSoundModel, modelProblems, personOf, soundModel, workspaceById } from "./model.js";
export type { Budget, Grant, GrantAccess, LabelRule, LabelRules, Member, Person, RulePattern, SoundModel, SoundModelResult, Workspace, WorkspaceModel } from "./model.js";
export {
  applyChange,
  CHANGE_EVENT_PREFIX,
  CHANGE_KINDS,
  changeBefore,
  changeEvent,
  changeRight,
  changeWorkspace,
  changeWorkspaces,
  checkChange,
  explainRight,
  peopleView,
  REFUSAL_CODES,
  STEP_UP_MAX_AGE_MS,
  STEP_UP_MAX_SKEW_MS,
} from "./changes.js";
export type { ChangeBefore, ChangeDecision, ChangeKind, ChangeRequest, PeopleChange, PeopleEvent, PeopleView, PeopleWorkspaceView, RecordGrantChange, RefusalCode, RightExplanation, StepUp } from "./changes.js";
export { isJoin, joinNotes, joinProblems, joinScope, joinSides, joinTree } from "./joins.js";
export type { JoinNode, JoinScope } from "./joins.js";
export { DEFAULT_ROLES, MEMBER_ROLES, ROLE_RIGHTS, roleApplies, roleGives, roleProblems, roleRights, rolesOf, WORKSPACE_RIGHTS } from "./roles.js";
export type { BuiltInRole, MemberRole, Role } from "./roles.js";
export { moveKey, PIPELINE_NOTES, PIPELINE_PROBLEMS, pipelineFindings, pipelineMove, pipelinePlan, pipelineTable, withPipelinePlan } from "./pipeline.js";
export type { MoveDecision, Pipeline, PipelineFinding, PipelineFindingCode, PipelineMove, PipelinePlan, PipelinePlanOptions, PipelinePlanParent, PipelineRow, PipelineStage } from "./pipeline.js";
export { countLabels, labelOf, ruleMatches, valueMatches } from "./labels.js";
export type { Label, LabelCounts, LabelOptions, LabelSource, Subject } from "./labels.js";
export { canIn, personSubject, WORKSPACE_POLICY, WORKSPACE_PREFIX, workspaceAccess, workspaceLists, workspaceScope, workspaceSubject } from "./policy.js";
export type { WorkspaceSubject } from "./policy.js";
export { RECORD_ID_MAX } from "./ids.js";
export { recordGrantProblems } from "./record-problems.js";
export { homeOfScope, ownersOf, RECORD_KINDS, RECORD_POLICY, RECORD_PREFIX, recordAccess, recordGrantsOf, recordGrantState, recordGrantWaitsFor, recordLists, recordScope } from "./records.js";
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
  newReaders,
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
export { decisionCount, decisionDiff, decisionsOf } from "./decisions.js";
export type { DecisionChange, DecisionEngine } from "./decisions.js";
