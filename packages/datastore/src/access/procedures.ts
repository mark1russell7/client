/**
 * The procedures of the entry `@procedures/datastore/access`: `datastore.access.check`, `datastore.access.name` and
 * `datastore.access.reach`. They are pure: the catalog and the rules go in, and a value comes out. They read no store and they
 * open no store. A host decides who the person is.
 */

import { createProcedure, pathToKey, PURE_EFFECTS, type AnyProcedure } from "@procedures/client";
import * as z from "zod";
import { readCatalog } from "../catalog/algebra.js";
import type { Catalog } from "../catalog/records.js";
import { CatalogSchema } from "../catalog/schema.js";
import { readablePart } from "../define/part.js";
import { DATASTORE_ATTRIBUTES, observed, type CallReport } from "../telemetry.js";
import { keyedRules, MAX_STORE_RULES, namedRules, readsOfReach, ruleContainers, STORE_RIGHTS, storeReach, storeRuleProblems, type NamedRule, type StorePerson, type StoreRight, type StoreRule } from "./index.js";

/** A refused call: the reasons for a person. */
interface Problems {
  readonly ok: false;
  readonly problems: readonly { readonly problem: string; readonly path?: string | undefined }[];
}

/** The input of `datastore.access.check`. The rules are a value of any form, because the check finds their problems. */
export interface AccessCheckInput {
  readonly catalog: Catalog;
  readonly rules: unknown;
  readonly holders?: readonly string[] | undefined;
}

/** The output of `datastore.access.check`. */
export type AccessCheckOutput = { readonly ok: true; readonly rules: readonly StoreRule[] } | Problems;

/** The input of `datastore.access.name`. */
export interface AccessNameInput {
  readonly catalog: Catalog;
  readonly rules: unknown;
}

/** The output of `datastore.access.name`. */
export type AccessNameOutput = { readonly ok: true; readonly rules: readonly NamedRule[] } | Problems;

/** The input of `datastore.access.reach`. */
export interface AccessReachInput extends AccessNameInput {
  readonly person: StorePerson;
}

/** The rights of a person in one part of a store. */
interface PartRights {
  readonly id: string;
  readonly rights: readonly StoreRight[];
}

/** The output of `datastore.access.reach`. */
export type AccessReachOutput =
  | {
      readonly ok: true;
      readonly bound: boolean;
      readonly rights: readonly StoreRight[];
      readonly containers: readonly (PartRights & { readonly fields: readonly PartRights[] })[];
      readonly hidden: readonly string[];
    }
  | Problems;

const catalog = CatalogSchema.describe("The full catalog of the store");
const word = z.string().min(1).max(128);
const rights = z.array(z.enum(STORE_RIGHTS));
const rule = z.object({
  container: z.string().optional().describe("The container of the rule. With no container, the rule is for the store"),
  field: z.string().optional().describe("The field of the rule. With no field, the rule is for the container"),
  access: z.array(z.object({ who: z.string().describe("The holder, for example a role"), rights })),
});
const problems = z.object({ ok: z.literal(false), problems: z.array(z.object({ problem: z.string().describe("The reason, for a person"), path: z.string().optional().describe("The place in the rules, for example rules/0/access/1/who") })) });
const RULE_FORM = `A list of ${MAX_STORE_RULES} rules or fewer. A rule has access, a list of { who, rights }, and it can have a container and a field`;
const rules = z.unknown().describe(`${RULE_FORM}. The parts have their ids`);
const part = { id: z.string(), rights };

const CheckInputSchema = z.strictObject({
  catalog,
  rules: z.unknown().describe(`${RULE_FORM}. The parts have their names of today or their ids`),
  holders: z.array(word).optional().describe("Each holder that the host knows. With no list, each holder is correct"),
}) as unknown as z.ZodType<AccessCheckInput>;
const CheckOutputSchema = z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), rules: z.array(rule).describe("The rules with the ids of their parts, ready for a store") }), problems]) as unknown as z.ZodType<AccessCheckOutput>;
const NameInputSchema = z.strictObject({ catalog, rules }) as unknown as z.ZodType<AccessNameInput>;
const NameOutputSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), rules: z.array(rule.extend({ gone: z.literal(true).optional().describe("The part of the rule is dropped") })).describe("The rules with the names of today") }),
  problems,
]) as unknown as z.ZodType<AccessNameOutput>;
const ReachInputSchema = z.strictObject({
  catalog,
  rules,
  person: z.strictObject({
    holders: z.array(word).describe("The holders that name the person in a rule, for example a role"),
    most: rights.describe("The most rights of the person. No rule gives more"),
    owner: z.boolean().optional().describe("An owner has each right"),
  }),
}) as unknown as z.ZodType<AccessReachInput>;
const ReachOutputSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    bound: z.boolean().describe("False when no rule can bind the person"),
    rights: rights.describe("The rights in the store"),
    containers: z.array(z.object({ ...part, fields: z.array(z.object(part)) })),
    hidden: z.array(z.string()).describe("The ids that the person does not see, ready for datastore.catalog.part. A field that reads a hidden field is in the list"),
  }),
  problems,
]) as unknown as z.ZodType<AccessReachOutput>;

