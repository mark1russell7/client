/**
 * The access rules of a store as data. A rule gives rights to holders on the store, on a container, or on a field of a container.
 *
 * - A rule names its parts by their keys. The key of a part of a catalog is its `id`. So a rename opens nothing.
 * - A holder is a word of the host, for example the name of a role or `person:<id>`. This module knows no role and no person.
 * - Rules with a problem are `broken`. They close the store to each person who is not an owner.
 */

import { isRecord } from "@mark1russell7/optional/read";

/** The rights in a store. Each right includes `read`. The right `connect` is only for a full store. */
export const STORE_RIGHTS = ["read", "write", "define", "connect"] as const;

/** One right in a store. */
export type StoreRight = (typeof STORE_RIGHTS)[number];

/** The most rules of one store. */
export const MAX_STORE_RULES = 200;

/** The most characters of a holder. */
const MAX_HOLDER = 128;

/** The rights of one holder. An empty list gives no right. */
export interface StoreGrant {
  readonly who: string;
  readonly rights: readonly StoreRight[];
}

/** One rule. With no container, it is for the store. With no field, it is for the container. */
export interface StoreRule {
  readonly container?: string | undefined;
  readonly field?: string | undefined;
  readonly access: readonly StoreGrant[];
}

/** The rules as a host reads them. A store with no rules has an empty list. */
export type StoreRules = readonly StoreRule[] | "broken";

/** A problem of the rules, in words, with its place. For example, the place is `rules/0/access/1/who`. */
export interface StoreRuleProblem {
  readonly path: string;
  readonly problem: string;
}

const RIGHTS: ReadonlySet<unknown> = new Set(STORE_RIGHTS);
const RULE_FIELDS: ReadonlySet<string> = new Set(["container", "field", "access"]);
const GRANT_FIELDS: ReadonlySet<string> = new Set(["who", "rights"]);

/** A catalog has no limit for a name, so a rule has none. */
const isWord = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const one = (path: string, problem: string): StoreRuleProblem[] => [{ path, problem }];

/** This function gives the problem of a field that is not known. For example, the wrong name `contaner` makes a rule for the full store. */
const unknownFields = (value: Readonly<Record<string, unknown>>, known: ReadonlySet<string>, path: string): StoreRuleProblem[] =>
  Object.keys(value)
    .filter((name) => !known.has(name))
    .map((name) => ({ path, problem: `This part has no field "${name}".` }));

/** This function escapes a key, so that two different parts do not have one scope. */
const escaped = (key: string): string => key.replaceAll("%", "%25").replaceAll("/", "%2F");

/** This function gives the scope of a part for the rights engine. The scope of the store is `store`. */
export const scopeOf = (container?: string, field?: string): string => ["store", ...[container, field].filter((part) => part !== undefined).map(escaped)].join("/");

/** This function gives the problems of one grant. */
function grantProblems(grant: unknown, path: string, isWhole: boolean, holders: Set<string>): StoreRuleProblem[] {
  if (!isRecord(grant) || !isWord(grant["who"]) || grant["who"].length > MAX_HOLDER) return one(`${path}/who`, `Give a holder of 1 to ${MAX_HOLDER} characters.`);
  const { who, rights } = grant;
  const isTwice = holders.has(who);
  holders.add(who);
  if (!Array.isArray(rights) || !rights.every((right) => RIGHTS.has(right))) return one(`${path}/rights`, `Give a list of these rights: ${STORE_RIGHTS.join(", ")}.`);
  return [
    ...unknownFields(grant, GRANT_FIELDS, path),
    ...(isTwice ? one(`${path}/who`, "A rule names each holder one time.") : []),
    ...(!isWhole && rights.includes("connect") ? one(`${path}/rights`, "The right connect is only for a full store.") : []),
  ];
}

/** This function gives the problems of one rule. */
function ruleProblems(rule: unknown, path: string, scopes: Set<string>): StoreRuleProblem[] {
  if (!isRecord(rule) || !Array.isArray(rule["access"])) return one(path, "Give a rule with the list of its access.");
  const { container, field } = rule;
  if (container !== undefined && !isWord(container)) return one(`${path}/container`, "Give the container as a text that is not empty.");
  if (field !== undefined && (!isWord(field) || container === undefined)) return one(`${path}/field`, "Give the field as a text that is not empty, and its container.");
  const scope = scopeOf(container, field);
  const isTwice = scopes.has(scope);
  scopes.add(scope);
  const holders = new Set<string>();
  return [
    ...unknownFields(rule, RULE_FIELDS, path),
    ...(isTwice ? one(path, "Two rules are for the same part. Join them into one rule.") : []),
    ...rule["access"].flatMap((grant: unknown, index) => grantProblems(grant, `${path}/access/${index}`, container === undefined, holders)),
  ];
}

/** This function gives the problems of the form of some rules. */
export function storeRuleProblems(rules: unknown): readonly StoreRuleProblem[] {
  if (!Array.isArray(rules) || rules.length > MAX_STORE_RULES) return one("rules", `Give a list of ${MAX_STORE_RULES} rules or fewer.`);
  const scopes = new Set<string>();
  return rules.flatMap((rule: unknown, index) => ruleProblems(rule, `rules/${index}`, scopes));
}

/** This function reads the rules that a host keeps. Rules with a problem are `broken`, and a store with no document has no rules. */
export const readStoreRules = (rules: unknown): StoreRules => (rules === undefined ? [] : storeRuleProblems(rules).length > 0 ? "broken" : (rules as readonly StoreRule[]));
