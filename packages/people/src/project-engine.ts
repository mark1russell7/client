/**
 * The engine of the projects on a store of the host. It has the changes of a project and of its members, the merges, the shares and the ledger.
 *
 * - The rights on a project are the rights on its workspace. A caller who does not read a thing gets the answer of no thing.
 * - The kinds of the members come from the host (`MemberSource`). The engine adds the kind `project`.
 * - The old id of a joined project opens the project that stands.
 * - A write checks each rule before its one commit. A stale commit reads the stores again and checks each rule again.
 * - The rights come from the store of the workspaces. A change of the rights at the same time as a write counts from the next call.
 */

import { isRecord } from "@mark1russell7/optional/read";
import type { ProcedureContext } from "@procedures/client/browser";
import type { RecordRef } from "@procedures/access/workspaces";
import { PeopleRefusedError } from "./errors.js";
import { ledgerEntryOf, ledgerText, type LedgerEntry, type LedgerFact, type LedgerKind } from "./projects/ledger.js";
import { isMemberRef, memberCounts, membershipOf, orderMemberships, projectCycle, PROJECT_MEMBER_KIND, type MemberCount, type MemberKind, type ProjectEdge, type ProjectMembership } from "./projects/members.js";
import {
  foldProject,
  projectGroups,
  projectOf,
  PROJECT_GOAL_MAX,
  PROJECT_KIND,
  PROJECT_NAME_MAX,
  rootProject,
  sameMember,
  uniqueRefs,
  type FoldedProject,
  type Project,
  type ProjectJoin,
  type ProjectMember,
  type ProjectRef,
} from "./projects/project.js";
import { projectShareRows, shareProject, unshareProject, type Shareable, type ProjectShareRow, type ShareRefusal, type ShareResult } from "./projects/share.js";
import { randomPart, STALE, stampId, untilFresh, type EngineOptions, type ProjectsCommit, type ProjectsStore } from "./store.js";
import { activeTraceparent, callHost, observeOperation, reportDropped, type Outcome } from "./telemetry.js";
import type { WorkspaceEngine, WorkspacesRead } from "./workspace-engine.js";
import { canReadRecord } from "./workspaces/record-grants.js";
import { canRead, readable, readersOf, writable, writeChoices } from "./workspaces/rights.js";
import { spaceOf, type Access, type RecordGrantModel, type WorkspaceModel } from "./workspaces/types.js";

/** The facts of one record that is or becomes a member. */
export interface MemberFacts {
  readonly title: string;
  readonly url?: string | undefined;
  /** The workspaces of the record. A person who reads each of them reads the record. */
  readonly workspaces: readonly string[];
  /** The one person who reads the record. Absent: the workspaces give the readers. */
  readonly personal?: string | undefined;
}

/** One kind of member of the host, with the source of its records. */
export interface MemberSource extends MemberKind {
  /** This function gives the facts of some records by their refs. A ref with no record has no entry. */
  facts(refs: readonly string[], context: ProcedureContext): ReadonlyMap<string, MemberFacts> | Promise<ReadonlyMap<string, MemberFacts>>;
  /** This function gives the record as a record grant names it. Absent: no grant can hold a record of the kind. */
  readonly grant?: ((ref: string, facts: MemberFacts) => RecordRef | undefined) | undefined;
}

/** The options of the engine of the projects. */
export interface ProjectEngineOptions extends EngineOptions {
  readonly store: ProjectsStore;
  /** The engine that reads the workspaces, tells the caller and writes the record grants of a share. */
  readonly workspaces: WorkspaceEngine;
  /** The kinds of the members, in the order of the counts. */
  readonly kinds: readonly MemberSource[];
}

/** One member as the caller reads it. */
export interface MemberView extends ProjectMember {
  readonly title: string;
  readonly url?: string | undefined;
}

/** One project as the caller reads it. It has only the members and the joined projects that the caller reads. */
export interface ProjectView {
  readonly id: string;
  readonly name: string;
  readonly workspace: string;
  readonly goal?: string | undefined;
  readonly main?: ProjectRef | undefined;
  readonly members: readonly MemberView[];
  readonly counts: readonly MemberCount[];
  readonly joined: readonly ProjectJoin[];
  readonly by: string;
  readonly at: string;
  /** True when the caller can change the project. */
  readonly writes: boolean;
}

/** The answer of a write. */
export interface ProjectAnswer {
  readonly project: ProjectView;
  /** The count of the things that the call changed. 0: the store has no new version. */
  readonly changed: number;
}

/** One project in a list, with the count of the members of each kind. */
export type ProjectSummary = Omit<ProjectView, "members">;

/** The input of `create`. */
export interface CreateProjectInput {
  readonly name: string;
  /** The workspace that owns the project. Absent: the one workspace that the caller writes. */
  readonly workspace?: string | undefined;
  readonly goal?: string | undefined;
  readonly members?: readonly ProjectRef[] | undefined;
  /** The main member. It must be one of the members. */
  readonly main?: ProjectRef | undefined;
}

/** The input of `update`. An absent field stays as it is. */
export interface UpdateProjectInput {
  readonly project: string;
  readonly name?: string | undefined;
  /** The new goal. An empty text removes the goal. */
  readonly goal?: string | undefined;
  /** The new main member, which must be a member. `null` removes the main member. */
  readonly main?: ProjectRef | null | undefined;
}

/** The input of `move`: a project and the workspace that owns it after the move. */
export interface MoveProjectInput {
  readonly project: string;
  readonly workspace: string;
}

/** The input of `moveMember`: a member, the project that it leaves and the project that it joins. */
export interface MoveMemberInput {
  readonly member: ProjectRef;
  readonly from: string;
  readonly to: string;
}

/** The call that takes a move back. The rules apply to it too, so a later change can refuse it. It does not set a main member again. */
export interface MoveUndo {
  /** The name of the procedure, for example `people.projects.move`. */
  readonly procedure: string;
  readonly input: MoveProjectInput | MoveMemberInput | { readonly project: string; readonly members: readonly ProjectRef[] };
}

/**
 * The answer of a move: the project after it, and the call that takes it back.
 * A move that changes nothing has no `undo`. A project move that the rules do not let back has none too.
 */
