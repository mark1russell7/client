/**
 * The schemas of the input and the output of each procedure of the catalog. The records, the props and the rows are
 * plain JSON data. The checks of their content are in the entry `/catalog` of `@mark1russell7/splay`.
 */

import { z } from "zod";
import { VIEW_KINDS, type CatalogProblem, type ComponentDescription, type ComponentRecord, type Ranked, type ViewKind } from "@mark1russell7/splay/catalog";
import type { DrawResult } from "./draw.js";

/**
 * This function gives a schema with the type of splay. The schema checks the main fields, and splay has the full check.
 * The types of splay have read-only lists and exact optional fields, so zod does not infer them.
 */
const typed = <T>(schema: z.ZodType): z.ZodType<T> => schema as unknown as z.ZodType<T>;

/** The kinds of view, for the schema of a filter. */
const VIEW_KIND = z.enum(VIEW_KINDS as unknown as readonly [ViewKind, ...ViewKind[]]);

/** A record of fields of JSON data, for the page state and the payload of an event. */
const FIELDS = z.record(z.string(), z.unknown());

/** A problem: the JSON Pointer of the bad field, and the problem in words. */
export const ProblemSchema: z.ZodType<CatalogProblem> = z.object({ pointer: z.string(), words: z.string() });

/** The schema of a module address: a path of the site under `/shared/`, and the name of the export. */
const MODULE_ADDRESS = z.object({ href: z.string(), export: z.string() });

/** A component record. The entry `/catalog` of splay has the full check (`checkRecord`). */
export const ComponentRecordSchema: z.ZodType<ComponentRecord> = typed(
  z.looseObject({
    id: z.string(),
    version: z.string(),
    kind: VIEW_KIND,
    places: z.array(z.string()),
    title: z.string(),
    hint: z.string(),
    layer: z.string(),
    order: z.number(),
    accepts: z.array(z.looseObject({ shape: z.string(), min: z.number().optional(), max: z.number().optional() })),
    props: z.unknown(),
    module: MODULE_ADDRESS,
  }),
);

// components.list

/** The input of `components.list`: each given field must match. */
export interface ComponentsListInput {
  readonly place?: string | undefined;
  readonly kind?: ViewKind | undefined;
  readonly shape?: string | undefined;
}

export const ComponentsListInputSchema: z.ZodType<ComponentsListInput> = z
  .object({
    place: z.string().min(1).optional().describe("Only the records with this place, for example reply or page"),
    kind: VIEW_KIND.optional().describe("Only the records of this kind of view"),
    shape: z.string().min(1).optional().describe("Only the records that accept this shape, for example time-series"),
  })
  .strict();

export const ComponentsListOutputSchema: z.ZodType<ComponentRecord[]> = typed(z.array(ComponentRecordSchema));

// components.describe

/** The input of `components.describe`. */
export interface ComponentsDescribeInput {
  readonly id: string;
}

export const ComponentsDescribeInputSchema: z.ZodType<ComponentsDescribeInput> = z.object({ id: z.string().min(1).describe("The id of the component") }).strict();

export const ComponentsDescribeOutputSchema: z.ZodType<ComponentDescription | null> = typed(
  z.object({ record: ComponentRecordSchema, props: z.unknown(), module: MODULE_ADDRESS, preview: z.unknown() }).nullable(),
);

// components.rank

/** The input of `components.rank`. Give `rows` or `shapes`, or neither. */
export interface ComponentsRankInput {
  readonly rows?: unknown;
  readonly shapes?: string[] | undefined;
  readonly words?: string[] | undefined;
  readonly place?: string | undefined;
}

export const ComponentsRankInputSchema: z.ZodType<ComponentsRankInput> = z
  .object({
    rows: z.unknown().optional().describe("The data: a record of the parts of a shape"),
    shapes: z.array(z.string().min(1)).optional().describe("The shape ids of the data, in the place of rows"),
    words: z.array(z.string()).optional().describe("The words of the question"),
    place: z.string().min(1).optional().describe("Only the records with this place"),
  })
  .strict();

export const ComponentsRankOutputSchema: z.ZodType<Ranked[]> = typed(z.array(z.object({ id: z.string(), score: z.number(), reasons: z.array(z.string()) })));

// components.validate

/** The input of `components.validate`. */
export interface ComponentsValidateInput {
  readonly id: string;
  readonly props?: unknown;
  readonly rows?: unknown;
}

export const ComponentsValidateInputSchema: z.ZodType<ComponentsValidateInput> = z
  .object({
    id: z.string().min(1).describe("The id of the component"),
    props: z.unknown().optional().describe("The props. The default is an empty record"),
    rows: z.unknown().optional().describe("The data of a shape that the component accepts"),
  })
  .strict();

/** The output of `components.validate`: no problem means a valid input. */
export interface ComponentsValidateOutput {
  readonly valid: boolean;
  readonly problems: readonly CatalogProblem[];
}

export const ComponentsValidateOutputSchema: z.ZodType<ComponentsValidateOutput> = typed(z.object({ valid: z.boolean(), problems: z.array(ProblemSchema) }));

// components.draw

/** The input of `components.draw`: a block. */
export interface ComponentsDrawInput {
  readonly id: string;
  readonly props?: unknown;
  readonly rows?: unknown;
  readonly binding?: unknown;
  readonly state?: Record<string, unknown> | undefined;
  readonly event?: Record<string, unknown> | undefined;
}

export const ComponentsDrawInputSchema: z.ZodType<ComponentsDrawInput> = z
  .object({
    id: z.string().min(1).describe("The component: id or id@major"),
    props: z.unknown().optional().describe("The props. The default is an empty record"),
    rows: z.unknown().optional().describe("The rows, inline"),
    binding: z.unknown().optional().describe("A binding document: the draw reads its source as the caller"),
    state: FIELDS.optional().describe("The page state that the arguments of the binding read"),
    event: FIELDS.optional().describe("The payload of the event that started the draw"),
  })
  .strict();

/** The schema of a cut of rows. */
const DRAW_CUT = z.object({ part: z.string(), limit: z.number(), total: z.number(), step: z.number().optional() });

/** The schema of a draw plan. */
const DRAW_PLAN = z.object({
  id: z.string(),
  version: z.string(),
  major: z.number(),
  via: z.enum(["current", "kept", "migrated"]),
  module: MODULE_ADDRESS,
  props: z.unknown(),
  rows: z.unknown().optional(),
  at: z.string(),
  cuts: z.array(DRAW_CUT),
});

export const ComponentsDrawOutputSchema: z.ZodType<DrawResult> = typed(
  z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), plan: DRAW_PLAN }), z.object({ ok: z.literal(false), problems: z.array(ProblemSchema) })]),
);
