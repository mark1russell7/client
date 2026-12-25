/**
 * The zod schemas of the records of the shapes, and of the typed changes of these records. The schemas of a change come
 * from the schemas of the records, so a new field of a record needs one line.
 */

import * as z from "zod";
import { EDIT_FIELDS, type EditCollection } from "./change.js";
import { CARDINALITIES, ID_PATTERNS } from "./records.js";
import { COMMON, document, name } from "./schema-parts.js";
import { CONTAINER_SHAPES, FEATURE_KINDS, FIELD_KINDS, INDEX_KINDS, OPERATIONS, SHAPE_COLLECTION_NAMES, VALUE_TYPES, type ShapeCollection, type ValueType } from "./shapes.js";

const id = (collection: ShapeCollection, what: string): z.ZodString => z.string().regex(ID_PATTERNS[collection]).describe(what);
const whole = (what: string): z.ZodNumber => z.int().positive().describe(what);

const ValueTypeSchema: z.ZodType<ValueType> = z.lazy(() =>
  z.strictObject({
    type: z.enum(VALUE_TYPES).optional().describe("The type of JSON Schema. Without it, each JSON value is permitted"),
    format: z.string().optional().describe("The format of a text, for example date"),
    items: ValueTypeSchema.optional().describe("For the type array: the type of each item"),
  }),
) as z.ZodType<ValueType>;

const stored = name("The name in the store. It never changes");
const container = z.string().describe("The id of the table or of the container");
const parts = z.array(z.string()).describe("The ids of the columns or of the fields, in order");

const words = (what: string): z.ZodOptional<z.ZodString> => z.string().min(1).optional().describe(what);
const digits = z.string().regex(/^-?\d{1,40}$/).optional().describe("A whole number as a text");
const VectorModelSchema = z.strictObject({ name: name("The name of the model"), dimensions: whole("The count of the numbers of each vector") }).describe("For the kind vector: the model of the vectors");

const SideSchema = z.strictObject({ container, part: z.string().optional().describe("The id of a part of the container, for example a kind of nodes") });

/** The schema of one record of each collection of the shapes. */
export const SHAPE_RECORD_SCHEMAS: Readonly<Record<ShapeCollection, z.ZodObject>> = {
  namespaces: z.strictObject({ id: id("namespaces", "The id of the namespace"), name: name("The name that a person sees"), stored, ...COMMON }),
  containers: z.strictObject({
    id: id("containers", "The id of the container"),
    namespace: z.string().optional().describe("The id of the namespace"),
    shape: z.enum(CONTAINER_SHAPES).describe("The shape. A table is a table record"),
    name: name("The name that a person sees"),
    title: z.string(),
    stored,
    timeLimit: z.strictObject({ seconds: whole("The time that a record stays"), field: z.string().optional().describe("The id of the field with the start of the time") }).optional(),
    sizeLimit: z
      .strictObject({ bytes: whole("The most bytes of the records"), records: whole("The most records").optional() })
      .optional()
      .describe("For the shape document: the container keeps its newest documents up to this size"),
    timeField: z.string().optional().describe("For the shape document: the id of the field with the time of each document"),
    keyPattern: z.string().optional().describe("For the shape key: the regular expression that each key follows"),
    valueType: ValueTypeSchema.optional().describe("For the shape key: the type of each value"),
    types: z.array(z.string().min(1)).optional().describe("For the shape file: the permitted media types, for example image/*"),
    maxBytes: whole("For the shape file: the largest size of one file").optional(),
    versions: whole("For the shape file: the number of versions of each file").optional(),
    summarySteps: z
      .array(z.strictObject({ seconds: whole("The seconds that one value covers"), keptSeconds: whole("The time that the source keeps the values of the step").optional() }))
      .min(1)
      .optional()
      .describe("For the shape time: the steps of the summaries, from the shortest to the longest"),
    ...COMMON,
  }),
  fields: z.strictObject({
    id: id("fields", "The id of the field"),
    container: z.string().describe("The id of the container"),
    parent: z.string().optional().describe("The id of the field that holds this field"),
    kind: z.enum(FIELD_KINDS),
    name: name("The name that a person sees"),
    stored,
    value: ValueTypeSchema.optional().describe("The type of the value"),
    of: z.string().optional().describe("For a GraphQL field: the id of its type"),
    operation: z.enum(OPERATIONS).optional().describe("For the kind operation: its kind"),
    order: z.number().describe("The place of the field in its parent"),
    required: z.boolean().optional(),
    ...COMMON,
  }),
  keys: z.strictObject({ id: id("keys", "The id of the key"), container, name: name("The name that a person sees"), fields: parts, primary: z.boolean().optional(), ...COMMON }),
  indexes: z.strictObject({ id: id("indexes", "The id of the index"), container, name: name("The name that a person sees"), fields: parts, kind: z.enum(INDEX_KINDS), model: VectorModelSchema.optional(), ...COMMON }),
  rules: z.strictObject({
    id: id("rules", "The id of the rule"),
    container,
    name: name("The name that a person sees"),
    field: z.string().optional().describe("The id of the column or of the field that the rule checks. Without it, the rule checks the full record"),
    schema: document("The JSON Schema that the value follows"),
    ...COMMON,
  }),
  relations: z.strictObject({
    id: id("relations", "The id of the relation"),
    name: name("The name that a person sees"),
    left: SideSchema,
    right: SideSchema,
    via: z.string().describe("The id of the field on the right side that holds the id of the left record, or the id of the kind of edge"),
    cardinality: z.enum(CARDINALITIES),
    ...COMMON,
  }),
  features: z.strictObject({
    id: id("features", "The id of the feature"),
    kind: z.enum(FEATURE_KINDS).describe("The kind of the definition of an SQL store"),
    container: z.string().optional().describe("The id of the table, or of the feature with the rows, that the feature is a part of"),
    name: name("The name that a person sees"),
    stored,
    dialect: words("The kind of the store that reads the texts, for example sqlite"),
    text: words("The words of the definition after its name. For a check and a generated column: the expression"),
    head: words("The words between CREATE and the word of the kind"),
    options: words("The words after the readable parts"),
    type: words("The type of a generated column or of a sequence, in the words of the store"),
    kept: z.boolean().optional().describe("For a generated column: the store keeps the value"),
    unique: z.boolean().optional().describe("For an index: it holds each value one time"),
    where: words("For an index: the condition of its rows"),
    event: words("For a trigger: the words between its name and its table, for example AFTER INSERT"),
    sequence: z
      .strictObject({ start: digits, step: digits, least: digits, most: digits, cache: digits, cycle: z.boolean().optional().describe("The sequence starts again after its last number") })
      .optional()
      .describe("For a sequence: its numbers"),
    routine: z.enum(["function", "procedure"]).optional().describe("For a routine: its kind"),
    arguments: z.string().optional().describe("For a routine: the types of its arguments"),
    position: z.int().nonnegative().optional().describe("For a check and a generated column: the place in the list of its table"),
    ...COMMON,
  }),
};