export interface MoveAnswer extends ProjectAnswer {
  readonly undo?: MoveUndo | undefined;
}

/** The answer of the preview of a move. The lists have the ids of people. */
export interface MovePreview {
  /** The count of the things that the move changes. */
  readonly changed: number;
  /** The people who read the project only after the move. */
  readonly gains: readonly string[];
  /** The people who read the project only before the move. */
  readonly losses: readonly string[];
  /** The people who read the new project of a member and do not read the member. Absent: the caller does not read the workspaces of the member. */
  readonly blind?: readonly string[] | undefined;
}

/** The input of a read of the ledger. */
export interface LedgerInput {
  readonly project: string;
  readonly limit?: number | undefined;
  /** The id of an entry. The answer has only older entries. */
  readonly before?: string | undefined;
  readonly kind?: LedgerKind | undefined;
}

/** The answer of a read of the ledger. */
export interface LedgerAnswer {
  /** The entries that the caller reads, the newest first. */
  readonly entries: readonly LedgerEntry[];
  /** True when older entries exist that the caller reads. */
  readonly more: boolean;
}

/** The name of a workspace. */
export interface WorkspaceName {
  readonly id: string;
  readonly title: string;
}

/** The answer of the read of the shares. */
export interface SharesAnswer {
  readonly project: string;
  readonly home: WorkspaceName;
  readonly workspaces: readonly ProjectShareRow[];
  /** The other workspaces that the caller reads. */
  readonly targets: readonly WorkspaceName[];
  /** The count of the records that a grant can hold. */
  readonly records: number;
  /** The groups of the members that no grant can hold. */
  readonly outside: readonly { readonly title: string; readonly count: number }[];
  readonly writes: boolean;
}

/** The answer of a share or of its end. */
export interface ShareAnswer {
  readonly project: string;
  readonly workspace: string;
  readonly changed: number;
  readonly refused: readonly ShareRefusal[];
}

/** The entries of one answer of the ledger, when the input gives no limit. */
export const LEDGER_LIMIT = 100;

/** The most entries of one answer of the ledger. */
export const LEDGER_LIMIT_MAX = 500;

type Group = [Project, ...Project[]];
type NewEntry = LedgerFact & { readonly project: string };

const keyOf = ({ kind, ref }: ProjectRef): string => `${kind}\u0000${ref}`;
const unknownProject = (id: string): PeopleRefusedError => new PeopleRefusedError("unknown", `unknown project "${id}".`);

/**
 * This function gives the reason that a personal record cannot be in a project of a workspace, or undefined.
 * A personal record joins only a project that no other person reads.
 */
export function personalProblem(model: WorkspaceModel, facts: Pick<MemberFacts, "personal">, workspace: string): string | undefined {
  if (facts.personal === undefined) return undefined;
  const others = [...readersOf(model, [workspace])].some((person) => person !== facts.personal);
  return others ? `it is personal, and other people read the workspace "${workspace}"` : undefined;
}

/** The records of one read of the store, in their stored form and checked. */
interface ProjectsData {
  readonly version: string;
  /** The stored record of each project, by its id. */
  readonly raw: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  /** The member rows of each project, in the add order. */
  readonly rows: ReadonlyMap<string, readonly ProjectMembership[]>;
}

/** The facts of the records that the host gave in one call of the engine. Undefined: the host has no such record. */
type FactsCache = Map<string, MemberFacts | undefined>;

/** A project that the caller reads and writes, with the records of its group. */
interface WrittenProject {
  readonly root: Project;
  readonly group: Group;
}

/** The projects of one read, with the rights of one caller. */
class ProjectsView {
  readonly access: WorkspacesRead;
  readonly data: ProjectsData;
  readonly groups: ReadonlyMap<string, Group>;
  readonly #kinds: readonly MemberSource[];
  readonly #context: ProcedureContext;
  readonly #facts: FactsCache;
  readonly #byId: ReadonlyMap<string, Project>;
  readonly #reads: ReadonlySet<string>;
  readonly #writes: ReadonlySet<string>;

  constructor(access: WorkspacesRead, data: ProjectsData, kinds: readonly MemberSource[], context: ProcedureContext, facts: FactsCache = new Map()) {
    this.access = access;
    this.data = data;
    this.#kinds = kinds;
    this.#context = context;
    this.#facts = facts;
    const projects = [...data.raw.values()].flatMap((record): Project[] => {
      const project = projectOf(record);
      return project === undefined ? [] : [{ ...project, members: (data.rows.get(project.id) ?? []).map(({ kind, ref, by, at }) => ({ kind, ref, by, at })) }];
    });
    this.#byId = new Map(projects.map((project) => [project.id, project]));
    this.#reads = readable(access.model, access.person);
    this.#writes = writable(access.model, access.person);
    this.groups = projectGroups(projects);
  }

