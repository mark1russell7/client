/**
 * The members of a project as their own relation: one row for each pair of a project and a record.
 *
 * - A row has the project, the kind of the record and its ref. It also has the person who added it, the time and its place in the add order.
 * - The row is not a field of the record. Thus one record can be in many projects, and the record does not change.
 * - The kinds are data of the host (`MemberKind`). The package names only the kind `project`: a folder in a folder.
 * - `projectCycle` finds the loop that an add makes.
 */

import { stronglyConnectedComponents } from "@mark1russell7/collections/graph";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { isRecord } from "@mark1russell7/optional/read";
import { PROJECT_ID, PROJECT_KIND, refOf } from "./project.js";

/** One kind of member, as the host declares it. The order of the list of the host is the order of the legend. */
export interface MemberKind {
  /** The name of the kind in a ref, for example `file`. */
  readonly kind: string;
  /** The name of one member for a person, for example `File`. */
  readonly title: string;
  /** The name of the group of the kind, for example `Files`. */
  readonly group: string;
  /** This function tells if a text has the form of a ref of the kind. Absent: each text that is not empty. */
  readonly isRef?: ((ref: string) => boolean) | undefined;
}

/** The kind of a project in a project. The engine adds it to the kinds of the host. */
export const PROJECT_MEMBER_KIND: MemberKind = { kind: PROJECT_KIND, title: "Project", group: "Sub-projects", isRef: (ref) => PROJECT_ID.test(ref) };

/** The most characters of a ref. */
export const PROJECT_REF_MAX = 200;

/** This function tells if `ref` is a good ref of the kind `kind` in the kinds of the host. */
export function isMemberRef(kinds: readonly MemberKind[], kind: string, ref: string): boolean {
  const found = kinds.find((one) => one.kind === kind);
  return found !== undefined && ref.length > 0 && ref.length <= PROJECT_REF_MAX && (found.isRef === undefined || found.isRef(ref));
}

/** The count of the members of one kind, with the title of its group. */
export interface MemberCount {
  readonly kind: string;
  readonly title: string;
  readonly count: number;
}

/** This function counts the members by kind, in the order of the kinds. A kind with no member has no count. */
export function memberCounts(kinds: readonly MemberKind[], members: Iterable<{ readonly kind: string }>): MemberCount[] {
  const counts = new Map<string, number>();
  for (const { kind } of members) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return kinds.flatMap(({ kind, group }) => {
    const count = counts.get(kind);
    return count === undefined ? [] : [{ kind, title: group, count }];
  });
}

/** One row of the relation: a record in a project. */
export interface ProjectMembership {
  readonly project: string;
  readonly kind: string;
  readonly ref: string;
  /** The person who added the record. */
  readonly by: string;
  /** The ISO time of the add. */
  readonly at: string;
  /** The place of the row in the add order of its project. A lower number came first. */
  readonly n: number;
}

/** This function gives the id of the row of a record in a project. Each add gives the same id, so a second add finds the first row. */
export function membershipId(project: string, kind: string, ref: string): string {
  return `${project}-${sha256Hex(`${kind}\u0000${ref}`).slice(0, 16)}`;
}

/** This function reads a stored row. It gives undefined for a value that is not a row. */
export function membershipOf(value: unknown): ProjectMembership | undefined {
  const ref = refOf(value);
  if (ref === undefined || !isRecord(value) || typeof value["project"] !== "string") return undefined;
  const { project, by, at, n } = value;
  return { project, ...ref, by: typeof by === "string" ? by : "", at: typeof at === "string" ? at : "", n: typeof n === "number" && Number.isFinite(n) ? n : 0 };
}

/** This function gives the rows in the add order: the number of each row, then the time, the kind and the ref. */
export function orderMemberships<T extends Pick<ProjectMembership, "n" | "at" | "kind" | "ref">>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => a.n - b.n || a.at.localeCompare(b.at) || a.kind.localeCompare(b.kind) || a.ref.localeCompare(b.ref));
}

/** One edge of the graph of the projects: the project `from` holds the project `to`. */
export interface ProjectEdge {
  readonly from: string;
  readonly to: string;
}

/**
 * This function gives the projects of a loop that the edges make, or undefined when the graph has no loop.
 * - A project that holds itself is a loop of one project. Give the edges of the relation and the edges of the add together.
 * - With `through`, only a loop through that project counts. Thus an old loop of other projects does not stop an add.
 */
export function projectCycle(edges: Iterable<ProjectEdge>, through?: string): readonly string[] | undefined {
  const next = new Map<string, Set<string>>();
  for (const { from, to } of edges) {
    if (from === to && (through === undefined || from === through)) return [from];
    const out = next.get(from) ?? new Set<string>();
    out.add(to);
    next.set(from, out);
    if (!next.has(to)) next.set(to, new Set());
  }
  const loop = stronglyConnectedComponents(next.keys(), (node) => next.get(node) ?? []).find((component) => component.length > 1 && (through === undefined || component.includes(through)));
  return loop === undefined ? undefined : [...loop].sort();
}
