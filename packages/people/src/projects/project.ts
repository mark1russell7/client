/**
 * The record of a project: a name, the workspace that owns it, and its members. A member is any record of the host: a kind and a ref.
 *
 * - A record can be in more than one project. The record itself does not change.
 * - A project joins a project by the field `mergedInto`. The joined record keeps its members, so a split gives them back.
 * - The project that stands is the end of the chain of the links (`rootProject`). `foldProject` gives it with the members of each joined record.
 * - The functions are pure. The kinds of the members come from the host.
 */

import { isRecord } from "@mark1russell7/optional/read";

/** The most characters of the name of a project. */
export const PROJECT_NAME_MAX = 80;

/** The most characters of the goal of a project. */
export const PROJECT_GOAL_MAX = 1000;

/** The most members that one call adds or removes. */
export const PROJECT_CALL_MAX = 200;

/** The form of the id of a project: the date, the time and a random part, for example `20261214-031500-a1b2`. */
export const PROJECT_ID: RegExp = /^[0-9]{8}-[0-9]{6}-[a-z0-9]{1,16}$/;

/** The kind of a member that is a project. Each other kind comes from the host. */
export const PROJECT_KIND = "project";

/** The name of a record: its kind and its id in the kind. */
export interface ProjectRef {
  readonly kind: string;
  readonly ref: string;
}

/** One member of a project. */
export interface ProjectMember extends ProjectRef {
  /** The ISO time of the add. */
  readonly at: string;
  /** The person who added the member. */
  readonly by: string;
}

/** One project, as its record and its member rows give it. */
export interface Project {
  readonly id: string;
  readonly name: string;
  /** The id of the workspace that owns the project. The rights on the project are the rights on this workspace. */
  readonly workspaceId: string;
  /** The members, in the order of the adds. */
  readonly members: readonly ProjectMember[];
  readonly goal?: string | undefined;
  /** The main member, for example the conversation that a host opens first. */
  readonly main?: ProjectRef | undefined;
  /** The project that this project joined. */
  readonly mergedInto?: string | undefined;
  /** The person who made the project. */
  readonly by: string;
  /** The ISO time of the make. */
  readonly at: string;
}

/** One project that joined the project that stands. */
export interface ProjectJoin {
  readonly id: string;
  readonly name: string;
  /** The project that it joined. In a chain of joins, this is not always the project that stands. */
  readonly into: string;
}

/** A project that stands, with the projects that joined it. */
export interface FoldedProject extends Project {
  readonly joined?: readonly ProjectJoin[] | undefined;
}

const textIn = (record: Readonly<Record<string, unknown>>, key: string): string | undefined => (typeof record[key] === "string" ? record[key] : undefined);

/** This function reads the kind and the ref of a value, or gives undefined. */
export function refOf(value: unknown): ProjectRef | undefined {
  if (!isRecord(value)) return undefined;
  const kind = textIn(value, "kind");
  const ref = textIn(value, "ref");
  return kind === undefined || ref === undefined ? undefined : { kind, ref };
}

/** This function reads a stored project. It gives undefined for a value that is not a project. It drops a member that is not a member. */
export function projectOf(value: unknown): Project | undefined {
  if (!isRecord(value)) return undefined;
  const id = textIn(value, "id");
  const name = textIn(value, "name");
  const workspaceId = textIn(value, "workspaceId");
  if (id === undefined || name === undefined || workspaceId === undefined) return undefined;
  const goal = textIn(value, "goal");
  const mergedInto = textIn(value, "mergedInto");
  const main = refOf(value["main"]);
  const members = (Array.isArray(value["members"]) ? value["members"] : []).flatMap((member: unknown): ProjectMember[] => {
    const ref = refOf(member);
    return ref === undefined || !isRecord(member) ? [] : [{ ...ref, at: textIn(member, "at") ?? "", by: textIn(member, "by") ?? "" }];
  });
  return {
    id,
    name,
    workspaceId,
    members,
    ...(goal === undefined ? {} : { goal }),
    ...(main === undefined ? {} : { main }),
    ...(mergedInto === undefined ? {} : { mergedInto }),
    by: textIn(value, "by") ?? "",
    at: textIn(value, "at") ?? "",
  };
}

