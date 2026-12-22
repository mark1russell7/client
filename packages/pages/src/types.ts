/**
 * The schemas of the input and the output of each procedure of the catalog, the charts and the pages. The records, the props and the
 * rows are plain JSON data. The checks of their content are in the entries `/catalog` and `/chart` of `@mark1russell7/splay`.
 */

import { z } from "zod";
import { VIEW_KINDS, type CatalogProblem, type ComponentDescription, type ComponentRecord, type Ranked, type ViewKind } from "@mark1russell7/splay/catalog";
import type { Source, SourceField } from "@mark1russell7/splay/bind";
import type { checkChart, ChartDoc } from "@mark1russell7/splay/chart";
import type { FieldKind, FieldRole } from "@mark1russell7/splay/shapes";
import type { DrawResult } from "./draw.js";
import type { PagesChangeInput, PagesChangeOutput, PagesDrawInput, PagesDrawOutput, PagesReadInput, PagesReadOutput } from "./pages.js";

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

// charts.check

/** The input of `charts.check`. */
export interface ChartsCheckInput {
  readonly chart?: unknown;
}

/** The output of `charts.check`: the result of `checkChart` of splay. It is the chart, or the error with the path of the first bad field. */
export type ChartsCheckOutput = ReturnType<typeof checkChart>;

/** A chart document. The entry `/chart` of splay has the full check (`checkChart`). */
const CHART_DOC = z.looseObject({
  format: z.string(),
  title: z.string(),
  bind: z.looseObject({ source: z.unknown(), shape: z.string(), map: FIELDS }),
  view: z.looseObject({ viewer: z.string() }),
});

export const ChartsCheckInputSchema: z.ZodType<ChartsCheckInput> = z.object({ chart: z.unknown().describe("The chart document, in the format chart/1") }).strict();

export const ChartsCheckOutputSchema: z.ZodType<ChartsCheckOutput> = typed(
  z.discriminatedUnion("tag", [
    z.object({ tag: z.literal("ok"), value: CHART_DOC }),
    z.object({
      tag: z.literal("err"),
      error: z.object({
        path: z.array(z.union([z.string(), z.number()])).describe("The path of the first bad field"),
        expected: z.string().describe("The expected value"),
        found: z.string().describe("The kind of the found value"),
      }),
    }),
  ]),
);

// charts.propose

/** The kinds of a field. The type makes the compiler refuse a list that misses a kind of splay. */
const FIELD_KINDS: Readonly<Record<FieldKind, FieldKind>> = { number: "number", text: "text", key: "key", time: "time", point: "point", json: "json" };

/** The roles of a field. The type makes the compiler refuse a list that misses a role of splay. */
const FIELD_ROLES: Readonly<Record<FieldRole, FieldRole>> = { measure: "measure", dimension: "dimension", time: "time", id: "id", ref: "ref", position: "position", label: "label", content: "content" };

/** A name: a text with a character that is not a space. */
const NAME = z.string().regex(/\S/);

/** The input of `charts.propose`. */
export interface ChartsProposeInput {
  readonly source: Source;
  readonly fields: readonly SourceField[];
}

export const ChartsProposeInputSchema: z.ZodType<ChartsProposeInput> = typed(
  z
    .object({
      source: z
        .object({
          kind: NAME.describe("The kind of the source, for example query"),
          name: NAME.describe("The name of the source"),
          args: FIELDS.optional().describe("The arguments: JSON values, or references to the page state"),
        })
        .strict()
        .describe("The source of the rows. Each chart has it in its binding"),
      fields: z
        .array(
          z
            .object({
              name: NAME.describe("The name of the field in each row"),
              kind: z.enum(FIELD_KINDS).describe("The kind of the values"),
              role: z.enum(FIELD_ROLES).optional().describe("The role of the field, for example measure"),
              optional: z.boolean().optional().describe("True when a row can have no value"),
            })
            .strict(),
        )
        .describe("The fields of the rows of the source"),
    })
    .strict(),
);

export const ChartsProposeOutputSchema: z.ZodType<ChartDoc[]> = typed(z.array(CHART_DOC));

// pages.read, pages.change and pages.draw

/** The id of a page. */
const PAGE_ID = z.string().min(1).max(200).describe("The id of the page");

/** A version of a page: a whole number of 1 or more. */
const PAGE_VERSION = z.number().int().min(1);

