/**
 * The JSON Schema of the `app/1` manifest, draft 2020-12.
 *
 * The schema holds the form of each field. The checks of `check.ts` hold the rules between fields: each name resolves,
 * each power is known and fits its shapes, and the dependencies make no cycle. A person, the builder and an agent write the same form.
 */

import { POWERS } from "./powers.js";
import { MAX_INSTRUCTIONS, THEME_CHOICES, THEME_PARTS } from "./style.js";
import { APP_FORMAT, type FieldType, type ShapeKind } from "./types.js";

/** The address of the schema. */
export const APP_SCHEMA_ID = "https://mark1russell7.github.io/client/schemas/app-1.json";

/** The pattern of the name of a shape, a field or a role: a lowercase letter, then letters, digits, `_` or `-`. */
export const NAME_PATTERN = "^[a-z][A-Za-z0-9_-]{0,63}$";

/** The pattern of the name of an operation: names with dots between them, for example `notes.add`. */
export const OPERATION_PATTERN = "^[a-z][A-Za-z0-9_-]{0,63}(\\.[a-z][A-Za-z0-9_-]{0,63}){0,7}$";

/** The pattern of the name of an app: lowercase letters, digits and hyphens. */
export const APP_NAME_PATTERN = "^[a-z][a-z0-9-]{0,63}$";

/** The pattern of a version of Semantic Versioning 2.0.0. */
export const VERSION_PATTERN =
  "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(-[0-9A-Za-z-]+(\\.[0-9A-Za-z-]+)*)?(\\+[0-9A-Za-z-]+(\\.[0-9A-Za-z-]+)*)?$";

/**
 * The pattern of a module of a code part: a `.ts` file below the folder of the app. No segment has a dot, so no path goes up.
 * The folder `db` holds data that a page can write, so it has no module.
 */
export const MODULE_PATTERN = "^(?!db/)[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*\\.ts$";

/** The pattern of an export of a module: an identifier. */
export const EXPORT_PATTERN = "^[A-Za-z_$][A-Za-z0-9_$]*$";

/** The most components of an app, the most procedures of an app, and the most calls of a procedure. */
export const APP_CODE_LIMIT = 50;

/** The highest version of a shape. A stored shape needs an upgrade step to each of its versions. */
export const SHAPE_VERSION_LIMIT = 1000;

/** The kinds of a shape. */
export const SHAPE_KINDS: readonly ShapeKind[] = Object.freeze<ShapeKind[]>([
  "value",
  "record",
  "list",
  "set",
  "table",
  "tree",
  "graph",
  "grid",
  "series",
  "stream",
  "event",
  "document",
  "file",
]);

/** The types of a field. */
export const FIELD_TYPES: readonly FieldType[] = Object.freeze<FieldType[]>(["boolean", "number", "text", "time", "bytes", "choice", "link"]);

const name = { type: "string", pattern: NAME_PATTERN } as const;
const operationName = { type: "string", pattern: OPERATION_PATTERN } as const;
const text = { type: "string", minLength: 1, maxLength: 2000 } as const;
const version = { type: "integer", minimum: 1, maximum: SHAPE_VERSION_LIMIT } as const;
const names = { type: "array", items: name } as const;
const moduleFile = { type: "string", maxLength: 200, pattern: MODULE_PATTERN } as const;
const moduleExport = { type: "string", maxLength: 128, pattern: EXPORT_PATTERN } as const;

/** The line of each known power: a list with one name at least. An absent line is correct for each power. */
const powerLines = Object.fromEntries(
  POWERS.map((power) => [power.name, { type: "array", minItems: 1, items: power.names === "operations" ? operationName : name, description: `${power.title}. The power needs ${power.needs}.` }]),
);

/** The schema of each part of a theme: an id of its choices. */
const themeParts = Object.fromEntries(THEME_PARTS.map((part) => [part, { enum: THEME_CHOICES[part].map((choice) => choice.id) }]));

