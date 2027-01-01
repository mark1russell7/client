/**
 * The names in the access rules. A person writes a rule with the names of today, and a host keeps it with the keys.
 * A name that two parts have is not clear, so the rule then has the key.
 */

import { isLive, type Catalog } from "../catalog/records.js";
import { fieldsUnder, liveContainers } from "../define/part.js";
import { scopeOf, STORE_RIGHTS, storeRuleProblems, type StoreRule, type StoreRuleProblem } from "./rules.js";

/** A part of a store that a rule can name. */
export interface RulePart {
  readonly key: string;
  readonly name: string;
}

/** A container with its fields. */
export interface RuleContainer extends RulePart {
  readonly fields: readonly RulePart[];
}

/** The rules with their keys, or each problem of them. */
export type KeyedRules = { readonly ok: true; readonly rules: readonly StoreRule[] } | { readonly ok: false; readonly problems: readonly StoreRuleProblem[] };

/** A rule with the names of today. A rule of a dropped part keeps its keys, and it has `gone`. */
export interface NamedRule extends StoreRule {
  readonly gone?: true;
}

const partOf = ({ id, name }: { readonly id: string; readonly name: string }): RulePart => ({ key: id, name });

/** This function gives the parts of a catalog that a rule can name: each live table and container, with its fields of the first level. */
export const ruleContainers = (catalog: Catalog): readonly RuleContainer[] => [
  ...catalog.tables.filter(isLive).map((table) => ({ ...partOf(table), fields: catalog.columns.filter((column) => isLive(column) && column.table === table.id).map(partOf) })),
  ...liveContainers(catalog).map((container) => ({ ...partOf(container), fields: fieldsUnder(catalog, container.id).map(partOf) })),
];

/** This function gives the part of a key, or of a name that only one part has. */
function partNamed<P extends RulePart>(parts: readonly P[], word: string): P | undefined {
  const byKey = parts.find(({ key }) => key === word);
  if (byKey !== undefined) return byKey;
  const byName = parts.filter(({ name }) => name === word);
  return byName.length === 1 ? byName[0] : undefined;
}

/** This function gives the word for a part in a rule: its name, or its key when the name is not clear. */
const wordOf = (parts: readonly RulePart[], part: RulePart): string => (partNamed(parts, part.name) === part ? part.name : part.key);

/** This function gives the reason for which a word names no part. */
const missing = (parts: readonly RulePart[], kind: string, word: string): string =>
  parts.some(({ name }) => name === word) ? `Two parts have the name "${word}". Give the key of the ${kind}.` : `There is no ${kind} "${word}".`;

/**
 * This function gives the rules of a person with the keys of their parts, ready for a store. The list `holders` has each holder
 * that the host knows, and a rule for an other holder is a problem. With no list, each holder is correct.
 */
export function keyedRules(containers: readonly RuleContainer[], rules: unknown, holders?: readonly string[]): KeyedRules {
  const form = storeRuleProblems(rules);
  if (form.length > 0) return { ok: false, problems: form };
  const known = holders === undefined ? undefined : new Set(holders);
  const problems: StoreRuleProblem[] = [];
  const scopes = new Set<string>();
  const keyed = (rules as readonly StoreRule[]).map((rule, index): StoreRule => {
    const path = `rules/${index}`;
    rule.access.forEach(({ who }, place) => {
      if (known?.has(who) === false) problems.push({ path: `${path}/access/${place}/who`, problem: `There is no holder "${who}".` });
    });
    const access = rule.access.map(({ who, rights }) => ({ who, rights: STORE_RIGHTS.filter((right) => rights.includes(right)) }));
    const container = rule.container === undefined ? undefined : partNamed(containers, rule.container);
    const field = rule.field === undefined || container === undefined ? undefined : partNamed(container.fields, rule.field);
    if (rule.container !== undefined && container === undefined) problems.push({ path: `${path}/container`, problem: missing(containers, "container", rule.container) });
    else if (rule.field !== undefined && field === undefined) problems.push({ path: `${path}/field`, problem: missing(container!.fields, "field", rule.field) });
    else if (scopes.size === scopes.add(scopeOf(container?.key, field?.key)).size) problems.push({ path, problem: "Two rules are for the same part. Join them into one rule." });
    return { ...(container !== undefined && { container: container.key }), ...(field !== undefined && { field: field.key }), access };
  });
  return problems.length > 0 ? { ok: false, problems } : { ok: true, rules: keyed };
}

/** This function gives the rules of a store with the names of today, for a person. `keyedRules` gives the keys again. */
export const namedRules = (containers: readonly RuleContainer[], rules: readonly StoreRule[]): readonly NamedRule[] =>
  rules.map((rule) => {
    if (rule.container === undefined) return rule;
    const container = containers.find(({ key }) => key === rule.container);
    const field = container?.fields.find(({ key }) => key === rule.field);
    if (container === undefined || (rule.field !== undefined && field === undefined)) return { ...rule, gone: true };
    return { ...rule, container: wordOf(containers, container), ...(field !== undefined && { field: wordOf(container.fields, field) }) };
  });