/** The refusal of a call of a page. */
const PAGE_REFUSAL = z.object({ ok: z.literal(false), code: z.enum(["NOT_FOUND", "FORBIDDEN", "CONFLICT", "INVALID"]), problems: z.array(ProblemSchema), head: z.number().optional() });

/** A stored page. `@mark1russell7/render-page` has the full check (`readPage`). */
const STORED_PAGE = z.looseObject({ format: z.string(), id: z.string(), version: z.number(), updated: z.string(), workspace: z.string(), type: z.literal("page"), value: z.looseObject({ title: z.string() }) });

/** The largest count of changes of one call. */
const MAX_CHANGES = 500;

export const PagesReadInputSchema: z.ZodType<PagesReadInput> = z
  .object({ id: PAGE_ID, version: PAGE_VERSION.optional().describe("The version. The default is the head version") })
  .strict();

export const PagesReadOutputSchema: z.ZodType<PagesReadOutput> = typed(
  z.discriminatedUnion("ok", [
    z.object({
      ok: z.literal(true),
      page: STORED_PAGE,
      head: z.number(),
      withheld: z.array(z.object({ binding: z.string().optional(), action: z.string().optional(), proposal: z.number().optional(), pointer: z.string().optional(), words: z.string() })),
      proposals: z.array(z.object({ number: z.number(), base: z.number(), at: z.string(), by: z.string(), note: z.string(), words: z.array(z.string()) })),
    }),
    PAGE_REFUSAL,
  ]),
);

export const PagesChangeInputSchema: z.ZodType<PagesChangeInput> = z
  .object({
    id: PAGE_ID,
    base: PAGE_VERSION.describe("The version that the caller read. An old version gives CONFLICT"),
    changes: z.array(z.unknown()).min(1).max(MAX_CHANGES).optional().describe("The typed changes, for example { op: 'title.set', title: 'Costs' }"),
    propose: z.object({ note: z.string().max(2000).describe("The words of the proposal") }).strict().optional().describe("Keep the changes as a proposal, with no new version"),
    decide: z
      .object({ proposal: z.number().int().min(1).describe("The number of the proposal"), keep: z.array(z.number().int().min(0)).max(MAX_CHANGES).describe("The positions of the kept changes. The others are dropped") })
      .strict()
      .optional()
      .describe("Decide a proposal, in the place of changes"),
  })
  .strict()
  .refine((input) => (input.changes === undefined) !== (input.decide === undefined), { message: "expected changes or decide, and not the two" })
  .refine((input) => input.propose === undefined || input.changes !== undefined, { message: "expected changes with propose" });

export const PagesChangeOutputSchema: z.ZodType<PagesChangeOutput> = typed(
  z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), version: z.number(), updated: z.string(), words: z.array(z.string()), proposal: z.number().optional() }),
    PAGE_REFUSAL,
  ]),
);

export const PagesDrawInputSchema: z.ZodType<PagesDrawInput> = z
  .object({
    id: PAGE_ID,
    version: PAGE_VERSION.optional().describe("The version. The default is the head version"),
    state: FIELDS.optional().describe("The values of the state fields. An absent field has its initial value"),
    action: z
      .object({ id: z.string().min(1).describe("The id of an action of the page"), event: z.unknown().optional().describe("The payload of the event") })
      .strict()
      .optional()
      .describe("The action to run before the draw"),
  })
  .strict();

/** The schema of the plan of a block. */
const BLOCK_PLAN = z.discriminatedUnion("kind", [
  z.looseObject({ kind: z.literal("draw"), block: z.string(), view: z.string(), major: z.number(), module: MODULE_ADDRESS, props: z.unknown(), data: z.unknown().optional() }),
  z.looseObject({ kind: z.literal("missing"), block: z.string(), missing: z.string(), fallback: z.enum(["table", "none"]), data: z.unknown().optional() }),
  z.looseObject({ kind: z.literal("hidden"), block: z.string() }),
]);

export const PagesDrawOutputSchema: z.ZodType<PagesDrawOutput> = typed(
  z.discriminatedUnion("ok", [
    z.object({
      ok: z.literal(true),
      id: z.string(),
      version: z.number(),
      title: z.string(),
      state: FIELDS,
      plans: z.array(BLOCK_PLAN),
      failures: z.array(z.object({ binding: z.string().optional(), action: z.string().optional(), code: z.enum(["REFUSED", "SOURCE", "BAD_OUTPUT"]), problems: z.array(ProblemSchema) })),
      at: z.string(),
    }),
    PAGE_REFUSAL,
  ]),
);
