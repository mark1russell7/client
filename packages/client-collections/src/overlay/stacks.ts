/**
 * The stacks of the overlay from rules. Each rule gives, for collections (and, when it names them,
 * for some documents), a read stack (top layer first), the write targets (the first one is the
 * default) and a merge mode. A rule names layers with variables, and the app resolves them, for
 * example `$me` to the layer of the signed-in user. The first rule for a document wins, so a rule
 * for some documents goes before the rule of their collection.
 */
import { isRecord } from "@mark1russell7/optional/read";
import type { MergeMode } from "./overlay.js";

/** A rule of the overlay, with the layers as variables or names. */
export interface StackRule {
  /** A collection, a list of collections, or a pattern that the app gives a meaning (for example `*`). */
  readonly collection: string | readonly string[];
  /** Only these documents (logical ids) of the collection. */
  readonly doc?: string | readonly string[] | undefined;
  /** The read stack, top layer first. */
  readonly read: readonly string[];
  /**
   * The write targets. The default is the top layer of the read stack. When the rule names targets
   * and none of them has a layer, the stack also gets that default, and `unresolvedWrite` names them.
   */
  readonly write?: string | readonly string[] | undefined;
  /** The merge mode (default `field`). */
  readonly mode?: MergeMode | undefined;
}

/** A resolved stack: for some documents (`docs`) or for all the documents of a collection. */
export interface ResolvedStack {
  readonly docs?: readonly string[];
  /** The read stack, top layer first. */
  readonly layers: readonly string[];
  /** The write targets. The first one is the default. */
  readonly write: readonly string[];
  /**
   * The write targets of the rule that have no layer, for example `$board` with no open board. A
   * stack without such targets does not have the field. Refuse an edit when this field is there and
   * an edit in another layer is wrong: `write` can then be only the default.
   */
  readonly unresolvedWrite?: readonly string[];
  readonly mode: MergeMode;
}

/** The function that gives the layer of a variable or a name, or `undefined` for none. */
export type LayerResolver = (variable: string) => string | undefined;

const listOf = (value: string | readonly string[] | undefined): string[] => (value === undefined ? [] : typeof value === "string" ? [value] : [...value]);

/** True for a text that is not empty, or a list with only such texts and at least one. */
function isNames(value: unknown): boolean {
  const names = Array.isArray(value) ? value : [value];
  return names.length > 0 && names.every((name) => typeof name === "string" && name !== "");
}

/**
 * This function gives the mistakes of overlay rules, one text for each. An empty list means that the
 * rules are correct. `resolveStacks` skips or corrects a wrong rule without a word, so test the rules
 * of a file or of a person with this function first.
 *
 * It finds a rule that is not an object, and a wrong `collection`, `read`, `doc`, `write` or `mode`.
 * It also finds a rule that does not apply, because an earlier rule is for the whole collection.
 */
export function stackRuleProblems(rules: unknown): string[] {
  if (rules === undefined) return [];
  if (!Array.isArray(rules)) return ["the rules must be a list"];
  const problems: string[] = [];
  const whole = new Map<string, number>();
  for (const [n, rule] of rules.entries()) {
    if (!isRecord(rule)) {
      problems.push(`rule ${n} must be an object`);
      continue;
    }
    for (const field of ["collection", "read"]) if (!isNames(rule[field])) problems.push(`rule ${n}: ${field} must be a name or a list of names`);
    for (const field of ["doc", "write"]) if (rule[field] !== undefined && !isNames(rule[field])) problems.push(`rule ${n}: ${field} must be a name or a list of names`);
    const mode = rule["mode"];
    if (mode !== undefined && mode !== "field" && mode !== "doc") problems.push(`rule ${n}: the mode ${JSON.stringify(mode)} is not known: use field or doc`);
    for (const collection of [rule["collection"]].flat()) {
      if (typeof collection !== "string") continue;
      const earlier = whole.get(collection);
      if (earlier !== undefined) problems.push(`rule ${n} never applies to ${collection}: rule ${earlier} is for the whole collection`);
      else if (rule["doc"] === undefined) whole.set(collection, n);
    }
  }
  return problems;
}

/**
 * This function resolves the rules to the stacks of each collection. A rule whose read stack
 * resolves to no layer does not apply. After a rule for all the documents of a collection, a later
 * rule of that collection does not apply. `stackRuleProblems` names the mistakes of the rules.
 */
export function resolveStacks(rules: readonly StackRule[] | undefined, resolve: LayerResolver): Map<string, ResolvedStack[]> {
  const stacks = new Map<string, ResolvedStack[]>();
  for (const rule of rules ?? []) {
    if (typeof rule !== "object" || rule === null) continue;
    const resolved = (values: string[]): string[] => values.map((value) => resolve(value)).filter((layer): layer is string => typeof layer === "string" && layer !== "");
    const layers = [...new Set(resolved(listOf(rule.read)))];
    if (layers.length === 0) continue;
    const write = resolved(listOf(rule.write));
    const unresolvedWrite = listOf(rule.write).filter((target) => resolved([target]).length === 0);
    const docs = rule.doc === undefined ? undefined : listOf(rule.doc);
    const stack: ResolvedStack = {
      ...(docs ? { docs } : {}),
      layers,
      write: write.length > 0 ? write : [layers[0]!],
      ...(unresolvedWrite.length > 0 ? { unresolvedWrite } : {}),
      mode: rule.mode === "doc" ? "doc" : "field",
    };
    for (const collection of listOf(rule.collection)) {
      if (typeof collection !== "string" || collection === "") continue;
      const list = stacks.get(collection) ?? [];
      if (list.some((entry) => !entry.docs)) continue;
      list.push(stack);
      stacks.set(collection, list);
    }
  }
  return stacks;
}

/**
 * This function gives the stack of a document: the first stack of its collection that names the
 * document or names no documents, or `undefined` when the collection has no stack.
 */
export function stackOf(stacks: ReadonlyMap<string, readonly ResolvedStack[]>, collection: string, id?: string): ResolvedStack | undefined {
  return stacks.get(collection)?.find((stack) => !stack.docs || (id !== undefined && stack.docs.includes(id)));
}
