/**
 * The label of a record: the workspace that holds it.
 *
 * - The label is a query over the record, not a field that each record must have. Thus old records get a label with no edit.
 * - An explicit label of the record decides first, when it names a workspace of the model.
 * - Then the rules of the model, in their order: the first rule whose patterns all match the attributes of the record decides.
 * - Then the label of the parent of the record, for example the folder of a document.
 * - Then the fallback of the rules. A model gives the fallback to a workspace that only its owner reads (default deny).
 * - An explicit label that names no workspace is a mistake: the record gets the fallback, not a guess.
 * - Each label tells how it was found (`by`) and why, so a page can show it and a member can correct it.
 */

import { globToRegExp } from "@mark1russell7/files/glob";
import { workspaceById, type LabelRule, type RulePattern, type WorkspaceModel } from "./model.js";

/** The attributes of a record that the rules read, for example `{ type: "folder", folder: "kit", role: "kit-review" }`. */
export type Subject = Readonly<Record<string, string | undefined>>;

/** How a label was found. */
export type LabelSource = "explicit" | "rule" | "parent" | "fallback";

/** The label of a record. `rule` is the index of the rule that decided, when `by` is `rule`. */
export interface Label {
  readonly workspace: string;
  readonly by: LabelSource;
  readonly rule?: number | undefined;
  readonly why: string;
}

/** The options of `labelOf`. */
export interface LabelOptions {
  /** The label that the record has itself, for example its field `workspaceId`. */
  readonly explicit?: unknown;
  /** The label of the parent of the record. */
  readonly parent?: Label | undefined;
}

const cache = new Map<string, RegExp>();

/** This function gives the test of one glob: `*` matches each text. The case of the letters does not count. */
function globTest(pattern: string): RegExp {
  const key = pattern.trim().toLowerCase();
  let regex = cache.get(key);
  if (regex === undefined) {
    // An attribute is one segment: a "/" in a value is a normal character for the rule.
    regex = globToRegExp(key.replaceAll("/", "\u0000"));
    cache.set(key, regex);
  }
  return regex;
}

/** This function tells if one value matches a pattern of a rule. A missing value matches no pattern. */
export function valueMatches(value: string | undefined, pattern: RulePattern): boolean {
  if (value === undefined) return false;
  const key = value.trim().toLowerCase().replaceAll("/", "\u0000");
  return (typeof pattern === "string" ? [pattern] : pattern).some((item) => globTest(item).test(key));
}

/** This function tells if each pattern of a rule matches the attributes of a subject. */
export function ruleMatches(rule: LabelRule, subject: Subject): boolean {
  return Object.entries(rule.when).every(([key, pattern]) => valueMatches(subject[key], pattern));
}

/** This function gives the label of a record with the attributes `subject`. */
export function labelOf(model: WorkspaceModel, subject: Subject, options: LabelOptions = {}): Label {
  const { explicit, parent } = options;
  if (explicit !== undefined && explicit !== null && explicit !== "") {
    if (typeof explicit === "string" && workspaceById(model, explicit) !== undefined) return { workspace: explicit, by: "explicit", why: "The record names its workspace." };
    return { workspace: model.labels.fallback, by: "fallback", why: `The record names "${String(explicit)}", which is not a workspace. It goes to the fallback until a member corrects it.` };
  }
  const index = model.labels.rules.findIndex((rule) => ruleMatches(rule, subject));
  const rule = model.labels.rules[index];
  if (rule !== undefined) return { workspace: rule.workspace, by: "rule", rule: index, why: rule.why };
  if (parent !== undefined) return { workspace: parent.workspace, by: "parent", why: `The record is in a place of this workspace (${parent.by}: ${parent.why})` };
  return { workspace: model.labels.fallback, by: "fallback", why: "No rule matches the record. It goes to the fallback until a member gives it a workspace." };
}

/** The count of the records of each workspace, and of each way a label was found. */
export interface LabelCounts {
  readonly byWorkspace: Readonly<Record<string, number>>;
  readonly bySource: Readonly<Record<LabelSource, number>>;
}

/** This function counts labels, for a snapshot that a gate compares from one change to the next. */
export function countLabels(labels: Iterable<Label>): LabelCounts {
  const byWorkspace: Record<string, number> = {};
  const bySource: Record<LabelSource, number> = { explicit: 0, rule: 0, parent: 0, fallback: 0 };
  for (const label of labels) {
    byWorkspace[label.workspace] = (byWorkspace[label.workspace] ?? 0) + 1;
    bySource[label.by] += 1;
  }
  return { byWorkspace, bySource };
}
