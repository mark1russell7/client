/**
 * The domains of Vex by name. A domain holds the functions of its ops, so JSON cannot carry it. Its
 * name can go in the input of a procedure. The list has the domains with JSON values only.
 */

import type { AnyDomain } from "@mark1russell7/vex";
import { BoolDomain, JsonDomain, NumDomain, TextDomain } from "@mark1russell7/vex-domains";

/** The names of the domains that a procedure takes, in the order of the defaults. */
export const DOMAIN_NAMES = ["Num", "Bool", "Text", "Json"] as const;

/** The name of a domain with JSON values. */
export type DomainName = (typeof DOMAIN_NAMES)[number];

const DOMAINS: Readonly<Record<DomainName, AnyDomain>> = { Num: NumDomain, Bool: BoolDomain, Text: TextDomain, Json: JsonDomain };

/** The domains of a call that names none: numbers, truth values and texts. */
export const DEFAULT_DOMAINS: readonly DomainName[] = ["Num", "Bool", "Text"];

/**
 * This function gives the domains of the names, in their order. The interpreter finds the op of a
 * value in the first domain that accepts the value, so the order has a meaning.
 */
export function domainsOf(names: readonly DomainName[] = DEFAULT_DOMAINS): AnyDomain[] {
  return names.map((name) => DOMAINS[name]);
}
