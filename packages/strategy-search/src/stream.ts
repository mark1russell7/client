/**
 * The streams of a search. The record of a search can have many rows, so these procedures give it one row at a time.
 *
 * Each streaming procedure uses the generated procedure of the same search through `ctx.client`. So the search stays
 * in the home, and the two procedures accept the same input. The schemas of the items come from the manifest.
 *
 * The functions of the home give the record only at the end of a run. Thus the first item comes after the run ends.
 */

import type * as home from "@mark1russell7/strategy-search";
import { createProcedure, type AnyProcedure, type Effects, type ProcedureContext, type ProcedureHandler } from "@procedures/client";
import { exportInputSchema, exportOutputSchema, type ExportProcedure, type ExportsJsonSchema } from "@procedures/compiler";
import * as z from "zod";
import { manifest } from "./manifest.js";

/** One item of `strategy.search.sweepStream`: a row with its config, or the rest of the record. */
export type SweepStreamItem =
  | { readonly kind: "row"; readonly row: home.EvaluationRow; readonly config: home.FrontEntry["config"] }
  | { readonly kind: "end"; readonly run: Omit<home.SweepRun, "rows" | "configs"> };

/** One item of `strategy.search.evolveStream`: a row with its config, or the rest of the record. */
export type EvolveStreamItem =
  | { readonly kind: "row"; readonly row: home.EvolveRow; readonly config: home.FrontEntry["config"] }
  | { readonly kind: "end"; readonly run: Omit<home.EvolveRun, "rows" | "configs"> };

/** One item of `strategy.search.greedyStream`: a pick, or the rest of the record. */
export type GreedyStreamItem =
  | { readonly kind: "pick"; readonly pick: home.GreedyPick<home.GreedyCost> }
  | { readonly kind: "end"; readonly run: Omit<home.GreedyRun<home.GreedyCost>, "picks"> };

/** The effects of a run: it reads nothing and writes nothing. */
const PURE: Effects = Object.freeze({ reads: Object.freeze([]), writes: Object.freeze([]), destructive: false, idempotent: true });

/** A JSON Schema of an object, as the manifest holds it. */
interface ObjectSchema {
  readonly properties: Readonly<Record<string, ExportsJsonSchema>>;
  readonly required: readonly string[];
}

/** The generated procedure of a search, from the manifest. The home exports the function of each name here. */
function generated(name: "sweep" | "evolve" | "greedy"): ExportProcedure {
  return manifest.procedures.find((entry) => entry.name === name)!;
}

/** The schema of the record of a run: the definition that the output of its procedure refers to. */
function recordSchema(procedure: ExportProcedure): ObjectSchema {
  const reference = String(procedure.output["$ref"]).replace("#/$defs/", "");
  return manifest.$defs[reference] as unknown as ObjectSchema;
}

/** The schema of an object with these properties only. */
function closed(properties: Readonly<Record<string, ExportsJsonSchema>>): ExportsJsonSchema {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

/** The schema of the last item: the record without the parts that the earlier items gave. */
function endSchema(record: ObjectSchema, given: readonly string[]): ExportsJsonSchema {
  const properties = Object.fromEntries(Object.entries(record.properties).filter(([name]) => !given.includes(name)));
  const required = record.required.filter((name) => !given.includes(name));
  return closed({ kind: { const: "end" }, run: { type: "object", properties, required } });
}

/** The items of a record with rows: each row with its config, then the rest of the record. */
function* rowItems(record: home.SweepRun | home.EvolveRun): Generator<unknown> {
  const { rows, configs, ...run } = record;
  for (const row of rows) yield { kind: "row", row, config: configs[row.config] };
  yield { kind: "end", run };
}

/** The items of a greedy choice: each pick, then the rest of the record. */
function* pickItems(record: home.GreedyRun<home.GreedyCost>): Generator<unknown> {
  const { picks, ...run } = record;
  for (const pick of picks) yield { kind: "pick", pick };
  yield { kind: "end", run };
}

/** The streaming procedure of one run: its name, the schema of its items and the items of a record. */
function streamProcedure<TRecord>(
  name: "sweep" | "evolve" | "greedy",
  description: string,
  item: (record: ObjectSchema) => ExportsJsonSchema,
  items: (record: TRecord) => Generator<unknown>,
): AnyProcedure {
  const procedure = generated(name);
  const output = exportOutputSchema(manifest, { ...procedure, output: item(recordSchema(procedure)) });
  const run = [...procedure.path];
  return createProcedure()
    .path([...manifest.namespace, `${name}Stream`])
    .input(z.fromJSONSchema(exportInputSchema(manifest, procedure) as never) as z.ZodType<unknown>)
    .output(z.fromJSONSchema(output as never) as z.ZodType<unknown>)
    .meta({
      description,
      output: "json",
      streaming: true,
      // The stream ends with the record: the count of its rows or picks limits it
      stream: { unbounded: false },
      effects: PURE,
      // path-check: the key of the procedure that this one calls
      calls: [run.join(".")],
    })
    .handler((async function* (input: unknown, ctx: ProcedureContext): AsyncGenerator<unknown> {
      yield* items(await ctx.client.call<unknown, TRecord>(run, input));
    }) as ProcedureHandler<unknown, unknown>)
    .build();
}

/** The item of a record with rows: a row with its config, or the last item. */
function rowItem(record: ObjectSchema): ExportsJsonSchema {
  const rows = record.properties["rows"] as { readonly items: ExportsJsonSchema };
  const configs = record.properties["configs"] as { readonly additionalProperties: ExportsJsonSchema };
  const row = closed({ kind: { const: "row" }, row: rows.items, config: configs.additionalProperties });
  return { anyOf: [row, endSchema(record, ["rows", "configs"])] };
}

/** The item of a greedy choice: a pick, or the last item. */
function pickItem(record: ObjectSchema): ExportsJsonSchema {
  const picks = record.properties["picks"] as { readonly items: ExportsJsonSchema };
  return { anyOf: [closed({ kind: { const: "pick" }, pick: picks.items }), endSchema(record, ["picks"])] };
}

/** The procedures `strategy.search.sweepStream`, `evolveStream` and `greedyStream`. */
export const streamProcedures: readonly AnyProcedure[] = [
  streamProcedure<home.SweepRun>("sweep", "Run a sweep of a strategy space and stream its record: one item for each row, then the rest", rowItem, rowItems),
  streamProcedure<home.EvolveRun>("evolve", "Run a genetic search of a strategy space and stream its record: one item for each row, then the rest", rowItem, rowItems),
  streamProcedure<home.GreedyRun<home.GreedyCost>>("greedy", "Make a budgeted greedy choice and stream its record: one item for each pick, then the rest", pickItem, pickItems),
];
