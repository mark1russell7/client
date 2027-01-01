/**
 * The entry `@procedures/datastore/access`: the access rules of a store for a page and for its host. A rule gives the rights of
 * holders on the store, on a container or on a field.
 *
 * The functions are plain and operate in a browser. They load no schema and no adapter.
 */

export { MAX_STORE_RULES, readStoreRules, STORE_RIGHTS, storeRuleProblems, type StoreGrant, type StoreRight, type StoreRule, type StoreRuleProblem, type StoreRules } from "./rules.js";
export { draftReachOf, reachInCatalog, readsOfReach, storeReach, type StorePerson, type StoreReach } from "./reach.js";
export { keyedRules, namedRules, ruleContainers, type KeyedRules, type NamedRule, type RuleContainer, type RulePart } from "./names.js";