  /** This function gives the view as a write leaves it. */
  after({ projects, added, removed }: Pick<ProjectsCommit, "projects" | "added" | "removed">): ProjectsView {
    const raw = new Map(this.data.raw);
    for (const record of projects) raw.set(String(record["id"]), record);
    const rows = new Map(this.data.rows);
    for (const row of removed) rows.set(row.project, (rows.get(row.project) ?? []).filter((one) => !sameMember(one, row)));
    for (const row of added) rows.set(row.project, [...(rows.get(row.project) ?? []), row]);
    return new ProjectsView(this.access, { ...this.data, raw, rows }, this.#kinds, this.#context, this.#facts);
  }

  get model(): RecordGrantModel {
    return this.access.model;
  }

  reads(project: Pick<Project, "workspaceId">): boolean {
    return this.#reads.has(project.workspaceId);
  }

  writes(project: Pick<Project, "workspaceId">): boolean {
    return this.#writes.has(project.workspaceId);
  }

  /** This function gives the id of the project that stands for an id. An id of no project stays as it is. */
  standing(id: string): string {
    const project = this.#byId.get(id);
    return project === undefined ? id : rootProject(project, this.#byId).id;
  }

  /** This function gives a ref in one form: a joined project counts as the project that stands. */
  canonical({ kind, ref }: ProjectRef): ProjectRef {
    return { kind, ref: kind === PROJECT_KIND ? this.standing(ref) : ref };
  }

  /** This function gives one record that the caller reads, with the records of its group. The caller must also read the project that stands. */
  open(id: string): { readonly record: Project; readonly root: Project; readonly group: Group } {
    const record = this.#byId.get(id);
    const group = this.groups.get(this.standing(id));
    if (record === undefined || group === undefined || !this.reads(record) || !this.reads(group[0])) throw unknownProject(id);
    return { record, root: group[0], group };
  }

  opens(id: string): boolean {
    const record = this.#byId.get(id);
    const root = this.#byId.get(this.standing(id));
    return record !== undefined && root !== undefined && this.reads(record) && this.reads(root);
  }

  /** This function gives the records of a group that the caller reads. The caller reads the first one. */
  visible([root, ...others]: Group): Group {
    return [root, ...others.filter((one) => this.reads(one))];
  }

  /** This function asks the host for the facts of some records, with one call for each kind. */
  async load(refs: Iterable<ProjectRef>): Promise<void> {
    const missing = new Map<string, Set<string>>();
    for (const one of refs) {
      if (one.kind === PROJECT_KIND || this.#facts.has(keyOf(one))) continue;
      const list = missing.get(one.kind) ?? new Set<string>();
      missing.set(one.kind, list.add(one.ref));
    }
    await Promise.all(
      this.#kinds.flatMap((source) => {
        const wanted = missing.get(source.kind);
        if (wanted === undefined) return [];
        return callHost("member.facts", () => source.facts([...wanted], this.#context)).then((found) => {
          for (const ref of wanted) this.#facts.set(keyOf({ kind: source.kind, ref }), found.get(ref));
        });
      }),
    );
  }

  /** This function gives the facts of a loaded record, with no rule of a caller. */
  factsOf({ kind, ref }: ProjectRef): MemberFacts | undefined {
    if (kind !== PROJECT_KIND) return this.#facts.get(keyOf({ kind, ref }));
    const project = this.#byId.get(this.standing(ref));
    return project === undefined ? undefined : { title: project.name, workspaces: [project.workspaceId] };
  }

  /** This function gives the facts of a loaded record that the caller reads, or undefined. */
  seen(ref: ProjectRef): MemberFacts | undefined {
    if (ref.kind === PROJECT_KIND) return this.opens(this.standing(ref.ref)) ? this.factsOf(ref) : undefined;
    const facts = this.factsOf(ref);
    if (facts === undefined) return undefined;
    return this.readsRecord(this.access.person, ref, facts) ? facts : undefined;
  }

  /** This function tells if a person reads a loaded record. A personal record has one reader. The workspaces or a grant open each other record. */
  readsRecord(person: string, ref: ProjectRef, facts: MemberFacts): boolean {
    if (facts.personal !== undefined) return facts.personal === person;
    if (canRead(this.model, person, facts.workspaces)) return true;
    const share = this.shareable(ref, facts);
    return share !== undefined && canReadRecord(this.model, person, share.home, share.record);
  }

  /** This function gives a record as a grant can hold it. Its home is its one workspace. */
  shareable({ kind, ref }: ProjectRef, facts: MemberFacts): Shareable | undefined {
    const [home, ...more] = facts.workspaces;
    if (home === undefined || more.length > 0 || facts.personal !== undefined) return undefined;
    const record = this.#kinds.find((source) => source.kind === kind)?.grant?.(ref, facts);
    return record === undefined ? undefined : { record, home, title: facts.title };
  }

  /** This function gives the members of some records of a group, each one time. A joined project counts as the project that stands. */
  members(group: Group): ProjectMember[] {
    const { id } = group[0];
    const out: ProjectMember[] = [];
    for (const member of foldProject(group).members) {
      const one = { ...member, ...this.canonical(member) };
      if (!(one.kind === PROJECT_KIND && one.ref === id) && !out.some((other) => sameMember(other, one))) out.push(one);
    }
    return out;
  }

  /** This function gives a project as the caller reads it. */
  async show(group: Group): Promise<ProjectView> {
    const records = this.visible(group);
    const folded: FoldedProject = foldProject(records);
    const all = this.members(records);
    await this.load(all);
    const members = all.flatMap((member): MemberView[] => {
      const facts = this.seen(member);
      return facts === undefined ? [] : [{ ...member, title: facts.title, ...(facts.url === undefined ? {} : { url: facts.url }) }];
    });
    const { id, name, workspaceId, goal, by, at } = folded;
    const main = folded.main === undefined ? undefined : this.canonical(folded.main);
    return {
      id,
      name,
      workspace: workspaceId,
      ...(goal === undefined ? {} : { goal }),
      ...(main === undefined || !members.some((member) => sameMember(member, main)) ? {} : { main }),
      members,
      counts: memberCounts([...this.#kinds, PROJECT_MEMBER_KIND], members),
      // A link to a project that the caller does not read points to the project that stands
      joined: (folded.joined ?? []).map((join) => (records.some((one) => one.id === join.into) ? join : { ...join, into: id })),
      by,
      at,
      writes: this.writes(folded),
    };
  }

  /** This function gives the projects that each project holds, as edges between the projects that stand. It reads each project, also a hidden one. */
  edges(): ProjectEdge[] {
    return [...this.groups].flatMap(([from, group]) => this.members(group).filter((member) => member.kind === PROJECT_KIND).map((member) => ({ from, to: member.ref })));
  }
}

/** The changes of one write, before the engine adds the version, the ids and the time of the entries. */
interface ProjectsWrite {
  readonly projects?: readonly Readonly<Record<string, unknown>>[] | undefined;
  readonly added?: readonly ProjectMembership[] | undefined;
  readonly removed?: readonly ProjectMembership[] | undefined;
  readonly entries: readonly NewEntry[];
}

/** A move that passed each rule: the project of the answer, its write, its preview and the call that takes it back. */
interface MovePlan {
  readonly project: WrittenProject;
  readonly preview: MovePreview;
  readonly write: ProjectsWrite;
  readonly undo?: MoveUndo | undefined;
}

const byName = (a: Pick<ProjectView, "id" | "name">, b: Pick<ProjectView, "id" | "name">): number => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1);

/** This function gives a stored record with some new fields. A field with the value undefined leaves the record, and each other field stays. */
function recordWith(record: Readonly<Record<string, unknown>>, fields: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries({ ...record, ...fields }).filter(([, value]) => value !== undefined));
}

/** The engine of the projects. Each function takes the context of its call. */
export class ProjectEngine {
  readonly #options: ProjectEngineOptions;
  readonly #kinds: readonly MemberKind[];
  readonly #now: () => number;
  readonly #random: () => string;

