/**
 * The ledger of a project: one entry for each change of the project, of its members and of its merges.
 *
 * - No call changes or removes an entry. The store appends the entries of a change in the same step as the change.
 * - The kind tells what changed, and `change` tells how. The ref names the thing.
 * - The functions are pure.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { truncate } from "@mark1russell7/text/length";
import { sameMember, type Project, type ProjectMember } from "./project.js";

/** The most characters of the text of an entry. */
export const LEDGER_TEXT_MAX = 280;

/** The kinds of an entry. */
export const LEDGER_KINDS = ["project", "member", "merge"] as const;

/** One kind of entry. */
export type LedgerKind = (typeof LEDGER_KINDS)[number];

/** The ways in which a thing changes. */
export const LEDGER_CHANGES = ["made", "changed", "moved", "added", "removed", "merged", "split"] as const;

/** One way in which a thing changes. */
export type LedgerChange = (typeof LEDGER_CHANGES)[number];

/** The facts of an entry. The engine adds the id, the time and the project. */
export interface LedgerFact {
  readonly kind: LedgerKind;
  readonly change: LedgerChange;
  /** The ref of the member, or the id of the project. For a merge or a split, it is the project that joined or left. */
  readonly ref: string;
  /** The title of the member, or the name of the project. */
  readonly text: string;
  /** The person who made the change. */
  readonly by: string;
  /** The kind of the member. An entry of the kind `member` has it. */
  readonly member?: string | undefined;
  /** The other project of a merge or a split. */
  readonly into?: string | undefined;
}

/** One entry of the ledger. */
export interface LedgerEntry extends LedgerFact {
  readonly id: string;
  readonly project: string;
  /** The ISO time of the change. */
  readonly at: string;
}

/** This function reads a stored entry. It gives undefined for a value that is not an entry. */
export function ledgerEntryOf(value: unknown): LedgerEntry | undefined {
  if (!isRecord(value)) return undefined;
  const { id, project, at, ref, text, by, member, into } = value;
  const kind = LEDGER_KINDS.find((one) => one === value["kind"]);
  const change = LEDGER_CHANGES.find((one) => one === value["change"]);
  if (typeof id !== "string" || typeof project !== "string" || typeof at !== "string" || typeof ref !== "string" || kind === undefined || change === undefined) return undefined;
  return {
    id,
    project,
    at,
    kind,
    change,
    ref,
    text: typeof text === "string" ? text : "",
    by: typeof by === "string" ? by : "",
    ...(typeof member === "string" ? { member } : {}),
    ...(typeof into === "string" ? { into } : {}),
  };
}

/** This function gives a text in one line, cut to the limit of an entry. */
export function ledgerText(text: string): string {
  return truncate(text.replace(/\s+/gu, " ").trim(), LEDGER_TEXT_MAX);
}

/** This function gives one fact for each member that went or came. The members that went are first. `textFor` gives the text of a member. */
export function memberFacts(before: Pick<Project, "members">, after: Pick<Project, "members">, by: string, textFor: (member: ProjectMember) => string): LedgerFact[] {
  const without = (one: Pick<Project, "members">, other: Pick<Project, "members">): ProjectMember[] => one.members.filter((member) => !other.members.some((same) => sameMember(same, member)));
  const fact =
    (change: "added" | "removed") =>
    (member: ProjectMember): LedgerFact => ({ kind: "member", change, ref: member.ref, member: member.kind, text: ledgerText(textFor(member)), by });
  return [...without(before, after).map(fact("removed")), ...without(after, before).map(fact("added"))];
}

/** The words of each change of each kind, after the name of a person. */
const WORDS: Readonly<Record<LedgerKind, Partial<Record<LedgerChange, string>>>> = {
  project: { made: "made the project", changed: "changed the project", moved: "moved the project to another workspace" },
  member: { added: "added a member", removed: "took out a member" },
  merge: { merged: "merged a project into this one", split: "split a project from this one" },
};

/** This function gives the words of an entry after the name of its person, for example "added a member". */
export function ledgerWords({ kind, change }: Pick<LedgerFact, "kind" | "change">): string {
  return WORDS[kind][change] ?? `${change} a ${kind}`;
}