/** This function tells if two refs name the same record. */
export function sameMember(a: ProjectRef, b: ProjectRef): boolean {
  return a.kind === b.kind && a.ref === b.ref;
}

/** This function gives the refs with each record one time, in the order of the first one. */
export function uniqueRefs(refs: readonly ProjectRef[]): ProjectRef[] {
  const out: ProjectRef[] = [];
  for (const { kind, ref } of refs) if (!out.some((one) => sameMember(one, { kind, ref }))) out.push({ kind, ref });
  return out;
}

/** This function gives the project with more members. A record that is a member stays as it is. No new member gives the same object. */
export function withMembers<T extends Project>(project: T, added: readonly ProjectRef[], by: string, at: string): T {
  const fresh = uniqueRefs(added).filter((ref) => !project.members.some((member) => sameMember(member, ref)));
  return fresh.length === 0 ? project : { ...project, members: [...project.members, ...fresh.map((ref) => ({ ...ref, at, by }))] };
}

/** This function gives the project without some members. A project whose main member leaves has no main member. No change gives the same object. */
export function withoutMembers<T extends Project>(project: T, removed: readonly ProjectRef[]): T {
  const members = project.members.filter((member) => !removed.some((ref) => sameMember(member, ref)));
  if (members.length === project.members.length) return project;
  const { main, ...rest } = project;
  const gone = main !== undefined && removed.some((ref) => sameMember(ref, main));
  return { ...rest, members, ...(main === undefined || gone ? {} : { main }) } as unknown as T;
}

/**
 * This function gives the project that stands for `project`: the end of the chain of its links in `byId`. The old id of a joined project opens it.
 * - A link to a project that is not in `byId` ends the chain.
 * - The engine makes no loop. A loop of broken data ends at its smallest id, so the projects of the loop do not go away.
 */
export function rootProject<T extends Pick<Project, "id" | "mergedInto">>(project: T, byId: ReadonlyMap<string, T>): T {
  const path = [project];
  let at = project;
  for (;;) {
    const next = at.mergedInto === undefined ? undefined : byId.get(at.mergedInto);
    if (next === undefined) return at;
    const seen = path.findIndex((one) => one.id === next.id);
    if (seen >= 0) return path.slice(seen).reduce((a, b) => (b.id < a.id ? b : a));
    path.push(next);
    at = next;
  }
}

/** This function gives the records of each project that stands, by its id. The standing record is the first, and the joined records follow by id. */
export function projectGroups<T extends Pick<Project, "id" | "mergedInto">>(projects: readonly T[]): Map<string, [T, ...T[]]> {
  const byId = new Map(projects.map((project) => [project.id, project] as const));
  const groups = new Map<string, [T, ...T[]]>();
  for (const project of projects) {
    const { id } = rootProject(project, byId);
    const group = groups.get(id);
    if (group === undefined) groups.set(id, [project]);
    else group.push(project);
  }
  for (const [root, group] of groups) group.sort((a, b) => (a.id === root ? -1 : b.id === root ? 1 : a.id < b.id ? -1 : 1));
  return groups;
}

/**
 * This function gives one project from the records of its group (`projectGroups`): the first record, with the members of each other record.
 * - A member that two records have is in the result one time, as its first record has it.
 * - The main member is the one of the first record that has one.
 * - A record of the group that holds another record of it gives no member, because a project does not hold itself.
 */
export function foldProject(group: readonly [Project, ...Project[]]): FoldedProject {
  const [root, ...others] = group;
  if (others.length === 0) return root;
  const inside = (member: ProjectMember): boolean => member.kind === PROJECT_KIND && group.some((project) => project.id === member.ref);
  const members: ProjectMember[] = [];
  for (const member of group.flatMap((project) => project.members)) if (!inside(member) && !members.some((one) => sameMember(one, member))) members.push(member);
  const main = group.find((project) => project.main !== undefined)?.main;
  return { ...root, members, ...(main === undefined ? {} : { main }), joined: others.map(({ id, name, mergedInto }) => ({ id, name, into: mergedInto ?? root.id })) };
}

/** This function gives each project that stands, with the members of the projects that joined it. */
export function foldProjects(projects: readonly Project[]): FoldedProject[] {
  return [...projectGroups(projects).values()].map((group) => foldProject(group));
}
