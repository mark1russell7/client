/**
 * What one person can do in a store: the join of the access rules with the rights that the host gives the person.
 *
 * - A part with a rule takes only its rule. A part with no rule takes the rule of its parent: a field of its container, and a
 *   container of the store. With no rule at all, the rights of the host decide.
 * - A rule narrows, and it does not widen: the person has no right that the host does not give.
 * - A right in a field also needs the same right in its container.
 * - The right `connect` is for the full store. A direct connection does not see the rules of a part. So a person has it only when
 *   no rule of a container or a field takes a right of the store from the person.
 * - An owner has each right, also when the rules are broken. Thus an owner can correct them.
 */

import { Access } from "@procedures/access/rights";
import type { Catalog } from "../catalog/records.js";
import { recordsIn } from "../catalog/shapes.js";
import { readablePart, type CatalogReads } from "../define/part.js";
import type { DraftReach } from "../migrate/draft.js";
import { scopeOf, STORE_RIGHTS, type StoreRight, type StoreRules } from "./rules.js";

/** A person as the rules see one. */
export interface StorePerson {
  /** The holders that name the person in a rule, for example a role and `person:<id>`. */
  readonly holders: readonly string[];
  /** The most rights of the person. The host gives them, for example from a role. */
  readonly most: readonly StoreRight[];
  /** An owner has each right. */
  readonly owner?: boolean | undefined;
}

/** What one person can do in one store. */
export interface StoreReach {
  /** False when no rule can bind the person. Then the rights of the host decide alone. */
  readonly bound: boolean;
  /**
   * This function tells if the person has a right in the store, in a container, or in a field of a container. The answer of
   * `storeReach` is from the rules only. For a read of values, use the answer of `reachInCatalog`: it also closes a formula that
   * reads a hidden field.
   */
  readonly can: (right: StoreRight, container?: string, field?: string) => boolean;
}

const RIGHTS = { all: STORE_RIGHTS, implies: { write: ["read"], define: ["read"], connect: ["read"] } };

/** This function gives the reach of a person in a store. */
export function storeReach(rules: StoreRules, person: StorePerson): StoreReach {
  const { bound, can } = partReach(rules, person);
  // A container and a field have no right to connect
  return { bound, can: (right, container, field) => (right !== "connect" || container === undefined) && can(right, container, field) };
}

/** This function gives the reach of a person. It does not look at the place of the right `connect`. */
function partReach(rules: StoreRules, person: StorePerson): StoreReach {
  if (person.owner === true) return { bound: false, can: () => true };
  if (rules === "broken") return { bound: true, can: () => false };
  const holders = new Set(person.holders);
  const engine = new Access({
    rights: RIGHTS,
    parent: (scope) => (scope.includes("/") ? scope.slice(0, scope.lastIndexOf("/")) : undefined),
    fallback: () => person.most,
    names: (holder) => holders.has(holder),
    superuser: () => false,
  });
  const most = engine.implied(person.most);
  if (rules.length === 0) return { bound: false, can: (right) => most.has(right) };
  const lists = new Map(rules.map(({ container, field, access }) => [scopeOf(container, field), { access: access.map(({ who, rights }) => ({ principal: who, rights })) }] as const));
  const has = (right: StoreRight, scope: string): boolean => engine.can(right, scope, {}, lists);
  const can = (right: StoreRight, container?: string, field?: string): boolean => most.has(right) && has(right, scopeOf(container)) && (field === undefined || has(right, scopeOf(container, field)));
  const inStore = STORE_RIGHTS.filter((right) => right !== "connect" && can(right));
  const isWhole = rules.every(({ container, field }) => container === undefined || inStore.every((right) => can(right, container, field)));
  return { bound: true, can: (right, container, field) => (right !== "connect" || isWhole) && can(right, container, field) };
}

/** This function gives the test of `readablePart` for a person. The part of the catalog also has no formula that reads a hidden field. */
export const readsOfReach =
  ({ can }: StoreReach): CatalogReads =>
  (container, field) =>
    can("read", container.id, field?.id);

/**
 * This function gives the reach of a person in the live parts of a catalog. A formula, a link or a view that reads a hidden part is
 * closed too, although no rule names it. A host uses this reach before it gives a value to the person.
 */
export function reachInCatalog(catalog: Catalog, reach: StoreReach): StoreReach {
  if (!reach.bound) return reach;
  const part = readablePart(catalog, readsOfReach(reach));
  const seen = new Set([...part.tables, ...part.columns, ...recordsIn(part, "containers"), ...recordsIn(part, "fields")].map(({ id }) => id));
  return { bound: true, can: (right, container, field) => [container, field].every((id) => id === undefined || seen.has(id)) && reach.can(right, container, field) };
}

/** This function gives the rights of a person for `checkDraft`, the check of a change of the definitions. */
export const draftReachOf = (reach: StoreReach): DraftReach => ({ reads: readsOfReach(reach), defines: (container) => reach.can("define", container?.id) });