  constructor(options: ProjectEngineOptions) {
    const names = [...options.kinds.map((source) => source.kind), PROJECT_KIND];
    const twice = names.find((name, index) => names.indexOf(name) !== index);
    if (twice !== undefined) throw new TypeError(`The kind "${twice}" of a member is there two times. The engine itself has the kind "${PROJECT_KIND}".`);
    this.#options = options;
    this.#kinds = [...options.kinds, PROJECT_MEMBER_KIND];
    this.#now = options.now ?? Date.now;
    this.#random = options.random ?? randomPart;
  }

  /** This function makes a project in a workspace that the caller writes. */
  create(context: ProcedureContext, input: CreateProjectInput): Promise<ProjectAnswer> {
    return this.#writes("projects.create", context, async (view) => {
      const { person } = view.access;
      const workspaceId = this.#owner(view, input.workspace);
      const members = await this.#checkAdd(view, input.members ?? [], workspaceId);
      const main = input.main === undefined ? undefined : view.canonical(input.main);
      if (main !== undefined && !members.some((member) => sameMember(member, main))) throw new PeopleRefusedError("input", "The main member must be one of the members.");
      const at = this.#iso();
      let id = stampId(at, this.#random());
      while (view.data.raw.has(id)) id = stampId(at, randomPart());
      const name = this.#name(input.name);
      const record = recordWith({}, { id, name, workspaceId, goal: this.#goal(input.goal), main, by: person, at });
      return this.#commit(view, id, 1 + members.length, at, {
        projects: [record],
        added: members.map((member, n) => ({ project: id, ...member, by: person, at, n })),
        entries: [{ project: id, kind: "project", change: "made", ref: id, text: ledgerText(name), by: person }, ...members.map((member) => this.#memberEntry(view, id, "added", member))],
      });
    });
  }

  /** This function changes the name, the goal or the main member of a project. The same values write nothing. */
  update(context: ProcedureContext, input: UpdateProjectInput): Promise<ProjectAnswer> {
    return this.#writes("projects.update", context, async (view) => {
      const { root, group } = this.#written(view, input.project);
      const shown = await view.show(group);
      const fields: Record<string, unknown> = {};
      const name = input.name === undefined ? root.name : this.#name(input.name);
      if (name !== root.name) fields["name"] = name;
      if (input.goal !== undefined && this.#goal(input.goal) !== root.goal) fields["goal"] = this.#goal(input.goal);
      const records: Record<string, unknown>[] = [];
      if (input.main === null) {
        // Each record of the group can have a main member. The first one is the main member of the project
        const holders = view.visible(group).filter((one) => one.main !== undefined);
        if (holders.some((one) => !view.writes(one))) throw new PeopleRefusedError("right", "The main member came with a merged project of a workspace that you do not write.");
        if (holders.some((one) => one.id === root.id)) fields["main"] = undefined;
        for (const one of holders) if (one.id !== root.id) records.push(recordWith(view.data.raw.get(one.id) ?? {}, { main: undefined }));
      } else if (input.main !== undefined) {
        const main = view.canonical(input.main);
        if (!shown.members.some((member) => sameMember(member, main))) throw new PeopleRefusedError("unknown", `the project has no ${main.kind} "${main.ref}".`);
        if (shown.main === undefined || !sameMember(shown.main, main)) fields["main"] = main;
      }
      if (Object.keys(fields).length > 0) records.push(recordWith(view.data.raw.get(root.id) ?? {}, fields));
      if (records.length === 0) return { value: { project: shown, changed: 0 }, changed: false };
      return this.#commit(view, root.id, 1, this.#iso(), {
        projects: records,
        entries: [{ project: root.id, kind: "project", change: "changed", ref: root.id, text: ledgerText(name), by: view.access.person }],
      });
    });
  }

  /** This function gives one project. */
  get(context: ProcedureContext, id: string): Promise<{ readonly project: ProjectView }> {
    return this.#reads("projects.get", context, async (view) => ({ project: await view.show(view.open(id).group) }));
  }

  /** This function gives each project that the caller reads, by name. */
  list(context: ProcedureContext): Promise<{ readonly projects: readonly ProjectSummary[] }> {
    return this.#reads("projects.list", context, async (view) => ({ projects: await this.#summaries(view, () => true) }));
  }

  /** This function gives the projects of one record, by name. The caller must read the record. */
  ofRecord(context: ProcedureContext, input: ProjectRef): Promise<{ readonly projects: readonly ProjectSummary[] }> {
    return this.#reads("projects.of-record", context, async (view) => {
      const ref = view.canonical(input);
      await view.load([ref]);
      if (view.seen(ref) === undefined) throw new PeopleRefusedError("unknown", `unknown ${input.kind} "${input.ref}".`);
      return { projects: await this.#summaries(view, (project) => project.members.some((member) => sameMember(member, ref))) };
    });
  }

  /** This function adds members to a project. One bad member refuses the whole call. */
  add(context: ProcedureContext, input: { readonly project: string; readonly members: readonly ProjectRef[] }): Promise<ProjectAnswer> {
    return this.#writes("projects.add", context, async (view) => {
      const { root, group } = this.#written(view, input.project);
      const members = await this.#checkAdd(view, input.members, root.workspaceId, root.id);
      const have = view.members(view.visible(group));
      const fresh = members.filter((ref) => !have.some((member) => sameMember(member, ref)));
      if (fresh.length === 0) return { value: { project: await view.show(group), changed: 0 }, changed: false };
      const at = this.#iso();
      return this.#commit(view, root.id, fresh.length, at, this.#join(view, root.id, fresh, at));
    });
  }

  /** This function takes members out of a project and out of each project that joined it. The records themselves stay as they are. */
  remove(context: ProcedureContext, input: { readonly project: string; readonly members: readonly ProjectRef[] }): Promise<ProjectAnswer> {
    return this.#writes("projects.remove", context, async (view) => {
      const project = this.#written(view, input.project);
      const refs = uniqueRefs(input.members.map((ref) => view.canonical(ref)));
      return this.#commit(view, project.root.id, refs.length, this.#iso(), await this.#leave(view, project, refs));
    });
  }

  /**
   * This function moves a project to another workspace that the caller writes. The members keep their own workspaces, and the shares stay.
   * It refuses a move that shows a personal record to others. It also refuses a move that hides the project from its maker or from a reader of a joined project.
   */
  move(context: ProcedureContext, input: MoveProjectInput): Promise<MoveAnswer> {
    return this.#writes("projects.move", context, (view) => this.#commitMove(view, () => this.#planMove(view, input)));
  }

  /** This function moves a member from one project to another one, in one commit. The caller writes the two projects. The record itself stays as it is. */
  moveMember(context: ProcedureContext, input: MoveMemberInput): Promise<MoveAnswer> {
    return this.#writes("projects.move-member", context, (view) => this.#commitMove(view, (at) => this.#planMember(view, input, at)));
  }

  /** This function shows who gains and who loses a project by a move. It changes nothing, and it refuses each move that `move` or `moveMember` refuses. */
  previewMove(context: ProcedureContext, input: MoveProjectInput | MoveMemberInput): Promise<MovePreview> {
    return this.#reads("projects.preview-move", context, async (view) => (await ("member" in input ? this.#planMember(view, input, this.#iso()) : this.#planMove(view, input))).preview);
  }

  /** This function joins the project `project` to the project `into`. No member moves, and `split` undoes the merge. */
  merge(context: ProcedureContext, input: { readonly project: string; readonly into: string }): Promise<ProjectAnswer> {
    return this.#writes("projects.merge", context, async (view) => {
      const from = this.#written(view, input.project);
      const into = this.#written(view, input.into);
      if (from.root.id === into.root.id) return { value: { project: await view.show(into.group), changed: 0 }, changed: false };
      await this.#checkMerge(view, from, into);
      const { id, name } = from.root;
      return this.#commit(view, into.root.id, 1, this.#iso(), {
        projects: [recordWith(view.data.raw.get(id) ?? {}, { mergedInto: into.root.id })],
        entries: [{ project: into.root.id, kind: "merge", change: "merged", ref: id, text: ledgerText(name), into: into.root.id, by: view.access.person }],
      });
    });
  }

  /** This function takes a project out of the project that it joined. Each of the two has its own members again. */
  split(context: ProcedureContext, id: string): Promise<ProjectAnswer> {
    return this.#writes("projects.split", context, async (view) => {
      const { record, root, group } = view.open(id);
      this.#checkWrite(view, record);
      if (record.id === root.id) return { value: { project: await view.show(group), changed: 0 }, changed: false };
      return this.#commit(view, record.id, 1, this.#iso(), {
        projects: [recordWith(view.data.raw.get(record.id) ?? {}, { mergedInto: undefined })],
        entries: [{ project: root.id, kind: "merge", change: "split", ref: record.id, text: ledgerText(record.name), into: root.id, by: view.access.person }],
      });
    });
  }

  /** This function gives the ledger of a project, the newest entry first. An entry of a thing that the caller does not read stays out. */
  ledger(context: ProcedureContext, input: LedgerInput): Promise<LedgerAnswer> {
    return this.#reads("projects.ledger", context, async (view) => {
      const { root, group } = view.open(input.project);
      const records = view.visible(group);
      const stored = await callHost("projects.ledger", () => this.#options.store.ledger(records.map((record) => record.id)));
      const all = stored.flatMap((value) => ledgerEntryOf(value) ?? []);
      reportDropped("projects.ledger", stored.length - all.length);
      await view.load(all.flatMap(({ member, ref }) => (member === undefined ? [] : [{ kind: member, ref }])));
      const sees = (entry: LedgerEntry): boolean => {
        if (!records.some((record) => record.id === entry.project)) return false;
        if (entry.kind === "project") return true;
        if (entry.kind === "merge") return view.opens(entry.ref);
        return entry.member !== undefined && view.seen({ kind: entry.member, ref: entry.ref }) !== undefined;
      };
      const newest = all.filter(sees).reverse();
      const at = input.before === undefined ? -1 : newest.findIndex((entry) => entry.id === input.before);
      if (input.before !== undefined && at < 0) throw new PeopleRefusedError("unknown", `unknown entry "${input.before}".`);
      const older = newest.slice(at + 1).filter((entry) => input.kind === undefined || entry.kind === input.kind);
      const limit = Math.min(Math.max(input.limit ?? LEDGER_LIMIT, 1), LEDGER_LIMIT_MAX);
      const entries = older.slice(0, limit).map((entry) => (entry.into === undefined || view.opens(entry.into) ? entry : { ...entry, into: root.id }));
      return { entries, more: older.length > limit };
    });
  }

  /** This function gives the workspaces that a project is shared with. */
  shares(context: ProcedureContext, id: string): Promise<SharesAnswer> {
    return this.#reads("projects.shares", context, async (view) => {
      const { root, group } = view.open(id);
      const { records, outside } = await this.#shareables(view, group);
      const { model } = view;
      const workspaces = projectShareRows(model, root.id, records);
      const mine = readable(model, view.access.person);
      const nameOf = ({ id: one, title }: WorkspaceName): WorkspaceName => ({ id: one, title });
      return {
        project: root.id,
        home: nameOf(spaceOf(model, root.workspaceId) ?? { id: root.workspaceId, title: root.workspaceId }),
        workspaces,
        targets: model.workspaces.filter((one) => one.id !== root.workspaceId && mine.has(one.id) && !workspaces.some((row) => row.id === one.id)).map(nameOf),
        records: records.length,
        outside,
        writes: view.writes(root),
      };
    });
  }

  /** This function shares the records of a project with a workspace: one record grant for each record. A second share adds only the new records. */
  share(context: ProcedureContext, input: { readonly project: string; readonly workspace: string; readonly access: readonly Access[]; readonly why: string }): Promise<ShareAnswer> {
    return this.#changeShare("projects.share", context, input, async (view, { root, group }, at) => {
      if (input.workspace === root.workspaceId) throw new PeopleRefusedError("rule", `the workspace "${input.workspace}" owns this project, so it needs no share.`);
      const { records } = await this.#shareables(view, group);
      if (records.length === 0) throw new PeopleRefusedError("rule", "this project has no record that a grant can hold, so a share gives nothing.");
      return shareProject(view.model, { project: root.id, grantee: input.workspace, records, access: input.access, why: input.why.trim(), by: view.access.person, at });
    });
  }

  /** This function ends the share of a project with a workspace. A grant that a person made for one record stays. */
  unshare(context: ProcedureContext, input: { readonly project: string; readonly workspace: string }): Promise<ShareAnswer> {
    return this.#changeShare("projects.unshare", context, input, async (view, { root }, at) => {
      const result = unshareProject(view.model, { project: root.id, grantee: input.workspace, by: view.access.person, at });
      if (result.changed === 0 && result.refused.length === 0) throw new PeopleRefusedError("unknown", `this project has no share with "${input.workspace}".`);
      return result;
    });
  }

  #iso(): string {
    return new Date(this.#now()).toISOString();
  }

  #name(text: string): string {
    const name = text.trim();
    if (name === "" || name.length > PROJECT_NAME_MAX) throw new PeopleRefusedError("input", `The name of a project has 1 to ${PROJECT_NAME_MAX} characters.`);
    return name;
  }

  #goal(text: string | undefined): string | undefined {
    const goal = text?.trim() ?? "";
    if (goal.length > PROJECT_GOAL_MAX) throw new PeopleRefusedError("input", `The goal of a project has ${PROJECT_GOAL_MAX} characters or fewer.`);
    return goal === "" ? undefined : goal;
  }

  /** This function gives the workspace of a new project. */
  #owner(view: ProjectsView, pick: string | undefined): string {
    const { person } = view.access;
    if (pick !== undefined) {
      if (!view.reads({ workspaceId: pick })) throw new PeopleRefusedError("unknown", `"${pick}" is not a workspace that you read.`);
      if (!view.writes({ workspaceId: pick })) throw new PeopleRefusedError("right", `you do not write the workspace "${pick}".`);
      return pick;
    }
    const [only, ...more] = writeChoices(view.model, person).choices;
    if (only === undefined) throw new PeopleRefusedError("right", "you write no workspace, and a project needs one.");
    if (more.length > 0) throw new PeopleRefusedError("input", `Give the workspace of the project: one of ${[only, ...more].join(", ")}.`);
    return only;
  }

  #checkWrite(view: ProjectsView, project: Project): void {
    if (!view.writes(project)) throw new PeopleRefusedError("right", `you do not write the workspace "${project.workspaceId}" of the project.`);
  }

  /** This function gives the write that adds new members to a project. */
  #join(view: ProjectsView, project: string, members: readonly ProjectRef[], at: string): Required<Pick<ProjectsWrite, "added" | "entries">> {
    const first = Math.max(-1, ...(view.data.rows.get(project) ?? []).map((row) => row.n)) + 1;
    return {
      added: members.map((member, index) => ({ project, ...member, by: view.access.person, at, n: first + index })),
      entries: members.map((member) => this.#memberEntry(view, project, "added", member)),
    };
  }

  /** This function gives the write that takes members out of a project and out of each project that joined it. */
  async #leave(view: ProjectsView, { root, group }: WrittenProject, refs: readonly ProjectRef[]): Promise<Required<Pick<ProjectsWrite, "projects" | "removed" | "entries">>> {
    const shown = await view.show(group);
    const absent = refs.find((ref) => !shown.members.some((member) => sameMember(member, ref)));
    if (absent !== undefined) throw new PeopleRefusedError("unknown", `the project has no ${absent.kind} "${absent.ref}".`);
    const leaves = (ref: ProjectRef): boolean => refs.some((one) => sameMember(one, view.canonical(ref)));
    const records = view.visible(group);
    const removed = records.flatMap((record) => (view.data.rows.get(record.id) ?? []).filter(leaves));
    const main = records.filter((record) => record.main !== undefined && leaves(record.main));
    if (records.some((record) => (removed.some((row) => row.project === record.id) || main.includes(record)) && !view.writes(record))) {
      throw new PeopleRefusedError("right", "A member came with a merged project of a workspace that you do not write.");
    }
    return {
      projects: main.map((record) => recordWith(view.data.raw.get(record.id) ?? {}, { main: undefined })),
      removed,
      // The entry goes to the ledger of the first record that had the member, so it goes with that record after a split
      entries: refs.map((ref) => this.#memberEntry(view, removed.find((row) => sameMember(view.canonical(row), ref))?.project ?? root.id, "removed", ref)),
    };
  }

  /** This function checks the move of a project to a workspace, and gives its plan. The texts name no member and no joined project. */
  async #planMove(view: ProjectsView, input: MoveProjectInput): Promise<MovePlan> {
    const { model, access } = view;
    const project = this.#written(view, input.project);
    const { root, group } = project;
    const workspace = this.#owner(view, input.workspace);
    if (workspace === root.workspaceId) return { project, preview: { changed: 0, gains: [], losses: [] }, write: { entries: [] } };
    const before = readersOf(model, [root.workspaceId]);
    const after = readersOf(model, [workspace]);
    // The checks also read the members that the caller does not read
    await view.load(view.members(group));
    const problem = this.#moveProblem(view, group, before, workspace);
    if (problem !== undefined) throw new PeopleRefusedError("rule", `"${root.name}" cannot move to the workspace "${workspace}": ${problem}.`);
    const back = this.#moveProblem(view, group, after, root.workspaceId) === undefined;
    return {
      project,
      preview: { changed: 1, gains: [...after].filter((person) => !before.has(person)), losses: [...before].filter((person) => !after.has(person)) },
      write: {
        projects: [recordWith(view.data.raw.get(root.id) ?? {}, { workspaceId: workspace })],
        entries: [{ project: root.id, kind: "project", change: "moved", ref: root.id, text: ledgerText(root.name), by: access.person }],
      },
      ...(back ? { undo: { procedure: "people.projects.move", input: { project: root.id, workspace: root.workspaceId } } } : {}),
    };
  }

  /** This function gives the rule that keeps a project out of a workspace, or undefined. `before` has the readers of the project before the move. */
  #moveProblem(view: ProjectsView, group: Group, before: ReadonlySet<string>, workspace: string): string | undefined {
    const { model } = view;
    const [root, ...joined] = group;
    const after = readersOf(model, [workspace]);
    if (before.has(root.by) && !after.has(root.by)) return "the person who made it does not read that workspace";
    // A merge has the same rule: each reader of a joined project reads the project that stands
    if (joined.some((one) => [...readersOf(model, [one.workspaceId])].some((person) => !after.has(person)))) return "a person who reads a project that joined it does not read that workspace";
    if (view.members(group).some((member) => personalProblem(model, view.factsOf(member) ?? {}, workspace) !== undefined)) return "it has a personal record, and other people read that workspace";
    return undefined;
  }

  /**
   * This function checks the move of a member between two projects, and gives its plan. The rules are the rules of a remove and of an add.
   * The old id of a merged project in `to` puts the member into that project, so the member goes with it after a split. The undo uses it.
   */
  async #planMember(view: ProjectsView, input: MoveMemberInput, at: string): Promise<MovePlan> {
    const from = this.#written(view, input.from);
    const project = this.#written(view, input.to);
    const { root, group } = project;
    const member = view.canonical(input.member);
    const { projects, removed, entries } = await this.#leave(view, from, [member]);
    if (from.root.id === root.id) return { project, preview: { changed: 0, gains: [], losses: [] }, write: { entries: [] } };
    await this.#checkAdd(view, [member], root.workspaceId, root.id);
    const facts = view.factsOf(member);
    const readers = [...readersOf(view.model, [root.workspaceId])];
    const blind = facts === undefined || !canRead(view.model, view.access.person, facts.workspaces) ? undefined : readers.filter((person) => !view.readsRecord(person, member, facts));
    // The new project can have the member already. Then the member only leaves the old one
    const joins = !view.members(view.visible(group)).some((one) => sameMember(one, member));
    const target = group.find((one) => one.id === input.to && view.writes(one)) ?? root;
    const joined = joins ? this.#join(view, target.id, [member], at) : { added: [], entries: [] };
    const source = removed?.[0]?.project ?? from.root.id;
    // The add of an undo writes to the root, so it cannot give the member back to a merged project
    const undo: MoveUndo | undefined = joins
      ? { procedure: "people.projects.move-member", input: { member, from: root.id, to: source } }
      : source === from.root.id ? { procedure: "people.projects.add", input: { project: source, members: [member] } } : undefined;
    const back = undefined !== undo && (await this.#canAdd(view, member, from.root));
    return {
      project,
      preview: { changed: 1, gains: [], losses: [], ...(blind === undefined ? {} : { blind }) },
      write: { projects, removed, added: joined.added, entries: [...entries, ...joined.entries] },
      ...(back ? { undo } : {}),
    };
  }

  /** This function tells if the rules of an add let a member into a project. */
  async #canAdd(view: ProjectsView, member: ProjectRef, project: Project): Promise<boolean> {
    try {
      await this.#checkAdd(view, [member], project.workspaceId, project.id);
      return true;
    } catch (error) {
      if (error instanceof PeopleRefusedError) return false;
      throw error;
    }
  }

  /** This function writes a plan in one commit. A plan with no change writes nothing. */
  async #commitMove(view: ProjectsView, planOf: (at: string) => Promise<MovePlan>): Promise<Outcome<MoveAnswer> | typeof STALE> {
    const at = this.#iso();
    const { project, preview, write, undo } = await planOf(at);
    if (preview.changed === 0) return { value: { project: await view.show(project.group), changed: 0 }, changed: false };
    const outcome = await this.#commit(view, project.root.id, preview.changed, at, write);
    return outcome === STALE ? STALE : { value: { ...outcome.value, ...(undo === undefined ? {} : { undo }) } };
  }

  /** This function gives the project that stands for an id, when the caller reads and writes it. */
  #written(view: ProjectsView, id: string): WrittenProject {
    const { root, group } = view.open(id);
    this.#checkWrite(view, root);
    return { root, group };
  }

  /** This function checks new members and gives them in one form. `project` is the id of the project, or undefined for a new project. */
  async #checkAdd(view: ProjectsView, refs: readonly ProjectRef[], workspace: string, project?: string): Promise<ProjectRef[]> {
    const members = uniqueRefs(refs.map((ref) => view.canonical(ref)));
    const unknown = ({ kind, ref }: ProjectRef): PeopleRefusedError => new PeopleRefusedError("unknown", `unknown ${kind} "${ref}".`);
    const bad = members.find(({ kind, ref }) => !isMemberRef(this.#kinds, kind, ref));
    if (bad !== undefined) throw unknown(bad);
    await view.load(members);
    for (const member of members) {
      const facts = view.seen(member);
      if (facts === undefined) throw unknown(member);
      const problem = personalProblem(view.model, facts, workspace);
      if (problem !== undefined) throw new PeopleRefusedError("rule", `"${facts.title}" cannot join: ${problem}.`);
    }
    const held = members.filter((member) => member.kind === PROJECT_KIND);
    if (project === undefined || held.length === 0) return members;
    const loop = projectCycle([...view.edges(), ...held.map(({ ref }) => ({ from: project, to: ref }))], project);
    if (loop === undefined) return members;
    // A loop can go through a project that the caller does not read. The text names only the others
    const names = loop.flatMap((id) => (id === project ? [] : (view.seen({ kind: PROJECT_KIND, ref: id })?.title ?? []))).map((title) => `"${title}"`);
    throw new PeopleRefusedError("rule", `a project cannot hold itself: the add makes a loop of projects${names.length === 0 ? "" : ` through ${names.join(", ")}`}.`);
  }

  /** This function refuses a merge that takes the project from a reader, that shows a personal record to others, or that makes a loop. The texts name no member. */
  async #checkMerge(view: ProjectsView, from: { readonly root: Project; readonly group: Group }, into: { readonly root: Project }): Promise<void> {
    const { model } = view;
    const refuse = (why: string): PeopleRefusedError => new PeopleRefusedError("rule", `"${from.root.name}" cannot join "${into.root.name}": ${why}.`);
    const after = readersOf(model, [into.root.workspaceId]);
    if ([...readersOf(model, [from.root.workspaceId])].some((person) => !after.has(person))) throw refuse(`a person who reads it does not read the workspace "${into.root.workspaceId}"`);
    // This check also reads the members that the caller does not read
    const members = view.members(from.group);
    await view.load(members);
    if (members.some((member) => personalProblem(model, view.factsOf(member) ?? {}, into.root.workspaceId) !== undefined)) throw refuse("it has a personal record, and other people read the other project");
    const one = (id: string): string => (id === from.root.id ? into.root.id : id);
    // One of the two can hold the other. The fold leaves that member out
    const edges = view.edges().map((edge) => ({ from: one(edge.from), to: one(edge.to) })).filter((edge) => edge.from !== edge.to);
    if (projectCycle(edges, into.root.id) !== undefined) throw refuse("a project between the two makes a loop of projects");
  }

  #memberEntry(view: ProjectsView, project: string, change: "added" | "removed", { kind, ref }: ProjectRef): NewEntry {
    return { project, kind: "member", change, ref, member: kind, text: ledgerText(view.factsOf({ kind, ref })?.title ?? ref), by: view.access.person };
  }

  async #summaries(view: ProjectsView, keeps: (project: ProjectView) => boolean): Promise<ProjectSummary[]> {
    const groups = [...view.groups.values()].filter(([root]) => view.reads(root));
    // One load for all projects gives one call of the host for each kind
    await view.load(groups.flatMap((group) => view.members(view.visible(group))));
    const shown = await Promise.all(groups.map((group) => view.show(group)));
    return shown.filter(keeps).sort(byName).map(({ members: _members, ...summary }) => summary);
  }

  /** This function gives the members that a grant can hold, and counts the others by group. */
  async #shareables(view: ProjectsView, group: Group): Promise<{ readonly records: readonly Shareable[]; readonly outside: SharesAnswer["outside"] }> {
    const { members } = await view.show(group);
    const records: Shareable[] = [];
    const outside: ProjectMember[] = [];
    for (const member of members) {
      const facts = view.factsOf(member);
      const share = facts === undefined ? undefined : view.shareable(member, facts);
      if (share === undefined) outside.push(member);
      else records.push(share);
    }
    return { records, outside: memberCounts(this.#kinds, outside).map(({ title, count }) => ({ title, count })) };
  }

  #changeShare(
    operation: string,
    context: ProcedureContext,
    input: { readonly project: string; readonly workspace: string },
    step: (view: ProjectsView, project: { readonly root: Project; readonly group: Group }, at: string) => Promise<ShareResult>,
  ): Promise<ShareAnswer> {
    return observeOperation(operation, () =>
      this.#options.workspaces.changeGrants(operation, context, async (access, at) => {
        const view = await this.#view(context, access);
        const project = this.#written(view, input.project);
        const { recordGrants, changed, refused } = await step(view, project, at);
        const first = refused[0];
        if (changed === 0 && first !== undefined) throw new PeopleRefusedError("rule", first.problem);
        return {
          value: { project: project.root.id, workspace: input.workspace, changed, refused },
          ...(changed === 0 ? {} : { recordGrants }),
          event: { workspace: project.root.workspaceId, subject: project.root.id },
        };
      }),
    );
  }

  /** This function reads the projects for the caller of a read of the workspaces. */
  async #view(context: ProcedureContext, access: WorkspacesRead): Promise<ProjectsView> {
    const { store, kinds } = this.#options;
    const snapshot = await callHost("projects.read", () => store.read());
    const rows = new Map<string, ProjectMembership[]>();
    for (const value of snapshot.members) {
      const row = membershipOf(value);
      if (row === undefined) continue;
      const list = rows.get(row.project);
      if (list === undefined) rows.set(row.project, [row]);
      else list.push(row);
    }
    for (const [project, list] of rows) rows.set(project, orderMemberships(list));
    const raw = new Map<string, Readonly<Record<string, unknown>>>();
    for (const value of snapshot.projects) {
      const project = projectOf(value);
      if (project !== undefined && isRecord(value)) raw.set(project.id, value);
    }
    const kept = [...rows.values()].reduce((sum, list) => sum + list.length, raw.size);
    reportDropped("projects.read", snapshot.projects.length + snapshot.members.length - kept);
    return new ProjectsView(access, { version: snapshot.version, raw, rows }, kinds, context);
  }

  async #open(context: ProcedureContext): Promise<ProjectsView> {
    return this.#view(context, await this.#options.workspaces.read(context));
  }

  #reads<T>(operation: string, context: ProcedureContext, answer: (view: ProjectsView) => Promise<T>): Promise<T> {
    return observeOperation(operation, async () => ({ value: await answer(await this.#open(context)) }));
  }

  #writes<T>(operation: string, context: ProcedureContext, attempt: (view: ProjectsView) => Promise<Outcome<T> | typeof STALE>): Promise<T> {
    return observeOperation(operation, () => untilFresh(operation, async () => attempt(await this.#open(context))));
  }

  /** This function writes one change, and gives the project `id` as the change leaves it. */
  async #commit(view: ProjectsView, id: string, changed: number, at: string, write: ProjectsWrite): Promise<Outcome<ProjectAnswer> | typeof STALE> {
    const { projects = [], added = [], removed = [] } = write;
    // The answer is ready before the write. Thus no call of the host can fail between the write and its answer
    const after = view.after({ projects, added, removed });
    const project = await after.show(after.open(id).group);
    const stamp = stampId(at, randomPart());
    const entries = write.entries.map((entry, index): LedgerEntry => ({ ...entry, id: `${stamp}-${String(index).padStart(3, "0")}`, at }));
    const traceparent = activeTraceparent();
    const commit: ProjectsCommit = { expected: view.data.version, projects, added, removed, entries, ...(traceparent === undefined ? {} : { traceparent }) };
    const result = await callHost("projects.commit", () => this.#options.store.commit(commit));
    return result.ok ? { value: { project, changed } } : STALE;
  }
}
