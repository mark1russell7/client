/**
 * The hand-written procedures of `@procedures/vex`: `vex.evaluate`, `vex.query.matchView` and
 * `vex.query.sortIds`. The functions of the home take a space and domains, and both hold functions.
 * Here the space is data, and each domain has its name.
 */

import { evaluate, space, type Envelope, type Expr, type Result, type Space } from "@mark1russell7/vex";
import { matchView, sortIds, type MatchOptions, type RecordView, type ViewSort } from "@mark1russell7/vex/query";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";
import { DOMAIN_NAMES, domainsOf } from "./domains.js";

const PURE = { reads: [], writes: [] };

const domains = z.array(z.enum(DOMAIN_NAMES)).min(1).optional().describe("The domains of the ops, by name and in order. The default is Num, Bool and Text.");
const records = z.record(z.string(), z.unknown());

/** The records of an evaluation, as data. The kind sets which moves and axes of a formula are valid. */
const SpaceSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("array"), records: z.array(z.unknown()).describe("The records in order. The keys are 0, 1 and so on.") }),
    z.object({ kind: z.literal("record"), records: records.describe("The records by key.") }),
    z.object({ kind: z.literal("grid"), rows: z.array(z.array(z.unknown())).describe("The rows of the grid. Each row has the records of its cells.") }),
    z.object({
      kind: z.literal("tree"),
      records: records.describe("The records by key."),
      parents: z.record(z.string(), z.string().nullable()).describe("The key of the parent of each key. A root has null or no entry."),
    }),
    z.object({
      kind: z.literal("graph"),
      records: records.describe("The records by key."),
      edges: z.record(z.string(), z.array(z.string())).describe("The keys at the ends of the edges from each key, in order."),
    }),
  ])
  .describe("The records that the formula reads.");

/** The input of `vex.evaluate`. */
const EvaluateInputSchema = z.object({
  program: z.looseObject({}).describe("The formula: an expression, as vex.parse gives it, or a document, as vex.toDocument gives it."),
  space: SpaceSchema,
  keys: z.array(z.string()).optional().describe("The keys where the formula starts. The default is each key of the space."),
  vars: records.optional().describe("The variables that the formula reads, by name."),
  domains,
  maxStep: z.enum(["A", "B", "C"]).optional().describe("The highest step of the language that the call accepts. The default is B."),
});

const ResultSchema = z.union([
  z.object({ ok: z.literal(true), value: z.unknown().describe("The value of the formula at the key.") }),
  z.object({ ok: z.literal(false), error: z.looseObject({ code: z.string(), kind: z.string(), message: z.string() }).describe("The error of the formula at the key, with its code, for example #REF!.") }),
]);

/** The output of `vex.evaluate`. */
const EvaluateOutputSchema = z.object({
  results: z.array(z.object({ key: z.string().describe("The key where the formula started."), result: ResultSchema.describe("The value or the error at the key.") })).describe("One result for each key, in order."),
});

/** This function makes the space of its data. A parent or an edge to a key that is not there throws a `TypeError`. */
function spaceOf(data: z.infer<typeof SpaceSchema>): Space {
  switch (data.kind) {
    case "array":
      return space.array(data.records);
    case "record":
      return space.record(data.records);
    case "grid":
      return space.grid(data.rows);
    case "tree":
      return space.tree(data.records, data.parents);
    case "graph":
      return space.graph(data.records, data.edges);
  }
}

/** This function gives a result of the home as a record of the output schema. */
function resultRecord(result: Result<unknown>): z.infer<typeof ResultSchema> {
  return result.ok ? { ok: true, value: result.value } : { ok: false, error: { ...result.error } };
}

const evaluateProcedure: AnyProcedure = createProcedure()
  .path(["vex", "evaluate"])
  .input(EvaluateInputSchema)
  .output(EvaluateOutputSchema)
  .meta({ description: "Evaluate a formula over records, and give its value or its error at each key", output: "json", effects: PURE })
  .handler(async (input: z.infer<typeof EvaluateInputSchema>) => {
    const over = spaceOf(input.space);
    const options = {
      space: over,
      domains: domainsOf(input.domains),
      ...(input.vars === undefined ? {} : { vars: input.vars }),
      ...(input.maxStep === undefined ? {} : { maxStep: input.maxStep }),
    };
    const program = input.program as unknown as Expr | Envelope;
    return { results: (input.keys ?? over.keys).map((key) => ({ key, result: resultRecord(evaluate(program, { ...options, origin: key })) })) };
  })
  .build();