/** The JSON Schema of the `app/1` manifest. Do not change it: the checker reads it one time. */
export const APP_SCHEMA: Readonly<Record<string, unknown>> = Object.freeze({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: APP_SCHEMA_ID,
  title: "app/1",
  description: "An app as data: identity, shapes, operations, access, needs, history and lifecycle, with the components and the procedures of its own.",
  type: "object",
  required: ["format", "identity", "shapes", "operations", "access", "needs", "history", "lifecycle"],
  additionalProperties: false,
  properties: {
    $schema: { type: "string" },
    format: { const: APP_FORMAT },
    identity: {
      type: "object",
      required: ["name", "title", "owner", "version"],
      additionalProperties: false,
      properties: {
        name: { type: "string", pattern: APP_NAME_PATTERN },
        title: text,
        owner: text,
        version: { type: "string", pattern: VERSION_PATTERN },
      },
    },
    shapes: { type: "array", minItems: 1, items: { $ref: "#/$defs/shape" } },
    operations: { type: "array", items: { $ref: "#/$defs/operation" } },
    access: {
      type: "object",
      required: ["roles", "grants"],
      additionalProperties: false,
      properties: {
        roles: {
          type: "array",
          minItems: 1,
          items: { type: "object", required: ["name"], additionalProperties: false, properties: { name, description: text } },
        },
        grants: {
          type: "array",
          items: {
            type: "object",
            required: ["role", "operations"],
            additionalProperties: false,
            properties: { role: name, operations: { type: "array", minItems: 1, items: { anyOf: [operationName, { const: "*" }] } } },
          },
        },
      },
    },
    needs: {
      type: "object",
      required: ["powers", "apps"],
      additionalProperties: false,
      properties: {
        // The check gives an unknown power its own problem, so the schema accepts each name of a line.
        powers: { type: "object", properties: powerLines },
        rights: { type: "array", items: operationName },
        apps: {
          type: "array",
          items: {
            type: "object",
            required: ["name", "version"],
            additionalProperties: false,
            properties: { name: { type: "string", pattern: APP_NAME_PATTERN }, version: { type: "string", minLength: 1, maxLength: 200 } },
          },
        },
      },
    },
    history: {
      type: "object",
      required: ["keepDays"],
      additionalProperties: false,
      properties: { keepDays: { anyOf: [{ type: "null" }, { type: "integer", minimum: 1 }] } },
    },
    lifecycle: {
      type: "object",
      required: ["upgrades", "remove"],
      additionalProperties: false,
      properties: {
        install: operationName,
        upgrades: {
          type: "array",
          items: {
            type: "object",
            required: ["shape", "from", "to", "step"],
            additionalProperties: false,
            properties: { shape: name, from: version, to: version, step: operationName },
          },
        },
        remove: { enum: ["archive"] },
      },
    },
    theme: { type: "object", minProperties: 1, additionalProperties: false, properties: themeParts },
    instructions: { type: "string", maxLength: MAX_INSTRUCTIONS, pattern: "\\S" },
    components: { type: "array", minItems: 1, maxItems: APP_CODE_LIMIT, items: { $ref: "#/$defs/component" } },
    procedures: { type: "array", minItems: 1, maxItems: APP_CODE_LIMIT, items: { $ref: "#/$defs/procedure" } },
  },
  $defs: {
    shape: {
      type: "object",
      required: ["name", "kind", "version"],
      additionalProperties: false,
      properties: {
        name,
        kind: { enum: SHAPE_KINDS },
        version,
        stored: { type: "boolean" },
        fields: { type: "array", items: { $ref: "#/$defs/field" } },
      },
    },
    field: {
      type: "object",
      required: ["name", "type"],
      additionalProperties: false,
      properties: {
        name,
        type: { enum: FIELD_TYPES },
        to: name,
        cases: { type: "array", minItems: 1, items: { type: "string", minLength: 1, maxLength: 200 } },
        optional: { type: "boolean" },
      },
    },
    operation: {
      type: "object",
      required: ["name"],
      additionalProperties: false,
      properties: {
        name: operationName,
        description: text,
        input: name,
        output: name,
        reads: names,
        writes: names,
        errors: { type: "array", items: { type: "string", pattern: "^[A-Za-z][A-Za-z0-9_.-]{0,99}$" } },
      },
    },
    component: {
      type: "object",
      required: ["name", "module", "export", "schema"],
      additionalProperties: false,
      properties: {
        name: { type: "string", pattern: APP_NAME_PATTERN },
        title: { type: "string", minLength: 1, maxLength: 120 },
        module: moduleFile,
        export: moduleExport,
        schema: { type: "object" },
        props: { type: "object" },
        data: operationName,
        on: { type: "object", propertyNames: { minLength: 1, maxLength: 64 }, additionalProperties: operationName },
      },
    },
    procedure: {
      type: "object",
      required: ["name", "module", "export", "calls"],
      additionalProperties: false,
      properties: {
        name: operationName,
        module: moduleFile,
        export: moduleExport,
        calls: { type: "array", maxItems: APP_CODE_LIMIT, items: { type: "string", minLength: 1, maxLength: 128 } },
      },
    },
  },
});