/** The optional collections of a catalog, as the fields of a schema. */
export const SHAPE_LISTS = Object.fromEntries(SHAPE_COLLECTION_NAMES.map((collection) => [collection, z.array(SHAPE_RECORD_SCHEMAS[collection]).optional()])) as unknown as Record<ShapeCollection, z.ZodType>;

/** This function gives the schema of a new record: the record with no stamp and no stored name. A field can come with no order. */
function newRecordSchema(collection: ShapeCollection): z.ZodType {
  const { stored: _stored, dropped: _dropped, by: _by, at: _at, changed: _changed, order, ...fields } = SHAPE_RECORD_SCHEMAS[collection].shape as Record<string, z.ZodType>;
  return z.strictObject({ ...fields, ...(order === undefined ? {} : { order: order.optional() }) });
}

/** This function gives the schema of the new values of a record. An optional field can have `null`, and then the record loses the field. */
function editSchema(collection: EditCollection): z.ZodType {
  const shape = SHAPE_RECORD_SCHEMAS[collection].shape as Record<string, z.ZodType>;
  return z.strictObject(Object.fromEntries(EDIT_FIELDS[collection].map((field) => [field, shape[field] instanceof z.ZodOptional ? shape[field].nullable() : shape[field]!.optional()])));
}

type Variants = readonly [z.ZodObject, ...z.ZodObject[]];
const stampOption = (stamp: z.ZodType): { readonly stamp: z.ZodType } => ({ stamp: stamp.optional() });
const anyShapeId = z.string().regex(/^(nsp|ctr|fld|key|idx|rul|rel|fea)-[a-z0-9]{10}$/).describe("The id of the record");

/** The schema of each kind of change of the shapes. */
type ShapeChangeSchemas = readonly [z.ZodDiscriminatedUnion<Variants>, z.ZodObject, z.ZodDiscriminatedUnion<Variants>, z.ZodObject, z.ZodObject];

/** This function gives the schemas of the typed changes of the records of the shapes. */
export function shapeChangeSchemas(stamp: z.ZodType): ShapeChangeSchemas {
  const editable = Object.keys(EDIT_FIELDS) as EditCollection[];
  return [
    z.discriminatedUnion("collection", SHAPE_COLLECTION_NAMES.map((collection) => z.strictObject({ op: z.literal("add-record"), collection: z.literal(collection), record: newRecordSchema(collection), ...stampOption(stamp) })) as unknown as Variants),
    z.strictObject({ op: z.literal("rename-record"), record: anyShapeId, name: name("The new name that a person sees"), ...stampOption(stamp) }),
    z.discriminatedUnion("collection", editable.map((collection) => z.strictObject({ op: z.literal("edit-record"), collection: z.literal(collection), record: id(collection, "The id of the record"), set: editSchema(collection).describe("The new values. The value null removes a field"), ...stampOption(stamp) })) as unknown as Variants),
    z.strictObject({
      op: z.literal("move-record"),
      record: z.string().regex(/^(tbl|ctr|fld)-[a-z0-9]{10}$/).describe("The id of the table, of the container or of the field"),
      to: z.string().regex(/^(nsp|fld)-[a-z0-9]{10}$/).nullable().optional().describe("The id of the new namespace or of the new parent. The value null is the first level"),
      order: z.number().optional().describe("The new place of a field in its parent"),
      ...stampOption(stamp),
    }),
    z.strictObject({ op: z.literal("drop-record"), record: anyShapeId, ...stampOption(stamp) }),
  ];
}