const RecordSchema = z.looseObject({ id: z.string() }).describe("One record with its id and its fields.");
const SortSchema = z.object({ field: z.string().describe("The field of the sort."), dir: z.enum(["asc", "desc"]).describe("The direction of the sort.") });
const ViewSchema = z.object({
  text: z.string().optional().describe("The search words. A record matches when it has each word."),
  where: z.record(z.string(), z.array(z.string())).optional().describe("The accepted values of each facet, by its field."),
  formula: z.looseObject({}).optional().describe("A formula that is true for each record of the view."),
  sort: SortSchema.optional().describe("The sort of the records."),
  group: z.string().optional().describe("The field of the groups."),
  show: z.enum(["glow", "only"]).optional().describe("How a view shows its matches: with a mark, or alone."),
  box: z.string().optional().describe("The text of the search box."),
});
const queryOptions = {
  domains,
  searchField: z.string().optional().describe("The field with the text of the search words. The default is the default of the home."),
};

/** The input of `vex.query.matchView`. */
const MatchViewInputSchema = z.object({
  view: ViewSchema.describe("The view: search words, facets, a formula and a sort."),
  records: z.array(RecordSchema).describe("The records of the collection."),
  facets: z.array(z.string()).optional().describe("The fields with counts. The default is each field with a list of values."),
  ...queryOptions,
});

/** The output of `vex.query.matchView`. */
const MatchViewOutputSchema = z.object({
  active: z.boolean().describe("True when the view has a filter."),
  matches: z.array(z.string()).describe("The ids of the records that match."),
  counts: z.record(z.string(), z.record(z.string(), z.number())).describe("The count of the matches for each value of each facet."),
});

/** The input of `vex.query.sortIds`. */
const SortIdsInputSchema = z.object({
  ids: z.array(z.string()).describe("The ids to sort."),
  records: z.array(RecordSchema).describe("The records of the collection."),
  sort: SortSchema,
  ...queryOptions,
});

/** The output of `vex.query.sortIds`. */
const SortIdsOutputSchema = z.object({ ids: z.array(z.string()).describe("The ids in the order of the sort.") });

/** This function gives the options of the home from the fields of a call. */
function matchOptions(input: Pick<z.infer<typeof MatchViewInputSchema>, "domains" | "searchField" | "facets">): MatchOptions {
  return {
    domains: domainsOf(input.domains),
    ...(input.searchField === undefined ? {} : { searchField: input.searchField }),
    ...(input.facets === undefined ? {} : { facets: input.facets }),
  };
}

const matchViewProcedure: AnyProcedure = createProcedure()
  .path(["vex", "query", "matchView"])
  .input(MatchViewInputSchema)
  .output(MatchViewOutputSchema)
  .meta({ description: "Give the records that a view matches, and the counts of its facets", output: "json", effects: PURE })
  .handler(async (input: z.infer<typeof MatchViewInputSchema>) => {
    const { active, matches, counts } = matchView(input.view as unknown as RecordView, input.records as Parameters<typeof matchView>[1], matchOptions(input));
    return { active, matches: [...matches], counts: Object.fromEntries([...counts].map(([field, values]) => [field, Object.fromEntries(values)])) };
  })
  .build();

const sortIdsProcedure: AnyProcedure = createProcedure()
  .path(["vex", "query", "sortIds"])
  .input(SortIdsInputSchema)
  .output(SortIdsOutputSchema)
  .meta({ description: "Give the ids of the records in the order of a sort", output: "json", effects: PURE })
  .handler(async (input: z.infer<typeof SortIdsInputSchema>) => ({ ids: sortIds(input.ids, input.records as Parameters<typeof sortIds>[1], input.sort as ViewSort, matchOptions(input)) }))
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [evaluateProcedure, matchViewProcedure, sortIdsProcedure];