/** This function gives the problems of a catalog that does not follow its rules, or nothing. */
function catalogProblems(one: Catalog): Problems | undefined {
  const read = readCatalog(one.workspace, one);
  return read.tag === "ok" ? undefined : { ok: false, problems: read.error.map(({ message }) => ({ problem: message })) };
}

/** This function gives the problems of a catalog or of the form of the kept rules, or nothing. */
function keptProblems({ catalog: whole, rules: kept }: AccessNameInput): Problems | undefined {
  const form = storeRuleProblems(kept);
  return catalogProblems(whole) ?? (form.length === 0 ? undefined : { ok: false, problems: form });
}

const accessCheck = (input: AccessCheckInput): AccessCheckOutput => catalogProblems(input.catalog) ?? keyedRules(ruleContainers(input.catalog), input.rules, input.holders);

const accessName = (input: AccessNameInput): AccessNameOutput => keptProblems(input) ?? { ok: true, rules: namedRules(ruleContainers(input.catalog), input.rules as readonly StoreRule[]) };

function accessReach(input: AccessReachInput): AccessReachOutput {
  const bad = keptProblems(input);
  if (bad !== undefined) return bad;
  const reach = storeReach(input.rules as readonly StoreRule[], input.person);
  const rightsIn = (container?: string, field?: string): StoreRight[] => STORE_RIGHTS.filter((right) => reach.can(right, container, field));
  const idsOf = (one: Catalog): string[] => ruleContainers(one).flatMap(({ key, fields }) => [key, ...fields.map((field) => field.key)]);
  const seen = new Set(idsOf(readablePart(input.catalog, readsOfReach(reach))));
  return {
    ok: true,
    bound: reach.bound,
    rights: rightsIn(),
    containers: ruleContainers(input.catalog).map(({ key, fields }) => ({ id: key, rights: rightsIn(key), fields: fields.map((field) => ({ id: field.key, rights: rightsIn(key, field.key) })) })),
    hidden: idsOf(input.catalog).filter((id) => !seen.has(id)),
  };
}

type Answer = AccessCheckOutput | AccessNameOutput | AccessReachOutput;

/** This function gives the report of a call. It has counts only: no name, no id, no holder and no right. */
const reportOf = (answer: Answer): CallReport => ({
  outcome: answer.ok ? "ok" : "problems",
  spanAttributes: {
    ...(!answer.ok && { [DATASTORE_ATTRIBUTES.problems]: answer.problems.length }),
    ...("containers" in answer && { [DATASTORE_ATTRIBUTES.containers]: answer.containers.length }),
  },
});

const procedureOf = <I, O extends Answer>(name: string, input: z.ZodType<I>, output: z.ZodType<O>, description: string, run: (input: I) => O): AnyProcedure => {
  const path = ["datastore", "access", name];
  return createProcedure()
    .path(path)
    .input(input)
    .output(output)
    .meta({ description, tags: ["datastore", "access"], args: [], shorts: {}, output: "json", effects: PURE_EFFECTS })
    .handler(async (given: I) => observed(pathToKey(path), async () => run(given), reportOf))
    .build();
};

/** The procedures of the access rules of a store. */
export const accessProcedures: readonly AnyProcedure[] = [
  procedureOf("check", CheckInputSchema, CheckOutputSchema, "Check the access rules of a store, and give them with the ids of their parts. A rule gives rights to holders on the store, a container or a field. Each problem has its place in the rules", accessCheck),
  procedureOf("name", NameInputSchema, NameOutputSchema, "Give the kept access rules of a store with the names of today, for a person. A rule of a dropped part keeps its ids, and it has gone. datastore.access.check gives the ids again", accessName),
  procedureOf("reach", ReachInputSchema, ReachOutputSchema, "Give the rights of one person in a store, in each container and in each field, and the ids that the person does not see. A rule narrows the rights that the host gives the person. This procedure opens no store", accessReach),
];
